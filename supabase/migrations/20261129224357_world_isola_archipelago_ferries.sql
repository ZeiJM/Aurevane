begin;

-- Authoritative public-island services. The established Uncharted and
-- Asterwake schedules retain their directions, receipts and destinations.
create table app_private.world_isola_ferry_services (
  service_id text primary key check (service_id ~ '^[a-z]+(-[a-z]+)+$'),
  origin_sector text not null,
  origin_x integer not null check (origin_x between 0 and 12),
  origin_y integer not null check (origin_y between 0 and 8),
  destination_sector text not null,
  destination_x integer not null check (destination_x between 0 and 12),
  destination_y integer not null check (destination_y between 0 and 8),
  offset_ms bigint not null check (offset_ms between 0 and 4199999),
  check (origin_sector <> destination_sector)
);
alter table app_private.world_isola_ferry_services enable row level security;
revoke all on app_private.world_isola_ferry_services from public, anon, authenticated, service_role;

insert into app_private.world_isola_ferry_services values
  ('crown-to-starfall',      'atlas:42:30',10,3, 'atlas:39:25',5,0,  120000),
  ('starfall-to-frostmere',  'atlas:39:25',5,0,  'atlas:63:19',4,6,  540000),
  ('frostmere-to-emberreach','atlas:63:19',4,6,  'atlas:86:26',6,2,  960000),
  ('emberreach-to-verdant',  'atlas:86:26',6,2,  'atlas:74:35',0,4, 1380000),
  ('crown-to-glasswind',     'atlas:42:30',10,3, 'atlas:38:39',9,7, 1800000),
  ('verdant-to-hollow',      'atlas:74:35',0,4,  'atlas:76:44',8,4, 2220000),
  ('hollow-to-umbral',       'atlas:76:44',8,4,  'atlas:93:47',5,4, 2640000),
  ('starfall-to-asterwake',  'atlas:39:25',5,0,  'atlas:4:15',6,8,  3060000),
  ('starfall-to-greywake',   'atlas:39:25',5,0,  'atlas:126:30',6,0,3480000);

alter table app_private.world_ferry_trips drop constraint world_ferry_trips_direction_check;
alter table app_private.world_ferry_trips add constraint world_ferry_trips_direction_check check (
  direction in ('outbound', 'return', 'asterwake-outbound', 'asterwake-return')
  or direction ~ '^isola:[a-z]+(-[a-z]+)+:(forward|reverse)$'
);

create function app_private.world_isola_ferry_destination_v1(p_direction text) returns jsonb
language sql stable strict set search_path = '' as $$
  select case split_part(p_direction, ':', 3)
    when 'forward' then jsonb_build_object('sectorId',s.destination_sector,'x',s.destination_x,'y',s.destination_y)
    when 'reverse' then jsonb_build_object('sectorId',s.origin_sector,'x',s.origin_x,'y',s.origin_y)
  end
  from app_private.world_isola_ferry_services s
  where split_part(p_direction, ':', 1) = 'isola'
    and s.service_id = split_part(p_direction, ':', 2);
$$;
revoke all on function app_private.world_isola_ferry_destination_v1(text)
  from public, anon, authenticated, service_role;

-- The existing read still settles all due passages, with an additional
-- destination lookup only for private-table regional service directions.
do $migration$
declare
  definition text := pg_get_functiondef('app_private.settle_world_ferry_v1(uuid,uuid)'::regprocedure);
  anchor constant text := '  v_dock := app_private.world_ferry_dock_v1(';
  after_dock constant text := '  v_state := app_private.world_ferry_relocate_v1(v_state - ''warpedPhase'' - ''ferryTicket'', v_dock,';
begin
  if strpos(definition, anchor) = 0 or strpos(definition, after_dock) = 0 then
    raise exception 'WORLD_ISOLA_FERRY_SETTLEMENT_PREDECESSOR';
  end if;
  definition := replace(definition, anchor, $change$  if split_part(v_trip->>'direction', ':', 1) = 'isola' then
    v_dock := app_private.world_isola_ferry_destination_v1(v_trip->>'direction');
    if v_dock is null then raise exception 'WORLD_ISOLA_FERRY_DESTINATION'; end if;
  else
    v_dock := app_private.world_ferry_dock_v1($change$);
  execute replace(definition, after_dock, '  end if;' || chr(10) || after_dock);
end;
$migration$;

create function public.commit_world_isola_ferry_v1(
  p_user_id uuid, p_character_id uuid, p_expected_version bigint, p_command_id uuid,
  p_kind text, p_request_fingerprint text, p_service_id text, p_departure_at bigint
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_world app_private.character_world_state%rowtype;
  v_service app_private.world_isola_ferry_services%rowtype;
  v_position jsonb;
  v_state jsonb;
  v_trip jsonb;
  v_ticket jsonb;
  v_receipt text;
  v_block text;
  v_now bigint;
  v_offset bigint;
  v_departure bigint;
  v_direction text;
  v_sector text;
  v_side text;
begin
  if p_user_id is null or p_character_id is null or p_expected_version is null
    or p_command_id is null or p_request_fingerprint is null or p_kind is null
    or p_kind not in ('buy-ferry-boarding', 'board-ferry', 'leave-ferry') then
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
  v_block := app_private.world_block_reason_v1(p_user_id,p_character_id);
  if v_block is not null then raise exception '%', v_block using errcode = '22023'; end if;
  v_now := app_private.world_ferry_now_v1();
  v_position := v_world.state->'position';
  v_trip := v_world.state->'ferry';
  if p_kind = 'leave-ferry' then
    if split_part(v_trip->>'direction', ':', 1) is distinct from 'isola'
      or v_now >= (v_trip->>'departureAt')::bigint then
      raise exception 'WORLD_FERRY_UNDERWAY' using errcode = '22023';
    end if;
    v_state := app_private.world_ferry_relocate_v1(v_world.state,v_trip->'origin',p_expected_version);
  else
    select * into v_service from app_private.world_isola_ferry_services s where s.service_id=p_service_id;
    if not found or (v_trip is not null and v_trip <> 'null'::jsonb)
      or jsonb_array_length(coalesce(v_world.state->'route', '[]'::jsonb)) <> 0 then
      raise exception 'WORLD_FERRY_PORT' using errcode = '22023';
    end if;
    v_sector := v_position->>'sectorId';
    if v_sector = v_service.origin_sector and
      abs((v_position->>'x')::integer-v_service.origin_x) + abs((v_position->>'y')::integer-v_service.origin_y) <= 1 then
      v_side := 'forward';
      v_offset := v_service.offset_ms;
    elsif v_sector = v_service.destination_sector and
      abs((v_position->>'x')::integer-v_service.destination_x) + abs((v_position->>'y')::integer-v_service.destination_y) <= 1 then
      v_side := 'reverse';
      v_offset := (v_service.offset_ms + 2100000) % 4200000;
    else
      raise exception 'WORLD_FERRY_PORT' using errcode = '22023';
    end if;
    v_direction := 'isola:' || v_service.service_id || ':' || v_side;
    v_departure := (floor((v_now - v_offset)::numeric / 4200000)::bigint + 1) * 4200000 + v_offset;
    if p_departure_at is distinct from v_departure then
      raise exception 'WORLD_FERRY_WINDOW' using errcode = '22023';
    end if;
    v_ticket := v_world.state->'ferryTicket';
    if p_kind = 'buy-ferry-boarding' then
      if (v_ticket->>'departureAt')::bigint > v_now then
        if (v_ticket->>'departureAt')::bigint is distinct from v_departure
          or v_ticket->>'direction' is distinct from v_direction
          or v_ticket->>'sectorId' is distinct from v_sector then
          raise exception 'WORLD_FERRY_TICKET_ACTIVE' using errcode = '22023';
        end if;
        v_state := v_world.state;
      else
        v_state := v_world.state || jsonb_build_object(
          'version',p_expected_version + 1,
          'ferryTicket',jsonb_build_object('direction',v_direction,'departureAt',v_departure,'sectorId',v_sector)
        );
      end if;
    else
      if v_now < v_departure - 600000 then
        raise exception 'WORLD_FERRY_BOARDING_CLOSED' using errcode = '22023';
      elsif (v_ticket->>'departureAt')::bigint is distinct from v_departure
        or v_ticket->>'direction' is distinct from v_direction
        or v_ticket->>'sectorId' is distinct from v_sector then
        raise exception 'WORLD_FERRY_TICKET_REQUIRED' using errcode = '22023';
      end if;
      delete from app_private.world_ferry_trips t where t.departure_at < v_now - 604800000;
      insert into app_private.world_ferry_trips(direction,departure_at,active_void)
        values(v_direction,v_departure,false) on conflict do nothing;
      v_state := app_private.world_ferry_relocate_v1(
        v_world.state,jsonb_build_object('sectorId','ferry:' || v_direction || ':' || v_departure,'x',6,'y',4),
        p_expected_version
      ) || jsonb_build_object('ferry', jsonb_build_object(
        'direction',v_direction,'departureAt',v_departure,'arrivalAt',v_departure+1500000,'origin',v_position
      ));
    end if;
  end if;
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

revoke all on function public.commit_world_isola_ferry_v1(uuid,uuid,bigint,uuid,text,text,text,bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.commit_world_isola_ferry_v1(uuid,uuid,bigint,uuid,text,text,text,bigint)
  to service_role;

commit;
