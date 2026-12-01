begin;

-- Full World reads spend time projecting peers and quests. Update presence at
-- the end, at most once per ten seconds, and let a concurrent writer win.
do $migration$
declare
  definition text := pg_get_functiondef(
    'public.read_world_state_before_ferry_v1(uuid,uuid,jsonb)'::regprocedure
  );
  old_open constant text := $old$ insert into app_private.character_world_state(character_id,state) values(p_character_id,p_initial_state) on conflict(character_id) do nothing;
 update app_private.character_world_state set last_seen_at=clock_timestamp() where character_id=p_character_id returning state into v_state;$old$;
  old_return constant text := $old$ select * into v_receipt from app_private.character_world_state where character_id=p_character_id;
 return jsonb_build_object($old$;
  old_end constant text := E'\nend;\n';
  new_open constant text := $new$ select w.* into v_receipt from app_private.character_world_state w
   where w.character_id = p_character_id;
 if not found then
   insert into app_private.character_world_state(character_id,state)
     values (p_character_id,p_initial_state) on conflict (character_id) do nothing;
   select w.* into strict v_receipt from app_private.character_world_state w
     where w.character_id = p_character_id;
 end if;
 v_state := v_receipt.state;$new$;
  new_end constant text := $new$
 if v_receipt.last_seen_at <= clock_timestamp() - interval '10 seconds' then
   update app_private.character_world_state w set last_seen_at = clock_timestamp()
   from (
     select candidate.character_id from app_private.character_world_state candidate
     where candidate.character_id = p_character_id
       and candidate.last_seen_at <= clock_timestamp() - interval '10 seconds'
     for no key update skip locked
   ) heartbeat
   where w.character_id = heartbeat.character_id;
 end if;
 return v_result;
end;
$new$;
  fragment text;
begin
  foreach fragment in array array['declare v_state jsonb;', old_open, old_return, old_end] loop
    if length(definition) - length(replace(definition, fragment, '')) <> length(fragment) then
      raise exception 'WORLD_PRESENCE_HEARTBEAT_PREDECESSOR_MISMATCH';
    end if;
  end loop;
  definition := replace(definition, 'declare v_state jsonb;', 'declare v_result jsonb; v_state jsonb;');
  definition := replace(definition, old_open, new_open);
  definition := replace(definition, old_return, ' v_result := jsonb_build_object(');
  execute replace(definition, old_end, new_end);
end;
$migration$;

commit;
