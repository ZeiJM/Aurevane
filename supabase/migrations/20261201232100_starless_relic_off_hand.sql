begin;

-- Retain version 1 and 2 source definitions and assembled battle captures.
set local lock_timeout = '5s';
do $$
declare
  definition text;
  signature regprocedure;
  old_slots constant text := $slots$'head','body','pants','boots','main-hand','off-hand','consumable-1','consumable-2','eye'$slots$;
  new_slots constant text := $slots$'head','body','pants','boots','main-hand','off-hand','consumable-1','consumable-2'$slots$;
  old_rule constant text := $rule$when 'eye' then entry.key<>'eye'$rule$;
  old_shape constant text := $shape$e is distinct from '{"slot":"eye","hands":1}'::jsonb$shape$;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('combat-catalogue-publication',0)) then
    raise exception using errcode='PT409', message='ITEM_CATALOGUE_RETRY';
  end if;

  foreach signature in array array[
    'app_private.validate_character_item_equipment_v1(uuid,jsonb,jsonb)'::regprocedure,
    'public.set_character_item_equipment_v1(uuid,uuid,bigint,jsonb,jsonb,text[])'::regprocedure
  ] loop
    definition := pg_get_functiondef(signature);
    if strpos(definition, old_slots) = 0 then
      raise exception 'STARLESS_EYE_SLOT_PREDECESSOR: %', signature;
    end if;
    definition := replace(definition, old_slots, new_slots);
    if signature = 'app_private.validate_character_item_equipment_v1(uuid,jsonb,jsonb)'::regprocedure then
      if strpos(definition, old_rule) = 0 then
        raise exception 'STARLESS_EYE_ASSIGNMENT_PREDECESSOR';
      end if;
      definition := replace(definition, old_rule, $rule$when 'eye' then entry.key<>'off-hand'$rule$);
    end if;
    execute definition;
  end loop;

  definition := pg_get_functiondef('app_private.assert_runtime_item_shape_v1(jsonb)'::regprocedure);
  if strpos(definition, old_shape) = 0 then raise exception 'STARLESS_EYE_ITEM_PREDECESSOR'; end if;
  execute replace(definition, old_shape, $shape$e is distinct from (
    case when (d->>'contentVersion')::integer >= 3 then '{"slot":"hand","hands":1}'::jsonb
         else '{"slot":"eye","hands":1}'::jsonb end
  )$shape$);
end;
$$;

-- Source versions match starlessEyeItems(3) in the game catalogue.
do $$
declare
  sources constant jsonb := $relics$[
  {
    "schemaVersion": 2,
    "id": "starless-eye-vorathiel",
    "contentVersion": 3,
    "name": "Vorathiel’s Echo Fang",
    "description": "Grants the Eye of Vorathiel, The Devouring Aeon. Technique Echo · 50 AP. Take the last eligible Skill an enemy used. Cast it once at half cost and potency with its original durations. The echo occupies this command until cast and cannot be cleared. Equipping this relic replaces Inspect.",
    "enabled": true,
    "sortOrder": 500,
    "media": {
      "artworkId": "item.starless-eye-vorathiel.art.v2"
    },
    "inventoryCategory": "gear",
    "itemClass": "eye",
    "tier": "S",
    "qualityPoints": 15,
    "equipment": {
      "slot": "hand",
      "hands": 1
    },
    "maximumStack": 1,
    "requirements": null,
    "ability": null,
    "battleUses": null,
    "consumeOnUse": false,
    "tags": [
      "starless-crown"
    ]
  },
  {
    "schemaVersion": 2,
    "id": "starless-eye-ythara",
    "contentVersion": 3,
    "name": "Ythara’s Unborn Mirror",
    "description": "Grants the Eye of Ythara, The Unborn Reflection. Phantom Body · 50 AP. Summon a replica of yourself with your Skills on an adjacent empty tile. Both bodies have half their combat stats for 99 turns, with HP and MP unaffected. The debuff cannot be cleansed or copied. Equipping this relic replaces Inspect.",
    "enabled": true,
    "sortOrder": 501,
    "media": {
      "artworkId": "item.starless-eye-ythara.art.v2"
    },
    "inventoryCategory": "gear",
    "itemClass": "eye",
    "tier": "S",
    "qualityPoints": 15,
    "equipment": {
      "slot": "hand",
      "hands": 1
    },
    "maximumStack": 1,
    "requirements": null,
    "ability": null,
    "battleUses": null,
    "consumeOnUse": false,
    "tags": [
      "starless-crown"
    ]
  },
  {
    "schemaVersion": 2,
    "id": "starless-eye-morvaelis",
    "contentVersion": 3,
    "name": "Morvaelis’s Soul Knot",
    "description": "Grants the Eye of Morvaelis, The Twin Cataclysm. Soul Binding · 50 AP. Bind two living combatants. They share damage equally until both have ended a turn or the link expires at the second round boundary. The link cannot be removed or copied. Equipping this relic replaces Inspect.",
    "enabled": true,
    "sortOrder": 502,
    "media": {
      "artworkId": "item.starless-eye-morvaelis.art.v2"
    },
    "inventoryCategory": "gear",
    "itemClass": "eye",
    "tier": "S",
    "qualityPoints": 15,
    "equipment": {
      "slot": "hand",
      "hands": 1
    },
    "maximumStack": 1,
    "requirements": null,
    "ability": null,
    "battleUses": null,
    "consumeOnUse": false,
    "tags": [
      "starless-crown"
    ]
  },
  {
    "schemaVersion": 2,
    "id": "starless-eye-xaeroth",
    "contentVersion": 3,
    "name": "Xaeroth’s Horizon Prism",
    "description": "Grants the Eye of Xaeroth, The Severed Horizon. Heavenly Exchange · 50 AP. Exchange positions with another combatant anywhere on the battlefield, bypassing intervening terrain. Equipping this relic replaces Inspect.",
    "enabled": true,
    "sortOrder": 503,
    "media": {
      "artworkId": "item.starless-eye-xaeroth.art.v2"
    },
    "inventoryCategory": "gear",
    "itemClass": "eye",
    "tier": "S",
    "qualityPoints": 15,
    "equipment": {
      "slot": "hand",
      "hands": 1
    },
    "maximumStack": 1,
    "requirements": null,
    "ability": null,
    "battleUses": null,
    "consumeOnUse": false,
    "tags": [
      "starless-crown"
    ]
  },
  {
    "schemaVersion": 2,
    "id": "starless-eye-azhrael",
    "contentVersion": 3,
    "name": "Azhrael’s Hushed Seal",
    "description": "Grants the Eye of Azhrael, The Silenced Epoch. Celestial Seal · 50 AP. Add one turn to the enemy’s current and newly started Skill cooldowns for four of their turns. The debuff cannot be cleansed. Equipping this relic replaces Inspect.",
    "enabled": true,
    "sortOrder": 504,
    "media": {
      "artworkId": "item.starless-eye-azhrael.art.v2"
    },
    "inventoryCategory": "gear",
    "itemClass": "eye",
    "tier": "S",
    "qualityPoints": 15,
    "equipment": {
      "slot": "hand",
      "hands": 1
    },
    "maximumStack": 1,
    "requirements": null,
    "ability": null,
    "battleUses": null,
    "consumeOnUse": false,
    "tags": [
      "starless-crown"
    ]
  },
  {
    "schemaVersion": 2,
    "id": "starless-eye-vaelthos",
    "contentVersion": 3,
    "name": "Vaelthos’s Borrowed Hourglass",
    "description": "Grants the Eye of Vaelthos, The Borrowed Apocalypse. Time Debt · 50 AP. For four of the enemy’s turns, their instant and normal Skill effects use Delayed timing. The debuff cannot be cleansed. Equipping this relic replaces Inspect.",
    "enabled": true,
    "sortOrder": 505,
    "media": {
      "artworkId": "item.starless-eye-vaelthos.art.v2"
    },
    "inventoryCategory": "gear",
    "itemClass": "eye",
    "tier": "S",
    "qualityPoints": 15,
    "equipment": {
      "slot": "hand",
      "hands": 1
    },
    "maximumStack": 1,
    "requirements": null,
    "ability": null,
    "battleUses": null,
    "consumeOnUse": false,
    "tags": [
      "starless-crown"
    ]
  },
  {
    "schemaVersion": 2,
    "id": "starless-eye-serakiel",
    "contentVersion": 3,
    "name": "Serakiel’s Omen Mirror",
    "description": "Grants the Eye of Serakiel, The Inverted Omen. Karmic Reversal · 50 AP. Protect an ally for two of their turns. The next eligible hostile status is reflected once to its caster. The protection cannot be dispelled. Equipping this relic replaces Inspect.",
    "enabled": true,
    "sortOrder": 506,
    "media": {
      "artworkId": "item.starless-eye-serakiel.art.v2"
    },
    "inventoryCategory": "gear",
    "itemClass": "eye",
    "tier": "S",
    "qualityPoints": 15,
    "equipment": {
      "slot": "hand",
      "hands": 1
    },
    "maximumStack": 1,
    "requirements": null,
    "ability": null,
    "battleUses": null,
    "consumeOnUse": false,
    "tags": [
      "starless-crown"
    ]
  },
  {
    "schemaVersion": 2,
    "id": "starless-eye-nytharoth",
    "contentVersion": 3,
    "name": "Nytharoth’s Abyssal Shard",
    "description": "Grants the Eye of Nytharoth, The Unwritten Abyss. Void Fracture · 50 AP. Fracture an unoccupied battlefield tile for three rounds. Movement and attacks that require line of sight cannot pass through it. Equipping this relic replaces Inspect.",
    "enabled": true,
    "sortOrder": 507,
    "media": {
      "artworkId": "item.starless-eye-nytharoth.art.v2"
    },
    "inventoryCategory": "gear",
    "itemClass": "eye",
    "tier": "S",
    "qualityPoints": 15,
    "equipment": {
      "slot": "hand",
      "hands": 1
    },
    "maximumStack": 1,
    "requirements": null,
    "ability": null,
    "battleUses": null,
    "consumeOnUse": false,
    "tags": [
      "starless-crown"
    ]
  }
]$relics$::jsonb;
  relic jsonb;
begin
  perform public.seed_runtime_item_sources_v1(sources);
  for relic in select value from jsonb_array_elements(sources) loop
    if public.read_current_runtime_item_v1(relic->>'id') is distinct from relic then
      raise exception 'STARLESS_EYE_SOURCE_CONFLICT: %', relic->>'id';
    end if;
  end loop;
end;
$$;

-- Move an equipped relic only if Off Hand is free and the weapon leaves it free.
-- In every other case the same owned stack stays in the bag.
update app_private.character_item_inventory as inventory
set equipment = case
    when not (inventory.equipment ? 'off-hand') and not exists (
      select 1 from app_private.character_item_stacks as weapon
      where weapon.character_id = inventory.character_id
        and weapon.id::text = inventory.equipment->>'main-hand'
        and app_private.current_runtime_item_v1(weapon.item_id)->'equipment'->>'hands' = '2'
    )
    then (inventory.equipment - 'eye') || jsonb_build_object('off-hand', inventory.equipment->'eye')
    else inventory.equipment - 'eye'
  end,
  revision = revision + 1
where inventory.equipment ? 'eye';

commit;
