import { createCombatContentTestDatabase } from '../../../../../packages/db/src/test-support/combat-content-test-database'
import {
  defaultIncarnationAbility,
  parseIncarnationAbility,
} from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { expect, it } from 'vitest'

it('persists a pinned Incarnation revision through the real database migration', async () => {
  const db = await createCombatContentTestDatabase()
  try {
    const user = '10000000-0000-4000-8000-000000000001'
    const character = '10000000-0000-4000-8000-000000000002'
    await db.query('insert into auth.users(id,email) values($1,$2)', [
      user,
      'incarnation@example.test',
    ])
    await db.query(
      `insert into public.characters(id,user_id,slot_index,rules_version,name,name_key,presentation_id,pronoun_preset_id,portrait_ref,starter_appearance_ref,foundation_discipline_id,might,finesse,vitality,agility,intellect,resolve,level,xp,progression_cycle,created_at,cycle_started_at,last_active_at)
       values($1,$2,0,1,'Incarnation','incarnation','default','they','portrait','appearance','vanguard',12,4,7,4,3,6,1,0,1,now(),now(),now())`,
      [character, user],
    )
    const id = 'endless-horizon'
    const definition = defaultIncarnationAbility(id)
    await db.query('select public.save_incarnation_draft_v1($1,$2,$3,$4,$5)', [
      user,
      id,
      JSON.stringify(definition),
      true,
      0,
    ])
    const saved = await db.query('select public.list_incarnation_drafts_v1($1) drafts', [user])
    expect(saved.rows[0]).toMatchObject({ drafts: [{ id, version: 0, enabled: true }] })
    const publish = (expected: number, enabled = true, data: object = definition) =>
      db.query<{ version: number }>(
        'select public.publish_incarnation_version_v1($1,$2,$3,$4,$5) version',
        [user, id, JSON.stringify(data), enabled, expected],
      )
    await expect(publish(0)).resolves.toMatchObject({ rows: [{ version: 1 }] })
    await expect(
      db.query('select public.list_incarnation_drafts_v1($1) drafts', [user]),
    ).resolves.toMatchObject({ rows: [{ drafts: [] }] })
    await expect(publish(0)).rejects.toMatchObject({ code: 'PT409' })
    await db.query('select public.assign_character_incarnation_v1($1,$2,$3,$4)', [
      user,
      character,
      id,
      1,
    ])
    const presentation = { name: 'The Far Horizon', lore: 'A line seen from the far shore.' }
    await expect(publish(1, true, { ...definition, presentation })).resolves.toMatchObject({
      rows: [{ version: 2 }],
    })
    const read = async () =>
      (
        await db.query<{ bound: { version: number; definition: unknown } | null }>(
          'select public.read_character_incarnation_v1($1) bound',
          [character],
        )
      ).rows[0]!.bound
    const bound = await read()
    expect(bound?.version).toBe(1)
    expect(parseIncarnationAbility(bound?.definition, `incarnation.${id}`)).toEqual(definition)
    await db.query('select public.assign_character_incarnation_v1($1,$2,$3,$4)', [
      user,
      character,
      id,
      2,
    ])
    expect(await read()).toMatchObject({ version: 2, definition: { presentation } })
    await expect(publish(2, false)).resolves.toMatchObject({ rows: [{ version: 3 }] })
    expect(await read()).toBeNull()
    expect(
      (
        await db.query<{ allowed: boolean }>(
          "select has_function_privilege('authenticated', 'public.list_incarnation_versions_v1()', 'EXECUTE') allowed",
        )
      ).rows[0],
    ).toEqual({ allowed: false })
    const pool = (
      await db.query<{ eligibility_id: string; skill_id: string }>(
        'select * from public.read_incarnation_technique_pool_v1($1)',
        [character],
      )
    ).rows
    expect(pool.length).toBeGreaterThan(0)
    expect(
      pool.every(
        (row) => row.eligibility_id === 'vanguard' && row.skill_id.startsWith('vanguard.'),
      ),
    ).toBe(true)
  } finally {
    await db.close()
  }
}, 60000)
