begin;

create table app_private.guilds (
  id uuid primary key default gen_random_uuid(),
  name text not null check (
    name ~ '^[A-Za-z0-9][A-Za-z0-9 -]{2,29}$'
    and name = btrim(name)
    and length(regexp_replace(name, '[ -]', '', 'g')) >= 3
  ),
  name_key text generated always as (lower(regexp_replace(name, '[ -]', '', 'g'))) stored,
  founded_at timestamptz not null default clock_timestamp(),
  archived_at timestamptz
);
create unique index guild_active_name_idx on app_private.guilds (name_key) where archived_at is null;

create table app_private.guild_members (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references app_private.guilds(id),
  character_id uuid not null unique references public.characters(id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  joined_at timestamptz not null default clock_timestamp()
);
create unique index guild_one_owner_idx on app_private.guild_members (guild_id) where role = 'owner';
create index guild_roster_idx on app_private.guild_members (guild_id, joined_at, id);

create table app_private.guild_invitations (
  id uuid primary key default gen_random_uuid(),
  guild_id uuid not null references app_private.guilds(id),
  inviter_character_id uuid not null references public.characters(id) on delete cascade,
  recipient_character_id uuid not null references public.characters(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn')),
  created_at timestamptz not null,
  expires_at timestamptz not null,
  check (inviter_character_id <> recipient_character_id),
  check (expires_at > created_at)
);
create unique index guild_one_pending_invite_idx on app_private.guild_invitations (guild_id, recipient_character_id)
  where status = 'pending';
create index guild_invitations_recipient_idx on app_private.guild_invitations (recipient_character_id, expires_at);
create index guild_invitations_guild_idx on app_private.guild_invitations (guild_id, expires_at) where status = 'pending';
create index guild_invitations_inviter_idx on app_private.guild_invitations (inviter_character_id, created_at desc);

alter table app_private.guilds enable row level security;
alter table app_private.guild_members enable row level security;
alter table app_private.guild_invitations enable row level security;
revoke all on app_private.guilds, app_private.guild_members, app_private.guild_invitations
  from public, anon, authenticated, service_role;

create function app_private.guild_playable_v1(p_character_id uuid)
returns boolean
language sql
stable
set search_path = pg_catalog
as $$
  select exists (
    select 1 from public.characters c join auth.users u on u.id = c.user_id
    where c.id = p_character_id
      and (u.banned_until is null or u.banned_until <= statement_timestamp())
      and not exists (
        select 1 from app_private.character_deletion_requests d where d.character_id = c.id
      )
  )
$$;

create function app_private.guild_assert_actor_v1(p_user_id uuid, p_character_id uuid)
returns void
language plpgsql
stable
set search_path = pg_catalog
as $$
begin
  if not exists (select 1 from public.characters c where c.id = p_character_id and c.user_id = p_user_id)
     or not app_private.guild_playable_v1(p_character_id) then
    raise exception 'GUILD_FORBIDDEN' using errcode = '42501';
  end if;
end;
$$;

create function app_private.guild_invite_allowed_v1(p_inviter uuid, p_recipient uuid)
returns boolean
language sql
stable
set search_path = pg_catalog
as $$
  select p_inviter <> p_recipient
    and app_private.guild_playable_v1(p_inviter)
    and app_private.guild_playable_v1(p_recipient)
    and not app_private.chat_is_blocked_v1(p_inviter, p_recipient)
    and case coalesce((
      select s.group_invite_privacy from app_private.chat_settings s where s.character_id = p_recipient
    ), 'friends')
      when 'everyone' then true
      when 'friends' then app_private.chat_are_friends_v1(p_inviter, p_recipient)
      else false
    end
$$;

create function app_private.guild_cancel_blocked_invites_v1()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  update app_private.guild_invitations i set status = 'withdrawn'
  where i.status = 'pending' and (
    (i.inviter_character_id = new.blocker_character_id and i.recipient_character_id = new.blocked_character_id)
    or (i.inviter_character_id = new.blocked_character_id and i.recipient_character_id = new.blocker_character_id)
  );
  return new;
end;
$$;
create trigger guild_cancel_blocked_invites
after insert on app_private.chat_blocks
for each row execute function app_private.guild_cancel_blocked_invites_v1();

-- Lock the guild before character deletion cascades into its roster. Guild commands that
-- insert a character reference acquire character key-share locks before the guild row.
create function app_private.guild_lock_before_character_delete_v1()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  perform 1 from app_private.guilds g join app_private.guild_members m on m.guild_id = g.id
  where m.character_id = old.id for update of g;
  return old;
end;
$$;
create trigger guild_lock_before_character_delete
before delete on public.characters
for each row execute function app_private.guild_lock_before_character_delete_v1();

-- Character deletion cascades into membership. Preserve a populated guild and prefer a
-- playable successor; an unavailable member is eligible to recover the guild on return.
create function app_private.guild_handle_owner_departure_v1()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_successor uuid;
begin
  if old.role <> 'owner' then return old; end if;
  perform 1 from app_private.guilds g where g.id = old.guild_id for update;
  select m.id into v_successor from app_private.guild_members m
  where m.guild_id = old.guild_id
  order by app_private.guild_playable_v1(m.character_id) desc, m.joined_at, m.id
  limit 1;

  if v_successor is not null then
    update app_private.guild_members set role = 'owner' where id = v_successor;
  else
    update app_private.guilds set archived_at = clock_timestamp() where id = old.guild_id;
  end if;
  update app_private.guild_invitations set status = 'withdrawn'
  where guild_id = old.guild_id and status = 'pending';
  return old;
end;
$$;
create trigger guild_handle_owner_departure
after delete on app_private.guild_members
for each row execute function app_private.guild_handle_owner_departure_v1();

create function public.guild_state_v1(p_user_id uuid, p_character_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog
as $$
declare
  v_membership app_private.guild_members;
  v_guild jsonb;
  v_incoming jsonb := '[]'::jsonb;
  v_outgoing jsonb := '[]'::jsonb;
begin
  perform app_private.guild_assert_actor_v1(p_user_id, p_character_id);
  select * into v_membership from app_private.guild_members where character_id = p_character_id;

  if v_membership.id is not null then
    select jsonb_build_object(
      'id', g.id, 'name', g.name, 'foundedAt', g.founded_at, 'membershipId', v_membership.id,
      'role', v_membership.role, 'capacity', 24,
      'occupied', (select count(*) from app_private.guild_members m where m.guild_id = g.id),
      'roster', (
        select coalesce(jsonb_agg(
          jsonb_build_object('id', m.id, 'name', c.name, 'role', m.role,
            'isYou', m.character_id = p_character_id, 'joinedAt', m.joined_at,
            'canReceiveOwnership', v_membership.role = 'owner' and m.character_id <> p_character_id
              and app_private.guild_playable_v1(m.character_id)
              and not app_private.chat_is_blocked_v1(p_character_id, m.character_id))
          order by (m.role = 'owner') desc, m.joined_at, m.id), '[]'::jsonb)
        from app_private.guild_members m join public.characters c on c.id = m.character_id
        where m.guild_id = g.id
          and (v_membership.role = 'owner' or not app_private.chat_is_blocked_v1(p_character_id, m.character_id))
      )
    ) into v_guild from app_private.guilds g where g.id = v_membership.guild_id and g.archived_at is null;
  end if;

  if v_membership.id is null then
    select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'guildName', g.name,
      'characterName', c.name, 'expiresAt', i.expires_at)
      order by i.created_at desc), '[]'::jsonb) into v_incoming
    from app_private.guild_invitations i
    join app_private.guilds g on g.id = i.guild_id
    join public.characters c on c.id = i.inviter_character_id
    join app_private.guild_members m on m.guild_id = g.id and m.character_id = c.id and m.role = 'owner'
    where i.recipient_character_id = p_character_id and i.status = 'pending'
      and i.expires_at > statement_timestamp() and g.archived_at is null
      and app_private.guild_invite_allowed_v1(i.inviter_character_id, p_character_id);
  elsif v_membership.role = 'owner' then
    select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'guildName', g.name,
      'characterName', c.name, 'expiresAt', i.expires_at)
      order by i.created_at desc), '[]'::jsonb) into v_outgoing
    from app_private.guild_invitations i join app_private.guilds g on g.id = i.guild_id
    join public.characters c on c.id = i.recipient_character_id
    where i.guild_id = v_membership.guild_id and i.status = 'pending' and i.expires_at > statement_timestamp();
  end if;

  return jsonb_build_object('guild', v_guild, 'incoming', v_incoming, 'outgoing', v_outgoing);
end;
$$;

create function public.guild_command_v1(
  p_user_id uuid,
  p_character_id uuid,
  p_action text,
  p_guild_id uuid default null,
  p_subject_id uuid default null,
  p_value text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  v_guild_id uuid := p_guild_id;
  v_invitation app_private.guild_invitations;
  v_actor app_private.guild_members;
  v_subject app_private.guild_members;
  v_target uuid;
  v_now timestamptz;
  v_name text;
begin
  perform app_private.guild_assert_actor_v1(p_user_id, p_character_id);

  if p_action = 'create' then
    v_name := btrim(coalesce(p_value, ''));
    if v_name !~ '^[A-Za-z0-9][A-Za-z0-9 -]{2,29}$' or length(regexp_replace(v_name, '[ -]', '', 'g')) < 3 then
      raise exception 'GUILD_NAME_INVALID' using errcode = '22023';
    end if;
    perform app_private.chat_lock_pair_v1(p_character_id, p_character_id);
    perform 1 from public.characters where id = p_character_id for key share;
    perform app_private.guild_assert_actor_v1(p_user_id, p_character_id);
    if exists (select 1 from app_private.guild_members where character_id = p_character_id) then
      raise exception 'GUILD_ALREADY_MEMBER' using errcode = '23505';
    end if;
    insert into app_private.guilds (name) values (v_name)
      on conflict (name_key) where archived_at is null do nothing returning id into v_guild_id;
    if v_guild_id is null then raise exception 'GUILD_NAME_TAKEN' using errcode = '23505'; end if;
    insert into app_private.guild_members (guild_id, character_id, role)
      values (v_guild_id, p_character_id, 'owner');
    update app_private.guild_invitations set status = 'withdrawn'
      where recipient_character_id = p_character_id and status = 'pending';
    return public.guild_state_v1(p_user_id, p_character_id);
  end if;

  if p_action in ('accept', 'decline', 'withdraw') then
    select * into v_invitation from app_private.guild_invitations where id = p_subject_id;
    if not found then raise exception 'GUILD_INVITATION_GONE' using errcode = 'P0002'; end if;
    if (p_action = 'withdraw' and v_invitation.inviter_character_id <> p_character_id)
       or (p_action <> 'withdraw' and v_invitation.recipient_character_id <> p_character_id) then
      raise exception 'GUILD_INVITATION_GONE' using errcode = 'P0002';
    end if;
    v_guild_id := v_invitation.guild_id;
    perform app_private.chat_lock_pair_v1(v_invitation.inviter_character_id, v_invitation.recipient_character_id);
    if p_action = 'accept' then
      perform 1 from public.characters where id = p_character_id for key share;
    end if;
  elsif p_action = 'invite' then
    select c.id into v_target from public.characters c
    where c.name_key = lower(regexp_replace(normalize(btrim(coalesce(p_value, '')), NFKC), '[- ''’]', '', 'g'))
      and c.user_id <> p_user_id;
    if v_target is null then raise exception 'GUILD_INVITE_UNAVAILABLE' using errcode = '42501'; end if;
    perform pg_advisory_xact_lock(hashtextextended('guild-invite:' || p_user_id::text, 0));
    perform app_private.chat_lock_pair_v1(p_character_id, v_target);
    perform 1 from public.characters where id in (p_character_id, v_target) order by id for key share;
  elsif p_action not in ('leave', 'remove', 'transfer') or p_action is null then
    raise exception 'GUILD_INVALID' using errcode = '22023';
  end if;

  -- All existing-guild writes serialize on the guild row. Consent operations take the
  -- existing chat pair locks first so blocks and concurrent acceptance share an order.
  perform 1 from app_private.guilds g where g.id = v_guild_id and g.archived_at is null for update;
  if not found then raise exception 'GUILD_CHANGED' using errcode = 'P0002'; end if;
  perform app_private.guild_assert_actor_v1(p_user_id, p_character_id);
  select * into v_actor from app_private.guild_members where character_id = p_character_id;
  v_now := clock_timestamp();

  if p_action in ('accept', 'decline', 'withdraw') then
    select * into v_invitation from app_private.guild_invitations
      where id = p_subject_id and status = 'pending' and expires_at > v_now for update;
    if not found then raise exception 'GUILD_INVITATION_GONE' using errcode = 'P0002'; end if;
    if p_action = 'decline' then
      update app_private.guild_invitations set status = 'declined' where id = p_subject_id;
    elsif p_action = 'withdraw' then
      if v_actor.guild_id is distinct from v_guild_id or v_actor.role is distinct from 'owner' then
        raise exception 'GUILD_FORBIDDEN' using errcode = '42501';
      end if;
      update app_private.guild_invitations set status = 'withdrawn' where id = p_subject_id;
    else
      if v_actor.id is not null then raise exception 'GUILD_ALREADY_MEMBER' using errcode = '23505'; end if;
      if not exists (
        select 1 from app_private.guild_members m where m.guild_id = v_guild_id
          and m.character_id = v_invitation.inviter_character_id and m.role = 'owner'
      ) or not app_private.guild_invite_allowed_v1(v_invitation.inviter_character_id, p_character_id) then
        raise exception 'GUILD_INVITATION_GONE' using errcode = 'P0002';
      end if;
      if (select count(*) from app_private.guild_members where guild_id = v_guild_id) >= 24 then
        raise exception 'GUILD_FULL' using errcode = '54000';
      end if;
      insert into app_private.guild_members (guild_id, character_id, role)
        values (v_guild_id, p_character_id, 'member');
      update app_private.guild_invitations set status = case when id = p_subject_id then 'accepted' else 'withdrawn' end
        where recipient_character_id = p_character_id and status = 'pending';
    end if;
    return public.guild_state_v1(p_user_id, p_character_id);
  end if;

  if v_actor.guild_id is distinct from v_guild_id then
    raise exception 'GUILD_FORBIDDEN' using errcode = '42501';
  end if;
  if p_action = 'leave' then
    if p_subject_id is distinct from v_actor.id then raise exception 'GUILD_CHANGED' using errcode = 'P0002'; end if;
    if v_actor.role = 'owner' and exists (
      select 1 from app_private.guild_members where guild_id = v_guild_id and id <> v_actor.id
    ) then raise exception 'GUILD_TRANSFER_FIRST' using errcode = '22023'; end if;
    delete from app_private.guild_members where id = v_actor.id;
  else
    if v_actor.role is distinct from 'owner' then raise exception 'GUILD_FORBIDDEN' using errcode = '42501'; end if;
    if p_action = 'invite' then
      if not app_private.guild_invite_allowed_v1(p_character_id, v_target)
         or exists (select 1 from app_private.guild_members where character_id = v_target) then
        raise exception 'GUILD_INVITE_UNAVAILABLE' using errcode = '42501';
      end if;
      if (select count(*) from app_private.guild_members where guild_id = v_guild_id) >= 24 then
        raise exception 'GUILD_FULL' using errcode = '54000';
      end if;
      if exists (select 1 from app_private.guild_invitations i
        where i.guild_id = v_guild_id and i.recipient_character_id = v_target
          and i.status = 'pending' and i.expires_at > v_now) then
        return public.guild_state_v1(p_user_id, p_character_id);
      end if;
      if (select count(*) from app_private.guild_invitations i
          join public.characters c on c.id = i.inviter_character_id
          where c.user_id = p_user_id and i.created_at > v_now - interval '1 hour') >= 12
        or exists (select 1 from app_private.guild_invitations i
          where i.inviter_character_id = p_character_id and i.recipient_character_id = v_target
            and i.created_at > v_now - interval '1 day') then
        raise exception 'GUILD_INVITE_LIMIT' using errcode = '54000';
      end if;
      if (select count(*) from app_private.guild_invitations i where i.recipient_character_id = v_target
          and i.status = 'pending' and i.expires_at > v_now) >= 20
        or (select count(*) from app_private.guild_invitations where guild_id = v_guild_id
          and status = 'pending' and expires_at > v_now) >= 24 then
        raise exception 'GUILD_INVITE_LIMIT' using errcode = '54000';
      end if;
      update app_private.guild_invitations set status = 'withdrawn'
        where guild_id = v_guild_id and recipient_character_id = v_target and status = 'pending';
      delete from app_private.guild_invitations
        where inviter_character_id = p_character_id and created_at < v_now - interval '30 days';
      insert into app_private.guild_invitations (guild_id, inviter_character_id, recipient_character_id, created_at, expires_at)
        values (v_guild_id, p_character_id, v_target, v_now, v_now + interval '7 days');
    else
      select * into v_subject from app_private.guild_members
        where id = p_subject_id and guild_id = v_guild_id and role = 'member';
      if not found then raise exception 'GUILD_CHANGED' using errcode = 'P0002'; end if;
      if p_action = 'remove' then
        delete from app_private.guild_members where id = v_subject.id;
      else
        if not app_private.guild_playable_v1(v_subject.character_id)
           or app_private.chat_is_blocked_v1(p_character_id, v_subject.character_id) then
          raise exception 'GUILD_CHANGED' using errcode = 'P0002';
        end if;
        update app_private.guild_members set role = 'member' where id = v_actor.id;
        update app_private.guild_members set role = 'owner' where id = v_subject.id;
        update app_private.guild_invitations set status = 'withdrawn'
          where guild_id = v_guild_id and status = 'pending';
      end if;
    end if;
  end if;

  return public.guild_state_v1(p_user_id, p_character_id);
end;
$$;

revoke all on function app_private.guild_playable_v1(uuid),
  app_private.guild_assert_actor_v1(uuid, uuid), app_private.guild_invite_allowed_v1(uuid, uuid),
  app_private.guild_cancel_blocked_invites_v1(), app_private.guild_lock_before_character_delete_v1(),
  app_private.guild_handle_owner_departure_v1()
  from public, anon, authenticated, service_role;
revoke all on function public.guild_state_v1(uuid, uuid),
  public.guild_command_v1(uuid, uuid, text, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.guild_state_v1(uuid, uuid),
  public.guild_command_v1(uuid, uuid, text, uuid, uuid, text) to service_role;

commit;
