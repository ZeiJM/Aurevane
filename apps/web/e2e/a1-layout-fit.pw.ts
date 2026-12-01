import { expect, test, type Locator, type Page } from '@playwright/test'

import { createAccountAndEnterCharacter } from './pv1f-test-helpers'

interface ShellChromeGeometry {
  headerHeight: number
  footerHeight: number
}

function uniqueCharacterName(): string {
  const letters = Date.now()
    .toString()
    .split('')
    .map((digit) => String.fromCharCode(65 + Number(digit)))
    .join('')
  return `Fit ${letters}`
}

test('keeps A1 surfaces readable and within viewport', async ({ page }, testInfo) => {
  test.skip(
    testInfo.project.name === 'mobile-chromium',
    'Desktop readability and no-scroll fitting are intentionally separate from phone layout.',
  )
  test.slow()

  const projectSlug = testInfo.project.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase()
  const email = `a1-fit-${projectSlug}-${Date.now()}@example.com`
  const password = 'A1-layout-fit-2026!'
  const characterName = uniqueCharacterName()

  await page.goto('/')
  await expect(page.getByTestId('account-shell')).toBeVisible()
  await expectMinimumFontSize(
    page.getByRole('heading', { name: 'Sign in to Aurevane' }),
    12,
    'Account Entry heading',
  )
  await expectInitialViewportFit(page, 'Account Entry')

  await page.goto('/news')
  await expect(page.getByRole('heading', { level: 1, name: 'News' })).toBeVisible()
  await expectMinimumFontSize(
    page.locator("[data-testid='public-information-shell'] main p").first(),
    14,
    'News body copy',
  )
  await expectInitialViewportFit(page, 'News')

  await createAccountAndEnterCharacter({ page, email, password, characterName })

  const account = page.getByRole('button', { name: 'Account', exact: true })
  await account.click()
  const characterRail = page
    .getByTestId('authenticated-shell')
    .getByTestId('character-rail-profile')
  await expect(characterRail).toHaveCount(1)
  await expect(characterRail).toContainText(characterName)
  await page.keyboard.press('Escape')
  await expectMinimumFontSize(
    page.locator('[data-profile-fact] small').first(),
    11,
    'Character Profile identity label',
  )
  await expectMinimumFontSize(
    page.getByTestId('profile-attribute-might').getByText('Might', { exact: true }),
    11.5,
    'Character Profile attribute label',
  )
  await expectMinimumFontSize(
    page.locator("[data-testid^='derived-stat-']").first().locator(':scope > span:nth-child(2)'),
    11.5,
    'Character Profile derived-stat label',
  )
  const resetAttributes = page.getByRole('button', { name: 'Reset Stats' })
  await expectMinimumFontSize(resetAttributes, 11, 'Character Profile reset control')
  await expectReachableByVerticalScroll(page, resetAttributes, 'Character Profile reset control')
  await expectInitialViewportFit(page, 'Character Profile', { allowVerticalScroll: true })
  const sharedChrome = await readAuthenticatedShellChrome(page)

  await page.goto('/game/battle')
  await expect(page.getByRole('navigation', { name: 'AI arenas', exact: true })).toBeVisible()
  await expectAuthenticatedShellChrome(page, sharedChrome, 'Battle Hall')
  await expectInitialViewportFit(page, 'Battle Hall', { allowVerticalScroll: true })

  await page.goto('/game/settings/controls')
  await expect(page.getByRole('heading', { name: 'Controls & Keybinds' })).toBeVisible()
  await expectAuthenticatedShellChrome(page, sharedChrome, 'Controls & Keybinds')
  await expectInitialViewportFit(page, 'Controls & Keybinds', { allowVerticalScroll: true })

  await page.goto('/game/training')
  await expect(page.getByRole('heading', { name: 'Passive Training' })).toBeVisible()
  await expect(page.getByTestId('training-report')).toHaveCount(0)
  await expectAuthenticatedShellChrome(page, sharedChrome, 'Passive Training')
  await expectInitialViewportFit(page, 'Passive Training')

  await page.goto('/game')
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeVisible()
  await expectMinimumFontSize(
    page.locator("[data-character-select-page='true'] main p").first(),
    13,
    'Character Select body copy',
  )
  await expectInitialViewportFit(page, 'Character Select', { allowVerticalScroll: true })

  await page.setViewportSize({ width: 1024, height: 576 })
  await page.goto('/game')
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeVisible()
  await expectInitialViewportFit(page, 'Character Select at 1024x576', {
    allowVerticalScroll: true,
  })
})

async function expectMinimumFontSize(
  locator: Locator,
  minimumPx: number,
  surface: string,
): Promise<void> {
  await expect(locator, `${surface} should be visible before measuring typography`).toBeVisible()
  const fontSize = await locator.evaluate((element) =>
    Number.parseFloat(window.getComputedStyle(element).fontSize),
  )
  const readabilityMessage = `${surface} should meet the desktop readability floor`
  expect(fontSize, readabilityMessage).toBeGreaterThanOrEqual(minimumPx)
}

async function expectReachableByVerticalScroll(
  page: Page,
  locator: Locator,
  surface: string,
): Promise<void> {
  await locator.scrollIntoViewIfNeeded()
  await expect(locator, `${surface} should remain visible after scrolling into view`).toBeVisible()
  const geometry = await locator.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    return {
      top: rect.top,
      bottom: rect.bottom,
      viewportHeight: window.innerHeight,
    }
  })

  expect(
    geometry.top,
    `${surface} should not be clipped above the viewport`,
  ).toBeGreaterThanOrEqual(-1)
  expect(
    geometry.bottom,
    `${surface} should be reachable instead of clipped behind a fixed-height profile`,
  ).toBeLessThanOrEqual(geometry.viewportHeight + 1)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }))
}

async function readAuthenticatedShellChrome(page: Page): Promise<ShellChromeGeometry> {
  const shell = page.getByTestId('authenticated-shell')
  await expect(shell).toBeVisible()
  return shell.evaluate((element) => {
    const header = element.querySelector(':scope > header')
    const footer = element.querySelector(':scope > footer')
    if (!(header instanceof HTMLElement)) {
      throw new Error('Authenticated shell header was not rendered')
    }
    return {
      headerHeight: header.getBoundingClientRect().height,
      footerHeight: footer instanceof HTMLElement ? footer.getBoundingClientRect().height : 0,
    }
  })
}

async function expectAuthenticatedShellChrome(
  page: Page,
  expected: ShellChromeGeometry,
  surface: string,
): Promise<void> {
  const actual = await readAuthenticatedShellChrome(page)
  expect(
    Math.abs(actual.headerHeight - expected.headerHeight),
    `${surface} should use the shared header height`,
  ).toBeLessThanOrEqual(1)
  expect(
    Math.abs(actual.footerHeight - expected.footerHeight),
    `${surface} should use the shared footer height`,
  ).toBeLessThanOrEqual(1)
}

async function expectInitialViewportFit(
  page: Page,
  surface: string,
  options: { allowVerticalScroll?: boolean } = {},
): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready
  })
  const dimensions = await page.evaluate(() => ({
    clientHeight: document.documentElement.clientHeight,
    scrollHeight: document.documentElement.scrollHeight,
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }))

  if (!options.allowVerticalScroll) {
    expect(
      dimensions.scrollHeight,
      `${surface} should not require initial vertical page scrolling`,
    ).toBeLessThanOrEqual(dimensions.clientHeight + 1)
  }
  expect(
    dimensions.scrollWidth,
    `${surface} should not require horizontal page scrolling`,
  ).toBeLessThanOrEqual(dimensions.clientWidth + 1)
}
