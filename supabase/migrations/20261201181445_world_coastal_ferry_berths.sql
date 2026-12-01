begin;

-- Keep the previous RPCs and berth table usable by the previous deployment.
-- Only newly boarded Isola passengers use the new arrival coordinates.
create function app_private.world_ferry_coastal_berth_v1(p_port text) returns jsonb
language sql immutable set search_path = '' as $$
  select case p_port
    when 'mainland' then jsonb_build_object('sectorId','atlas:126:35','x',3,'y',0)
    when 'north-shore' then jsonb_build_object('sectorId','atlas:126:29','x',8,'y',2)
    else app_private.world_ferry_dock_v1(p_port)
  end;
$$;

create function app_private.world_ferry_coastal_ticket_sector_v1(p_direction text, p_sector text) returns text
language sql immutable strict set search_path = '' as $$
  select case
    when p_direction = 'outbound'
      and p_sector = app_private.world_ferry_dock_v1('mainland')->>'sectorId'
      then app_private.world_ferry_coastal_berth_v1('mainland')->>'sectorId'
    when p_direction in ('asterwake-outbound', 'isola:starfall-to-greywake:reverse')
      and p_sector = app_private.world_ferry_dock_v1('north-shore')->>'sectorId'
      then app_private.world_ferry_coastal_berth_v1('north-shore')->>'sectorId'
    else p_sector
  end;
$$;

do $migration$
declare
  legacy text := pg_get_functiondef('public.commit_world_ferry_v4(uuid,uuid,bigint,uuid,text,text,bigint)'::regprocedure);
  regional text := pg_get_functiondef('public.commit_world_isola_ferry_v2(uuid,uuid,bigint,uuid,text,text,text,bigint)'::regprocedure);
  settlement text := pg_get_functiondef('app_private.settle_world_ferry_v1(uuid,uuid)'::regprocedure);
  legacy_dock constant text := 'app_private.world_ferry_dock_v1(';
  ticket_sector constant text := 'v_ticket->>''sectorId'' is distinct from';
  new_ticket_sector constant text := 'app_private.world_ferry_coastal_ticket_sector_v1(v_direction, v_ticket->>''sectorId'') is distinct from';
  origin_marker constant text := '''origin'', v_position';
  regional_origin constant text := '''origin'',v_position';
  new_origin_marker constant text := '''origin'', v_position, ''coastalBerth'', true';
  regional_position constant text := '    v_sector := v_position->>''sectorId'';';
  regional_berth constant text := $change$    if v_service.service_id = 'starfall-to-greywake' then
      v_berth := app_private.world_ferry_coastal_berth_v1('north-shore');
      v_service.destination_sector := v_berth->>'sectorId';
      v_service.destination_x := (v_berth->>'x')::integer;
      v_service.destination_y := (v_berth->>'y')::integer;
    end if;
$change$;
  settlement_relocate constant text := '  v_state := app_private.world_ferry_relocate_v1(v_state - ''warpedPhase'' - ''ferryTicket'', v_dock,';
  coastal_arrival constant text := $change$  if v_trip->'coastalBerth' = 'true'::jsonb then
    case v_trip->>'direction'
      when 'return' then v_dock := app_private.world_ferry_coastal_berth_v1('mainland');
      when 'asterwake-return', 'isola:starfall-to-greywake:forward'
        then v_dock := app_private.world_ferry_coastal_berth_v1('north-shore');
      else null;
    end case;
  end if;
$change$;
begin
  if strpos(legacy, 'public.commit_world_ferry_v4(') = 0
    or strpos(legacy, 'app_private.world_ferry_dock_v1(''mainland'')') = 0
    or strpos(legacy, 'app_private.world_ferry_dock_v1(''north-shore'')') = 0
    or length(legacy) - length(replace(legacy, ticket_sector, '')) <> 2 * length(ticket_sector)
    or length(regional) - length(replace(regional, ticket_sector, '')) <> 2 * length(ticket_sector)
    or length(legacy) - length(replace(legacy, origin_marker, '')) <> length(origin_marker)
    or length(regional) - length(replace(regional, regional_origin, '')) <> length(regional_origin)
    or strpos(regional, 'public.commit_world_isola_ferry_v2(') = 0
    or strpos(regional, '  v_position jsonb;') = 0
    or length(regional) - length(replace(regional, regional_position, '')) <> length(regional_position)
    or length(settlement) - length(replace(settlement, settlement_relocate, '')) <> length(settlement_relocate) then
    raise exception 'WORLD_COASTAL_FERRY_PREDECESSOR';
  end if;
  legacy := replace(legacy, 'public.commit_world_ferry_v4(', 'public.commit_world_ferry_v5(');
  legacy := replace(legacy, legacy_dock, 'app_private.world_ferry_coastal_berth_v1(');
  legacy := replace(legacy, ticket_sector, new_ticket_sector);
  execute replace(legacy, origin_marker, new_origin_marker);

  regional := replace(regional, 'public.commit_world_isola_ferry_v2(', 'public.commit_world_isola_ferry_v3(');
  regional := replace(regional, '  v_position jsonb;', E'  v_position jsonb;\n  v_berth jsonb;');
  regional := replace(regional, regional_position, regional_berth || regional_position);
  regional := replace(regional, ticket_sector, new_ticket_sector);
  execute replace(regional, regional_origin, new_origin_marker);

  execute replace(settlement, settlement_relocate, coastal_arrival || settlement_relocate);
end;
$migration$;

revoke all on function app_private.world_ferry_coastal_berth_v1(text),
  app_private.world_ferry_coastal_ticket_sector_v1(text,text),
  public.commit_world_ferry_v5(uuid,uuid,bigint,uuid,text,text,bigint),
  public.commit_world_isola_ferry_v3(uuid,uuid,bigint,uuid,text,text,text,bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.commit_world_ferry_v5(uuid,uuid,bigint,uuid,text,text,bigint),
  public.commit_world_isola_ferry_v3(uuid,uuid,bigint,uuid,text,text,text,bigint)
  to service_role;

commit;
