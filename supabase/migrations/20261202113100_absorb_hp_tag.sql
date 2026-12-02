begin;

insert into app_private.combat_content_records (
  content_key, content_kind, lifecycle, version_floor, builtin_version, builtin_name
) values ('tag.absorb-hp', 'tag', 'active', 1, 1, 'Absorb HP')
on conflict (content_key) do nothing;

do $register$
declare
  ids text[] := app_private.content_presentation_tag_ids_v1();
  definition text;
  vocabulary text;
  writer record;
  anchor constant text := 'entry.key not in (';
  timing_writer_found boolean := false;
begin
  if not ('absorb-hp' = any(ids)) then
    ids := array_append(ids, 'absorb-hp');
    execute format(
      'create or replace function app_private.content_presentation_tag_ids_v1() returns text[] language sql immutable set search_path='''' as %L',
      'select ' || quote_literal(ids) || '::text[]'
    );
  end if;

  for writer in
    select p.oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'publish_combat_effect_timing_policy_v1'
  loop
    timing_writer_found := true;
    definition := pg_get_functiondef(writer.oid);
    if length(definition) - length(replace(definition, anchor, '')) <> length(anchor) then
      raise exception 'Expected one finite combat timing vocabulary';
    end if;
    vocabulary := substring(definition from 'entry\.key not in \(([^)]*)\)');
    if vocabulary is null then raise exception 'Expected finite timing vocabulary'; end if;
    if strpos(vocabulary, quote_literal('absorb-hp')) = 0 then
      execute replace(definition, anchor, anchor || quote_literal('absorb-hp') || ',');
    end if;
  end loop;
  if not timing_writer_found then raise exception 'Expected combat timing writer'; end if;

  if app_private.content_effect_presentation_id_v1('{"type":"remove-status","statusIds":["absorb-hp"],"removalMode":"specified"}'::jsonb) <> 'dispel' then
    definition := pg_get_functiondef('app_private.content_effect_presentation_id_v1(jsonb)'::regprocedure);
    if strpos(definition, 'positive||array[') = 0 then raise exception 'Expected explicit removal vocabulary'; end if;
    execute replace(definition, 'positive||array[', 'positive||array[' || quote_literal('absorb-hp') || ',');
  end if;
end;
$register$;

revoke all on function app_private.content_presentation_tag_ids_v1(), app_private.content_effect_presentation_id_v1(jsonb) from public, anon, authenticated, service_role;

commit;
