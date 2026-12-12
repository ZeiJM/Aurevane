begin;

-- Keep the existing account, character, and World lock order. Bound the wait
-- so contention can return to the versioned movement channel within its deadline.
alter function public.commit_world_state_v1(uuid, uuid, bigint, uuid, text, jsonb, text)
  set lock_timeout = '600ms';

-- Registration is optional for displaying a scene. Its existing 55P03 path
-- reads the version-checked polling view when a travel writer holds a lock.
alter function public.read_world_scene_players_v2(uuid, uuid, bigint, text[], jsonb)
  set lock_timeout = '150ms';

alter function public.read_world_live_players_v1(uuid, uuid, bigint)
  set lock_timeout = '150ms';

commit;
