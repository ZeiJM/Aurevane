begin;

create function public.chat_inbox_v2(
  p_user_id uuid, p_character_id uuid, p_village_key text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inbox jsonb;
  v_public_unread integer;
begin
  v_inbox := public.chat_inbox_v1(p_user_id, p_character_id);

  select count(*)::integer into v_public_unread
  from (values
    ('world'::text),
    (case when p_village_key ~ '^village:[a-z0-9][a-z0-9-]{0,59}$' then p_village_key end)
  ) as rooms(room_key)
  left join app_private.chat_reads reads
    on reads.character_id = p_character_id and reads.channel_key = rooms.room_key
  join app_private.current_chat_messages_v1 messages
    on messages.channel_key = rooms.room_key and messages.id > coalesce(reads.last_read_id, 0)
  where messages.kind = 'chat'
    and messages.sender_character_id is distinct from p_character_id
    and not exists (
      select 1 from app_private.chat_blocks blocks
      where blocks.blocker_character_id = p_character_id
        and blocks.blocked_character_id = messages.sender_character_id
    );

  return v_inbox || pg_catalog.jsonb_build_object('publicUnread', v_public_unread);
end;
$$;

revoke all on function public.chat_inbox_v2(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.chat_inbox_v2(uuid, uuid, text) to service_role;

commit;
