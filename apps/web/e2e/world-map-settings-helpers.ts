import type { Page } from '@playwright/test'

export async function openWorldTab(page: Page, name: string | RegExp): Promise<void> {
  const tab = page.getByRole('tab', { name })
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click()
}

export async function closeWorldDrawer(page: Page): Promise<void> {
  const drawer = page.locator('[data-world-drawer]')
  if (await drawer.count()) await drawer.getByRole('tab', { selected: true }).click()
}

export async function openMapSettings(page: Page): Promise<void> {
  const gear = page.getByRole('button', { name: 'Map settings', exact: true })
  if (!(await gear.isVisible())) {
    const map = page.locator('[data-world-view="globe"]')
    await openWorldTab(page, (await map.count()) ? 'Locations' : /^Nearby/)
  }
  await gear.click()
}

export async function closeMapSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await closeWorldDrawer(page)
}
