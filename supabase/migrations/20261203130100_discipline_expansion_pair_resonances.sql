begin;

create function public.create_discipline_expansion_drafts_v2(
  p_actor_user_id uuid, p_packs jsonb, p_pair_resonances jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_resonance jsonb;
  v_definition jsonb;
  v_id text;
  v_discipline text;
  v_other text;
  v_existing text;
  v_kind text;
  v_added integer := 0;
  v_revision bigint;
  v_scope text[];
begin
  -- The original transactional import proves ownership, the pack identities,
  -- and the authoring/catalogue lock before touching the optional pairings.
  v_result := public.create_discipline_expansion_drafts_v1(p_actor_user_id, p_packs);
  select array_agg(pack #>> '{discipline,id}') into v_scope
    from pg_catalog.jsonb_array_elements(p_packs) as packs(pack);
  if pg_catalog.jsonb_typeof(p_pair_resonances) is distinct from 'array'
     or pg_catalog.octet_length(p_pair_resonances::text) > 65000 then
    raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
  end if;
  if pg_catalog.jsonb_array_length(p_pair_resonances) <> 6 then
    raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
  end if;

  for v_resonance in select value from pg_catalog.jsonb_array_elements(p_pair_resonances) loop
    v_id := v_resonance->>'id';
    if pg_catalog.jsonb_typeof(v_resonance->'disciplinePair') is distinct from 'array' then
      raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
    end if;
    if pg_catalog.jsonb_array_length(v_resonance->'disciplinePair') <> 2
       or not coalesce((v_resonance #>> '{disciplinePair,0}') = any(v_scope), false)
       or not coalesce((v_resonance #>> '{disciplinePair,1}') = any(v_scope), false)
       or (v_resonance #>> '{disciplinePair,0}') >= (v_resonance #>> '{disciplinePair,1}') then
      raise exception using errcode = '22023', message = 'DISCIPLINE_EXPANSION_INVALID';
    end if;

    select content_kind into v_kind from app_private.combat_content_records where content_key = v_id;
    if found and v_kind <> 'resonance' then
      raise exception using errcode = 'PT409', message = 'DISCIPLINE_EXPANSION_IDENTITY_CONFLICT';
    end if;
    if not found then
      perform public.write_combat_content_record_v1(p_actor_user_id, null, v_id,
        pg_catalog.jsonb_build_object('action','create','contentKind','resonance',
          'definition',v_resonance,'requestId',pg_catalog.gen_random_uuid()));
      v_added := v_added + 1;
    end if;

    for v_discipline, v_other in
      select v_resonance #>> '{disciplinePair,0}', v_resonance #>> '{disciplinePair,1}'
      union all
      select v_resonance #>> '{disciplinePair,1}', v_resonance #>> '{disciplinePair,0}'
    loop
      select r.revision, coalesce(d.definition, v.definition) into v_revision, v_definition
      from app_private.combat_content_records r
      left join app_private.combat_content_drafts d on d.content_key = r.content_key
      left join app_private.combat_content_publications p on p.content_key = r.content_key
      left join app_private.combat_content_versions v on v.id = p.version_id
      where r.content_key = v_discipline and r.content_kind = 'discipline' and r.lifecycle <> 'archived';
      if v_definition is null then
        raise exception using errcode = 'PT409', message = 'DISCIPLINE_EXPANSION_IDENTITY_CONFLICT';
      end if;
      select selection->>'resonanceId' into v_existing
      from pg_catalog.jsonb_array_elements(v_definition->'resonanceSelections') selection
      where selection->>'withDisciplineId' = v_other;
      if v_existing = v_id then continue; end if;
      if v_existing is not null then
        raise exception using errcode = 'PT409', message = 'DISCIPLINE_EXPANSION_IDENTITY_CONFLICT';
      end if;
      v_definition := pg_catalog.jsonb_set(v_definition, '{resonanceSelections}',
        coalesce(v_definition->'resonanceSelections', '[]'::jsonb) ||
        pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object('withDisciplineId',v_other,'resonanceId',v_id)));
      perform public.write_combat_content_record_v1(p_actor_user_id, null, v_discipline,
        pg_catalog.jsonb_build_object('action','save','expectedRevision',v_revision,'definition',v_definition));
    end loop;
  end loop;
  return v_result || pg_catalog.jsonb_build_object('created',
    coalesce((v_result->>'created')::boolean, false) or v_added > 0);
end;
$$;

revoke all on function public.create_discipline_expansion_drafts_v2(uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.create_discipline_expansion_drafts_v2(uuid, jsonb, jsonb)
  to service_role;

commit;
