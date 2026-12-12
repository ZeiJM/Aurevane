begin;

create table app_private.nation_publications (
  nation_id text not null check (nation_id ~ '^[a-z][a-z0-9-]{2,59}$'),
  version integer not null check (version > 0),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  values_text text not null check (char_length(btrim(values_text)) between 1 and 700),
  obligations text not null check (char_length(btrim(obligations)) between 1 and 700),
  representative_npc_id uuid not null,
  representative_revision bigint not null check (representative_revision > 0),
  representative_name text not null,
  introduction_sector_id text not null,
  introduction_place text not null,
  accepting_pledges boolean not null,
  published_by uuid not null,
  published_at timestamptz not null default clock_timestamp(),
  primary key (nation_id, version)
);

create table app_private.character_nation_choices (
  character_id uuid not null references public.characters(id) on delete cascade,
  version integer not null check (version > 0),
  nation_id text,
  nation_version integer,
  effective_at timestamptz not null default clock_timestamp(),
  primary key (character_id, version),
  foreign key (nation_id, nation_version)
    references app_private.nation_publications(nation_id, version) match full
);
create index character_nation_choices_effective_idx
  on app_private.character_nation_choices(character_id, effective_at desc, version desc);

create table app_private.nation_campaigns (
  run_id uuid primary key references app_private.event_runs(id) on delete cascade,
  goal integer not null check (goal between 1 and 1000000),
  published_by uuid not null,
  published_at timestamptz not null default clock_timestamp()
);

create table app_private.nation_campaign_entries (
  run_id uuid not null references app_private.nation_campaigns(run_id) on delete cascade,
  nation_id text not null,
  nation_version integer not null,
  primary key (run_id, nation_id),
  foreign key (nation_id, nation_version)
    references app_private.nation_publications(nation_id, version)
);

-- A campaign's first credited activity fixes the account's nation for that run.
create table app_private.nation_campaign_accounts (
  run_id uuid not null,
  user_id uuid not null references public.player_profiles(user_id) on delete cascade,
  nation_id text not null,
  primary key (run_id, user_id),
  foreign key (run_id, nation_id)
    references app_private.nation_campaign_entries(run_id, nation_id) on delete cascade
);
create index nation_campaign_accounts_entry_idx
  on app_private.nation_campaign_accounts(run_id, nation_id);
create index nation_campaign_accounts_user_idx on app_private.nation_campaign_accounts(user_id);

create table app_private.nation_campaign_credits (
  run_id uuid not null,
  user_id uuid not null,
  credited_day date not null,
  contribution_id uuid unique references app_private.event_contributions(id) on delete set null,
  occurred_at timestamptz not null,
  primary key (run_id, user_id, credited_day),
  foreign key (run_id, user_id)
    references app_private.nation_campaign_accounts(run_id, user_id) on delete cascade
);

alter table app_private.nation_publications enable row level security;
alter table app_private.character_nation_choices enable row level security;
alter table app_private.nation_campaigns enable row level security;
alter table app_private.nation_campaign_entries enable row level security;
alter table app_private.nation_campaign_accounts enable row level security;
alter table app_private.nation_campaign_credits enable row level security;
revoke all on app_private.nation_publications, app_private.character_nation_choices,
  app_private.nation_campaigns, app_private.nation_campaign_entries, app_private.nation_campaign_accounts,
  app_private.nation_campaign_credits from public, anon, authenticated, service_role;

create function app_private.assert_nation_character_v1(p_user_id uuid, p_character_id uuid)
returns void language plpgsql stable set search_path = '' as $$
begin
  if not exists (select 1 from public.characters
      where id = p_character_id and user_id = p_user_id)
    or exists (select 1 from app_private.character_deletion_requests
      where character_id = p_character_id)
    or exists (select 1 from app_private.account_deletion_requests where user_id = p_user_id)
  then
    raise exception using errcode = '42501', message = 'NATION_CHARACTER_UNAVAILABLE';
  end if;
end; $$;

create function app_private.nation_publication_view_v1(p_nation app_private.nation_publications)
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('id', p_nation.nation_id, 'version', p_nation.version,
    'name', p_nation.name, 'values', p_nation.values_text, 'obligations', p_nation.obligations,
    'representative', p_nation.representative_name, 'sectorId', p_nation.introduction_sector_id,
    'place', p_nation.introduction_place, 'acceptingPledges', p_nation.accepting_pledges);
$$;

create function public.read_nations_v1(p_user_id uuid, p_character_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  choice app_private.character_nation_choices%rowtype;
  committed_nation app_private.nation_publications%rowtype;
  nations jsonb;
  campaigns jsonb;
begin
  perform app_private.assert_nation_character_v1(p_user_id, p_character_id);
  select * into choice from app_private.character_nation_choices
    where character_id = p_character_id order by version desc limit 1;
  if choice.nation_id is not null then
    select * into committed_nation from app_private.nation_publications
      where nation_id = choice.nation_id and version = choice.nation_version;
  end if;

  select coalesce(jsonb_agg(app_private.nation_publication_view_v1(latest.publication)
      order by (latest.publication).name, (latest.publication).nation_id), '[]'::jsonb) into nations
    from (select distinct on (nation_id) nation as publication from app_private.nation_publications nation
      order by nation_id, version desc) latest;

  with visible as (
    select campaign.run_id, campaign.goal, run.started_at, run.scheduled_end_at,
      run.lifecycle_status, definition.definition->>'title' as title,
      run.lifecycle_status = 'live' and run.scheduled_end_at > statement_timestamp() as open
    from app_private.nation_campaigns campaign
    join app_private.event_runs run on run.id = campaign.run_id
    join app_private.event_definition_versions definition on definition.id = run.definition_version_id
    where run.started_at <= statement_timestamp()
      and run.lifecycle_status in ('live','paused','resolving','ended','archived','emergency-stopped')
    order by (run.lifecycle_status in ('live','paused')) desc, run.started_at desc, campaign.run_id
    limit 12
  )
  select coalesce(jsonb_agg(jsonb_build_object('id', visible.run_id, 'goal', visible.goal,
      'title', visible.title, 'endsAt', visible.scheduled_end_at,
      'status', case when visible.open then 'open'
        when visible.lifecycle_status = 'paused' and visible.scheduled_end_at > statement_timestamp() then 'paused'
        else 'closed' end,
      'arrivals', exists (select 1 from app_private.event_run_objectives objective
        where objective.run_id = visible.run_id and objective.objective_status = 'active'
          and objective.arrival_position is not null),
      'victories', exists (select 1 from app_private.event_run_objectives objective
        where objective.run_id = visible.run_id and objective.objective_status = 'active'
          and objective.battle_result->>'outcome' = 'victory'),
      'accountNationId', enrolled.nation_id,
      'creditedToday', exists (select 1 from app_private.nation_campaign_credits credit
        where credit.run_id = visible.run_id and credit.user_id = p_user_id
          and credit.credited_day = (statement_timestamp() at time zone 'UTC')::date),
      'entries', scores.entries)
    order by visible.open desc, visible.started_at desc, visible.run_id), '[]'::jsonb)
    into campaigns
  from visible
  left join app_private.nation_campaign_accounts enrolled
    on enrolled.run_id = visible.run_id and enrolled.user_id = p_user_id
  cross join lateral (
    select jsonb_agg(jsonb_build_object('nationId', entry.nation_id, 'name', nation.name,
      'contributions', count_by_nation.total)
      order by nation.name, entry.nation_id) as entries
    from app_private.nation_campaign_entries entry
    join app_private.nation_publications nation on nation.nation_id = entry.nation_id
      and nation.version = entry.nation_version
    cross join lateral (
      select count(*) as total
      from app_private.nation_campaign_accounts member
      join app_private.nation_campaign_credits credit
        on credit.run_id = member.run_id and credit.user_id = member.user_id
      where member.run_id = entry.run_id and member.nation_id = entry.nation_id
    ) count_by_nation
    where entry.run_id = visible.run_id
  ) scores;

  return jsonb_build_object('version', coalesce(choice.version, 0),
    'status', case when choice.version is null then 'undecided'
      when choice.nation_id is null then 'deferred' else 'pledged' end,
    'allegiance', case when choice.nation_id is not null
      then app_private.nation_publication_view_v1(committed_nation) end,
    'nations', nations, 'campaigns', campaigns);
end; $$;

create function public.commit_nation_allegiance_v1(
  p_user_id uuid, p_character_id uuid, p_expected_version integer, p_action text,
  p_nation_id text, p_nation_version integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  choice app_private.character_nation_choices%rowtype;
  publication app_private.nation_publications%rowtype;
begin
  perform 1 from public.characters where id = p_character_id and user_id = p_user_id for update;
  perform app_private.assert_nation_character_v1(p_user_id, p_character_id);
  select * into choice from app_private.character_nation_choices
    where character_id = p_character_id order by version desc limit 1;
  if p_expected_version is distinct from coalesce(choice.version, 0) then
    raise exception using errcode = 'PT409', message = 'NATION_STALE_CHOICE';
  end if;
  if p_action is null or p_action not in ('pledge', 'defer', 'leave')
    or (p_action <> 'pledge' and (p_nation_id is not null or p_nation_version is not null))
    or (p_action = 'pledge' and (p_nation_id is null or p_nation_version is null))
    or (p_action = 'leave' and choice.nation_id is null)
    or (p_action in ('pledge','defer') and choice.nation_id is not null)
  then
    raise exception using errcode = '22023', message = 'NATION_CHOICE_INVALID';
  end if;

  if p_action = 'pledge' then
    perform pg_advisory_xact_lock(hashtextextended('nation-publication:' || p_nation_id, 0));
    select * into publication from app_private.nation_publications
      where nation_id = p_nation_id order by version desc limit 1;
    if not found or not publication.accepting_pledges or publication.version <> p_nation_version then
      raise exception using errcode = 'PT409', message = 'NATION_PUBLICATION_CHANGED';
    end if;
  elsif p_action = 'defer' and choice.version is not null then
    return public.read_nations_v1(p_user_id, p_character_id);
  end if;

  insert into app_private.character_nation_choices(character_id, version, nation_id, nation_version)
    values (p_character_id, p_expected_version + 1, p_nation_id, p_nation_version);
  return public.read_nations_v1(p_user_id, p_character_id);
end; $$;

create function public.publish_nation_v1(
  p_user_id uuid, p_character_id uuid, p_nation_id text, p_expected_version integer,
  p_name text, p_values text, p_obligations text, p_representative_id uuid,
  p_sector_id text, p_place text, p_accepting_pledges boolean
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  current_version integer;
  representative jsonb;
begin
  perform app_private.assert_game_owner_v1(p_user_id);
  perform app_private.assert_nation_character_v1(p_user_id, p_character_id);
  if p_nation_id is null or p_nation_id !~ '^[a-z][a-z0-9-]{2,59}$'
    or p_name is null or char_length(btrim(p_name)) not between 1 and 80
    or p_values is null or char_length(btrim(p_values)) not between 1 and 700
    or p_obligations is null or char_length(btrim(p_obligations)) not between 1 and 700
    or p_sector_id is null or p_sector_id !~ '^[a-z0-9][a-z0-9:-]{1,99}$'
    or p_place is null or char_length(btrim(p_place)) not between 1 and 160
    or p_accepting_pledges is null
  then
    raise exception using errcode = '22023', message = 'NATION_PUBLICATION_INVALID';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('nation-publication:' || p_nation_id, 0));
  select coalesce(max(version), 0) into current_version from app_private.nation_publications
    where nation_id = p_nation_id;
  if p_expected_version is distinct from current_version then
    raise exception using errcode = 'PT409', message = 'NATION_PUBLICATION_CHANGED';
  end if;
  select world into representative from app_private.npc_designs where id = p_representative_id;
  if representative->>'sectorId' is distinct from p_sector_id then
    raise exception using errcode = '22023', message = 'NATION_REPRESENTATIVE_UNAVAILABLE';
  end if;

  insert into app_private.nation_publications(nation_id, version, name, values_text, obligations,
    representative_npc_id, representative_revision, representative_name, introduction_sector_id,
    introduction_place, accepting_pledges, published_by)
  values (p_nation_id, current_version + 1, btrim(p_name), btrim(p_values), btrim(p_obligations),
    p_representative_id, (representative->>'revision')::bigint, representative->>'name',
    p_sector_id, btrim(p_place), p_accepting_pledges, p_user_id);
  return current_version + 1;
end; $$;

create function public.publish_nation_campaign_v1(
  p_user_id uuid, p_character_id uuid, p_run_id uuid, p_goal integer
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  event_run app_private.event_runs%rowtype;
  definition jsonb;
begin
  perform app_private.assert_game_owner_v1(p_user_id);
  perform app_private.assert_nation_character_v1(p_user_id, p_character_id);
  select * into event_run from app_private.event_runs where id = p_run_id for update;
  if exists (select 1 from app_private.nation_campaigns where run_id = p_run_id and goal = p_goal) then
    return p_run_id;
  end if;

  select version.definition into definition from app_private.event_definition_versions version
    where version.id = event_run.definition_version_id;
  if event_run.run_mode is distinct from 'production' or event_run.lifecycle_status <> 'scheduled'
    or event_run.scheduled_start_at is null or event_run.scheduled_start_at <= clock_timestamp()
    or event_run.scheduled_end_at is null or p_goal is null or p_goal not between 1 and 1000000
    or definition->>'category' is distinct from 'world-events'
    or event_run.scope_type not in ('global','region')
    or not exists (select 1 from app_private.event_run_objectives objective
      where objective.run_id = p_run_id and (objective.arrival_position is not null
        or objective.battle_result->>'outcome' = 'victory'))
  then
    raise exception using errcode = '22023', message = 'NATION_CAMPAIGN_EVENT_UNAVAILABLE';
  end if;
  if exists (select 1 from app_private.nation_campaigns where run_id = p_run_id) then
    raise exception using errcode = 'PT409', message = 'NATION_CAMPAIGN_ALREADY_PUBLISHED';
  end if;

  insert into app_private.nation_campaigns(run_id, goal, published_by)
    values (p_run_id, p_goal, p_user_id);
  insert into app_private.nation_campaign_entries(run_id, nation_id, nation_version)
    select p_run_id, latest.nation_id, latest.version
    from (select distinct on (nation_id) * from app_private.nation_publications
      order by nation_id, version desc) latest;
  if not found then
    raise exception using errcode = '22023', message = 'NATION_CAMPAIGN_REQUIRES_NATIONS';
  end if;
  return p_run_id;
end; $$;

create function app_private.credit_nation_campaign_v1()
returns trigger language plpgsql set search_path = '' as $$
declare
  campaign_published_at timestamptz;
  admission_at timestamptz;
  completed_at timestamptz;
  pledge app_private.character_nation_choices%rowtype;
begin
  if new.source_system not in ('world-arrival','world-npc-result') then return new; end if;
  select published_at into campaign_published_at from app_private.nation_campaigns
    where run_id = new.run_id;
  if not found then return new; end if;

  -- Both source keys are reserved by the existing World Event kernel. For battle
  -- credits use the actual admission and terminal receipt, including its outcome.
  if new.source_system = 'world-arrival' then
    completed_at := (new.provenance->>'arrivedAt')::timestamptz;
    admission_at := completed_at;
  else
    select admission.admitted_at, receipt.occurred_at into admission_at, completed_at
    from app_private.world_npc_battles admission
    join app_private.world_npc_terminal_receipts receipt using (battle_session_id)
    where admission.battle_session_id = (new.provenance->>'battleSessionId')::uuid
      and admission.character_id = new.character_id and receipt.outcome = 'victory';
  end if;
  if admission_at is null or completed_at is null or admission_at < campaign_published_at
    or completed_at < admission_at then return new; end if;

  select * into pledge from app_private.character_nation_choices
    where character_id = new.character_id and effective_at <= completed_at
    order by effective_at desc, version desc limit 1;
  if pledge.nation_id is null or pledge.effective_at > admission_at or not exists (
    select 1 from app_private.nation_campaign_entries entry
    where entry.run_id = new.run_id and entry.nation_id = pledge.nation_id
  ) then return new; end if;

  insert into app_private.nation_campaign_accounts(run_id, user_id, nation_id)
    values (new.run_id, new.user_id, pledge.nation_id)
    on conflict (run_id, user_id) do nothing;
  if not exists (select 1 from app_private.nation_campaign_accounts member
    where member.run_id = new.run_id and member.user_id = new.user_id
      and member.nation_id = pledge.nation_id) then return new; end if;
  insert into app_private.nation_campaign_credits(run_id, user_id, credited_day, contribution_id, occurred_at)
    values (new.run_id, new.user_id, (completed_at at time zone 'UTC')::date, new.id, completed_at)
    on conflict do nothing;
  return new;
end; $$;
create trigger credit_nation_campaign_v1 after insert on app_private.event_contributions
  for each row execute function app_private.credit_nation_campaign_v1();

revoke all on function app_private.assert_nation_character_v1(uuid, uuid),
  app_private.nation_publication_view_v1(app_private.nation_publications),
  app_private.credit_nation_campaign_v1() from public, anon, authenticated, service_role;
revoke all on function public.read_nations_v1(uuid, uuid),
  public.commit_nation_allegiance_v1(uuid, uuid, integer, text, text, integer),
  public.publish_nation_v1(uuid, uuid, text, integer, text, text, text, uuid, text, text, boolean),
  public.publish_nation_campaign_v1(uuid, uuid, uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.read_nations_v1(uuid, uuid),
  public.commit_nation_allegiance_v1(uuid, uuid, integer, text, text, integer),
  public.publish_nation_v1(uuid, uuid, text, integer, text, text, text, uuid, text, text, boolean),
  public.publish_nation_campaign_v1(uuid, uuid, uuid, integer) to service_role;

commit;
