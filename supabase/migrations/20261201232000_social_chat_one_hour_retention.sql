-- Social chat has a one-hour reading window. Preserve the existing private game feed.
create view app_private.current_chat_messages_v1
with (security_invoker = true)
as
select *
from app_private.chat_messages
where channel_key like 'feed:%' or created_at > now() - interval '1 hour';

revoke all on app_private.current_chat_messages_v1 from public, anon, authenticated;

create or replace function app_private.chat_message_json_v1(p_viewer uuid, p_id bigint)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, app_private
as $$
  select jsonb_build_object(
    'id', m.id,
    'channelKey', m.channel_key,
    'kind', m.kind,
    'body', m.body,
    'createdAt', m.created_at,
    'reactions', app_private.chat_reaction_summary_v1(p_viewer, m.id),
    'senderCharacterId', m.sender_character_id,
    'senderName', c.name,
    'senderLevel', c.level,
    'senderPortraitRef', c.portrait_ref,
    'replyTo', case when r.id is null then null else jsonb_build_object(
      'id', r.id, 'senderName', rc.name, 'body', left(r.body, 120), 'createdAt', r.created_at) end
  )
  from app_private.current_chat_messages_v1 m
  left join public.characters c on c.id = m.sender_character_id
  left join app_private.current_chat_messages_v1 r on r.id = m.reply_to_id and r.channel_key = m.channel_key
  left join public.characters rc on rc.id = r.sender_character_id
  where m.id = p_id
$$;

create or replace function public.chat_list_v1(
  p_user_id uuid, p_character_id uuid, p_channel_key text, p_after_id bigint default 0, p_limit integer default 60
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 60), 1), 100);
  v_after bigint := greatest(coalesce(p_after_id, 0), 0);
  v_result jsonb;
begin
  perform app_private.chat_assert_owner_v1(p_user_id, p_character_id);
  if not app_private.chat_can_access_v1(p_character_id, p_channel_key, false) then
    raise exception 'CHAT_FORBIDDEN' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(app_private.chat_message_json_v1(p_character_id, t.id) order by t.id), '[]'::jsonb)
  into v_result
  from (
    select m.id from app_private.current_chat_messages_v1 m
    where m.channel_key = p_channel_key
      and m.id > v_after
      and not exists (
        select 1 from app_private.chat_blocks b
        where b.blocker_character_id = p_character_id and b.blocked_character_id = m.sender_character_id)
    order by case when v_after = 0 then m.id end desc, m.id asc
    limit v_limit
  ) t;
  return v_result;
end;
$$;

create or replace function public.chat_inbox_v1(p_user_id uuid, p_character_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, app_private
as $$
declare
  v_dms jsonb; v_groups jsonb; v_invites jsonb;
begin
  perform app_private.chat_assert_owner_v1(p_user_id, p_character_id);

  select coalesce(jsonb_agg(row_to_json(d)::jsonb order by d.last_id desc), '[]'::jsonb) into v_dms
  from (
    select o.other_id as "characterId", c.name, c.level,
      'dm:' || least(p_character_id, o.other_id) || ':' || greatest(p_character_id, o.other_id) as "channelKey",
      (p.last_seen_at >= now() - interval '10 minutes' and not coalesce(s.appear_offline, false)) as online,
      lm.id as last_id, left(lm.body, 80) as "lastBody", lm.created_at as "lastAt",
      (select count(*) from app_private.current_chat_messages_v1 u
        where u.channel_key = 'dm:' || least(p_character_id, o.other_id) || ':' || greatest(p_character_id, o.other_id)
          and u.sender_character_id = o.other_id
          and u.id > coalesce((select r.last_read_id from app_private.chat_reads r
            where r.character_id = p_character_id and r.channel_key =
              'dm:' || least(p_character_id, o.other_id) || ':' || greatest(p_character_id, o.other_id)), 0))::integer as unread
    from (
      select distinct case when m.sender_character_id = p_character_id then split_part(m.channel_key, ':', 3)::uuid
                           else m.sender_character_id end as other_id
      from app_private.current_chat_messages_v1 m
      where m.channel_key like 'dm:%' and p_character_id::text in (split_part(m.channel_key, ':', 2), split_part(m.channel_key, ':', 3))
    ) o
    join public.characters c on c.id = o.other_id
    left join public.character_presence p on p.character_id = c.id
    left join app_private.chat_settings s on s.character_id = c.id
    cross join lateral (
      select m.id, m.body, m.created_at from app_private.current_chat_messages_v1 m
      where m.channel_key = 'dm:' || least(p_character_id, o.other_id) || ':' || greatest(p_character_id, o.other_id)
      order by m.id desc limit 1) lm
    where not exists (select 1 from app_private.chat_blocks b
      where b.blocker_character_id = p_character_id and b.blocked_character_id = o.other_id)
    limit 30
  ) d;

  select coalesce(jsonb_agg(row_to_json(g)::jsonb order by g."lastId" desc nulls last, g.name), '[]'::jsonb) into v_groups
  from (
    select grp.id, grp.name, 'group:' || grp.id as "channelKey", grp.owner_character_id = p_character_id as "isOwner",
      (select count(*) from app_private.chat_group_members x where x.group_id = grp.id and x.status = 'member')::integer as members,
      (select max(m.id) from app_private.current_chat_messages_v1 m where m.channel_key = 'group:' || grp.id) as "lastId",
      (select count(*) from app_private.current_chat_messages_v1 u
        where u.channel_key = 'group:' || grp.id and u.sender_character_id is distinct from p_character_id
          and u.id > coalesce((select r.last_read_id from app_private.chat_reads r
            where r.character_id = p_character_id and r.channel_key = 'group:' || grp.id), 0))::integer as unread
    from app_private.chat_group_members me
    join app_private.chat_groups grp on grp.id = me.group_id
    where me.character_id = p_character_id and me.status = 'member'
  ) g;

  select coalesce(jsonb_agg(jsonb_build_object('groupId', grp.id, 'name', grp.name, 'invitedBy', c.name,
    'members', (select count(*) from app_private.chat_group_members x where x.group_id = grp.id and x.status = 'member'))
    order by me.created_at), '[]'::jsonb) into v_invites
  from app_private.chat_group_members me
  join app_private.chat_groups grp on grp.id = me.group_id
  left join public.characters c on c.id = me.invited_by
  where me.character_id = p_character_id and me.status = 'invited';

  return jsonb_build_object('whispers', v_dms, 'groups', v_groups, 'groupInvites', v_invites,
    'unreadTotal', coalesce((select sum((x->>'unread')::integer) from jsonb_array_elements(v_dms || v_groups) x), 0));
end;
$$;

create or replace function app_private.chat_prune_v1()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, app_private
as $$
declare v_count integer;
begin
  delete from app_private.chat_messages
  where (created_at <= now() - interval '1 hour' and channel_key not like 'feed:%')
     or created_at < now() - interval '7 days';
  get diagnostics v_count = row_count;
  delete from app_private.chat_reads r where not exists
    (select 1 from public.characters c where c.id = r.character_id);
  delete from app_private.chat_typing where expires_at < now();
  return v_count;
end;
$$;

-- Updating the existing named job preserves a single cleanup schedule.
select cron.schedule('chat-prune-v1', '* * * * *', 'select app_private.chat_prune_v1()');
