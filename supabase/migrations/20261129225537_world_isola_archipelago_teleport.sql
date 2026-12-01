begin;

-- Keep the currently published geometry valid during staging and rollback.
alter table app_private.master_teleport_geometry
  drop constraint master_teleport_geometry_geometry_version_check,
  drop constraint master_teleport_geometry_sector_number_check;

alter table app_private.master_teleport_geometry
  add constraint master_teleport_geometry_geometry_version_check check (geometry_version in (
    '2026-11-12-v1', '2026-11-12-v2', '2026-11-14-v3', '2026-11-14-v4',
    '2026-11-18-v5', '2026-11-23-v6', '2026-11-24-v7', '2026-11-29-v8'
  )),
  add constraint master_teleport_geometry_sector_number_check
    check (sector_number between 1 and case when realm_id is null then 8192
      when geometry_version = '2026-11-12-v1' then 768 else 3072 end);

do $migration$
declare
  definition text;
  versions constant text :=
    $versions$'2026-11-12-v1','2026-11-12-v2','2026-11-14-v3','2026-11-14-v4','2026-11-18-v5','2026-11-23-v6','2026-11-24-v7'$versions$;
  realm_versions constant text :=
    $versions$'2026-11-12-v2','2026-11-14-v3','2026-11-14-v4','2026-11-18-v5','2026-11-23-v6','2026-11-24-v7'$versions$;
begin
  definition := pg_get_functiondef(
    'public.install_master_teleport_geometry_v1(uuid,text,jsonb,uuid)'::regprocedure
  );
  if strpos(definition, 'p_geometry_version not in (' || versions || ')') = 0
    or strpos(definition, 'when p_geometry_version in (' || realm_versions || ')') = 0 then
    raise exception 'TELEPORT_GEOMETRY_V7_PREDECESSOR';
  end if;
  definition := replace(definition, versions, versions || $next$,'2026-11-29-v8'$next$);
  definition := replace(definition,
    'when p_geometry_version in (' || realm_versions || ')',
    'when p_geometry_version in (' || realm_versions || $next$,'2026-11-29-v8')$next$);
  execute definition;

  definition := pg_get_functiondef(
    'public.teleport_master_player_v7(uuid,uuid,bigint,uuid,text,integer,integer,integer,text,boolean,uuid)'::regprocedure
  );
  if strpos(definition, 'g.geometry_version=''2026-11-24-v7''') = 0 then
    raise exception 'TELEPORT_COMMIT_V7_PREDECESSOR';
  end if;
  definition := replace(definition, 'teleport_master_player_v7(', 'teleport_master_player_v8(');
  definition := replace(definition, 'teleport-v7', 'teleport-v8');
  definition := replace(definition, 'g.geometry_version=''2026-11-24-v7''',
    'g.geometry_version=''2026-11-29-v8''');
  execute definition;
end;
$migration$;

revoke all on function public.teleport_master_player_v8(
  uuid,uuid,bigint,uuid,text,integer,integer,integer,text,boolean,uuid
) from public, anon, authenticated, service_role;
grant execute on function public.teleport_master_player_v8(
  uuid,uuid,bigint,uuid,text,integer,integer,integer,text,boolean,uuid
) to service_role;

commit;
