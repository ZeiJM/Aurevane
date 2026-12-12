begin;

create table app_private.ranked_duel_queue (
  user_id uuid primary key references auth.users(id) on delete cascade,
  character_id uuid not null references public.characters(id) on delete cascade,
  queued_at timestamptz not null,
  expires_at timestamptz not null
);
create index ranked_duel_queue_expiry_idx on app_private.ranked_duel_queue(expires_at);

create table app_private.ranked_duel_matches (
  lobby_id uuid primary key references app_private.pvp_lobbies(id) on delete cascade,
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade check (user_a <> user_b),
  queued_a_at timestamptz not null,
  queued_b_at timestamptz not null,
  offered_at timestamptz not null,
  offer_expires_at timestamptz not null,
  accepted_a_at timestamptz,
  accepted_b_at timestamptz,
  cancelled_at timestamptz,
  settled_at timestamptz,
  winner_team text check (winner_team in ('team:0', 'team:1')),
  rating_change_a integer
);
create index ranked_duel_matches_expiry_idx
  on app_private.ranked_duel_matches(offer_expires_at) where cancelled_at is null and settled_at is null;
create index ranked_duel_matches_user_a_idx on app_private.ranked_duel_matches(user_a, offered_at desc);
create index ranked_duel_matches_user_b_idx on app_private.ranked_duel_matches(user_b, offered_at desc);

create table app_private.ranked_duel_ratings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  rating integer not null default 1000 check (rating >= 0),
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0
);

alter table app_private.ranked_duel_queue enable row level security;
alter table app_private.ranked_duel_matches enable row level security;
alter table app_private.ranked_duel_ratings enable row level security;

revoke all on app_private.ranked_duel_queue, app_private.ranked_duel_matches,
  app_private.ranked_duel_ratings from public, anon, authenticated, service_role;

create function app_private.ranked_duel_character_eligible_v1(p_user_id uuid, p_character_id uuid)
returns boolean language sql stable set search_path = ''
as $$
  select exists (
    select 1 from public.characters c join auth.users u on u.id = c.user_id
    where c.id = p_character_id and c.user_id = p_user_id
      and (u.banned_until is null or u.banned_until <= statement_timestamp())
      and not exists (
        select 1 from app_private.character_deletion_requests request
        where request.character_id = c.id
      )
  )
$$;

create function public.update_ranked_duel_queue_v1(
  p_user_id uuid, p_character_id uuid, p_action text, p_offer_id uuid default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz;
  v_match app_private.ranked_duel_matches%rowtype;
  v_queue app_private.ranked_duel_queue%rowtype;
  v_opponent app_private.ranked_duel_queue%rowtype;
  v_rating app_private.ranked_duel_ratings%rowtype;
  v_me_first boolean;
  v_lobby_id uuid;
  v_battle_id uuid;
  v_state text := 'idle';
begin
  if p_action is null or p_action not in ('status', 'join', 'leave', 'accept', 'decline', 'launch') then
    raise exception using errcode = '22023', message = 'RANKED_ACTION_INVALID';
  end if;
  if not app_private.ranked_duel_character_eligible_v1(p_user_id, p_character_id) then
    raise exception using errcode = '42501', message = 'RANKED_CHARACTER_NOT_OWNED';
  end if;

  -- One short transaction serializes pairing, cancellation and ready checks for the pilot.
  perform pg_advisory_xact_lock(hashtextextended('aurevane:ranked-duel-queue', 0));
  v_now := clock_timestamp();
  delete from app_private.ranked_duel_queue where expires_at <= v_now;
  with expired as (
    update app_private.ranked_duel_matches m set cancelled_at = v_now
    from app_private.pvp_lobbies l
    where l.id = m.lobby_id and l.status = 'waiting'
      and m.cancelled_at is null and m.offer_expires_at <= v_now
    returning m.lobby_id
  )
  update app_private.pvp_lobbies set status = 'cancelled', updated_at = v_now
  where id in (select lobby_id from expired);
  select * into v_rating from app_private.ranked_duel_ratings where user_id = p_user_id;

  select m.* into v_match
  from app_private.ranked_duel_matches m
  join app_private.pvp_lobbies l on l.id = m.lobby_id
  join app_private.pvp_lobby_members member on member.lobby_id = l.id
    and member.user_id = p_user_id and member.character_id = p_character_id
  left join app_private.battle_sessions b on b.id = l.battle_session_id
  where (m.user_a = p_user_id or m.user_b = p_user_id)
    and m.cancelled_at is null
    and ((l.status = 'waiting' and m.offer_expires_at > v_now) or b.lifecycle = 'active')
  order by m.offered_at desc
  limit 1
  for update of l;

  if found then
    v_lobby_id := v_match.lobby_id;
    select l.battle_session_id into v_battle_id from app_private.pvp_lobbies l where l.id = v_lobby_id;
    v_me_first := p_user_id = v_match.user_a;
    if v_battle_id is not null then
      v_state := 'battle';
    elsif p_action = 'decline' and p_offer_id = v_lobby_id then
      update app_private.ranked_duel_matches set cancelled_at = v_now where lobby_id = v_lobby_id;
      update app_private.pvp_lobbies set status = 'cancelled', updated_at = v_now where id = v_lobby_id;
      v_lobby_id := null;
    else
      if p_action = 'accept' and p_offer_id = v_lobby_id then
        update app_private.ranked_duel_matches
        set accepted_a_at = case when v_me_first then coalesce(accepted_a_at, v_now) else accepted_a_at end,
            accepted_b_at = case when not v_me_first then coalesce(accepted_b_at, v_now) else accepted_b_at end,
            offer_expires_at = case
              when (v_me_first and accepted_a_at is null and accepted_b_at is not null)
                or (not v_me_first and accepted_b_at is null and accepted_a_at is not null)
              then greatest(offer_expires_at, v_now + interval '15 seconds')
              else offer_expires_at
            end
        where lobby_id = v_lobby_id
        returning * into v_match;
      end if;
      v_state := case
        when v_match.accepted_a_at is not null and v_match.accepted_b_at is not null then 'ready'
        when case when v_me_first then v_match.accepted_a_at else v_match.accepted_b_at end is not null
          then 'accepted'
        else 'offered'
      end;
    end if;
  elsif p_action = 'leave' then
    delete from app_private.ranked_duel_queue where user_id = p_user_id;
  elsif p_action in ('join', 'status') then
    if exists (select 1 from public.get_active_battle_for_user_v1(p_user_id))
      or exists (select 1 from public.get_active_spectating_for_user_v1(p_user_id)) then
      delete from app_private.ranked_duel_queue where user_id = p_user_id;
      v_state := 'busy';
    elsif exists (
      select 1 from app_private.ranked_duel_matches m
      join app_private.pvp_lobbies l on l.id = m.lobby_id
      where (m.user_a = p_user_id or m.user_b = p_user_id)
        and m.cancelled_at is null and l.status = 'waiting' and m.offer_expires_at > v_now
    ) then
      v_state := 'busy';
    else
      if p_action = 'join' then
        insert into app_private.ranked_duel_queue(user_id, character_id, queued_at, expires_at)
        values (p_user_id, p_character_id, v_now, v_now + interval '30 seconds')
        on conflict (user_id) do update
        set character_id = excluded.character_id,
            queued_at = case when ranked_duel_queue.character_id = excluded.character_id
              then ranked_duel_queue.queued_at else excluded.queued_at end,
            expires_at = excluded.expires_at
        returning * into v_queue;
      else
        update app_private.ranked_duel_queue set expires_at = v_now + interval '30 seconds'
        where user_id = p_user_id and character_id = p_character_id
        returning * into v_queue;
      end if;

      if v_queue.user_id is not null then
        v_state := 'queued';
        select q.* into v_opponent
        from app_private.ranked_duel_queue q
        left join app_private.ranked_duel_ratings r on r.user_id = q.user_id
        where q.user_id <> p_user_id and q.expires_at > v_now
          and abs(coalesce(r.rating, 1000) - coalesce(v_rating.rating, 1000)) <=
            150 + least(5, floor(extract(epoch from
              (v_now - least(v_queue.queued_at, q.queued_at))) / 15)) * 50
          and app_private.ranked_duel_character_eligible_v1(q.user_id, q.character_id)
          and not exists (select 1 from public.get_active_battle_for_user_v1(q.user_id))
          and not exists (select 1 from public.get_active_spectating_for_user_v1(q.user_id))
        order by q.queued_at, q.user_id
        limit 1;

        if found then
          v_me_first := random() < 0.5;
          -- Reuse the existing lobby key allocator and normal participant seats.
          v_lobby_id := public.create_pvp_lobby_v1(p_user_id, p_character_id, '1v1', 1, 1);
          if not v_me_first then
            update app_private.pvp_lobby_members set team_index = 1 where lobby_id = v_lobby_id;
          end if;
          update app_private.pvp_lobby_members set ready = true where lobby_id = v_lobby_id;
          insert into app_private.pvp_lobby_members(lobby_id, user_id, character_id, team_index, seat_index, ready)
          values (v_lobby_id, v_opponent.user_id, v_opponent.character_id,
            case when v_me_first then 1 else 0 end, 0, true);
          insert into app_private.ranked_duel_matches(
            lobby_id, user_a, user_b, queued_a_at, queued_b_at, offered_at, offer_expires_at
          ) values (
            v_lobby_id,
            case when v_me_first then p_user_id else v_opponent.user_id end,
            case when v_me_first then v_opponent.user_id else p_user_id end,
            case when v_me_first then v_queue.queued_at else v_opponent.queued_at end,
            case when v_me_first then v_opponent.queued_at else v_queue.queued_at end,
            v_now, v_now + interval '30 seconds'
          ) returning * into v_match;
          delete from app_private.ranked_duel_queue where user_id in (p_user_id, v_opponent.user_id);
          v_state := 'offered';
        end if;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'state', v_state,
    'rating', coalesce(v_rating.rating, 1000),
    'wins', coalesce(v_rating.wins, 0),
    'losses', coalesce(v_rating.losses, 0),
    'draws', coalesce(v_rating.draws, 0),
    'offerId', case when v_state in ('offered', 'accepted', 'ready') then v_lobby_id end,
    'offerExpiresAt', case when v_state in ('offered', 'accepted', 'ready') then v_match.offer_expires_at end,
    'battleSessionId', v_battle_id
  );
end;
$$;

create function app_private.guard_ranked_duel_lobby_details_v1()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if pg_trigger_depth() = 1 and exists (
    select 1 from app_private.ranked_duel_matches m
    where m.lobby_id = case when tg_op = 'DELETE' then old.lobby_id else new.lobby_id end
  ) then
    raise exception using errcode = '42501', message = 'RANKED_LOBBY_IS_MANAGED';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger guard_ranked_duel_lobby_members
before insert or update or delete on app_private.pvp_lobby_members
for each row execute function app_private.guard_ranked_duel_lobby_details_v1();
create trigger guard_ranked_duel_lobby_settings
before insert or update or delete on app_private.pvp_lobby_settings
for each row execute function app_private.guard_ranked_duel_lobby_details_v1();

create function app_private.guard_ranked_duel_lobby_transition_v1()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_match app_private.ranked_duel_matches%rowtype;
begin
  select * into v_match from app_private.ranked_duel_matches where lobby_id = old.id;
  if not found then return new; end if;
  if new.status = 'cancelled' and v_match.cancelled_at is not null then return new; end if;
  if new.status = 'active'
    and v_match.cancelled_at is null and v_match.offer_expires_at > clock_timestamp()
    and v_match.accepted_a_at is not null and v_match.accepted_b_at is not null
    and exists (
      select 1 from app_private.battle_sessions b where b.id = new.battle_session_id
        and b.current_snapshot->'rankedDuelPolicyVersion' = '1'::jsonb
    )
  then return new; end if;
  raise exception using errcode = '42501', message = 'RANKED_LOBBY_IS_MANAGED';
end;
$$;
create trigger guard_ranked_duel_lobby_transition
before update of status on app_private.pvp_lobbies
for each row when (old.status = 'waiting')
execute function app_private.guard_ranked_duel_lobby_transition_v1();

create function public.create_ranked_duel_session_v1(
  p_actor_user_id uuid, p_lobby_id uuid, p_battle_id text, p_rules_version integer,
  p_content_version integer, p_initial_snapshot jsonb, p_participants jsonb,
  p_start_snapshot jsonb default null, p_initial_events jsonb default null,
  p_privacy_journal jsonb default null
)
returns table(battle_session_id uuid,battle_version bigint,snapshot jsonb,created_at timestamptz,battle_key text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_match app_private.ranked_duel_matches%rowtype;
  v_lobby app_private.pvp_lobbies%rowtype;
  v_policy constant jsonb := '{"rankedDuelPolicyVersion":1}';
begin
  select * into v_lobby from app_private.pvp_lobbies where id = p_lobby_id for update;
  select * into v_match from app_private.ranked_duel_matches where lobby_id = p_lobby_id;
  if not found or p_actor_user_id is null or p_actor_user_id not in (v_match.user_a, v_match.user_b) then
    raise exception using errcode = '42501', message = 'RANKED_MATCH_UNAVAILABLE';
  end if;

  if v_lobby.status = 'waiting' then
    if v_match.cancelled_at is not null or v_match.offer_expires_at <= clock_timestamp()
      or v_match.accepted_a_at is null or v_match.accepted_b_at is null then
      raise exception using errcode = '22023', message = 'RANKED_OFFER_EXPIRED';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(least(v_match.user_a, v_match.user_b)::text, 1));
    perform pg_advisory_xact_lock(hashtextextended(greatest(v_match.user_a, v_match.user_b)::text, 1));
    if exists (
      select 1 from app_private.pvp_lobby_members m where m.lobby_id = p_lobby_id
        and not app_private.ranked_duel_character_eligible_v1(m.user_id, m.character_id)
    ) or exists (select 1 from public.get_active_battle_for_user_v1(v_match.user_a))
      or exists (select 1 from public.get_active_battle_for_user_v1(v_match.user_b))
      or exists (select 1 from public.get_active_spectating_for_user_v1(v_match.user_a))
      or exists (select 1 from public.get_active_spectating_for_user_v1(v_match.user_b)) then
      raise exception using errcode = '22023', message = 'RANKED_PLAYER_BUSY';
    end if;
  end if;
  if p_start_snapshot is null then
    return query select * from public.create_pvp_battle_session_v1(
      p_actor_user_id, p_lobby_id, p_battle_id, p_rules_version, p_content_version,
      p_initial_snapshot || v_policy, p_participants
    );
  else
    return query select * from public.create_pvp_battle_session_v2(
      p_actor_user_id, p_lobby_id, p_battle_id, p_rules_version, p_content_version,
      p_initial_snapshot || v_policy, p_participants,
      p_start_snapshot || v_policy, p_initial_events, p_privacy_journal
    );
  end if;
end;
$$;

create function app_private.settle_ranked_duel_v1()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_match app_private.ranked_duel_matches%rowtype;
  v_winner text := new.event->>'winningTeamId';
  v_rating_a integer;
  v_rating_b integer;
  v_score_a numeric;
  v_delta integer;
begin
  if not (new.event ? 'winningTeamId') or (v_winner is not null and v_winner not in ('team:0', 'team:1')) then
    return new;
  end if;
  select m.* into v_match
  from app_private.pvp_lobbies l
  join app_private.ranked_duel_matches m on m.lobby_id = l.id
  join app_private.battle_sessions b on b.id = l.battle_session_id
  where l.battle_session_id = new.battle_session_id and b.lifecycle = 'completed'
    and m.settled_at is null
  for update of m;
  if not found then return new; end if;

  insert into app_private.ranked_duel_ratings(user_id)
  select user_id from (values (v_match.user_a), (v_match.user_b)) as players(user_id) order by user_id
  on conflict (user_id) do nothing;
  perform 1 from app_private.ranked_duel_ratings
  where user_id in (v_match.user_a, v_match.user_b) order by user_id for update;

  select rating into v_rating_a from app_private.ranked_duel_ratings where user_id = v_match.user_a;
  select rating into v_rating_b from app_private.ranked_duel_ratings where user_id = v_match.user_b;
  v_score_a := case v_winner when 'team:0' then 1 when 'team:1' then 0 else 0.5 end;
  v_delta := round(32 * (v_score_a - 1 / (1 + power(10::numeric, (v_rating_b - v_rating_a) / 400.0))));
  v_delta := greatest(-v_rating_a, least(v_rating_b, v_delta));

  update app_private.ranked_duel_ratings
  set rating = rating + case when user_id = v_match.user_a then v_delta else -v_delta end,
      wins = wins + case when (v_winner = 'team:0' and user_id = v_match.user_a)
        or (v_winner = 'team:1' and user_id = v_match.user_b) then 1 else 0 end,
      losses = losses + case when (v_winner = 'team:1' and user_id = v_match.user_a)
        or (v_winner = 'team:0' and user_id = v_match.user_b) then 1 else 0 end,
      draws = draws + case when v_winner is null then 1 else 0 end
  where user_id in (v_match.user_a, v_match.user_b);
  update app_private.ranked_duel_matches set settled_at = new.created_at,
    winner_team = v_winner, rating_change_a = v_delta
  where lobby_id = v_match.lobby_id;
  return new;
end;
$$;
create trigger settle_ranked_duel
after insert on app_private.battle_events
for each row when (new.event->>'event' = 'battle_completed')
execute function app_private.settle_ranked_duel_v1();

-- Ranked pilot duels are closed to spectators at both the state reader and seat admission.
alter function public.get_pvp_spectator_view_v1(text) set schema app_private;
alter function public.join_pvp_spectator_v1(uuid, text) set schema app_private;
alter function public.get_pvp_battle_metadata_v1(uuid, uuid) set schema app_private;

create function public.get_pvp_spectator_view_v1(p_battle_key text)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select app_private.get_pvp_spectator_view_v1(p_battle_key)
  where not exists (
    select 1 from app_private.pvp_lobbies l join app_private.ranked_duel_matches m on m.lobby_id = l.id
    where l.battle_key = upper(trim(p_battle_key))
  )
$$;
create function public.join_pvp_spectator_v1(p_user_id uuid, p_battle_key text)
returns table (battle_session_id uuid) language sql security definer set search_path = ''
as $$
  select * from app_private.join_pvp_spectator_v1(p_user_id, p_battle_key)
  where not exists (
    select 1 from app_private.pvp_lobbies l join app_private.ranked_duel_matches m on m.lobby_id = l.id
    where l.battle_key = upper(trim(p_battle_key))
  )
$$;

create function public.get_pvp_battle_metadata_v1(p_user_id uuid, p_battle_session_id uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select app_private.get_pvp_battle_metadata_v1(p_user_id, p_battle_session_id)
    || jsonb_build_object('ranked_duel', exists (
      select 1 from app_private.pvp_lobbies l join app_private.ranked_duel_matches m on m.lobby_id = l.id
      where l.battle_session_id = p_battle_session_id
    ))
$$;

revoke all on function app_private.get_pvp_spectator_view_v1(text),
  app_private.get_pvp_battle_metadata_v1(uuid, uuid),
  app_private.join_pvp_spectator_v1(uuid, text),
  app_private.ranked_duel_character_eligible_v1(uuid, uuid),
  app_private.guard_ranked_duel_lobby_details_v1(),
  app_private.guard_ranked_duel_lobby_transition_v1(),
  app_private.settle_ranked_duel_v1()
  from public, anon, authenticated, service_role;
revoke all on function public.update_ranked_duel_queue_v1(uuid, uuid, text, uuid),
  public.create_ranked_duel_session_v1(uuid, uuid, text, integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb),
  public.get_pvp_spectator_view_v1(text), public.join_pvp_spectator_v1(uuid, text),
  public.get_pvp_battle_metadata_v1(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.update_ranked_duel_queue_v1(uuid, uuid, text, uuid),
  public.create_ranked_duel_session_v1(uuid, uuid, text, integer, integer, jsonb, jsonb, jsonb, jsonb, jsonb),
  public.get_pvp_spectator_view_v1(text), public.join_pvp_spectator_v1(uuid, text),
  public.get_pvp_battle_metadata_v1(uuid, uuid)
  to service_role;

commit;
