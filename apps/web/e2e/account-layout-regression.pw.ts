import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { expect, test } from '@playwright/test'

for (const viewport of [
  { width: 1366, height: 768 },
  { width: 412, height: 850 },
]) {
  test(`The account gateway fits at ${viewport.width}×${viewport.height}`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== (viewport.width > 760 ? 'desktop-chromium' : 'mobile-chromium'),
      'Account gateway viewport',
    )
    await page.setViewportSize(viewport)
    await page.goto('/')

    const scene = page.locator('[data-account-scenery]')
    const card = page.locator('[data-account-concept="true"]')
    const submit = card.getByRole('button', { name: 'Enter AUREVANE', exact: true })
    await expect(submit.locator('svg')).toHaveCount(0)
    await expect(card.getByRole('heading', { name: 'Sign in to Aurevane' })).toBeVisible()
    const expectedArt =
      viewport.width <= 760 ? /citadel-loggia-mobile-v01\.webp/ : /citadel-loggia-v01\.webp/
    await expect(scene).toHaveCSS('background-image', expectedArt)
    for (const label of ['News', 'Manual', 'Rules']) {
      await expect(page.getByRole('link', { name: label, exact: true })).toBeInViewport()
    }
    await expect(page.getByRole('button', { name: 'Sound settings' })).toBeInViewport()
    await card.getByLabel('Email').fill('layout@example.com')
    await card.getByLabel('Password').fill('AurevaneTest!42')
    await expect(submit).toBeInViewport({ ratio: 1 })

    const [art, form] = await Promise.all([scene.boundingBox(), card.boundingBox()])
    expect(art).not.toBeNull()
    expect(form).not.toBeNull()
    expect(art!.width).toBeGreaterThanOrEqual(form!.width)
    await expect(scene).toBeEmpty()
    if (viewport.width <= 760) expect(form!.y).toBeGreaterThan(art!.y)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1)

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    expect(await scene.evaluate((node) => getComputedStyle(node).animationName)).not.toBe('none')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await scene.evaluate((node) => getComputedStyle(node).animationName)).toBe('none')

    if (process.env.LAYOUT_REVIEW_OUTPUT) {
      await mkdir(process.env.LAYOUT_REVIEW_OUTPUT, { recursive: true })
      await page.screenshot({
        path: path.join(process.env.LAYOUT_REVIEW_OUTPUT, `account-${viewport.width}.png`),
      })
    }
    await card.getByRole('button', { name: 'Forgot password?' }).click()
    await expect(card.getByRole('heading', { name: 'Recover your account' })).toBeVisible()
    await expect(scene).toHaveCSS('background-image', /aether-pasture-v01\.webp/)
    await expect(scene).toBeEmpty()
    await expect(card.getByRole('button', { name: 'Send reset link' })).toBeInViewport({ ratio: 1 })
  })
}
