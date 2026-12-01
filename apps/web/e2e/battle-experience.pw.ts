import { expect, test } from '@playwright/test'
import {
  PV1F_ACTION_ECONOMY_RESOURCE_KEY,
  pv1fMovementModifiers,
} from '@aurevane/game-core/combat/pv1f-action-economy'
import { movementApCostForTile } from '@aurevane/game-core/combat/pv1f-skills'
import type { GridPosition } from '@aurevane/game-core/combat/board'
import type { BattleSessionView } from '../src/server/battle/battle-session-service'

import { createAccountAndEnterCharacter } from './pv1f-test-helpers'
import { commitGesture } from './refined-battle-helpers'
import { expectRecordedBattleRound } from './battle-round-badge-helpers'
import { expectBasicAttackPotentialRange } from './battle-target-range-helpers'

function uniqueCharacterName(): string {
  const letters = Date.now()
    .toString()
    .split('')
    .map((digit) => String.fromCharCode(65 + Number(digit)))
    .join('')
  return `Wayfarer ${letters}`
}

test('resolves Guided Fundamentals through authoritative battle criteria', async ({
  page,
}, testInfo) => {
  test.slow()

  const projectSlug = testInfo.project.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()
  const email = `p26-${projectSlug}-${Date.now()}@example.com`
  const password = 'P26-browser-battle-2026!'
  const characterName = uniqueCharacterName()

  await createAccountAndEnterCharacter({ page, email, password, characterName })

  const battleHallLink = page
    .getByRole('navigation', { name: 'Primary game navigation', exact: true })
    .getByRole('link', { name: /Arena/ })
  await battleHallLink.focus()
  await expect(battleHallLink).toBeFocused()
  await battleHallLink.press('Enter')

  await expect(page).toHaveURL(/\/game\/battle$/)
  await expect(page.getByRole('navigation', { name: 'AI arenas', exact: true })).toBeVisible()
  expect(await hasHorizontalOverflow(page)).toBe(false)

  await page.getByLabel('Battle mode').selectOption('recruit-sparring')
  await page.getByRole('button', { name: 'Enter Battle' }).click()
  await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)

  const fullBattlefield = page.getByRole('region', { name: 'Tactical battlefield' })
  await expect(fullBattlefield).toBeVisible()
  await expect(page.getByRole('button', { name: /^Tile / })).toHaveCount(63)
  await expect(fullBattlefield.locator('[data-board-auto-fit="9x7"]')).toHaveCount(1)
  await expectBattlefieldContained(page)

  const standardCriteriaButton = page.getByRole('button', { name: /Victory conditions/i })
  await expect(standardCriteriaButton).toBeVisible()
  await standardCriteriaButton.click()
  const standardWinDialog = page.getByRole('dialog', { name: /Victory conditions/i })
  await expect(standardWinDialog).toBeVisible()
  await expect(standardWinDialog).toContainText('Defeat all opposing combatants')
  await standardWinDialog.getByRole('button', { name: 'Return to battle' }).click()

  // Initial initiative can select the Recruit. Wait for its committed response before
  // submitting a versioned surrender; a stale-version rejection must remain authoritative.
  const standardBattle = page.locator('main[data-unified-battle="true"]')
  await expect(standardBattle).toHaveAttribute('data-local-turn', 'true')
  await expect(standardBattle).not.toHaveAttribute('aria-busy', 'true')
  await page.getByRole('button', { name: 'Surrender', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Surrender this battle?' })).toBeVisible()
  const surrendered = page.waitForResponse(
    (response) => response.url().endsWith('/surrender') && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Confirm Surrender' }).click()
  expect((await surrendered).status()).toBe(200)
  await expect(page.getByTestId('battle-result-overlay')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Defeat' })).toBeVisible()
  await page.getByRole('button', { name: 'Return to Battle Hall' }).click()
  await expect(page).toHaveURL(/\/game\/battle$/)
  await expect(page.getByRole('navigation', { name: 'AI arenas', exact: true })).toBeVisible()

  await page.getByLabel('Battle mode').selectOption('guided-fundamentals')
  await page.getByRole('button', { name: 'Enter Battle' }).click()
  await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)

  const battlefield = page.getByRole('region', { name: 'Tactical battlefield' })
  const commandDeck = page.getByRole('region', { name: 'Command Deck' })
  const commandContext = page.locator('[data-battle-preview-strip]')
  const inspectButton = commandDeck.getByRole('button', { name: /^Inspect,/ })
  const moveButton = commandDeck.getByRole('button', { name: /^Move,/ })
  const attackButton = commandDeck.locator('button[data-battle-command="attack"]')
  const recoveryButton = commandDeck.locator('button[data-battle-command="guard"]')
  const finishButton = commandDeck.getByRole('button', { name: /^End Turn,/ })
  const facingPad = commandContext.getByRole('group', { name: 'Choose final facing', exact: true })
  const criteriaButton = page.getByRole('button', { name: /Victory conditions/i })
  const apRemaining = page.getByRole('progressbar', { name: 'Action Economy remaining' })

  await expect(
    page.getByRole('dialog', { name: 'Complete the tactical fundamentals' }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Continue training' }).click()
  await expect(
    page.getByRole('dialog', { name: 'Complete the tactical fundamentals' }),
  ).toHaveCount(0)
  const initialRound = await expectRecordedBattleRound(page)

  await expect(battlefield).toBeVisible()
  await expect(commandDeck).toBeVisible()
  await expect(criteriaButton).toBeVisible()
  await expect(page.getByRole('button', { name: /^Tile / })).toHaveCount(63)
  await expect(apRemaining).toHaveAttribute('aria-valuenow', '100')
  await expect(commandContext).toContainText('Your turn')
  await expect(commandContext).toHaveAttribute('data-battle-turn-state', 'yours')
  await expect(page.getByText(/100 AP/).first()).toBeVisible()
  const fittedBoard = battlefield.locator('[data-board-auto-fit="9x7"]')
  await expect(fittedBoard).toHaveCount(1)
  await expectBattlefieldContained(page)

  await expect(page.getByRole('button', { name: /^Chat/ })).toHaveCount(0)

  if (testInfo.project.name === 'mobile-chromium') {
    const playerTile = page.getByRole('button', {
      name: new RegExp(`occupied by ${characterName}`),
    })
    const recruitTile = page.getByRole('button', { name: /occupied by Recruit/ })
    const combatantDialog = page.getByRole('dialog', { name: `${characterName} battle details` })
    await playerTile.click()
    await expect(combatantDialog).toHaveCount(0)
    await inspectButton.click()
    await playerTile.click()
    await page
      .locator('[data-battle-combatant-card="local"]')
      .getByRole('button', { name: `Inspect ${characterName}`, exact: true })
      .click()
    await expect(combatantDialog).toBeVisible()
    await expect(combatantDialog.getByText('Initiative', { exact: true })).toBeVisible()
    await page.mouse.click(1, 1)
    await expect(combatantDialog).toHaveCount(0)
    await expect(playerTile).toBeVisible()
    await expect(recruitTile).toBeVisible()
    await expect(page.locator('[data-battle-combatant-card="selected"]')).toContainText('Recruit')
  } else {
    await inspectButton.click()
    const playerRail = page.locator('[data-battle-combatant-card="local"]')
    const recruitRail = page.locator('[data-battle-combatant-card="selected"]')
    const playerRailButton = playerRail.getByRole('button', {
      name: `Inspect ${characterName}`,
      exact: true,
    })
    await playerRailButton.click()
    const combatantDialog = page.getByRole('dialog', { name: `${characterName} battle details` })
    await expect(combatantDialog).toBeVisible()
    await expect(combatantDialog.getByText('Initiative', { exact: true })).toBeVisible()
    await expect(combatantDialog.getByText('AP', { exact: true })).toHaveCount(0)
    await page.mouse.click(1, 1)
    await expect(combatantDialog).toHaveCount(0)
    await expect(playerRail.getByText(characterName, { exact: true })).toBeVisible()
    await expect(recruitRail.getByText('Recruit', { exact: true })).toBeVisible()
    const playerTokenName = page
      .getByRole('button', { name: new RegExp(`occupied by ${characterName}`) })
      .locator(':scope > span:last-child > strong')
    const recruitTokenName = page
      .getByRole('button', { name: /occupied by Recruit/ })
      .locator(':scope > span:last-child > strong')
    await expect(playerTokenName).toBeHidden()
    await expect(recruitTokenName).toBeHidden()
  }
  await expectBattlefieldReadable(page)
  expect(await hasHorizontalOverflow(page)).toBe(false)

  await moveButton.click()
  await expect(commandContext).toContainText('Move')

  // Full AP is not permission to move past the character's server-owned Movement allowance.
  await page.getByRole('button', { name: /Tile 4, 2; open-ground; elevation 0/ }).click()
  await expect(commandContext).toContainText(
    'Choose a highlighted destination within your remaining Movement and AP.',
  )
  await expect(apRemaining).toHaveAttribute('aria-valuenow', '100')

  const fullMovement = await chooseReachableTowardRecruit(page, battlefield)
  expect(fullMovement.response.request().postDataJSON().intent.path).toEqual([
    { x: 1, y: 3 },
    { x: 2, y: 3 },
    { x: 3, y: 3 },
  ])
  // Open ground costs 20 AP; the entered rough tile costs 40 AP.
  expect(fullMovement.actionEconomyCost).toBe(60)
  await expect(apRemaining).toHaveAttribute('aria-valuenow', '40')
  await expect(battlefield.getByText('0', { exact: true })).toHaveCount(0)
  await expect(battlefield.locator('[data-path-index]')).toHaveCount(0)
  await expect(moveButton).toHaveAttribute('data-battle-active', 'true')

  await expect(criteriaButton).toHaveAttribute('data-new-progress', 'true')
  await expect(
    page.getByRole('dialog', { name: 'Complete the tactical fundamentals' }),
  ).toHaveCount(0)
  await openCriteriaAndClose(page, '1/4 complete')
  await expect(criteriaButton).not.toHaveAttribute('data-new-progress', 'true')

  await expect(facingPad).toBeHidden()
  await finishCurrentTurn(finishButton, testInfo.project.name)

  await expect(apRemaining).toHaveAttribute('aria-valuenow', '100', { timeout: 15_000 })
  await expect(commandContext).toContainText('Your turn', { timeout: 15_000 })
  await expect(commandContext).toHaveAttribute('data-battle-turn-state', 'yours')
  await expect(facingPad).toBeHidden()
  await expect(criteriaButton).toHaveAttribute('data-new-progress', 'true')
  await expect(
    page.getByRole('dialog', { name: 'Complete the tactical fundamentals' }),
  ).toHaveCount(0)
  expect(await expectRecordedBattleRound(page)).toBeGreaterThan(initialRound)

  // Guided Fundamentals uses the full 9x7 Duel Yard. Traverse a second movement turn toward
  // the Recruit before completing Recovery/Attack so the lesson remains deterministic at medium scale.
  await moveButton.click()
  const nextFullMovement = await chooseReachableTowardRecruit(page, battlefield)
  const nextPathLength = nextFullMovement.response.request().postDataJSON().intent.path.length
  expect(nextPathLength).toBeGreaterThanOrEqual(2)
  expect(nextPathLength).toBeLessThanOrEqual(3)
  await expect(apRemaining).toHaveAttribute(
    'aria-valuenow',
    String(100 - nextFullMovement.actionEconomyCost),
  )
  await finishCurrentTurn(finishButton, testInfo.project.name)
  await expect(apRemaining).toHaveAttribute('aria-valuenow', '100', { timeout: 15_000 })
  await expect(commandContext).toContainText('Your turn', { timeout: 15_000 })
  await expect(commandContext).toHaveAttribute('data-battle-turn-state', 'yours')

  const battleId = new URL(page.url()).pathname.split('/').at(-1)!
  const beforeRecoveryResponse = await page.request.get(`/api/battles/${battleId}`)
  expect(beforeRecoveryResponse.ok()).toBe(true)
  const beforeRecovery = (await beforeRecoveryResponse.json()).battle as BattleSessionView
  expect(beforeRecovery.snapshot.supportActionPolicyVersion).toBe(1)
  const recoveringActor = beforeRecovery.snapshot.tactical.battle.combatants.find(
    (unit) => unit.id === beforeRecovery.snapshot.tactical.battle.currentTurn!.combatantId,
  )!
  expect(recoveringActor.hp).toBeGreaterThan(0)
  expect(recoveringActor.hp).toBeLessThan(recoveringActor.maxHp)

  if (testInfo.project.name === 'mobile-chromium') {
    // End Turn leaves the earlier row clipped by the sticky economy header.
    // Expose the full Recovery control before one native tap, rather than touching its clipped edge.
    await recoveryButton.evaluate((button) =>
      button.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' }),
    )
    await expect
      .poll(() =>
        recoveryButton.evaluate((button) => {
          const rect = button.getBoundingClientRect()
          const header = document.querySelector('[data-unified-battle-header="true"]')!
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)
          return Boolean(
            rect.top >= header.getBoundingClientRect().bottom &&
            rect.bottom <= window.innerHeight &&
            hit &&
            button.contains(hit),
          )
        }),
      )
      .toBe(true)
    await recoveryButton.tap()
  } else {
    await recoveryButton.click()
  }
  await expect(commandContext).toContainText('HP Recovery')
  await expect(battlefield.locator('button[data-target="friendly"]')).toHaveCount(1)
  const recoveryCommit = await commitGesture(
    page,
    page.getByRole('button', { name: new RegExp(`occupied by ${characterName}`) }),
  )
  const recoveryRequest = recoveryCommit.request().postDataJSON()
  expect(recoveryRequest.intent).toMatchObject({ kind: 'action', actionId: 'basic.recover' })
  const recoveredBattle = (await recoveryCommit.json()).battle as BattleSessionView
  expect(recoveredBattle.battleVersion).toBe(recoveryRequest.expectedBattleVersion + 1)
  expect(
    recoveredBattle.snapshot.tactical.battle.combatants.find(
      (unit) => unit.id === recoveringActor.id,
    )?.hp,
  ).toBeGreaterThan(recoveringActor.hp)
  await expect(apRemaining).toHaveAttribute('aria-valuenow', '50', { timeout: 10_000 })
  await expect(recoveryButton).toBeDisabled()
  await expect(recoveryButton).toHaveAccessibleName(
    'HP Recovery, 50 AP, Cooldown: 2 turns remaining',
  )
  await expect(recoveryButton).not.toHaveAttribute('data-battle-active', 'true')
  await expect(recoveryButton).not.toHaveAttribute('data-active', 'true')
  await expect(
    commandDeck.locator('[data-command-card="guard"] [data-battle-cooldown-countdown]'),
  ).toHaveText('2')
  await expect(criteriaButton).toHaveAttribute('data-new-progress', 'true')
  await openCriteriaAndClose(page, '3/4 complete')

  // The mobile Chronicle is a permanent action strip, not the removed footer toggle.
  // Validate its real action popup; desktop retains the full inline text reader.
  const mobileChronicle = page.locator('[data-battle-mobile-chronicle-strip]')
  const apBeforeDetails = await apRemaining.getAttribute('aria-valuenow')
  if (await mobileChronicle.isVisible()) {
    const strip = mobileChronicle.locator('[data-battle-action-strip]')
    await expect(strip).toBeVisible()
    await expect(page.locator('[data-battle-mobile-chronicle-toggle]')).toHaveCount(0)
    const recoveryAction = strip
      .getByRole('button', { name: /HP Recovery.*Show Chronicle details/i })
      .last()
    await expect(recoveryAction).toBeVisible()
    await recoveryAction.click()
    const details = page.getByRole('region', { name: /Chronicle action:/i })
    await expect(details).toBeVisible()
    await expect(details).toContainText(characterName)
    await expect(details).toContainText('HP Recovery')
    await expect(details).not.toContainText('moved')
    await expect(details).not.toContainText('rollBasisPoints')
    await expect(page.locator('dialog[data-battle-action-details]')).toHaveCount(0)
    await details.getByRole('button', { name: 'Close Chronicle action' }).focus()
    await page.keyboard.press('KeyW')
    await expect(apRemaining).toHaveAttribute('aria-valuenow', apBeforeDetails!)
    await page.keyboard.press('Escape')
    await expect(details).toHaveCount(0)
    await expect(recoveryAction).toHaveAttribute('aria-expanded', 'false')
  } else {
    const inlineLog = page.locator('[data-battle-inline-log]')
    const battleLog = inlineLog.getByRole('region', { name: 'Battle chronicle', exact: true })
    await expect(battleLog).toBeVisible()
    await expect(page.locator('dialog[data-battle-action-details]')).toHaveCount(0)
    await expect(battleLog).toContainText(characterName)
    await expect(battleLog).toContainText('HP Recovery')
    await expect(battleLog).not.toContainText('moved')
    await expect(battleLog).not.toContainText('rollBasisPoints')
    await expect(inlineLog.locator(':scope > header')).toHaveCount(0)
    await expect(inlineLog.getByRole('button', { name: /Switch to/ })).toHaveCount(0)
    await battleLog.focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('KeyW')
    await expect(apRemaining).toHaveAttribute('aria-valuenow', apBeforeDetails!)
    await expect(battleLog).toBeVisible()
  }

  // Missing informational forecasts must not hide eligible targets or gate a deliberate cast.
  await page.route('**/api/battles/*/preview', (route) => route.abort())
  await attackButton.click()
  if ((await battlefield.locator('button[data-target="enemy"]').count()) === 0) {
    await moveButton.click()
    await chooseReachableTowardRecruit(page, battlefield, true)
    await attackButton.click()
  }

  const recruitTarget = page.getByRole('button', { name: /occupied by Recruit/ })
  await expect(battlefield.locator('button[data-target="enemy"]')).toHaveCount(1)
  await expect(recruitTarget).toHaveAttribute('data-target', 'enemy')
  await expectBasicAttackPotentialRange(page)
  expect(
    await battlefield.locator('[data-attack-path]:not([data-target="enemy"])').count(),
  ).toBeGreaterThan(0)
  const attackCommit = await commitGesture(page, recruitTarget)
  expect(attackCommit.request().postDataJSON().intent.actionId).toBe('basic.attack.unarmed.basic')

  const result = page.getByTestId('battle-result-overlay')
  await expect(result).toBeVisible({ timeout: 15_000 })
  await expect(result).toContainText('Training Complete')
  await expect(result).toContainText('Guided Fundamentals')
  await expect(result).toContainText('no Character XP, Mastery, loot, Crowns, PvP rating')
  expect(await hasHorizontalOverflow(page)).toBe(false)
})

async function chooseReachableTowardRecruit(
  page: import('@playwright/test').Page,
  battlefield: ReturnType<import('@playwright/test').Page['locator']>,
  adjacentOnly = false,
): Promise<{ response: import('@playwright/test').Response; actionEconomyCost: number }> {
  const reachable = battlefield.locator('button[data-reachable]')
  await expect.poll(() => reachable.count()).toBeGreaterThan(0)

  const targetLabel = await reachable.evaluateAll((tiles, requireAdjacent) => {
    const parse = (label: string | null): { x: number; y: number } | null => {
      const match = label?.match(/^Tile\s+(\d+),\s*(\d+)/i)
      return match ? { x: Number(match[1]), y: Number(match[2]) } : null
    }
    const board = tiles[0]?.closest('[data-board-auto-fit]')
    const recruit = board?.querySelector<HTMLButtonElement>(
      'button[aria-label*="occupied by Recruit"]',
    )
    const recruitPosition = parse(recruit?.getAttribute('aria-label') ?? null)
    if (!recruitPosition) return null

    const candidates = tiles
      .map((tile) => {
        const element = tile as HTMLButtonElement
        const position = parse(element.getAttribute('aria-label'))
        if (!position) return null
        return {
          label: element.getAttribute('aria-label'),
          distance:
            Math.abs(position.x - recruitPosition.x) + Math.abs(position.y - recruitPosition.y),
          open: element.dataset.terrain === 'open',
        }
      })
      .filter((candidate): candidate is { label: string; distance: number; open: boolean } =>
        Boolean(candidate?.label),
      )
      .filter((candidate) => !requireAdjacent || candidate.distance === 1)
      .sort(
        (left, right) => left.distance - right.distance || Number(right.open) - Number(left.open),
      )

    return candidates[0]?.label ?? null
  }, adjacentOnly)

  expect(targetLabel).not.toBeNull()
  const sessionId = new URL(page.url()).pathname.split('/').at(-1)
  const beforeResponse = await page.request.get(`/api/battles/${sessionId}`)
  expect(beforeResponse.ok()).toBe(true)
  const before = (await beforeResponse.json()) as { battle: BattleSessionView }
  const tactical = before.battle.snapshot.tactical
  const turn = tactical.battle.currentTurn!
  const actor = tactical.battle.combatants.find((unit) => unit.id === turn.combatantId)!
  const economyBefore = actor.temporaryResources.find(
    (resource) => resource.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY,
  )!.current
  const placement = tactical.placements.find((unit) => unit.combatantId === actor.id)!
  const profile = tactical.movementProfiles.find(
    (candidate) => candidate.id === placement.movementProfileId,
  )!
  const modifiers = pv1fMovementModifiers(before.battle.snapshot)
  expect(modifiers.blocked).toBe(false)
  const result = await commitGesture(
    page,
    battlefield.getByRole('button', { name: targetLabel!, exact: true }),
  )
  const request = result.request().postDataJSON() as {
    expectedBattleVersion: number
    intent: { kind: 'move'; path: GridPosition[] }
  }
  expect(request.intent.kind).toBe('move')
  expect(request.expectedBattleVersion).toBe(before.battle.battleVersion)
  expect(request.intent.path[0]).toEqual(placement.position)
  expect(request.intent.path.length - 1).toBeLessThanOrEqual(turn.movementRemaining)
  const actionEconomyCost = request.intent.path.slice(1).reduce((sum, position) => {
    const tile = tactical.tiles.find(
      (candidate) => candidate.position.x === position.x && candidate.position.y === position.y,
    )!
    const override = profile.terrainCostOverrides.find(
      (candidate) => candidate.terrainId === tile.terrainId,
    )
    const traversal = override
      ? override.traversalCost
      : tactical.terrains.find((candidate) => candidate.id === tile.terrainId)!.traversalCost
    expect(traversal).not.toBeNull()
    return sum + movementApCostForTile(traversal!, modifiers.additionalApAt(position))
  }, 0)
  expect(actionEconomyCost).toBeGreaterThan(0)
  const expectedAp = economyBefore - actionEconomyCost
  expect(expectedAp).toBeGreaterThanOrEqual(0)
  const after = (await result.json()) as { battle: BattleSessionView }
  expect(after.battle.battleVersion).toBe(request.expectedBattleVersion + 1)
  const actorAfter = after.battle.snapshot.tactical.battle.combatants.find(
    (unit) => unit.id === actor.id,
  )!
  expect(
    actorAfter.temporaryResources.find(
      (resource) => resource.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY,
    )?.current,
  ).toBe(expectedAp)
  await expect(page.getByRole('progressbar', { name: 'Action Economy remaining' })).toHaveAttribute(
    'aria-valuenow',
    String(expectedAp),
  )
  // Wait for the accepted destination before reading the next command's targets.
  await expect(
    battlefield.getByRole('button', {
      name: new RegExp(`^${targetLabel!.split(';')[0]};.*occupied by Wayfarer`),
    }),
  ).toBeVisible()
  return { response: result, actionEconomyCost }
}

async function finishCurrentTurn(
  finishButton: ReturnType<import('@playwright/test').Page['locator']>,
  projectName: string,
): Promise<void> {
  await expect(finishButton).toHaveAccessibleName(/Choose facing/)
  if (projectName === 'mobile-chromium') {
    await finishButton.tap()
    await new Promise((resolve) => setTimeout(resolve, 80))
    await finishButton.tap()
  } else {
    await finishButton.click()
    await finishButton.press('KeyD')
  }
}

async function openCriteriaAndClose(
  page: import('@playwright/test').Page,
  expectedProgress: string,
): Promise<void> {
  await page.getByRole('button', { name: /Victory conditions/i }).click()
  const dialog = page.getByRole('dialog', { name: 'Complete the tactical fundamentals' })
  await expect(dialog).toBeVisible({ timeout: 4_000 })
  await expect(dialog).toContainText(expectedProgress)
  await dialog.getByRole('button', { name: 'Continue training' }).click()
}

async function expectBattlefieldReadable(page: import('@playwright/test').Page): Promise<void> {
  const battlefield = page.getByRole('region', { name: 'Tactical battlefield' })
  const box = await battlefield.boundingBox()
  expect(box).not.toBeNull()
  if (!box) return
  expect(box.width).toBeGreaterThan(280)
  expect(box.height).toBeGreaterThan(180)
  await expect(page.getByRole('button', { name: /^Tile / }).first()).toBeVisible()
}

async function expectBattlefieldContained(page: import('@playwright/test').Page): Promise<void> {
  const bounds = await page.evaluate(() => {
    const board = document.querySelector<HTMLElement>('#battlefield [data-board-auto-fit]')
    const viewport = board?.parentElement
    if (!board || !viewport) return null
    const boardRect = board.getBoundingClientRect()
    const viewportRect = viewport.getBoundingClientRect()
    return {
      scrollable: innerWidth <= 820 && getComputedStyle(viewport).overflowX === 'auto',
      board: {
        left: boardRect.left,
        top: boardRect.top,
        right: boardRect.right,
        bottom: boardRect.bottom,
      },
      viewport: {
        left: viewportRect.left,
        top: viewportRect.top,
        right: viewportRect.right,
        bottom: viewportRect.bottom,
      },
    }
  })

  expect(bounds).not.toBeNull()
  if (!bounds) return
  expect(bounds.board.left).toBeGreaterThanOrEqual(bounds.viewport.left - 1)
  expect(bounds.board.top).toBeGreaterThanOrEqual(bounds.viewport.top - 1)
  if (bounds.scrollable) {
    // Phone arenas retain their tile scale in an intentional horizontal pan region.
    const tiles = page.locator('#battlefield [data-board-auto-fit] > button')
    for (const tile of [tiles.last(), tiles.first()]) {
      await tile.scrollIntoViewIfNeeded()
      const visible = await tile.evaluate((element) => {
        const rect = element.getBoundingClientRect()
        const clip = element.parentElement!.parentElement!.getBoundingClientRect()
        return rect.left >= clip.left - 1 && rect.right <= clip.right + 1
      })
      expect(visible).toBe(true)
    }
  } else expect(bounds.board.right).toBeLessThanOrEqual(bounds.viewport.right + 1)
  expect(bounds.board.bottom).toBeLessThanOrEqual(bounds.viewport.bottom + 1)
}

async function hasHorizontalOverflow(page: import('@playwright/test').Page): Promise<boolean> {
  return page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
  )
}
