begin;

create function app_private.record_ranked_duel_turn_deadline_v1()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_turn_number bigint;
  v_combatant_id text;
  v_now timestamptz;
begin
  if tg_op = 'UPDATE' and old.current_snapshot->'rankedDuelPolicyVersion' = '1'::jsonb
    and new.current_snapshot->'rankedDuelPolicyVersion' is distinct from '1'::jsonb then
    raise exception using errcode = '22023', message = 'RANKED_DUEL_POLICY_CHANGED';
  end if;
  if new.current_snapshot->'rankedDuelPolicyVersion' is distinct from '1'::jsonb then
    return new;
  end if;

  if new.lifecycle <> 'active' then
    delete from app_private.pvp_turn_clocks where battle_session_id = new.id;
    return new;
  end if;

  v_turn_number := (new.current_snapshot #>> '{tactical,battle,turnNumber}')::bigint;
  v_combatant_id := new.current_snapshot #>> '{tactical,battle,currentTurn,combatantId}';
  if v_turn_number is null or v_combatant_id is null then
    raise exception using errcode = '22023', message = 'PVP_INVALID_TURN_CLOCK_STATE';
  end if;

  -- Summons have existing automatic turn authority and do not consume a player's grace.
  if v_combatant_id like 'summon:%' then
    delete from app_private.pvp_turn_clocks where battle_session_id = new.id;
    return new;
  end if;

  v_now := clock_timestamp();
  insert into app_private.pvp_turn_clocks (
    battle_session_id, turn_number, combatant_id, deadline_at, updated_at
  ) values (new.id, v_turn_number, v_combatant_id, v_now + interval '45 seconds', v_now)
  on conflict (battle_session_id) do update
  set turn_number = excluded.turn_number,
      combatant_id = excluded.combatant_id,
      deadline_at = excluded.deadline_at,
      updated_at = excluded.updated_at
  where excluded.turn_number > app_private.pvp_turn_clocks.turn_number;
  return new;
end;
$$;

create trigger record_ranked_duel_turn_deadline
after insert or update of current_snapshot, lifecycle on app_private.battle_sessions
for each row execute function app_private.record_ranked_duel_turn_deadline_v1();

-- Initialize a ranked turn if admission v1 already ran before this migration.
update app_private.pvp_turn_clocks c
set deadline_at = c.updated_at + interval '45 seconds'
from app_private.battle_sessions s
where s.id = c.battle_session_id and s.lifecycle = 'active'
  and s.current_snapshot->'rankedDuelPolicyVersion' = '1'::jsonb;
update app_private.battle_sessions s
set current_snapshot = s.current_snapshot
where s.lifecycle = 'active' and s.current_snapshot->'rankedDuelPolicyVersion' = '1'::jsonb;

-- Retain the existing casual clock behavior and expose a read-only ranked heartbeat.
alter function public.ensure_pvp_turn_clock_v1(uuid, uuid) rename to ensure_casual_pvp_turn_clock_v1;
create function public.ensure_pvp_turn_clock_v1(p_user_id uuid, p_battle_session_id uuid)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_state record;
begin
  select s.lifecycle,
    s.current_snapshot #>> '{tactical,battle,currentTurn,combatantId}' as current_combatant_id,
    c.turn_number, c.combatant_id, c.deadline_at
  into v_state
  from app_private.battle_sessions s
  left join app_private.pvp_turn_clocks c on c.battle_session_id = s.id
    and c.turn_number = (s.current_snapshot #>> '{tactical,battle,turnNumber}')::bigint
    and c.combatant_id = s.current_snapshot #>> '{tactical,battle,currentTurn,combatantId}'
  where s.id = p_battle_session_id and s.current_snapshot->'rankedDuelPolicyVersion' = '1'::jsonb;

  if not found then
    return public.ensure_casual_pvp_turn_clock_v1(p_user_id, p_battle_session_id);
  end if;
  if not exists (
    select 1 from app_private.battle_participants p
    where p.battle_session_id = p_battle_session_id and p.user_id = p_user_id
      and p.participant_role = 'player'
  ) then
    return null;
  end if;
  if v_state.lifecycle <> 'active' then
    return jsonb_build_object('active', false, 'turn_timer_seconds', null);
  end if;
  if v_state.current_combatant_id like 'summon:%' then
    return jsonb_build_object('active', false, 'turn_timer_seconds', 45);
  end if;
  if v_state.deadline_at is null then
    raise exception using errcode = '55000', message = 'PVP_TURN_CLOCK_UNAVAILABLE';
  end if;

  return jsonb_build_object(
    'active', true,
    'turn_number', v_state.turn_number,
    'combatant_id', v_state.combatant_id,
    'deadline_at', v_state.deadline_at,
    'expired', clock_timestamp() >= v_state.deadline_at,
    'turn_timer_seconds', 45
  );
end;
$$;

revoke all on function app_private.record_ranked_duel_turn_deadline_v1() from public, anon, authenticated, service_role;
revoke all on function public.ensure_casual_pvp_turn_clock_v1(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.ensure_pvp_turn_clock_v1(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ensure_pvp_turn_clock_v1(uuid, uuid) to service_role;

commit;
