begin;

-- The studio version shares the existing painted recipe allowlist. Preserve
-- its separate public URL while retaining the same transactional save path.
do $$
declare
  definition text := pg_get_functiondef(
    'app_private.valid_painted_player_look_url_v1(text)'::regprocedure
  );
  entry text := E'begin\n  if app_private.valid_authored_player_appearance_url_v1(p_url)';
begin
  if strpos(definition, entry) = 0 then
    raise exception 'Unrecognized painted appearance URL validator';
  end if;
  execute replace(
    definition,
    entry,
    E'begin\n  p_url := regexp_replace(p_url, ''^/api/media/appearance/8/'', ''/api/media/appearance/6/'');\n  if app_private.valid_authored_player_appearance_url_v1(p_url)'
  );
end;
$$;

commit;
