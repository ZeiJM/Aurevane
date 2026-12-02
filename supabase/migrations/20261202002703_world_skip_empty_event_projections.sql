begin;

-- The two journal projections depend on event runs. Keep the complete owned
-- World read and its heartbeat on the common empty-catalog path without
-- starting either nested quest query. Populated catalogs use the same calls
-- and statement snapshot as before.
do $migration$
declare
  body text := pg_get_functiondef('public.read_world_state_before_ferry_v1(uuid,uuid,jsonb)'::regprocedure);
  repeatable constant text := $anchor$'repeatableActivities',app_private.read_world_repeatable_travel_v1(p_user_id,p_character_id,v_state->'position',app_private.repeatable_travel_now_v1()),$anchor$;
  personal constant text := $anchor$'personalQuests',app_private.read_world_personal_quests_v1(p_user_id,p_character_id,v_state->'position',clock_timestamp()),$anchor$;
begin
  if length(body) - length(replace(body,repeatable,'')) <> length(repeatable)
    or length(body) - length(replace(body,personal,'')) <> length(personal) then
    raise exception 'WORLD_EMPTY_EVENT_PROJECTION_PREDECESSOR_MISSING';
  end if;
  body := replace(body,repeatable,$projection$
    'repeatableActivities',case when exists(select 1 from app_private.event_runs)
      then app_private.read_world_repeatable_travel_v1(p_user_id,p_character_id,v_state->'position',app_private.repeatable_travel_now_v1())
      else '[]'::jsonb end,
  $projection$);
  body := replace(body,personal,$projection$
    'personalQuests',case when exists(select 1 from app_private.event_runs)
      then app_private.read_world_personal_quests_v1(p_user_id,p_character_id,v_state->'position',clock_timestamp())
      else '[]'::jsonb end,
  $projection$);
  execute body;
end;
$migration$;

commit;
