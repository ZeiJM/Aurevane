begin;

-- Movement approval needs the owned state, blocking checks, clock and journal.
-- It does not need to build the nearby roster. Share the same reader and its
-- settlement paths with the full scene read, including heartbeat and bootstrap.
do $migration$
declare
  body text := pg_get_functiondef('public.read_world_state_before_ferry_v1(uuid,uuid,jsonb)'::regprocedure);
  signature constant text := 'FUNCTION public.read_world_state_before_ferry_v1(p_user_id uuid, p_character_id uuid, p_initial_state jsonb)';
  peer_start constant text := ' select coalesce(jsonb_agg(q.payload order by q.online desc,q.lvl desc,q.nm,q.cid),';
  peer_end constant text := E' ) q;\n select coalesce(jsonb_agg(q.payload),';
begin
  if length(body) - length(replace(body, signature, '')) <> length(signature)
    or length(body) - length(replace(body, peer_start, '')) <> length(peer_start)
    or length(body) - length(replace(body, peer_end, '')) <> length(peer_end) then
    raise exception 'WORLD_MOVEMENT_AUTHORITY_PREDECESSOR_MISSING';
  end if;
  body := replace(body, signature,
    'FUNCTION app_private.read_owned_world_state_v2(p_user_id uuid, p_character_id uuid, p_initial_state jsonb, p_include_peers boolean)');
  body := replace(body, peer_start, ' if p_include_peers then' || E'\n ' || peer_start);
  body := replace(body, peer_end, E' ) q;\n else\n   v_players := ''[]''::jsonb;\n end if;\n select coalesce(jsonb_agg(q.payload),');
  execute body;
end;
$migration$;

revoke all on function app_private.read_owned_world_state_v2(uuid, uuid, jsonb, boolean)
  from public, anon, authenticated, service_role;

create or replace function public.read_world_state_before_ferry_v1(
  p_user_id uuid, p_character_id uuid, p_initial_state jsonb
) returns jsonb
language sql security definer set search_path = '' as $function$
  select app_private.read_owned_world_state_v2(p_user_id, p_character_id, p_initial_state, true);
$function$;

create function public.read_world_movement_authority_v1(
  p_user_id uuid, p_character_id uuid, p_initial_state jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $function$
begin
  perform app_private.settle_world_ferry_v1(p_user_id, p_character_id);
  perform app_private.settle_world_void_return_v1(p_user_id, p_character_id);
  return app_private.read_owned_world_state_v2(p_user_id, p_character_id, p_initial_state, false);
end;
$function$;

revoke all on function public.read_world_movement_authority_v1(uuid, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.read_world_movement_authority_v1(uuid, uuid, jsonb) to service_role;

commit;
