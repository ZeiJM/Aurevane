begin;

create table app_private.profession_definitions (
  id text primary key,
  track text not null check (track in ('craft', 'gathering')),
  name text not null,
  description text not null,
  unique (id, track)
);

insert into app_private.profession_definitions values
  ('weaponwright','craft','Weaponwright','Work metals, timber and weapon components. In field crafting, make Whetstone Charms.'),
  ('outfitter','craft','Outfitter','Prepare protective equipment and field supplies. In field crafting, make Mender Salve and Purifying Incense.'),
  ('enchanter','craft','Enchanter','Prepare sigils and reagents for enchantment. In field crafting, make Ward Sigil Scrolls.'),
  ('prospector','gathering','Prospector','Specialize in ore, stone and crystals.'),
  ('forager','gathering','Forager','Specialize in herbs, fibers, wood and resins.'),
  ('tracker','gathering','Tracker','Specialize in hides, creature parts and traces.');

create table app_private.profession_levels (
  level smallint primary key check (level between 1 and 5),
  minimum_xp integer not null unique check (minimum_xp >= 0)
);

-- A field-only preview curve. Later resource and higher-rank recipes use
-- separately reviewed pacing before the full profession progression opens.
insert into app_private.profession_levels values (1,0), (2,48), (3,180), (4,460), (5,960);

create table app_private.character_professions (
  character_id uuid not null references public.characters(id) on delete cascade,
  track text not null,
  profession_id text not null,
  apprenticeship_id uuid not null unique,
  xp integer not null default 0 check (xp >= 0),
  chosen_at timestamptz not null default clock_timestamp(),
  primary key (character_id, track),
  foreign key (profession_id, track) references app_private.profession_definitions (id, track)
);

create table app_private.profession_choice_receipts (
  character_id uuid not null references public.characters(id) on delete cascade,
  request_id uuid not null,
  profession_id text not null references app_private.profession_definitions (id),
  announced_apprenticeship_id uuid,
  announced_xp integer not null,
  confirmed_switch boolean not null,
  accepted_apprenticeship_id uuid not null,
  chosen_at timestamptz not null default clock_timestamp(),
  primary key (character_id, request_id)
);

-- Field recipes are available to all characters. The training ledger awards XP
-- only when that recipe edition matches the character's active craft specialty.
insert into app_private.workshop_recipes (recipe_id, recipe_version, ingredients, output_item_id, output_quantity)
values ('field-ward-sigil-scroll',1,'{"glimmer-dust":3,"wyrm-scale-shard":1}','ward-sigil-scroll',1);

create table app_private.workshop_profession_training (
  recipe_id text not null,
  recipe_version integer not null,
  profession_id text not null references app_private.profession_definitions (id),
  recipe_level smallint not null references app_private.profession_levels (level),
  base_xp smallint not null check (base_xp between 1 and 99),
  primary key (recipe_id, recipe_version),
  foreign key (recipe_id, recipe_version) references app_private.workshop_recipes (recipe_id, recipe_version)
);

insert into app_private.workshop_profession_training values
  ('field-whetstone-charm',1,'weaponwright',1,8),
  ('field-mender-salve',1,'outfitter',1,8),
  ('field-purifying-incense',1,'outfitter',1,8),
  ('field-ward-sigil-scroll',1,'enchanter',1,8);

create table app_private.profession_craft_xp_receipts (
  character_id uuid not null,
  craft_request_id uuid not null,
  profession_id text not null references app_private.profession_definitions (id),
  apprenticeship_id uuid not null,
  earned_xp smallint not null check (earned_xp > 0),
  resulting_xp integer not null check (resulting_xp >= earned_xp),
  awarded_at timestamptz not null default clock_timestamp(),
  primary key (character_id, craft_request_id),
  foreign key (character_id, craft_request_id)
    references app_private.workshop_craft_receipts (character_id, request_id) on delete cascade
);

alter table app_private.profession_definitions enable row level security;
alter table app_private.profession_levels enable row level security;
alter table app_private.character_professions enable row level security;
alter table app_private.profession_choice_receipts enable row level security;
alter table app_private.workshop_profession_training enable row level security;
alter table app_private.profession_craft_xp_receipts enable row level security;
revoke all on table app_private.profession_definitions, app_private.profession_levels,
  app_private.character_professions, app_private.profession_choice_receipts,
  app_private.workshop_profession_training, app_private.profession_craft_xp_receipts
  from public, anon, authenticated, service_role;

create function app_private.profession_level_v1(p_xp integer)
returns smallint language sql stable set search_path = '' as $$
  select max(level) from app_private.profession_levels where minimum_xp <= p_xp;
$$;

create function app_private.award_workshop_profession_xp_v1()
returns trigger language plpgsql set search_path = '' as $$
declare
  apprenticeship app_private.character_professions%rowtype;
  training app_private.workshop_profession_training%rowtype;
  level smallint;
  next_xp integer;
  earned smallint;
begin
  select * into training from app_private.workshop_profession_training
  where recipe_id = new.recipe_id and recipe_version = new.recipe_version;
  if not found then return null; end if;
  -- Receipt insertion already holds catalogue, account, character and Item locks.
  select * into apprenticeship from app_private.character_professions
  where character_id = new.character_id and track = 'craft' and profession_id = training.profession_id
  for update;
  if not found then return null; end if;

  level := app_private.profession_level_v1(apprenticeship.xp);
  earned := case
    when level = 5 or level - training.recipe_level >= 2 then 0
    when level > training.recipe_level then training.base_xp / 2
    else training.base_xp
  end;
  if earned = 0 then return null; end if;

  next_xp := apprenticeship.xp + earned;
  insert into app_private.profession_craft_xp_receipts (
    character_id, craft_request_id, profession_id, apprenticeship_id, earned_xp, resulting_xp
  ) values (new.character_id, new.request_id, apprenticeship.profession_id, apprenticeship.apprenticeship_id, earned, next_xp);
  update app_private.character_professions set xp = next_xp
  where character_id = new.character_id and track = 'craft';
  return null;
end; $$;

create trigger award_workshop_profession_xp
after insert on app_private.workshop_craft_receipts
for each row execute function app_private.award_workshop_profession_xp_v1();

create function app_private.character_professions_view_v1(p_character_id uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'characterId', p_character_id,
    'options', (
      select jsonb_agg(jsonb_build_object('id', id, 'track', track, 'name', name, 'description', description)
        order by case id when 'weaponwright' then 1 when 'outfitter' then 2 when 'enchanter' then 3
          when 'prospector' then 4 when 'forager' then 5 else 6 end)
      from app_private.profession_definitions
    ),
    'selections', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'professionId', profession_id, 'track', track, 'apprenticeshipId', apprenticeship_id,
        'xp', xp, 'level', app_private.profession_level_v1(xp), 'nextLevelXp', (
          select min(minimum_xp) from app_private.profession_levels where minimum_xp > apprenticeship.xp
        )
      ) order by track), '[]'::jsonb)
      from app_private.character_professions apprenticeship where character_id = p_character_id
    )
  );
$$;

create function public.read_character_professions_v1(p_user_id uuid, p_character_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform app_private.lock_character_item_inventory_v1(p_user_id, p_character_id, false);
  return app_private.character_professions_view_v1(p_character_id);
end; $$;

create function public.choose_character_profession_v1(
  p_user_id uuid, p_character_id uuid, p_request_id uuid, p_profession_id text,
  p_expected_apprenticeship_id uuid, p_expected_xp integer, p_confirm_switch boolean
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  profession app_private.profession_definitions%rowtype;
  current_choice app_private.character_professions%rowtype;
  receipt app_private.profession_choice_receipts%rowtype;
  next_apprenticeship_id uuid;
begin
  if p_request_id is null or p_expected_xp is null or p_expected_xp < 0 or p_confirm_switch is null then
    raise exception using errcode = '22023', message = 'PROFESSION_REQUEST_INVALID';
  end if;
  perform app_private.lock_character_item_inventory_v1(p_user_id, p_character_id, false);
  select * into receipt from app_private.profession_choice_receipts
  where character_id = p_character_id and request_id = p_request_id;
  if found then
    if (receipt.profession_id, receipt.announced_apprenticeship_id, receipt.announced_xp, receipt.confirmed_switch)
      is distinct from (p_profession_id, p_expected_apprenticeship_id, p_expected_xp, p_confirm_switch) then
      raise exception using errcode = '22023', message = 'PROFESSION_REQUEST_CONFLICT';
    end if;
    return app_private.character_professions_view_v1(p_character_id);
  end if;

  perform app_private.lock_character_item_inventory_v1(p_user_id, p_character_id, true);
  select * into profession from app_private.profession_definitions where id = p_profession_id;
  if not found then raise exception using errcode = '22023', message = 'PROFESSION_UNAVAILABLE'; end if;
  select * into current_choice from app_private.character_professions
  where character_id = p_character_id and track = profession.track for update;
  if current_choice.apprenticeship_id is distinct from p_expected_apprenticeship_id
    or coalesce(current_choice.xp, 0) <> p_expected_xp then
    raise exception using errcode = 'PT409', message = 'PROFESSION_PREVIEW_STALE';
  end if;

  if current_choice.profession_id = p_profession_id then
    next_apprenticeship_id := current_choice.apprenticeship_id;
  else
    if current_choice.apprenticeship_id is not null and not p_confirm_switch then
      raise exception using errcode = '22023', message = 'PROFESSION_CONFIRM_SWITCH';
    end if;
    next_apprenticeship_id := gen_random_uuid();
    insert into app_private.character_professions (character_id, track, profession_id, apprenticeship_id)
    values (p_character_id, profession.track, p_profession_id, next_apprenticeship_id)
    on conflict (character_id, track) do update set
      profession_id = excluded.profession_id, apprenticeship_id = excluded.apprenticeship_id,
      xp = excluded.xp, chosen_at = excluded.chosen_at;
    -- A held Workshop preview must not train a different apprenticeship.
    if profession.track = 'craft' then
      update app_private.character_item_inventory set revision = revision + 1
      where character_id = p_character_id;
    end if;
  end if;

  insert into app_private.profession_choice_receipts (
    character_id, request_id, profession_id, announced_apprenticeship_id, announced_xp,
    confirmed_switch, accepted_apprenticeship_id
  ) values (
    p_character_id, p_request_id, p_profession_id, p_expected_apprenticeship_id, p_expected_xp,
    p_confirm_switch, next_apprenticeship_id
  );
  return app_private.character_professions_view_v1(p_character_id);
end; $$;

revoke all on function app_private.profession_level_v1(integer),
  app_private.award_workshop_profession_xp_v1(), app_private.character_professions_view_v1(uuid)
  from public, anon, authenticated, service_role;
revoke all on function public.read_character_professions_v1(uuid,uuid),
  public.choose_character_profession_v1(uuid,uuid,uuid,text,uuid,integer,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.read_character_professions_v1(uuid,uuid),
  public.choose_character_profession_v1(uuid,uuid,uuid,text,uuid,integer,boolean) to service_role;

commit;
