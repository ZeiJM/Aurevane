begin;

create table app_private.incarnation_versions (
  incarnation_id text not null check (incarnation_id in (
    'timevault','the-unwritten','forsaken-boundary','fourfold-soul',
    'the-interstice','sovereign-trial','anima','endless-horizon'
  )),
  content_version integer not null check (content_version > 0),
  definition jsonb not null check (jsonb_typeof(definition) = 'object'),
  enabled boolean not null,
  author_user_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (incarnation_id, content_version)
);
create table app_private.character_incarnations (
  character_id uuid primary key references public.characters(id) on delete cascade,
  incarnation_id text not null,
  content_version integer not null,
  assigned_by uuid not null,
  assigned_at timestamptz not null default now(),
  foreign key (incarnation_id, content_version)
    references app_private.incarnation_versions(incarnation_id, content_version)
);
create table app_private.incarnation_drafts (
  author_user_id uuid not null,
  incarnation_id text not null check (incarnation_id in (
    'timevault','the-unwritten','forsaken-boundary','fourfold-soul',
    'the-interstice','sovereign-trial','anima','endless-horizon'
  )),
  based_on_version integer not null check (based_on_version >= 0),
  definition jsonb not null check (jsonb_typeof(definition) = 'object' and pg_column_size(definition) <= 131072),
  enabled boolean not null,
  updated_at timestamptz not null default now(),
  primary key (author_user_id, incarnation_id)
);
revoke all on table app_private.incarnation_versions, app_private.character_incarnations, app_private.incarnation_drafts
  from public, anon, authenticated, service_role;

create function public.read_character_incarnation_v1(p_character_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', version.incarnation_id, 'version', version.content_version,
    'definition', version.definition
  )
  from app_private.character_incarnations bound
  join app_private.incarnation_versions version using (incarnation_id, content_version)
  where bound.character_id = p_character_id and version.enabled
    and (select latest.enabled
         from app_private.incarnation_versions latest
         where latest.incarnation_id = bound.incarnation_id
         order by latest.content_version desc limit 1)
$$;
create function public.list_incarnation_versions_v1()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('id', row.incarnation_id, 'version', row.content_version,
      'enabled', row.enabled, 'definition', row.definition)
    order by row.incarnation_id, row.content_version desc
  ), '[]'::jsonb)
  from app_private.incarnation_versions row
$$;

create function public.read_incarnation_technique_pool_v1(p_character_id uuid)
returns table(skill_id text, content_version integer, eligibility_id text)
language sql stable security definer set search_path = '' as $$
  select a.skill_id, a.skill_content_version, a.eligibility_discipline_id
  from app_private.character_discipline_skill_availability_v1(p_character_id) a
  where app_private.discipline_unlocked_v1(p_character_id, a.eligibility_discipline_id)
  order by a.skill_id, a.eligibility_discipline_id
$$;

create function public.list_incarnation_drafts_v1(p_author_user_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', d.incarnation_id, 'version', d.based_on_version,
    'definition', d.definition, 'enabled', d.enabled) order by d.incarnation_id), '[]'::jsonb)
  from app_private.incarnation_drafts d where d.author_user_id = p_author_user_id
$$;
create function public.save_incarnation_draft_v1(p_author_user_id uuid, p_incarnation_id text,
  p_definition jsonb, p_enabled boolean, p_expected_version integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('incarnation:' || p_incarnation_id, 0));
  if p_expected_version is distinct from (select coalesce(max(content_version), 0)
    from app_private.incarnation_versions where incarnation_id = p_incarnation_id) then
    raise exception using errcode = 'PT409', message = 'INCARNATION_VERSION_CHANGED';
  end if;
  insert into app_private.incarnation_drafts(author_user_id, incarnation_id, based_on_version, definition, enabled)
  values(p_author_user_id, p_incarnation_id, p_expected_version, p_definition, p_enabled)
  on conflict (author_user_id, incarnation_id) do update set based_on_version=excluded.based_on_version,
    definition=excluded.definition, enabled=excluded.enabled, updated_at=now();
end
$$;

create function public.publish_incarnation_version_v1(
  p_author_user_id uuid,
  p_incarnation_id text,
  p_definition jsonb,
  p_enabled boolean,
  p_expected_version integer
) returns integer language plpgsql security definer set search_path = '' as $$
declare version integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('incarnation:' || p_incarnation_id, 0));
  select coalesce(max(content_version), 0) into version
  from app_private.incarnation_versions where incarnation_id = p_incarnation_id;
  if p_expected_version is distinct from version then
    raise exception using errcode = 'PT409', message = 'INCARNATION_VERSION_CHANGED';
  end if;
  if p_definition->>'schemaVersion' is distinct from '1'
    or jsonb_typeof(p_definition->'behaviors') is distinct from 'array'
    or pg_column_size(p_definition) > 131072 then
    raise exception using errcode = '22023', message = 'INCARNATION_DEFINITION_INVALID';
  end if;
  insert into app_private.incarnation_versions(incarnation_id, content_version, definition, enabled, author_user_id)
    values(p_incarnation_id, version + 1, p_definition, p_enabled, p_author_user_id);
  delete from app_private.incarnation_drafts d where d.author_user_id=p_author_user_id
    and d.incarnation_id=p_incarnation_id and d.based_on_version=version
    and d.definition=p_definition and d.enabled=p_enabled;
  return version + 1;
end
$$;
create function public.assign_character_incarnation_v1(
  p_author_user_id uuid, p_character_id uuid, p_incarnation_id text, p_content_version integer
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_incarnation_id is null then
    delete from app_private.character_incarnations where character_id = p_character_id;
    return;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('incarnation:' || p_incarnation_id, 0));
  if not exists(select 1 from app_private.incarnation_versions
    where incarnation_id = p_incarnation_id and content_version = p_content_version and enabled)
    or not coalesce((select enabled from app_private.incarnation_versions
      where incarnation_id = p_incarnation_id order by content_version desc limit 1), false) then
    raise exception using errcode = '22023', message = 'INCARNATION_UNAVAILABLE';
  end if;
  insert into app_private.character_incarnations(character_id, incarnation_id, content_version, assigned_by)
    values (p_character_id, p_incarnation_id, p_content_version, p_author_user_id)
  on conflict (character_id) do update set incarnation_id = excluded.incarnation_id,
    content_version = excluded.content_version, assigned_by = excluded.assigned_by, assigned_at = now();
end
$$;

revoke all on function
  public.read_character_incarnation_v1(uuid), public.list_incarnation_versions_v1(),
  public.read_incarnation_technique_pool_v1(uuid),
  public.list_incarnation_drafts_v1(uuid), public.save_incarnation_draft_v1(uuid,text,jsonb,boolean,integer),
  public.publish_incarnation_version_v1(uuid,text,jsonb,boolean,integer),
  public.assign_character_incarnation_v1(uuid,uuid,text,integer)
  from public, anon, authenticated;
grant execute on function
  public.read_character_incarnation_v1(uuid), public.list_incarnation_versions_v1(),
  public.read_incarnation_technique_pool_v1(uuid),
  public.list_incarnation_drafts_v1(uuid), public.save_incarnation_draft_v1(uuid,text,jsonb,boolean,integer),
  public.publish_incarnation_version_v1(uuid,text,jsonb,boolean,integer),
  public.assign_character_incarnation_v1(uuid,uuid,text,integer)
  to service_role;

commit;
