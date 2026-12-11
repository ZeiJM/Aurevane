import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, expect, it } from 'vitest'

import { createCombatContentTestDatabase } from './test-support/combat-content-test-database'

const owner = '00000000-0000-4000-8000-000000000001'
const staff = '00000000-0000-4000-8000-000000000002'
let db: PGlite

beforeAll(async () => {
  db = await createCombatContentTestDatabase(
    undefined,
    '20261211223800_master_rollout_readiness.sql',
  )
  await db.query(
    'insert into auth.users(id,email,email_confirmed_at) values($1,$2,now()),($3,$4,now())',
    [owner, 'rollout-owner@example.test', staff, 'rollout-staff@example.test'],
  )
  await db.query(
    "insert into app_private.master_panel_role_assignments(user_id,role) values($1,'game-owner'),($2,'moderator')",
    [owner, staff],
  )
}, 70_000)
afterAll(async () => db?.close())

const read = (user: string) =>
  db.query<{ readiness: Record<string, string> }>(
    'select public.read_master_rollout_readiness_v1($1) readiness',
    [user],
  )

it('checks only installed interface signatures and privileges and restricts the probe to the Owner', async () => {
  await expect(read(staff)).rejects.toThrow('MASTER_PANEL_OWNER_REQUIRED')
  const { rows } = await db.query(`select
    has_function_privilege('service_role','public.read_master_rollout_readiness_v1(uuid)','execute') service,
    has_function_privilege('authenticated','public.read_master_rollout_readiness_v1(uuid)','execute') browser`)
  expect(rows).toEqual([{ service: true, browser: false }])
  expect((await read(owner)).rows[0]!.readiness).toEqual({
    ranked: 'installed',
    workshop: 'installed',
    professions: 'installed',
    guilds: 'installed',
    nations: 'installed',
    parties: 'installed',
    surveys: 'installed',
    vowbond: 'installed',
  })

  await db.exec('begin')
  try {
    await db.exec(`
      alter function public.guild_state_v1(uuid,uuid) rename to missing_guild_state_fixture;
      grant execute on function public.read_nations_v1(uuid,uuid) to authenticated;
    `)
    expect((await read(owner)).rows[0]!.readiness).toMatchObject({
      guilds: 'missing',
      nations: 'permission-mismatch',
      ranked: 'installed',
    })
  } finally {
    await db.exec('rollback')
  }
})
