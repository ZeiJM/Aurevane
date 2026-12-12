import { sectorDisplayNumber } from '../src/world/coordinate-label'
import {
  openMapSettings,
  closeMapSettings,
  openWorldTab,
  closeWorldDrawer,
  openKeyLocations,
  selectKeyLocation,
} from './world-map-settings-helpers'
import {
  worldKeyLocations,
  worldReachableTravelDestination,
} from '../src/components/world/world-travel-points'
import { observeWorldRead, readWorldSnapshot } from './world-read-observation'
import { cleanupWorldPresenceFixtures } from './world-presence-diagnostics'
import { hashWorldBackingPixels, startWorldFrameCounting } from './world-render-diagnostics'
import { clickWorldGroundSequence } from './world-ground-click-sequence'
import { createHash, randomUUID } from 'node:crypto'
import {
  gateWorldMutationDefinition,
  diagnoseWorldEquipmentDefinition,
  parseWorldEquipmentErrors,
  parseWorldEquipmentLockHolders,
  WORLD_MUTATION_GATE_SIGNATURES,
} from './world-contention-gate'
import { writeFileSync } from 'node:fs'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import {
  expect,
  test,
  type APIResponse,
  type Page,
  type Route,
  type Response as BrowserResponse,
  type TestInfo,
} from '@playwright/test'
import type { SetPracticePlanRequest } from '@aurevane/validation/player/wayfarers-practice'
import { provisionAccountAndEnterCharacter, openOfflineTraining } from './pv1f-test-helpers'
import { STEP_MS, WORLD_REGIONS } from '../src/world/catalog'
import { newWorldState, samePosition } from '../src/world/travel'
import { FERRY_MAINLAND_DOCK, FERRY_SHORE_VECTOR, FERRY_TERMINAL_NAMES } from '../src/world/ferry'
import { OFFSHORE_DISCOVERY } from '../src/world/discovery-sites'
import type { WorldView } from '../src/world/types'
import { verifyWorldPresentation, registerWorldInputCases } from './world-presentation-case'
import { verifyWorldScenePresence, verifyWorldInstantActions } from './world-presence-case'
import { sectorMapOrigin } from '../src/world/topology'
import { FERRY_ROW_SCALE, projectMapPoint } from '../src/components/world/map-projection'
import { worldRenderTerrain } from '../src/components/world/map-render-terrain'
import { registerWorldLandscapeCases } from './world-landscape-case'
import { registerWorldArtReviewCases } from './world-art-review-case'
import { registerWorldMapCorrectionCases } from './world-map-correction-case'
import { registerWorldMultiplayerLoadCase } from './world-multiplayer-load-case'
import type { CharacterBuildContext } from '../src/server/character/character-build-service'

const runtimeErrors = new WeakMap<Page, string[]>()
const caseFixtures = new WeakMap<TestInfo, Map<string, Page>>()
test.beforeEach(({ page }, info) => {
  const errors: string[] = []
  runtimeErrors.set(page, errors)
  caseFixtures.set(info, new Map())
  page.on('pageerror', (error) => errors.push(error.message))
})
test.afterEach(async ({ page }, info) => {
  const fixtures = [...(caseFixtures.get(info) ?? new Map<string, Page>())]
  // Closing a browser alone leaves its offline character selectable for ten
  // minutes. Retire only this case's fixtures after their heartbeats stop.
  const cleanupErrors: string[] = []
  for (let i = 0; i < fixtures.length; i += 2) {
    const pair = fixtures.slice(i, i + 2)
    cleanupErrors.push(
      ...(await cleanupWorldPresenceFixtures(
        pair.map(([characterId]) => characterId),
        pair.map(([, fixturePage]) => async () => {
          if (!fixturePage.isClosed()) await fixturePage.close()
        }),
        sql,
      )),
    )
  }
  caseFixtures.delete(info)
  expect(runtimeErrors.get(page) ?? []).toEqual([])
  expect(cleanupErrors, 'Atlas case must retire its own presence fixtures').toEqual([])
})

async function verifyPlacePortraits(page: Page) {
  const portraits = page
    .getByRole('tabpanel', { name: 'Places', exact: true })
    .locator('span[aria-hidden="true"][style*="/media/art/world/runtime/"]')
  await expect(portraits.first()).toBeVisible()
  for (const portrait of await portraits.all()) {
    const metrics = await portrait.evaluate(async (element) => {
      const style = getComputedStyle(element)
      const image = new Image()
      image.src = style.backgroundImage.slice(5, -2)
      await image.decode()
      const bounds = element.getBoundingClientRect()
      return {
        width: bounds.width,
        height: bounds.height,
        radius: style.borderRadius,
        border: style.borderWidth,
        pixels: image.naturalWidth * image.naturalHeight,
      }
    })
    expect(metrics.width).toBeCloseTo(36, 2)
    expect(metrics.height).toBeCloseTo(36, 2)
    expect(parseFloat(metrics.radius)).toBeGreaterThanOrEqual(8)
    expect(metrics.border).toBe('2px')
    expect(metrics.pixels).toBeGreaterThan(1_000_000)
  }
}

function localDatabase(): string {
  const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://invalid').hostname
  if (!['127.0.0.1', 'localhost'].includes(host))
    throw new Error('Atlas acceptance requires disposable local Supabase.')
  const container = execFileSync(
    'docker',
    ['ps', '--filter', 'name=supabase_db_', '--format', '{{.Names}}'],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n')[0]
  if (!container) throw new Error('Local test database is unavailable.')
  return container
}
function sql(query: string): string {
  return execFileSync(
    'docker',
    [
      'exec',
      localDatabase(),
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-Atqc',
      query,
    ],
    { encoding: 'utf8' },
  ).trim()
}
// Travel retains its account-lock gate. Attack tests pause only these disposable
// characters at mutation RPC entry after preparation, before unchanged authority
// locks; inventory preparation must not contend against a fabricated account lock.
async function contend(
  characterIds: string[],
  send: () => Promise<APIResponse>[],
  whileBlocked?: () => Promise<void>,
  afterPreparation = false,
  diagnosticPath?: string,
) {
  for (const id of characterIds) expect(id).toMatch(/^[0-9a-f-]{36}$/)
  const application = `atlas-gate-${randomUUID()}`
  const gate = spawn(
    'docker',
    [
      'exec',
      '-e',
      `PGAPPNAME=${application}`,
      localDatabase(),
      'psql',
      '-v',
      'ON_ERROR_STOP=1',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-Atqc',
      afterPreparation
        ? `begin; select pg_advisory_xact_lock(hashtextextended('${application}',0)); select pg_sleep(45); rollback;`
        : `begin; select pg_advisory_xact_lock(hashtextextended(user_id::text,1)) from public.characters where id in (${characterIds.map((id) => `'${id}'::uuid`).join(',')}) order by user_id; select pg_sleep(45); rollback;`,
    ],
    { stdio: 'ignore' },
  )
  const closed = new Promise<void>((resolve) => {
    gate.once('exit', () => resolve())
    gate.once('error', () => resolve())
  })
  let pending: Promise<APIResponse>[] = []
  const originalDefinitions: string[] = []
  const diagnosticsSince = new Date().toISOString()
  try {
    if (afterPreparation && diagnosticPath) {
      const definition = sql(
        "select pg_get_functiondef('public.read_character_battle_equipment_v1(uuid,uuid)'::regprocedure)",
      )
      originalDefinitions.push(definition)
      sql(diagnoseWorldEquipmentDefinition(definition, application, characterIds))
    }
    if (afterPreparation)
      for (const signature of WORLD_MUTATION_GATE_SIGNATURES) {
        const definition = sql(`select pg_get_functiondef('${signature}'::regprocedure)`)
        originalDefinitions.push(definition)
        sql(gateWorldMutationDefinition(definition, application, characterIds))
      }
    await expect
      .poll(
        () =>
          sql(
            `select count(*) from pg_stat_activity where application_name='${application}' and wait_event='PgSleep'`,
          ),
        { timeout: 10000 },
      )
      .toBe('1')
    pending = send()
    // Register rejection handlers immediately while the requests are blocked.
    const completed = Promise.allSettled(pending)
    await expect
      .poll(
        () =>
          Number(
            sql(
              `select count(distinct waiter.pid) from pg_locks waiter join pg_locks holder on waiter.locktype=holder.locktype and waiter.database=holder.database and waiter.classid=holder.classid and waiter.objid=holder.objid and waiter.objsubid=holder.objsubid join pg_stat_activity activity on activity.pid=holder.pid where holder.granted and not waiter.granted and holder.locktype='advisory' and activity.application_name='${application}'`,
            ),
          ),
        { timeout: 10000 },
      )
      .toBe(pending.length)
    await whileBlocked?.()
    sql(
      `select pg_terminate_backend(pid) from pg_stat_activity where application_name='${application}'`,
    )
    await completed
    return await Promise.all(pending)
  } finally {
    // Terminate only the uniquely named test-owned connection, even on failure.
    sql(
      `select pg_terminate_backend(pid) from pg_stat_activity where application_name='${application}'`,
    )
    const outcomes = await Promise.allSettled(pending)
    try {
      if (diagnosticPath) {
        const responses = await Promise.all(
          outcomes.map(async (outcome) => {
            if (outcome.status === 'rejected') return { transportRejected: true }
            const response = outcome.value
            const body = await response.json().catch(() => null)
            return { status: response.status(), errorCode: body?.error?.code ?? null }
          }),
        )
        const logs = spawnSync('docker', ['logs', '--since', diagnosticsSince, localDatabase()], {
          encoding: 'utf8',
          maxBuffer: 8 * 1024 * 1024,
        })
        const equipmentErrors = parseWorldEquipmentErrors(
          `${logs.stdout ?? ''}\n${logs.stderr ?? ''}`,
          application,
        )
        const diagnostic = {
          afterPreparation,
          responses,
          databaseLogCapture: logs.status === 0,
          equipmentErrors,
        }
        // Keep the original response/error evidence even if holder decoding fails.
        writeFileSync(diagnosticPath, JSON.stringify(diagnostic, null, 2))
        const equipmentLockHolders = parseWorldEquipmentLockHolders(
          `${logs.stdout ?? ''}\n${logs.stderr ?? ''}`,
          application,
        )
        writeFileSync(
          diagnosticPath,
          JSON.stringify({ ...diagnostic, equipmentLockHolders }, null, 2),
        )
      }
    } finally {
      try {
        for (const definition of originalDefinitions) sql(definition)
      } finally {
        await closed
      }
    }
  }
}

async function enter(page: Page) {
  const name = `Atlas ${randomUUID()
    .replaceAll('-', '')
    .slice(0, 12)
    .replace(/[0-9]/g, (d) => String.fromCharCode(65 + Number(d)))}`
  await provisionAccountAndEnterCharacter({
    page,
    email: `atlas-${randomUUID()}@example.com`,
    password: 'Atlas-browser-2026!',
    characterName: name,
  })
  const fixture = JSON.parse(
    sql(
      `select jsonb_build_object('characterId',c.id,'state',public.read_world_state_v1(c.user_id,c.id,'${JSON.stringify({ ...newWorldState(), safe: false })}'::jsonb)) from public.characters c where c.name='${name}';`,
    ),
  )
  caseFixtures.get(test.info())!.set(fixture.characterId, page)
  await page
    .getByRole('navigation', { name: 'Primary game navigation', exact: true })
    .getByRole('link', { name: /World/ })
    .click()
  await expect(page.locator('[data-world-workspace]')).toBeVisible()
  return name
}
async function world(page: Page): Promise<WorldView> {
  // Playwright uses this only to retry a socket reset on the observation GET.
  return readWorldSnapshot(await page.request.get('/api/world', { maxRetries: 1 }))
}
function place(characterId: string, sectorId: string, x: number, y: number, safe = false) {
  // Fixture setup only; all exercised commands still pass through real auth and server authority.
  sql(
    `update app_private.character_world_state set state = state || '${JSON.stringify({ position: { sectorId, x, y }, safe, route: [], nextStepAt: null, routeObjectiveId: null })}'::jsonb where character_id='${characterId}'::uuid;`,
  )
}
async function capture(page: Page, info: TestInfo, name: string) {
  await page.screenshot({
    path: info.outputPath(`${name}.png`),
    fullPage: true,
    animations: 'disabled',
  })
}

async function openJournal(page: Page) {
  // The Missions tab of the right-hand panel shows the former Journal.
  await openWorldTab(page, /Missions/)
  await expect(page.getByRole('tabpanel', { name: /Missions/ })).toBeVisible()
}
async function reloadWorld(page: Page) {
  await page.reload()
  await openJournal(page)
}
async function expectLocation(page: Page, name: string) {
  await expect(page.getByRole('button', { name: /Open world atlas/ })).toContainText(name, {
    timeout: 15000,
  })
}
// The quick sector field reviews the same server-validated travel path as the side panel.
async function reviewSectorTravel(page: Page, sectorId: string) {
  const charted = (await world(page)).atlas?.find((cell) => cell.id === sectorId && cell.charted)
  expect(charted).toBeDefined()
  const sectorNumber = sectorDisplayNumber(charted)!
  const field = page.getByRole('textbox', { name: 'Sector number', exact: true })
  if (!(await field.isVisible()))
    await page.getByRole('tab', { name: 'Locations', exact: true }).click()
  await expect(field).toBeVisible()
  await field.fill(String(sectorNumber))
  await field.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Confirm world travel' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Travel here', exact: true }).click()
  const confirm = page.getByRole('button', { name: 'Confirm travel', exact: true })
  await expect(confirm).toBeInViewport()
  await confirm.click()
}
// Exercise actual canvas picking or the globe's charted-destination controls.
async function stageWalk(
  page: Page,
  destination: WorldView['position'],
  snapshot?: Pick<WorldView, 'sectors'>,
) {
  const current = snapshot ?? (await world(page))
  const sector = current.sectors.find((s) => s.id === destination.sectorId)
  if (!sector) {
    await page.getByRole('button', { name: /Open world atlas/ }).click()
    await reviewSectorTravel(page, destination.sectorId)
    return
  }
  const canvas = page.locator('canvas[data-world-stage]')
  await expect(canvas).toHaveAttribute('data-tile-size', /\d/)
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0)
  const box = (await canvas.boundingBox())!
  const metrics = await canvas.evaluate((el) => ({
    x: Number(el.dataset.cameraX),
    y: Number(el.dataset.cameraY),
    tile: Number(el.dataset.tileSize),
  }))
  const origin = sectorMapOrigin(sector, metrics.x)
  const { x, y } = projectMapPoint(
    { x: origin.x + destination.x + 0.5, y: origin.y + destination.y + 0.5 },
    metrics,
    { x: 0, y: 0 },
    metrics.tile,
    box.width,
    box.height,
    sector.id.startsWith('ferry:') ? FERRY_ROW_SCALE : 1,
  )
  if (x <= 0 || x >= box.width || y <= 0 || y >= box.height) {
    await page.getByRole('button', { name: /Open world atlas/ }).click()
    await reviewSectorTravel(page, destination.sectorId)
    return
  }
  expect(x).toBeGreaterThan(0)
  expect(x).toBeLessThan(box.width)
  expect(y).toBeGreaterThan(0)
  expect(y).toBeLessThan(box.height)
  // The camera follows the traveller every frame. Locator.click's actionability
  // wait can age these measured coordinates by several tiles during a replan.
  // The canvas is already visible/bounded above; send the real mouse click now.
  if (touch) await page.touchscreen.tap(box.x + x, box.y + y)
  else await page.mouse.click(box.x + x, box.y + y)
}

test('the World page is the scenic map stage inside the shared shell, with Missions panel and globe', async ({
  page,
}, info) => {
  test.setTimeout(120000)
  const name = await enter(page)
  const initial = await world(page)
  expect(initial.sectors.length).toBeLessThanOrEqual(25)
  expect(initial.atlas!.length).toBeGreaterThan(150)
  for (const region of WORLD_REGIONS)
    expect(initial.atlas!.some((s) => s.id === region.id)).toBe(true)
  expect(JSON.stringify(initial)).not.toContain('survey-01')
  const rail = page.locator('[data-av-game-rail]')
  await expect(rail).toBeVisible()
  const railBox = (await rail.boundingBox())!
  if (info.project.name === 'mobile-chromium') {
    await expect(
      page.getByRole('navigation', { name: 'Primary game navigation', exact: true }),
    ).toBeVisible()
    expect(railBox.height).toBeLessThan(100)
  } else {
    const header = page.locator('[data-av-site-header]')
    const account = header.getByRole('button', { name: 'Account', exact: true })
    await expect(account).toContainText(name)
    await account.click()
    const identity = header
      .getByRole('menu', { name: 'Account menu' })
      .getByTestId('character-rail-profile')
    await expect(identity).toBeVisible()
    const identityBox = (await identity.boundingBox())!
    for (const content of [
      identity.locator('[data-character-identity-copy] > strong').filter({ hasText: name }),
      identity.locator('[data-character-resource="hp"]'),
      identity.locator('[data-character-resource="mp"]'),
    ]) {
      const bounds = (await content.boundingBox())!
      expect(bounds.x).toBeGreaterThanOrEqual(identityBox.x)
      expect(bounds.y).toBeGreaterThanOrEqual(identityBox.y)
      expect(bounds.x + bounds.width).toBeLessThanOrEqual(identityBox.x + identityBox.width)
      expect(bounds.y + bounds.height).toBeLessThanOrEqual(identityBox.y + identityBox.height)
    }
    await account.click()
    const [masthead, main] = await Promise.all([
      header.boundingBox(),
      page.locator('#game-main').boundingBox(),
    ])
    expect(masthead!.width).toBeCloseTo(main!.width, 0)
    expect(masthead!.y + masthead!.height).toBeCloseTo(main!.y, 0)
    expect(railBox.y + railBox.height).toBeLessThanOrEqual(main!.y + 1)
  }
  await expectLocation(page, 'Verdant Expanse')
  await expect(page.locator('canvas[data-world-stage]')).toBeVisible()
  await expect(page.locator('[data-world-workspace] header')).toContainText('UTC')
  await expect(page.getByRole('tab', { name: /^Nearby/ })).toBeVisible()
  const chat = page.locator('[data-world-chat]')
  if (info.project.name === 'mobile-chromium') {
    await expect(
      page.getByRole('button', { name: /^(Details|Close details|Close chat)$/ }),
    ).toHaveCount(0)
    for (const name of [/^Nearby/, /^Places$/, /^Missions/]) {
      await openWorldTab(page, name)
      const tab = page.getByRole('tab', { name })
      await expect(tab).toHaveAttribute('aria-selected', 'true')
      await tab.click()
      await expect(tab).toHaveAttribute('aria-selected', 'false')
      await expect(page.locator('#world-panel')).toBeHidden()
    }
    const chatAction = page.getByRole('tab', { name: /^Activity/ })
    const actionBox = (await chatAction.boundingBox())!
    const dock = (await rail.boundingBox())!
    expect(actionBox.y).toBeGreaterThan(page.viewportSize()!.height / 2)
    expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(dock.y)
    await expect(chat).toBeHidden()
    await chatAction.click()
    await expect(chat.getByRole('log')).toBeVisible()
    await chatAction.click()
    await expect(chat).toBeHidden()
    await chatAction.click()
    await expect(chat.getByRole('log')).toBeVisible()
    await page.getByRole('tab', { name: /^Nearby/ }).click()
    await expect(chat).toBeHidden()
    await expect(page.getByRole('tabpanel', { name: /^Nearby/ })).toBeVisible()
  } else {
    await expect(chat.getByRole('log')).toBeVisible()
    const [banner, tabs, map, chatBox] = await Promise.all([
      page.locator('[data-world-map-header]').boundingBox(),
      page.getByRole('tablist', { name: 'World details' }).boundingBox(),
      page.locator('[data-world-stage]').boundingBox(),
      chat.boundingBox(),
    ])
    expect(Math.abs(banner!.y - tabs!.y)).toBeLessThanOrEqual(2)
    expect(Math.abs(map!.y + map!.height - chatBox!.y - chatBox!.height)).toBeLessThanOrEqual(2)
    await page.getByRole('tab', { name: 'Places', exact: true }).click()
    await expect(page.getByRole('tabpanel', { name: 'Places', exact: true })).toBeVisible()
    await expect(chat.getByRole('log')).toBeVisible()
    await page.getByRole('tab', { name: /^Nearby/ }).click()
  }
  await expect(page.getByText('Protected settlement', { exact: true })).toHaveCount(0)
  await expect(page.locator('[data-world-workspace] footer')).toHaveCount(0)
  if (info.project.name === 'mobile-chromium') await closeWorldDrawer(page)
  const stageBox = (await page.locator('[data-world-stage]').boundingBox())!
  expect(stageBox.height).toBeGreaterThan(300)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 &&
        document.documentElement.scrollHeight <= window.innerHeight + 1,
    ),
  ).toBe(true)
  expect(name).toBeTruthy()
  await capture(page, info, 'world-stage')
  await openJournal(page)
  await page
    .getByRole('button', { name: /Start Auto-path/ })
    .first()
    .click()
  await expect(page.getByRole('button', { name: /Stop Auto-path/ })).toBeVisible()
  const observeAutoPath = (ready: (view: WorldView) => boolean) =>
    observeWorldRead(() => page.request.get('/api/world', { maxRetries: 1 }), ready)
  await expect.poll(() => observeAutoPath((view) => view.position.x > 5)).toBe(true)
  await page.getByRole('button', { name: /Stop Auto-path/ }).click()
  let stopped: WorldView | undefined
  await expect
    .poll(() =>
      observeAutoPath((view) => {
        if (view.route.length !== 0) return false
        stopped = view
        return true
      }),
    )
    .toBe(true)
  if (!stopped) throw new Error('Stop Auto-path did not produce a settled World snapshot.')
  const command = {
    characterId: stopped.characterId,
    expectedVersion: stopped.version,
    commandId: randomUUID(),
    intent: { kind: 'stop' },
  }
  const first = await page.request.post('/api/world', { data: command })
  expect(first.ok()).toBe(true)
  const replay = await page.request.post('/api/world', { data: command })
  expect(replay.ok()).toBe(true)
  expect((await replay.json()).version).toBe((await first.json()).version)
  const conflict = await page.request.post('/api/world', {
    data: { ...command, intent: { kind: 'cross' } },
  })
  expect(conflict.status()).toBe(409)
  await page.getByRole('button', { name: /Open world atlas|Return to local map/ }).click()
  await expect(page.getByRole('group', { name: /World globe/ })).toBeVisible()
  await capture(page, info, 'world-globe')
  await page.getByRole('button', { name: /Open world atlas|Return to local map/ }).click()
  await expect(page.getByRole('group', { name: /World globe/ })).toBeHidden()
  if (info.project.name === 'desktop-chromium') {
    for (const region of WORLD_REGIONS) {
      place(initial.characterId, region.id, 5, 4)
      await page.reload()
      await expectLocation(page, region.name)
      await capture(page, info, `sector-${region.id}`)
    }
  }
})

test('World controls keep the map continuous, panels fitted and errors visible', async ({
  page,
}, info) => {
  await verifyWorldPresentation(page, info, { enter, world, place, capture })
})

test('Eastern Watch objective persists accept, inspect and idempotent return completion', async ({
  page,
}, info) => {
  test.skip(
    info.project.name === 'laptop-chromium',
    'The same journey covers desktop and mobile dialogue layouts.',
  )
  test.setTimeout(60000)
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'verdant-expanse', 2, 4, true)
  await reloadWorld(page)

  const interaction = page.getByRole('region', { name: 'Local interaction' })
  await expect(interaction.getByRole('heading', { name: 'The Eastern Watch' })).toBeVisible()
  await expect(interaction).toContainText('Tamsin Reed (Watch Officer)')
  const talk = interaction
    .getByRole('heading', { name: 'The Eastern Watch', exact: true })
    .locator('..')
    .getByRole('button', { name: 'Talk to Tamsin Reed (Watch Officer)', exact: true })
  await talk.click()
  const dialogue = page.getByRole('dialog', { name: 'Tamsin Reed (Watch Officer)' })
  await expect(
    dialogue.getByText('The eastern tower has gone quiet.', { exact: false }),
  ).toBeVisible()
  await expect(page.locator('[data-world-stage]')).toBeVisible()
  const portrait = dialogue.locator('img')
  await expect(portrait).toHaveAttribute(
    'src',
    /^\/api\/media\/appearance\/7\/[^/]+\/neutral\.svg$/,
  )
  await expect
    .poll(() => portrait.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
  const dialogueBounds = (await dialogue.boundingBox())!
  const viewport = page.viewportSize()!
  expect(dialogueBounds.y).toBeGreaterThan(viewport.height / 2)
  if (info.project.name === 'mobile-chromium') {
    expect(dialogueBounds.width).toBe(viewport.width)
    await expect(page.locator('#world-panel')).toBeHidden()
  }
  await expect(dialogue.getByRole('button', { name: 'End conversation' })).toBeFocused()
  await expect(dialogue.getByRole('button', { name: 'History' })).toHaveCount(0)
  await expect(dialogue.getByRole('button', { name: 'End conversation' })).toHaveCSS(
    'background-color',
    /rgba?\(244, 239, 246/,
  )
  await page.keyboard.press('Shift+Tab')
  await expect(dialogue.getByRole('button', { name: 'Accept objective' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(dialogue.getByRole('button', { name: 'End conversation' })).toBeFocused()
  await capture(page, info, 'eastern-watch-dialogue')
  await page.keyboard.press('Escape')
  await expect(dialogue).toHaveCount(0)
  const missionsTab = page.getByRole('tab', { name: /^Missions/ })
  const showMissions = async () => {
    if (
      info.project.name === 'mobile-chromium' &&
      !(await page.locator('#world-panel').isVisible())
    )
      await missionsTab.click()
  }
  if (info.project.name === 'mobile-chromium') {
    await expect(missionsTab).toBeFocused()
    await expect(page.locator('#world-panel')).toBeHidden()
    await showMissions()
  } else await expect(talk).toBeFocused()
  expect(
    (await world(page)).objectives.find((objective) => objective.id === 'eastern-watch')?.progress,
  ).toBe('available')
  await talk.click()
  await dialogue.getByRole('button', { name: 'Accept objective' }).click()
  await expect(dialogue.getByText('In progress', { exact: true })).toBeVisible()
  await dialogue.getByRole('button', { name: 'End conversation' }).click()
  await showMissions()
  await expect(page.getByText('Reach the eastern watchtower across the river.')).toBeVisible()
  let state = await world(page)
  expect(state.objectives.find((objective) => objective.id === 'eastern-watch')).toMatchObject({
    progress: 'active',
    completed: false,
  })

  await reloadWorld(page)
  await showMissions()
  await expect(page.getByText('Reach the eastern watchtower across the river.')).toBeVisible()
  await talk.click()
  await expect(dialogue.getByText('In progress', { exact: true })).toBeVisible()
  await dialogue.getByRole('button', { name: 'End conversation' }).click()
  place(initial.characterId, 'verdant-expanse', 12, 4, false)
  await reloadWorld(page)
  state = await world(page)
  const inspect = await page.request.post('/api/world', {
    data: {
      characterId: state.characterId,
      expectedVersion: state.version,
      commandId: randomUUID(),
      intent: { kind: 'tick' },
    },
  })
  expect(inspect.ok()).toBe(true)
  await reloadWorld(page)
  await showMissions()
  await expect(
    page.getByText('Return to the protected settlement and report to the watch officer.'),
  ).toBeVisible()
  expect(
    (await world(page)).objectives.find((objective) => objective.id === 'eastern-watch'),
  ).toMatchObject({
    progress: 'ready',
    completed: false,
  })

  place(initial.characterId, 'verdant-expanse', 2, 4, true)
  await reloadWorld(page)
  await showMissions()
  const reportRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === '/api/world' &&
      request.method() === 'POST' &&
      request.postDataJSON()?.intent?.kind === 'interact',
  )
  await talk.click()
  await dialogue.getByRole('button', { name: 'Report back' }).click()
  await expect(dialogue.getByText('Completed', { exact: true })).toBeVisible()
  await expect(portrait).toHaveAttribute('src', /^\/api\/media\/appearance\/7\/[^/]+\/happy\.svg$/)
  await expect
    .poll(() => portrait.evaluate((image) => (image as HTMLImageElement).naturalWidth))
    .toBeGreaterThan(0)
  await capture(page, info, 'eastern-watch-dialogue-completed')
  await dialogue.getByRole('button', { name: 'End conversation' }).click()
  await showMissions()
  const reportCommand = (await reportRequest).postDataJSON()
  await page.getByRole('tab', { name: 'Completed', exact: true }).click()
  await expect(page.getByText('The eastern route has been verified.')).toBeVisible()
  state = await world(page)
  const completed = state.objectives.find((objective) => objective.id === 'eastern-watch')!
  expect(completed).toMatchObject({ progress: 'completed', completed: true, destination: null })
  expect(state.interactions[0]).toMatchObject({
    progress: 'completed',
    actionId: null,
    actionLabel: null,
  })
  const version = state.version

  const replay = await page.request.post('/api/world', { data: reportCommand })
  expect(replay.ok()).toBe(true)
  expect((await replay.json()).version).toBe(version)
  await reloadWorld(page)
  await showMissions()
  await talk.click()
  await expect(dialogue.getByRole('button', { name: 'Report back' })).toHaveCount(0)
  await dialogue.getByRole('button', { name: 'End conversation' }).click()
  expect((await world(page)).version).toBe(version)
})

test('Crown Hinterland patrol persists accept, field check and idempotent return completion', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'desktop-chromium',
    'Objective authority is viewport independent.',
  )
  test.setTimeout(60000)
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'aureth-crown', 2, 4, true)
  await reloadWorld(page)

  const interaction = page.getByRole('region', { name: 'Local interaction' })
  await expect(interaction.getByRole('heading', { name: 'Hinterland Patrol' })).toBeVisible()
  await expect(interaction).toContainText('Oren Vale (Watch Officer)')
  const talk = interaction.getByRole('button', { name: 'Talk to Oren Vale (Watch Officer)' })
  const dialogue = page.getByRole('dialog', { name: 'Oren Vale (Watch Officer)' })
  await talk.click()
  await dialogue.getByRole('button', { name: 'Accept objective' }).click()
  await expect(dialogue.getByText('In progress', { exact: true })).toBeVisible()
  await dialogue.getByRole('button', { name: 'End conversation' }).click()
  await expect(page.getByText('Reach the central road in Crown Hinterland.')).toBeVisible()
  let state = await world(page)
  expect(
    state.objectives.find((objective) => objective.id === 'crown-hinterland-patrol'),
  ).toMatchObject({
    progress: 'active',
    completed: false,
  })

  await reloadWorld(page)
  await expect(page.getByText('Reach the central road in Crown Hinterland.')).toBeVisible()
  place(initial.characterId, 'crown-hinterland', 6, 4, false)
  await reloadWorld(page)
  state = await world(page)
  const inspect = await page.request.post('/api/world', {
    data: {
      characterId: state.characterId,
      expectedVersion: state.version,
      commandId: randomUUID(),
      intent: { kind: 'tick' },
    },
  })
  expect(inspect.ok()).toBe(true)
  await reloadWorld(page)
  await expect(
    page.getByText('Return to the Aureth Crown settlement and report to the watch officer.'),
  ).toBeVisible()
  expect(
    (await world(page)).objectives.find((objective) => objective.id === 'crown-hinterland-patrol'),
  ).toMatchObject({
    progress: 'ready',
    completed: false,
  })

  place(initial.characterId, 'aureth-crown', 2, 4, true)
  await reloadWorld(page)
  const reportRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).pathname === '/api/world' &&
      request.method() === 'POST' &&
      request.postDataJSON()?.intent?.kind === 'interact',
  )
  await talk.click()
  await dialogue.getByRole('button', { name: 'Report back' }).click()
  await expect(dialogue.getByText('Completed', { exact: true })).toBeVisible()
  await dialogue.getByRole('button', { name: 'End conversation' }).click()
  const reportCommand = (await reportRequest).postDataJSON()
  await page.getByRole('tab', { name: 'Completed', exact: true }).click()
  await expect(page.getByText('The Crown Hinterland patrol has been recorded.')).toBeVisible()
  state = await world(page)
  const completed = state.objectives.find(
    (objective) => objective.id === 'crown-hinterland-patrol',
  )!
  expect(completed).toMatchObject({ progress: 'completed', completed: true, destination: null })
  expect(state.interactions[0]).toMatchObject({ progress: 'completed', actionLabel: null })
  const version = state.version

  const replay = await page.request.post('/api/world', { data: reportCommand })
  expect(replay.ok()).toBe(true)
  expect((await replay.json()).version).toBe(version)
  await reloadWorld(page)
  await talk.click()
  await expect(dialogue.getByRole('button', { name: 'Report back' })).toHaveCount(0)
  await dialogue.getByRole('button', { name: 'End conversation' }).click()
  expect((await world(page)).version).toBe(version)
})

test('expired training releases travel without claiming XP and frontier discovery stays private', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Authority is viewport independent.')
  test.setTimeout(90000)
  await enter(page)
  const initial = await world(page)
  await openOfflineTraining(page)
  await page.getByRole('radio', { name: 'Medium Plan', exact: true }).check()
  await page.getByRole('button', { name: 'Start Training', exact: true }).click()
  await expect(page.getByTestId('passive-training-active')).toBeVisible()
  await page.goto('/game/world')
  await expect(page.locator('[data-world-workspace]').getByRole('alert')).toContainText(
    'Stop Passive Training',
  )
  sql(
    `update app_private.wayfarers_practice_state set plan_set_at=clock_timestamp()-interval '9 hours' where character_id='${initial.characterId}'::uuid`,
  )
  await expect.poll(async () => (await world(page)).movementBlocked).toBeNull()
  await world(page)
  expect(
    sql(
      `select count(*) from app_private.training_reports where character_id='${initial.characterId}'::uuid and status='pending'`,
    ),
  ).toBe('1')
  expect(
    sql(
      `select count(*) from app_private.training_report_claims where character_id='${initial.characterId}'::uuid`,
    ),
  ).toBe('0')
  place(initial.characterId, 'umbral-march', 6, 0)
  await reloadWorld(page)
  const frontier = await world(page)
  const recordSurvey = await page.request.post('/api/world', {
    data: {
      characterId: initial.characterId,
      expectedVersion: frontier.version,
      commandId: randomUUID(),
      intent: { kind: 'tick' },
    },
  })
  expect(recordSurvey.ok()).toBe(true)
  await reloadWorld(page)
  const archive = page.getByRole('region', { name: 'Archive' })
  await expect(archive).toContainText('1 of 2 sources recorded')
  await expect(archive).not.toContainText('Weathered Observatory')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Cross into uncharted territory' }).click()
  await expectLocation(page, 'Beyond the Last Map')
  const surveyed = await world(page)
  const survey = surveyed.sectors.find((s) => !s.charted)!
  expect(survey.cells.length).toBeLessThan(117)
  expect(JSON.stringify(surveyed)).not.toContain('Weathered Observatory')
  const forged = await page.request.post('/api/world', {
    data: {
      characterId: initial.characterId,
      expectedVersion: surveyed.version,
      commandId: randomUUID(),
      intent: { kind: 'walk', destination: { sectorId: survey.id, x: 11, y: 1 } },
    },
  })
  expect(forged.ok()).toBe(false)

  place(initial.characterId, survey.id, 11, 1, false)
  await reloadWorld(page)
  const observation = await world(page)
  expect(observation.archive).toEqual([
    expect.objectContaining({ id: 'field-observation-last-survey', provenance: 'Field survey' }),
  ])
  expect(observation.archiveFragmentSets?.[0]?.reconstruction).toBeUndefined()
  expect(observation.anchors).toEqual([])
  const recordObservation = await page.request.post('/api/world', {
    data: {
      characterId: initial.characterId,
      expectedVersion: observation.version,
      commandId: randomUUID(),
      intent: { kind: 'tick' },
    },
  })
  expect(recordObservation.ok()).toBe(true)
  await reloadWorld(page)
  await expect(archive).toContainText('Weathered Observatory')
  await expect(archive).toContainText('Field Observation')
  await expect(archive).toContainText('2 of 2 sources recorded')
  await expect(archive).toContainText('Current reconstruction')
  const archived = await world(page)
  expect(archived.archive).toEqual([
    expect.objectContaining({
      id: 'field-observation-first-observation',
      provenance: 'Direct field observation',
    }),
    expect.objectContaining({ id: 'field-observation-last-survey', provenance: 'Field survey' }),
  ])
  expect(archived.anchors).toEqual([
    expect.objectContaining({
      id: 'first-observation',
      name: 'Weathered Observatory',
    }),
  ])
  const anchors = page.getByRole('region', { name: 'Frontier Anchors' })
  await expect(anchors).toContainText('Weathered Observatory')
  await expect(anchors).toContainText('persists in frontier history')
  const archivedVersion = archived.version
  await reloadWorld(page)
  expect((await world(page)).version).toBe(archivedVersion)
  await expect(archive).toContainText('Weathered Observatory')
  await expect(archive).toContainText('2 of 2 sources recorded')
  await expect(page.getByRole('region', { name: 'Frontier Anchors' })).toContainText(
    'Weathered Observatory',
  )

  const archivedCells = archived.sectors.find((s) => !s.charted)!.cells
  await capture(page, info, 'world-frontier')
  await reloadWorld(page)
  expect((await world(page)).sectors.find((s) => !s.charted)?.cells).toEqual(archivedCells)
})

test('Crown Road advances one authoritative ordinary step with one due client tick', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'desktop-chromium',
    'Tick scheduling is viewport independent; exercise one authoritative desktop journey.',
  )
  test.setTimeout(60_000)
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'crown-road', 6, 4)
  await reloadWorld(page)

  const placed = await world(page)
  const road = placed.sectors.find((sector) => sector.id === 'crown-road')!
  let tickPosts = 0
  page.on('request', (request) => {
    if (request.method() !== 'POST' || !request.url().endsWith('/api/world')) return
    try {
      const payload = request.postDataJSON() as { intent?: { kind?: string } }
      if (payload.intent?.kind === 'tick') tickPosts++
    } catch {
      // Ignore non-JSON requests; World commands are JSON by contract.
    }
  })

  expect((await world(page)).route).toHaveLength(0)
  const walkReceipt = page.waitForResponse(
    (response) =>
      new URL(response.url()).pathname === '/api/world' &&
      response.request().method() === 'POST' &&
      response.request().postDataJSON()?.intent?.kind === 'walk',
  )
  await stageWalk(page, { sectorId: road.id, x: 7, y: 4 })
  // The first full 200ms step is confirmed by one deadline-driven tick.
  const planned: WorldView = await (await walkReceipt).json()
  expect(planned.route[0]?.durationMs).toBe(STEP_MS)
  await expect.poll(async () => (await world(page)).position.x, { timeout: 4_000 }).toBe(7)
  expect(tickPosts).toBe(1)
})

for (const journey of [
  {
    id: 'eastern-march-road',
    name: 'Eastern March Road',
    destinationId: 'umbral-march',
    destinationName: 'Umbral March',
    entranceX: 0,
    startSector: 'emberreach',
  },
  {
    id: 'old-coast-road',
    name: 'Old Coast Road',
    destinationId: 'umbral-march',
    destinationName: 'Umbral March',
    entranceX: 0,
    startSector: 'hollow-coast',
  },
  {
    id: 'highland-road',
    name: 'Highland Road',
    destinationId: 'starfall-highlands',
    destinationName: 'Starfall Highlands',
    entranceX: 0,
    startSector: 'aureth-crown',
  },
  {
    id: 'northern-pass',
    name: 'Northern Pass',
    destinationId: 'frostmere',
    destinationName: 'Frostmere',
    entranceX: 0,
    startSector: 'starfall-highlands',
  },
  {
    id: 'crown-road',
    name: 'Crown Road',
    destinationId: 'aureth-crown',
    destinationName: 'Aureth Crown',
    entranceX: 12,
    startSector: 'verdant-expanse',
  },
  {
    id: 'coastal-road',
    name: 'Coastal Road',
    destinationId: 'hollow-coast',
    destinationName: 'Hollow Coast',
    entranceX: 0,
    startSector: 'verdant-expanse',
  },
  {
    id: 'ember-road',
    name: 'Ember Road',
    destinationId: 'emberreach',
    destinationName: 'Emberreach',
    entranceX: 0,
    startSector: 'verdant-expanse',
  },
  {
    id: 'southern-caravan-road',
    name: 'Southern Caravan Road',
    destinationId: 'glasswind-desert',
    destinationName: 'Glasswind Desert',
    entranceX: 0,
    startSector: 'aureth-crown',
  },
])
  test(`${journey.name} is a persistent journey with stopping, globe location and its own surroundings`, async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== 'desktop-chromium',
      'Full elapsed-time journey is viewport independent.',
    )
    test.setTimeout(150000)
    await enter(page)
    // Towns now sit well apart behind generated trail sectors, so start on the road itself.
    place((await world(page)).characterId, journey.id, 6, 4)
    await reloadWorld(page)
    await openJournal(page)
    await expectLocation(page, journey.name)
    await expect(page.locator('canvas[data-world-stage]')).toBeVisible()
    await capture(page, info, `${journey.id}-sector`)
    await page.getByRole('button', { name: /Open world atlas|Return to local map/ }).click()
    await expect(page.getByRole('group', { name: /World globe/ })).toBeVisible()
    await capture(page, info, `${journey.id}-globe`)
    await page.getByRole('button', { name: /Open world atlas|Return to local map/ }).click()
    await expect(page.getByRole('group', { name: /World globe/ })).toBeHidden()
    const arrival = { sectorId: journey.destinationId, x: 6, y: 4 }
    await stageWalk(page, arrival)
    await expect(page.getByRole('button', { name: 'Stop travel', exact: true })).toHaveCount(0)
    // Steps are fast now, so poll tightly and stop before the walk leaves the road sector.
    await expect
      .poll(async () => (await world(page)).position, { timeout: 12000, intervals: [40] })
      .not.toEqual({ sectorId: journey.id, x: 6, y: 4 })
    const stopResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/world' &&
        response.request().method() === 'POST' &&
        response.request().postDataJSON()?.intent?.kind === 'stop',
      { timeout: 15000 },
    )
    await page.locator('canvas[data-world-stage]').press('Escape')
    const committedStop = await stopResponse
    expect(committedStop.status()).toBe(200)
    const stopReceipt: WorldView = await committedStop.json()
    expect(stopReceipt.route).toHaveLength(0)
    const stopped = await world(page)
    expect(stopped.route).toHaveLength(0)
    expect(stopped.position).toEqual(stopReceipt.position)
    // At the faster pace a stop can land just past the road in a neighbouring trail sector.
    expect(stopped.position.sectorId).not.toBe(journey.destinationId)
    await reloadWorld(page)
    expect((await world(page)).position).toEqual(stopped.position)
    await stageWalk(page, arrival)
    await expect
      .poll(async () => (await world(page)).position.sectorId, { timeout: 85000 })
      .toBe(journey.destinationId)
    await expectLocation(page, journey.destinationName)
    // The route now ends at a tile inside the destination, a few steps after crossing into it.
    await expect.poll(async () => (await world(page)).route.length, { timeout: 30000 }).toBe(0)
    expect((await world(page)).position).toEqual(arrival)
    await capture(page, info, `${journey.id}-arrival`)
  })

test('a proximity attack reaches both authenticated players', async ({ page, browser }, info) => {
  test.skip(
    info.project.name !== 'desktop-chromium',
    'Two-account authority is viewport independent.',
  )
  test.setTimeout(90000)
  await enter(page)
  const opponentContext = await browser.newContext({ baseURL: new URL(page.url()).origin })
  try {
    const opponent = await opponentContext.newPage()
    await enter(opponent)
    const attacker = await world(page),
      target = await world(opponent)
    place(target.characterId, 'verdant-expanse', 4, 4, true)
    const protectedAttack = await page.request.post('/api/world', {
      data: {
        characterId: attacker.characterId,
        expectedVersion: attacker.version,
        commandId: randomUUID(),
        intent: { kind: 'attack', targetId: target.characterId },
      },
    })
    expect(protectedAttack.ok()).toBe(false)
    place(attacker.characterId, 'crown-road', 5, 4)
    place(target.characterId, 'crown-road', 6, 4)
    await page.reload()
    await opponent.reload()
    const attackButton = page
      .locator(`[data-world-player="${target.characterId}"]`)
      .getByRole('button', {
        name: 'Attack',
        exact: true,
      })
    await expect(attackButton).toBeEnabled({ timeout: 15000 })
    await attackButton.scrollIntoViewIfNeeded()
    // An idle read must never make a real encounter command wait for that read.
    let releaseRead!: () => void,
      heldRead = false
    const slowRead = new Promise<void>((resolve) => {
      releaseRead = resolve
    })
    const holdRefresh = async (route: import('@playwright/test').Route) => {
      if (
        route.request().method() === 'GET' &&
        new URL(route.request().url()).searchParams.has('presenceVersion') &&
        !heldRead
      ) {
        heldRead = true
        await slowRead
        await route.continue().catch(() => {}) // Expected if user input aborts the held GET.
      } else await route.continue()
    }
    await page.route('**/api/world*', holdRefresh)
    try {
      await expect.poll(() => heldRead, { timeout: 10000 }).toBe(true)
      const dispatched = page.waitForRequest(
        (request) =>
          new URL(request.url()).pathname === '/api/world' &&
          request.method() === 'POST' &&
          request.postDataJSON()?.intent?.kind === 'attack',
        { timeout: 1500 },
      )
      await Promise.all([dispatched, attackButton.click()])
    } finally {
      releaseRead()
      await page.unroute('**/api/world*', holdRefresh)
    }
    await expect(page).toHaveURL(/\/game\/battle\/[0-9a-f-]{36}\?returnTo=world$/, {
      timeout: 15000,
    })
    // The target automatically receives the confirmed encounter, without clicking refresh.
    await expect(opponent).toHaveURL(page.url(), { timeout: 10000 })
    // Re-entering World must retain the same preference through the server redirect too.
    await opponent.goto('/game/world')
    await expect(opponent).toHaveURL(page.url(), { timeout: 15000 })
    const battleId = new URL(page.url()).pathname.split('/').at(-1)!
    expect(battleId).toMatch(/^[0-9a-f-]{36}$/)
    expect(
      sql(
        `select count(*) from app_private.battle_participants where battle_session_id='${battleId}'::uuid and participant_role='player'`,
      ),
    ).toBe('2')
    expect(
      sql(
        `select count(*) from app_private.world_encounters where battle_session_id='${battleId}'::uuid`,
      ),
    ).toBe('1')
    await capture(page, info, 'world-encounter-attacker')
    await capture(opponent, info, 'world-encounter-target')
    const field = page.locator('main[data-unified-battle="true"][data-battle-kind="pvp"]')
    await expect(field).not.toHaveAttribute('aria-busy', 'true')
    await field.getByRole('button', { name: 'Surrender', exact: true }).click()
    const dialog = page.getByRole('dialog', { name: 'Surrender this battle?' })
    await expect(dialog).toBeVisible()
    await expect(dialog).not.toContainText('Battle Hall')
    const surrendered = page.waitForResponse(
      (response) => response.url().endsWith('/surrender') && response.request().method() === 'POST',
    )
    await dialog.getByRole('button', { name: 'Confirm Surrender' }).click()
    expect((await surrendered).status()).toBe(200)
    for (const participant of [page, opponent]) {
      await expect(participant.getByTestId('pvp-battle-result-overlay')).toBeVisible({
        timeout: 20000,
      })
      await participant.reload()
      const result = participant.getByTestId('pvp-battle-result-overlay')
      await expect(
        result.getByRole('button', { name: 'Return to World', exact: true }),
      ).toBeVisible()
      await expect(
        result.getByRole('button', { name: 'Return to Battle Hall', exact: true }),
      ).toHaveCount(0)
      await result.getByRole('button', { name: 'Return to World', exact: true }).click()
      await expect(participant).toHaveURL(/\/game\/world$/)
      await expect(participant.locator('canvas[data-world-stage]')).toBeVisible()
    }
    expect((await world(page)).position).toEqual({ sectorId: 'crown-road', x: 5, y: 4 })
    expect((await world(opponent)).position).toEqual({ sectorId: 'crown-road', x: 6, y: 4 })
    await capture(page, info, 'world-battle-return-after-reload')
  } finally {
    await opponentContext.close()
  }
})

test('contending travel commands commit once and identical retries replay once', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'desktop-chromium',
    'Database contention is viewport independent.',
  )
  test.setTimeout(90000)
  await enter(page)
  for (const identical of [false, true]) {
    const initial = await world(page)
    const command = {
      characterId: initial.characterId,
      expectedVersion: initial.version,
      commandId: randomUUID(),
      intent: { kind: 'stop' },
    }
    const responses = await contend([initial.characterId], () => [
      page.request.post('/api/world', { data: command, timeout: 20000 }),
      page.request.post('/api/world', {
        data: { ...command, commandId: identical ? command.commandId : randomUUID() },
        timeout: 20000,
      }),
    ])
    expect(responses.map((response) => response.status()).sort()).toEqual(
      identical ? [200, 200] : [200, 409],
    )
    const after = await world(page)
    expect(after.version).toBe(initial.version + 1)
    expect(after.position).toEqual(initial.position)
    expect(after.route).toHaveLength(0)
    if (identical)
      for (const response of responses) expect((await response.json()).version).toBe(after.version)
    else
      expect(
        (await responses.find((response) => response.status() === 409)!.json()).error.code,
      ).toBe('STALE_VERSION')
  }
})

test('a held travel lock times out without changing saved authority and can be retried once', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'desktop-chromium',
    'Database contention is viewport independent.',
  )
  await enter(page)
  const initial = await world(page)
  const data = {
    characterId: initial.characterId,
    expectedVersion: initial.version,
    commandId: randomUUID(),
    intent: { kind: 'stop' },
  }
  const request = () =>
    page.request.post('/api/world', {
      data,
      headers: { 'x-world-response': 'movement' },
      timeout: 3000,
    })
  let blocked: ReturnType<typeof request>
  const [unavailable] = await contend(
    [initial.characterId],
    () => [(blocked = request())],
    async () => {
      expect((await blocked).status()).toBe(503)
    },
  )
  expect((await unavailable!.json()).error.code).toBe('PERSISTENCE_UNAVAILABLE')
  expect(await world(page)).toMatchObject({
    version: initial.version,
    position: initial.position,
    route: initial.route,
  })
  const resumed = await request()
  expect(resumed.ok()).toBe(true)
  expect(await resumed.json()).toMatchObject({ version: initial.version + 1 })
  const duplicate = await request()
  expect(duplicate.ok()).toBe(true)
  expect(await duplicate.json()).toMatchObject({ version: initial.version + 1 })
})

test('simultaneous mutual attacks create one shared active encounter', async ({
  page,
  browser,
}, info) => {
  test.skip(
    info.project.name !== 'desktop-chromium',
    'Database contention is viewport independent.',
  )
  test.setTimeout(90000)
  await enter(page)
  const context = await browser.newContext({ baseURL: new URL(page.url()).origin })
  try {
    const opponent = await context.newPage()
    await enter(opponent)
    const first = await world(page),
      second = await world(opponent)
    place(first.characterId, 'crown-road', 5, 4)
    place(second.characterId, 'crown-road', 6, 4)
    await world(page)
    await world(opponent)
    const responses = await contend(
      [first.characterId, second.characterId],
      () => [
        page.request.post('/api/world', {
          data: {
            characterId: first.characterId,
            expectedVersion: first.version,
            commandId: randomUUID(),
            intent: { kind: 'attack', targetId: second.characterId },
          },
          timeout: 20000,
        }),
        opponent.request.post('/api/world', {
          data: {
            characterId: second.characterId,
            expectedVersion: second.version,
            commandId: randomUUID(),
            intent: { kind: 'attack', targetId: first.characterId },
          },
          timeout: 20000,
        }),
      ],
      undefined,
      true,
      info.outputPath('world-contention-responses.json'),
    )
    expect(responses.map((response) => response.status()).sort()).toEqual([200, 409])
    expect((await responses.find((response) => response.status() === 409)!.json()).error.code).toBe(
      'STALE_VERSION',
    )
    const one = await world(page),
      two = await world(opponent)
    expect(one.battleSessionId).toMatch(/^[0-9a-f-]{36}$/)
    expect(two.battleSessionId).toBe(one.battleSessionId)
    expect(one.route).toHaveLength(0)
    expect(two.route).toHaveLength(0)
    expect(
      sql(
        `select count(distinct b.id)||':'||count(*) from app_private.battle_sessions b join app_private.battle_participants p on p.battle_session_id=b.id join app_private.world_encounters e on e.battle_session_id=b.id where b.lifecycle='active' and p.character_id in ('${first.characterId}'::uuid,'${second.characterId}'::uuid) and p.participant_role='player'`,
      ),
    ).toBe('1:2')
  } finally {
    await context.close()
  }
})

test('a due movement step and an attack cannot both commit from the same target position', async ({
  page,
  browser,
}, info) => {
  test.skip(
    info.project.name !== 'desktop-chromium',
    'Database contention is viewport independent.',
  )
  test.setTimeout(90000)
  await enter(page)
  const context = await browser.newContext({ baseURL: new URL(page.url()).origin })
  try {
    const opponent = await context.newPage()
    await enter(opponent)
    const attacker = await world(page),
      target = await world(opponent)
    // Stop UI polling/ticking; retain both real authenticated request contexts.
    await page.goto('about:blank')
    await opponent.goto('about:blank')
    place(attacker.characterId, 'crown-road', 5, 4)
    place(target.characterId, 'crown-road', 6, 4)
    const destination = { sectorId: 'crown-road', x: 7, y: 4 }
    sql(
      `update app_private.character_world_state set state = state || '${JSON.stringify({ route: [{ position: destination, durationMs: STEP_MS }], nextStepAt: Date.now() - 1000 })}'::jsonb where character_id='${target.characterId}'::uuid`,
    )
    await world(page)
    await world(opponent)
    const [attack, move] = await contend(
      [attacker.characterId, target.characterId],
      () => [
        page.request.post('/api/world', {
          data: {
            characterId: attacker.characterId,
            expectedVersion: attacker.version,
            commandId: randomUUID(),
            intent: { kind: 'attack', targetId: target.characterId },
          },
          timeout: 20000,
        }),
        opponent.request.post('/api/world', {
          data: {
            characterId: target.characterId,
            expectedVersion: target.version,
            commandId: randomUUID(),
            intent: { kind: 'tick' },
          },
          timeout: 20000,
        }),
      ],
      undefined,
      true,
    )
    expect([attack!.status(), move!.status()].sort()).toEqual([200, 409])
    const loser = attack!.ok() ? move! : attack!
    expect((await loser.json()).error.code).toBe('STALE_VERSION')
    const afterAttacker = await world(page),
      afterTarget = await world(opponent)
    expect(afterTarget.version).toBe(target.version + 1)
    expect(afterTarget.route).toHaveLength(0)
    if (attack!.ok()) {
      expect(afterAttacker.battleSessionId).toMatch(/^[0-9a-f-]{36}$/)
      expect(afterTarget.battleSessionId).toBe(afterAttacker.battleSessionId)
      expect(afterTarget.position).toEqual({ ...destination, x: 6 })
    } else {
      expect(afterTarget.position).toEqual(destination)
      expect(afterAttacker.battleSessionId).toBeNull()
      expect(afterTarget.battleSessionId).toBeNull()
      expect(afterAttacker.version).toBe(attacker.version)
    }
  } finally {
    await context.close()
  }
})

for (const change of ['training', 'build'] as const)
  test(`encounter creation rechecks a ${change} change after preparing its snapshot`, async ({
    page,
    browser,
  }, info) => {
    test.skip(
      info.project.name !== 'desktop-chromium',
      'Database contention is viewport independent.',
    )
    test.setTimeout(90000)
    await enter(page)
    const context = await browser.newContext({ baseURL: new URL(page.url()).origin })
    try {
      const opponent = await context.newPage()
      await enter(opponent)
      const attacker = await world(page),
        target = await world(opponent)
      await page.goto('about:blank')
      await opponent.goto('about:blank')
      place(attacker.characterId, 'crown-road', 5, 4)
      place(target.characterId, 'crown-road', 6, 4)
      await world(page)
      await world(opponent)
      const [attack] = await contend(
        [attacker.characterId, target.characterId],
        () => [
          page.request.post('/api/world', {
            data: {
              characterId: attacker.characterId,
              expectedVersion: attacker.version,
              commandId: randomUUID(),
              intent: { kind: 'attack', targetId: target.characterId },
            },
            timeout: 20000,
          }),
        ],
        async () => {
          // The attack is now inside its mutation RPC, after its eligibility read
          // and committed-build snapshot, but before its transaction takes locks.
          if (change === 'training') {
            const response = await opponent.request.post('/api/wayfarers-practice/plan', {
              data: {
                version: 1,
                characterId: target.characterId,
                plannedWindow: 'short',
                idempotencyKey: randomUUID(),
              } satisfies SetPracticePlanRequest,
              timeout: 10000,
            })
            expect(response.status()).toBe(201)
          } else {
            const response = await opponent.request.get('/api/character/build/skills')
            expect(response.ok()).toBe(true)
            const { context: before } = (await response.json()) as {
              context: CharacterBuildContext
            }
            const equipped = before.disciplineSkills.equippedSkills.map(
              (entry) => entry.definition.id,
            )
            const skillIds = equipped.length
              ? equipped.slice(0, -1)
              : [before.disciplineSkills.learnedSkills[0]!.definition.id]
            const saved = await opponent.request.put('/api/character/build/skills', {
              data: {
                expectedBuildVersion: before.build.buildVersion,
                skillIds,
                idempotencyKey: randomUUID(),
              },
              timeout: 10000,
            })
            expect(saved.ok()).toBe(true)
            const { context: after } = (await saved.json()) as { context: CharacterBuildContext }
            expect(after.build.buildVersion).toBe(before.build.buildVersion + 1)
            expect(
              after.disciplineSkills.equippedSkills.map((entry) => entry.definition.id),
            ).toEqual(skillIds)
          }
        },
        true,
      )
      expect(attack!.status()).toBe(change === 'training' ? 400 : 409)
      expect((await attack!.json()).error.code).toBe(
        change === 'training' ? 'INVALID_REQUEST' : 'STALE_VERSION',
      )
      const afterAttacker = await world(page),
        afterTarget = await world(opponent)
      expect(afterAttacker.battleSessionId).toBeNull()
      expect(afterTarget.battleSessionId).toBeNull()
      expect(afterAttacker.version).toBe(attacker.version)
      expect(afterTarget.version).toBe(target.version)
      if (change === 'training')
        expect(afterTarget.movementBlocked).toContain('Stop Passive Training')
      expect(
        sql(
          `select count(*) from app_private.pvp_lobby_members where character_id in ('${attacker.characterId}'::uuid,'${target.characterId}'::uuid)`,
        ),
      ).toBe('0')
      expect(
        sql(
          `select count(*) from app_private.battle_participants where character_id in ('${attacker.characterId}'::uuid,'${target.characterId}'::uuid)`,
        ),
      ).toBe('0')
    } finally {
      await context.close()
    }
  })

test('rapid ground clicks settle at the last legal tile and keyboard movement crosses seamlessly', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Input authority is viewport independent.')
  test.setTimeout(60000)
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'atlas:58:28', 6, 4)
  await page.reload()
  const canvas = page.locator('canvas[data-world-stage]')
  await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
  const sector = (await world(page)).sectors.find((entry) => entry.id === 'atlas:58:28')
  expect(sector).toBeDefined()
  const final = { sectorId: 'atlas:58:28', x: 10, y: 4 }
  const intended = [{ ...final, x: 7 }, { ...final, x: 5 }, final]
  const receipts: { destination: WorldView['position']; status: number }[] = []
  const recordWalk = (response: BrowserResponse) => {
    const request = response.request()
    if (new URL(response.url()).pathname !== '/api/world' || request.method() !== 'POST') return
    const intent = request.postDataJSON()?.intent
    if (intent?.kind === 'walk')
      receipts.push({ destination: intent.destination, status: response.status() })
  }
  page.on('response', recordWalk)
  const projections: Awaited<ReturnType<typeof clickWorldGroundSequence>> = []
  const observe = (ready: (view: WorldView) => boolean) =>
    observeWorldRead(() => page.request.get('/api/world'), ready)
  try {
    projections.push(...(await clickWorldGroundSequence(page, sector!, intended)))
    await expect
      .poll(
        () => observe((view) => samePosition(view.position, final) && view.route.length === 0),
        {
          timeout: 12000,
          message: 'Native rapid clicks must submit and arrive at the exact final requested tile',
        },
      )
      .toBe(true)
    // Unsent movement may coalesce, but every submitted walk must preserve the
    // requested order and the final exact target must receive server approval.
    let previousIndex = -1
    for (const receipt of receipts) {
      const index = intended.findIndex((target) => samePosition(target, receipt.destination))
      expect(
        index,
        'Native canvas picking must preserve each submitted requested tile',
      ).toBeGreaterThanOrEqual(0)
      expect(
        index,
        'Submitted walks must preserve requested order, including stale-version retries',
      ).toBeGreaterThanOrEqual(previousIndex)
      previousIndex = index
    }
    expect(receipts.at(-1)).toEqual({ destination: final, status: 200 })
  } finally {
    page.off('response', recordWalk)
    await info.attach('rapid-ground-click-intents', {
      body: JSON.stringify({ intended, projections, receipts }, null, 2),
      contentType: 'application/json',
    })
  }
  await canvas.press('ArrowRight')
  await expect
    .poll(() => observe((view) => samePosition(view.position, { ...final, x: 11 })))
    .toBe(true)
  await canvas.press('ArrowRight')
  await expect
    .poll(() => observe((view) => samePosition(view.position, { ...final, x: 12 })))
    .toBe(true)
  await canvas.press('ArrowRight')
  await expect.poll(() => observe((view) => view.position.sectorId !== 'atlas:58:28')).toBe(true)
  await capture(page, info, 'seamless-edge-crossing')
  await page.reload()
  await expect(canvas).toBeVisible()
  expect((await world(page)).position.sectorId).not.toBe('atlas:58:28')
})

test('Nearby Approach stops beside the watch officer and opens Talk with a compact arrival receipt', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'laptop-chromium', 'Exercise desktop and phone Nearby controls.')
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'verdant-expanse', 6, 4, true)
  await reloadWorld(page)
  await page.getByRole('tab', { name: /Nearby/ }).click()
  const npc = page.locator('[data-world-nearby-npc="eastern-watch-officer"]')
  const stripArrivalTopic = async (route: import('@playwright/test').Route) => {
    if (route.request().method() !== 'POST') return await route.continue()
    const response = await route.fetch()
    if (!response.ok()) return await route.fulfill({ response })
    const receipt = await response.json()
    if (receipt.kind === 'movement') receipt.interactions = []
    await route.fulfill({ response, json: receipt })
  }
  await page.route('**/api/world', stripArrivalTopic)
  try {
    await npc.getByRole('button', { name: 'Approach Tamsin Reed (Watch Officer)' }).click()
    const talk = npc.getByRole('button', { name: 'Talk to Tamsin Reed (Watch Officer)' })
    await expect(talk).toBeVisible()
    await talk.click()
    const dialogue = page.getByRole('dialog', { name: 'Tamsin Reed (Watch Officer)' })
    await expect(dialogue.getByRole('button', { name: 'Accept objective' })).toBeVisible()
    const arrived = await world(page)
    expect(arrived.position.sectorId).toBe('verdant-expanse')
    expect(Math.abs(arrived.position.x - 2) + Math.abs(arrived.position.y - 4)).toBe(1)
    expect(arrived.route).toEqual([])
    await page.keyboard.press('Escape')
    const quickTalk = page
      .locator('[data-world-quick-action]')
      .and(page.getByRole('button', { name: 'Talk to Tamsin Reed (Watch Officer)' }))
    await expect(quickTalk).toBeVisible()
    await stageWalk(page, { ...arrived.position, x: 6, y: 4 }, arrived)
    await expect(quickTalk).toHaveCount(0)
    await expect.poll(async () => (await world(page)).position.x).toBe(6)
    if (info.project.name === 'mobile-chromium')
      await page.getByRole('tab', { name: /Nearby/ }).click()
    await expect(
      npc.getByRole('button', { name: 'Approach Tamsin Reed (Watch Officer)' }),
    ).toBeVisible()
  } finally {
    await page.unroute('**/api/world', stripArrivalTopic)
  }
})

test('Talk appears on the painted adjacent tile before the movement reply', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Exercise a delayed Talk click once.')
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'verdant-expanse', 6, 4, true)
  await reloadWorld(page)
  await openWorldTab(page, /Nearby/)
  const approach = page
    .locator('[data-world-nearby-npc="eastern-watch-officer"]')
    .getByRole('button', { name: 'Approach Tamsin Reed (Watch Officer)' })
  const canvas = page.locator('canvas[data-world-stage]')
  await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
  const talk = page
    .locator('[data-world-quick-action]')
    .and(page.getByRole('button', { name: 'Talk to Tamsin Reed (Watch Officer)' }))
  const dialogue = page.getByRole('dialog', { name: 'Tamsin Reed (Watch Officer)' })
  await expect(talk).toHaveCount(0)
  let delayed = false
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const holdWalk = async (route: Route) => {
    const request = route.request()
    if (delayed || request.method() !== 'POST' || request.postDataJSON()?.intent?.kind !== 'walk')
      return await route.continue()
    delayed = true
    const response = await route.fetch()
    await gate
    await route.fulfill({ response })
  }
  await page.route('**/api/world', holdWalk)
  try {
    await approach.click()
    await expect.poll(() => delayed).toBe(true)
    await expect(talk).toBeVisible({ timeout: 1500 })
    await talk.click()
    await expect(dialogue).toHaveCount(0)
    release()
    await expect(dialogue.getByRole('button', { name: 'Accept objective' })).toBeVisible()
    const arrived = await world(page)
    expect(arrived.position).toEqual({ sectorId: 'verdant-expanse', x: 3, y: 4 })
  } finally {
    release()
    await page.unroute('**/api/world', holdWalk)
  }
})

test('a keyboard tap stops at one tile while its single movement reply is delayed', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Exercise a delayed keyboard tap once.')
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'atlas:58:28', 6, 4)
  await reloadWorld(page)
  const canvas = page.locator('canvas[data-world-stage]')
  await expect(canvas).toHaveAttribute('data-traveller-x', /\d/)
  const start = Number(await canvas.getAttribute('data-traveller-x'))
  let writes = 0
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const holdTap = async (route: Route) => {
    const request = route.request()
    if (request.method() !== 'POST' || request.postDataJSON()?.intent?.direction !== 'east')
      return await route.continue()
    if (++writes !== 1) return await route.continue()
    const response = await route.fetch()
    await gate
    await route.fulfill({ response })
  }
  await page.route('**/api/world', holdTap)
  try {
    await canvas.press('ArrowRight')
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-traveller-x')))
      .toBeCloseTo(start + 1, 5)
    await page.waitForTimeout(250)
    expect(Number(await canvas.getAttribute('data-traveller-x'))).toBeCloseTo(start + 1, 5)
    release()
    await expect.poll(async () => (await world(page)).position.x).toBe(7)
    await expect.poll(async () => (await world(page)).route.length).toBe(0)
    expect(writes).toBe(1)
  } finally {
    release()
    await page.unroute('**/api/world', holdTap)
  }
})

test('held movement advances while its first server receipt is delayed', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Exercise delayed keyboard input once.')
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'atlas:58:28', 6, 4)
  await page.reload()
  const canvas = page.locator('canvas[data-world-stage]')
  await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
  const origin = Number(await canvas.getAttribute('data-camera-x'))
  await canvas.focus()

  let delayed = false
  let release!: () => void
  const receiptGate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/world', async (route) => {
    const request = route.request()
    if (
      delayed ||
      request.method() !== 'POST' ||
      request.postDataJSON()?.intent?.direction !== 'east'
    ) {
      await route.continue()
      return
    }
    delayed = true
    const response = await route.fetch()
    await receiptGate
    await route.fulfill({ response })
  })

  try {
    await page.keyboard.down('d')
    await expect.poll(() => delayed).toBe(true)
    // Keep the real first write in flight until the camera has advanced beyond a tap.
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-camera-x')))
      .toBeGreaterThan(origin + 2)
    release()
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-camera-x')))
      .toBeGreaterThan(origin + 4)
  } finally {
    release()
    await page.keyboard.up('d')
  }
  // Keep the route installed for the asynchronous keyup write. The test page owns its cleanup.
  await expect
    .poll(() =>
      observeWorldRead(
        () => page.request.get('/api/world', { maxRetries: 1 }),
        (current) =>
          current.route.length === 0 &&
          (current.position.sectorId !== 'atlas:58:28' || current.position.x >= 8),
      ),
    )
    .toBe(true)
})

test('a synthetic population of 100 has bounded rendering at high DPI and lower CPU speed', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Exercise constrained mobile rendering once.')
  test.setTimeout(90000)
  await enter(page)
  const initial = await world(page)
  const canvas = page.locator('canvas[data-world-stage]')
  await openWorldTab(page, /^Nearby/)
  await openMapSettings(page)
  await page.getByRole('slider', { name: 'Zoom level', exact: true }).press('Home')
  await closeMapSettings(page)
  await expect.poll(() => canvas.evaluate((el) => Number(el.dataset.tileSize))).toBe(48 * 0.64)
  const viewport = await canvas.evaluate((el) => ({
    width: el.clientWidth,
    height: el.clientHeight,
    tile: Number(el.dataset.tileSize),
    camera: { x: Number(el.dataset.cameraX), y: Number(el.dataset.cameraY) },
  }))
  // Skip the owner and any coincident sector aliases: each peer must really draw.
  const occupied = new Set([`${viewport.camera.x}:${viewport.camera.y}`])
  const ground = initial.sectors.flatMap((sector) => {
    const origin = sectorMapOrigin(sector, viewport.camera.x)
    return sector.cells
      .filter((cell) => cell.walkable)
      .flatMap((cell) => {
        const worldPoint = { x: origin.x + cell.x + 0.5, y: origin.y + cell.y + 0.5 }
        const key = `${worldPoint.x}:${worldPoint.y}`
        if (occupied.has(key)) return []
        const point = projectMapPoint(
          worldPoint,
          viewport.camera,
          { x: 0, y: 0 },
          viewport.tile,
          viewport.width,
          viewport.height,
        )
        const visible =
          point.x > 20 &&
          point.x < viewport.width - 20 &&
          point.y > 40 &&
          point.y < viewport.height - 22
        if (!visible) return []
        occupied.add(key)
        return [{ sectorId: sector.id, x: cell.x, y: cell.y }]
      })
  })
  expect(ground.length).toBeGreaterThanOrEqual(100)
  const starterPortrait = '/api/media/starter-portrait/portrait.starter.wayfarer-01'
  const approvedPortrait = await page.request.get(starterPortrait)
  expect(approvedPortrait.ok()).toBe(true)
  expect(approvedPortrait.headers()['content-type']).toContain('image/svg+xml')
  const portraitSvg = await approvedPortrait.text()
  const intrinsicSize = /^(<svg[^>]*?\s)width="256" height="256" viewBox="0 0 256 256"/
  expect(portraitSvg).toMatch(intrinsicSize)
  // Keep the crowd workload at its original decoded size using the active art.
  // The rest of the test still counts actual painted portraits before timing begins.
  const crowdPortrait = portraitSvg.replace(
    intrinsicSize,
    '$1width="400" height="400" viewBox="0 0 256 256"',
  )
  await page.route(
    /\/api\/media\/starter-portrait\/portrait\.starter\.wayfarer-01\?syntheticPortrait=\d+$/,
    (route) => route.fulfill({ contentType: 'image/svg+xml', body: crowdPortrait }),
  )
  const players = Array.from({ length: 100 }, (_, i) => ({
    characterId: `synthetic-${i}`,
    name: `Traveller ${i + 1}`,
    level: 10,
    portraitRef: '',
    imageUrl: `${starterPortrait}?syntheticPortrait=${i}`,
    online: true,
    attackable: false,
    position: ground[i]!,
  }))
  const identity = page.locator('canvas[data-world-identity]')
  const usesNewEngine = (await canvas.getAttribute('data-world-map-scene')) === 'new-engine-travel'
  const portraits = usesNewEngine ? canvas : identity
  await portraits.evaluate((el) => {
    // Follow each original portrait through the crop canvas and its immutable bitmap.
    // Count it only when the identity canvas actually paints that portrait.
    const sources = new Set<string>()
    const origins = new WeakMap<object, HTMLImageElement>()
    const identity = (el as HTMLCanvasElement).getContext('2d')!
    const originalClear = identity.clearRect.bind(identity)
    let paints = 0
    identity.clearRect = (x, y, width, height) => {
      el.dataset.testIdentityPaints = String(++paints)
      originalClear(x, y, width, height)
    }
    for (const type of [CanvasRenderingContext2D, OffscreenCanvasRenderingContext2D]) {
      const original = type.prototype.drawImage
      type.prototype.drawImage = function (
        this: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
        image: CanvasImageSource,
        ...coordinates: number[]
      ) {
        const portrait = image instanceof HTMLImageElement ? image : origins.get(image)
        if (portrait?.src.includes('syntheticPortrait=')) {
          if (this === identity) {
            sources.add(portrait.src)
            el.dataset.testPortraitSources = String(sources.size)
            el.dataset.testPortraitMinimumWidth = String(
              Math.min(
                Number(el.dataset.testPortraitMinimumWidth ?? Infinity),
                portrait.naturalWidth,
              ),
            )
          } else {
            origins.set(this.canvas, portrait)
          }
        }
        Reflect.apply(original, this, [image, ...coordinates])
      }
    }
    const transfer = OffscreenCanvas.prototype.transferToImageBitmap
    OffscreenCanvas.prototype.transferToImageBitmap = function () {
      const bitmap = transfer.call(this)
      const source = origins.get(this)
      if (source) origins.set(bitmap, source)
      return bitmap
    }
  })
  await page.route('**/api/world*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue()
    const response = await route.fetch(),
      body = await response.json()
    await route.fulfill({ response, json: { ...body, players } })
  })
  await expect(canvas).toHaveAttribute('data-visible-players', '101', { timeout: 25000 })
  await expect(portraits).toHaveAttribute('data-test-portrait-sources', '100', { timeout: 25000 })
  await expect(portraits).toHaveAttribute('data-test-portrait-minimum-width', '400')
  const density = await identity.evaluate((el) => ({
    width: (el as HTMLCanvasElement).width,
    height: (el as HTMLCanvasElement).height,
    expectedWidth: Math.round(el.clientWidth * window.devicePixelRatio),
    expectedHeight: Math.round(el.clientHeight * window.devicePixelRatio),
  }))
  if (usesNewEngine) {
    await expect(identity).toBeHidden()
    expect(
      await canvas.evaluate((el: HTMLCanvasElement) => el.width * el.height),
    ).toBeLessThanOrEqual(491_000)
  } else {
    expect(density.width).toBe(density.expectedWidth)
    expect(density.height).toBe(density.expectedHeight)
  }
  await canvas.evaluate(startWorldFrameCounting)
  const session = await page.context().newCDPSession(page)
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const readMetrics = () =>
    canvas.evaluate((el) => ({
      sampledAt: performance.now(),
      renderFrames: Number(el.dataset.renderFrames),
      frameP95Ms: Number(el.dataset.frameP95),
      cachedSectors: Number(el.dataset.cachedSectors),
      cachedPixels: Number(el.dataset.cachedPixels),
      visibleScenery: Number(el.dataset.visibleScenery),
      detailedScenery: Number(el.dataset.detailedScenery),
      waterCells: Number(el.dataset.waterCells),
      canvasPixels: (el as HTMLCanvasElement).width * (el as HTMLCanvasElement).height,
      identityPixels: (() => {
        const identity = document.querySelector<HTMLCanvasElement>('canvas[data-world-identity]')!
        return identity.width * identity.height
      })(),
      identityPaints: Number(
        document.querySelector<HTMLCanvasElement>('canvas[data-world-identity]')!.dataset
          .testIdentityPaints ?? 0,
      ),
      players: Number(el.dataset.visiblePlayers),
      deviceRatio: window.devicePixelRatio,
    }))
  const baseline = await readMetrics()
  const before = baseline.renderFrames
  const costPath = info.outputPath('synthetic-world-render-cost.json')
  writeFileSync(costPath, JSON.stringify({ baseline }, null, 2))
  let metrics = baseline
  let reached: { renderFrames: number; sampledAt: number } | null = null
  try {
    // Observe in the rendering page: a one-second cross-process polling gap can
    // miss the last part of this unchanged 15-second, >120-frame window.
    const progress = await page.waitForFunction(
      (minimum) => {
        const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-world-stage]')!
        const renderFrames = Number(canvas.dataset.renderFrames)
        return renderFrames > minimum ? { renderFrames, sampledAt: performance.now() } : null
      },
      before + 120,
      { timeout: 15000, polling: 'raf' },
    )
    reached = await progress.jsonValue()
  } finally {
    metrics = await readMetrics()
    writeFileSync(costPath, JSON.stringify({ ...metrics, baseline, reached }, null, 2))
    await info.attach('synthetic-world-render-cost', {
      path: costPath,
      contentType: 'application/json',
    })
  }
  expect(metrics.cachedPixels).toBeLessThanOrEqual(8_000_000)
  expect(metrics.detailedScenery).toBeLessThanOrEqual(180)
  // Sprite existence follows supplied visible terrain, independently of the
  // optional-detail budget. Dense desktop/phone walking fixtures separately
  // assert each actual tree draw; this workload must retain its visible bodies.
  const renderedViewport = await canvas.evaluate((el) => ({
    width: el.clientWidth,
    height: el.clientHeight,
    tile: Number(el.dataset.tileSize),
    camera: { x: Number(el.dataset.cameraX), y: Number(el.dataset.cameraY) },
  }))
  const visibleTerrainBodies = worldRenderTerrain(await world(page)).flatMap((sector) => {
    const origin = sectorMapOrigin(sector, renderedViewport.camera.x)
    return sector.cells.filter((cell) => {
      if (cell.terrain !== 't' && cell.terrain !== '#') return false
      const point = projectMapPoint(
        { x: origin.x + cell.x + 0.5, y: origin.y + cell.y + (cell.terrain === '#' ? 0.5 : 0.75) },
        renderedViewport.camera,
        { x: 0, y: 0 },
        renderedViewport.tile,
        renderedViewport.width,
        renderedViewport.height,
      )
      return (
        point.x > 20 &&
        point.x < renderedViewport.width - 20 &&
        point.y > 60 &&
        point.y < renderedViewport.height - 20
      )
    })
  }).length
  expect(visibleTerrainBodies).toBeGreaterThan(0)
  expect(metrics.visibleScenery).toBeGreaterThanOrEqual(visibleTerrainBodies)
  expect(metrics.waterCells).toBeLessThanOrEqual(60)
  expect(metrics.frameP95Ms).toBeLessThan(80)
  await capture(page, info, 'synthetic-100-mobile')
  await expect(page.getByRole('tab', { name: 'Places', exact: true })).toBeVisible()
  await page.getByRole('tab', { name: 'Places', exact: true }).click()
  await expect(page.getByRole('tabpanel', { name: 'Places', exact: true })).toContainText(
    'Marketplace',
  )
  await verifyPlacePortraits(page)
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1),
  ).toBe(true)
  await capture(page, info, 'mobile-places-panel')
  await closeWorldDrawer(page)
  await page.getByRole('button', { name: /Open world atlas/ }).click()
  await expect(page.getByRole('group', { name: /World globe/ })).toBeVisible()
  await capture(page, info, 'mobile-globe')
  await session.send('Emulation.setCPUThrottlingRate', { rate: 1 })
})

test('the mobile map stays usable after rotating to landscape', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chromium', 'Exercise touch orientation once.')
  test.setTimeout(90000)
  await enter(page)
  await page.setViewportSize({ width: 915, height: 412 })
  const navigation = page.getByRole('navigation', { name: 'Primary game navigation', exact: true })
  const links = navigation.getByRole('link')
  await expect(links).toHaveCount(6)
  for (const link of await links.all()) {
    await expect(link).toBeInViewport({ ratio: 1 })
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  }
  const stage = page.locator('canvas[data-world-stage]')
  await expect(stage).toBeVisible()
  const bounds = (await stage.boundingBox())!
  expect(bounds.width).toBeGreaterThan(300)
  expect(bounds.height).toBeGreaterThan(180)
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= window.innerWidth + 1 &&
        document.documentElement.scrollHeight <= window.innerHeight + 1,
    ),
  ).toBe(true)
  await capture(page, info, 'mobile-landscape-map')
  await openWorldTab(page, 'Places')
  await expect(page.getByRole('tabpanel', { name: 'Places', exact: true })).toContainText(
    'Marketplace',
  )
  await verifyPlacePortraits(page)
  await capture(page, info, 'mobile-landscape-places')
  const places = page.getByRole('tab', { name: 'Places', exact: true })
  await expect(places).toBeInViewport({ ratio: 1 })
  await places.click()
  await expect(places).toHaveAttribute('aria-selected', 'false')
  await expect(page.locator('#world-panel')).toBeHidden()
  await page.getByRole('button', { name: /Open world atlas/ }).click()
  await expect(page.getByRole('group', { name: /World globe/ })).toBeVisible()
  await capture(page, info, 'mobile-landscape-globe')
  await page.getByRole('button', { name: /Return to local map/ }).click()
  await expect(stage).toBeVisible()
})

test('the globe rotates by dragging and has a usable charted fallback without WebGL', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Shared globe input and fallback.')
  test.setTimeout(90000)
  await enter(page)
  await page.getByRole('button', { name: /Open world atlas/ }).click()
  const globe = page.getByRole('group', { name: /World globe/ }),
    pin = page.getByLabel('Your current position', { exact: true })
  await expect(pin).toBeVisible()
  const style = await pin.getAttribute('style'),
    box = (await globe.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.5, { steps: 8 })
  await page.mouse.up()
  await expect.poll(() => pin.getAttribute('style')).not.toBe(style)
  const unselectedTravel = page.getByRole('button', { name: 'Travel here', exact: true })
  await expect(unselectedTravel).toBeDisabled()

  await capture(page, info, 'rotated-globe')
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...args: unknown[]
    ) {
      if (kind === 'webgl') return null
      return original.apply(this, [kind, ...args] as never)
    } as typeof original
  })
  await page.reload()
  await page.getByRole('button', { name: /Open world atlas/ }).click()
  await expect(page.getByLabel('Charted world atlas', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Your current position', { exact: true })).toBeVisible()
  await expect(page.getByText('Verdant Expanse', { exact: true }).first()).toBeVisible()
  const fallback = page.locator('canvas[data-globe-fallback]')
  await expect
    .poll(() => fallback.evaluate((canvas: HTMLCanvasElement) => canvas.width))
    .toBeGreaterThanOrEqual(420)
  const beforeRotation = await fallback.screenshot()
  await globe.press('ArrowRight')
  await expect.poll(async () => (await fallback.screenshot()).equals(beforeRotation)).toBe(false)
  await capture(page, info, 'detailed-fallback-globe')
  await reviewSectorTravel(page, 'frostmere')
  const routeMatches = (active: boolean) =>
    observeWorldRead(
      () => page.request.get('/api/world'),
      (view) => Boolean(view.route.length) === active,
    )
  await expect.poll(() => routeMatches(true)).toBe(true)
  await page.locator('canvas[data-world-stage]').press('Escape')
  await expect.poll(() => routeMatches(false)).toBe(true)
  await capture(page, info, 'fallback-route-return')
})

test('alphabetical Key locations select a destination dot without submitting travel', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'laptop-chromium', 'Exercise mouse and touch once each.')
  test.setTimeout(90000)
  await enter(page)
  const before = await world(page)
  const known = (before.atlas ?? [])
    .filter((sector) => sector.charted && sector.townId === sector.id)
    .slice(0, 2)
  expect(known).toHaveLength(2)
  expect(before.anchors).toEqual([])
  await page.getByRole('button', { name: /Open world atlas/ }).click()
  const mobile = info.project.name === 'mobile-chromium'
  if (mobile) {
    const header = page.locator('[data-world-map-header]')
    const switchBox = (await header.locator('[data-world-map-switch]').boundingBox())!
    const switchCenter = switchBox.y + switchBox.height / 2
    const sectorBox = (await header.locator('[data-world-header-coordinates]').boundingBox())!
    expect(Math.abs(sectorBox.y + sectorBox.height / 2 - switchCenter)).toBeLessThan(1)
    expect(switchBox.x).toBeGreaterThanOrEqual(sectorBox.x + sectorBox.width)
    for (const control of [
      header.getByRole('button', { name: 'Maximize World map' }),
      header.getByRole('tab', { name: 'Locations' }),
      header.getByRole('button', { name: 'Map settings' }),
    ]) {
      const box = (await control.boundingBox())!
      expect(Math.abs(box.y + box.height / 2 - switchCenter)).toBeLessThan(1)
    }
  }
  const locationPicker = page.locator('[data-world-key-locations]')
  if (!(await locationPicker.isVisible()))
    await page.getByRole('tab', { name: 'Locations', exact: true }).click()
  const commands: string[] = []
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/world' && request.method() === 'POST')
      commands.push(request.postDataJSON()?.intent?.kind)
  })
  const selected = (id: string) => page.locator(`[data-globe-destination="${id}"]`)
  await expect(page.locator('[data-globe-travel-point]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^(?:Next )?Travel Points?$/ })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Review sector' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'My favorite', exact: true })).toHaveCount(0)
  const input = page.getByRole('textbox', { name: 'Sector number' })
  await input.fill('99999')
  await expect(input).toHaveAttribute('data-sector-valid', 'false')
  await input.fill(String(sectorDisplayNumber(known[0])!))
  await expect(input).toHaveAttribute('data-sector-valid', 'true')
  await input.press('Enter')
  await expect(selected(known[0]!.id)).toBeVisible()

  await openKeyLocations(page)
  const names = (await locationPicker.locator('[data-world-key-location]').allTextContents()).map(
    (label) => label.split(' · ')[1]!,
  )
  expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en')))
  await expect(
    locationPicker.locator(`[data-world-key-location="${FERRY_MAINLAND_DOCK.sectorId}"]`),
  ).toContainText(FERRY_TERMINAL_NAMES.mainland)
  for (const terminalName of Object.values(FERRY_TERMINAL_NAMES)) {
    expect(names).toContain(terminalName)
  }
  await selectKeyLocation(page, FERRY_MAINLAND_DOCK.sectorId)
  await expect(selected(FERRY_MAINLAND_DOCK.sectorId)).toBeVisible()
  await expect(selected(FERRY_MAINLAND_DOCK.sectorId).locator('i')).toHaveCSS(
    'background-image',
    /atlas-markers-v01\.webp/,
  )
  await expect(page.getByRole('region', { name: 'Selected destination' })).toContainText('Y:8')
  const standardLocations = new Set(worldKeyLocations(before, null).map(({ id }) => id))
  const chart = before.geography === 'isola-archipelago-v1' ? before.atlas : undefined
  const favorite = before.atlas?.find(
    (cell) =>
      cell.charted &&
      !standardLocations.has(cell.id) &&
      cell.id !== before.position.sectorId &&
      sectorDisplayNumber(cell) !== null &&
      worldReachableTravelDestination(before.position, cell.id, chart),
  )
  expect(favorite).toBeDefined()
  await input.fill(String(sectorDisplayNumber(favorite)!))
  await input.press('Enter')
  const travelControls = page.getByRole('group', { name: 'World map controls', exact: true })
  const destinationCard = travelControls.getByRole('region', { name: 'Selected destination' })
  await expect(
    page.locator('#world-panel').getByRole('region', { name: 'Selected destination' }),
  ).toHaveCount(0)
  await expect(destinationCard).toContainText(favorite!.name)
  const cardStar = destinationCard.getByRole('button', { name: 'Favorite sector' })
  await cardStar.click()
  await expect(cardStar).toHaveAttribute('aria-pressed', 'true')
  await openKeyLocations(page)
  const entry = locationPicker.locator(`[data-world-key-location="${favorite!.id}"]`)
  const dropdownStar = locationPicker.getByRole('button', {
    name: `Remove ${favorite!.name} from favorites`,
    exact: true,
  })
  await expect(entry).toBeVisible()
  expect((await entry.boundingBox())!.x).toBeLessThan((await dropdownStar.boundingBox())!.x)
  for (const confirmed of [false, true]) {
    const response = page.waitForEvent('dialog')
    const removal = dropdownStar.click()
    const dialog = await response
    const prompt = dialog.message()
    if (confirmed) await dialog.accept()
    else await dialog.dismiss()
    await removal
    expect(prompt).toContain(favorite!.name)
    await expect(cardStar).toHaveAttribute('aria-pressed', String(!confirmed))
    await expect(entry).toHaveCount(confirmed ? 0 : 1)
  }
  await selectKeyLocation(page, known[0]!.id)
  await expect(selected(known[0]!.id)).toBeVisible()
  await expect(page.getByRole('dialog', { name: 'Confirm world travel' })).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: 'Focus Uncharted Lands', exact: true }),
  ).toHaveCount(0)
  expect((await world(page)).position).toEqual(before.position)
  expect((await world(page)).route).toEqual(before.route)
  expect(commands).toEqual([])
  await expect(destinationCard).toContainText(known[0]!.name)
  await expect(travelControls.getByRole('tab', { name: 'Locations', exact: true })).toHaveCount(0)
  await expect(
    travelControls.getByRole('button', { name: 'Map settings', exact: true }),
  ).toHaveCount(0)
  await expect(travelControls.getByText('Labels', { exact: true })).toHaveCount(0)
  if (!mobile) {
    const toolbar = (await travelControls.boundingBox())!
    const board = (await page.getByRole('group', { name: /World globe/ }).boundingBox())!
    expect(toolbar.y).toBeGreaterThan(board.y + board.height / 2)
    expect(toolbar.x).toBeGreaterThan(board.x + board.width / 2)
    const panel = page.locator('#world-panel')
    const compact = (await panel.boundingBox())!
    const chat = page.locator('[data-world-chat]')
    await expect(chat).toBeVisible()
    await panel.getByRole('button', { name: 'Maximize Locations' }).click()
    expect((await panel.boundingBox())!.height).toBeGreaterThan(compact.height)
    await expect(chat).toBeHidden()
    await expect(travelControls.getByRole('button', { name: 'Travel here' })).toBeInViewport()
    await panel.getByRole('button', { name: 'Minimize Locations' }).click()
    await expect(chat).toBeVisible()
    await panel.locator('#world-panel-content').evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    const scrolledToolbar = (await travelControls.boundingBox())!
    expect(scrolledToolbar.y).toBeCloseTo(toolbar.y, 0)
  }
  const travelHere = travelControls.getByRole('button', { name: 'Travel here', exact: true })
  const dockBox = (await travelControls.boundingBox())!
  const dockCenter = dockBox.x + dockBox.width / 2
  const travelBox = (await travelHere.boundingBox())!
  expect(Math.abs(travelBox.x + travelBox.width / 2 - dockCenter)).toBeLessThan(1)
  await travelHere.click()
  const confirm = travelControls.getByRole('button', { name: 'Confirm travel', exact: true })
  await expect(confirm).toBeInViewport()
  const cancel = travelControls.getByRole('button', { name: 'Cancel', exact: true })
  const [confirmBox, cancelBox] = await Promise.all([confirm.boundingBox(), cancel.boundingBox()])
  expect(Math.abs((confirmBox!.x + cancelBox!.x + cancelBox!.width) / 2 - dockCenter)).toBeLessThan(
    1,
  )
  for (const button of [confirm, cancel])
    expect(await button.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(
      true,
    )
  if (!mobile) {
    await expect(page.getByRole('group', { name: 'Confirm world travel' })).toBeVisible()
    await page.mouse.move(0, 0)
    await expect(confirm).toHaveCSS('background-color', 'rgb(40, 99, 74)')
    await expect(travelControls.getByRole('button', { name: 'Cancel', exact: true })).toHaveCSS(
      'background-color',
      'rgb(138, 60, 55)',
    )
  }
  await expect(page.getByRole('dialog', { name: 'Confirm world travel' })).toHaveCount(0)
  await travelControls.getByRole('button', { name: 'Cancel', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Confirm travel', exact: true })).toHaveCount(0)
  await travelControls.getByRole('button', { name: 'Travel here', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Confirm travel', exact: true })).toHaveCount(0)
  expect((await world(page)).position).toEqual(before.position)
  expect((await world(page)).route).toEqual(before.route)
  expect(commands).toEqual([])
  await capture(page, info, 'alphabetical-key-locations')

  if (info.project.name === 'mobile-chromium') {
    const locations = page.getByRole('tab', { name: 'Locations', exact: true })
    const panel = page.locator('#world-panel')
    if (await panel.isVisible()) await locations.click()
    await expect(panel).toBeHidden()
    await page.getByRole('button', { name: `Select ${known[0]!.name} town` }).click()
    await expect(selected(known[0]!.id)).toBeVisible()
    await expect(locations).toHaveAttribute('aria-selected', 'false')
    await expect(panel).toBeHidden()
    const travel = travelControls.getByRole('button', { name: 'Travel here', exact: true })
    await expect(travel).toBeEnabled()
    const [locationBounds, travelBounds] = await Promise.all([
      locations.boundingBox(),
      travel.boundingBox(),
    ])
    expect(locationBounds!.y + locationBounds!.height).toBeLessThan(travelBounds!.y)
    await travel.click()
    await expect(travelControls.getByRole('button', { name: 'Confirm travel' })).toBeInViewport()
    await expect(panel).toBeHidden()
    await travelControls.getByRole('button', { name: 'Cancel', exact: true }).click()
    expect((await world(page)).position).toEqual(before.position)
    expect(commands).toEqual([])
  }
})

test('ambient clouds, water and wildlife remain alive with bounded effects and can be paused', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Inspect ambient movement once.')
  test.setTimeout(90000)
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'verdant-expanse', 8, 4)
  await page.reload()
  const canvas = page.locator('canvas[data-world-stage]')
  // The separate Isola test owns the software WebGL build and context-loss checks.
  await expect(canvas).toHaveAttribute('data-world-terrain-renderer', 'new-engine-sector-map')
  await expect.poll(async () => Number(await canvas.getAttribute('data-clouds'))).toBeGreaterThan(0)
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-water-cells')))
    .toBeGreaterThan(0)
  const before = await canvas.screenshot()
  await page.waitForTimeout(2000)
  expect((await canvas.screenshot()).equals(before)).toBe(false)
  for (let i = 0; i < 12; i++) {
    await canvas.screenshot({
      path: info.outputPath(`ambient-motion-${String(i).padStart(2, '0')}.png`),
    })
    await page.waitForTimeout(500)
  }
  await capture(page, info, 'alive-map-clouds-water')
  await page.getByRole('button', { name: 'Map settings', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Ambient animation', exact: true }).uncheck()
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect(canvas).toHaveAttribute('data-clouds', '0')
  const ambientState = {
    clouds: await canvas.getAttribute('data-clouds'),
    cloudPhase: await canvas.getAttribute('data-cloud-phase'),
    wildlifeWalking: await canvas.getAttribute('data-wildlife-walking'),
  }
  const pauseState = async () => {
    const snapshot = await world(page)
    return {
      environment: snapshot.environment,
      serverNow: snapshot.serverNow,
      position: snapshot.position,
      routeLength: snapshot.route.length,
      playersDigest: createHash('sha256').update(JSON.stringify(snapshot.players)).digest('hex'),
      canvas: await canvas.evaluate((node) => ({ ...node.dataset })),
      artResources: await page.evaluate(() =>
        (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
          .filter((entry) => new URL(entry.name).pathname.startsWith('/media/art/'))
          .map((entry) => ({ path: new URL(entry.name).pathname, end: entry.responseEnd })),
      ),
    }
  }
  const pixelHash = () => canvas.evaluate(hashWorldBackingPixels)
  const beforePauseState = await pauseState()
  const beforePausePixelHash = await pixelHash()
  await canvas.screenshot({
    path: info.outputPath('terrain-motion-paused-before.png'),
  })
  await page.waitForTimeout(1200)
  expect({
    clouds: await canvas.getAttribute('data-clouds'),
    cloudPhase: await canvas.getAttribute('data-cloud-phase'),
    wildlifeWalking: await canvas.getAttribute('data-wildlife-walking'),
  }).toEqual(ambientState)
  const afterPauseState = await pauseState()
  const afterPausePixelHash = await pixelHash()
  await canvas.screenshot({
    path: info.outputPath('terrain-motion-paused-after.png'),
  })
  writeFileSync(
    info.outputPath('world-ambient-pause.json'),
    JSON.stringify({
      before: beforePauseState,
      after: afterPauseState,
      pixelHashes: { before: beforePausePixelHash, after: afterPausePixelHash },
    }),
  )
  expect(afterPausePixelHash).toBe(beforePausePixelHash)
  await openMapSettings(page)
  await page.getByRole('checkbox', { name: 'Ambient animation', exact: true }).check()
  await closeMapSettings(page)
  await expect.poll(async () => Number(await canvas.getAttribute('data-clouds'))).toBeGreaterThan(0)
})

test('scenic countryside has real blossom woodland, ruins, pools and open meadows', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Inspect original landscape sprites once.')
  test.setTimeout(120000)
  await enter(page)
  const initial = await world(page)
  for (const [id, name, landscape] of [
    ['atlas:62:28', 'Cherryblossom Grove', 'sakura'],
    ['atlas:58:27', 'Amberwood Glade', 'autumn'],
    ['atlas:48:22', 'Wisteria Hollow', 'wisteria'],
    ['atlas:69:36', 'Willow Cascades', 'willow'],
    ['atlas:50:34', 'Wildflower Meadow', 'wildflowers'],
  ] as const) {
    place(initial.characterId, id, 6, 4)
    await page.reload()
    await expect(page.locator('canvas[data-world-stage]')).toBeVisible()
    const scene = await world(page)
    const sector = scene.sectors.find((s) => s.id === id)!
    expect(sector.landscape).toBe(landscape)
    expect(sector.townId).toBeUndefined()
    const landmark = sector.landmarks.find((l) => l.name === name)!
    expect(landmark).toBeDefined()
    expect(sector.cells.find((c) => c.x === landmark.x && c.y === landmark.y)?.walkable).toBe(true)
    await stageWalk(page, { sectorId: id, x: landmark.x, y: landmark.y })
    await expect
      .poll(async () => (await world(page)).position, { timeout: 12000 })
      .toEqual({ sectorId: id, x: landmark.x, y: landmark.y })
    await expectLocation(page, name)
    if (landscape === 'willow')
      expect(sector.cells.some((c) => c.terrain === '~' && !c.walkable)).toBe(true)
    await capture(page, info, `countryside-${landscape}`)
  }
})

test('shows the coast terminal and keeps its Ferryman in Nearby outside boarding range', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'laptop-chromium', 'Exercise desktop and phone travel.')
  await enter(page)
  const { characterId } = await world(page)
  const showNearby = async () => {
    await openWorldTab(page, /Nearby/)
    return page.locator('[data-world-nearby-npc="world-ferryman"]')
  }
  place(characterId, FERRY_MAINLAND_DOCK.sectorId, FERRY_MAINLAND_DOCK.x, FERRY_MAINLAND_DOCK.y - 2)
  await reloadWorld(page)
  expect((await world(page)).ferry).toBeUndefined()
  const outside = await showNearby()
  await capture(page, info, 'coastal-ferry-terminal')
  await outside.getByRole('button', { name: 'Approach Krane (Ferryman)' }).click()
  const talk = outside.getByRole('button', { name: 'Talk to Krane (Ferryman)' })
  await expect(talk).toBeVisible({ timeout: 12_000 })
  await talk.click()
  const dialogue = page.getByRole('dialog', { name: 'Krane (Ferryman)' })
  await expect(dialogue).toBeVisible()
  // Talk appears at the approved visual landing. The dialogue waits for the committed position.
  const { position, ferry } = await world(page)
  expect(ferry?.port).toBe('mainland')
  expect(position.sectorId).toBe(FERRY_MAINLAND_DOCK.sectorId)
  expect(
    Math.abs(position.x - FERRY_MAINLAND_DOCK.x) + Math.abs(position.y - FERRY_MAINLAND_DOCK.y),
  ).toBe(1)
  await expect(dialogue.locator('img')).toHaveAttribute('src', /appearance.*neutral\.svg$/)
  await expect(dialogue.locator('img')).toHaveCSS('object-fit', 'cover')
  const portraitFrame = (await dialogue.locator('img').locator('..').boundingBox())!
  expect(Math.abs(portraitFrame.width - portraitFrame.height)).toBeLessThan(1)
  await expect
    .poll(() => dialogue.locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0)
  await capture(page, info, 'coastal-ferryman-dialogue')
  if (info.project.name === 'mobile-chromium')
    await expect(page.locator('#world-panel')).toBeHidden()
  const quickAction = page.locator('[data-world-quick-action]')
  await expect(quickAction).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(quickAction).toHaveAccessibleName('Talk to Krane (Ferryman)')
  const pad = page.getByRole('group', { name: 'World movement pad' })
  if (info.project.name === 'mobile-chromium') {
    await expect(pad.locator('[data-world-quick-action]')).toHaveAccessibleName(
      'Talk to Krane (Ferryman)',
    )
  } else {
    await expect(pad).toHaveCount(0)
  }
})

test('settles an arrived ferry at the active Uncharted coast and lets the passenger explore and return to the terminal', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'laptop-chromium', 'Exercise desktop and phone travel.')
  test.setTimeout(90000)
  await enter(page)
  const { characterId } = await world(page)
  const passage = JSON.parse(
    sql(`
    with clock as (select app_private.world_ferry_now_v1() t),
    rotation as (select t, app_private.world_void_rotation_v1(t) active from clock)
    select jsonb_build_object('now', t, 'next', active->'nextRollAt',
      'dock', app_private.world_void_ferry_dock_v1(active->>'realmId')) from rotation;
  `),
  ) as { now: number; next: number; dock: WorldView['position'] }
  test.skip(passage.next - passage.now < 120_000, 'A production-style evacuation is imminent.')
  const arrivalAt = passage.now - 2_000
  const departureAt = arrivalAt - 300_000
  const { dock } = passage
  const boarded = {
    position: { sectorId: 'ferry:outbound:' + departureAt, x: 6, y: 4 },
    route: [],
    routeDestination: null,
    nextStepAt: null,
    ferry: {
      direction: 'outbound',
      departureAt,
      arrivalAt,
      activeVoid: true,
      origin: FERRY_MAINLAND_DOCK,
    },
  }
  sql(
    `update app_private.character_world_state set state = state || '${JSON.stringify(boarded)}'::jsonb where character_id='${characterId}'::uuid`,
  )
  await page.reload()
  const scene = await world(page)
  expect(scene.position).toEqual(dock)
  expect(scene.ferry?.port).toBe('uncharted')
  const terminal = scene.sectors.find(({ id }) => id === dock.sectorId)!
  expect(terminal.landmarks).toContainEqual(
    expect.objectContaining({ name: FERRY_TERMINAL_NAMES.uncharted }),
  )
  expect(terminal.ferryDock).toMatchObject({ x: dock.x, y: dock.y })
  const { shoreSide } = terminal.ferryDock!
  const shore = FERRY_SHORE_VECTOR[shoreSide]
  const jetty = { sectorId: dock.sectorId, x: dock.x + shore.x, y: dock.y + shore.y }
  expect(terminal.cells).toContainEqual(
    expect.objectContaining({
      x: jetty.x,
      y: jetty.y,
      terrain: 'j',
      walkable: true,
    }),
  )
  expect(terminal.cells).toContainEqual(expect.objectContaining({ terrain: '~', walkable: false }))
  expect(scene.atlas!.every((cell) => !cell.id.startsWith('void:'))).toBe(true)
  const station = page.getByRole('region', { name: 'Ferry station' })
  await expect(station.getByRole('button', { name: /Talk to .+ \(Ferryman\)/ })).toBeVisible()
  await stageWalk(page, jetty, scene)
  await expect.poll(async () => (await world(page)).position).toEqual(jetty)
  const walk = { ...dock, x: dock.x + 2 }
  await stageWalk(page, walk)
  await expect.poll(async () => (await world(page)).position).toEqual(walk)
  expect((await world(page)).ferry).toBeUndefined()
  const approach = { ...dock, x: dock.x + 1 }
  await stageWalk(page, approach)
  await expect.poll(async () => (await world(page)).position).toEqual(approach)
  await expect(station).toBeVisible()
  await capture(page, info, 'active-uncharted-ferry-terminal')
})

test('walks the offshore bridge and resumes at the scenic tower after reload', async ({
  page,
}, info) => {
  test.skip(info.project.name === 'laptop-chromium', 'Exercise desktop and phone travel.')
  test.setTimeout(90000)
  await enter(page)
  const { characterId } = await world(page)
  place(characterId, OFFSHORE_DISCOVERY.mainlandSectorId, 2, 4)
  await page.reload()
  await page.getByRole('button', { name: /Open world atlas/ }).click()
  await reviewSectorTravel(page, OFFSHORE_DISCOVERY.islandSectorId)
  const target = { sectorId: OFFSHORE_DISCOVERY.islandSectorId, x: 6, y: 4 }
  await expect.poll(async () => (await world(page)).position, { timeout: 20000 }).toEqual(target)
  await page.reload()
  const scene = await world(page)
  expect(scene.position).toEqual(target)
  const tower = scene.sectors.find((sector) => sector.id === target.sectorId)!.landmarks[0]!
  expect(tower.name).toBe('The Lanternward Tower')
  expect(scene.interactions.some((interaction) => interaction.objectiveId === tower.id)).toBe(false)
  await capture(page, info, 'lanternward-isle-tower')
})

test('charted globe travel survives unrelated frontier discoveries and retains bounded authoritative continuation', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium', 'Exercise distant canonical routing once.')
  test.setTimeout(60000)
  await enter(page)
  const initial = await world(page)
  place(initial.characterId, 'atlas:47:33', 6, 4)
  sql(
    `update app_private.character_world_state set state=jsonb_set(state,'{discoveries}',coalesce(state->'discoveries','{}'::jsonb)||'{"survey-01":[110]}'::jsonb) where character_id='${initial.characterId}'::uuid`,
  )
  await page.reload()
  const approval = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/world' &&
      response.request().postDataJSON()?.intent?.kind === 'walk' &&
      response.request().postDataJSON()?.intent?.destination?.sectorId === 'verdant-expanse',
  )
  await stageWalk(page, { sectorId: 'verdant-expanse', x: 6, y: 4 })
  const response = await approval
  expect(response.status()).toBe(200)
  const receipt = await response.json()
  expect(receipt.kind).toBe('movement')
  expect(receipt.route).toHaveLength(256)
  expect(receipt.routeDestination).toEqual({ sectorId: 'verdant-expanse', x: 6, y: 4 })
  expect(receipt.route.every((step: WorldView['route'][number]) => step.durationMs === 200)).toBe(
    true,
  )
  // Next's empty route announcer also has role=alert outside the game main.
  // Require the actual World error surface to remain absent.
  await expect(page.locator('main').getByRole('alert')).toHaveCount(0)
  await capture(page, info, 'distant-globe-route-approved')
  const stopped = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/world' &&
      response.request().postDataJSON()?.intent?.kind === 'stop',
  )
  await page.locator('canvas[data-world-stage]').press('Escape')
  expect((await stopped).status()).toBe(200)
  await expect.poll(async () => (await world(page)).route.length).toBe(0)
})

registerWorldInputCases({ enter, world, place, stageWalk, capture, openJournal })
registerWorldLandscapeCases({ enter, world, place, stageWalk, capture })
registerWorldArtReviewCases({ enter, world, sql, capture, stageWalk })
registerWorldMapCorrectionCases({ enter, world, sql, stageWalk })
registerWorldMultiplayerLoadCase({ enter, world, place, sql })

test('known neighbouring players follow the visible viewport with service-only presence authority', async ({
  page,
  browser,
}, info) => {
  await verifyWorldScenePresence(page, browser, info, {
    enter,
    world,
    place,
    sql,
    capture,
    stageWalk,
  })
})

test('approach arrival controls remain immediate with slow presentation and legal attacks keep canonical authority', async ({
  page,
  browser,
}, info) => {
  await verifyWorldInstantActions(page, browser, info, {
    enter,
    world,
    place,
    sql,
    capture,
    stageWalk,
  })
})
