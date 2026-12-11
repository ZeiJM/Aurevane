begin;

create table app_private.party_surveys (
  id uuid primary key default gen_random_uuid(),
  party_id uuid references app_private.parties(id) on delete set null,
  ready_check_id uuid not null unique,
  leader_character_id uuid references public.characters(id) on delete set null,
  checkpoints jsonb not null check (jsonb_typeof(checkpoints) = 'array' and jsonb_array_length(checkpoints) = 3),
  roster_size integer not null check (roster_size between 2 and 3),
  checkpoint integer not null default 0 check (checkpoint between 0 and 2),
  status text not null default 'active' check (status in ('active','completed','abandoned','expired')),
  started_at timestamptz not null,
  expires_at timestamptz not null,
  closed_at timestamptz
);
create unique index party_surveys_one_active_idx
  on app_private.party_surveys(party_id) where status = 'active' and party_id is not null;

create table app_private.party_survey_roster (
  survey_id uuid references app_private.party_surveys(id) on delete cascade,
  character_id uuid references public.characters(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key (survey_id,character_id),
  unique(survey_id,user_id)
);
create index party_survey_roster_character_idx on app_private.party_survey_roster(character_id,survey_id);

create table app_private.party_survey_arrivals (
  survey_id uuid not null,
  character_id uuid not null,
  checkpoint integer not null check (checkpoint between 0 and 2),
  world_version bigint not null check (world_version > 0),
  arrived_at timestamptz not null,
  primary key (survey_id,checkpoint,character_id),
  foreign key (survey_id,character_id) references app_private.party_survey_roster(survey_id,character_id) on delete cascade
);

alter table app_private.party_surveys enable row level security;
alter table app_private.party_survey_roster enable row level security;
alter table app_private.party_survey_arrivals enable row level security;
revoke all on app_private.party_surveys, app_private.party_survey_roster, app_private.party_survey_arrivals
  from public, anon, authenticated, service_role;

create function public.update_party_survey_v1(
  p_user_id uuid, p_character_id uuid, p_action text,
  p_survey_id uuid default null, p_checkpoint integer default null, p_checkpoints jsonb default null
)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_survey app_private.party_surveys%rowtype;
  v_party app_private.parties%rowtype;
  v_world app_private.character_world_state%rowtype;
  v_current jsonb;
  v_now timestamptz;
  v_changed integer;
begin
  if p_action is null or p_action not in ('view','start','check-in','abandon') then
    raise exception using errcode = '22023', message = 'SURVEY_INVALID_ACTION';
  end if;
  if not exists (
    select 1 from public.characters c where c.id=p_character_id and c.user_id=p_user_id
      and not exists(select 1 from app_private.character_deletion_requests d where d.character_id=c.id)
  ) then raise exception using errcode = '42501', message = 'SURVEY_CHARACTER_NOT_OWNED'; end if;

  if p_action = 'start' then
    select p.* into v_party from app_private.parties p
    join app_private.party_members m on m.party_id = p.id
    where m.user_id = p_user_id and m.character_id = p_character_id
    for update of p;
    if not found or (app_private.party_roster_v1(v_party.id))[1] is distinct from p_character_id then
      raise exception using errcode = '42501', message = 'SURVEY_LEADER_REQUIRED';
    end if;
    v_now := clock_timestamp();
    select * into v_survey from app_private.party_surveys
    where party_id=v_party.id and status='active' for update;
    if found and v_survey.expires_at <= v_now then
      update app_private.party_surveys set status='expired',closed_at=v_now where id=v_survey.id;
      v_survey := null;
    end if;
    if v_survey.id is null then
      if v_party.ready_check_id is null or v_party.ready_expires_at <= v_now
        or app_private.party_roster_v1(v_party.id) <> v_party.ready_roster
        or exists(select 1 from app_private.party_members pm where pm.party_id=v_party.id
          and (pm.ready_check_id is distinct from v_party.ready_check_id
            or exists (select 1 from app_private.character_deletion_requests d where d.character_id=pm.character_id))) then
        raise exception using errcode = '22023', message = 'SURVEY_PARTY_NOT_READY';
      end if;
      if exists (
        select 1 from app_private.party_survey_roster sr
        join app_private.party_surveys active on active.id=sr.survey_id
        where sr.character_id=any(v_party.ready_roster) and active.status='active' and active.expires_at>v_now
      ) then raise exception using errcode='22023',message='SURVEY_PARTY_BUSY'; end if;
      if not coalesce(jsonb_typeof(p_checkpoints)='array' and jsonb_array_length(p_checkpoints)=3,false)
        or exists(select 1 from jsonb_array_elements(p_checkpoints) cp
          where cp->>'sectorId' is distinct from 'verdant-expanse'
            or coalesce(cp->>'x','') !~ '^([0-9]|1[0-2])$'
            or coalesce(cp->>'y','') !~ '^[0-8]$'
            or coalesce(char_length(cp->>'label'),0) not between 1 and 64)
      then raise exception using errcode='22023', message='SURVEY_ROUTE_INVALID'; end if;
      insert into app_private.party_surveys(
        party_id,ready_check_id,leader_character_id,checkpoints,roster_size,started_at,expires_at
      ) values (
        v_party.id,v_party.ready_check_id,p_character_id,p_checkpoints,
        cardinality(v_party.ready_roster),v_now,v_now+interval '45 minutes'
      ) on conflict (ready_check_id) do nothing returning * into v_survey;
      if found then
        insert into app_private.party_survey_roster(survey_id,character_id,user_id)
        select v_survey.id,m.character_id,m.user_id from app_private.party_members m
        where m.party_id=v_party.id;
      else
        select * into v_survey from app_private.party_surveys where ready_check_id=v_party.ready_check_id;
      end if;
    end if;
  else
    select s.* into v_survey from app_private.party_surveys s
    join app_private.party_survey_roster r on r.survey_id=s.id
    where r.character_id=p_character_id and r.user_id=p_user_id
      and (case when p_action='view' then true else s.id=p_survey_id end)
    order by (s.status='active' and s.expires_at>statement_timestamp()) desc,s.started_at desc
    limit 1 for update of s;
    if not found then return jsonb_build_object('survey',null); end if;
    v_now := clock_timestamp();
    if v_survey.status='active' and v_survey.expires_at<=v_now then
      update app_private.party_surveys set status='expired',closed_at=v_now where id=v_survey.id
        returning * into v_survey;
    elsif v_survey.status='active' and p_action='abandon' then
      if v_survey.leader_character_id is distinct from p_character_id then
        raise exception using errcode='42501',message='SURVEY_LEADER_REQUIRED';
      end if;
      update app_private.party_surveys set status='abandoned',closed_at=v_now where id=v_survey.id
        returning * into v_survey;
    elsif v_survey.status='active' and p_action='check-in' and p_checkpoint=v_survey.checkpoint then
      v_current := v_survey.checkpoints->v_survey.checkpoint;
      select * into v_world from app_private.character_world_state where character_id=p_character_id for share;
      if not found or v_world.sector_id is distinct from v_current->>'sectorId'
        or v_world.x is distinct from (v_current->>'x')::integer
        or v_world.y is distinct from (v_current->>'y')::integer
        or app_private.world_block_reason_v1(p_user_id,p_character_id) is not null
      then raise exception using errcode='22023',message='SURVEY_CHECKPOINT_NOT_REACHED'; end if;

      insert into app_private.party_survey_arrivals(survey_id,character_id,checkpoint,world_version,arrived_at)
      values(v_survey.id,p_character_id,v_survey.checkpoint,(v_world.state->>'version')::bigint,v_now)
      on conflict do nothing;
      get diagnostics v_changed = row_count;
      if v_changed=1 and (
        select count(*) from app_private.party_survey_arrivals a
        where a.survey_id=v_survey.id and a.checkpoint=v_survey.checkpoint
      )=v_survey.roster_size then
        update app_private.party_surveys set
          checkpoint=least(checkpoint+1,2),
          status=case when checkpoint=2 then 'completed' else status end,
          closed_at=case when checkpoint=2 then v_now else closed_at end
        where id=v_survey.id returning * into v_survey;
      end if;
    end if;
  end if;

  if not exists(select 1 from app_private.party_survey_roster r
    where r.survey_id=v_survey.id and r.character_id=p_character_id and r.user_id=p_user_id)
  then return jsonb_build_object('survey',null); end if;

  return jsonb_build_object('survey',jsonb_build_object(
    'id',v_survey.id,'status',v_survey.status,'checkpoint',v_survey.checkpoint,
    'checkpoints',v_survey.checkpoints,'expiresAt',v_survey.expires_at,
    'leader',v_survey.leader_character_id=p_character_id,
    'members',(select jsonb_agg(jsonb_build_object(
      'name',c.name,'self',r.character_id=p_character_id,
      'arrived',exists(select 1 from app_private.party_survey_arrivals a
        where a.survey_id=r.survey_id and a.character_id=r.character_id and a.checkpoint=v_survey.checkpoint)
    ) order by c.name) from app_private.party_survey_roster r
    join public.characters c on c.id=r.character_id where r.survey_id=v_survey.id)
  ));
end;
$$;

revoke all on function public.update_party_survey_v1(uuid,uuid,text,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.update_party_survey_v1(uuid,uuid,text,uuid,integer,jsonb) to service_role;

commit;
