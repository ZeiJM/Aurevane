import { expect, test } from '@playwright/test'
import { expectSmoothReadyStance, grantAppearanceToken } from './appearance-test-helpers'
import { allocateCreationPoints, createVerifiedAccountAndSignIn } from './pv1f-test-helpers'

test('@painted-wardrobe saves an authored pose variant using one token', async ({
  page,
  isMobile,
}, testInfo) => {
  test.slow()
  const suffix = Date.now()
    .toString()
    .slice(-8)
    .replace(/\d/g, (digit) => String.fromCharCode(65 + Number(digit)))
  // Browser Smoke shares one database across projects and reserves saved recipes
  // across characters. Give the laptop project its own initial and final look.
  const look = isMobile
    ? 'human-f-0005'
    : testInfo.project.name === 'laptop-chromium'
      ? 'human-m-0005'
      : 'human-m-0006'
  const characterName = `Warden ${suffix}`
  await createVerifiedAccountAndSignIn({
    page,
    email: `wardrobe-${look}-${Date.now()}@example.com`,
    password: 'Painted-wardrobe-browser-2026!',
  })
  await page.getByRole('link', { name: 'Create Character' }).first().click()
  await page.getByLabel('Character name').fill(characterName)
  await page.getByRole('button', { name: 'Build my character' }).click()
  const dialog = page.getByRole('dialog', { name: 'Character appearance' })
  await dialog.getByRole('radio', { name: isMobile ? 'Female' : 'Male', exact: true }).check()
  const battlePoses = dialog.getByRole('group', { name: 'Battle poses' })
  await expect(battlePoses.locator('figcaption')).toHaveText([
    'Idle',
    'Walk',
    'Attack',
    'Cast',
    'Hit',
    'Down',
  ])
  await expectSmoothReadyStance(battlePoses.locator('[data-preview-motion="idle"]'))
  const control = (name: string) => dialog.getByRole('combobox', { name, exact: true })
  await control('Look').selectOption(look)
  await expect(control('Look')).toHaveValue(look)
  await expect(control('Race').locator('option')).toHaveText([
    'Human',
    'Elf',
    'Fae',
    'Mountain Orc',
    'Vesperkin',
    'Pelagari',
    'Myrrel',
    'Kithren',
  ])
  await dialog.getByRole('button', { name: 'Use this appearance' }).click()
  await expect(dialog).toBeHidden({ timeout: 20_000 })

  await page.getByRole('button', { name: 'Choose your discipline' }).click()
  const review = page.getByRole('button', { name: 'Review character' })
  await expect(review).toBeVisible({ timeout: 15_000 })
  await allocateCreationPoints(page)
  await review.click()
  const creation = page.waitForResponse(
    (response) => response.url().endsWith('/api/character') && response.status() === 201,
  )
  await page.getByRole('button', { name: 'Create character' }).click()
  const { character } = await (await creation).json()
  await expect(page).toHaveURL(/\/game\/haven$/)

  await grantAppearanceToken(character.userId)
  await page.goto('/game/account/titles')
  const appearanceSettings = page.getByRole('region', { name: 'Character appearance', exact: true })
  const designSprite = appearanceSettings.getByRole('button', {
    name: 'Design sprite',
    exact: true,
  })
  await expect(appearanceSettings.getByText('1 Appearance Token available.')).toBeVisible()
  await designSprite.click()
  await expect(control('Look')).toHaveValue(look)
  await expect(control('Race')).toHaveValue('human')
  const variant = '2'
  await expect(control('Variant').locator('option')).toHaveCount(2)
  await control('Variant').selectOption(variant)
  await expect(dialog.getByText(/spends one Appearance Token/)).toBeVisible()
  const preview = dialog.getByAltText('Neutral appearance portrait')
  const path = `/api/media/appearance/7/${look}.v${variant}`
  await expect(preview).toHaveAttribute(
    'src',
    `/media/art/character-catalogue/${look}/variant-${variant}/neutral.webp`,
  )
  const atlasWidth = await page.evaluate(async (imagePath) => {
    const image = new Image()
    image.src = imagePath
    await image.decode()
    return image.naturalWidth
  }, `/media/art/character-catalogue/${look}/variant-${variant}/sprites.webp`)
  expect(atlasWidth).toBe(3072)
  await page.screenshot({ path: testInfo.outputPath('painted-wardrobe.png') })
  const confirm = dialog.getByRole('button', { name: 'Confirm appearance' })
  await confirm.click()
  await expect(dialog).toBeHidden({ timeout: 20_000 })
  await expect(appearanceSettings.getByText('0 Appearance Tokens available.')).toBeVisible()

  const saved = await page.request.get('/api/account/appearance')
  expect(saved.ok()).toBe(true)
  expect((await saved.json()).appearance).toMatchObject({
    imageUrl: `${path}/neutral.svg`,
    appearanceTokens: 0,
  })
  await page.reload()
  await designSprite.click()
  await expect(control('Look')).toHaveValue(look)
  await expect(control('Variant')).toHaveValue(variant)
  await expect(confirm).toBeDisabled()
})

test('@painted-wardrobe creates and reloads a modular portrait and sprites', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'laptop-chromium', 'Exercise desktop and phone creation.')
  test.slow()
  const suffix = Date.now()
    .toString()
    .slice(-8)
    .replace(/\d/g, (digit) => String.fromCharCode(65 + Number(digit)))
  await createVerifiedAccountAndSignIn({
    page,
    email: `modular-wardrobe-${info.project.name}-${Date.now()}@example.com`,
    password: 'Painted-wardrobe-browser-2026!',
  })
  await page.getByRole('link', { name: 'Create Character' }).first().click()
  await page.getByLabel('Character name').fill(`Wayfarer ${suffix}`)
  await page.getByRole('button', { name: 'Build my character' }).click()
  const dialog = page.getByRole('dialog', { name: 'Character appearance' })
  await dialog.getByRole('button', { name: 'Customize Human', exact: true }).click()
  const control = (name: string) => dialog.getByRole('combobox', { name, exact: true })
  await control('Clothing style').selectOption('pine')
  await control('Clothing color').selectOption('cedar')
  await control('Hair color').selectOption('silver')
  await control('Headwear style').selectOption('hunterhood')
  const portrait = dialog.getByAltText('Neutral appearance portrait')
  await expect(portrait).toHaveAttribute('src', /\/8\/.*pine\.cedar.*hunterhood.*silver/)
  const imageUrl = (await portrait.getAttribute('src'))!
  await expect(dialog.getByRole('group', { name: 'Gameplay previews' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Use this appearance' }).click()
  await expect(dialog).toBeHidden({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Choose your discipline' }).click()
  const review = page.getByRole('button', { name: 'Review character' })
  await allocateCreationPoints(page)
  await review.click()
  await page.getByRole('button', { name: 'Create character' }).click()
  await expect(page).toHaveURL(/\/game\/haven$/)
  await page.goto('/game/account/titles')
  const saved = await page.request.get('/api/account/appearance')
  expect(saved.ok()).toBe(true)
  expect((await saved.json()).appearance.imageUrl).toBe(imageUrl)
  await page.getByRole('button', { name: 'Design sprite', exact: true }).click()
  await expect(control('Clothing color')).toHaveValue('cedar')
  await expect(control('Hair color')).toHaveValue('silver')
  await expect(control('Headwear style')).toHaveValue('hunterhood')
})
