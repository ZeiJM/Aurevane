begin;

do $$
declare
  definition text;
  signature text;
  slots constant text := $slots$'head','body','pants','boots','main-hand','off-hand','consumable-1','consumable-2'$slots$;
begin
  if not pg_catalog.pg_try_advisory_xact_lock(pg_catalog.hashtextextended('combat-catalogue-publication',0)) then
    raise exception using errcode='PT409',message='ITEM_CATALOGUE_RETRY';
  end if;

  foreach signature in array array[
    'app_private.validate_character_item_equipment_v1(uuid,jsonb,jsonb)',
    'public.set_character_item_equipment_v1(uuid,uuid,bigint,jsonb,jsonb,text[])',
    'app_private.battle_equipment_capture_v1(jsonb)'
  ] loop
    definition := pg_get_functiondef(signature::regprocedure);
    if strpos(definition, slots) = 0 then raise exception 'STARLESS_EYE_SLOT_PREDECESSOR: %', signature; end if;
    definition := replace(definition, slots, slots || $slot$,'eye'$slot$);
    if signature = 'app_private.validate_character_item_equipment_v1(uuid,jsonb,jsonb)' then
      if strpos(definition, $match$when 'weapon' then entry.key<>'main-hand'$match$) = 0 then
        raise exception 'STARLESS_EYE_ASSIGNMENT_PREDECESSOR';
      end if;
      definition := replace(definition,
        $match$when 'weapon' then entry.key<>'main-hand'$match$,
        $match$when 'eye' then entry.key<>'eye' when 'weapon' then entry.key<>'main-hand'$match$);
    end if;
    execute definition;
  end loop;

  definition := pg_get_functiondef('app_private.assert_runtime_item_shape_v1(jsonb)'::regprocedure);
  if strpos(definition, $match$if c in ('armor','hand-armor','weapon','battle-item') then$match$) = 0
    or strpos(definition, $match$when 'armor' then 'gear'$match$) = 0
    or strpos(definition, $match$or (c<>'armor' and e->>'slot' is distinct from 'hand')$match$) = 0 then
    raise exception 'STARLESS_EYE_ITEM_PREDECESSOR';
  end if;
  definition := replace(definition, $match$when 'armor' then 'gear'$match$, $match$when 'eye' then 'gear' when 'armor' then 'gear'$match$);
  definition := replace(definition,
    $match$if c in ('armor','hand-armor','weapon','battle-item') then$match$,
    $match$if c = 'eye' then
      if d->>'id' not in ('starless-eye-vorathiel','starless-eye-ythara','starless-eye-morvaelis','starless-eye-xaeroth',
        'starless-eye-azhrael','starless-eye-vaelthos','starless-eye-serakiel','starless-eye-nytharoth')
        or (d->>'qualityPoints')::numeric not between 1 and 100
        or e is distinct from '{"slot":"eye","hands":1}'::jsonb
        or d->'ability' is distinct from 'null'::jsonb or d ? 'actions' then
        raise exception using errcode='22023',message='ITEM_DEFINITION_INVALID';
      end if;
    elsif c in ('armor','hand-armor','weapon','battle-item') then$match$);
  execute definition;
end;
$$;

commit;
