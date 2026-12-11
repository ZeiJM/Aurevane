import type { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { createCombatContentTestDatabase } from './test-support/combat-content-test-database'

const owner = '00000000-0000-4000-8000-000000000001'
const player = '00000000-0000-4000-8000-000000000002'
const alternate = '00000000-0000-4000-8000-000000000003'
const neighbor = '00000000-0000-4000-8000-000000000004'
const npcId = '00000000-0000-4000-8000-000000000005'
const red = 'fixture-red'
const blue = 'fixture-blue'
const eventKey = 'event.nation-fixture'
const position = (x: number) => ({ sectorId: 'verdant-expanse', x, y: 4 })

let db: PGlite

beforeAll(async () => {
  db = await createCombatContentTestDatabase(
    undefined,
    '20261211223200_nation_allegiance_and_campaigns.sql',
  )
  for (const user of [owner, player, neighbor]) {
    await db.query('insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())', [
      user,
      `${user}@example.test`,
    ])
  }
  for (const [user, character, slot] of [
    [owner, owner, 0],
    [player, player, 0],
    [player, alternate, 1],
    [neighbor, neighbor, 0],
  ] as const) {
    await db.query(
      `insert into public.characters(id,user_id,slot_index,rules_version,name,name_key,
        presentation_id,pronoun_preset_id,portrait_ref,starter_appearance_ref,foundation_discipline_id,
        might,finesse,vitality,agility,intellect,resolve,level,xp,progression_cycle,created_at,cycle_started_at,last_active_at)
        values($1,$2,$3,1,$4,$4,'default','they','portrait','appearance','vanguard',12,4,7,4,3,6,1,0,1,now(),now(),now())`,
      [character, user, slot, `Nation test ${character.slice(-2)}`],
    )
  }
  await db.query(
    "insert into app_private.master_panel_role_assignments(user_id,role) values($1,'game-owner')",
    [owner],
  )
  const location = {
    ...position(6),
    radius: 1,
    greeting: 'Test greeting.',
    encounter: { arenaId: 'duel-yard', aiDifficulty: 'easy', tags: [] },
  }
  const draft = {
    name: 'Test representative',
    portraitRef: null,
    uses: ['world'],
    arena: null,
    world: location,
  }
  const world = { id: npcId, revision: 1, name: draft.name, portraitRef: null, ...location }
  await db.query(
    'insert into app_private.npc_designs(id,revision,draft,world) values($1,1,$2,$3)',
    [npcId, draft, world],
  )
}, 65_000)
beforeEach(async () => db.exec('begin'))
afterEach(async () => db.exec('rollback'))
afterAll(async () => db?.close())

function publishNation(id: string, version = 0, actor = owner, accepting = true) {
  return db.query<{ version: number }>(
    `select public.publish_nation_v1($1,$1,$2,$3,$4,'Fixture values','Fixture obligations',$5,
      'verdant-expanse','Verdant Expanse',$6) version`,
    [actor, id, version, `${id} v${version + 1}`, npcId, accepting],
  )
}

function choose(
  user: string,
  character: string,
  version: number,
  action: string,
  id?: string,
  nationVersion = 1,
) {
  return db.query<{ view: Record<string, unknown> }>(
    'select public.commit_nation_allegiance_v1($1,$2,$3,$4,$5,$6) view',
    [user, character, version, action, id ?? null, id ? nationVersion : null],
  )
}

async function view(user = player, character = player) {
  return (
    await db.query<{ view: Record<string, unknown> }>('select public.read_nations_v1($1,$2) view', [
      user,
      character,
    ])
  ).rows[0]!.view
}

async function expectRejected(operation: () => Promise<unknown>, message: string) {
  await db.exec('savepoint rejected_nation_action')
  await expect(operation()).rejects.toThrow(message)
  await db.exec('rollback to savepoint rejected_nation_action')
}

it('uses selected-character ownership, Owner publication, immutable pledges and the latest available version', async () => {
  expect(await view()).toEqual({
    version: 0,
    status: 'undecided',
    allegiance: null,
    nations: [],
    campaigns: [],
  })
  await expectRejected(() => publishNation(red, 0, player), 'MASTER_PANEL_OWNER_REQUIRED')
  await expectRejected(() => view(owner, player), 'NATION_CHARACTER_UNAVAILABLE')
  await expectRejected(() => choose(owner, player, 0, 'defer'), 'NATION_CHARACTER_UNAVAILABLE')
  await expect(publishNation(red)).resolves.toMatchObject({ rows: [{ version: 1 }] })
  await expect(choose(player, player, 0, 'defer')).resolves.toMatchObject({
    rows: [{ view: { status: 'deferred', version: 1 } }],
  })
  await expect(choose(player, player, 1, 'defer')).resolves.toMatchObject({
    rows: [{ view: { status: 'deferred', version: 1 } }],
  })
  await expectRejected(() => choose(player, player, 0, 'pledge', red), 'NATION_STALE_CHOICE')
  await expect(choose(player, player, 1, 'pledge', red)).resolves.toMatchObject({
    rows: [
      {
        view: {
          status: 'pledged',
          version: 2,
          allegiance: {
            name: 'fixture-red v1',
            representative: 'Test representative',
            sectorId: 'verdant-expanse',
          },
        },
      },
    ],
  })
  await publishNation(red, 1, owner, false)
  expect(await view()).toMatchObject({
    allegiance: { version: 1, name: 'fixture-red v1' },
    nations: [{ version: 2, acceptingPledges: false }],
  })
  await expectRejected(
    () => choose(player, alternate, 0, 'pledge', red),
    'NATION_PUBLICATION_CHANGED',
  )
  await expectRejected(
    () => choose(player, alternate, 0, 'pledge', red, 2),
    'NATION_PUBLICATION_CHANGED',
  )
  await expect(choose(player, player, 2, 'leave')).resolves.toMatchObject({
    rows: [{ view: { status: 'deferred', version: 3, allegiance: null } }],
  })
  expect(await view(player, alternate)).toMatchObject({ status: 'undecided', version: 0 })
})

const eventDefinition = {
  schemaVersion: 1,
  eventKey,
  templateKey: 'template.navigation',
  contentVersion: 1,
  title: 'Nation test relief event',
  summary: 'Public test World Event.',
  internalNotes: 'Fixture internal note.',
  category: 'world-events',
  family: 'regional-event',
  scope: { type: 'region', key: 'verdant-expanse' },
  phases: [
    {
      id: 'relief',
      name: 'Relief',
      objectives: [
        ...[6, 7].map((x) => ({
          id: `visit-${x}`,
          type: 'discover',
          completion: 'world-arrival',
          referenceKey: `objective.fixture-${x}`,
          target: 100,
          worldNavigation: { ...position(x), autoPath: true, guidance: 'exact' },
        })),
        {
          id: 'battle',
          type: 'defeat',
          completion: 'world-npc-result',
          referenceKey: 'objective.fixture-battle',
          target: 100,
          worldNavigation: { ...position(6), autoPath: true, guidance: 'exact' },
          battleResult: { npcId, outcome: 'victory' },
        },
      ],
      effects: [],
      cleanupEffects: [],
      transition: { type: 'manual' },
    },
  ],
  rewardPackageRefs: [],
  aftermathRefs: [],
}

async function scheduleCampaign() {
  await db.query(
    'select * from public.publish_event_definition_v2($1,null::uuid,$2,$3::jsonb,null,gen_random_uuid(),null,true)',
    [owner, eventKey, eventDefinition],
  )
  const scheduled = await db.query<{ run_id: string }>(
    `select * from public.schedule_event_run_v2($1,null::uuid,$2,gen_random_uuid(),'schedule:nation-fixture',
    clock_timestamp()+interval '1 minute',clock_timestamp()+interval '1 hour',null,true)`,
    [owner, eventKey],
  )
  return scheduled.rows[0]!.run_id
}

function publishCampaign(runId: string, goal: number, actor = owner) {
  return db.query('select public.publish_nation_campaign_v1($1,$1,$2,$3)', [actor, runId, goal])
}

async function startCampaign(runId: string) {
  await db.query(
    "update app_private.event_runs set scheduled_start_at=clock_timestamp()-interval '5 seconds' where id=$1",
    [runId],
  )
  await db.query(
    "select * from public.operate_event_run_v2($1,null::uuid,$2,1,gen_random_uuid(),'start',null,true)",
    [owner, runId],
  )
}

async function arrive(user: string, character: string, x: number, eventAt?: number) {
  await db.query(
    `select app_private.record_world_event_arrivals_v1($1,$2,$3,1,
      coalesce($4, floor(extract(epoch from clock_timestamp())*1000)::bigint))`,
    [
      user,
      character,
      JSON.stringify([{ position: position(x), durationMs: 275 }]),
      eventAt ?? null,
    ],
  )
}

it('credits canonical arrivals once per account and binds later contributions to the original nation', async () => {
  await publishNation(red)
  await publishNation(blue)
  await choose(player, player, 0, 'pledge', red)
  await choose(player, alternate, 0, 'pledge', blue)
  await choose(neighbor, neighbor, 0, 'pledge', blue)
  const runId = await scheduleCampaign()
  await expectRejected(() => publishCampaign(runId, 4, player), 'MASTER_PANEL_OWNER_REQUIRED')
  await publishCampaign(runId, 4)
  await publishCampaign(runId, 4)
  await expectRejected(() => publishCampaign(runId, 5), 'NATION_CAMPAIGN_ALREADY_PUBLISHED')
  expect(await view()).toMatchObject({ campaigns: [] })
  await publishNation(red, 1)
  await startCampaign(runId)

  // Place the authored run and prior commitments two days in the past to
  // exercise separate UTC calendar buckets without depending on today's date.
  await db.query(
    `update app_private.event_runs set started_at=statement_timestamp()-interval '2 days' where id=$1`,
    [runId],
  )
  await db.query(
    `update app_private.nation_campaigns set published_at=statement_timestamp()-interval '2 days' where run_id=$1`,
    [runId],
  )
  await db.exec(
    "update app_private.character_nation_choices set effective_at=statement_timestamp()-interval '3 days'",
  )
  const past = (
    await db.query<{ ms: number }>(
      "select floor(extract(epoch from (statement_timestamp()-interval '1 day'))*1000)::bigint ms",
    )
  ).rows[0]!.ms
  await arrive(player, player, 6, past)
  await arrive(player, player, 6, past)
  await arrive(player, alternate, 6)
  await arrive(player, player, 7)
  await arrive(neighbor, neighbor, 7)

  expect(await view()).toMatchObject({
    campaigns: [
      {
        title: 'Nation test relief event',
        arrivals: true,
        victories: true,
        goal: 4,
        status: 'open',
        accountNationId: red,
        creditedToday: true,
        entries: [
          { nationId: blue, name: 'fixture-blue v1', contributions: 1 },
          { nationId: red, name: 'fixture-red v1', contributions: 2 },
        ],
      },
    ],
  })
  const credits = await db.query(
    'select count(*)::int count from app_private.nation_campaign_credits',
  )
  expect(credits.rows).toEqual([{ count: 3 }])
  expect(JSON.stringify(await view())).not.toContain('Fixture internal note')
  expect(JSON.stringify(await view())).not.toContain(neighbor)
})

it('rejects browser RPC access and raw or generic substitutes for a confirmed World result', async () => {
  const runId = await scheduleCampaign()
  await expectRejected(() => publishCampaign(runId, 4), 'NATION_CAMPAIGN_REQUIRES_NATIONS')
  await publishNation(red)
  await publishCampaign(runId, 4)
  await startCampaign(runId)
  await choose(player, player, 0, 'pledge', red)
  await expectRejected(
    () =>
      db.query(
        `select * from public.record_event_contribution_v1(
      'system:fixture',gen_random_uuid(),'fake',$1,$2,$2,'relief','battle',
      'world-npc-result','fixture-result',1,'{"battleSessionId":"00000000-0000-4000-8000-000000000004"}')`,
        [runId, player],
      ),
    'EVENT_WORLD_BATTLE_SOURCE_RESERVED',
  )
  await expectRejected(
    () =>
      db.query(
        `select * from public.record_event_contribution_v1(
      'system:fixture',gen_random_uuid(),'fake',$1,$2,$2,'relief','battle',
      'community','fixture-result',1,'{"outcome":"victory"}')`,
        [runId, player],
      ),
    'EVENT_CONTRIBUTION_REQUIRES_CONFIRMED_WORLD_BATTLE',
  )
  const permissions = await db.query(`select
    has_function_privilege('authenticated', 'public.read_nations_v1(uuid,uuid)', 'execute') as browser_rpc,
    has_function_privilege('anon', 'public.commit_nation_allegiance_v1(uuid,uuid,integer,text,text,integer)', 'execute') as anon_write,
    has_table_privilege('service_role', 'app_private.nation_campaign_credits', 'insert') as raw_credit`)
  expect(permissions.rows).toEqual([{ browser_rpc: false, anon_write: false, raw_credit: false }])
})
