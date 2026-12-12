import { createClient } from '@supabase/supabase-js'
import { expect, test } from '@playwright/test'
import { defaultIncarnationAbility } from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { createAccountAndEnterCharacter } from './pv1f-test-helpers'
import type { BattleSessionView } from '../src/server/battle/battle-session-service'

test('loads both Soul State artworks and commits Timevault in a genuine battle', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'laptop-chromium', 'Cover the desktop and touch layouts.')
  test.setTimeout(60000)
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY
  if (process.env.AUREVANE_ENV !== 'local' || !url || new URL(url).hostname !== '127.0.0.1' || !key)
    throw new Error('This test requires the disposable local Supabase stack.')
  const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
  const unique = Date.now().toString().slice(-9)
  const email = `incarnation-${unique}@example.com`
  const era = unique
    .split('')
    .map((digit) => String.fromCharCode(65 + Number(digit)))
    .join('')
  await createAccountAndEnterCharacter({
    page,
    email,
    password: 'Aurevane-soul2026!',
    characterName: `Vesper ${era}`,
  })
  const users = await admin.auth.admin.listUsers({ perPage: 1000 })
  expect(users.error).toBeNull()
  const user = users.data.users.find((row) => row.email === email)!
  expect(user).toBeDefined()
  const characters = await admin.rpc('get_character_slots_v3', { p_user_id: user.id })
  expect(characters.error).toBeNull()
  const character = characters.data?.[0]?.id
  expect(character).toBeTruthy()
  const versions = await admin.rpc('list_incarnation_versions_v1')
  expect(versions.error).toBeNull()
  const current = (versions.data as Array<{ id: string; version: number }>)?.find(
    (row) => row.id === 'timevault',
  )
  const publication = await admin.rpc('publish_incarnation_version_v1', {
    p_author_user_id: user.id,
    p_incarnation_id: 'timevault',
    p_definition: defaultIncarnationAbility('timevault'),
    p_enabled: true,
    p_expected_version: current?.version ?? 0,
  })
  expect(publication.error).toBeNull()
  const grant = await admin.rpc('assign_character_incarnation_v1', {
    p_author_user_id: user.id,
    p_character_id: character,
    p_incarnation_id: 'timevault',
    p_content_version: publication.data,
  })
  expect(grant.error).toBeNull()

  await page.goto('/game/character')
  const report = page.getByRole('region', { name: 'Incarnation', exact: true })
  const ascension = report.getByText('Ascension · Salvaged Time', { exact: true })
  const severence = report.getByText('Severence · Borrowed Time', { exact: true })
  await ascension.click()
  await severence.click()
  for (const ability of ['Salvaged Time', 'Borrowed Time'])
    await expect
      .poll(() =>
        report
          .getByRole('img', { name: ability })
          .evaluate((image) => (image as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0)
  await expect(ascension.locator('..')).toHaveAttribute('data-soul-state', 'ascension')
  await expect(severence.locator('..')).toHaveAttribute('data-soul-state', 'severence')

  await page.goto('/game/battle')
  await page.getByLabel('Battle mode').selectOption('guided-fundamentals')
  await page.getByRole('button', { name: 'Enter Battle' }).click()
  await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)
  await page.getByRole('button', { name: 'Continue training' }).click()
  const id = new URL(page.url()).pathname.split('/').at(-1)!
  const snapshot = async (): Promise<BattleSessionView> =>
    (await (await page.request.get(`/api/battles/${id}`)).json()).battle
  expect((await snapshot()).snapshot.incarnationCommands?.[0]).toMatchObject({
    behaviorId: 'ascension',
    canReverse: true,
  })
  const dock = page.getByRole('group', { name: 'Incarnation commands' })
  const activate = dock.getByRole('button', { name: 'Use · 100 AP', exact: true })
  const reverse = info.project.name === 'mobile-chromium'
  if (reverse) {
    await dock.getByRole('button', { name: 'Soul Reversal · 10 AP', exact: true }).click()
    await expect(dock).toHaveAttribute('data-soul-state', 'severence')
    await expect(activate).toBeDisabled()
    const endTurn = page.getByRole('button', { name: /^End Turn, / })
    await endTurn.click()
    await endTurn.click()
    await expect(page.locator('[data-unified-battle="true"]')).toHaveAttribute(
      'data-local-turn',
      'true',
      { timeout: 15000 },
    )
  } else {
    await expect(dock).toHaveAttribute('data-soul-state', 'ascension')
  }
  await expect(activate).toBeEnabled()
  await activate.click()
  await expect
    .poll(async () => (await snapshot()).snapshot.incarnationCommands?.[0]?.activated)
    .toBe(true)
  await expect(activate).toBeDisabled()
  await page.reload()
  const committed = (await snapshot()).snapshot
  expect(committed.incarnationCommands?.[0]).toMatchObject({
    activated: true,
    canReverse: false,
    soulState: reverse ? 'severence' : 'ascension',
  })
  if (reverse) {
    const command = committed.incarnationCommands?.[0]
    expect(command?.debt).toEqual({ allowance: 20, active: false })
    const combatant = committed.tactical.battle.combatants.find(
      (row) => row.id === command?.combatantId,
    )
    expect(
      combatant?.temporaryResources.find((row) => row.key === 'pv1f.action-economy')?.current,
    ).toBe(180)
  }
})

test('switches trial Incarnations in Nexus and keeps the choice on reload', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'laptop-chromium', 'Cover the desktop and touch layouts.')
  test.setTimeout(60000)
  const unique = Date.now().toString().slice(-9)
  const letters = [...unique].map((digit) => String.fromCharCode(65 + Number(digit))).join('')
  await createAccountAndEnterCharacter({
    page,
    email: `incarnation-trial-${unique}@example.com`,
    password: 'Aurevane-soul2026!',
    characterName: `Trial ${letters}`,
  })
  await page.goto('/game/nexus')
  const selector = page.getByRole('button', { name: /^Incarnation:/ })
  const report = page.getByRole('region', { name: 'Incarnation', exact: true })
  await expect(report.getByText('Ascension', { exact: true })).toBeVisible()
  await expect(report.getByText('Severence', { exact: true })).toBeVisible()
  await expect(report.getByText('▣ Locked')).toHaveCount(2)
  await selector.click()
  const choices = page.locator('#nexus-incarnation-choices')
  await expect(choices).toBeVisible()
  await expect(choices.getByRole('button')).toHaveCount(8)
  await choices.getByRole('button', { name: 'Anima', exact: true }).click()
  await expect(selector).toContainText('Incarnation: Anima')
  await expect(choices).toBeHidden()
  await expect(report.getByText('Titan Form', { exact: true })).toBeVisible()
  await expect(report.getByText('Hollow Form', { exact: true })).toBeVisible()
  await expect(report.getByText('▣ Locked')).toHaveCount(0)

  await selector.click()
  await choices.getByRole('button', { name: 'Timevault', exact: true }).click()
  await expect(selector).toContainText('Incarnation: Timevault')
  await page.reload()
  await expect(selector).toContainText('Incarnation: Timevault')
  const ascension = report.getByRole('button', { name: 'Preview Ascension: Salvaged Time' })
  const severence = report.getByRole('button', { name: 'Preview Severence: Borrowed Time' })
  await expect(ascension).toBeVisible()
  await expect(severence).toBeVisible()
  if (info.project.name === 'mobile-chromium') {
    await severence.tap()
    const details = page.getByRole('dialog', { name: 'Borrowed Time' })
    await expect(details.getByText('Invoked AP Debt', { exact: true }).first()).toBeVisible()
  } else {
    await ascension.hover()
    await expect(page.getByRole('dialog', { name: 'Salvaged Time' })).toBeVisible()
    await severence.focus()
    const details = page.getByRole('dialog', { name: 'Borrowed Time' })
    await expect(details.getByText('Invoked AP Debt', { exact: true }).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(details).toBeHidden()
  }
})
