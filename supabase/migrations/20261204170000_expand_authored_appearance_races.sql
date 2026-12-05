begin;

create or replace function app_private.valid_authored_player_appearance_url_v1(p_url text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_url ~ '^/api/media/appearance/7/(human|elf|fae|mountain-orc)-[fm]-(000[1-9]|00[1-9][0-9]|0[12][0-9]{2}|03[0-6][0-9]|037[0-5])[.]v[12]/neutral[.]svg$'
    or p_url ~ '^/api/media/appearance/7/(vesperkin|pelagari|myrrel|kithren)-[fm]-000[1-4][.]v[12]/neutral[.]svg$',
    false
  );
$$;

commit;
