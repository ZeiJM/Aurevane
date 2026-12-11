begin;

create table app_private.parties (
  id uuid primary key default gen_random_uuid(),
  last_invited_at timestamptz,
  ready_check_id uuid,
  ready_expires_at timestamptz,
  ready_roster uuid[],
  check ((ready_check_id is null and ready_expires_at is null and ready_roster is null)
    or (ready_check_id is not null and ready_expires_at is not null and ready_roster is not null
      and cardinality(ready_roster) between 2 and 3))
);

create table app_private.party_members (
  user_id uuid primary key references public.player_profiles(user_id) on delete cascade,
  character_id uuid not null unique references public.characters(id) on delete cascade,
  party_id uuid not null references app_private.parties(id) on delete cascade,
  joined_order bigint generated always as identity,
  ready_check_id uuid
);
create index party_members_roster_idx on app_private.party_members(party_id, joined_order);

create table app_private.party_invitations (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references app_private.parties(id) on delete cascade,
  inviter_character_id uuid not null references app_private.party_members(character_id) on delete cascade,
  target_character_id uuid not null references public.characters(id) on delete cascade,
  expires_at timestamptz not null,
  unique (party_id, target_character_id),
  check (inviter_character_id <> target_character_id)
);
create index party_invitations_inbox_idx on app_private.party_invitations(target_character_id, expires_at);
create index party_invitations_inviter_idx on app_private.party_invitations(inviter_character_id);

alter table app_private.parties enable row level security;
alter table app_private.party_members enable row level security;
alter table app_private.party_invitations enable row level security;
revoke all on table app_private.parties, app_private.party_members, app_private.party_invitations
  from public, anon, authenticated;

create function app_private.party_invite_allowed_v1(
  p_party_id uuid, p_inviter uuid, p_target uuid
) returns boolean
language sql stable set search_path = pg_catalog, app_private
as $$
  select app_private.chat_are_friends_v1(p_inviter, p_target)
    and not exists (
      select 1 from app_private.party_members m where m.party_id = p_party_id
        and app_private.chat_is_blocked_v1(m.character_id, p_target)
    )
$$;

create function app_private.party_roster_v1(p_party_id uuid)
returns uuid[]
language sql stable set search_path = pg_catalog, app_private
as $$
  select coalesce(array_agg(m.character_id order by m.joined_order), '{}'::uuid[])
  from app_private.party_members m where m.party_id = p_party_id
$$;

create function app_private.party_view_v1(p_user_id uuid, p_character_id uuid)
returns jsonb
language sql stable set search_path = pg_catalog, public, app_private
as $$
  with membership as (
    select m.party_id, m.character_id, c.name
    from app_private.party_members m join public.characters c on c.id = m.character_id
    where m.user_id = p_user_id
  ), current_party as (
    select p.*, app_private.party_roster_v1(p.id) as roster
    from app_private.parties p join membership m on m.party_id = p.id
    where m.character_id = p_character_id
  ), visible_party as (
    select p.*, case when p.ready_expires_at > statement_timestamp() and p.ready_roster = p.roster
      then p.ready_check_id end as active_check_id
    from current_party p
  )
  select jsonb_build_object(
    'otherCharacterName', (select name from membership where character_id <> p_character_id),
    'otherCharacterPartyId', (select party_id from membership where character_id <> p_character_id),
    'party', (
      select jsonb_build_object(
        'id', p.id,
        'leaderCharacterId', p.roster[1],
        'members', (
          select jsonb_agg(jsonb_build_object('characterId', m.character_id, 'name', c.name,
            'ready', coalesce(m.ready_check_id = p.active_check_id, false)) order by m.joined_order)
          from app_private.party_members m join public.characters c on c.id = m.character_id
          where m.party_id = p.id
        ),
        'readyCheck', case when p.active_check_id is not null then
          jsonb_build_object('id', p.active_check_id, 'expiresAt', p.ready_expires_at) end,
        'sentInvitations', case when p.roster[1] = p_character_id then coalesce((
          select jsonb_agg(jsonb_build_object('id', i.id, 'characterName', c.name,
            'expiresAt', i.expires_at) order by i.expires_at, i.id)
          from app_private.party_invitations i join public.characters c on c.id = i.target_character_id
          where i.party_id = p.id and i.expires_at > statement_timestamp()
        ), '[]'::jsonb) else '[]'::jsonb end
      ) from visible_party p
    ),
    'invitations', case when not exists (select 1 from membership) then coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'partyId', i.party_id, 'fromName', c.name,
        'expiresAt', i.expires_at) order by i.expires_at, i.id)
      from app_private.party_invitations i join public.characters c on c.id = i.inviter_character_id
      where i.target_character_id = p_character_id and i.expires_at > statement_timestamp()
        and not exists (select 1 from app_private.character_deletion_requests d where d.character_id = c.id)
        and app_private.party_invite_allowed_v1(i.party_id, i.inviter_character_id, p_character_id)
    ), '[]'::jsonb) else '[]'::jsonb end
  )
$$;

create function public.read_party_v1(p_user_id uuid, p_character_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, public, app_private
as $$
begin
  perform app_private.chat_assert_owner_v1(p_user_id, p_character_id);
  return app_private.party_view_v1(p_user_id, p_character_id);
end;
$$;

create function public.update_party_v1(
  p_user_id uuid, p_character_id uuid, p_action text, p_party_id uuid default null,
  p_invite_id uuid default null, p_target_name_key text default null,
  p_check_id uuid default null, p_ready boolean default null
) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, app_private
as $$
declare
  v_membership app_private.party_members;
  v_party app_private.parties;
  v_invite app_private.party_invitations;
  v_roster uuid[];
  v_target public.characters;
  v_new_party_id uuid;
  v_now timestamptz;
begin
  perform app_private.chat_assert_owner_v1(p_user_id, p_character_id);
  -- Serialize the caller's account membership across all their characters and parties.
  perform pg_advisory_xact_lock(hashtextextended('party-account:' || p_user_id::text, 0));
  select * into v_membership from app_private.party_members where user_id = p_user_id;

  if p_action = 'create' then
    if v_membership.character_id = p_character_id then
      return app_private.party_view_v1(p_user_id, p_character_id);
    end if;
    if v_membership.party_id is not null then raise exception 'PARTY_ALREADY_JOINED'; end if;
    insert into app_private.parties default values returning id into v_new_party_id;
    insert into app_private.party_members(user_id, character_id, party_id)
    values (p_user_id, p_character_id, v_new_party_id);
    return app_private.party_view_v1(p_user_id, p_character_id);
  end if;

  if p_action is null or p_action not in ('invite', 'cancelInvite', 'accept', 'decline', 'leave', 'startReady', 'ready') then
    raise exception 'PARTY_INVALID' using errcode = '22023';
  end if;
  if p_action = 'accept' and v_membership.party_id = p_party_id and v_membership.character_id = p_character_id then
    return app_private.party_view_v1(p_user_id, p_character_id);
  end if;
  if p_action = 'leave' and v_membership.party_id is null then
    return app_private.party_view_v1(p_user_id, p_character_id);
  end if;
  if p_action = 'decline' then
    delete from app_private.party_invitations where id = p_invite_id and party_id = p_party_id
      and target_character_id = p_character_id;
    return app_private.party_view_v1(p_user_id, p_character_id);
  end if;
  if p_action <> 'accept' and (
    v_membership.party_id is null or v_membership.party_id is distinct from p_party_id
      or (p_action <> 'leave' and v_membership.character_id is distinct from p_character_id)
  ) then
    raise exception 'PARTY_CHANGED';
  end if;

  -- The party lock serializes roster/ready transitions; a late command cannot overwrite a newer check.
  select * into v_party from app_private.parties where id = p_party_id
    and (p_action <> 'accept' or exists (select 1 from app_private.party_invitations i
      where i.id = p_invite_id and i.party_id = p_party_id and i.target_character_id = p_character_id))
    for update;
  if not found then
    if p_action = 'accept' then raise exception 'PARTY_INVITE_UNAVAILABLE'; end if;
    raise exception 'PARTY_CHANGED';
  end if;
  v_roster := app_private.party_roster_v1(p_party_id);
  v_now := clock_timestamp();

  if p_action = 'leave' then
    delete from app_private.party_members where user_id = p_user_id and party_id = p_party_id;
    if cardinality(v_roster) = 1 then delete from app_private.parties where id = p_party_id; end if;
  elsif p_action = 'accept' then
    if v_membership.party_id is not null then raise exception 'PARTY_ALREADY_JOINED'; end if;
    select * into v_invite from app_private.party_invitations where id = p_invite_id
      and party_id = p_party_id and target_character_id = p_character_id;
    if v_invite.id is null or v_invite.expires_at <= v_now or v_roster[1] is distinct from v_invite.inviter_character_id
      or exists (select 1 from app_private.character_deletion_requests d where d.character_id = v_invite.inviter_character_id)
    then
      raise exception 'PARTY_INVITE_UNAVAILABLE';
    end if;
    perform app_private.chat_lock_pair_v1(v_invite.inviter_character_id, p_character_id);
    if not app_private.party_invite_allowed_v1(p_party_id, v_invite.inviter_character_id, p_character_id)
      or v_invite.expires_at <= clock_timestamp() then
      raise exception 'PARTY_INVITE_UNAVAILABLE';
    end if;
    if cardinality(v_roster) >= 3 then raise exception 'PARTY_FULL'; end if;
    insert into app_private.party_members(user_id, character_id, party_id)
    values (p_user_id, p_character_id, p_party_id);
    delete from app_private.party_invitations where id = p_invite_id;
    if cardinality(v_roster) = 2 then
      delete from app_private.party_invitations where party_id = p_party_id;
    end if;
  elsif p_action = 'ready' then
    if p_check_id is null or v_party.ready_check_id is distinct from p_check_id
      or v_party.ready_expires_at <= v_now or v_party.ready_roster is distinct from v_roster then
      raise exception 'PARTY_READY_CHANGED';
    end if;
    if p_ready is null then raise exception 'PARTY_INVALID' using errcode = '22023'; end if;
    update app_private.party_members set ready_check_id = case when p_ready then p_check_id end
    where user_id = p_user_id and party_id = p_party_id;
  else
    if v_roster[1] is distinct from p_character_id then
      raise exception 'PARTY_LEADER_REQUIRED' using errcode = '42501';
    end if;
    if p_action = 'startReady' then
      if v_party.ready_expires_at > v_now and v_party.ready_roster = v_roster then
        return app_private.party_view_v1(p_user_id, p_character_id);
      end if;
      if cardinality(v_roster) < 2 then raise exception 'PARTY_READY_NEEDS_TEAM'; end if;
      update app_private.parties set ready_check_id = gen_random_uuid(),
        ready_expires_at = v_now + interval '5 minutes', ready_roster = v_roster where id = p_party_id;
    elsif p_action = 'cancelInvite' then
      delete from app_private.party_invitations where id = p_invite_id and party_id = p_party_id;
    elsif p_action = 'invite' then
      if cardinality(v_roster) >= 3 then raise exception 'PARTY_FULL'; end if;
      select * into v_target from public.characters c where c.name_key = p_target_name_key
        and not exists (select 1 from app_private.character_deletion_requests d where d.character_id = c.id);
      if v_target.id is null or v_target.user_id = p_user_id
        or exists (select 1 from app_private.party_members m where m.user_id = v_target.user_id)
      then
        raise exception 'PARTY_TARGET_UNAVAILABLE';
      end if;
      perform app_private.chat_lock_pair_v1(p_character_id, v_target.id);
      if not app_private.party_invite_allowed_v1(p_party_id, p_character_id, v_target.id) then
        raise exception 'PARTY_TARGET_UNAVAILABLE';
      end if;
      v_now := clock_timestamp();
      delete from app_private.party_invitations where party_id = p_party_id and expires_at <= v_now;
      if exists (select 1 from app_private.party_invitations where party_id = p_party_id
        and target_character_id = v_target.id) then
        return app_private.party_view_v1(p_user_id, p_character_id);
      end if;
      if (select count(*) from app_private.party_invitations where party_id = p_party_id) >= 2 then
        raise exception 'PARTY_INVITE_LIMIT';
      end if;
      if v_party.last_invited_at > v_now - interval '5 seconds' then raise exception 'PARTY_INVITE_RATE'; end if;
      insert into app_private.party_invitations(party_id, inviter_character_id, target_character_id, expires_at)
      values (p_party_id, p_character_id, v_target.id, v_now + interval '15 minutes');
      update app_private.parties set last_invited_at = v_now where id = p_party_id;
    end if;
  end if;
  if p_action in ('leave', 'accept') then
    update app_private.parties set ready_check_id = null, ready_expires_at = null, ready_roster = null
    where id = p_party_id and ready_check_id is not null;
  end if;
  return app_private.party_view_v1(p_user_id, p_character_id);
end;
$$;

revoke all on function app_private.party_invite_allowed_v1(uuid, uuid, uuid),
  app_private.party_roster_v1(uuid), app_private.party_view_v1(uuid, uuid)
from public, anon, authenticated;
revoke all on function public.read_party_v1(uuid, uuid),
  public.update_party_v1(uuid, uuid, text, uuid, uuid, text, uuid, boolean)
from public, anon, authenticated;
grant execute on function public.read_party_v1(uuid, uuid),
  public.update_party_v1(uuid, uuid, text, uuid, uuid, text, uuid, boolean)
to service_role;

commit;
