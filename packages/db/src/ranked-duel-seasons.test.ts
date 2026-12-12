import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'

const first = '10000000-0000-4000-8000-000000000001'
const second = '10000000-0000-4000-8000-000000000002'
const firstCharacter = '20000000-0000-4000-8000-000000000001'
const secondCharacter = '20000000-0000-4000-8000-000000000002'
let db: PGlite

beforeAll(async () => {
  db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema app_private;
    create table auth.users(id uuid primary key,banned_until timestamptz);
    create table public.characters(id uuid primary key,user_id uuid,name text);
    create table app_private.character_deletion_requests(character_id uuid primary key);
    create table app_private.pvp_lobbies(id uuid primary key,battle_key text,status text,battle_session_id uuid);
    create table app_private.pvp_lobby_members(lobby_id uuid);
    create table app_private.pvp_lobby_settings(lobby_id uuid);
    create table app_private.battle_events(event jsonb);
    create function public.get_pvp_spectator_view_v1(text) returns jsonb
      language sql as 'select null::jsonb';
    create function public.join_pvp_spectator_v1(uuid,text) returns table(battle_session_id uuid)
      language sql as 'select null::uuid where false';
    create function public.get_pvp_battle_metadata_v1(uuid,uuid) returns jsonb
      language sql as 'select null::jsonb';
  `)
  await db.query('insert into auth.users(id) values($1),($2)', [first, second])
  await db.query(
    "insert into public.characters values($1,$2,'Cinder Warden'),($3,$4,'Marsh Sentinel')",
    [firstCharacter, first, secondCharacter, second],
  )
  for (const name of [
    '20261211220200_ranked_duel_pilot.sql',
    '20261211222027_ranked_duel_seasons.sql',
  ]) {
    await db.exec(
      readFileSync(new URL(`../../../supabase/migrations/${name}`, import.meta.url), 'utf8'),
    )
  }
}, 30000)
beforeEach(() => db.exec('begin'))
afterEach(() => db.exec('rollback'))
afterAll(() => db?.close())

async function standings(user: string, character: string, listed: boolean | null = null) {
  const result = await db.query<{ data: unknown }>(
    'select public.read_ranked_duel_ladder_v1($1,$2,$3) data',
    [user, character, listed],
  )
  return result.rows[0]!.data
}

async function offer() {
  const result = await db.query<{ id: string }>(
    'insert into app_private.pvp_lobbies(id,status) values(gen_random_uuid(),$1) returning id',
    ['waiting'],
  )
  const id = result.rows[0]!.id
  await db.query(
    `insert into app_private.ranked_duel_matches(
       lobby_id,user_a,user_b,queued_a_at,queued_b_at,offered_at,offer_expires_at)
     values($1,$2,$3,now(),now(),now(),now()+interval '30 seconds')`,
    [id, first, second],
  )
  return id
}

async function settle(id: string) {
  await db.query(
    "update app_private.ranked_duel_matches set settled_at=now(),winner_team='team:0' where lobby_id=$1",
    [id],
  )
}

it('keeps seasonal standings private until placements and explicit opt-in', async () => {
  await standings(first, firstCharacter, true)
  for (let game = 0; game < 4; game += 1) await settle(await offer())
  expect(await standings(second, secondCharacter)).toMatchObject({ leaders: [] })
  const fifth = await offer()
  await settle(fifth)
  await settle(fifth)
  expect(await standings(second, secondCharacter)).toMatchObject({
    season: { name: 'Preseason' },
    record: { losses: 5, listed: false },
    leaders: [{ name: 'Cinder Warden', place: 1, wins: 5 }],
  })
  expect(await standings(first, firstCharacter, false)).toMatchObject({ leaders: [] })
})

it('pins the season at offer time and starts the next season at a fresh record', async () => {
  const id = await offer()
  await db.exec(`
    update app_private.ranked_duel_seasons set ends_at = now()+interval '1 second' where id='preseason';
    update app_private.ranked_duel_matches set offered_at = now()-interval '1 minute' where season_id='preseason';
    update app_private.ranked_duel_seasons set ends_at = now()-interval '1 second' where id='preseason';
    insert into app_private.ranked_duel_seasons(id,name,starts_at)
      values('first','First Season',now()-interval '1 second');
  `)
  await settle(id)
  expect(await standings(first, firstCharacter)).toMatchObject({
    season: { name: 'First Season' },
    record: { rating: 1000, wins: 0 },
  })
  const history = await db.query(
    "select wins,rating from app_private.ranked_duel_season_standings where season_id='preseason' and user_id=$1",
    [first],
  )
  expect(history.rows).toEqual([{ wins: 1, rating: 1016 }])
})
