import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import { brandMark, brandWordmark } from '../src/media/branding'

import { provisionAccountAndEnterCharacter } from './pv1f-test-helpers'

for (const longName of [false, true]) {
  test(`Character Select keeps ${longName ? 'long names and' : 'its heading above'} three readable, reachable roster cards`, async ({
    page,
  }, info) => {
    test.setTimeout(120_000)
    const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://invalid').hostname
    if (!['localhost', '127.0.0.1'].includes(host))
      throw new Error('Character roster review requires disposable local Supabase.')

    const suffix = `${Date.now()}${info.parallelIndex}`
      .split('')
      .map((digit) => String.fromCharCode(65 + Number(digit)))
      .join('')
    // Short-name cases retain the portrait prominence guard; long-name cases exercise wrapping.
    const shortSuffix = (Date.now() % 26 ** 7)
      .toString(26)
      .split('')
      .map((digit) => String.fromCharCode(65 + parseInt(digit, 26)))
      .join('')
    const characterName = longName
      ? `Aurelia ${suffix}`
      : `${shortSuffix}${String.fromCharCode(65 + (info.parallelIndex % 26))}`
    const pageErrors: string[] = []
    page.on('pageerror', (error) => pageErrors.push(error.message))
    await provisionAccountAndEnterCharacter({
      page,
      email: `roster-layout-${info.project.name}-${Date.now()}@example.test`,
      password: 'Disposable-roster-layout-2026!',
      characterName,
    })
    const headerAppearance = async () =>
      page.locator('[data-av-site-header]').evaluate((node) => {
        const wordmark = node.querySelector('[data-av-wordmark]')!
        const crest = node.querySelector('[data-av-brand-mark]')!
        const style = getComputedStyle(wordmark)
        return {
          height: node.getBoundingClientRect().height,
          crestWidth: crest.getBoundingClientRect().width,
          color: style.color,
          font: style.font,
          spacing: style.letterSpacing,
          background: getComputedStyle(node).backgroundColor,
        }
      })
    const expectCenteredAccount = async () => {
      const header = page.locator('[data-av-site-header]')
      const geometry = await header.evaluate((element) => {
        const bar = element.getBoundingClientRect()
        const account = element
          .querySelector('button[aria-haspopup="menu"]')!
          .getBoundingClientRect()
        return {
          height: bar.height,
          offset: Math.abs(account.y + account.height / 2 - bar.y - bar.height / 2),
        }
      })
      expect(geometry.offset).toBeLessThanOrEqual(1)
      if (info.project.name === 'mobile-chromium') expect(geometry.height).toBeLessThanOrEqual(48)
    }
    await expectCenteredAccount()
    const { crestWidth: inGameWordmarkWidth, ...inGameHeader } = await headerAppearance()
    await page.goto('/game')
    const { crestWidth: rosterBrandWidth, ...rosterHeaderStyle } = await headerAppearance()
    expect(rosterHeaderStyle).toEqual(inGameHeader)
    if (info.project.name === 'mobile-chromium') {
      expect(inGameWordmarkWidth).toBeGreaterThanOrEqual(100)
      expect(rosterBrandWidth).toBeLessThan(inGameWordmarkWidth)
    } else {
      expect(rosterBrandWidth).toBe(inGameWordmarkWidth)
    }
    await expectCenteredAccount()
    await expect(page.getByRole('navigation', { name: 'Public information' })).toBeVisible()
    await expect(
      page.locator('[data-av-site-header] a').filter({ hasText: 'News' }),
    ).toHaveAttribute('href', '/news')
    const masthead = page.locator('[data-character-select-page] > header')
    await expect(masthead.locator('img')).toHaveCount(1)
    const brand = masthead.locator('picture[data-av-brand-mark]')
    await expect(brand.locator('img')).toHaveAttribute('src', brandWordmark.src)
    await expect(brand.locator('source[media="(max-width: 520px)"]')).toHaveAttribute(
      'srcset',
      brandMark.src,
    )
    await expect(page.getByRole('button', { name: 'Switch account', exact: true })).toHaveCount(0)
    const board = page.locator('[data-character-slot-board]')
    const cards = board.locator(':scope > article')
    await expect(cards).toHaveCount(3)
    await expect(board.locator('[data-locked="true"]')).toHaveCount(2)
    await expect(board.locator('[data-slot-doorway="additional"] img')).toHaveAttribute(
      'src',
      /additional-doorway-v01/,
    )
    await expect(board.locator('[data-slot-doorway="prestige"] img')).toHaveAttribute(
      'src',
      /prestige-doorway-v01/,
    )
    const selectedCard = board.locator('article[data-selected="true"]')
    await expect(selectedCard).toHaveCount(1)
    const atmosphere = page.locator('[data-character-select-page] > [aria-hidden="true"]').first()
    expect(
      await atmosphere.evaluate((node) => getComputedStyle(node, '::before').animationName),
    ).not.toBe('none')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(
      await atmosphere.evaluate((node) => getComputedStyle(node, '::before').animationName),
    ).toBe('none')
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const play = board.getByRole('link', { name: `Play ${characterName}`, exact: true })
    await expect(play).toHaveAttribute('href', /\/game\/select\/[0-9a-f-]+$/)
    await expect(board.getByRole('button', { name: 'Delete Character', exact: true })).toBeVisible()
    await expect(page.getByTestId('delete-account-button')).toHaveText('Delete Account')

    const sizes =
      info.project.name === 'mobile-chromium'
        ? [
            { width: 390, height: 844 },
            { width: 320, height: 740 },
          ]
        : info.project.name === 'laptop-chromium'
          ? [{ width: 1366, height: 768 }]
          : [
              { width: 1280, height: 720 },
              { width: 1366, height: 768 },
              { width: 1536, height: 614 },
              { width: 1920, height: 1080 },
              { width: 1917, height: 987 },
              { width: 1728, height: 887 },
              { width: 1440, height: 900 },
              { width: 1024, height: 576 },
              { width: 980, height: 768 },
              { width: 768, height: 576 },
            ]
    const results = []
    for (const size of sizes) {
      await page.setViewportSize(size)
      await page.evaluate(async () => {
        await document.fonts.ready
        scrollTo(0, 0)
      })
      const portrait = cards.first().locator('img').first()
      await expect(portrait).toBeVisible()
      await expect
        .poll(() =>
          portrait.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
        )
        .toBe(true)
      const metrics = await board.evaluate((node) => {
        const rect = (element: Element) => {
          const box = element.getBoundingClientRect()
          return { x: box.x, y: box.y, width: box.width, height: box.height, bottom: box.bottom }
        }
        const first = node.querySelector('article')!
        const hero = document.querySelector('[data-roster-stage] > header')!
        const characterDelete = first.querySelector('button')!
        const accountDelete = document.querySelector('[data-testid="delete-account-button"]')!
        const locked = node.querySelector('[data-locked="true"]')!
        const deleteStyle = getComputedStyle(accountDelete)
        return {
          board: rect(node),
          hero: rect(hero),
          heroBackground: getComputedStyle(hero).backgroundColor,
          heroTextAlign: getComputedStyle(hero).textAlign,
          card: rect(first),
          portrait: rect(first.querySelector('img')!),
          name: rect(first.querySelector('h2')!),
          play: rect(first.querySelector('a')!),
          characterDelete: rect(characterDelete),
          accountDelete: rect(accountDelete),
          lockedBackground: getComputedStyle(locked).backgroundImage,
          nameFont: parseFloat(getComputedStyle(first.querySelector('h2')!).fontSize),
          buttonFont: parseFloat(getComputedStyle(first.querySelector('a')!).fontSize),
          documentOverflow: document.documentElement.scrollWidth - innerWidth,
          documentScroll: document.documentElement.scrollHeight - innerHeight,
          deleteJustify: deleteStyle.justifyContent,
          deleteTextAlign: deleteStyle.textAlign,
          viewportCenter: node.getBoundingClientRect().x + node.getBoundingClientRect().width / 2,
        }
      })
      results.push({ viewport: size, ...metrics })
      const label = `${info.project.name}-${size.width}x${size.height}`
      if (process.env.LAYOUT_REVIEW_OUTPUT) {
        await mkdir(process.env.LAYOUT_REVIEW_OUTPUT, { recursive: true })
        await page.screenshot({
          path: path.join(process.env.LAYOUT_REVIEW_OUTPUT, `character-roster-${label}.png`),
          fullPage: true,
        })
        await page.screenshot({
          path: path.join(
            process.env.LAYOUT_REVIEW_OUTPUT,
            `character-roster-${label}-viewport.png`,
          ),
        })
      }
      expect
        .soft(metrics.hero.bottom, `${label}: heading is above the board`)
        .toBeLessThanOrEqual(metrics.board.y + 1)
      expect.soft(metrics.heroBackground, `${label}: heading has no box`).toBe('rgba(0, 0, 0, 0)')
      expect.soft(metrics.heroTextAlign, `${label}: heading is centered`).toBe('center')
      expect
        .soft(metrics.documentOverflow, `${label}: no horizontal overflow`)
        .toBeLessThanOrEqual(1)
      expect
        .soft(metrics.portrait.width / metrics.portrait.height, `${label}: square portrait ratio`)
        .toBeCloseTo(1, 2)
      if (!longName && size.width >= 1280 && size.height >= 768)
        expect
          .soft(
            metrics.portrait.width / metrics.card.width,
            `${label}: portrait makes strong use of the character card`,
          )
          .toBeGreaterThanOrEqual(0.68)
      expect.soft(metrics.nameFont, `${label}: readable name`).toBeGreaterThanOrEqual(16)
      expect
        .soft(metrics.buttonFont, `${label}: readable primary action`)
        .toBeGreaterThanOrEqual(14)
      expect.soft(metrics.play.height, `${label}: usable primary action`).toBeGreaterThanOrEqual(40)
      expect
        .soft(metrics.characterDelete.height, `${label}: usable character deletion target`)
        .toBeGreaterThanOrEqual(40)
      expect
        .soft(metrics.characterDelete.x, `${label}: character deletion stays inside the card`)
        .toBeGreaterThanOrEqual(metrics.card.x)
      expect
        .soft(
          metrics.characterDelete.x + metrics.characterDelete.width,
          `${label}: character deletion does not overflow the card`,
        )
        .toBeLessThanOrEqual(metrics.card.x + metrics.card.width)
      expect
        .soft(metrics.accountDelete.width, `${label}: compact account deletion control`)
        .toBeLessThanOrEqual(260)
      expect
        .soft(metrics.accountDelete.y, `${label}: account management follows the roster`)
        .toBeGreaterThanOrEqual(metrics.board.bottom - 1)
      expect
        .soft(
          Math.abs(
            metrics.accountDelete.x + metrics.accountDelete.width / 2 - metrics.viewportCenter,
          ),
          `${label}: Delete Account is horizontally centered`,
        )
        .toBeLessThanOrEqual(2)
      expect.soft(metrics.deleteJustify, `${label}: Delete Account content centered`).toBe('center')
      expect.soft(metrics.deleteTextAlign, `${label}: Delete Account text centered`).toBe('center')
      const accountManagement = page.locator(
        '[data-roster-stage] > footer[aria-label="Account management"]',
      )
      await expect(
        accountManagement.locator('p, small'),
        `${label}: removed decorative deletion support text stays absent`,
      ).toHaveCount(0)
      await expect(accountManagement).not.toContainText(
        'Account removal has a cancellable 24-hour grace period.',
      )
      expect
        .soft(metrics.lockedBackground, `${label}: locked cards use a tinted mist surface`)
        .toContain('radial-gradient')
      if (size.width > 760) {
        expect
          .soft(metrics.play.bottom, `${label}: play fits at normal zoom`)
          .toBeLessThanOrEqual(size.height)
        expect
          .soft(metrics.accountDelete.bottom, `${label}: account controls fit at normal zoom`)
          .toBeLessThanOrEqual(size.height)
        expect
          .soft(metrics.documentScroll, `${label}: full roster fits without desktop page scroll`)
          .toBeLessThanOrEqual(1)
      }
      await play.scrollIntoViewIfNeeded()
      const playBox = await play.boundingBox()
      expect(playBox!.y).toBeGreaterThanOrEqual(-1)
      expect(playBox!.y + playBox!.height).toBeLessThanOrEqual(size.height + 1)
      await play.click({ trial: true })
      const accountDelete = page.getByTestId('delete-account-button')
      await accountDelete.scrollIntoViewIfNeeded()
      const deleteBox = await accountDelete.boundingBox()
      expect(deleteBox!.y).toBeGreaterThanOrEqual(-1)
      expect(deleteBox!.y + deleteBox!.height).toBeLessThanOrEqual(size.height + 1)
      await accountDelete.click({ trial: true })
    }
    if (process.env.LAYOUT_REVIEW_OUTPUT)
      await writeFile(
        path.join(process.env.LAYOUT_REVIEW_OUTPUT, `character-roster-${info.project.name}.json`),
        JSON.stringify(results, null, 2),
      )
    const rosterHeader = await headerAppearance()
    // Sign-out remains available through Account; it no longer occupies roster page content.
    await page.getByRole('button', { name: /Account/ }).click()
    await page.getByRole('menuitem', { name: 'Sign out', exact: true }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByTestId('account-shell')).toBeVisible()
    expect(await headerAppearance()).toEqual(rosterHeader)
    await expect(page.getByRole('button', { name: /Sound/ })).toBeVisible()
    expect(pageErrors).toEqual([])
  })
}
