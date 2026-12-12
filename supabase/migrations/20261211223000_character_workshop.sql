begin;

-- The latest revision of each recipe governs new crafts. A disabled successor
-- retires a recipe while retaining every earlier revision for its receipts.
create table app_private.workshop_recipes (
  recipe_id text not null check (recipe_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(recipe_id) <= 80),
  recipe_version integer not null check (recipe_version > 0),
  enabled boolean not null default true,
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'object' and ingredients <> '{}'::jsonb),
  output_item_id text not null check (not (ingredients ? output_item_id)),
  output_quantity smallint not null check (output_quantity between 1 and 99),
  primary key (recipe_id, recipe_version)
);

insert into app_private.workshop_recipes (recipe_id, recipe_version, ingredients, output_item_id, output_quantity)
values
  ('field-mender-salve', 1, '{"dusk-petal":1,"glimmer-dust":2}', 'mender-salve', 3),
  ('field-purifying-incense', 1, '{"ashwood-plank":1,"dusk-petal":1,"glimmer-dust":2}', 'purifying-incense', 2),
  ('field-whetstone-charm', 1, '{"ashwood-plank":1,"ironvein-ore":2}', 'whetstone-charm', 2);

create table app_private.workshop_craft_receipts (
  character_id uuid not null references public.characters(id) on delete cascade,
  request_id uuid not null,
  recipe_id text not null,
  recipe_version integer not null,
  quote text not null,
  crafter_name text not null,
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array'),
  output_item_id text not null,
  output_name text not null,
  output_content_version integer not null check (output_content_version > 0),
  output_quantity smallint not null check (output_quantity > 0),
  crafted_at timestamptz not null default clock_timestamp(),
  primary key (character_id, request_id),
  foreign key (recipe_id, recipe_version) references app_private.workshop_recipes (recipe_id, recipe_version)
);

alter table app_private.workshop_recipes enable row level security;
alter table app_private.workshop_craft_receipts enable row level security;
revoke all on table app_private.workshop_recipes, app_private.workshop_craft_receipts
  from public, anon, authenticated, service_role;

create function app_private.workshop_material_stacks_v1(p_character_id uuid, p_item_id text)
returns setof app_private.character_item_stacks
language sql stable set search_path = '' as $$
  select stack.*
  from app_private.character_item_stacks stack
  join app_private.character_item_inventory inventory using (character_id)
  where stack.character_id = p_character_id
    and stack.item_id = p_item_id
    and stack.inventory_category = 'materials'
    and left(stack.provenance, 6) <> 'event.'
    and not exists (
      select from jsonb_each_text(inventory.equipment) equipment where equipment.value = stack.id::text
    );
$$;

-- One projection supplies the displayed ingredients, current Item edition and
-- eligibility used by settlement. Call while holding the existing item locks.
create function app_private.workshop_recipe_view_v1(p_character_id uuid, p_recipe app_private.workshop_recipes)
returns jsonb language plpgsql stable set search_path = '' as $$
declare
  output jsonb := app_private.available_runtime_item_v1(p_recipe.output_item_id);
  material jsonb;
  ingredient record;
  owned integer;
  materials jsonb := '[]'::jsonb;
  missing boolean := false;
  output_capacity integer;
begin
  if not p_recipe.enabled or output->'enabled' is distinct from 'true'::jsonb
    or output->>'itemClass' is distinct from 'battle-item' then
    return null;
  end if;

  for ingredient in select key, value::integer as quantity from jsonb_each_text(p_recipe.ingredients) order by key
  loop
    material := app_private.available_runtime_item_v1(ingredient.key);
    if material->'enabled' is distinct from 'true'::jsonb or material->>'itemClass' is distinct from 'material' then
      return null;
    end if;
    select coalesce(sum(stack.quantity), 0) into owned
    from app_private.workshop_material_stacks_v1(p_character_id, ingredient.key) stack;
    missing := missing or owned < ingredient.quantity;
    materials := materials || jsonb_build_array(jsonb_build_object(
      'itemId', ingredient.key,
      'name', material->>'name',
      'contentVersion', material->'contentVersion',
      'required', ingredient.quantity,
      'owned', owned
    ));
  end loop;

  -- Same inventory category and slot bounds used by the shared Item grant.
  select (40 - count(*)) * (output->>'maximumStack')::integer
    + coalesce(sum((output->>'maximumStack')::integer - stack.quantity)
      filter (where stack.item_id = p_recipe.output_item_id), 0)
  into output_capacity
  from app_private.character_item_stacks stack
  where stack.character_id = p_character_id and stack.inventory_category = 'battle-items';

  return jsonb_build_object(
    'id', p_recipe.recipe_id,
    'version', p_recipe.recipe_version,
    'quote', md5(jsonb_build_array(
      p_recipe.recipe_id, p_recipe.recipe_version, output, materials, p_recipe.output_quantity,
      public.read_combat_effect_timing_policy_v1()->'version'
    )::text),
    'ingredients', materials,
    'output', output,
    'outputQuantity', p_recipe.output_quantity,
    'missingMaterials', missing,
    'outputFits', output_capacity >= p_recipe.output_quantity
  );
end; $$;

create function app_private.character_workshop_view_v1(p_user_id uuid, p_character_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'characterId', p_character_id,
    'revision', inventory.revision,
    'battleLocked', exists (
      select from app_private.battle_participants participant
      join app_private.battle_sessions battle on battle.id = participant.battle_session_id
      where (participant.character_id = p_character_id or participant.user_id = p_user_id)
        and battle.lifecycle in ('pending', 'active')
    ),
    'timingPolicy', public.read_combat_effect_timing_policy_v1(),
    'recipes', (
      select coalesce(jsonb_agg(recipe_view.value order by current_recipe.recipe_id), '[]'::jsonb)
      from (
        select distinct on (recipe_id) * from app_private.workshop_recipes order by recipe_id, recipe_version desc
      ) current_recipe
      cross join lateral app_private.workshop_recipe_view_v1(p_character_id, current_recipe) as recipe_view(value)
      where recipe_view.value is not null
    )
  )
  from app_private.character_item_inventory inventory where inventory.character_id = p_character_id;
$$;

create function public.read_character_workshop_v1(p_user_id uuid, p_character_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.lock_character_item_inventory_v1(p_user_id, p_character_id, false);
  return app_private.character_workshop_view_v1(p_user_id, p_character_id);
end; $$;

create function public.craft_character_workshop_recipe_v1(
  p_user_id uuid, p_character_id uuid, p_request_id uuid, p_recipe_id text,
  p_recipe_version integer, p_quote text, p_expected_revision bigint
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  recipe app_private.workshop_recipes%rowtype;
  receipt app_private.workshop_craft_receipts%rowtype;
  recipe_view jsonb;
  ingredient record;
  stack app_private.character_item_stacks%rowtype;
  revision bigint;
  remaining integer;
  take integer;
  consumed jsonb := '[]'::jsonb;
  grant_result jsonb;
  replayed boolean;
begin
  if p_request_id is null or p_recipe_id is null or p_recipe_version is null
    or p_quote is null or p_expected_revision is null then
    raise exception using errcode = '22023', message = 'WORKSHOP_INVALID_REQUEST';
  end if;

  perform app_private.lock_character_item_inventory_v1(p_user_id, p_character_id, false);
  select * into receipt from app_private.workshop_craft_receipts
  where character_id = p_character_id and request_id = p_request_id;
  replayed := found;
  if replayed then
    if (receipt.recipe_id, receipt.recipe_version, receipt.quote) is distinct from (p_recipe_id, p_recipe_version, p_quote) then
      raise exception using errcode = '22023', message = 'WORKSHOP_REQUEST_CONFLICT';
    end if;
  else
    perform app_private.lock_character_item_inventory_v1(p_user_id, p_character_id, true);
    select inventory.revision into strict revision from app_private.character_item_inventory inventory
    where inventory.character_id = p_character_id;
    if p_expected_revision <> revision then
      raise exception using errcode = 'PT409', message = 'WORKSHOP_STALE_PREVIEW';
    end if;

    select * into recipe from app_private.workshop_recipes
    where recipe_id = p_recipe_id order by recipe_version desc limit 1;
    if not found or recipe.recipe_version <> p_recipe_version then
      raise exception using errcode = 'PT409', message = 'WORKSHOP_STALE_PREVIEW';
    end if;
    recipe_view := app_private.workshop_recipe_view_v1(p_character_id, recipe);
    if recipe_view is null or p_quote is distinct from recipe_view->>'quote' then
      raise exception using errcode = 'PT409', message = 'WORKSHOP_STALE_PREVIEW';
    end if;
    if recipe_view->'missingMaterials' = 'true'::jsonb then
      raise exception using errcode = '22023', message = 'WORKSHOP_MATERIALS_MISSING';
    end if;
    if recipe_view->'outputFits' <> 'true'::jsonb then
      raise exception using errcode = '22023', message = 'ITEM_CAPACITY';
    end if;

    for ingredient in select key, value::integer as quantity from jsonb_each_text(recipe.ingredients) order by key
    loop
      remaining := ingredient.quantity;
      for stack in
        select * from app_private.workshop_material_stacks_v1(p_character_id, ingredient.key) order by slot_index
      loop
        exit when remaining = 0;
        take := least(remaining, stack.quantity);
        if take = stack.quantity then
          delete from app_private.character_item_stacks where id = stack.id;
        else
          update app_private.character_item_stacks set quantity = quantity - take where id = stack.id;
        end if;
        remaining := remaining - take;
        consumed := consumed || jsonb_build_array(jsonb_build_object(
          'itemId', stack.item_id, 'stackId', stack.id, 'quantity', take,
          'acquiredContentVersion', stack.acquired_content_version, 'provenance', stack.provenance
        ));
      end loop;
      if remaining <> 0 then
        raise exception using errcode = '22023', message = 'WORKSHOP_MATERIALS_MISSING';
      end if;
    end loop;

    -- The ordinary grant owns stacking, capacity, version capture and the sole
    -- revision increment. Any failure rolls back its work and all material debits.
    grant_result := public.grant_character_items_v1(
      p_user_id, p_character_id, revision, 'workshop.craft:' || p_request_id::text,
      jsonb_build_array(jsonb_build_object('itemId', recipe.output_item_id, 'quantity', recipe.output_quantity))
    );
    if grant_result->'replayed' is distinct from 'false'::jsonb then
      raise exception using errcode = '22023', message = 'WORKSHOP_GRANT_CONFLICT';
    end if;
    insert into app_private.workshop_craft_receipts (
      character_id, request_id, recipe_id, recipe_version, quote, crafter_name, ingredients,
      output_item_id, output_name, output_content_version, output_quantity
    )
    select p_character_id, p_request_id, recipe.recipe_id, recipe.recipe_version, p_quote, character.name, consumed,
      recipe.output_item_id, recipe_view#>>'{output,name}', (recipe_view#>>'{output,contentVersion}')::integer, recipe.output_quantity
    from public.characters character where character.id = p_character_id
    returning * into strict receipt;
  end if;
  return jsonb_build_object(
    'view', app_private.character_workshop_view_v1(p_user_id, p_character_id),
    'receipt', jsonb_build_object(
      'requestId', receipt.request_id, 'outputName', receipt.output_name, 'quantity', receipt.output_quantity,
      'replayed', replayed
    )
  );
end; $$;

revoke all on function app_private.workshop_material_stacks_v1(uuid,text),
  app_private.workshop_recipe_view_v1(uuid,app_private.workshop_recipes),
  app_private.character_workshop_view_v1(uuid,uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.read_character_workshop_v1(uuid,uuid),
  public.craft_character_workshop_recipe_v1(uuid,uuid,uuid,text,integer,text,bigint)
  from public, anon, authenticated, service_role;
grant execute on function public.read_character_workshop_v1(uuid,uuid),
  public.craft_character_workshop_recipe_v1(uuid,uuid,uuid,text,integer,text,bigint) to service_role;

commit;
