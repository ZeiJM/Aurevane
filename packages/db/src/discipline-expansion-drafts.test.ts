import { expect, it } from 'vitest'
import { DISCIPLINE_EXPANSION } from '../../game-core/src/content/discipline-expansion'
import { createCombatContentTestDatabase } from './test-support/combat-content-test-database'

it('imports the full pack through the real Master writer, keeping editable drafts on retry', async () => {
  const db = await createCombatContentTestDatabase()
  const owner = '00000000-0000-4000-8000-000000000091'
  const outsider = '00000000-0000-4000-8000-000000000092'
  const firstDisciplineId = DISCIPLINE_EXPANSION[0]!.discipline.id
  const payload = JSON.stringify(DISCIPLINE_EXPANSION)

  try {
    await db.query(
      `insert into auth.users(id,email,email_confirmed_at)
       values ($1,'pack-owner@example.test',now()),($2,'pack-outsider@example.test',now())`,
      [owner, outsider],
    )
    await db.query(
      "insert into app_private.master_panel_role_assignments(user_id,role) values ($1,'game-owner')",
      [owner],
    )

    const counts = async () =>
      (
        await db.query<{ records: number; drafts: number; links: number; publications: number }>(`
        select (select count(*)::int from app_private.combat_content_records) records,
          (select count(*)::int from app_private.combat_content_drafts) drafts,
          (select count(*)::int from app_private.combat_content_links) links,
          (select count(*)::int from app_private.combat_content_publications) publications
      `)
      ).rows[0]!
    const importAs = async (actor: string) => {
      await db.exec('set role service_role')
      try {
        return (
          await db.query<{ result: unknown }>(
            'select public.create_discipline_expansion_drafts_v1($1,$2::jsonb) result',
            [actor, payload],
          )
        ).rows[0]!.result
      } finally {
        await db.exec('reset role')
      }
    }

    const before = await counts()
    await expect(importAs(outsider)).rejects.toMatchObject({ code: '42501' })
    expect(await counts()).toEqual(before)
    expect(await importAs(owner)).toEqual({ created: true, firstDisciplineId })
    const after = {
      records: before.records + 132,
      drafts: before.drafts + 132,
      links: before.links + 96,
      publications: before.publications,
    }
    expect(await counts()).toEqual(after)

    const editedName = 'Owner edit'
    await db.query(
      "update app_private.combat_content_drafts set definition=jsonb_set(definition,'{name}',to_jsonb($2::text)) where content_key=$1",
      [firstDisciplineId, editedName],
    )
    expect(await importAs(owner)).toEqual({ created: false, firstDisciplineId })
    expect(
      (
        await db.query(
          "select definition->>'name' name from app_private.combat_content_drafts where content_key=$1",
          [firstDisciplineId],
        )
      ).rows,
    ).toEqual([{ name: editedName }])
    expect(await counts()).toEqual(after)
  } finally {
    await db.close()
  }
}, 60_000)
