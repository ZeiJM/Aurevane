begin;

set local lock_timeout = '5s';
do $migration$
declare
  definition text := pg_get_functiondef('app_private.assert_runtime_item_shape_v1(jsonb)'::regprocedure);
  keys_anchor constant text := $anchor$'ability','actions','battleUses','consumeOnUse','tags'$anchor$;
  binding_anchor constant text := $anchor$if d->'ability' is distinct from 'null'::jsonb then$anchor$;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('combat-catalogue-publication',0)) then
    raise exception using errcode='PT409', message='ITEM_CATALOGUE_RETRY';
  end if;
  if strpos(definition, keys_anchor) = 0 or strpos(definition, binding_anchor) = 0 then
    raise exception 'STARLESS_ABILITY_ITEM_PREDECESSOR';
  end if;
  definition := replace(definition, keys_anchor, $sql$'ability','crownAbility','actions','battleUses','consumeOnUse','tags'$sql$);
  definition := replace(definition, binding_anchor, $sql$
  if d ? 'crownAbility' then
    if c is distinct from 'hand-armor' or (d->>'contentVersion')::numeric < 3
      or d->'ability' is distinct from 'null'::jsonb or d ? 'actions'
      or jsonb_typeof(d->'crownAbility') is distinct from 'object'
      or d->'crownAbility'->>'schemaVersion' is distinct from '1'
      or jsonb_typeof(d->'crownAbility'->'behaviors') is distinct from 'array'
      or jsonb_typeof(d#>'{crownAbility,behaviors,0,effects}') is distinct from 'array'
      or d#>>'{crownAbility,behaviors,0,activation}' is distinct from 'manual'
      or d#>>'{crownAbility,behaviors,0,mode}' is distinct from 'action'
      or d#>>'{crownAbility,behaviors,0,effects,0,payload,type}' is null
      or d#>>'{crownAbility,behaviors,0,effects,0,payload,type}' is distinct from
        (case d->>'id'
          when 'starless-eye-vorathiel' then 'starless-technique-echo'
          when 'starless-eye-ythara' then 'starless-phantom-body'
          when 'starless-eye-morvaelis' then 'starless-soul-binding'
          when 'starless-eye-xaeroth' then 'starless-position-exchange'
          when 'starless-eye-azhrael' then 'starless-cooldown-extension'
          when 'starless-eye-vaelthos' then 'starless-timing-override'
          when 'starless-eye-serakiel' then 'starless-status-reflection'
          when 'starless-eye-nytharoth' then 'starless-terrain-fracture'
          else null
        end) then
      raise exception using errcode='22023', message='ITEM_STARLESS_ABILITY_INVALID';
    end if;
    if jsonb_array_length(d->'crownAbility'->'behaviors') <> 1
      or jsonb_array_length(d#>'{crownAbility,behaviors,0,effects}') <> 1 then
      raise exception using errcode='22023', message='ITEM_STARLESS_ABILITY_INVALID';
    end if;
  end if;
  if d->'ability' is distinct from 'null'::jsonb then$sql$);
  execute definition;
end;
$migration$;

commit;
