import { openBattleInfoMenu } from './battle-info-menu-helpers'
import { expect, test, type Page } from '@playwright/test'

import type { BattleSessionView } from '../src/server/battle/battle-session-service'

import { createAccountAndEnterCharacter } from './pv1f-test-helpers'
import { equipBraceInFirstSkillSlot } from './refined-battle-helpers'

const fields = [
  'Skill Type',
  'Cost',
  'Cooldown',
  'Requirements',
  'Effects',
  'Target Method',
  'Target Elevation',
  'Line of Sight',
]

async function readBattle(page: Page): Promise<BattleSessionView> {
  const id = new URL(page.url()).pathname.split('/').at(-1)!
  const response = await page.request.get(`/api/battles/${id}`)
  expect(response.ok()).toBe(true)
  return (await response.json()).battle as BattleSessionView
}

test('shared compact readers retain complete reports and consume the first armed battlefield click', async ({
  page,
}, testInfo) => {
  test.slow()
  const seed = `${Date.now()}`
  await createAccountAndEnterCharacter({
    page,
    email: `compact-reader-${testInfo.project.name}-${seed}@example.com`,
    password: 'Compact-reader-2026!',
    characterName: `Reader ${seed
      .split('')
      .map((digit) => String.fromCharCode(65 + Number(digit)))
      .join('')}`,
  })

  await equipBraceInFirstSkillSlot(page)

  const panels = page.locator('[data-battle-info-panel]')
  await page.goto('/game/nexus')
  const essence = page.getByRole('button', { name: /^Preview Essence:/ }).first()
  await essence.focus()
  await expect(panels).toHaveCount(1)
  await expect(panels.locator('dt')).toHaveText(fields)
  await expect(panels.locator('header button')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(panels).toHaveCount(0)
  await expect(essence).toBeFocused()
  // Focus-opened hover readers leave focus on the trigger. Escape must not suppress
  // the player's next deliberate focus when the trigger was already focused.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(essence).toBeFocused()
  await expect(panels).toHaveCount(1)
  await page.keyboard.press('Escape')

  await page.goto('/game/battle')
  await page.getByLabel('Battle mode').selectOption('recruit-sparring')
  await page.getByRole('button', { name: 'Enter Battle' }).click()
  await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)
  const root = page.locator('main[data-unified-battle]')
  await expect(root).toHaveAttribute('data-local-turn', 'true')
  const commits: string[] = []
  page.on('request', (request) => {
    if (
      request.method() === 'POST' &&
      /\/(?:commit|intents)$/.test(new URL(request.url()).pathname)
    ) {
      commits.push(request.url())
    }
  })
  const before = await readBattle(page)
  const actorId = before.snapshot.tactical.battle.currentTurn!.combatantId
  const actor = before.snapshot.tactical.battle.combatants.find((unit) => unit.id === actorId)!
  const beforeAP = actor.temporaryResources.find(
    (resource) => resource.key === 'pv1f.action-economy',
  )!.current
  const ap = page.getByRole('progressbar', { name: 'Action Economy remaining' })
  const expectUnchangedBattle = async () => {
    const after = await readBattle(page)
    expect(after.battleVersion).toBe(before.battleVersion)
    expect(after.snapshot).toEqual(before.snapshot)
    await expect(ap).toHaveAttribute('aria-valuenow', String(beforeAP))
    expect(commits).toHaveLength(0)
  }
  await openBattleInfoMenu(page, 'About Inspect')
  const inspect = page.getByRole('button', { name: 'About Inspect', exact: true })
  const attack = page.getByRole('button', {
    name: 'About Basic Attack',
    exact: true,
    includeHidden: true,
  })
  await inspect.click()
  await expect(panels).toHaveCount(1)
  await expect(panels).toHaveAttribute('aria-label', 'Inspect')
  await expect(panels.locator('header button')).toHaveCount(0)
  // Direct DOM activation covers keyboard/assistive activation even where the
  // current reader visually overlaps another trigger at a narrow breakpoint.
  await attack.evaluate((button) => (button as HTMLButtonElement).click())
  await expect(panels).toHaveCount(1)
  await expect(panels).toHaveAttribute('aria-label', 'Basic Attack')
  await expect(panels.locator('dt')).toHaveText(fields)
  const typography = await panels.evaluate((panel) => ({
    body: getComputedStyle(panel).fontSize,
    heading: getComputedStyle(panel.querySelector('header strong')!).fontSize,
    corner: getComputedStyle(panel).borderTopLeftRadius,
    surface: getComputedStyle(panel).backgroundImage,
    width: panel.getBoundingClientRect().width,
    availableWidth: document.documentElement.clientWidth,
  }))
  expect(typography.body).toBe('13px')
  expect(typography.heading).toBe('16px')
  expect(parseFloat(typography.corner)).toBeGreaterThan(10)
  expect(typography.surface).toContain('linear-gradient')
  await expect(panels).toHaveAttribute('data-battle-info-layout', 'compact')
  expect(typography.width).toBeLessThanOrEqual(Math.min(480, typography.availableWidth - 16))
  await page.keyboard.press('Space')
  await expectUnchangedBattle()
  await page.keyboard.press('Escape')
  await expect(panels).toHaveCount(0)
  await expect(
    (await page.locator('[data-battle-preview-info]').isVisible()) ? attack : root,
  ).toBeFocused()

  await root.focus()
  const previewResponse = page.waitForResponse('**/api/battles/*/preview')
  await page.keyboard.press('Digit4')
  const { preview } = (await (await previewResponse).json()).battlePreview
  expect(preview).toMatchObject({ kind: 'action', legal: true, actionId: 'vanguard.brace' })
  expect(preview.actionEconomyCost).toBeGreaterThan(0)
  const ownTile = page.getByRole('button', { name: /occupied by Reader / })
  for (const label of ['About HP Recovery', 'About Brace']) {
    await openBattleInfoMenu(page, label)
    await page.getByRole('button', { name: label, exact: true }).click()
    await expect(panels).toHaveCount(1)
    await expect(panels.locator('dt')).toHaveText(fields)
    await page.keyboard.press('Digit4')
    await expectUnchangedBattle()
    // Dispatch to the actual tile so the event reaches document capture even
    // when the phone reader visually covers that tile's pointer hit area.
    await ownTile.dispatchEvent('click')
    await expect(panels).toHaveCount(0)
    await expectUnchangedBattle()
  }
  await ownTile.click()
  await expect(ap).toHaveAttribute('aria-valuenow', String(beforeAP - preview.actionEconomyCost))
  const after = await readBattle(page)
  expect(after.battleVersion).toBe(before.battleVersion + 1)
  expect(
    after.snapshot.tactical.battle.combatants
      .find((unit) => unit.id === actorId)!
      .temporaryResources.find((resource) => resource.key === 'pv1f.action-economy')!.current,
  ).toBe(beforeAP - preview.actionEconomyCost)
  expect(commits).toHaveLength(1)
})
