import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  BATTLE_MISSING_ARTWORK,
  battleSkillArtwork,
} from '../src/components/battle/battle-skill-presentation'
import { selectDiscipline } from './discipline-library-helpers'
import { provisionAccountAndEnterCharacter } from './pv1f-test-helpers'

// Keep the screenshots and interaction trace when this release gate passes, too.
test.use({ trace: 'on' })

async function setTechnique(page: Page, card: Locator, checked = true): Promise<void> {
  const category = await card
    .locator('xpath=ancestor::section[@data-technique-category][1]')
    .getAttribute('data-technique-category')
  const categoryTab =
    category === 'primary' ? 'Discipline 1' : category === 'secondary' ? 'Discipline 2' : null
  if (categoryTab) {
    const tab = page
      .getByRole('dialog', { name: 'Techniques', exact: true })
      .getByRole('tab', { name: categoryTab, exact: true })
    if (await tab.isVisible()) {
      await tab.click()
      await expect(tab).toHaveAttribute('aria-selected', 'true')
    }
  }
  const checkbox = card.getByRole('checkbox')
  if ((await checkbox.isChecked()) === checked) return

  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith('/api/character/build/skills') &&
      response.request().method() === 'PUT',
  )
  const coarsePointer = await page.evaluate(
    () => window.matchMedia('(hover: none), (pointer: coarse)').matches,
  )

  if (coarsePointer) {
    // Touch taps only preview a technique; the sticky action commits the change.
    await card.locator('label:has(input[type="checkbox"])').click()
    await page
      .getByRole('button', {
        name: checked ? 'Equip technique' : 'Remove from loadout',
        exact: true,
      })
      .click()
  } else {
    await checkbox.click()
  }

  expect((await saved).status()).toBe(200)
  await expect(checkbox).toBeChecked({ checked })
}

test('Ironfist provisions normally and Skill details preserve selection on phone and desktop', async ({
  page,
}, testInfo) => {
  test.setTimeout(150000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const suffix = Date.now()
    .toString()
    .split('')
    .map((digit) => String.fromCharCode(97 + Number(digit)))
    .join('')
  await provisionAccountAndEnterCharacter({
    page,
    email: `phase4-${testInfo.project.name}-${Date.now()}@example.com`,
    password: 'Phase4-disposable-browser-2026!',
    characterName: `Roster ${suffix}`,
  })
  await page.goto('/game/nexus')
  await expect(page.locator('[data-arsenal-workspace]')).toBeVisible()
  await page.getByRole('button', { name: /Manage Disciplines/ }).click()
  const management = page.getByRole('dialog', { name: 'Discipline Management' })
  await expect(management).toBeVisible()
  await page.reload()
  await expect(management).toBeVisible()
  await selectDiscipline(management, 'Primary', 'Ironfist')
  await expect(page.getByTestId('primary-discipline-chip')).toHaveText('Ironfist')
  await management.getByRole('button', { name: 'Close', exact: true }).click()
  const attunement = page.locator('[aria-labelledby="nexus-attunement-heading"]')
  const essenceCard = attunement.locator('article').filter({ hasText: 'Hundredfold Rush' })
  await expect(essenceCard).toBeVisible()
  const essenceArtwork = essenceCard.locator('img')
  const expectedEssenceArtwork = battleSkillArtwork('essence.ironfist.hundredfold-rush')
  expect(expectedEssenceArtwork).not.toBe(BATTLE_MISSING_ARTWORK)
  await expect(essenceArtwork).toHaveAttribute('src', expectedEssenceArtwork)
  await expect(essenceArtwork).toBeVisible()
  await expect
    .poll(() => essenceArtwork.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: /Manage Techniques/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Techniques', exact: true })
  const list = page.getByTestId('learned-skill-list')
  await expect(list.getByRole('checkbox')).toHaveCount(8)
  const palm = list.locator('article').filter({ hasText: 'Counter Palm' })
  await palm.getByRole('checkbox').focus()
  await expect(dialog).toContainText('RequirementsGuard [Self]')
  await expect(page.getByTestId('technique-preview')).toContainText('Target MethodSingle [1]')
  await expect(
    page.getByTestId('technique-preview').locator('dt', { hasText: /^Range$/ }),
  ).toHaveCount(0)
  await expect(palm.getByRole('checkbox')).not.toBeChecked()
  const sweep = list.locator('article').filter({ hasText: 'Sweep' })
  await sweep.getByRole('checkbox').focus()
  await expect(page.getByTestId('technique-preview')).toContainText('Target MethodCircle')
  for (const name of ['Rising Fist', 'Sweep', 'Breakfall', 'Counter Palm']) {
    await setTechnique(page, list.locator('article').filter({ hasText: name }), true)
  }
  // The profile refresh can remount the panel. Verify the authoritative auto-save
  // by independently checking persisted selections after reload.
  await page.reload()
  await expect(dialog).toBeVisible()
  await expect(list.getByRole('checkbox', { checked: true })).toHaveCount(4)
  for (const name of ['Rising Fist', 'Sweep', 'Breakfall', 'Counter Palm']) {
    await expect(
      list.locator('article').filter({ hasText: name }).getByRole('checkbox'),
    ).toBeChecked()
  }
  await palm.getByRole('checkbox').focus()
  const overflow = await dialog.evaluate((element) => element.scrollWidth > element.clientWidth + 1)
  expect(overflow).toBe(false)
  expect(await palm.evaluate((element) => element.scrollHeight > element.clientHeight + 1)).toBe(
    false,
  )
  await testInfo.attach(`phase4-skills-${testInfo.project.name}`, {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.goto('/game/battle')
  await page.getByLabel('Battle mode').selectOption('recruit-sparring')
  const arena = page.getByLabel('AI sparring arena')
  await expect(arena).toBeVisible()
  await arena.selectOption('crossroads-court')
  await expect(arena).toHaveValue('crossroads-court')
  await arena.selectOption('terraced-yard')
  await expect(arena).toHaveValue('terraced-yard')
  await testInfo.attach(`phase4-arena-${testInfo.project.name}`, {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  for (const [id, dimensions, tiles, name] of [
    ['crossroads-court', '12x7', 84, 'Crossroads Court'],
    ['terraced-yard', '15x7', 105, 'Terraced Yard'],
  ] as const) {
    await arena.selectOption(id)
    await page.getByRole('button', { name: 'Enter Battle', exact: true }).click()
    await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)
    const root = page.locator("main[data-unified-battle='true'][data-battle-kind='pve']")
    const board = root.locator('#battlefield [data-board-auto-fit]')
    await expect(board).toHaveAttribute('data-board-auto-fit', dimensions)
    await expect(board.locator('button[aria-label^="Tile "]')).toHaveCount(tiles)
    await page.reload()
    await expect(board).toHaveAttribute('data-board-auto-fit', dimensions)
    if (id === 'crossroads-court') {
      const audioRequests: string[] = []
      const trackAudio = (request: import('@playwright/test').Request) => {
        if (/\/api\/battles\/[^/]+\/audio\?/.test(request.url())) audioRequests.push(request.url())
      }
      page.on('request', trackAudio)
      const armed = page.waitForResponse(
        (response) => response.url().endsWith('/preview') && response.request().method() === 'POST',
      )
      await root.getByRole('button', { name: 'Selected Breakfall, 35 AP', exact: true }).click()
      expect((await armed).status()).toBe(200)
      expect(audioRequests).toEqual([])
      const committed = page.waitForResponse(
        (response) => response.url().endsWith('/intents') && response.request().method() === 'POST',
      )
      const cue = page.waitForResponse((response) =>
        /\/api\/battles\/[^/]+\/audio\?/.test(response.url()),
      )
      const sound = page.waitForResponse((response) =>
        response.url().includes('/media/audio/sfx/skill-fx-v01/082-'),
      )
      await root.locator('#battlefield button[aria-label*="occupied by"]').first().click()
      const committedResponse = await committed
      expect(committedResponse.status()).toBe(200)
      const battle = (await committedResponse.json()).battle
      expect(await (await cue).json()).toEqual({
        battleVersion: battle.battleVersion,
        cues: [
          {
            assetId: `audio.skill-fx.v01.082-${(battle.battleVersion % 3) + 1}`,
            priority: 70,
          },
        ],
      })
      const assetResponse = await sound
      expect([200, 206]).toContain(assetResponse.status())
      expect(assetResponse.headers()['content-type']).toContain('audio/mpeg')
      expect((await assetResponse.body()).byteLength).toBeGreaterThan(0)
      expect(
        battle.snapshot.statusState.flatMap((row: { statuses: unknown[] }) => row.statuses),
      ).toEqual(expect.arrayContaining([expect.objectContaining({ statusId: 'guarded' })]))
      page.off('request', trackAudio)
    }
    await testInfo.attach(`phase4-${id}-${testInfo.project.name}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
    await root.getByRole('button', { name: 'Surrender', exact: true }).click()
    await page
      .getByRole('dialog', { name: 'Surrender this battle?' })
      .getByRole('button', { name: 'Confirm Surrender' })
      .click()
    const result = page.getByTestId('battle-result-overlay')
    await expect(result).toBeVisible()
    await expect(result).toContainText(name)
    await result.getByRole('button', { name: 'Return to Battle Hall' }).click()
    await page.getByLabel('Battle mode').selectOption('recruit-sparring')
  }
  expect(errors).toEqual([])
})

test('Phase 4 preserves testing access and shows advanced Skills and descriptive tradeoffs', async ({
  page,
}, testInfo) => {
  test.skip(
    process.env.AUREVANE_PV2_TEST_MODE !== '1',
    'Uses the existing isolated CI mastery fixture.',
  )
  test.setTimeout(150000)
  const suffix = Date.now()
    .toString()
    .split('')
    .map((digit) => String.fromCharCode(97 + Number(digit)))
    .join('')
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await provisionAccountAndEnterCharacter({
    page,
    email: `p4-advanced-${testInfo.project.name}-${Date.now()}@example.com`,
    password: 'P4-advanced-disposable-2026!',
    characterName: `Mastery ${suffix}`,
  })
  await page.goto('/game/nexus')
  await expect(page.locator('[data-arsenal-workspace]')).toBeVisible()
  await page.getByRole('button', { name: /Manage Disciplines/ }).click()
  const management = page.getByRole('dialog', { name: 'Discipline Management' })
  const mastery = await page.evaluate(async () => {
    const response = await fetch('/api/character/mastery')
    return { status: response.status, body: await response.json() }
  })
  expect(mastery.status).toBe(200)
  const atlasBody = mastery.body as {
    progress: Array<{
      disciplineId: string
      xp: number
      stage: number
      unlocked: boolean
      releaseUnlocked: boolean
      testingAccess: boolean
    }>
    atlas: {
      totalDisciplines: number
      publishedDisciplines: number
      testingAccess: boolean
      entries: Array<{ disciplineId: string | null; publication: 'published' | 'planned' }>
    }
  }
  expect(atlasBody.atlas.totalDisciplines).toBe(36)
  expect(atlasBody.atlas.publishedDisciplines).toBe(17)
  expect(atlasBody.atlas.testingAccess).toBe(true)
  expect(atlasBody.atlas.entries).toHaveLength(36)
  expect(atlasBody.atlas.entries.filter((entry) => entry.disciplineId === null)).toHaveLength(6)
  expect(atlasBody.progress).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        disciplineId: 'bastion',
        xp: 0,
        stage: 1,
        unlocked: true,
        releaseUnlocked: false,
        testingAccess: true,
      }),
    ]),
  )
  await management.getByRole('button', { name: 'Edit Primary Discipline', exact: true }).click()
  const primary = management.getByRole('region', {
    name: 'Primary Discipline library',
    exact: true,
  })
  await expect(
    primary.getByRole('button', { name: 'Select Bastion as Primary Discipline', exact: true }),
  ).toHaveCount(1)
  // Existing Owner-authorized testing access covers all published Disciplines without fake Mastery.
  // Earned prerequisites and 4/2/2 acquisition are independently verified in database CI.
  await selectDiscipline(management, 'Primary', 'Bastion')
  await expect(page.getByTestId('primary-discipline-chip')).toHaveText('Bastion')
  await management.getByRole('button', { name: 'Close', exact: true }).click()
  const attunement = page.locator('[aria-labelledby="nexus-attunement-heading"]')
  const essenceCard = attunement.locator('article').filter({ hasText: 'Last Bastion' })
  await expect(essenceCard).toBeVisible()
  const essenceArt = essenceCard.locator('img')
  const expectedEssenceArtwork = battleSkillArtwork('essence.bastion.last-bastion')
  expect(expectedEssenceArtwork).not.toBe(BATTLE_MISSING_ARTWORK)
  await expect(essenceArt).toHaveAttribute('src', expectedEssenceArtwork)
  await expect(essenceArt).toBeVisible()
  await expect
    .poll(() =>
      essenceArt.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0),
    )
    .toBe(true)
  await page.getByRole('button', { name: /Manage Techniques/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Techniques', exact: true })
  const list = page.getByTestId('learned-skill-list')
  await expect(list.getByRole('checkbox')).toHaveCount(8)
  const fortress = list.locator('article').filter({ hasText: 'Fortress' })
  await fortress.getByRole('checkbox').focus()
  await expect(dialog).toContainText('EffectsFortified [15%]')
  await expect(dialog.locator('dt').filter({ hasText: /^Target$/ })).toHaveCount(0)
  await expect(
    dialog
      .locator('dt')
      .filter({ hasText: /^Effects$/ })
      .locator('..'),
  ).toContainText('[Self]')
  await expect(dialog.locator('dt').filter({ hasText: /^Damage$/ })).toHaveCount(0)
  await expect(dialog).toContainText(
    'Increase Physical and Mystic Defense by 15% and deal 15% less damage.',
  )
  expect(await dialog.evaluate((element) => element.scrollWidth > element.clientWidth + 1)).toBe(
    false,
  )
  await testInfo.attach(`phase4-advanced-${testInfo.project.name}`, {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await setTechnique(page, fortress, true)
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  await page.goto('/game/battle')
  await page.getByLabel('Battle mode').selectOption('mastery-trial')
  await expect(page.getByRole('button', { name: 'Easy', exact: true })).toHaveCount(0)
  await expect(page.getByLabel('AI sparring arena')).toHaveValue('terraced-yard')
  await expect(
    page
      .getByRole('region', { name: 'Sparring Yard' })
      .getByText(/50 Mastery XP/)
      .filter({ visible: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Enter Battle', exact: true }).click()
  await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}$/)
  const root = page.locator("main[data-unified-battle='true'][data-battle-kind='pve']")
  const audioRequests: string[] = []
  page.on('request', (request) => {
    if (/\/api\/battles\/[^/]+\/audio\?/.test(request.url())) audioRequests.push(request.url())
  })
  const selfPreview = page.waitForResponse(
    (response) => response.url().endsWith('/preview') && response.request().method() === 'POST',
  )
  await root.getByRole('button', { name: 'Selected Fortress, 35 AP', exact: true }).click()
  const previewResponse = await selfPreview
  expect(previewResponse.request().postDataJSON().intent.target).toEqual({ kind: 'self' })
  const preview = (await previewResponse.json()).battlePreview.preview
  expect(preview.legal).toBe(true)
  expect(preview.projectedStatuses).toEqual(
    expect.arrayContaining([expect.objectContaining({ statusId: 'fortified' })]),
  )
  await expect(root.getByRole('progressbar', { name: 'Action Economy remaining' })).toHaveAttribute(
    'aria-valuenow',
    '100',
  )
  const committed = page.waitForResponse(
    (response) => response.url().endsWith('/intents') && response.request().method() === 'POST',
  )
  expect(audioRequests).toEqual([])
  const committedAudio = page.waitForResponse((response) =>
    /\/api\/battles\/[^/]+\/audio\?/.test(response.url()),
  )
  const playedAsset = page.waitForResponse((response) =>
    response.url().includes('/media/audio/sfx/skill-fx-v01/011-'),
  )
  await root.locator('#battlefield button:not([aria-label*="occupied by"])').first().click()
  const commitResponse = await committed
  expect(commitResponse.status()).toBe(200)
  const battle = (await commitResponse.json()).battle
  const audioResponse = await committedAudio
  expect(audioResponse.status()).toBe(200)
  expect(await audioResponse.json()).toEqual({
    battleVersion: battle.battleVersion,
    cues: [
      {
        assetId: `audio.skill-fx.v01.011-${(battle.battleVersion % 3) + 1}`,
        priority: 70,
      },
    ],
  })
  const audioAssetResponse = await playedAsset
  // HTMLAudioElement may request a byte range; 206 is successful media delivery.
  expect([200, 206]).toContain(audioAssetResponse.status())
  expect(audioAssetResponse.headers()['content-type']).toContain('audio/mpeg')
  expect((await audioAssetResponse.body()).byteLength).toBeGreaterThan(0)
  expect(
    battle.snapshot.statusState.flatMap((row: { statuses: unknown[] }) => row.statuses),
  ).toEqual(expect.arrayContaining([expect.objectContaining({ statusId: 'fortified' })]))
  await testInfo.attach(`phase4-fortress-battle-${testInfo.project.name}`, {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await root.getByRole('button', { name: 'Surrender', exact: true }).click()
  await page.getByRole('button', { name: 'Confirm Surrender', exact: true }).click()
  await expect(page.getByTestId('battle-result-overlay')).toBeVisible()
  expect(errors).toEqual([])
})

test('Chronist provisions its full testing library, Essence artwork and explicit temporal rules', async ({
  page,
}, testInfo) => {
  test.setTimeout(150000)
  const suffix = Date.now()
    .toString()
    .split('')
    .map((digit) => String.fromCharCode(97 + Number(digit)))
    .join('')
  await provisionAccountAndEnterCharacter({
    page,
    email: `p4-chronist-${testInfo.project.name}-${Date.now()}@example.com`,
    password: 'P4-chronist-disposable-2026!',
    characterName: `Chronist ${suffix}`,
  })
  await page.goto('/game/nexus')
  await expect(page.locator('[data-arsenal-workspace]')).toBeVisible()
  await page.getByRole('button', { name: /Manage Disciplines/ }).click()
  const management = page.getByRole('dialog', { name: 'Discipline Management' })
  await selectDiscipline(management, 'Primary', 'Chronist')
  await expect(page.getByTestId('primary-discipline-chip')).toHaveText('Chronist')
  await management.getByRole('button', { name: 'Close', exact: true }).click()
  const attunement = page.locator('[aria-labelledby="nexus-attunement-heading"]')
  const essenceCard = attunement.locator('article').filter({ hasText: 'Borrowed Hour' })
  await expect(essenceCard).toBeVisible()
  const artwork = essenceCard.locator('img')
  const expectedEssenceArtwork = battleSkillArtwork('essence.chronist.borrowed-hour')
  expect(expectedEssenceArtwork).not.toBe(BATTLE_MISSING_ARTWORK)
  await expect(artwork).toHaveAttribute('src', expectedEssenceArtwork)
  await expect(artwork).toBeVisible()
  await expect
    .poll(() => artwork.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBeGreaterThan(0)
  await page.getByRole('button', { name: /Manage Techniques/ }).click()
  const dialog = page.getByRole('dialog', { name: 'Techniques', exact: true })
  const list = page.getByTestId('learned-skill-list')
  await expect(list.getByRole('checkbox')).toHaveCount(8)
  const haste = list.locator('article').filter({ hasText: 'Haste' }).first()
  await haste.getByRole('checkbox').focus()
  await expect(dialog).toContainText('EffectsHaste')
  const rewind = list.locator('article').filter({ hasText: 'Rewind Step' })
  await rewind.getByRole('checkbox').focus()
  await expect(dialog).toContainText('EffectsRewind [Delayed]')
  await expect(dialog).toContainText(
    'Returns you to the tile captured when cast if legal; refunds no resources.',
  )
  await expect(dialog).toContainText('Cooldown')
  expect(await dialog.evaluate((element) => element.scrollWidth > element.clientWidth + 1)).toBe(
    false,
  )
  await testInfo.attach(`phase4-chronist-${testInfo.project.name}`, {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
})
