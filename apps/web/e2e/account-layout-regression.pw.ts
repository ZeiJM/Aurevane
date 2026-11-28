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

    const scene = page.locator('[aria-labelledby="aurevane-title"]')
    const image = scene.locator('img')
    const card = page.locator('[data-account-concept="true"]')
    const submit = card.getByRole('button', { name: 'Enter AUREVANE', exact: true })
    await expect(scene.getByRole('heading', { name: 'Aurevane', exact: true })).toBeVisible()
    await expect(card.getByRole('heading', { name: 'Your Aurevane account' })).toBeVisible()
    await expect(image).toHaveAttribute('src', /spellwater-flats-v01/)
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
    if (viewport.width > 760) expect(art!.x + art!.width).toBeLessThanOrEqual(form!.x + 1)
    else expect(art!.y + art!.height).toBeLessThanOrEqual(form!.y + 1)
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
    ).toBeLessThanOrEqual(1)

    await page.emulateMedia({ reducedMotion: 'no-preference' })
    expect(await image.evaluate((node) => getComputedStyle(node).animationName)).not.toBe('none')
    await page.emulateMedia({ reducedMotion: 'reduce' })
    expect(await image.evaluate((node) => getComputedStyle(node).animationName)).toBe('none')

    if (process.env.LAYOUT_REVIEW_OUTPUT) {
      await mkdir(process.env.LAYOUT_REVIEW_OUTPUT, { recursive: true })
      await page.screenshot({
        path: path.join(process.env.LAYOUT_REVIEW_OUTPUT, `account-${viewport.width}.png`),
      })
    }
  })
}
