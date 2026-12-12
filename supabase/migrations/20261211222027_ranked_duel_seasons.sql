begin;

create table app_private.ranked_duel_seasons (
  id text primary key check (id ~ '^[a-z][a-z0-9-]{0,47}$'),
  name text not null check (char_length(name) between 1 and 64),
  starts_at timestamptz not null,
  ends_at timestamptz,
  check (ends_at is null or ends_at > starts_at),
  exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
);

insert into app_private.ranked_duel_seasons(id, name, starts_at)
values ('preseason', 'Preseason', '-infinity');

alter table app_private.ranked_duel_matches
  add column season_id text references app_private.ranked_duel_seasons(id) on delete restrict;

create table app_private.ranked_duel_season_standings (
  season_id text references app_private.ranked_duel_seasons(id) on delete restrict,
  user_id uuid references auth.users(id) on delete cascade,
  display_character_id uuid references public.characters(id) on delete set null,
  rating integer not null default 1000 check (rating >= 0),
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  primary key (season_id, user_id)
);
create index ranked_duel_listed_standings_idx
  on app_private.ranked_duel_season_standings(season_id, rating desc, wins desc)
  where display_character_id is not null and wins + losses + draws >= 5;

alter table app_private.ranked_duel_seasons enable row level security;
alter table app_private.ranked_duel_season_standings enable row level security;
revoke all on app_private.ranked_duel_seasons, app_private.ranked_duel_season_standings
  from public, anon, authenticated, service_role;

create function app_private.ranked_duel_season_at_v1(p_time timestamptz)
returns text
language sql stable set search_path = ''
as $$
  select s.id from app_private.ranked_duel_seasons s
  where tstzrange(s.starts_at, s.ends_at, '[)') @> p_time
$$;

create function app_private.ranked_duel_pin_season_v1()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.season_id := app_private.ranked_duel_season_at_v1(new.offered_at);
  if new.season_id is null then
    raise exception using errcode = '22023', message = 'RANKED_SEASON_CLOSED';
  end if;
  return new;
end;
$$;
create trigger ranked_duel_pin_season
before insert on app_private.ranked_duel_matches
for each row execute function app_private.ranked_duel_pin_season_v1();

create function app_private.ranked_duel_settle_season_v1()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_first integer;
  v_second integer;
  v_score numeric;
  v_change integer;
begin
  insert into app_private.ranked_duel_season_standings(season_id,user_id)
  select new.season_id,p.user_id
  from (values (new.user_a),(new.user_b)) p(user_id) order by p.user_id
  on conflict (season_id,user_id) do nothing;

  perform 1 from app_private.ranked_duel_season_standings s
  where s.season_id = new.season_id and s.user_id in (new.user_a,new.user_b)
  order by s.user_id for update;

  select rating into v_first from app_private.ranked_duel_season_standings
  where season_id = new.season_id and user_id = new.user_a;
  select rating into v_second from app_private.ranked_duel_season_standings
  where season_id = new.season_id and user_id = new.user_b;
  v_score := case new.winner_team when 'team:0' then 1 when 'team:1' then 0 else 0.5 end;
  v_change := round(32 * (v_score - 1 / (1 + power(10::numeric,(v_second - v_first) / 400.0))));
  v_change := greatest(-v_first,least(v_second,v_change));

  update app_private.ranked_duel_season_standings s
  set rating = s.rating + case when s.user_id = new.user_a then v_change else -v_change end,
      wins = s.wins + case when (new.winner_team = 'team:0' and s.user_id = new.user_a)
        or (new.winner_team = 'team:1' and s.user_id = new.user_b) then 1 else 0 end,
      losses = s.losses + case when (new.winner_team = 'team:1' and s.user_id = new.user_a)
        or (new.winner_team = 'team:0' and s.user_id = new.user_b) then 1 else 0 end,
      draws = s.draws + case when new.winner_team is null then 1 else 0 end
  where s.season_id = new.season_id and s.user_id in (new.user_a,new.user_b);
  return new;
end;
$$;
create trigger ranked_duel_settle_season
after update of settled_at on app_private.ranked_duel_matches
for each row when (old.settled_at is null and new.settled_at is not null and new.season_id is not null)
execute function app_private.ranked_duel_settle_season_v1();

create function public.read_ranked_duel_ladder_v1(
  p_user_id uuid, p_character_id uuid, p_listed boolean default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_season app_private.ranked_duel_seasons%rowtype;
  v_personal app_private.ranked_duel_season_standings%rowtype;
  v_leaders jsonb;
begin
  if not app_private.ranked_duel_character_eligible_v1(p_user_id,p_character_id) then
    raise exception using errcode = '42501', message = 'RANKED_CHARACTER_NOT_OWNED';
  end if;
  select * into v_season from app_private.ranked_duel_seasons
  where id = app_private.ranked_duel_season_at_v1(statement_timestamp());

  if not found then
    return jsonb_build_object('season',null,'record',null,'leaders','[]'::jsonb);
  end if;

  if p_listed is not null then
    insert into app_private.ranked_duel_season_standings(season_id,user_id,display_character_id)
    values (v_season.id,p_user_id,case when p_listed then p_character_id end)
    on conflict (season_id,user_id) do update
      set display_character_id = excluded.display_character_id;
  end if;

  select * into v_personal from app_private.ranked_duel_season_standings
  where season_id = v_season.id and user_id = p_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'place',placed.place,'name',placed.name,'rating',placed.rating,
    'wins',placed.wins,'losses',placed.losses,'draws',placed.draws
  ) order by placed.place,placed.name),'[]'::jsonb) into v_leaders
  from (
    select rank() over (order by s.rating desc,s.wins desc) as place,
      c.name,s.rating,s.wins,s.losses,s.draws
    from app_private.ranked_duel_season_standings s
    join public.characters c on c.id = s.display_character_id
    where s.season_id = v_season.id and s.wins + s.losses + s.draws >= 5
      and app_private.ranked_duel_character_eligible_v1(s.user_id,s.display_character_id)
    order by s.rating desc,s.wins desc,c.name,c.id
    limit 30
  ) placed;

  return jsonb_build_object(
    'season',jsonb_build_object('name',v_season.name,'endsAt',v_season.ends_at),
    'record',jsonb_build_object(
      'rating',coalesce(v_personal.rating,1000),
      'wins',coalesce(v_personal.wins,0),'losses',coalesce(v_personal.losses,0),
      'draws',coalesce(v_personal.draws,0),'listed',v_personal.display_character_id is not null
    ),
    'leaders',v_leaders
  );
end;
$$;

revoke all on function app_private.ranked_duel_season_at_v1(timestamptz),
  app_private.ranked_duel_pin_season_v1(), app_private.ranked_duel_settle_season_v1(),
  public.read_ranked_duel_ladder_v1(uuid,uuid,boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.read_ranked_duel_ladder_v1(uuid,uuid,boolean) to service_role;

commit;
