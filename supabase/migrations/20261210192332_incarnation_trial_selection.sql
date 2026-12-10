begin;

create table app_private.character_incarnation_trials (
  character_id uuid primary key references public.characters(id) on delete cascade,
  incarnation_id text not null check (incarnation_id in (
    'timevault', 'the-unwritten', 'forsaken-boundary', 'fourfold-soul',
    'the-interstice', 'sovereign-trial', 'anima', 'endless-horizon'
  ))
);
alter table app_private.character_incarnation_trials enable row level security;
revoke all on table app_private.character_incarnation_trials
  from public, anon, authenticated, service_role;

create function public.read_character_incarnation_trial_v1(p_character_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select incarnation_id from app_private.character_incarnation_trials
  where character_id = p_character_id
$$;

create function public.select_character_incarnation_trial_v1(
  p_user_id uuid, p_character_id uuid, p_incarnation_id text
) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.characters c
    where c.id = p_character_id and c.user_id = p_user_id
      and not exists (
        select 1 from app_private.character_deletion_requests d where d.character_id = c.id
      )
  ) then
    raise exception using errcode = '42501', message = 'CHARACTER_NOT_PLAYABLE';
  end if;
  insert into app_private.character_incarnation_trials(character_id, incarnation_id)
  values (p_character_id, p_incarnation_id)
  on conflict (character_id) do update set incarnation_id = excluded.incarnation_id;
end
$$;

revoke all on function public.read_character_incarnation_trial_v1(uuid),
  public.select_character_incarnation_trial_v1(uuid, uuid, text)
  from public, anon, authenticated;
grant execute on function public.read_character_incarnation_trial_v1(uuid),
  public.select_character_incarnation_trial_v1(uuid, uuid, text)
  to service_role;

commit;
