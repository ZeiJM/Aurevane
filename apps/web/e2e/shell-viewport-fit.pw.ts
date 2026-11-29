import { expect, test } from '@playwright/test'

import { authoredAppearance } from '../src/appearance/appearance-authored-catalog'
import { saveFixtureAppearance } from './appearance-test-helpers'
import { provisionAccountAndEnterCharacter } from './pv1f-test-helpers'

test('desktop masthead fits the portrait and every navigation control in one row', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Viewport matrix runs once on Chromium.')
  test.setTimeout(180_000)
  const seed = Date.now()
  const nameSuffix = seed
    .toString()
    .slice(-7)
    .split('')
    .map((digit) => String.fromCharCode(65 + Number(digit)))
    .join('')
  const { userId } = await provisionAccountAndEnterCharacter({
    page,
    email: `shell-fit-${seed}-${info.workerIndex}@example.test`,
    password: 'Shell-viewport-fit-2026!',
    characterName: `Frame Explorer ${nameSuffix}`,
  })

  const imageUrl = await saveFixtureAppearance(page, userId, authoredAppearance('elf-f-0004', 2)!)
  await page.goto('/game/character')
  const railImage = page.locator('[data-av-site-header] [data-portrait-trigger] img')
  await expect(railImage).toHaveAttribute('src', imageUrl)
  await expect(railImage).toHaveAttribute('loading', 'eager')
  await expect(railImage).toHaveAttribute('fetchpriority', 'high')
  await expect
    .poll(() => railImage.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)

  await page.evaluate((expectedImageUrl) => {
    const failures: string[] = []
    const observer = new MutationObserver(() => {
      const header = document.querySelector('[data-av-site-header]')
      const image = header?.querySelector('[data-portrait-trigger] img')
      if (!image || header?.querySelector('[data-portrait-pending]'))
        failures.push('missing portrait')
      else if (image.getAttribute('src') !== expectedImageUrl) failures.push('replaced portrait')
    })
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src'],
    })
    Object.assign(window, { avatarNavigationFailures: failures })
  }, imageUrl)
  const navigation = page.getByRole('navigation', { name: 'Primary game navigation', exact: true })
  for (const [label, destination] of [
    ['Haven', '/game/haven'],
    ['Profile', '/game/character'],
    ['Arsenal', '/game/nexus'],
    ['Haven', '/game/haven'],
  ]) {
    await navigation.getByRole('link', { name: label, exact: true }).click()
    await expect(page).toHaveURL(new RegExp(`${destination}$`))
    await expect(railImage).toHaveAttribute('src', imageUrl)
    await expect(page.locator('[data-portrait-pending]')).toHaveCount(0)
  }
  expect(
    await page.evaluate(
      () => (window as Window & { avatarNavigationFailures?: string[] }).avatarNavigationFailures,
    ),
  ).toEqual([])
  const refresh = await page.reload()
  expect(refresh).not.toBeNull()
  // A hard refresh must also emit the resolved portrait, without an intermediate
  // streamed blank identity. Image network/decode time itself remains browser-owned.
  expect(await refresh!.text()).not.toContain('data-portrait-pending')
  await expect(railImage).toHaveAttribute('src', imageUrl)
  await expect
    .poll(() => railImage.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)

  for (const viewport of [
    { width: 1366, height: 768 },
    { width: 1440, height: 900 },
    { width: 1920, height: 1080 },
    { width: 1366, height: 576 },
  ]) {
    await page.setViewportSize(viewport)
    await expect(railImage).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const metrics = await page.locator('[data-av-game-rail]').evaluate((rail) => {
      const box = rail.getBoundingClientRect()
      const masthead = rail.closest('[data-av-site-header]')!
      const portrait = masthead.querySelector('[data-portrait-trigger] img')!
      const portraitFrame = portrait.parentElement!
      const frameStyle = getComputedStyle(portraitFrame)
      const header = masthead.getBoundingClientRect()
      const main = document.getElementById('game-main')!
      return {
        portrait: {
          width: portrait.getBoundingClientRect().width,
          height: portrait.getBoundingClientRect().height,
          frameWidth: portraitFrame.getBoundingClientRect().width,
          frameHeight: portraitFrame.getBoundingClientRect().height,
          borderX:
            parseFloat(frameStyle.borderLeftWidth) +
            parseFloat(frameStyle.borderRightWidth) +
            parseFloat(frameStyle.paddingLeft) +
            parseFloat(frameStyle.paddingRight),
          borderY:
            parseFloat(frameStyle.borderTopWidth) +
            parseFloat(frameStyle.borderBottomWidth) +
            parseFloat(frameStyle.paddingTop) +
            parseFloat(frameStyle.paddingBottom),
        },
        railOverflow: rail.scrollHeight - rail.clientHeight,
        mainOverflow: main.scrollHeight - main.clientHeight,
        documentOverflow: document.documentElement.scrollHeight - window.innerHeight,
        documentWidthOverflow: document.documentElement.scrollWidth - window.innerWidth,
        railHeight: box.height,
        navContained:
          box.top >= header.top &&
          box.bottom <= header.bottom &&
          box.right < portraitFrame.getBoundingClientRect().left,
        mainFollowsHeader: Math.abs(main.getBoundingClientRect().top - header.bottom),
        unreachable: Array.from(rail.querySelectorAll('a, button'))
          .filter((control) => {
            const rect = control.getBoundingClientRect()
            return (
              rect.top < box.top ||
              rect.bottom > box.bottom ||
              rect.left < box.left ||
              rect.right > box.right
            )
          })
          .map((control) => control.textContent),
        overflowingLabels: Array.from(
          rail.querySelectorAll('[aria-label="Primary game navigation"] a > span'),
        )
          .filter((label) => {
            const linkBox = label.parentElement!.getBoundingClientRect()
            const range = document.createRange()
            range.selectNodeContents(label)
            const textBox = range.getBoundingClientRect()
            return (
              label.scrollWidth > label.clientWidth + 1 ||
              textBox.left < linkBox.left - 1 ||
              textBox.right > linkBox.right + 1
            )
          })
          .map((label) => label.textContent),
      }
    })
    const label = `${viewport.width}×${viewport.height}`
    expect(metrics.railOverflow, `${label}: rail scroll`).toBeLessThanOrEqual(1)
    expect(metrics.mainOverflow, `${label}: Haven main scroll`).toBeLessThanOrEqual(1)
    expect(metrics.documentOverflow, `${label}: document scroll`).toBeLessThanOrEqual(1)
    expect(
      metrics.documentWidthOverflow,
      `${label}: horizontal document scroll`,
    ).toBeLessThanOrEqual(1)
    expect(metrics.railHeight, `${label}: compact horizontal navigation`).toBeLessThan(90)
    expect(metrics.navContained, `${label}: navigation and portrait share one row`).toBe(true)
    expect(metrics.mainFollowsHeader, `${label}: main follows the masthead`).toBeLessThanOrEqual(1)
    expect(metrics.unreachable, `${label}: clipped navigation`).toEqual([])
    expect(metrics.overflowingLabels, `${label}: navigation text outside its control`).toEqual([])
    expect(metrics.portrait.frameWidth, `${label}: inline portrait frame size`).toBeCloseTo(44, 0)
    expect(metrics.portrait.width + metrics.portrait.borderX).toBeCloseTo(
      metrics.portrait.frameWidth,
      0,
    )
    expect(metrics.portrait.height + metrics.portrait.borderY).toBeCloseTo(
      metrics.portrait.frameHeight,
      0,
    )
    expect(metrics.portrait.height).toBeCloseTo(metrics.portrait.width, 0)
    await info.attach(`shell-${label}`, { body: await page.screenshot(), contentType: 'image/png' })
  }

  const animatedSurfaces = [
    page.locator('[data-haven-scene]'),
    navigation.getByRole('link', { name: 'Haven', exact: true }),
  ]
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  for (const surface of animatedSurfaces)
    expect(
      await surface.evaluate((node) => getComputedStyle(node, '::after').animationName),
    ).not.toBe('none')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const surface of animatedSurfaces)
    expect(await surface.evaluate((node) => getComputedStyle(node, '::after').animationName)).toBe(
      'none',
    )

  for (const width of [412, 390, 360]) {
    await page.setViewportSize({ width, height: 844 })
    const nav = page.getByRole('navigation', { name: 'Primary game navigation', exact: true })
    for (const label of ['Haven', 'Profile', 'Arsenal', 'World', 'Arena', 'Training']) {
      await expect(nav.getByRole('link', { name: label, exact: true })).toBeInViewport()
    }
    await expect(railImage).toBeInViewport()
    await expect(page.getByTestId('character-rail-profile')).toBeHidden()
    await info.attach(`shell-mobile-${width}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
  }
})
