import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, expect, it } from 'vitest'

const id = (key: number) => `00000000-0000-4000-8000-${String(key).padStart(12, '0')}`
const partyId = id(1)
const readyId = id(2)
const users = [id(10), id(11), id(12)]
const characters = [id(20), id(21), id(22)]
const definition = [
  { sectorId: 'verdant-expanse', x: 2, y: 4, label: 'Settlement' },
  { sectorId: 'verdant-expanse', x: 12, y: 4, label: 'Watchtower' },
  { sectorId: 'verdant-expanse', x: 2, y: 4, label: 'Return' },
]
let db: PGlite

afterAll(() => db?.close())

it('requires the frozen ready roster at every authoritative waymark and records one shared completion', async () => {
  db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema app_private;
    create table auth.users(id uuid primary key);
    create table public.player_profiles(user_id uuid primary key);
    create table public.characters(id uuid primary key,user_id uuid,name text);
    create table app_private.character_deletion_requests(character_id uuid primary key);
    create table app_private.character_world_state(
      character_id uuid primary key,sector_id text,x int,y int,state jsonb
    );
    create function app_private.world_block_reason_v1(uuid,uuid) returns text language sql
      as 'select null::text';
    create function app_private.chat_are_friends_v1(uuid,uuid) returns boolean language sql
      as 'select true';
    create function app_private.chat_is_blocked_v1(uuid,uuid) returns boolean language sql
      as 'select false';
  `)
  for (const name of [
    '20261211223300_cooperative_parties.sql',
    '20261211223500_party_survey_expeditions.sql',
  ]) {
    await db.exec(
      readFileSync(new URL(`../../../supabase/migrations/${name}`, import.meta.url), 'utf8'),
    )
  }
  for (const [index, user] of users.entries()) {
    await db.query('insert into auth.users values ($1)', [user])
    await db.query('insert into public.player_profiles values ($1)', [user])
    await db.query('insert into public.characters values ($1,$2,$3)', [
      characters[index],
      user,
      `Player ${index + 1}`,
    ])
  }
  await db.query(
    `insert into app_private.parties(id,ready_check_id,ready_expires_at,ready_roster)
    values ($1,$2,now()+interval '5 minutes',$3)`,
    [partyId, readyId, characters.slice(0, 2)],
  )
  for (const index of [0, 1]) {
    await db.query(
      `insert into app_private.party_members(user_id,character_id,party_id,ready_check_id)
      values ($1,$2,$3,$4)`,
      [users[index], characters[index], partyId, index === 0 ? readyId : null],
    )
  }

  async function advance(
    index: number,
    action: string,
    runId: string | null = null,
    checkpoint: number | null = null,
  ) {
    const r = await db.query<{
      payload: { survey: { id: string; checkpoint: number; status: string } | null }
    }>('select public.update_party_survey_v1($1,$2,$3,$4,$5,$6) payload', [
      users[index],
      characters[index],
      action,
      runId,
      checkpoint,
      action === 'start' ? definition : null,
    ])
    return r.rows[0]!.payload.survey
  }
  async function arrive(index: number, x: number) {
    await db.query(
      `insert into app_private.character_world_state values($1,'verdant-expanse',$2,4,'{"version":1}')
      on conflict (character_id) do update set x=excluded.x,state=jsonb_build_object('version',
        (app_private.character_world_state.state->>'version')::int+1)`,
      [characters[index], x],
    )
  }

  await expect(advance(0, 'start')).rejects.toThrow('SURVEY_PARTY_NOT_READY')
  await db.query('update app_private.party_members set ready_check_id=$1 where party_id=$2', [
    readyId,
    partyId,
  ])
  const survey = await advance(0, 'start')
  expect(survey).toMatchObject({ status: 'active', checkpoint: 0 })
  const surveyId = survey!.id
  expect(await advance(0, 'start')).toHaveProperty('id', surveyId)
  expect(await advance(2, 'view')).toBeNull()
  await expect(advance(1, 'check-in', surveyId, 0)).rejects.toThrow('SURVEY_CHECKPOINT_NOT_REACHED')

  for (const [checkpoint, target] of [2, 12, 2].entries()) {
    await arrive(0, target)
    await arrive(1, target)
    expect(await advance(0, 'check-in', surveyId, checkpoint)).toHaveProperty(
      'checkpoint',
      checkpoint,
    )
    expect(await advance(0, 'check-in', surveyId, checkpoint)).toHaveProperty(
      'checkpoint',
      checkpoint,
    )
    await advance(1, 'check-in', surveyId, checkpoint)
    await advance(1, 'check-in', surveyId, checkpoint)
  }
  expect(await advance(0, 'view')).toMatchObject({ status: 'completed', checkpoint: 2 })
  expect(await advance(1, 'view')).toHaveProperty('id', surveyId)
  const receipts = await db.query(
    'select checkpoint,count(*)::int from app_private.party_survey_arrivals group by checkpoint order by checkpoint',
  )
  expect(receipts.rows).toEqual([
    { checkpoint: 0, count: 2 },
    { checkpoint: 1, count: 2 },
    { checkpoint: 2, count: 2 },
  ])
}, 30000)
