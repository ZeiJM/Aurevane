import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { expect, test } from '@playwright/test'
import { provisionAccountAndEnterCharacter } from './pv1f-test-helpers'
import { readWorldSnapshot } from './world-read-observation'
import { FERRY_DURATION_MS } from '../src/world/ferry'

test('opens the painted Isola Atlas and authorizes boarding only at the regional terminal', async ({
  page,
}, info) => {
  test.skip(
    process.env.AUREVANE_WORLD_GEOGRAPHY !== 'isola-archipelago-v1',
    'Requires the isolated Isola chart',
  )
  test.setTimeout(120_000)
  expect(['127.0.0.1', 'localhost']).toContain(
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!).hostname,
  )
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  const suffix = randomUUID()
    .slice(0, 8)
    .replace(/[0-9]/g, (digit) => String.fromCharCode(65 + Number(digit)))
  await provisionAccountAndEnterCharacter({
    page,
    email: `isola-${randomUUID()}@example.com`,
    password: 'Isola-browser-2026!',
    characterName: `Isola ${suffix}`,
  })
  const globe = page.waitForResponse(
    (response) => response.url().endsWith('/isola-globe-v04.webp') && response.ok(),
  )
  await page.goto('/game/world')
  await expect(page.locator('[data-world-workspace]')).toBeVisible()
  const read = async () =>
    readWorldSnapshot(await page.request.get('/api/world', { maxRetries: 1 }))
  const initial = await read()
  expect(initial.geography).toBe('isola-archipelago-v1')
  expect(initial.isolaFerryLanes).toHaveLength(13)
  expect(initial.atlas?.find(({ id }) => id === 'starfall-highlands')).toMatchObject({
    column: 32,
    row: 19,
    sectorNumber: expect.any(Number),
  })
  expect(initial.atlas?.find(({ id }) => id === 'atlas:39:25')).toMatchObject({
    terminal: { x: 5, y: 0 },
  })
  await page.getByRole('button', { name: /Open world atlas/ }).click()
  await expect(page.getByRole('group', { name: /World globe/ })).toBeVisible()
  await globe
  await page.screenshot({ path: info.outputPath('isola-atlas.png') })

  const post = (version: number, intent: Record<string, unknown>) =>
    page.request.post('/api/world', {
      data: {
        characterId: initial.characterId,
        expectedVersion: version,
        commandId: randomUUID(),
        intent,
      },
    })
  const booking = {
    kind: 'buy-ferry-boarding',
    serviceId: 'crown-to-starfall',
    departureAt: initial.serverNow + FERRY_DURATION_MS,
  }
  expect((await post(initial.version, booking)).ok()).toBe(false)

  const container = execFileSync(
    'docker',
    ['ps', '--filter', 'name=supabase_db_', '--format', '{{.Names}}'],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n')[0]
  expect(container).toBeTruthy()
  expect(initial.characterId).toMatch(/^[\da-f-]{36}$/)
  const port = { sectorId: 'atlas:42:30', x: 10, y: 3 }
  const placeExplorer = (position: { sectorId: string; x: number; y: number }) =>
    execFileSync('docker', [
      'exec',
      container!,
      'psql',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
      '-c',
      `update app_private.character_world_state set state = state || '${JSON.stringify({
        position,
        route: [],
        nextStepAt: null,
        safe: true,
      })}'::jsonb where character_id='${initial.characterId}'::uuid`,
    ])
  placeExplorer(port)
  await page.reload()
  const stage = page.locator('canvas[data-world-stage]')
  await expect(stage).toHaveAttribute('data-world-map-scene', 'retained-travel')
  if (process.env.AUREVANE_WORLD_MESH_TEST === '1') {
    await expect(stage).toHaveAttribute('data-world-terrain-renderer', 'new-engine-travel-webgl', {
      timeout: 15_000,
    })
    const mesh = page.locator('canvas[data-world-terrain-mesh]')
    await expect(mesh).toBeVisible()
    await expect(stage).toHaveAttribute('data-world-frame-output', 'layered')
    await expect(stage).toBeVisible()
    await expect(page.locator('canvas[data-world-identity]')).toBeVisible()
    await stage.screenshot({ path: info.outputPath('isola-new-engine-terrain.png') })
    await mesh.evaluate((element) => {
      const canvas = element as HTMLCanvasElement
      const loss = canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')
      if (!loss) throw new Error('The test renderer has no context-loss extension.')
      loss.loseContext()
    })
    await expect(stage).toHaveAttribute('data-world-terrain-renderer', 'new-engine-travel-canvas')
    await expect(stage).toHaveAttribute('data-world-frame-output', 'canvas')
    await expect(stage).toHaveAttribute('data-world-map-scene', 'retained-travel')
    await expect(stage).toHaveCSS('opacity', '1')
    await expect(mesh).toHaveCount(0)
  }
  const atDock = await read()
  expect(atDock.position).toEqual(port)
  const service = atDock.ferry?.isolaServices?.find(
    ({ serviceId }) => serviceId === booking.serviceId,
  )
  expect(service).toMatchObject({ destination: 'Wisteria Quay', skipper: 'Vela Quill' })
  await expect(page.getByRole('button', { name: /Aureth Quay.*Talk to Caro Vale/ })).toBeVisible()
  const purchase = await post(atDock.version, { ...booking, departureAt: service!.departureAt })
  expect(purchase.ok(), await purchase.text()).toBe(true)
  const reserved = await read()
  expect(reserved.ferry?.ticket).toMatchObject({ direction: 'isola:crown-to-starfall:forward' })
  await page.reload()
  await page.getByRole('region', { name: 'Ferry station' }).getByRole('button').click()
  const ferryman = page.getByRole('dialog', { name: 'Caro Vale (Ferryman)' })
  await ferryman.getByRole('button', { name: 'Cancel booking', exact: true }).click()
  await expect(ferryman).toContainText('No refund will be issued.')
  await ferryman.getByRole('button', { name: 'Confirm cancellation' }).click()
  const destinations = ferryman.getByRole('list', { name: 'Ferry destinations' })
  await expect(destinations).toContainText('3 min crossing · 2 min boarding')
  await ferryman.getByText('More destinations', { exact: true }).click()
  const connections = ferryman.getByRole('list', { name: 'Connecting ferry destinations' })
  await expect(connections).toContainText('Morrow Quay')
  await expect(connections).toContainText('Lanternward Quay')
  await expect(connections).toContainText('5 min Uncharted crossing · 5 min boarding')
  await ferryman.getByText('More destinations', { exact: true }).click()
  expect((await read()).ferry?.ticket).toBeUndefined()
  await destinations.getByRole('button', { name: /Glasswind Quay/ }).click()
  await expect
    .poll(async () => (await read()).ferry?.ticket?.direction)
    .toBe('isola:crown-to-glasswind:forward')
  await page.screenshot({ path: info.outputPath('isola-ferry-terminal.png') })

  const lantern = { sectorId: 'atlas:126:35', x: 3, y: 0 }
  const jetty = { ...lantern, y: 1 }
  placeExplorer(lantern)
  await page.reload()
  const lanternView = await read()
  expect(lanternView.position).toEqual(lantern)
  const harbor = lanternView.sectors.find(({ id }) => id === lantern.sectorId)!
  expect(harbor.ferryDock).toMatchObject({ x: lantern.x, y: lantern.y, shoreSide: 'south' })
  expect(harbor.cells.find(({ x, y }) => x === jetty.x && y === jetty.y)).toMatchObject({
    terrain: 'j',
    walkable: true,
  })
  const canvas = page.locator('canvas[data-world-stage]')
  await expect(canvas).toBeVisible()
  await canvas.press('ArrowDown')
  await expect.poll(async () => (await read()).position).toEqual(jetty)
  await page.screenshot({ path: info.outputPath('isola-walkable-jetty.png') })

  const active = await read()
  if (active.ferry?.ticket) {
    const cancelled = await post(active.version, {
      kind: 'cancel-ferry-booking',
      direction: active.ferry.ticket.direction,
      departureAt: active.ferry.ticket.departureAt,
    })
    expect(cancelled.ok(), await cancelled.text()).toBe(true)
  }
  placeExplorer({ sectorId: 'atlas:120:7', x: 12, y: 0 })
  await page.reload()
  const morrow = await read()
  const returnSailing = morrow.ferry?.isolaServices?.find(
    ({ serviceId }) => serviceId === 'gildtide-to-morrow',
  )
  expect(returnSailing).toMatchObject({
    direction: 'isola:gildtide-to-morrow:reverse',
    destination: 'Gildtide Ferry Terminal',
  })
  const morrowBooking = await post(morrow.version, {
    kind: 'buy-ferry-boarding',
    serviceId: returnSailing!.serviceId,
    departureAt: returnSailing!.departureAt,
  })
  expect(morrowBooking.ok(), await morrowBooking.text()).toBe(true)
  expect((await read()).ferry?.ticket?.direction).toBe('isola:gildtide-to-morrow:reverse')
  expect(errors).toEqual([])
})
