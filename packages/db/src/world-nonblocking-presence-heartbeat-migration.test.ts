import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'

const migrations = resolve(process.cwd(), '../../supabase/migrations')
const sql = (name: string) => readFileSync(resolve(migrations, name), 'utf8')
const owner = '00000000-0000-4000-8000-000000000001'
const peer = '00000000-0000-4000-8000-000000000012'
const character = '00000000-0000-4000-8000-000000000011'
const position = { sectorId: 'verdant-expanse', x: 6, y: 4 }
const initial = { version: 1, position, safe: true, route: [], discoveries: {} }

it('builds a consistent World receipt before updating an expired presence heartbeat', async () => {
  const db = await PGlite.create()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema app_private;
      create table public.characters(id uuid primary key, user_id uuid, name text, level int, portrait_ref text);
      create table app_private.character_deletion_requests(character_id uuid);
      create table app_private.battle_sessions(id uuid, lifecycle text);
      create table app_private.battle_participants(battle_session_id uuid, user_id uuid, participant_role text);
      create table app_private.event_runs(id uuid, definition_version_id uuid, current_phase_id text,
        run_mode text, lifecycle_status text, scheduled_end_at timestamptz, scope_type text, scope_key text);
      create table app_private.event_definition_versions(id uuid, definition jsonb);
      create table app_private.wayfarers_practice_state(character_id uuid, planned_window text, plan_set_at timestamptz, planned_window_seconds int);
      create table app_private.training_reports(character_id uuid, status text);
      insert into public.characters values ('${character}', '${owner}', 'Owner', 1, null);
    `)
    const foundation = sql('20260923190443_living_atlas_world_travel.sql')
    await db.exec(
      foundation.slice(
        foundation.indexOf('create table app_private.character_world_state'),
        foundation.indexOf('create function public.read_world_state_v1'),
      ),
    )
    const before = sql('20261011115701_world_open_ground_idle_timeout.sql')
    await db.exec(
      before.replace('public.read_world_state_v1', 'public.read_world_state_before_ferry_v1'),
    )
    await db.exec(`
      create or replace function app_private.world_block_reason_v1(p_user_id uuid,p_character_id uuid)
        returns text language sql as 'select null::text';
      create function app_private.read_test_quest_projection(p_id uuid) returns jsonb language sql as $$
        select to_jsonb(last_seen_at < clock_timestamp() - interval '1 minute')
        from app_private.character_world_state where character_id = p_id
      $$;
      do $fixture$
      declare definition text := pg_get_functiondef('public.read_world_state_before_ferry_v1(uuid,uuid,jsonb)'::regprocedure);
      begin
        execute replace(definition, '''eventObjectives'',v_events', '''eventObjectives'',app_private.read_test_quest_projection(p_character_id)');
      end;
      $fixture$;
    `)
    const file = readdirSync(migrations).find((name) =>
      name.endsWith('_world_nonblocking_presence_heartbeat.sql'),
    )!
    await db.exec(sql(file))
    const receipt = async (userId = owner) =>
      (
        await db.query<{ data: { state: unknown; eventObjectives: boolean } }>(
          'select public.read_world_state_before_ferry_v1($1,$2,$3) data',
          [userId, character, initial],
        )
      ).rows[0]!.data
    const heartbeat = async () =>
      (
        await db.query<{ seen: string }>(
          'select last_seen_at::text seen from app_private.character_world_state',
        )
      ).rows[0]!.seen
    expect(await receipt()).toMatchObject({ state: initial })
    await db.exec("update app_private.character_world_state set last_seen_at = '2026-01-01Z'")
    const expired = await heartbeat()
    expect(await receipt()).toMatchObject({ state: initial, eventObjectives: true })
    const refreshed = await heartbeat()
    expect(refreshed).not.toBe(expired)
    expect(await receipt()).toMatchObject({ state: initial, eventObjectives: false })
    expect(await heartbeat()).toBe(refreshed)
    await expect(receipt(character)).rejects.toThrow('WORLD_NOT_OWNED')

    await db.exec(`
      insert into public.characters values ('${peer}', '${peer}', 'Peer', 1, null);
      create table app_private.test_world_settlement(kind text);
      create function app_private.settle_world_ferry_v1(uuid, uuid) returns void
        language sql as $$ insert into app_private.test_world_settlement values ('ferry') $$;
      create function app_private.settle_world_void_return_v1(uuid, uuid) returns void
        language sql as $$ insert into app_private.test_world_settlement values ('void') $$;
    `)
    const fileName = readdirSync(migrations).find((name) =>
      name.endsWith('_world_movement_authority_read.sql'),
    )!
    await db.exec(sql(fileName))
    const movement = async (userId = owner) =>
      (
        await db.query<{ data: { state: unknown; eventObjectives: boolean; players: unknown[] } }>(
          'select public.read_world_movement_authority_v1($1,$2,$3) data',
          [userId, character, initial],
        )
      ).rows[0]!.data
    expect(await receipt()).toMatchObject({ state: initial, players: [{ characterId: peer }] })
    expect(await movement()).toMatchObject({ state: initial, eventObjectives: false, players: [] })
    const { rows: settlements } = await db.query(
      'select kind from app_private.test_world_settlement',
    )
    expect(settlements).toEqual([{ kind: 'ferry' }, { kind: 'void' }])
    await expect(movement(peer)).rejects.toThrow('WORLD_NOT_OWNED')
    await db.exec('set role authenticated')
    await expect(movement()).rejects.toThrow('permission denied')
    await db.exec('reset role; set role service_role')
    expect((await movement()).players).toEqual([])
  } finally {
    await db.close()
  }
}, 15_000)
