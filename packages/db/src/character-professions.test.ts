import type { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { starterItemDefinitions } from '../../game-core/src/content/starter-items'
import { createCombatContentTestDatabase } from './test-support/combat-content-test-database'

const owner = '11111111-1111-4111-8111-111111111111'
const character = '11111111-1111-4111-8111-111111111112'
const other = '22222222-2222-4222-8222-222222222222'
const salve = 'field-mender-salve'

type Selection = {
  professionId: string
  apprenticeshipId: string
  xp: number
  level: number
  nextLevelXp: number | null
  track: string
}
type View = { options: { id: string; name: string; track: string }[]; selections: Selection[] }
type Workshop = { revision: number; recipes: { id: string; version: number; quote: string }[] }

let db: PGlite
beforeAll(async () => {
  db = await createCombatContentTestDatabase(undefined, '20261211223700_character_professions.sql')
  await db.query('insert into auth.users(id,email) values($1,$2),($3,$4)', [
    owner,
    'worker@example.test',
    other,
    'other@example.test',
  ])
  await db.query(
    `insert into public.characters(id,user_id,slot_index,rules_version,name,name_key,
      presentation_id,pronoun_preset_id,portrait_ref,starter_appearance_ref,foundation_discipline_id,
      might,finesse,vitality,agility,intellect,resolve,level,xp,progression_cycle,created_at,cycle_started_at,last_active_at)
      values ($1,$2,0,1,'Field Crafter','field crafter','default','they','portrait','appearance','vanguard',12,4,7,4,3,6,1,0,1,now(),now(),now())`,
    [character, owner],
  )
  await db.query('select public.seed_runtime_item_sources_v1($1::jsonb)', [
    JSON.stringify(starterItemDefinitions()),
  ])
}, 75_000)
afterAll(async () => db?.close())

beforeEach(async () => {
  await db.exec('begin')
  await db.query('select public.grant_character_items_v1($1,$2,0,$3,$4::jsonb)', [
    owner,
    character,
    'test-reserves',
    JSON.stringify([
      { itemId: 'ashwood-plank', quantity: 40 },
      { itemId: 'ironvein-ore', quantity: 40 },
      { itemId: 'dusk-petal', quantity: 40 },
      { itemId: 'glimmer-dust', quantity: 99 },
      { itemId: 'wyrm-scale-shard', quantity: 1 },
    ]),
  ])
})
afterEach(async () => db.exec('rollback'))

const read = async () =>
  (
    await db.query<{ view: View }>('select public.read_character_professions_v1($1,$2) view', [
      owner,
      character,
    ])
  ).rows[0]!.view

const workshop = async () =>
  (
    await db.query<{ view: Workshop }>('select public.read_character_workshop_v1($1,$2) view', [
      owner,
      character,
    ])
  ).rows[0]!.view

const craftChoice = (view: View) => view.selections.find((selection) => selection.track === 'craft')

async function choose(
  id: string,
  prior?: Selection,
  confirmed = false,
  request = crypto.randomUUID(),
  user = owner,
) {
  return (
    await db.query<{ view: View }>(
      'select public.choose_character_profession_v1($1,$2,$3,$4,$5,$6,$7) view',
      [user, character, request, id, prior?.apprenticeshipId ?? null, prior?.xp ?? 0, confirmed],
    )
  ).rows[0]!.view
}

async function craft(view: Workshop, recipeId = salve, request = crypto.randomUUID()) {
  const entry = view.recipes.find((recipe) => recipe.id === recipeId)!
  return (
    await db.query<{
      result: { receipt: { replayed: boolean; quantity: number; outputName: string } }
    }>('select public.craft_character_workshop_recipe_v1($1,$2,$3,$4,$5,$6,$7) result', [
      owner,
      character,
      request,
      recipeId,
      entry.version,
      entry.quote,
      view.revision,
    ])
  ).rows[0]!.result.receipt
}

async function rejected(work: () => Promise<unknown>, error: string) {
  await db.exec('savepoint rejected_choice')
  await expect(work()).rejects.toMatchObject({ message: error })
  await db.exec('rollback to savepoint rejected_choice; release savepoint rejected_choice')
}

it('previews all six options and persists one independent selection per track with idempotent requests', async () => {
  expect((await read()).options.map(({ name, track }) => [name, track])).toEqual([
    ['Weaponwright', 'craft'],
    ['Outfitter', 'craft'],
    ['Enchanter', 'craft'],
    ['Prospector', 'gathering'],
    ['Forager', 'gathering'],
    ['Tracker', 'gathering'],
  ])
  const request = crypto.randomUUID()
  const start = await choose('weaponwright', undefined, false, request)
  expect(craftChoice(start)).toMatchObject({
    professionId: 'weaponwright',
    level: 1,
    xp: 0,
    nextLevelXp: 48,
  })
  expect(await choose('weaponwright', undefined, false, request)).toEqual(start)
  await rejected(
    () => choose('outfitter', undefined, false, request),
    'PROFESSION_REQUEST_CONFLICT',
  )
  expect((await choose('forager')).selections).toEqual([
    craftChoice(start),
    expect.objectContaining({ professionId: 'forager', level: 1, xp: 0, track: 'gathering' }),
  ])
  await rejected(() => choose('outfitter'), 'PROFESSION_PREVIEW_STALE')
  await rejected(() => choose('outfitter', craftChoice(start)), 'PROFESSION_CONFIRM_SWITCH')
  await rejected(
    () => choose('tracker', undefined, false, crypto.randomUUID(), other),
    'ITEM_OWNERSHIP',
  )
})

it('uses the Workshop receipt to award matching craft XP exactly once and never trains a gathering specialty', async () => {
  await choose('outfitter')
  await choose('tracker')
  const before = await workshop()
  const request = crypto.randomUUID()
  await db.exec('set local role service_role')
  expect(await craft(before, salve, request)).toMatchObject({
    replayed: false,
    outputName: 'Mender Salve',
  })
  expect(await craft(before, salve, request)).toMatchObject({
    replayed: true,
    outputName: 'Mender Salve',
  })
  await db.exec('reset role')
  expect((await read()).selections).toEqual([
    expect.objectContaining({ professionId: 'outfitter', xp: 8 }),
    expect.objectContaining({ professionId: 'tracker', xp: 0 }),
  ])
  await craft(await workshop(), 'field-whetstone-charm')
  expect(craftChoice(await read())?.xp).toBe(8)
  expect(
    (
      await db.query(
        'select craft_request_id,earned_xp,resulting_xp from app_private.profession_craft_xp_receipts',
      )
    ).rows,
  ).toEqual([{ craft_request_id: request, earned_xp: 8, resulting_xp: 8 }])
})

it('requires a current XP confirmation, resets only the selected specialization, and rejects held Workshop previews', async () => {
  const before = await workshop()
  const request = crypto.randomUUID()
  const first = craftChoice(await choose('outfitter', undefined, false, request))!
  await choose('prospector')
  await rejected(() => craft(before), 'WORKSHOP_STALE_PREVIEW')
  const oldWorkshop = await workshop()
  const craftRequest = crypto.randomUUID()
  await craft(oldWorkshop, salve, craftRequest)
  await rejected(() => choose('enchanter', first, true), 'PROFESSION_PREVIEW_STALE')
  const current = craftChoice(await read())!
  const switchRequest = crypto.randomUUID()
  const switched = await choose('enchanter', current, true, switchRequest)
  const fresh = craftChoice(switched)!
  expect(fresh).toMatchObject({ professionId: 'enchanter', xp: 0, level: 1 })
  expect(fresh.apprenticeshipId).not.toBe(first.apprenticeshipId)
  expect(switched.selections[1]).toMatchObject({ professionId: 'prospector', xp: 0 })
  // Replaying an earlier selection or actual craft cannot resurrect the old XP.
  expect(await choose('outfitter', undefined, false, request)).toEqual(switched)
  expect(await choose('enchanter', current, true, switchRequest)).toEqual(switched)
  expect((await craft(oldWorkshop, salve, craftRequest)).replayed).toBe(true)
  expect(await read()).toEqual(switched)
  const enchanter = await craft(await workshop(), 'field-ward-sigil-scroll')
  expect(enchanter).toMatchObject({ outputName: 'Ward Sigil Scroll', quantity: 1 })
  expect(craftChoice(await read())?.xp).toBe(8)
  const reselect = craftChoice(await choose('outfitter', craftChoice(await read()), true))!
  expect(reselect).toMatchObject({ professionId: 'outfitter', xp: 0, level: 1 })
  expect(reselect.apprenticeshipId).not.toBe(first.apprenticeshipId)
})

it('advances across the five-level data and scales down introductory crafts as the profession progresses', async () => {
  await choose('outfitter')
  for (let count = 0; count < 6; count++) await craft(await workshop())
  expect(craftChoice(await read())).toMatchObject({ level: 2, xp: 48, nextLevelXp: 180 })
  await craft(await workshop())
  expect(craftChoice(await read())).toMatchObject({ level: 2, xp: 52 })
  await db.query(
    "update app_private.character_professions set xp=180 where character_id=$1 and track='craft'",
    [character],
  )
  await craft(await workshop())
  expect(craftChoice(await read())).toMatchObject({ level: 3, xp: 180, nextLevelXp: 460 })
  expect(
    (
      await db.query<{ level: number }>(
        'select level from app_private.profession_levels order by level',
      )
    ).rows.map((row) => row.level),
  ).toEqual([1, 2, 3, 4, 5])
})

it('keeps ledgers private and entry points service-only', async () => {
  expect(
    (
      await db.query(
        `select role, has_function_privilege(role,'public.choose_character_profession_v1(uuid,uuid,uuid,text,uuid,integer,boolean)','execute') allowed,
       has_table_privilege(role,'app_private.profession_craft_xp_receipts','select') raw_ledger
       from unnest(array['anon','authenticated','service_role']) as role`,
      )
    ).rows,
  ).toEqual([
    { role: 'anon', allowed: false, raw_ledger: false },
    { role: 'authenticated', allowed: false, raw_ledger: false },
    { role: 'service_role', allowed: true, raw_ledger: false },
  ])
})
