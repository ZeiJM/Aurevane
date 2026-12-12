import type { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { starterItemDefinitions } from '../../game-core/src/content/starter-items'
import { createCombatContentTestDatabase } from './test-support/combat-content-test-database'

const owner = '11111111-1111-4111-8111-111111111111'
const character = '11111111-1111-4111-8111-111111111112'
const other = '22222222-2222-4222-8222-222222222222'
const salve = 'field-mender-salve'
const incense = 'field-purifying-incense'
const definitions = starterItemDefinitions().filter((item) =>
  [
    'ashwood-plank',
    'ironvein-ore',
    'dusk-petal',
    'glimmer-dust',
    'mender-salve',
    'purifying-incense',
    'whetstone-charm',
  ].includes(item.id),
)
const salveVersion = definitions.find((item) => item.id === 'mender-salve')!.contentVersion

interface View {
  revision: number
  battleLocked: boolean
  recipes: {
    id: string
    version: number
    quote: string
    output: { name: string; contentVersion: number }
    outputQuantity: number
    ingredients: { itemId: string; owned: number; required: number }[]
    missingMaterials: boolean
    outputFits: boolean
  }[]
}

let db: PGlite
beforeAll(async () => {
  db = await createCombatContentTestDatabase(undefined, '20261211223000_character_workshop.sql')
  await db.query('insert into auth.users(id, email) values ($1, $2), ($3, $4)', [
    owner,
    'crafter@example.test',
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
    JSON.stringify(definitions),
  ])
}, 60_000)
afterAll(async () => db?.close())

beforeEach(async () => {
  await db.exec('begin')
  await db.query('select public.grant_character_items_v1($1,$2,0,$3,$4::jsonb)', [
    owner,
    character,
    'test-starter',
    JSON.stringify([
      { itemId: 'ashwood-plank', quantity: 4 },
      { itemId: 'ironvein-ore', quantity: 4 },
      { itemId: 'dusk-petal', quantity: 1 },
      { itemId: 'glimmer-dust', quantity: 100 },
      { itemId: 'mender-salve', quantity: 98 },
    ]),
  ])
})
afterEach(async () => db.exec('rollback'))

const read = async () =>
  (
    await db.query<{ view: View }>('select public.read_character_workshop_v1($1,$2) view', [
      owner,
      character,
    ])
  ).rows[0]!.view

async function craft(view: View, request = crypto.randomUUID(), recipeId = salve, userId = owner) {
  const { version, quote } = view.recipes.find((item) => item.id === recipeId)!
  return (
    await db.query<{
      result: {
        view: View
        receipt: { replayed: boolean; requestId: string; outputName: string; quantity: number }
      }
    }>('select public.craft_character_workshop_recipe_v1($1,$2,$3,$4,$5,$6,$7) result', [
      userId,
      character,
      request,
      recipeId,
      version,
      quote,
      view.revision,
    ])
  ).rows[0]!.result
}

async function counts(itemId: string) {
  return (
    await db.query<{ unit_count: number }>(
      'select quantity::int unit_count from app_private.character_item_stacks where character_id=$1 and item_id=$2 order by slot_index',
      [character, itemId],
    )
  ).rows.map((row) => row.unit_count)
}

it('shows real stock and commits the whole recipe once, keeping the ordinary stacking and receipt rules', async () => {
  const before = await read()
  expect(before.recipes.map((recipe) => recipe.id)).toEqual([
    salve,
    incense,
    'field-whetstone-charm',
  ])
  expect(before.recipes[0]).toMatchObject({
    output: { name: 'Mender Salve', contentVersion: salveVersion },
    outputQuantity: 3,
    ingredients: [
      { itemId: 'dusk-petal', owned: 1, required: 1 },
      { itemId: 'glimmer-dust', owned: 100, required: 2 },
    ],
    missingMaterials: false,
    outputFits: true,
  })
  const request = crypto.randomUUID()
  const won = await craft(before, request)
  expect(won.receipt).toEqual({
    requestId: request,
    replayed: false,
    outputName: 'Mender Salve',
    quantity: 3,
  })
  expect(won.view.revision).toBe(before.revision + 1)
  expect(won.view.recipes.find((recipe) => recipe.id === incense)?.missingMaterials).toBe(true)
  expect(await counts('mender-salve')).toEqual([99, 2])
  expect(await counts('dusk-petal')).toEqual([])
  expect(await counts('glimmer-dust')).toEqual([97, 1])
  const replay = await craft(before, request)
  expect(replay.receipt.replayed).toBe(true)
  expect(replay.view).toEqual(won.view)
  expect(await counts('mender-salve')).toEqual([99, 2])
  const receipts = await db.query(
    `select crafter_name, recipe_version, ingredients, output_content_version
       from app_private.workshop_craft_receipts where character_id=$1 and request_id=$2`,
    [character, request],
  )
  expect(receipts.rows).toEqual([
    {
      crafter_name: 'Field Crafter',
      recipe_version: 1,
      ingredients: [
        expect.objectContaining({ itemId: 'dusk-petal', quantity: 1, provenance: 'test-starter' }),
        expect.objectContaining({
          itemId: 'glimmer-dust',
          quantity: 2,
          provenance: 'test-starter',
        }),
      ],
      output_content_version: salveVersion,
    },
  ])
  expect(
    (
      await db.query(
        'select grant_key from app_private.character_item_grants where character_id=$1 order by grant_key',
        [character],
      )
    ).rows,
  ).toEqual([{ grant_key: 'test-starter' }, { grant_key: `workshop.craft:${request}` }])

  const craftedStack = (
    await db.query<{ id: string }>(
      'select id from app_private.character_item_stacks where character_id=$1 and provenance=$2',
      [character, `workshop.craft:${request}`],
    )
  ).rows[0]!.id
  await db.query(
    'select public.set_character_item_equipment_v1($1,$2,$3,$4::jsonb,$5::jsonb,$6::text[])',
    [
      owner,
      character,
      won.view.revision,
      JSON.stringify({ 'consumable-1': craftedStack }),
      JSON.stringify({ kind: 'basic', actionId: 'basic.pilfer' }),
      ['consumable-1'],
    ],
  )
  expect(
    (
      await db.query('select public.read_character_battle_equipment_v1($1,$2) capture', [
        owner,
        character,
      ])
    ).rows,
  ).toEqual([
    {
      capture: expect.objectContaining({
        consumptionPolicyVersion: expect.any(Number),
        equipment: [
          expect.objectContaining({
            position: 'consumable-1',
            ownedStackId: craftedStack,
            ownedQuantity: 2,
            item: expect.objectContaining({ id: 'mender-salve', contentVersion: salveVersion }),
          }),
        ],
      }),
    },
  ])
})

it('rejects two reviewed recipes competing for the same material and protects the winning request identity', async () => {
  const before = await read()
  const request = crypto.randomUUID()
  await craft(before, request, incense)
  await db.exec('savepoint attempt')
  await expect(craft(before, crypto.randomUUID(), salve)).rejects.toMatchObject({
    code: 'PT409',
    message: 'WORKSHOP_STALE_PREVIEW',
  })
  await db.exec('rollback to savepoint attempt')
  await db.exec('savepoint attempt')
  await expect(craft(before, request, salve)).rejects.toMatchObject({
    code: '22023',
    message: 'WORKSHOP_REQUEST_CONFLICT',
  })
  await db.exec('rollback to savepoint attempt')
  expect(await counts('purifying-incense')).toEqual([2])
  expect(await counts('mender-salve')).toEqual([98])
  expect(await counts('dusk-petal')).toEqual([])
})

it('does not consume Event stock or any eligible stock when an ingredient is missing', async () => {
  await db.query(
    `update app_private.character_item_stacks set provenance='event.test' where character_id=$1 and item_id='dusk-petal'`,
    [character],
  )
  const before = await read()
  expect(before.recipes[0]?.missingMaterials).toBe(true)
  expect(before.recipes[0]?.ingredients[0]?.owned).toBe(0)
  await db.exec('savepoint attempt')
  await expect(craft(before)).rejects.toMatchObject({
    code: '22023',
    message: 'WORKSHOP_MATERIALS_MISSING',
  })
  await db.exec('rollback to savepoint attempt')
  expect(await counts('dusk-petal')).toEqual([1])
  expect(await counts('glimmer-dust')).toEqual([99, 1])
  expect(await counts('mender-salve')).toEqual([98])
  expect(await read()).toEqual(before)
})

it('rolls back all input debits when its shared grant key already exists without a craft receipt', async () => {
  const before = await read()
  const request = crypto.randomUUID()
  // An orphaned grant key cannot settle a craft or destroy its inputs.
  await db.query(
    `insert into app_private.character_item_grants(character_id,grant_key,items)
       values($1,$2,'[{"itemId":"mender-salve","quantity":3}]')`,
    [character, `workshop.craft:${request}`],
  )
  await db.exec('savepoint attempt')
  await expect(craft(before, request)).rejects.toMatchObject({
    code: '22023',
    message: 'WORKSHOP_GRANT_CONFLICT',
  })
  await db.exec('rollback to savepoint attempt')
  expect(await read()).toEqual(before)
  expect(await counts('dusk-petal')).toEqual([1])
  expect(await counts('glimmer-dust')).toEqual([99, 1])
  expect(await counts('mender-salve')).toEqual([98])
  expect((await db.query('select * from app_private.workshop_craft_receipts')).rows).toEqual([])
})

it('rejects a full destination and preserves the reviewed ingredients', async () => {
  await db.query(
    `insert into app_private.character_item_stacks
       (character_id,item_id,inventory_category,slot_index,quantity,acquired_content_version,provenance)
       select $1,'purifying-incense','battle-items',slot,99,1,'test-fill' from generate_series(1,39) slot`,
    [character],
  )
  const before = await read()
  expect(before.recipes[0]?.outputFits).toBe(false)
  await db.exec('savepoint attempt')
  await expect(craft(before)).rejects.toMatchObject({ code: '22023', message: 'ITEM_CAPACITY' })
  await db.exec('rollback to savepoint attempt')
  expect(await read()).toEqual(before)
  expect(await counts('dusk-petal')).toEqual([1])
})

it('rejects a replaced Item edition until the player reviews the new recipe output', async () => {
  const before = await read()
  const next = {
    ...definitions.find((item) => item.id === 'mender-salve')!,
    name: 'New Mender Salve',
    contentVersion: 101,
  }
  await db.query('select public.seed_runtime_item_sources_v1($1::jsonb)', [JSON.stringify([next])])
  await db.exec('savepoint attempt')
  await expect(craft(before)).rejects.toMatchObject({
    code: 'PT409',
    message: 'WORKSHOP_STALE_PREVIEW',
  })
  await db.exec('rollback to savepoint attempt')
  const reviewed = await read()
  expect(reviewed.revision).toBe(before.revision)
  expect((await craft(reviewed)).receipt.outputName).toBe('New Mender Salve')
  expect(
    (
      await db.query(
        `select output_content_version from app_private.workshop_craft_receipts where character_id=$1`,
        [character],
      )
    ).rows,
  ).toEqual([{ output_content_version: 101 }])
})

it('rejects foreign ownership and blocks new crafts during pending battle while allowing receipt replay', async () => {
  const before = await read()
  const request = crypto.randomUUID()
  await db.exec('savepoint attempt')
  await expect(craft(before, request, salve, other)).rejects.toMatchObject({
    code: '42501',
    message: 'ITEM_OWNERSHIP',
  })
  await db.exec('rollback to savepoint attempt')
  await craft(before, request)
  // This fixture represents a retained pending battle. Inventory commands use
  // the real participant guard after restoring ordinary trigger handling.
  await db.exec('set local session_replication_role=replica')
  const battle = (
    await db.query<{ id: string }>(
      `insert into app_private.battle_sessions(owner_user_id,battle_id,rules_version,content_version,lifecycle,current_snapshot)
        values ($1,'pending-test',1,1,'pending',
          '{"tactical":{"battle":{"battleId":"pending-test","rulesVersion":1,"contentVersion":1,
            "lifecycle":"pending","combatants":[{"id":"crafter"},{"id":"enemy"}],"rng":{}}}}') returning id`,
      [owner],
    )
  ).rows[0]!.id
  await db.query(
    `insert into app_private.battle_participants(battle_session_id,combatant_id,participant_role,user_id,character_id)
      values ($1,'crafter','player',$2,$3)`,
    [battle, owner, character],
  )
  await db.exec('set local session_replication_role=origin')
  const locked = await read()
  expect(locked.battleLocked).toBe(true)
  expect((await craft(before, request)).receipt.replayed).toBe(true)
  await db.exec('savepoint attempt')
  await expect(craft(locked, crypto.randomUUID(), 'field-whetstone-charm')).rejects.toMatchObject({
    code: '22023',
    message: 'ITEM_BATTLE_ACTIVE',
  })
  await db.exec('rollback to savepoint attempt')
  expect(await counts('ironvein-ore')).toEqual([4])
})

it('gives browser roles no craft, read, or raw ledger access', async () => {
  const result = await db.query(
    `select role,
        has_function_privilege(role,'public.craft_character_workshop_recipe_v1(uuid,uuid,uuid,text,integer,text,bigint)','execute') craft,
        has_function_privilege(role,'public.read_character_workshop_v1(uuid,uuid)','execute') read,
        has_table_privilege(role,'app_private.workshop_craft_receipts','select') ledger
      from unnest(array['anon','authenticated','service_role']) as role`,
  )
  expect(result.rows).toEqual([
    { role: 'anon', craft: false, read: false, ledger: false },
    { role: 'authenticated', craft: false, read: false, ledger: false },
    { role: 'service_role', craft: true, read: true, ledger: false },
  ])
})
