import type { Page } from '@playwright/test'

export async function openWorldTab(page: Page, name: string | RegExp): Promise<void> {
  const tab = page.getByRole('tab', { name })
  if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click()
}

export async function closeWorldDrawer(page: Page): Promise<void> {
  const drawer = page.locator('[data-world-drawer]')
  if (await drawer.count())
    await page.locator('[data-world-workspace]').getByRole('tab', { selected: true }).click()
}

export async function openMapSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Map settings', exact: true }).click()
}

export async function openKeyLocations(page: Page) {
  const picker = page.locator('[data-world-key-locations]')
  if (!(await picker.isVisible())) await openWorldTab(page, 'Locations')
  if ((await picker.getAttribute('open')) === null) await picker.locator('summary').click()
  return picker
}

export async function selectKeyLocation(page: Page, id: string) {
  const picker = await openKeyLocations(page)
  await picker.locator(`[data-world-key-location="${id}"]`).click()
}

export async function closeMapSettings(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await closeWorldDrawer(page)
}
