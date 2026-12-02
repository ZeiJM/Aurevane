begin;

-- Use the ordinary Master draft writer for validation, ownership, audit, and Skill links.
-- No catalogue pointer is created by this operation.
create function public.create_discipline_expansion_drafts_v1(p_actor_user_id uuid, p_packs jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pack jsonb;
  v_skill jsonb;
  v_discipline jsonb;
  v_essence jsonb;
  v_resonance jsonb;
  v_discipline_id text;
  v_parent_revision bigint;
  v_entry record;
  v_registered integer;
  v_first_id text := p_packs #>> '{0,discipline,id}';
  v_keys text[] := '{}';
  v_kinds text[] := '{}';
begin
  if app_private.assert_master_panel_operator_v1(p_actor_user_id, null) <> 'owner' then
    raise exception using errcode = '42501', message = 'DISCIPLINE_EXPANSION_OWNER_REQUIRED';
  end if;
  if jsonb_typeof(p_packs) is distinct from 'array' or octet_length(p_packs::text) > 512000 then
    raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
  end if;
  if jsonb_array_length(p_packs) <> 12 then
    raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
  end if;
  for v_pack in select value from jsonb_array_elements(p_packs) loop
    v_discipline := v_pack->'discipline';
    v_discipline_id := v_discipline->>'id';
    v_essence := v_pack->'essence';
    v_resonance := v_pack->'resonance';
    if jsonb_typeof(v_pack->'skills') is distinct from 'array' then
      raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
    end if;
    if jsonb_array_length(v_pack->'skills') <> 8
      or jsonb_typeof(v_discipline) is distinct from 'object'
      or jsonb_typeof(v_essence) is distinct from 'object'
      or jsonb_typeof(v_resonance) is distinct from 'object'
      or v_discipline->>'essenceId' is distinct from v_essence->>'essenceId'
      or v_essence->>'sourceDisciplineId' is distinct from v_discipline_id
      or not coalesce(v_resonance->'disciplinePair' ? v_discipline_id, false)
      or v_discipline #>> '{resonanceSelections,0,resonanceId}' is distinct from v_resonance->>'id'
      or v_discipline->'linkedSkills' is distinct from (
        select jsonb_agg(skill->'id' order by position)
        from jsonb_array_elements(v_pack->'skills') with ordinality as s(skill, position)
      ) then
      raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
    end if;
    v_keys := v_keys || array[v_discipline_id, v_essence->>'essenceId', v_resonance->>'id'];
    v_kinds := v_kinds || array['discipline', 'essence', 'resonance'];
    for v_skill in select value from jsonb_array_elements(v_pack->'skills') loop
      if v_skill->>'sourceDisciplineId' is distinct from v_discipline_id then
        raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
      end if;
      v_keys := array_append(v_keys, v_skill->>'id');
      v_kinds := array_append(v_kinds, 'skill');
    end loop;
  end loop;
  if (select count(distinct id) from unnest(v_keys) as keys(id)) <> cardinality(v_keys) then
    raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
  end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('combat-catalogue-publication', 0));
  select count(*) into v_registered from app_private.combat_content_records where content_key = any(v_keys);
  if v_registered > 0 then
    if v_registered <> cardinality(v_keys) or exists (
      select 1 from unnest(v_keys, v_kinds) as wanted(content_key, content_kind)
      join app_private.combat_content_records existing using (content_key)
      where wanted.content_kind <> existing.content_kind
    ) then
      raise exception using errcode = '40001', message = 'DISCIPLINE_EXPANSION_IDENTITY_CONFLICT';
    end if;
    return jsonb_build_object('created', false, 'firstDisciplineId', v_first_id);
  end if;

  for v_pack in select value from jsonb_array_elements(p_packs) loop
    v_discipline_id := v_pack #>> '{discipline,id}';
    for v_entry in
      select kind, definition, id from (values
        ('discipline', v_pack->'discipline', v_discipline_id),
        ('essence', v_pack->'essence', v_pack #>> '{essence,essenceId}'),
        ('resonance', v_pack->'resonance', v_pack #>> '{resonance,id}')
      ) as entries(kind, definition, id)
    loop
      perform public.write_combat_content_record_v1(p_actor_user_id, null, v_entry.id, jsonb_build_object(
        'action', 'create', 'contentKind', v_entry.kind, 'definition', v_entry.definition,
        'requestId', md5('discipline-expansion-v1:' || v_entry.id)::uuid
      ));
    end loop;
    for v_skill in select value from jsonb_array_elements(v_pack->'skills') loop
      select revision into strict v_parent_revision from app_private.combat_content_records where content_key = v_discipline_id;
      perform public.write_combat_content_record_v1(p_actor_user_id, null, v_skill->>'id', jsonb_build_object(
        'action', 'create', 'contentKind', 'skill', 'definition', v_skill,
        'parentKey', v_discipline_id, 'expectedParentRevision', v_parent_revision,
        'requestId', md5('discipline-expansion-v1:' || (v_skill->>'id'))::uuid
      ));
    end loop;
  end loop;
  return jsonb_build_object('created', true, 'firstDisciplineId', v_first_id);
end;
$$;
revoke all on function public.create_discipline_expansion_drafts_v1(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.create_discipline_expansion_drafts_v1(uuid, jsonb) to service_role;

commit;
