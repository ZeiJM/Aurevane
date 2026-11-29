import { openBattleInfoMenu } from './battle-info-menu-helpers'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'

import { expect, test, type Page } from '@playwright/test'
import type { BattleSessionView } from '../src/server/battle/battle-session-service'
import type { CurrentSupportActionId } from '@aurevane/game-core/combat/support-actions'
import { DEFAULT_COMBAT_KEYBINDS } from '@aurevane/validation/player/combat-controls'

import { provisionAccountAndEnterCharacter } from './pv1f-test-helpers'
import { targetForecast } from './refined-battle-helpers'
import { expectBattleTileIdentity } from './battle-identity-color-helpers'
import { battlefieldSceneryId, battlefieldSceneryStyle } from '../src/media/battlefield-scenery'

async function saveSupport(page: Page, supportActionId: CurrentSupportActionId) {
  const response = await page.request.get('/api/character/build/support-action')
  expect(response.ok()).toBe(true)
  const { context } = await response.json()
  const saved = await page.request.post('/api/character/build/support-action', {
    data: {
      characterId: context.build.characterId,
      expectedBuildVersion: context.build.buildVersion,
      supportActionId,
      idempotencyKey: randomUUID(),
    },
  })
  const body = await saved.json()
  expect(saved.ok(), JSON.stringify(body)).toBe(true)
  expect(body.context.build.supportActionId).toBe(supportActionId)
  return context.build.characterId as string
}

async function provisionSupport(page: Page, supportActionId: CurrentSupportActionId) {
  const seed = randomUUID()
  const name = `Support ${seed.replace(/[^a-z]/g, '').slice(0, 10)}`
  await provisionAccountAndEnterCharacter({
    page,
    email: `support-${seed}@example.com`,
    password: 'Support-browser-2026!',
    characterName: name,
  })
  const characterId = await saveSupport(page, supportActionId)
  // The persisted guard identifier must continue to own custom slot-3 preferences.
  const saved = await page.request.put('/api/account/controls', {
    data: { combatKeybinds: { ...DEFAULT_COMBAT_KEYBINDS, guard: { code: 'KeyG', shift: false } } },
  })
  expect(saved.ok()).toBe(true)
  return { characterId, name }
}

async function enterAi(page: Page) {
  await page.goto('/game/battle')
  await page.getByLabel('Battle mode').selectOption('recruit-sparring')
  await page.getByRole('button', { name: 'Enter Battle' }).click()
  await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)
  const root = page.locator('main[data-unified-battle="true"]')
  await expect(root).toHaveAttribute('data-local-turn', 'true')
  await expect(root.locator('[data-command-card="guard"] [data-battle-command-hotkey]')).toHaveText(
    'G',
  )
  return root
}

async function readBattle(page: Page): Promise<BattleSessionView> {
  const id = new URL(page.url()).pathname.split('/').at(-1)!
  const response = await page.request.get(`/api/battles/${id}`)
  expect(response.ok()).toBe(true)
  return (await response.json()).battle as BattleSessionView
}

async function expectSupportSelectionFill(page: Page, actionId: string) {
  const identityAccent = await page
    .locator('[data-battle-combatant-card="local"]')
    .evaluate((card) => getComputedStyle(card).borderColor)
  const tile = page.locator('#battlefield button[data-self-target="true"]').first()
  await expect(tile).toBeVisible()
  const isHealing = actionId === 'basic.recover' || actionId === 'basic.recover.mp'
  if (isHealing) await expect(tile).toHaveAttribute('data-heal-target', 'true')
  else await expect(tile).not.toHaveAttribute('data-heal-target', 'true')
  await expect
    .poll(() => tile.evaluate((node) => getComputedStyle(node).borderColor))
    .toBe(isHealing ? 'rgb(102, 218, 143)' : 'rgb(108, 145, 198)')
  const fill = await tile.evaluate((node) => {
    const overlay = getComputedStyle(node, '::after')
    const token = node.querySelector<HTMLElement>(':scope > [data-team]')!
    const board = node.parentElement!
    const terrace = board.hasAttribute('data-battle-terrace')
    return {
      background: overlay.backgroundColor,
      inset: overlay.inset,
      overlayLayer: Number(overlay.zIndex),
      tokenLayer: Number(getComputedStyle(token).zIndex),
      pointerEvents: overlay.pointerEvents,
      tileBorder: getComputedStyle(node).borderColor,
      tileShadow: getComputedStyle(node).boxShadow,
      texture: getComputedStyle(terrace ? board.parentElement! : node).backgroundImage,
      scenery: board.closest<HTMLElement>('#battlefield')?.dataset.battlefieldScenery,
      terrace,
    }
  })
  expect(fill.background).toBe(isHealing ? 'rgba(102, 218, 143, 0.5)' : 'rgba(108, 145, 198, 0.5)')
  expect(fill.inset).toBe('0px')
  expect(fill.tokenLayer).toBeGreaterThan(fill.overlayLayer)
  await expectBattleTileIdentity(tile, identityAccent)
  expect(fill.pointerEvents).toBe('none')
  expect(fill.tileBorder).toBe(isHealing ? 'rgb(102, 218, 143)' : 'rgb(108, 145, 198)')
  expect(fill.tileShadow).toBe('none')
  if (fill.terrace) {
    const sessionId = new URL(page.url()).pathname.split('/').at(-1)!
    const expected = battlefieldSceneryId(sessionId)
    expect(fill.scenery).toBe(expected)
    const scenery = Object.values(battlefieldSceneryStyle(expected))[0] as string
    expect(fill.texture).toContain(scenery.slice(5, -2))
  } else {
    expect(fill.texture).toContain('terrace-stone-anime-v01.webp')
  }
}

for (const [supportActionId, label, cost] of [
  ['basic.recover.mp', 'MP Recovery', '50 AP'],
  ['basic.pilfer', 'Pilfer', '15 AP'],
] as const) {
  test(`Guided HP Recovery heals the scenario's missing HP and preserves equipped ${label}`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'laptop-chromium', 'Covered on desktop and mobile')
    const { characterId } = await provisionSupport(page, supportActionId)
    await page.goto('/game/battle')
    await page.getByLabel('Battle mode').selectOption('guided-fundamentals')
    await expect(page.getByLabel('AI sparring arena').locator('option:checked')).toContainText(
      'Duel Yard · 9×7',
    )
    await page.getByRole('button', { name: 'Enter Battle' }).click()
    await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)
    await page
      .getByRole('dialog', { name: 'Complete the tactical fundamentals' })
      .getByRole('button', { name: 'Continue training' })
      .click()
    const root = page.locator('main[data-unified-battle="true"]')
    await expect(root).toHaveAttribute('data-local-turn', 'true')
    const practice = page.getByRole('button', { name: 'Practice HP Recovery, 50 AP', exact: true })
    await expect(practice).toBeEnabled()
    await expect(
      page.getByRole('button', { name: 'Practice Guard, 30 AP', exact: true }),
    ).toHaveCount(0)
    // Guided Fundamentals deliberately starts at 75% HP for this exercise.
    // Full-resource rejection belongs to the regular sparring cases below.
    const before = await readBattle(page)
    const actor = before.snapshot.tactical.battle.combatants.find(
      (unit) => unit.id === `character:${characterId}`,
    )!
    expect(actor.hp).toBe(Math.max(1, Math.floor(actor.maxHp * 0.75)))
    expect(actor.mp).toBe(actor.maxMp)
    await practice.focus()
    await expect(practice).toBeFocused()
    await page.keyboard.down('Enter')
    await expect(targetForecast(page)).toContainText('Success 100%')
    await expect(targetForecast(page)).not.toContainText('50 AP')
    await page.keyboard.down('Enter')
    const armed = await readBattle(page)
    expect(armed.battleVersion).toBe(before.battleVersion)
    expect(armed.snapshot).toEqual(before.snapshot)
    await page.keyboard.up('Enter')
    await page.keyboard.press('Enter')
    await expect(
      page.getByRole('progressbar', { name: 'Action Economy remaining' }),
    ).toHaveAttribute('aria-valuenow', '50')
    const after = await readBattle(page)
    expect(after.battleVersion).toBe(before.battleVersion + 1)
    const healed = after.snapshot.tactical.battle.combatants.find((unit) => unit.id === actor.id)!
    expect(healed.hp).toBeGreaterThan(actor.hp)
    expect(healed.mp).toBe(actor.mp)
    const savedSlot = root.locator('[data-battle-command="guard"]')
    await expect(savedSlot).toHaveAccessibleName(
      `${label}, ${cost}${supportActionId === 'basic.recover.mp' ? ', Cooldown: 2 turns remaining' : ''}`,
    )
    if (supportActionId === 'basic.recover.mp') await expect(savedSlot).toBeDisabled()
    else await expect(savedSlot).toBeEnabled()
    expect(
      after.snapshot.buildAuthority?.combatants.find((unit) => unit.combatantId === actor.id)
        ?.supportActionId,
    ).toBe(supportActionId)
    const progress = await page.request.get(`/api/battles/${after.battleSessionId}/guided-training`)
    expect(progress.ok()).toBe(true)
    expect((await progress.json()).progress.guard).toBe(true)
    await expect(page.locator('[data-board-auto-fit]')).toHaveAttribute(
      'data-board-auto-fit',
      '9x7',
    )
  })
}

async function lowerResources(page: Page, characterId: string) {
  const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://invalid').hostname
  if (!['localhost', '127.0.0.1'].includes(host))
    throw new Error('Resource preparation requires disposable local Supabase.')
  const root = page.locator('main[data-unified-battle="true"]')
  const isPve = (await root.getAttribute('data-battle-kind')) === 'pve'
  if (isPve) {
    await expect(root).toHaveAttribute('data-local-turn', 'true')
    await expect(root.getByRole('button', { name: /^End Turn,/ })).toBeEnabled()
  }
  const before = await readBattle(page)
  const actorIndex = before.snapshot.tactical.battle.combatants.findIndex(
    (unit) => unit.id === `character:${characterId}`,
  )
  expect(actorIndex).toBeGreaterThanOrEqual(0)
  expect(Number.isSafeInteger(before.battleVersion)).toBe(true)
  expect(before.battleVersion).toBeGreaterThan(0)
  expect(before.snapshot.tactical.battle.lifecycle).toBe('active')
  if (isPve)
    expect(before.snapshot.tactical.battle.currentTurn!.combatantId).toBe(
      `character:${characterId}`,
    )
  const actor = before.snapshot.tactical.battle.combatants[actorIndex]!
  const container = execFileSync(
    'docker',
    ['ps', '--filter', 'name=supabase_db_', '--format', '{{.Names}}'],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n')[0]
  if (!container) throw new Error('Disposable local database is required.')
  const updated = execFileSync(
    'docker',
    [
      'exec',
      container,
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-Atqc',
      `with prepared_session as (
      update app_private.battle_sessions
      set current_snapshot = jsonb_set(
        jsonb_set(current_snapshot, '{tactical,battle,combatants,${actorIndex},hp}', '${Math.floor(actor.maxHp / 2)}'::jsonb),
        '{tactical,battle,combatants,${actorIndex},mp}', '${Math.floor(actor.maxMp / 2)}'::jsonb)
      where id = '${before.battleSessionId}'::uuid and current_version = ${before.battleVersion}
        and lifecycle = 'active'
        and current_snapshot #>> '{tactical,battle,turnNumber}' = '${before.snapshot.tactical.battle.turnNumber}'
        and current_snapshot #> '{tactical,battle,currentTurn}' = '${JSON.stringify(before.snapshot.tactical.battle.currentTurn)}'::jsonb
        and current_snapshot #>> '{tactical,battle,combatants,${actorIndex},id}' = '${actor.id}'
      returning id, current_version, current_snapshot
    ), prepared_snapshot as (
      update app_private.battle_snapshots snapshot set snapshot = session.current_snapshot
      from prepared_session session where snapshot.battle_session_id = session.id
        and snapshot.battle_version = session.current_version returning snapshot.battle_version
    ) select jsonb_build_object('sessions', (select count(*) from prepared_session), 'snapshots', (select count(*) from prepared_snapshot));`,
    ],
    { encoding: 'utf8' },
  )
  expect(JSON.parse(updated.trim())).toEqual({ sessions: 1, snapshots: 1 })
  await page.reload()
  const prepared = await readBattle(page)
  const expectedSnapshot = structuredClone(before.snapshot)
  expectedSnapshot.tactical.battle.combatants[actorIndex]!.hp = Math.floor(actor.maxHp / 2)
  expectedSnapshot.tactical.battle.combatants[actorIndex]!.mp = Math.floor(actor.maxMp / 2)
  expect(prepared.battleVersion).toBe(before.battleVersion)
  expect(prepared.snapshot).toEqual(expectedSnapshot)
  return prepared
}

for (const [supportActionId, label, cost] of [
  ['basic.recover', 'HP Recovery', 50],
  ['basic.recover.mp', 'MP Recovery', 50],
] as const) {
  test(`AI slot 3 pins ${label}, respects custom keys and commits once per deliberate input`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chromium', 'Physical keyboard contract')
    test.slow()
    const { characterId } = await provisionSupport(page, supportActionId)
    const root = await enterAi(page)
    const slot = root.locator('[data-battle-command="guard"]')
    await expect(slot).toHaveAccessibleName(`${label}, ${cost} AP`)
    let commits = 0
    page.on('request', (request) => {
      if (
        request.method() === 'POST' &&
        /\/(intents|commit)$/.test(new URL(request.url()).pathname)
      )
        commits++
    })
    await page.mouse.move(0, 0)
    await root.focus()
    // Full HP/MP remains blocked by authority on a deliberate second press.
    const beforeBlocked = await readBattle(page)
    const blocked = page.waitForResponse('**/api/battles/*/preview')
    await page.keyboard.press('KeyG')
    expect((await (await blocked).json()).battlePreview.preview).toMatchObject({
      actionId: supportActionId,
      legal: false,
    })
    const rejected = page.waitForResponse('**/api/battles/*/intents')
    await page.keyboard.press('KeyG')
    const rejectedResponse = await rejected
    expect(rejectedResponse.status()).toBe(400)
    expect((await rejectedResponse.json()).error.code).toBe('INVALID_REQUEST')
    expect(commits).toBe(1)
    const unchanged = await readBattle(page)
    expect(unchanged.battleVersion).toBe(beforeBlocked.battleVersion)
    expect(unchanged.snapshot).toEqual(beforeBlocked.snapshot)
    await expect(root).toHaveAttribute('data-battle-action-mode', 'none')
    commits = 0
    await page.getByRole('button', { name: 'Cancel Action' }).click()
    await lowerResources(page, characterId)
    const before = await readBattle(page)
    expect(
      before.snapshot.buildAuthority?.combatants.find(
        (unit) => unit.combatantId === `character:${characterId}`,
      )?.supportActionId,
    ).toBe(supportActionId)
    // Current build edits must not retarget an already-pinned battle.
    await saveSupport(
      page,
      supportActionId === 'basic.recover' ? 'basic.recover.mp' : 'basic.recover',
    )
    await page.reload()
    await expect(slot).toHaveAccessibleName(`${label}, ${cost} AP`)
    await expect(
      root.locator('[data-command-card="guard"] [data-battle-command-hotkey]'),
    ).toHaveText('G')
    await page.mouse.move(0, 0)
    await root.focus()
    await page.keyboard.press('Digit3')
    await expect(slot).not.toHaveAttribute('data-active', 'true')
    const ready = page.waitForResponse('**/api/battles/*/preview')
    await page.keyboard.press('KeyG')
    expect((await (await ready).json()).battlePreview.preview).toMatchObject({
      actionId: supportActionId,
      legal: true,
      actionEconomyCost: cost,
    })
    expect(commits).toBe(0)
    await expect(root).toHaveAttribute('data-battle-action-mode', 'recover')
    await expectSupportSelectionFill(page, supportActionId)
    await page.evaluate(() =>
      window.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', repeat: true, bubbles: true }),
      ),
    )
    expect(commits).toBe(0)
    await openBattleInfoMenu(page, `About ${label}`)
    await root.getByRole('button', { name: `About ${label}`, exact: true }).click()
    await expect(page.locator('[data-battle-info-panel]')).toBeVisible()
    await page.keyboard.press('KeyG')
    expect(commits).toBe(0)
    await page.keyboard.press('Escape')
    await page.mouse.move(0, 0)
    await root.focus()
    const committed = page.waitForResponse('**/api/battles/*/intents')
    await page.keyboard.press('KeyG')
    const response = await committed
    const body = await response.json()
    expect(response.ok(), JSON.stringify(body)).toBe(true)
    expect(response.request().postDataJSON().intent).toEqual({
      kind: 'action',
      actionId: supportActionId,
      behaviorId: 'use',
      target: { kind: 'self' },
      manualModifiers: [],
    })
    await expect(
      root.getByRole('progressbar', { name: 'Action Economy remaining' }),
    ).toHaveAttribute('aria-valuenow', `${100 - cost}`)
    expect(commits).toBe(1)
    const after = body.battle as BattleSessionView
    expect(after.battleVersion).toBe(before.battleVersion + 1)
    const beforeActor = before.snapshot.tactical.battle.combatants.find(
      (unit) => unit.id === `character:${characterId}`,
    )!
    const afterActor = after.snapshot.tactical.battle.combatants.find(
      (unit) => unit.id === beforeActor.id,
    )!
    if (supportActionId === 'basic.recover') {
      expect(afterActor.hp).toBeGreaterThan(beforeActor.hp)
      expect(afterActor.mp).toBe(beforeActor.mp)
    } else if (supportActionId === 'basic.recover.mp') {
      expect(afterActor.mp).toBeGreaterThan(beforeActor.mp)
      expect(afterActor.hp).toBe(beforeActor.hp)
    }
    // The server snapshot drives the visual lock; blocked gestures send no authority request.
    await expect(slot).toBeDisabled()
    await expect(slot).toHaveAccessibleName(`${label}, ${cost} AP, Cooldown: 2 turns remaining`)
    const supportArt = root.locator('[data-command-card="guard"] [data-battle-command-artwork]')
    await expect(supportArt).toHaveAttribute('data-battle-skill-cooldown', '2')
    await expect(supportArt.locator('[data-battle-cooldown-countdown]')).toContainText('2')
    expect(
      await supportArt.locator('img').evaluate((image) => getComputedStyle(image).filter),
    ).toContain('grayscale(1)')
    await page.reload()
    await expect(slot).toBeDisabled()
    await expect(slot).toHaveAccessibleName(`${label}, ${cost} AP, Cooldown: 2 turns remaining`)
    const cooldownRequests: string[] = []
    const observeCooldown = (request: import('@playwright/test').Request) => {
      if (
        request.method() === 'POST' &&
        /\/(preview|intents|commit|final-turn)$/.test(new URL(request.url()).pathname)
      )
        cooldownRequests.push(request.url())
    }
    page.on('request', observeCooldown)
    try {
      await page.mouse.move(0, 0)
      await root.focus()
      await slot.evaluate((button) => (button as HTMLButtonElement).click())
      await page.keyboard.press('KeyG')
      await page.keyboard.press('KeyG')
      // HP and MP Recovery share one canonical lock, including the independent R shortcut.
      await page.keyboard.press('KeyR')
      await page.keyboard.press('KeyR')
      await openBattleInfoMenu(page, `About ${label}`)
      const information = root.getByRole('button', { name: `About ${label}`, exact: true })
      await expect(information).toBeEnabled()
      await information.click()
      await expect(page.locator('[data-battle-info-panel]')).toBeVisible()
      await page.keyboard.press('Escape')
      expect(cooldownRequests).toEqual([])
      expect(commits).toBe(1)
      const unchanged = await readBattle(page)
      expect(unchanged.battleVersion).toBe(after.battleVersion)
      await expect(
        root.getByRole('progressbar', { name: 'Action Economy remaining' }),
      ).toHaveAttribute('aria-valuenow', `${100 - cost}`)
    } finally {
      page.off('request', observeCooldown)
    }
  })
}

for (const [supportActionId, label, cost, cooldown] of [
  ['basic.pilfer', 'Pilfer', 15, 1],
  ['basic.fleetstep', 'Fleetstep', 30, 2],
  ['basic.invocation', 'Invocation', 45, 4],
] as const) {
  test(`AI slot 3 pins current ${label}, targets legally and commits once with its custom key`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chromium', 'Physical keyboard contract')
    test.slow()
    const { characterId } = await provisionSupport(page, supportActionId)
    const root = await enterAi(page)
    const board = root.locator('#battlefield')
    const slot = root.locator('[data-battle-command="guard"]')
    const costLabel = `${cost} AP${supportActionId === 'basic.invocation' ? ' / 10 MP' : ''}`
    await expect(slot).toHaveAccessibleName(`${label}, ${costLabel}`)
    // Pilfer is melee. Keep the actor at the protected flat spawn while the real
    // Recruit approaches; no placement, resource or command history is injected.
    if (supportActionId === 'basic.pilfer') {
      const turnBudget = await board.getByRole('button', { name: /^Tile / }).count()
      for (let turn = 0; turn < turnBudget; turn += 1) {
        const current = await readBattle(page)
        const actor = current.snapshot.tactical.placements.find(
          (unit) => unit.combatantId === `character:${characterId}`,
        )!
        const enemy = current.snapshot.tactical.placements.find(
          (unit) => unit.combatantId !== actor.combatantId,
        )!
        if (
          Math.abs(actor.position.x - enemy.position.x) +
            Math.abs(actor.position.y - enemy.position.y) ===
          1
        )
          break
        const finish = root.getByRole('button', { name: /^End Turn,/ })
        await finish.click()
        const handedOff = page.waitForResponse('**/api/battles/*/final-turn')
        const returned = page.waitForResponse('**/api/battles/*/recruit-turn')
        await finish.press('KeyD')
        expect((await handedOff).ok()).toBe(true)
        expect((await returned).ok()).toBe(true)
        await expect(root).toHaveAttribute('data-local-turn', 'true')
      }
    }
    const before = await readBattle(page)
    const beforeActor = before.snapshot.tactical.battle.combatants.find(
      (unit) => unit.id === `character:${characterId}`,
    )!
    expect(
      before.snapshot.buildAuthority?.combatants.find((unit) => unit.combatantId === beforeActor.id)
        ?.supportActionId,
    ).toBe(supportActionId)
    // A later legal Profile save cannot rewrite this battle's captured choice.
    await saveSupport(page, 'basic.recover.mp')
    await page.reload()
    await expect(slot).toHaveAccessibleName(`${label}, ${costLabel}`)
    let commits = 0
    const commandRequests: string[] = []
    page.on('request', (request) => {
      if (request.method() !== 'POST') return
      const pathname = new URL(request.url()).pathname
      if (/\/(preview|intents|commit|final-turn)$/.test(pathname)) commandRequests.push(pathname)
      if (/\/(intents|commit)$/.test(pathname)) commits++
    })
    await page.mouse.move(0, 0)
    await root.focus()
    await page.keyboard.press('Digit3')
    await expect(slot).not.toHaveAttribute('data-active', 'true')
    const beforeUnavailableShortcut = commandRequests.length
    await page.keyboard.press('KeyR')
    await expect(root.locator('[data-battle-notice]')).toContainText(
      'No Recovery action is equipped in this battle.',
    )
    await expect(root).toHaveAttribute('data-battle-action-mode', 'none')
    expect(commandRequests).toHaveLength(beforeUnavailableShortcut)
    await page.keyboard.press('KeyG')
    await expect(slot).toHaveAttribute('data-active', 'true')
    await expect(
      root.getByRole('progressbar', { name: 'Action Economy remaining' }),
    ).toHaveAttribute('aria-valuenow', '100')
    await page.evaluate(() =>
      window.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'KeyG', key: 'g', repeat: true, bubbles: true }),
      ),
    )
    expect(commits).toBe(0)
    await openBattleInfoMenu(page, `About ${label}`)
    await root.getByRole('button', { name: `About ${label}`, exact: true }).click()
    await page.keyboard.press('KeyG')
    expect(commits).toBe(0)
    await page.keyboard.press('Escape')
    const unchanged = await readBattle(page)
    expect(unchanged.battleVersion).toBe(before.battleVersion)
    expect(unchanged.snapshot).toEqual(before.snapshot)
    let target
    if (supportActionId === 'basic.fleetstep') {
      target = board.locator('button[data-reachable="true"]').first()
    } else if (supportActionId === 'basic.pilfer') {
      target = board.getByRole('button', { name: /occupied by Recruit/ })
    } else {
      const actorPosition = before.snapshot.tactical.placements.find(
        (unit) => unit.combatantId === beforeActor.id,
      )!.position
      const emptyAdjacent = before.snapshot.tactical.tiles.find(
        (tile) =>
          Math.abs(tile.position.x - actorPosition.x) +
            Math.abs(tile.position.y - actorPosition.y) ===
            1 &&
          !before.snapshot.tactical.placements.some(
            (unit) => unit.position.x === tile.position.x && unit.position.y === tile.position.y,
          ) &&
          tile.elevation ===
            before.snapshot.tactical.tiles.find(
              (candidate) =>
                candidate.position.x === actorPosition.x &&
                candidate.position.y === actorPosition.y,
            )!.elevation,
      )
      expect(emptyAdjacent).toBeTruthy()
      target = board.getByRole('button', {
        name: new RegExp(
          `^Tile ${emptyAdjacent!.position.x + 1}, ${emptyAdjacent!.position.y + 1};`,
        ),
      })
    }
    await expect(target).toBeVisible()
    const committed = page.waitForResponse('**/api/battles/*/intents')
    await target.click()
    const response = await committed
    const body = await response.json()
    expect(response.ok(), JSON.stringify(body)).toBe(true)
    const intent = response.request().postDataJSON().intent
    expect(intent).toMatchObject({
      kind: 'action',
      actionId: supportActionId,
      behaviorId: 'use',
      manualModifiers: [],
    })
    expect(commits).toBe(1)
    const after = body.battle as BattleSessionView
    expect(after.battleVersion).toBe(before.battleVersion + 1)
    const afterActor = after.snapshot.tactical.battle.combatants.find(
      (unit) => unit.id === beforeActor.id,
    )!
    expect(
      afterActor.temporaryResources.find((resource) => resource.key === 'pv1f.action-economy')!
        .current,
    ).toBe(100 - cost)
    expect(afterActor.mp).toBe(beforeActor.mp - (supportActionId === 'basic.invocation' ? 10 : 0))
    expect(afterActor.hp).toBe(beforeActor.hp)
    if (supportActionId === 'basic.fleetstep') {
      expect(intent.target).toEqual({ kind: 'self' })
      expect(intent.movementPath.length).toBeGreaterThan(1)
      expect(
        after.snapshot.tactical.placements.find((unit) => unit.combatantId === beforeActor.id)!
          .position,
      ).toEqual(intent.movementPath.at(-1))
      expect(after.snapshot.tactical.battle.currentTurn!.movementSpent).toBe(
        before.snapshot.tactical.battle.currentTurn!.movementSpent,
      )
    } else if (supportActionId === 'basic.invocation') {
      expect(intent.target.kind).toBe('tile')
      expect(after.snapshot.effectState?.summons).toHaveLength(
        (before.snapshot.effectState?.summons?.length ?? 0) + 1,
      )
      expect(after.snapshot.effectState?.summons?.at(-1)?.profile.name).toBe('Vesper')
    } else {
      const enemy = before.snapshot.tactical.battle.combatants.find(
        (unit) => unit.teamId === 'opponents',
      )!
      expect(intent.target).toEqual({ kind: 'unit', combatantId: enemy.id })
      expect(
        after.snapshot.tactical.battle.combatants.find((unit) => unit.id === enemy.id)!.hp,
      ).toBeLessThanOrEqual(enemy.hp)
      expect(after.snapshot.effectState?.summons).toEqual(before.snapshot.effectState?.summons)
    }
    await expect(slot).toBeDisabled()
    await expect(slot).toHaveAccessibleName(
      `${label}, ${costLabel}, Cooldown: ${cooldown} ${cooldown === 1 ? 'turn' : 'turns'} remaining`,
    )
    await page.reload()
    await expect(slot).toBeDisabled()
    const cooldownBefore = await readBattle(page)
    const beforeBlockedCommands = commandRequests.length
    await page.mouse.move(0, 0)
    await root.focus()
    await page.keyboard.press('KeyG')
    await page.keyboard.press('KeyG')
    expect(commits).toBe(1)
    expect(commandRequests).toHaveLength(beforeBlockedCommands)
    const cooldownAfter = await readBattle(page)
    expect(cooldownAfter.battleVersion).toBe(cooldownBefore.battleVersion)
    expect(cooldownAfter.snapshot).toEqual(cooldownBefore.snapshot)
  })
}

test('PvP pins independent HP/MP Support Actions into the shared slot 3', async ({
  browser,
  baseURL,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'One shared PvP keyboard proof')
  test.slow()
  const hostContext = await browser.newContext({ baseURL })
  const guestContext = await browser.newContext({ baseURL })
  const host = await hostContext.newPage()
  const guest = await guestContext.newPage()
  let closed: PromiseSettledResult<void>[] = []
  try {
    const hostCharacter = await provisionSupport(host, 'basic.recover.mp')
    const guestCharacter = await provisionSupport(guest, 'basic.recover')
    await host.goto('/game/battle')
    await host.getByRole('button', { name: 'PVP', exact: true }).click()
    await host.getByRole('button', { name: 'Create Lobby', exact: true }).click()
    await host.getByRole('button', { name: 'Create Battle Lobby' }).click()
    const hostDialog = host.getByRole('dialog', { name: 'The arena is waiting.' })
    const lobbyKey = (
      await hostDialog
        .locator('button')
        .filter({ hasText: 'Lobby Key' })
        .locator('strong')
        .textContent()
    )?.trim()
    expect(lobbyKey).toMatch(/^AVL-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    await guest.goto(`/game/battle?join=${encodeURIComponent(lobbyKey!)}`)
    const guestDialog = guest.getByRole('dialog', { name: 'The arena is waiting.' })
    await guestDialog.getByRole('button', { name: 'Mark Ready' }).click()
    await hostDialog.getByRole('button', { name: 'Mark Ready' }).click()
    await expect(host).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/, { timeout: 20_000 })
    await expect(guest).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/, { timeout: 20_000 })
    await expect(host.locator('[data-battle-command="guard"]')).toHaveAccessibleName(
      'MP Recovery, 50 AP',
    )
    await expect(guest.locator('[data-battle-command="guard"]')).toHaveAccessibleName(
      'HP Recovery, 50 AP',
    )
    await lowerResources(host, hostCharacter.characterId)
    await lowerResources(guest, guestCharacter.characterId)
    await host.reload()
    const hostStarts =
      (await host.locator('main[data-unified-battle]').getAttribute('data-local-turn')) === 'true'
    const actorPage = hostStarts ? host : guest
    const actionId = hostStarts ? 'basic.recover.mp' : 'basic.recover'
    const actorRoot = actorPage.locator('main[data-unified-battle]')
    await expect(
      actorRoot.locator('[data-command-card="guard"] [data-battle-command-hotkey]'),
    ).toHaveText('G')
    await actorPage.mouse.move(0, 0)
    await actorRoot.focus()
    const ready = actorPage.waitForResponse('**/api/battles/*/preview')
    await actorPage.keyboard.press('KeyG')
    expect((await (await ready).json()).battlePreview.preview).toMatchObject({
      legal: true,
      actionId,
    })
    await expectSupportSelectionFill(actorPage, actionId)
    const committed = actorPage.waitForResponse('**/api/battles/*/commit', { timeout: 10_000 })
    await actorPage.keyboard.press('KeyG')
    const response = await committed
    expect(response.ok()).toBe(true)
    expect(response.request().postDataJSON().intent.actionId).toBe(actionId)
    await expect(
      actorRoot.getByRole('progressbar', { name: 'Action Economy remaining' }),
    ).toHaveAttribute('aria-valuenow', '50')
  } finally {
    closed = await Promise.allSettled([hostContext.close(), guestContext.close()])
  }
  for (const result of closed) {
    if (result.status === 'rejected') throw result.reason
  }
})

test('a Support Action preview arriving while a reading panel is open cannot commit', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'mobile-chromium', 'Physical keyboard contract')
  test.slow()
  const { characterId } = await provisionSupport(page, 'basic.recover.mp')
  const root = await enterAi(page)
  const before = await lowerResources(page, characterId)
  await expect(root.locator('[data-command-card="guard"] [data-battle-command-hotkey]')).toHaveText(
    'G',
  )
  let commits = 0
  let previews = 0
  page.on('request', (request) => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/preview'))
      previews++
    if (request.method() === 'POST' && /\/(intents|commit)$/.test(new URL(request.url()).pathname))
      commits++
  })
  let releasePreview!: () => void
  const hold = new Promise<void>((resolve) => {
    releasePreview = resolve
  })
  const handlers: Promise<void>[] = []
  await page.route('**/api/battles/*/preview', async (route) => {
    let settle!: () => void
    handlers.push(
      new Promise<void>((resolve) => {
        settle = resolve
      }),
    )
    try {
      const response = await route.fetch().catch(() => null)
      await hold
      if (response) await route.fulfill({ response }).catch(() => undefined)
    } finally {
      settle()
    }
  })
  await page.mouse.move(0, 0)
  await root.focus()
  const firstPreview = page.waitForRequest('**/api/battles/*/preview')
  await page.keyboard.press('KeyG')
  await firstPreview
  await expect(root.locator('[data-battle-command="guard"]')).toHaveAttribute('data-active', 'true')
  await openBattleInfoMenu(page, 'About MP Recovery')
  await root.getByRole('button', { name: 'About MP Recovery', exact: true }).click()
  await expect(page.locator('[data-battle-info-panel]')).toBeVisible()
  await page.keyboard.press('KeyG')
  expect(previews).toBe(1)
  expect(commits).toBe(0)
  releasePreview()
  await Promise.all(handlers)
  await expect(root.locator('[data-battle-command="guard"]')).toBeEnabled()
  await expect(root.getByRole('progressbar', { name: 'Action Economy remaining' })).toHaveAttribute(
    'aria-valuenow',
    '100',
  )
  expect(previews).toBe(1)
  expect(commits).toBe(0)
  const after = await readBattle(page)
  expect(after.battleVersion).toBe(before.battleVersion)
  expect(after.snapshot.tactical.battle.combatants).toEqual(
    before.snapshot.tactical.battle.combatants,
  )
})
