begin;

-- Use a new trip grid and API version. The existing application can still
-- issue its old bookings while the new build is staged.
create function app_private.world_ferry_departure_v3(p_direction text, p_now bigint)
returns bigint language sql immutable strict set search_path = '' as $$
  select (floor((p_now - offset_ms)::numeric / interval_ms)::bigint + 1) * interval_ms + offset_ms
  from (values
    ('outbound', 90000, 1200000), ('return', 690000, 1200000),
    ('asterwake-outbound', 390000, 600000), ('asterwake-return', 90000, 600000)
  ) schedule(direction, offset_ms, interval_ms)
  where direction = p_direction;
$$;

revoke all on function app_private.world_ferry_departure_v3(text,bigint)
  from public, anon, authenticated, service_role;

do $migration$
declare
  legacy text := pg_get_functiondef('public.commit_world_ferry_v3(uuid,uuid,bigint,uuid,text,text,bigint)'::regprocedure);
  regional text := pg_get_functiondef('public.commit_world_isola_ferry_v1(uuid,uuid,bigint,uuid,text,text,text,bigint)'::regprocedure);
  window_check constant text := '    if p_departure_at is distinct from v_departure then';
  honor_ticket constant text := $body$    -- An active booking from before the cutover keeps its sailing time.
    v_ticket := v_world.state->'ferryTicket';
    if p_kind = 'board-ferry' and (v_ticket->>'departureAt')::bigint > v_now then
      v_departure := (v_ticket->>'departureAt')::bigint;
    end if;
    if p_departure_at is distinct from v_departure then$body$;
begin
  if strpos(legacy,window_check) = 0 or strpos(regional,window_check) = 0
    or strpos(legacy,'world_ferry_departure_v2(v_direction, v_now)') = 0
    or strpos(legacy,'v_departure - 600000') = 0
    or strpos(legacy,'v_departure + 1500000') = 0
    or strpos(regional,'v_departure+1500000') = 0
    or strpos(regional,'v_departure - 600000') = 0
    or strpos(regional,'(v_service.offset_ms + 2100000) % 4200000') = 0
    or strpos(regional,'numeric / 4200000)::bigint + 1) * 4200000') = 0 then
    raise exception 'WORLD_FERRY_TIMETABLE_PREDECESSOR';
  end if;
  legacy := replace(legacy,'public.commit_world_ferry_v3(', 'public.commit_world_ferry_v4(');
  legacy := replace(legacy,'world_ferry_departure_v2(v_direction, v_now)','world_ferry_departure_v3(v_direction, v_now)');
  legacy := replace(legacy,window_check,honor_ticket);
  legacy := replace(legacy,'v_departure - 600000',
    'v_departure - (case when v_departure % 60000 = 0 then 600000 when v_direction in (''outbound'', ''return'') then 300000 else 120000 end)');
  legacy := replace(legacy,'v_departure + 1500000',
    'v_departure + (case when v_departure % 60000 = 0 then 1500000 when v_direction in (''outbound'', ''return'') then 300000 else 180000 end)');
  execute legacy;
  regional := replace(regional,'public.commit_world_isola_ferry_v1(', 'public.commit_world_isola_ferry_v2(');
  regional := replace(regional,'v_offset := v_service.offset_ms;', 'v_offset := (v_service.offset_ms + 30000) % 600000;');
  regional := replace(regional,'(v_service.offset_ms + 2100000) % 4200000','(v_service.offset_ms + 330000) % 600000');
  regional := replace(regional,'numeric / 4200000)::bigint + 1) * 4200000','numeric / 600000)::bigint + 1) * 600000');
  regional := replace(regional,window_check,honor_ticket);
  regional := replace(regional,'v_departure - 600000','v_departure - (case when v_departure % 60000 = 0 then 600000 else 120000 end)');
  regional := replace(regional,'v_departure+1500000','v_departure + (case when v_departure % 60000 = 0 then 1500000 else 180000 end)');
  execute regional;
end;
$migration$;

create function public.cancel_world_ferry_booking_v1(
  p_user_id uuid, p_character_id uuid, p_expected_version bigint, p_command_id uuid,
  p_request_fingerprint text, p_direction text, p_departure_at bigint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_world app_private.character_world_state%rowtype;
  v_receipt text;
  v_ticket jsonb;
  v_state jsonb;
begin
  if p_user_id is null or p_character_id is null or p_expected_version is null
    or p_command_id is null or p_request_fingerprint is null or p_direction is null
    or p_departure_at is null then
    raise exception 'WORLD_INVALID_COMMAND' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 1));
  perform 1 from public.characters c where c.user_id=p_user_id and c.id=p_character_id for update;
  if not found or exists (
    select 1 from app_private.character_deletion_requests d where d.character_id=p_character_id
  ) then
    raise exception 'WORLD_NOT_OWNED' using errcode = '42501';
  end if;
  select * into v_world from app_private.character_world_state w
    where w.character_id=p_character_id for update;
  if not found then raise exception 'WORLD_STATE_UNAVAILABLE'; end if;
  select r.request_fingerprint into v_receipt from app_private.world_ferry_receipts r
    where r.character_id=p_character_id and r.command_id=p_command_id;
  if found then
    if v_receipt is distinct from p_request_fingerprint then
      raise exception 'WORLD_COMMAND_CONFLICT' using errcode = '22023';
    end if;
    return v_world.state;
  end if;
  if v_world.last_command_id = p_command_id then
    raise exception 'WORLD_COMMAND_CONFLICT' using errcode = '22023';
  end if;
  if (v_world.state->>'version')::bigint is distinct from p_expected_version then
    raise exception 'WORLD_STALE_VERSION' using errcode = 'PT409';
  end if;
  v_ticket := v_world.state->'ferryTicket';
  if (v_world.state->'ferry' is not null and v_world.state->'ferry' <> 'null'::jsonb)
    or (v_ticket->>'departureAt')::bigint is distinct from p_departure_at
    or v_ticket->>'direction' is distinct from p_direction
    or p_departure_at <= app_private.world_ferry_now_v1() then
    raise exception 'WORLD_FERRY_CANCEL_UNAVAILABLE' using errcode = '22023';
  end if;

  -- Reservations never credit the wallet. Cancellation only removes this ticket.
  v_state := (v_world.state - 'ferryTicket') || jsonb_build_object('version',p_expected_version + 1);
  update app_private.character_world_state w set state=v_state,last_command_id=p_command_id,
    last_command_fingerprint=p_request_fingerprint,last_seen_at=clock_timestamp()
    where w.character_id=p_character_id;
  delete from app_private.world_ferry_receipts r where r.character_id=p_character_id
    and r.created_at < clock_timestamp() - interval '7 days';
  insert into app_private.world_ferry_receipts(character_id,command_id,request_fingerprint)
    values(p_character_id,p_command_id,p_request_fingerprint);
  return v_state;
end;
$$;

revoke all on function public.commit_world_ferry_v4(uuid,uuid,bigint,uuid,text,text,bigint),
  public.commit_world_isola_ferry_v2(uuid,uuid,bigint,uuid,text,text,text,bigint),
  public.cancel_world_ferry_booking_v1(uuid,uuid,bigint,uuid,text,text,bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.commit_world_ferry_v4(uuid,uuid,bigint,uuid,text,text,bigint),
  public.commit_world_isola_ferry_v2(uuid,uuid,bigint,uuid,text,text,text,bigint),
  public.cancel_world_ferry_booking_v1(uuid,uuid,bigint,uuid,text,text,bigint)
  to service_role;

commit;
