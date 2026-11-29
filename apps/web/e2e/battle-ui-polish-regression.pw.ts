import { expect, test, type Page, type Locator } from '@playwright/test'

import { provisionAccountAndEnterCharacter } from './pv1f-test-helpers'
import { BATTLE_MOBILE_LAYOUT_QUERY } from '../src/components/battle/battle-responsive-layout'
import {
  COMPACT_TERRACE_WIDTH_FRACTION,
  TERRACE_HEIGHT_FRACTION,
  TERRACE_WIDTH_FRACTION,
} from './battle-terrace-layout-helpers'

function uniqueIdentity(prefix: string): { email: string; characterName: string } {
  const seed = `${Date.now()}${Math.floor(Math.random() * 100_000)}`
  const suffix = seed
    .slice(-7)
    .split('')
    .map((digit) => String.fromCharCode(65 + Number(digit)))
    .join('')
  return {
    email: `${prefix}.${seed}@example.com`,
    characterName: `${prefix} ${suffix}`,
  }
}

async function expectSurrenderActionsInline(page: Page, dialogName = 'Surrender this battle?') {
  const dialog = page.getByRole('dialog', { name: dialogName })
  await expect(dialog).toBeVisible()
  const stay = dialog.getByRole('button', { name: /Stay in Battle/i })
  const confirm = dialog.getByRole('button', { name: /Confirm Surrender/i })
  await expect(stay).toBeVisible()
  await expect(confirm).toBeVisible()

  const geometry = await dialog.evaluate((element) => {
    const buttons = [...element.querySelectorAll('button')].map((button) => {
      const style = getComputedStyle(button)
      return {
        box: button.getBoundingClientRect().toJSON(),
        font: parseFloat(style.fontSize),
        background: style.backgroundImage,
        color: style.color,
      }
    })
    return {
      box: element.getBoundingClientRect().toJSON(),
      buttons,
      width: innerWidth,
      height: innerHeight,
      bodyFont: parseFloat(getComputedStyle(element.querySelector('p')!).fontSize),
      bodyLineHeight: parseFloat(getComputedStyle(element.querySelector('p')!).lineHeight),
    }
  })
  expect(geometry.box.left).toBeGreaterThanOrEqual(0)
  expect(geometry.box.right).toBeLessThanOrEqual(geometry.width)
  expect(geometry.box.top).toBeGreaterThanOrEqual(0)
  expect(geometry.box.bottom).toBeLessThanOrEqual(geometry.height)
  expect(geometry.bodyFont).toBeGreaterThanOrEqual(16)
  expect(geometry.bodyLineHeight).toBeGreaterThanOrEqual(geometry.bodyFont * 1.4)
  expect(geometry.buttons).toHaveLength(2)
  const [stayMetrics, confirmMetrics] = geometry.buttons as [
    (typeof geometry.buttons)[number],
    (typeof geometry.buttons)[number],
  ]
  expect(
    stayMetrics.background,
    'retain and destructive actions have distinct visual treatments',
  ).not.toBe(confirmMetrics.background)
  for (const { box, font, background, color } of geometry.buttons) {
    expect(box.height).toBeGreaterThanOrEqual(44)
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(font).toBeGreaterThanOrEqual(15)
    expect(background).not.toBe('none')
    expect(color).not.toBe('rgba(0, 0, 0, 0)')
    expect(box.left).toBeGreaterThanOrEqual(geometry.box.left)
    expect(box.right).toBeLessThanOrEqual(geometry.box.right)
    expect(box.top).toBeGreaterThanOrEqual(geometry.box.top)
    expect(box.bottom).toBeLessThanOrEqual(geometry.box.bottom)
  }
  if (geometry.width > 480) {
    expect(Math.abs(stayMetrics.box.y - confirmMetrics.box.y)).toBeLessThanOrEqual(2)
    expect(stayMetrics.box.right).toBeLessThanOrEqual(confirmMetrics.box.left)
  } else {
    expect(stayMetrics.box.bottom).toBeLessThanOrEqual(confirmMetrics.box.top)
    expect(Math.abs(stayMetrics.box.width - confirmMetrics.box.width)).toBeLessThanOrEqual(1)
  }
}

async function expectOutcomePanelFits(result: Locator) {
  const panel = result.locator(':scope > section')
  await expect(panel).toBeVisible()
  const metrics = await panel.evaluate((element) => {
    const style = getComputedStyle(element)
    return {
      box: element.getBoundingClientRect().toJSON(),
      width: innerWidth,
      height: innerHeight,
      background: style.backgroundImage,
      headlineFont: parseFloat(getComputedStyle(element.querySelector('h2')!).fontSize),
      outcome: element.getAttribute('data-result'),
    }
  })
  expect(metrics.box.left).toBeGreaterThanOrEqual(0)
  expect(metrics.box.right).toBeLessThanOrEqual(metrics.width)
  expect(metrics.box.top).toBeGreaterThanOrEqual(0)
  if (metrics.width > 520) expect(metrics.box.bottom).toBeLessThanOrEqual(metrics.height)
  expect(metrics.background).toContain('linear-gradient')
  const channels = [...metrics.background.matchAll(/rgb\((\d+), (\d+), (\d+)\)/g)]
  expect(channels.length, 'result surface uses the light parchment treatment').toBeGreaterThan(0)
  expect(
    channels.some((match) => [match[1], match[2], match[3]].every((value) => Number(value) > 160)),
  ).toBe(true)
  expect(metrics.headlineFont).toBeGreaterThanOrEqual(32)
  expect(['victory', 'defeat', 'draw', 'complete']).toContain(metrics.outcome)
  const buttons = result.getByRole('button')
  expect(await buttons.count()).toBeGreaterThan(0)
  for (const button of await buttons.all()) {
    await button.scrollIntoViewIfNeeded()
    await expect(button).toBeInViewport({ ratio: 1 })
    const geometry = await button.boundingBox()
    const currentPanel = await panel.boundingBox()
    expect(geometry!.height).toBeGreaterThanOrEqual(44)
    expect(geometry!.width).toBeGreaterThanOrEqual(44)
    expect(geometry!.y).toBeGreaterThanOrEqual(Math.max(0, currentPanel!.y))
    expect(geometry!.y + geometry!.height).toBeLessThanOrEqual(
      Math.min(metrics.height, currentPanel!.y + currentPanel!.height) + 1,
    )
  }
}

async function expectCanonicalFacingIndicators(root: ReturnType<Page['locator']>) {
  const indicators = root.locator('[data-battle-facing-indicator="true"]')
  await expect.poll(() => indicators.count()).toBeGreaterThanOrEqual(2)

  const geometry = await indicators.evaluateAll((elements) =>
    elements.map((element) => {
      const indicator = element as HTMLElement
      const tile = indicator.parentElement as HTMLElement
      return {
        width: indicator.offsetWidth,
        height: indicator.offsetHeight,
        leftOffset: indicator.offsetLeft + tile.clientLeft,
        topOffset: indicator.offsetTop + tile.clientTop,
        path: indicator.querySelector('path')?.getAttribute('d') ?? '',
      }
    }),
  )

  expect(geometry.length).toBeGreaterThanOrEqual(2)
  const reference = geometry[0]!
  for (const indicator of geometry) {
    expect(Math.abs(indicator.width - reference.width)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(indicator.height - reference.height)).toBeLessThanOrEqual(0.5)
    expect(indicator.leftOffset).toBeGreaterThanOrEqual(1)
    expect(indicator.leftOffset).toBeLessThanOrEqual(5)
    expect(indicator.topOffset).toBeGreaterThanOrEqual(1)
    expect(indicator.topOffset).toBeLessThanOrEqual(5)
    expect(Math.abs(indicator.topOffset - reference.topOffset)).toBeLessThanOrEqual(0.75)
    expect(indicator.path).toBe(reference.path)
  }

  const rotations = await indicators.first().evaluate((element) => {
    const indicator = element as HTMLElement
    const tile = indicator.parentElement as HTMLElement
    const arrow = indicator.querySelector('svg')!
    const original = indicator.dataset.facing
    const directions = ['north', 'east', 'south', 'west'] as const
    const samples = directions.map((direction) => {
      indicator.dataset.facing = direction
      const { a, b, c, d } = new DOMMatrix(getComputedStyle(arrow).transform)
      return {
        width: indicator.offsetWidth,
        height: indicator.offsetHeight,
        leftOffset: indicator.offsetLeft + tile.clientLeft,
        topOffset: indicator.offsetTop + tile.clientTop,
        badgeTransform: getComputedStyle(indicator).transform,
        arrowTransform: [a, b, c, d],
      }
    })
    if (original) indicator.dataset.facing = original
    return samples
  })

  const rotationReference = rotations[0]!
  expect(rotations.map((sample) => sample.arrowTransform)).toEqual([
    [1, 0, 0, 1],
    [0, 1, -1, 0],
    [-1, 0, 0, -1],
    [0, -1, 1, 0],
  ])
  for (const sample of rotations) {
    expect(sample.badgeTransform).toBe(rotationReference.badgeTransform)
    expect(Math.abs(sample.width - rotationReference.width)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(sample.height - rotationReference.height)).toBeLessThanOrEqual(0.5)
    expect(sample.leftOffset).toBeGreaterThanOrEqual(1)
    expect(sample.leftOffset).toBeLessThanOrEqual(5)
    expect(sample.topOffset).toBeGreaterThanOrEqual(1)
    expect(sample.topOffset).toBeLessThanOrEqual(5)
    expect(Math.abs(sample.topOffset - rotationReference.topOffset)).toBeLessThanOrEqual(0.75)
  }
}

async function expectLargeBoardGeometry(root: ReturnType<Page['locator']>) {
  const board = root.locator('#battlefield [data-board-auto-fit]')
  await expect(board).toHaveAttribute('data-board-auto-fit', '15x7')
  await expect(board.locator('button[aria-label^="Tile "]')).toHaveCount(105)

  const geometry = await board.evaluate((element, mobileQuery) => {
    const tiles = Array.from(
      element.querySelectorAll<HTMLButtonElement>('button[aria-label^="Tile "]'),
    )
    const occupied = tiles.filter((tile) =>
      tile.getAttribute('aria-label')?.includes('occupied by'),
    )
    const sampleTiles = [tiles[0], tiles[Math.floor(tiles.length / 2)], tiles.at(-1)].filter(
      (tile): tile is HTMLButtonElement => Boolean(tile),
    )
    const tileRatios = sampleTiles.map((tile) => {
      const rect = tile.getBoundingClientRect()
      return rect.width / rect.height
    })
    const tokens = occupied
      .map((tile) =>
        tile.querySelector<HTMLElement>(
          ':scope > [data-battle-shared-token="true"], :scope > [data-team], :scope > span:last-child',
        ),
      )
      .filter((token): token is HTMLElement => Boolean(token))
    const tokenRatios = tokens.map((token) => {
      const tile = token.parentElement as HTMLElement
      return token.getBoundingClientRect().width / tile.getBoundingClientRect().width
    })
    const indicators = occupied
      .map((tile) =>
        tile.querySelector<HTMLElement>(':scope > [data-battle-facing-indicator="true"]'),
      )
      .filter((indicator): indicator is HTMLElement => Boolean(indicator))
      .map((indicator) => {
        return {
          width: indicator.offsetWidth,
          height: indicator.offsetHeight,
          top: getComputedStyle(indicator).top,
          left: getComputedStyle(indicator).left,
          path: indicator.querySelector('path')?.getAttribute('d') ?? '',
        }
      })
    const rect = element.getBoundingClientRect()
    return {
      terrace: element.hasAttribute('data-battle-terrace'),
      compact: matchMedia(mobileQuery).matches,
      boardRatio: rect.width / rect.height,
      fieldRatio: element.parentElement!.clientWidth / element.parentElement!.clientHeight,
      tileRatios,
      tokenRatios,
      indicators,
    }
  }, BATTLE_MOBILE_LAYOUT_QUERY)

  if (geometry.terrace) {
    const widthFraction = geometry.compact ? COMPACT_TERRACE_WIDTH_FRACTION : TERRACE_WIDTH_FRACTION
    expect(
      Math.abs(
        geometry.boardRatio - (geometry.fieldRatio * widthFraction) / TERRACE_HEIGHT_FRACTION,
      ),
    ).toBeLessThan(0.03)
    expect(geometry.tileRatios[0]!).toBeGreaterThan(geometry.tileRatios[2]!)
  } else {
    expect(Math.abs(geometry.boardRatio - 15 / 7)).toBeLessThan(0.03)
    for (const ratio of geometry.tileRatios) expect(Math.abs(ratio - 1)).toBeLessThan(0.04)
  }
  for (const ratio of geometry.tokenRatios) expect(ratio).toBeLessThanOrEqual(0.9)
  expect(geometry.indicators.length).toBeGreaterThanOrEqual(2)
  expect(new Set(geometry.indicators.map((indicator) => indicator.width.toFixed(2))).size).toBe(1)
  expect(new Set(geometry.indicators.map((indicator) => indicator.height.toFixed(2))).size).toBe(1)
  expect(new Set(geometry.indicators.map((indicator) => indicator.top)).size).toBe(1)
  expect(new Set(geometry.indicators.map((indicator) => indicator.left)).size).toBe(1)
  expect(new Set(geometry.indicators.map((indicator) => indicator.path)).size).toBe(1)
}

async function sampleGuidedBoardAcrossFinishTurn(
  page: Page,
  root: ReturnType<Page['locator']>,
  board: ReturnType<Page['locator']>,
  mobile: boolean,
) {
  const baseline = await board.boundingBox()
  expect(baseline).not.toBeNull()
  if (!baseline) return

  await board.evaluate((element) => {
    const state = window as typeof window & {
      __guidedBoardSamples?: Array<{ width: number; height: number; fit: string | undefined }>
      __stopGuidedBoardSamples?: boolean
    }
    state.__guidedBoardSamples = []
    state.__stopGuidedBoardSamples = false
    const sample = () => {
      const rect = element.getBoundingClientRect()
      state.__guidedBoardSamples?.push({
        width: rect.width,
        height: rect.height,
        fit: (element as HTMLElement).dataset.boardAutoFit,
      })
      if (!state.__stopGuidedBoardSamples) window.requestAnimationFrame(sample)
    }
    sample()
  })

  const finalTurnResponse = page.waitForResponse(
    (response) => response.request().method() === 'POST' && response.url().includes('/final-turn'),
  )
  const recruitTurnResponse = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' && response.url().includes('/recruit-turn'),
  )
  const finish = root.getByRole('button', { name: /^End Turn,/ })
  await expect(finish).toHaveAccessibleName(/Choose facing/)

  if (mobile) {
    await finish.tap()
    await page.waitForTimeout(80)
    await finish.tap()
  } else {
    await finish.click()
    await finish.press('KeyD')
  }

  await finalTurnResponse
  await recruitTurnResponse
  await expect(root).toHaveAttribute('data-local-turn', 'true', { timeout: 15_000 })

  const samples = await page.evaluate(() => {
    const state = window as typeof window & {
      __guidedBoardSamples?: Array<{ width: number; height: number; fit: string | undefined }>
      __stopGuidedBoardSamples?: boolean
    }
    state.__stopGuidedBoardSamples = true
    return state.__guidedBoardSamples ?? []
  })

  expect(samples.length).toBeGreaterThan(5)
  for (const sample of samples) {
    expect(sample.fit).toBe('9x7')
    expect(Math.abs(sample.width - baseline.width)).toBeLessThanOrEqual(1)
    expect(Math.abs(sample.height - baseline.height)).toBeLessThanOrEqual(1)
  }
}

test('uses medium Guided Fundamentals and keeps PvE surrender/results', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'laptop-chromium', 'Focused battle UI regression')
  test.slow()

  const identity = uniqueIdentity('GuidedMedium')
  await provisionAccountAndEnterCharacter({
    page,
    email: identity.email,
    password: 'AurevaneTest!42',
    characterName: identity.characterName,
  })

  await page.goto('/game/battle')
  await page.getByLabel('Battle mode').selectOption('guided-fundamentals')
  await expect(page.getByLabel('AI sparring arena').locator('option:checked')).toContainText(
    'Duel Yard · 9×7',
  )
  await expect(page.locator('#ai-arena-description')).toHaveCount(0)
  await page.getByRole('button', { name: 'Enter Battle' }).click()
  await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)

  const root = page.locator("main[data-unified-battle='true'][data-battle-kind='pve']")
  await expect(root).toBeVisible()
  const board = root.locator('#battlefield [data-board-auto-fit]')
  await expect(board).toHaveAttribute('data-board-auto-fit', '9x7')
  await expect(board.locator('button[aria-label^="Tile "]')).toHaveCount(63)

  const coach = page.getByRole('dialog', { name: 'Complete the tactical fundamentals' })
  await expect(coach).toBeVisible()
  await coach.getByRole('button', { name: 'Continue training' }).click()

  await expectCanonicalFacingIndicators(root)
  await sampleGuidedBoardAcrossFinishTurn(
    page,
    root,
    board,
    testInfo.project.name === 'mobile-chromium',
  )

  await root.getByRole('button', { name: 'Surrender', exact: true }).click()
  await expectSurrenderActionsInline(page)
  await page
    .getByRole('dialog', { name: 'Surrender this battle?' })
    .getByRole('button', { name: 'Confirm Surrender' })
    .click()

  const result = page.getByTestId('battle-result-overlay')
  await expect(result).toBeVisible()
  await expect(result.getByRole('heading', { name: 'Defeat' })).toBeVisible()
  await expect(result.getByRole('button', { name: 'Return to Battle Hall' })).toBeVisible()
  await expect(result.getByRole('button', { name: 'Run Lesson Again' })).toBeVisible()
  await expectOutcomePanelFits(result)
})

test('keeps large PvP geometry, tokens, surrender, and results', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name === 'laptop-chromium', 'Focused battle UI regression')
  test.slow()

  const mobile = testInfo.project.name === 'mobile-chromium'
  const options = mobile
    ? {
        baseURL: 'http://127.0.0.1:3100',
        viewport: { width: 412, height: 915 },
        isMobile: true,
        hasTouch: true,
      }
    : { baseURL: 'http://127.0.0.1:3100', viewport: { width: 1440, height: 900 } }
  const hostContext = await browser.newContext(options)
  const guestContext = await browser.newContext(options)
  const host = await hostContext.newPage()
  const guest = await guestContext.newPage()
  const password = 'AurevaneTest!42'
  const hostIdentity = uniqueIdentity('LargeHost')
  const guestIdentity = uniqueIdentity('LargeGuest')

  try {
    await provisionAccountAndEnterCharacter({
      page: host,
      email: hostIdentity.email,
      password,
      characterName: hostIdentity.characterName,
    })
    await provisionAccountAndEnterCharacter({
      page: guest,
      email: guestIdentity.email,
      password,
      characterName: guestIdentity.characterName,
    })

    await host.goto('/game/battle')
    await host.getByRole('button', { name: 'PVP', exact: true }).click()
    await host.getByRole('button', { name: 'Create Lobby', exact: true }).click()
    await host
      .getByRole('group', { name: 'Map size' })
      .getByRole('button', { name: 'Large · 15×7' })
      .click()
    await host.getByRole('button', { name: 'Create Battle Lobby' }).click()

    const hostDialog = host.getByRole('dialog', { name: 'The arena is waiting.' })
    await expect(hostDialog).toBeVisible()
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
    await expect(guestDialog).toBeVisible()
    await guestDialog.getByRole('button', { name: 'Mark Ready' }).click()
    await hostDialog.getByRole('button', { name: 'Mark Ready' }).click()
    await expect(host).toHaveURL(/\/game\/battle\/[0-9a-f-]+$/i, { timeout: 20_000 })
    await expect(guest).toHaveURL(host.url(), { timeout: 20_000 })
    await expect(
      guest.locator("main[data-unified-battle='true'][data-battle-kind='pvp']"),
    ).toBeVisible()

    const root = host.locator("main[data-unified-battle='true'][data-battle-kind='pvp']")
    await expect(root).toBeVisible()
    await expectLargeBoardGeometry(root)
    await expectCanonicalFacingIndicators(root)

    const battleUrl = host.url()
    let surrenderDocumentRequests = 0
    host.on('request', (request) => {
      if (request.isNavigationRequest() && request.resourceType() === 'document') {
        surrenderDocumentRequests += 1
      }
    })
    await root.getByRole('button', { name: 'Surrender', exact: true }).click()
    await expectSurrenderActionsInline(host)
    await host
      .getByRole('dialog', { name: 'Surrender this battle?' })
      .getByRole('button', { name: 'Confirm Surrender' })
      .click()

    const result = host.getByTestId('pvp-battle-result-overlay')
    await expect(result).toBeVisible({ timeout: 20_000 })
    await expect(host).toHaveURL(battleUrl)
    expect(surrenderDocumentRequests).toBe(0)
    await expect(result.getByRole('heading', { name: /Defeat|Draw/ })).toBeVisible()
    await expect(result.getByRole('button', { name: 'Return to Battle Hall' })).toBeVisible()
    await expect(result.getByRole('button', { name: 'Review Battle Log' })).toBeVisible()
    await expect(result.getByRole('button', { name: 'Copy Full Log' })).toBeVisible()
    await expectOutcomePanelFits(result)
    const guestResult = guest.getByTestId('pvp-battle-result-overlay')
    await expect(guestResult).toBeVisible({ timeout: 20_000 })
    await expect(guestResult.getByRole('heading', { name: /Victory|Draw/ })).toBeVisible()
    await expectOutcomePanelFits(guestResult)
  } finally {
    await Promise.all([hostContext.close(), guestContext.close()])
  }
})
