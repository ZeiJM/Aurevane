import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { createClient } from '@supabase/supabase-js'

import { selectDiscipline } from './discipline-library-helpers'
import { provisionAccountAndEnterCharacter } from './pv1f-test-helpers'

const rosterListSelector =
  "[data-character-directory] > section > div:last-child:has(> button):not([role='status'])"

const desktopSizes = [
  // CSS viewport for a 1920 × 1080 display at 80% browser zoom.
  { width: 2400, height: 1350 },
  { width: 1920, height: 1080 },
  { width: 1728, height: 885 },
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1280, height: 720 },
]

async function settle(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
  })
}

async function readable(locator: Locator, minimum: number) {
  await expect(locator).toBeVisible()
  expect(
    await locator.evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
  ).toBeGreaterThanOrEqual(minimum)
}

async function fit(page: Page, label: string, testInfo: TestInfo) {
  await settle(page)
  const metrics = await page.evaluate((rosterSelector) => {
    const footer = document
      .querySelector('[data-testid="authenticated-shell"] > footer')
      ?.getBoundingClientRect()
    const viewportBottom = footer?.top ?? innerHeight
    const main = document.querySelector('#game-main')!.getBoundingClientRect()
    const controls = [
      ...document.querySelectorAll<HTMLElement>(
        '#game-main button, #game-main input, #game-main select',
      ),
    ]
      // Roster entries intentionally scroll inside their bounded list. Check that list's
      // rectangle here and verify reaching its last entry separately below.
      .filter((element) => element.checkVisibility() && !element.closest(rosterSelector))
      .map((element) => ({
        text: (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().slice(0, 60),
        rect: element.getBoundingClientRect(),
      }))
    return {
      concept: Boolean(
        document.querySelector(
          '[data-character-concept], [data-training-concept], [data-hall-concept], [data-battle-concept]',
        ),
      ),
      viewport: [innerWidth, innerHeight],
      scroll: [document.documentElement.scrollWidth, document.documentElement.scrollHeight],
      footerTop: viewportBottom,
      mainBottom: main.bottom,
      rosterLists: [...document.querySelectorAll<HTMLElement>(rosterSelector)].map((list) => ({
        top: list.getBoundingClientRect().top,
        bottom: list.getBoundingClientRect().bottom,
        height: list.clientHeight,
        overflowY: getComputedStyle(list).overflowY,
      })),
      clipped: controls.filter(
        ({ rect }) =>
          rect.bottom > viewportBottom + 1 || rect.left < -1 || rect.right > innerWidth + 1,
      ),
      overflow: getComputedStyle(document.documentElement).overflowY,
    }
  }, rosterListSelector)
  console.log('desktop-experience-fit', label, JSON.stringify(metrics))
  await testInfo.attach(label, { body: await page.screenshot(), contentType: 'image/png' })
  expect
    .soft(metrics.scroll[0], `${label}: horizontal overflow`)
    .toBeLessThanOrEqual(metrics.viewport[0]! + 1)
  if (!metrics.concept) {
    expect
      .soft(metrics.scroll[1], `${label}: vertical overflow`)
      .toBeLessThanOrEqual(metrics.viewport[1]! + 1)
    expect
      .soft(metrics.mainBottom, `${label}: content frame behind footer`)
      .toBeLessThanOrEqual(metrics.footerTop + 1)
    expect.soft(metrics.clipped, `${label}: controls cut off by footer/viewport`).toEqual([])
  }
  for (const list of metrics.rosterLists) {
    expect.soft(list.top, `${label}: list top`).toBeGreaterThanOrEqual(0)
    expect
      .soft(list.bottom, `${label}: list overlaps footer`)
      .toBeLessThanOrEqual(metrics.footerTop)
    const minimumListHeight = metrics.viewport[1]! <= 600 ? 80 : 120
    expect.soft(list.height, `${label}: usable list area`).toBeGreaterThanOrEqual(minimumListHeight)
    expect.soft(list.overflowY, `${label}: list must remain scrollable`).toBe('auto')
  }
  expect
    .soft(metrics.overflow, `${label}: do not hide the scrollbar to pass this test`)
    .not.toBe('hidden')
}

async function reachable(page: Page, control: Locator) {
  await control.scrollIntoViewIfNeeded()
  const box = await control.boundingBox()
  const viewportHeight = page.viewportSize()?.height
  if (!box || viewportHeight === undefined) throw new Error('Expected control/viewport geometry')
  // Real user scrolling must be able to uncover the control within the viewport.
  if (box.y + box.height > viewportHeight)
    await page.mouse.wheel(0, box.y + box.height - viewportHeight + 32)
  await expect
    .poll(async () => {
      const rect = await control.boundingBox()
      return Boolean(rect && rect.y >= 0 && rect.y + rect.height <= viewportHeight + 1)
    })
    .toBe(true)
  await control.click({ trial: true })
}

test('desktop Profile and every Battle Hall tab fit without sacrificing readable controls', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop document layouts only')
  test.setTimeout(180_000)
  await provisionAccountAndEnterCharacter({
    page,
    email: `desktop-fit.${Date.now()}@example.com`,
    password: 'AurevaneTest!42',
    characterName: 'Experience Vanguard',
  })

  for (const size of desktopSizes) {
    await page.setViewportSize(size)
    const suffix = `${size.width}x${size.height}`
    await page.goto('/game/character')
    await expect(page.locator('[data-profile-workspace]').filter({ visible: true })).toBeVisible()
    await readable(page.getByTestId('derived-stat-movement').locator('span').first(), 13)
    await fit(page, `Profile-${suffix}`, testInfo)
    const reset = page.getByRole('button', { name: 'Reset Stats' })
    await readable(reset, 11.5)
    await reset.click({ trial: true })

    await page.goto('/game/battle')
    await expect(page.locator('#battle-launch')).toBeVisible()
    const tabs = page.getByRole('navigation', { name: 'Battle Hall sections' })
    await expect(tabs.getByRole('button', { pressed: true })).toHaveCount(1)
    expect(await tabs.innerText()).not.toMatch(/\b0[123]\b|[›>]/)
    for (const button of await tabs.getByRole('button').all()) {
      expect(await button.evaluate((element) => getComputedStyle(element).textAlign)).toBe('center')
    }
    if (size.width >= 1440) {
      const panel = await page.locator('#battle-launch').boundingBox()
      if (await page.locator('#battle-launch[data-hall-concept]').count()) {
        const main = await page.locator('#game-main').boundingBox()
        expect(panel!.x).toBeGreaterThanOrEqual(main!.x)
        expect(panel!.x + panel!.width).toBeLessThanOrEqual(main!.x + main!.width + 1)
        expect(
          panel!.height,
          'The authored Battle Hall concept must render content',
        ).toBeGreaterThan(0)
      } else {
        expect(panel!.width).toBeLessThanOrEqual(1248)
        expect(
          panel!.height,
          'An empty selection must not stretch into a blank full-height card',
        ).toBeLessThan(460)
      }
    }
    await fit(page, `AI-default-${suffix}`, testInfo)
    for (const mode of ['recruit-sparring', 'guided-fundamentals']) {
      await page.getByLabel('Battle mode').selectOption(mode)
      await readable(page.getByLabel('Battle mode'), 13)
      await fit(page, `AI-${mode}-${suffix}`, testInfo)
    }
    await tabs.getByRole('button', { name: 'PVP', exact: true }).click()
    await page.getByRole('button', { name: 'Create Lobby', exact: true }).click()
    for (const mode of ['1v1', '2v2', '3v3', '1v1v1', 'flex-teams']) {
      await page.getByLabel('Battle format').selectOption(mode)
      await readable(page.locator('[data-pvp-setting-options] button').first(), 12)
      await fit(page, `PvP-${mode}-${suffix}`, testInfo)
    }
    await page
      .getByRole('dialog', { name: 'Create Lobby' })
      .getByRole('button', { name: 'Close', exact: true })
      .click()
    await tabs.getByRole('button', { name: /Spectate/ }).click()
    await readable(page.getByPlaceholder('AVB-0000-0000'), 13)
    await fit(page, `Spectate-${suffix}`, testInfo)
  }

  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto('/game/character')
  await page.getByRole('button', { name: 'Reset Stats' }).click()
  const allocation = page.getByRole('dialog', { name: 'Redistribute Attributes' })
  await expect(allocation).toBeVisible()
  await testInfo.attach('Attributes-dialog', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await allocation.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(allocation).toBeHidden()

  await page.goto('/game/nexus')
  await expect(page.locator('[data-arsenal-workspace]')).toBeVisible()
  await page.getByTestId('primary-build-panel').getByRole('button').click()
  const disciplines = page.getByRole('dialog', { name: 'Discipline Management', exact: true })
  await expect(disciplines).toBeVisible()
  await readable(
    disciplines.getByRole('button', { name: 'Edit Primary Discipline', exact: true }),
    14,
  )
  await testInfo.attach('Disciplines-dialog', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await disciplines.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByTestId('skill-build-panel').getByRole('button').click()
  const techniques = page.getByRole('dialog', { name: 'Techniques', exact: true })
  await expect(techniques).toBeVisible()
  await readable(techniques.getByTestId('learned-skill-list').locator('small').first(), 11)
  await testInfo.attach('Techniques-dialog', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await page.setViewportSize({ width: 1280, height: 576 })
  const rail = techniques.getByTestId('technique-preview')
  await rail.evaluate((element) => {
    element.scrollTop = element.scrollHeight
  })
  const railBox = await rail.boundingBox()
  const lastRailCard = await rail.locator(':scope > *').last().boundingBox()
  expect(lastRailCard!.y + lastRailCard!.height).toBeLessThanOrEqual(
    railBox!.y + railBox!.height + 1,
  )
  await testInfo.attach('Techniques-short-window', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await techniques.getByRole('button', { name: 'Close', exact: true }).click()

  // Very short windows may scroll, but cannot trap the Character controls underneath the footer.
  await page.setViewportSize({ width: 1024, height: 576 })
  await page.goto('/game/character')
  await expect(page.locator('[data-profile-workspace]').filter({ visible: true })).toBeVisible()
  await reachable(page, page.getByRole('button', { name: 'Reset Stats' }))
  await page.goto('/game/battle')
  await page
    .getByRole('navigation', { name: 'Battle Hall sections' })
    .getByRole('button', { name: 'PVP', exact: true })
    .click()
  await page.getByRole('button', { name: 'Create Lobby', exact: true }).click()
  await page.getByLabel('Battle format').selectOption('flex-teams')
  await reachable(page, page.getByRole('button', { name: 'Create Battle Lobby' }))
})

test('desktop account, training, controls and public reading surfaces remain usable', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop shared typography and frame')
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 1366, height: 768 })
  await provisionAccountAndEnterCharacter({
    page,
    email: `desktop-pages.${Date.now()}@example.com`,
    password: 'AurevaneTest!42',
    characterName: 'Experience Wayfarer',
  })
  for (const [name, path] of [
    ['Training', '/game/training'],
    ['Controls', '/game/settings/controls'],
    ['Appearance & Title', '/game/account/titles'],
    ['Online', '/game/online'],
  ]) {
    await page.goto(path!)
    await expect(page.locator('#game-main')).toBeVisible()
    await fit(page, name!, testInfo)
  }
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/game/settings/controls')
  await fit(page, 'Controls-1440x900', testInfo)
  await page.setViewportSize({ width: 1366, height: 768 })
  await readable(page.locator('kbd').first(), 12)
  await page.goto('/game/account/titles')
  const title = page.getByRole('button', { name: /^Dawn Seeker/ })
  await reachable(page, title)
  await title.click()
  await expect(title).toHaveAttribute('aria-pressed', 'true')
  await reachable(page, page.getByRole('button', { name: 'Design sprite', exact: true }))

  for (const path of ['/game', '/game/create/1', '/news', '/manual', '/rules']) {
    await page.goto(path)
    await expect(page.locator('main')).toBeVisible()
    await settle(page)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    expect(overflow, path).toBeLessThanOrEqual(1)
    await testInfo.attach(path.replaceAll('/', '-') || 'account', {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
  }
})

test('mobile build dialogs keep readable copy and reachable actions', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Phone portal presentation')
  test.setTimeout(90_000)
  await page.setViewportSize({ width: 393, height: 740 })
  await provisionAccountAndEnterCharacter({
    page,
    email: `mobile-dialogs.${Date.now()}@example.com`,
    password: 'AurevaneTest!42',
    characterName: 'Dialog Wayfarer',
  })
  await page.goto('/game/nexus')
  await expect(page.locator('[data-arsenal-workspace]')).toBeVisible()
  for (const [panel, name] of [
    ['primary-build-panel', 'Discipline Management'],
    ['skill-build-panel', 'Techniques'],
  ]) {
    await page.getByTestId(panel!).getByRole('button').click()
    const dialog = page.getByRole('dialog', { name: name!, exact: true })
    await expect(dialog).toBeVisible()
    if (name === 'Techniques') {
      await readable(dialog.getByTestId('skill-capacity'), 11)
      await expect(dialog.getByRole('button', { name: 'Commit Selected Techniques' })).toHaveCount(
        0,
      )
      await dialog.getByTestId('technique-preview').scrollIntoViewIfNeeded()
      await testInfo.attach('mobile-techniques-actions', {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
    }
    const close = dialog.getByRole('button', { name: 'Close', exact: true })
    await close.scrollIntoViewIfNeeded()
    await close.click({ trial: true })
    expect(
      await dialog.evaluate((element) => element.scrollWidth - element.clientWidth),
    ).toBeLessThanOrEqual(1)
    await testInfo.attach(`mobile-${panel}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
    await close.click()
    await expect(dialog).toBeHidden()
  }
})

test('phone pages and pure/mixed skill controls have balanced readable layouts', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-chromium', 'Phone presentation review')
  test.setTimeout(180_000)
  await page.setViewportSize({ width: 393, height: 740 })
  await page.goto('/')
  await expect(page.getByTestId('account-shell')).toBeVisible()
  await testInfo.attach('phone-account', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await provisionAccountAndEnterCharacter({
    page,
    email: `phone-polish.${Date.now()}@example.com`,
    password: 'AurevaneTest!42',
    characterName: 'Polished Wayfarer',
  })

  for (const width of [360, 430]) {
    await page.setViewportSize({ width, height: 800 })
    for (const path of [
      '/game/character',
      '/game/battle',
      '/game/training',
      '/game/account/titles',
      '/game/settings/controls',
      '/game/online',
      '/game',
      '/game/create/1',
      '/news',
      '/manual',
      '/manual/battle-hall',
      '/rules',
    ]) {
      await page.goto(path)
      await expect(page.locator('main')).toBeVisible()
      await settle(page)
      if (path === '/game') {
        const card = page.getByRole('article').filter({ hasText: 'Polished Wayfarer' })
        const portrait = await card.locator('div:has(> .character-portrait-media)').boundingBox()
        const identity = await card.locator('div:has(> h2)').boundingBox()
        const action = await card
          .getByRole('button', { name: 'Delete Character', exact: true })
          .boundingBox()
        expect(portrait).not.toBeNull()
        expect(identity).not.toBeNull()
        expect(action).not.toBeNull()
        const conceptRoster = await page.locator('[data-character-concept="roster"]').count()
        if (conceptRoster === 0) {
          expect(
            Math.abs(
              portrait!.y + portrait!.height / 2 - (identity!.y + action!.y + action!.height) / 2,
            ),
            'The roster portrait centers against its identity and action column',
          ).toBeLessThanOrEqual(1)
        } else {
          // The approved mobile roster stacks its portrait, identity and action affordance for a
          // narrow reading flow. Keep the authored order and verify every control remains visible.
          expect(portrait!.width).toBeGreaterThan(0)
          expect(identity!.y).toBeGreaterThanOrEqual(portrait!.y - 1)
          expect(action!.y).toBeGreaterThanOrEqual(identity!.y - 1)
        }
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        path,
      ).toBeLessThanOrEqual(1)
      const copy = page.locator('main p:visible:not(.av-kicker)').first()
      if (await copy.count()) {
        expect
          .soft(
            await copy.evaluate((element) => parseFloat(getComputedStyle(element).fontSize)),
            `${path}: body copy`,
          )
          .toBeGreaterThanOrEqual(14)
      }
      await testInfo.attach(`phone-${width}${path.replaceAll('/', '-')}`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
      if (path === '/game/online') {
        await page.getByRole('button', { name: 'Show all characters', exact: true }).click()
        const directory = page.getByRole('region', { name: 'All character directory' })
        const directoryControls = page.locator('[data-online-users-heading="true"]')
        await expect(
          directoryControls.getByRole('combobox', { name: 'Class', exact: true }),
        ).toBeVisible()
        await expect(
          directoryControls.getByRole('combobox', { name: 'Sort', exact: true }),
        ).toHaveCSS('font-weight', '400')
        await expect(directory.getByRole('button').first().locator('strong')).toHaveCSS(
          'font-size',
          '14px',
        )
        await expect(directory.getByRole('button').first().locator('small')).toHaveCSS(
          'font-size',
          '12px',
        )
        await directoryControls
          .getByRole('combobox', { name: 'Sort', exact: true })
          .selectOption('alphabetical')
        await expect(
          directoryControls.getByRole('combobox', { name: 'Sort', exact: true }),
        ).toHaveValue('alphabetical')
        await testInfo.attach(`phone-${width}-all-characters`, {
          body: await page.screenshot(),
          contentType: 'image/png',
        })
      }
    }
  }

  await page.goto('/game/battle')
  await page
    .getByRole('navigation', { name: 'Battle Hall sections' })
    .getByRole('button', { name: 'PVP', exact: true })
    .click()
  await page.getByRole('button', { name: 'Create Lobby', exact: true }).click()
  await page.getByLabel('Battle format').selectOption('3v3')
  await testInfo.attach('phone-pvp-settings', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await page.getByRole('button', { name: 'Create Battle Lobby' }).click()
  const lobby = page.locator('[role="dialog"][aria-labelledby="pvp-lobby-title"]')
  await expect(lobby).toBeVisible()
  await testInfo.attach('phone-pvp-lobby', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await lobby.getByRole('button', { name: 'Close Lobby', exact: true }).click()
  await expect(lobby).toBeHidden()
  await page.goto('/game/character')

  await page.getByTestId('derived-stat-maxHp').click()
  const statPopover = page.getByTestId('profile-detail-popover')
  await expect(statPopover).toBeVisible()
  await testInfo.attach('phone-stat-details', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await page.keyboard.press('Escape')
  await expect(statPopover).toHaveCount(0)

  await page.getByRole('button', { name: 'Reset Stats' }).click()
  const attributeDialog = page.getByRole('dialog', { name: 'Redistribute Attributes' })
  await expect(attributeDialog).toBeVisible()
  await testInfo.attach('phone-attributes', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await attributeDialog.getByRole('button', { name: 'Close', exact: true }).click()
  await expect(attributeDialog).toBeHidden()

  const audio = page.locator('[data-audio-workspace]')
  for (const width of [360, 430, 1366]) {
    await page.setViewportSize({ width, height: 800 })
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    const accountMenu = page.getByRole('menu', { name: 'Account menu' })
    const audioAction = accountMenu.getByRole('menuitem', { name: 'Audio', exact: true })
    const controlsAction = accountMenu.getByRole('menuitem', {
      name: 'Controls & Keybinds',
      exact: true,
    })
    await expect(audioAction).toBeVisible()
    await expect(accountMenu.getByRole('button', { name: 'Sound settings' })).toHaveCount(0)
    const audioActionBounds = await audioAction.boundingBox()
    const controlsActionBounds = await controlsAction.boundingBox()
    expect(Math.abs(audioActionBounds!.height - controlsActionBounds!.height)).toBeLessThanOrEqual(
      1,
    )
    expect(Math.abs(audioActionBounds!.width - controlsActionBounds!.width)).toBeLessThanOrEqual(1)
    await testInfo.attach(`phone-account-menu-${width}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })

    await expect(audioAction).toHaveAttribute('href', '/game/settings/audio')
    await audioAction.click()
    await expect(page).toHaveURL(/\/game\/settings\/audio$/)
    await expect(page.getByRole('dialog', { name: 'Audio settings' })).toHaveCount(0)
    await expect(audio).toBeVisible()
    const bounds = await audio.boundingBox()
    expect(bounds!.x).toBeGreaterThanOrEqual(0)
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1)
    await expect(audio.getByRole('heading', { name: 'Volume settings', exact: true })).toBeVisible()
    await expect(audio.getByRole('heading', { name: 'Now playing', exact: true })).toBeVisible()
    await expect(audio.getByText('Soundscape', { exact: true })).toHaveCount(0)
    await expect(audio.getByRole('button', { name: 'Close audio settings' })).toHaveCount(0)
    await expect(audio.getByText(/locked until/i)).toHaveCount(0)
    await expect(audio.getByTestId('audio-unlock')).toHaveCount(0)
    await expect(page.getByTestId('audio-settings')).toHaveAttribute('data-audio-state', 'ready')
    await audio.getByTestId('audio-volume-music').fill('37')
    await audio.getByTestId('audio-volume-sfx').fill('23')
    await expect(audio.getByTestId('audio-volume-music')).toHaveValue('37')
    await expect(audio.getByTestId('audio-volume-sfx')).toHaveValue('23')
    await expect(audio.getByTestId('audio-volume-master')).toHaveCount(0)
    await expect(audio.getByTestId('audio-volume-ambience')).toHaveCount(0)
    await expect(audio.getByTestId('audio-volume-ui')).toHaveCount(0)
    await expect(audio.getByTestId('audio-test-tone')).toHaveCount(0)
    await expect(audio.getByTestId('audio-mute')).toBeVisible()
    await testInfo.attach(`audio-${width}`, {
      body: await page.screenshot(),
      contentType: 'image/png',
    })
    await page.goto('/game/character')
    await expect(audio).toHaveCount(0)
  }
  await page.setViewportSize({ width: 360, height: 800 })
  const phoneNavigation = page.getByRole('navigation', {
    name: 'Primary game navigation',
    exact: true,
  })
  await expect(phoneNavigation).toBeVisible()
  await testInfo.attach('phone-navigation', {
    body: await page.screenshot(),
    contentType: 'image/png',
  })
  await page.goto('/game/nexus')
  await expect(page.locator('[data-arsenal-workspace]')).toBeVisible()
  for (const mixed of [false, true]) {
    if (mixed) {
      const characterId = (await page.context().cookies()).find(
        (cookie) => cookie.name === 'aurevane_selected_character',
      )!.value
      const admin = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SECRET_KEY!,
        { auth: { persistSession: false, autoRefreshToken: false } },
      )
      const { error } = await admin.rpc('record_character_discipline_mastery_v1', {
        p_character_id: characterId,
        p_discipline_id: 'lifebinder',
        p_source_kind: 'system',
        p_source_id: 'browser-proof.mobile-polish',
      })
      if (error) throw error
      await page.reload()
      await page.getByTestId('primary-build-panel').getByRole('button').click()
      const discipline = page.getByRole('dialog', { name: 'Discipline Management' })
      await selectDiscipline(discipline, 'Secondary', 'Lifebinder')
      await expect(page.getByRole('status')).toContainText('Discipline changes committed.')
      await testInfo.attach('phone-discipline-preview', {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
      await discipline.getByRole('button', { name: 'Close', exact: true }).click()
    }
    for (const width of [360, 393, 1366]) {
      await page.setViewportSize({ width, height: 800 })
      if (width < 760) {
        await page.evaluate(() => {
          document.querySelector('#game-main')?.scrollTo(0, 0)
          window.scrollTo(0, 0)
        })
        await settle(page)
        const dock = await page.locator('[data-av-game-rail]').boundingBox()
        expect(dock).not.toBeNull()
        expect(dock!.width).toBeGreaterThan(0)
        expect(dock!.height).toBeGreaterThan(0)
        await expect(
          page.getByRole('navigation', { name: 'Primary game navigation', exact: true }),
        ).toBeVisible()
        await testInfo.attach(`phone-hero-${width}-${mixed}`, {
          body: await page.screenshot(),
          contentType: 'image/png',
        })
      }
      await page.getByTestId('skill-build-panel').getByRole('button').click()
      const dialog = page.getByRole('dialog', { name: 'Techniques', exact: true })
      await expect(dialog).toBeVisible()
      await settle(page)
      const findings = await dialog.evaluate((element) => {
        const canvas = document.createElement('canvas')
        const context = canvas.getContext('2d')!
        function luminance(color: string) {
          context.clearRect(0, 0, 1, 1)
          context.fillStyle = color
          context.fillRect(0, 0, 1, 1)
          const values = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((c) => {
            const v = c / 255
            return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
          })
          return values[0]! * 0.2126 + values[1]! * 0.7152 + values[2]! * 0.0722
        }
        const text = [
          ...element.querySelectorAll<HTMLElement>(
            '[data-testid="skill-capacity"] span, [data-testid="skill-capacity"] strong, small, p',
          ),
        ].filter((e) => e.checkVisibility())
        function surfaceBackground(node: HTMLElement): string {
          let current: HTMLElement | null = node
          while (current) {
            const background = getComputedStyle(current).backgroundColor
            if (background !== 'rgba(0, 0, 0, 0)' && background !== 'transparent') return background
            current = current.parentElement
          }
          return getComputedStyle(element).backgroundColor
        }
        return text.map((e) => ({
          text: e.textContent,
          size: parseFloat(getComputedStyle(e).fontSize),
          color: getComputedStyle(e).color,
          background: surfaceBackground(e),
          className: e.className,
          contrast: (() => {
            const foreground = luminance(getComputedStyle(e).color)
            const background = luminance(surfaceBackground(e))
            return (
              (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)
            )
          })(),
        }))
      })
      for (const item of findings) {
        expect(
          item.contrast,
          `${item.text} (${item.color} on ${item.background}; ${item.className}): contrast against its rendered surface`,
        ).toBeGreaterThanOrEqual(4.5)
        expect(item.size, `${item.text}: minimum label size`).toBeGreaterThanOrEqual(11)
      }
      // On phones, category tabs deliberately hide the two inactive skill libraries.
      const skillLibrary = dialog.getByTestId('learned-skill-list')
      const tabs =
        width <= 820 ? ['Discipline 1', ...(mixed ? ['Discipline 2'] : []), 'Support'] : [null]
      for (const category of tabs) {
        if (category) {
          const tab = dialog.getByRole('tab', { name: category, exact: true })
          await tab.click()
          await expect(tab).toHaveAttribute('aria-selected', 'true')
        }
        for (const card of await skillLibrary.locator('article:visible').all()) {
          for (const tag of await card.locator('small:visible').all()) {
            await expect(tag).toHaveCSS('font-size', '11px')
          }
          const title = await card.locator('label strong').boundingBox()
          await expect(card.locator('[data-favorite-technique-star]')).toHaveCount(0)
          expect(title).not.toBeNull()
          expect(title!.x).toBeGreaterThanOrEqual(0)
          expect(title!.width).toBeGreaterThan(0)
        }
      }
      await testInfo.attach(`skills-${width}-${mixed ? 'mixed' : 'pure'}`, {
        body: await page.screenshot(),
        contentType: 'image/png',
      })
      await dialog.getByRole('button', { name: 'Close', exact: true }).click()
    }
  }
})

test('supplementary presence never blocks primary rail navigation', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Shared navigation regression')
  test.setTimeout(60_000)
  await provisionAccountAndEnterCharacter({
    page,
    email: `navigation.${Date.now()}@example.com`,
    password: 'AurevaneTest!42',
    characterName: 'Experience Navigator',
  })
  let releasePresence!: () => void
  let releaseNavigation!: () => void
  const presenceGate = new Promise<void>((resolve) => {
    releasePresence = resolve
  })
  const navigationGate = new Promise<void>((resolve) => {
    releaseNavigation = resolve
  })
  let presenceRequests = 0
  await page.route('**/api/presence', async (route) => {
    if (route.request().method() === 'POST') presenceRequests += 1
    await presenceGate
    await route.fulfill({ json: { count: 7 } }).catch(() => undefined)
  })
  try {
    await page.goto('/game/character')
    await expect(page.locator('[data-profile-workspace]').filter({ visible: true })).toBeVisible()
    await expect(page.getByRole('menu', { name: 'Account menu' })).toBeHidden()
    await expect.poll(() => presenceRequests).toBe(1)
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    const accountMenu = page.getByRole('menu', { name: 'Account menu' })
    await expect(accountMenu.getByText('Welcome back, Experience Navigator.')).toBeVisible()
    await expect(page.getByLabel('Loading online count')).toHaveText('—')
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    await page.evaluate(() => {
      ;(window as Window & { navigationProbe?: string }).navigationProbe = 'preserved'
    })
    await page.route('**/game/battle?*', async (route) => {
      if (route.request().headers()['rsc'] === '1') await navigationGate
      await route.continue()
    })
    await page
      .getByRole('navigation', { name: 'Primary game navigation', exact: true })
      .getByRole('link', { name: /Arena/ })
      .click()
    releaseNavigation()
    await expect(page).toHaveURL(/\/game\/battle$/)
    await expect(page.locator('#battle-launch')).toBeVisible()
    expect(
      await page.evaluate(() => (window as Window & { navigationProbe?: string }).navigationProbe),
    ).toBe('preserved')
    releasePresence()
    await page.getByRole('button', { name: 'Account', exact: true }).click()
    const finalAccountMenu = page.getByRole('menu', { name: 'Account menu' })
    await expect(finalAccountMenu.getByText('Welcome back, Experience Navigator.')).toBeVisible()
    await expect(finalAccountMenu.getByRole('link', { name: /Online Users/ })).toContainText('7')
    expect(presenceRequests).toBe(1)
  } finally {
    releaseNavigation()
    releasePresence()
  }
})

test('a large desktop character directory stays inside the page and every entry is reachable', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chromium', 'Desktop list containment')
  test.setTimeout(90_000)
  await provisionAccountAndEnterCharacter({
    page,
    email: `directory-fit.${Date.now()}@example.com`,
    password: 'AurevaneTest!42',
    characterName: 'Directory Navigator',
  })
  // Only the public cosmetic directory response is stubbed. Auth and page rendering remain real.
  // Use one timestamp so a millisecond boundary cannot change the last-seen sort order.
  const directoryTimestamp = new Date().toISOString()
  const characters = Array.from({ length: 60 }, (_, index) => ({
    characterId: `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
    name: `Adventurer ${String(index + 1).padStart(2, '0')}`,
    level: 10,
    xp: index * 1000,
    lastSeenAt: directoryTimestamp,
    portraitRef: null,
    disciplineId: index % 2 === 0 ? 'vanguard' : 'lifebinder',
    personalTitle: null,
    imageUrl: null,
    isOnline: index % 2 === 0,
  }))
  await page.route('**/api/presence/directory', (route) => route.fulfill({ json: { characters } }))
  for (const size of [
    { width: 1366, height: 768 },
    { width: 1024, height: 576 },
  ]) {
    await page.setViewportSize(size)
    await page.goto('/game/online')
    await page.getByRole('button', { name: 'Show all characters' }).click()
    const list = page.locator(rosterListSelector)
    await expect(list.getByRole('button')).toHaveCount(60)
    await fit(page, `Directory-60-${size.width}x${size.height}`, testInfo)
    await readable(page.getByRole('button', { name: 'Show online only' }), 12)
    await expect
      .poll(() => list.evaluate((el) => el.scrollHeight - el.clientHeight))
      .toBeGreaterThan(0)
    const last = list.getByRole('button').last()
    await expect(last.locator('strong')).toHaveText('Adventurer 60')
    await list.hover()
    await page.mouse.wheel(0, 100_000)
    await expect(last).toBeInViewport({ ratio: 1 })
    const scroll = await page.evaluate(() => window.scrollY)
    expect(scroll).toBe(0)
    await last.click()
    const profileButton = page.getByRole('button', { name: 'View Profile', exact: true })
    await profileButton.click()
    const dialog = page.getByRole('dialog', { name: 'Adventurer 60', exact: true })
    await expect(dialog).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(profileButton).toBeFocused()
    // Focusing a card must also reveal it to keyboard users in the internal scroller.
    await list.getByRole('button').first().focus()
    await expect(list.getByRole('button').first()).toBeInViewport({ ratio: 1 })
    await page.getByRole('combobox').first().selectOption('vanguard')
    await expect(list.getByRole('button')).toHaveCount(30)
    await fit(page, `Directory-filtered-${size.width}x${size.height}`, testInfo)
  }
})
