import {
  openMapSettings,
  closeMapSettings,
  openWorldTab,
  closeWorldDrawer,
} from './world-map-settings-helpers'
import {
  expect,
  test,
  type Locator,
  type Page,
  type Response,
  type TestInfo,
} from '@playwright/test'
import { GRID_WIDTH, GRID_HEIGHT, STEP_MS } from '../src/world/catalog'
import type { WorldView } from '../src/world/types'
import { worldRenderTerrain } from '../src/components/world/map-render-terrain'
import { localRoute, mapPoint } from '../src/components/world/world-motion'
import { projectMapPoint } from '../src/components/world/map-projection'
import {
  GLOBE_MAX_ZOOM,
  WORLD_MIN_ZOOM,
  worldZoomFromPercent,
  worldZoomPercent,
} from '../src/components/world/world-zoom'
import { worldSceneCoversViewport } from '../src/components/world/world-scene-coverage'
import {
  installWorldGroundCoverage,
  missingPublicGround,
  type GroundCoverageFrame,
} from './world-ground-coverage'
import { installWorldRenderTiming, readWorldRenderTiming } from './world-render-diagnostics'
import { observeWorldRead } from './world-read-observation'
import { measureWorldContinuity } from './world-browser-task-trace'
import { WORLD_WRITE_DELAY_HEADER, WORLD_WRITE_DELAY_MS } from './world-hold-proxy'
import { clickWorldGroundSequence } from './world-ground-click-sequence'
import { wrappedMapX } from '../src/world/topology'
import { samePosition } from '../src/world/travel'
import type { WorldMovementReceipt } from '../src/world/movement-receipt'
import { APPEARANCE_FRAME } from '../src/appearance/appearance-manifest'
import { AUTHORED_WORLD_MOTION } from '../src/appearance/appearance-world-motion-layout'
import { directionalStep, walkOffset } from '../src/world/directional-walk'
import { writeFile } from 'node:fs/promises'
import sharp from 'sharp'

// Atlas fixtures create authored characters. Their feet sit at 113px in a 2× source frame.
const LOCAL_AUTHORED_ACTOR = {
  width: APPEARANCE_FRAME.width,
  height: APPEARANCE_FRAME.height,
  anchorX: APPEARANCE_FRAME.anchorX,
  anchorY: 56.5,
  scale: 1.53,
}

function captureLocalNameplate(el: HTMLElement | SVGElement) {
  const context = document
    .querySelector<HTMLCanvasElement>('canvas[data-world-identity]')!
    .getContext('2d')!
  const draw = context.fillText.bind(context)
  context.fillText = (text, x, y, maxWidth) => {
    const name = el.dataset.characterName!
    if (
      context.textAlign === 'left' &&
      (text === name || (text.endsWith('…') && name.startsWith(text.slice(0, -1))))
    ) {
      el.dataset.testNameplateDraw = JSON.stringify({
        text,
        fullNameWidth: context.measureText(name).width,
        textWidth: context.measureText(text).width,
        tileSize: Number(el.dataset.tileSize),
        font: context.font,
        align: context.textAlign,
        x,
        y,
        compressed: maxWidth !== undefined,
      })
    }
    if (maxWidth === undefined) draw(text, x, y)
    else draw(text, x, y, maxWidth)
  }
}

function captureLocalIdentity(el: HTMLElement | SVGElement, frame: typeof LOCAL_AUTHORED_ACTOR) {
  const context = document
    .querySelector<HTMLCanvasElement>('canvas[data-world-identity]')!
    .getContext('2d')!
  const draw = context.drawImage
  const ellipse = context.ellipse
  let anchor: { x: number; y: number } | undefined
  context.ellipse = function (x, y, ...args) {
    anchor = { x, y }
    return Reflect.apply(ellipse, this, [x, y, ...args])
  }
  context.drawImage = function (
    this: CanvasRenderingContext2D,
    image: CanvasImageSource,
    ...args: number[]
  ) {
    const position = anchor
    anchor = undefined
    const result = Reflect.apply(draw, this, [image, ...args])
    if (context.strokeStyle !== '#ead399') return result
    const [left, top, width, height] = args.slice(-4)
    const ratio = context.getTransform().a
    const cached = args.length === 4
    const isAtlas =
      image instanceof HTMLImageElement
        ? image.naturalWidth > 0
        : image instanceof ImageBitmap && image.width > 0
    if (
      width &&
      height &&
      ((args.length === 8 && isAtlas) ||
        (cached && (image instanceof ImageBitmap || image instanceof HTMLCanvasElement)))
    ) {
      // The actor's marker is at the feet, above the padded raster's bottom edge.
      const actorScale = (Number(el.dataset.tileSize) / 64) * frame.scale
      const actorEdge = (value: number) =>
        cached ? (Math.round(value * ratio) - 4) / ratio : value
      if (
        position &&
        (Math.abs(left! - actorEdge(position.x - frame.anchorX * actorScale)) > 1e-9 ||
          Math.abs(top! - actorEdge(position.y - frame.anchorY * actorScale)) > 1e-9)
      )
        return result
      el.dataset.testIdentityDraw = JSON.stringify({
        x: position?.x ?? left! + width / 2,
        y: position?.y ?? top! + height,
        actor: !!position,
        cached,
        width,
        height,
        ratio,
      })
    }
    return result
  } as typeof context.drawImage
}

async function readLocalNameplate(
  canvas: ReturnType<Page['locator']>,
  name: string,
  tileSize: number,
) {
  await expect
    .poll(() =>
      canvas.evaluate((el) => JSON.parse(el.dataset.testNameplateDraw ?? 'null')?.tileSize),
    )
    .toBeCloseTo(tileSize)
  const metrics = await canvas.evaluate((el) => {
    const identity = document.querySelector<HTMLCanvasElement>('canvas[data-world-identity]')!
    const bounds = identity.getBoundingClientRect()
    return {
      ...JSON.parse(el.dataset.testNameplateDraw!),
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
      backingWidth: identity.width,
      backingHeight: identity.height,
      density: devicePixelRatio || 1,
    }
  })
  const availableWidth = Math.max(112, (180 * metrics.tileSize) / 64) - 12
  if (metrics.fullNameWidth <= availableWidth) expect(metrics.text).toBe(name)
  else {
    expect(metrics.text).toMatch(/.+…$/)
    expect(name.startsWith(metrics.text.slice(0, -1))).toBe(true)
  }
  expect(metrics.textWidth).toBeLessThanOrEqual(availableWidth)
  expect(metrics.compressed).toBe(false)
  expect(metrics.align).toBe('left')
  expect(Number(/(\d+)px/.exec(metrics.font)![1])).toBeGreaterThanOrEqual(11)
  for (const value of [metrics.left, metrics.top, metrics.x, metrics.y])
    expect(value * metrics.density).toBeCloseTo(Math.round(value * metrics.density), 4)
  expect(metrics.width * metrics.density).toBeCloseTo(metrics.backingWidth, 1)
  expect(metrics.height * metrics.density).toBeCloseTo(metrics.backingHeight, 1)
  return metrics
}

async function verifyWorldTerrainRecovery(canvas: ReturnType<Page['locator']>) {
  const before = await canvas.evaluate((element) => {
    const stage = element as HTMLCanvasElement
    const context = stage.getContext('2d')!
    const { desynchronized } = context.getContextAttributes()
    const { frameNow, travellerX, travellerY } = stage.dataset
    // Clear the backing store and simulate the browser lifecycle on the
    // mounted canvas. The real browser still has to paint the restored frame.
    stage.width = stage.width
    stage.dispatchEvent(new Event('contextlost', { cancelable: true }))
    return { desynchronized, frameNow, travellerX, travellerY }
  })
  expect(before.desynchronized).toBe(false)
  await canvas.evaluate(async (element) => {
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
    element.dispatchEvent(new Event('contextrestored'))
  })
  await expect.poll(() => canvas.getAttribute('data-frame-now')).not.toBe(before.frameNow)
  const colors = await canvas.evaluate((element) => {
    // Sample a copy once so the live canvas stays on its regular compositor.
    const stage = element as HTMLCanvasElement
    const copy = document.createElement('canvas')
    copy.width = 16
    copy.height = 16
    const context = copy.getContext('2d')!
    const plane = stage.parentElement?.querySelector('[data-world-ground-plane]:not([hidden])')
    if (plane) {
      const map = stage.getBoundingClientRect()
      for (const tile of plane.querySelectorAll('canvas')) {
        const bounds = tile.getBoundingClientRect()
        const x = copy.width / map.width
        const y = copy.height / map.height
        context.drawImage(
          tile,
          (bounds.left - map.left) * x,
          (bounds.top - map.top) * y,
          bounds.width * x,
          bounds.height * y,
        )
      }
    }
    context.drawImage(stage, 0, 0, copy.width, copy.height)
    const pixels = context.getImageData(0, 0, copy.width, copy.height).data
    const colors = new Set<number>()
    for (let i = 0; i < pixels.length; i += 4)
      colors.add(pixels[i]! * 65536 + pixels[i + 1]! * 256 + pixels[i + 2]!)
    return colors.size
  })
  expect(colors).toBeGreaterThan(16)
  await expect(canvas).toHaveAttribute('data-traveller-x', before.travellerX!)
  await expect(canvas).toHaveAttribute('data-traveller-y', before.travellerY!)
}

export async function verifyWorldPresentation(
  page: Page,
  info: TestInfo,
  {
    enter,
    world,
    place,
    capture,
  }: {
    enter: (page: Page) => Promise<string>
    world: (page: Page) => Promise<WorldView>
    place: (characterId: string, sectorId: string, x: number, y: number) => void
    capture: (page: Page, info: TestInfo, name: string) => Promise<void>
  },
) {
  test.skip(info.project.name === 'laptop-chromium', 'Check mouse and touch layouts once each.')
  test.setTimeout(90000)
  if (info.project.name === 'desktop-chromium') {
    await page.goto('/')
    await expect(page.getByTestId('account-shell')).toBeVisible()
    const cursor = await page.locator('body').evaluate((el) => getComputedStyle(el).cursor)
    expect(cursor).toMatch(/url\(".*\/cursors\/aurevane-arrow-v02\.png"\) 3 2, auto$/)
    const enterButton = page.getByRole('button', { name: 'Enter AUREVANE', exact: true })
    const handCursor = await enterButton.evaluate((el) => getComputedStyle(el).cursor)
    expect(handCursor).toMatch(/url\(".*\/cursors\/aurevane-hand-v02\.png"\) 8 2, pointer$/)
    await expect(
      page.getByRole('link', { name: 'AUREVANE account entry home', exact: true }),
    ).toHaveCSS('cursor', handCursor)
    await expect(page.getByLabel('Email', { exact: true })).toHaveCSS('cursor', 'text')
    await expect(page.getByLabel('Password', { exact: true })).toHaveCSS('cursor', 'text')
    const recover = page.getByRole('button', { name: 'Forgot password?', exact: true })
    await expect(recover).toHaveCSS('cursor', handCursor)
    await recover.click()
    await expect(page.getByRole('button', { name: 'Send reset link', exact: true })).toHaveCSS(
      'cursor',
      handCursor,
    )
    await expect(page.getByLabel('Email', { exact: true })).toHaveCSS('cursor', 'text')
    for (const [style, hotspot] of [
      [cursor, { x: 3, y: 2 }],
      [handCursor, { x: 8, y: 2 }],
    ] as const) {
      const asset = await page.evaluate(
        async ({ style, hotspot }) => {
          const image = new Image()
          image.src = style.match(/url\("([^"]+)"\)/)![1]!
          await image.decode()
          const canvas = document.createElement('canvas')
          canvas.width = image.naturalWidth
          canvas.height = image.naturalHeight
          const context = canvas.getContext('2d')!
          context.drawImage(image, 0, 0)
          const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
          return {
            width: canvas.width,
            height: canvas.height,
            transparentPixels: pixels.filter((alpha, index) => index % 4 === 3 && alpha === 0)
              .length,
            hotspotAlpha: context.getImageData(hotspot.x, hotspot.y, 1, 1).data[3],
          }
        },
        { style, hotspot },
      )
      expect(asset.width).toBe(32)
      expect(asset.height).toBe(32)
      expect(asset.transparentPixels).toBeGreaterThan(0)
      expect(asset.hotspotAlpha).toBeGreaterThan(200)
    }
  }
  let worldAtlas: Response | undefined
  const recordWorldAtlas = (response: Response) => {
    const path = new URL(response.url()).pathname
    if (
      path.includes('/character-catalogue/') &&
      path.endsWith(`/${AUTHORED_WORLD_MOTION.filename}`)
    )
      worldAtlas = response
  }
  page.on('response', recordWorldAtlas)
  await enter(page)
  await expect.poll(() => worldAtlas?.status()).toBe(200)
  page.off('response', recordWorldAtlas)
  expect(worldAtlas!.headers()['content-type']).toBe('image/webp')
  expect(await sharp(await worldAtlas!.body()).metadata()).toMatchObject({
    width: (AUTHORED_WORLD_MOTION.frames + 1) * AUTHORED_WORLD_MOTION.width,
    height: AUTHORED_WORLD_MOTION.facings * AUTHORED_WORLD_MOTION.height,
    hasAlpha: true,
  })
  const initial = await world(page)
  if (info.project.name === 'mobile-chromium') await openWorldTab(page, /^Nearby/)
  await expect(page.getByRole('button', { name: 'View Town', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'View 360°', exact: true })).toHaveCount(0)
  place(initial.characterId, 'atlas:58:28', 6, 4)
  await page.reload()
  const canvas = page.locator('canvas[data-world-stage]'),
    workspace = page.locator('[data-world-workspace]'),
    panel = page.getByRole('complementary', { name: 'World details', exact: true })
  const worldChat = page.locator('[data-world-chat]')
  const drawer = info.project.name === 'mobile-chromium'
  const initialChat = drawer ? null : await worldChat.boundingBox()
  await openWorldTab(page, /^Nearby/)
  const normalBounds = (await panel.boundingBox())!
  for (const label of ['Places', 'Missions', 'Nearby']) {
    await openWorldTab(page, new RegExp(`^${label}`))
    expect((await panel.boundingBox())!.height).toBeCloseTo(normalBounds.height, 0)
    if (initialChat) expect((await worldChat.boundingBox())!.y).toBeCloseTo(initialChat.y, 0)
    await panel.getByRole('button', { name: `Maximize ${label}` }).click()
    expect((await panel.boundingBox())!.height).toBeGreaterThan(normalBounds.height)
    await expect(worldChat).toBeHidden()
    await panel.getByRole('button', { name: `Minimize ${label}` }).click()
    expect((await panel.boundingBox())!.height).toBeCloseTo(normalBounds.height, 0)
  }
  if (initialChat) await expect(worldChat).toBeVisible()
  if (drawer) await openWorldTab(page, /^Activity/)
  const standardChat = (await worldChat.boundingBox())!
  const composer = worldChat.getByRole('textbox')
  const draft = 'Still here after maximizing'
  await composer.fill(draft)
  const maximizeActivity = worldChat.getByRole('button', {
    name: 'Maximize Activity',
    exact: true,
  })
  const minimizeActivity = worldChat.getByRole('button', {
    name: 'Minimize Activity',
    exact: true,
  })
  if (drawer) await maximizeActivity.tap()
  else await maximizeActivity.click()
  await expect(minimizeActivity).toHaveAttribute('aria-expanded', 'true')
  const expandedChat = (await worldChat.boundingBox())!
  expect(expandedChat.height).toBeGreaterThan(standardChat.height)
  const expectActivityFitsWorkspace = async () => {
    const area = (await workspace.boundingBox())!
    const activity = (await worldChat.boundingBox())!
    expect(Math.abs(activity.x - area.x)).toBeLessThan(10)
    expect(Math.abs(activity.y - area.y)).toBeLessThan(10)
    expect(Math.abs(area.x + area.width - activity.x - activity.width)).toBeLessThan(10)
    expect(Math.abs(area.y + area.height - activity.y - activity.height)).toBeLessThan(10)
  }
  if (drawer) {
    await expectActivityFitsWorkspace()
    await expect(workspace.locator('[data-world-map-header]')).toHaveAttribute('inert', '')
  }
  await expect(panel).toBeHidden()
  await expect(composer).toHaveValue(draft)
  if (drawer) await minimizeActivity.tap()
  else await minimizeActivity.click()
  await expect(maximizeActivity).toBeFocused()
  expect((await worldChat.boundingBox())!.height).toBeCloseTo(standardChat.height, 0)
  await expect(composer).toHaveValue(draft)
  if (drawer) {
    await expect(workspace.locator('[data-world-map-header]')).not.toHaveAttribute('inert')
    await expect(page.getByRole('tab', { name: /^Activity/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
    await maximizeActivity.tap()
    const portrait = page.viewportSize()!
    await page.setViewportSize({ width: portrait.height, height: portrait.width })
    await expect(minimizeActivity).toBeInViewport()
    await expectActivityFitsWorkspace()
    await page.setViewportSize(portrait)
    await page.keyboard.press('Escape')
    await expect(maximizeActivity).toHaveAttribute('aria-expanded', 'false')
    await expect(composer).toHaveValue(draft)
  }
  await composer.clear()
  if (drawer) await openWorldTab(page, /^Nearby/)
  await expect(panel).toBeVisible()
  const conditions = workspace.locator('[data-world-day-phase]').locator('..')
  await expect(conditions).toBeVisible()
  const { background, ratios } = await conditions.evaluate((badge) => {
    const luminance = (color: string) => {
      const [r, g, b] = (color.match(/\d+/g) ?? []).map((part) => {
        const channel = Number(part) / 255
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
    }
    const background = getComputedStyle(badge).backgroundColor
    const surface = luminance(background)
    const ratios = Array.from(badge.children, (label) => {
      const text = luminance(getComputedStyle(label).color)
      return (Math.max(surface, text) + 0.05) / (Math.min(surface, text) + 0.05)
    })
    return { background, ratios }
  })
  expect(background).toMatch(/^rgb\(/)
  expect(ratios).toHaveLength(3)
  expect(Math.min(...ratios)).toBeGreaterThanOrEqual(4.5)
  await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
  await verifyWorldTerrainRecovery(canvas)
  await expect(canvas).toHaveAttribute('data-retained-ground', 'true')
  await expect(workspace.locator('[data-world-ground-plane] canvas').first()).toBeAttached()
  if (info.project.name === 'mobile-chromium') await openWorldTab(page, /^Nearby/)
  const coordinates = workspace.locator('[data-world-coordinates]')
  await expect(coordinates).toHaveCount(1)
  await expect(panel.locator('[data-world-panel-foot] [data-world-coordinates]')).toHaveCount(1)
  await expect(coordinates).toContainText('Sector 817')
  await expect(coordinates).toContainText('X:760 · Y:256')
  const headerCoordinates = workspace.locator('[data-world-header-coordinates]')
  await expect(headerCoordinates).toHaveText('Sector 817')
  expect(
    await headerCoordinates.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
  ).toBe(true)
  await expect(page.getByRole('button', { name: 'View Town', exact: true })).toHaveCount(0)
  const labelsToggle = workspace.getByRole('checkbox', {
    name: 'Map location labels',
    exact: true,
  })
  const atlasTab = page.getByRole('tab', { name: 'Locations', exact: true })
  const ensureDetails = async () => {
    if (await panel.isVisible()) return
    if (await atlasTab.isVisible()) await atlasTab.click()
    else await openWorldTab(page, /^Nearby/)
  }
  const settingsButton = workspace.locator('header').getByRole('button', {
    name: 'Map settings',
    exact: true,
  })
  await expect(settingsButton).toBeVisible()
  await expect(labelsToggle).toHaveCount(0)
  await expect(canvas).toHaveAttribute('data-map-quality', 'high')
  await openMapSettings(page)
  await expect(workspace.getByRole('combobox', { name: 'Map detail' })).toHaveCount(0)
  await expect(workspace.getByRole('checkbox', { name: 'Ambient animation' })).toBeVisible()
  await expect(labelsToggle).toBeChecked()
  await labelsToggle.uncheck()
  await closeMapSettings(page)
  const mapSwitch = page.getByRole('button', { name: /Open world atlas/ })
  await expect(mapSwitch.locator('[data-world-map-switch]')).toBeVisible()
  await mapSwitch.click()
  await expect(workspace).toHaveAttribute('data-world-view', 'globe')
  await ensureDetails()
  await expect(panel.locator('[data-world-position] [data-world-coordinates]')).toHaveCount(1)
  await expect(panel.locator('[data-world-panel-foot] [data-world-coordinates]')).toHaveCount(0)
  if (await atlasTab.isVisible()) {
    await expect(page.getByRole('tab', { name: /^Activity/ })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Close details', exact: true })).toHaveCount(0)
    await atlasTab.click()
  }
  const currentPin = page.getByLabel('Your current position', { exact: true })
  await expect(currentPin).toBeVisible()
  const pinMetrics = await currentPin.evaluate((pin) => {
    const marker = pin.getBoundingClientRect()
    const label = pin.querySelector('span')!
    const style = getComputedStyle(label)
    const bounds = label.getBoundingClientRect()
    return {
      markerWidth: marker.width,
      markerHeight: marker.height,
      fontSize: parseFloat(style.fontSize),
      background: style.backgroundColor,
      insideViewport:
        bounds.left >= 0 &&
        bounds.top >= 0 &&
        bounds.right <= innerWidth &&
        bounds.bottom <= innerHeight,
    }
  })
  expect(pinMetrics.markerWidth).toBeGreaterThanOrEqual(12)
  expect(pinMetrics.markerHeight).toBeGreaterThanOrEqual(12)
  expect(pinMetrics.fontSize).toBeGreaterThanOrEqual(12)
  expect(pinMetrics.background).not.toMatch(/^(transparent|rgba\(0, 0, 0, 0\))$/)
  expect(pinMetrics.insideViewport).toBe(true)
  await capture(page, info, 'art-surfaces-world-current-position-globe')
  await ensureDetails()
  await expect(settingsButton).toBeVisible()
  const townMarkers = workspace.locator('[data-globe-town]')
  await expect(townMarkers.first()).toBeVisible()
  const townSymbols = townMarkers.locator('[data-globe-town-symbol]')
  await expect(townSymbols).toHaveCount(await townMarkers.count())
  const townIcons = await townSymbols.evaluateAll((markers) =>
    markers.map((marker) => {
      const style = getComputedStyle(marker)
      return {
        symbol: style.backgroundPosition,
        image: style.backgroundImage,
        width: marker.getBoundingClientRect().width,
        height: marker.getBoundingClientRect().height,
      }
    }),
  )
  expect(townIcons.length).toBeGreaterThan(1)
  expect(new Set(townIcons.map((icon) => icon.symbol)).size).toBe(townIcons.length)
  for (const icon of townIcons) {
    expect(icon.image).toContain('/media/art/world/runtime/anime/atlas-markers-v01.webp')
    expect(icon.width).toBeGreaterThanOrEqual(20)
    expect(icon.width).toBeLessThanOrEqual(28)
    expect(icon.height).toBe(icon.width)
  }

  await expect(townMarkers.locator('span')).toHaveCount(0)
  await openMapSettings(page)
  await expect(labelsToggle).not.toBeChecked()
  await labelsToggle.check()
  await closeMapSettings(page)
  await expect(townMarkers.locator('span').first()).toBeVisible()
  const returnSwitch = page.getByRole('button', { name: /Return to local map/ })
  await expect(returnSwitch.locator('[data-world-map-switch]')).toBeVisible()
  await returnSwitch.click()
  await expect(workspace).toHaveAttribute('data-world-view', 'sector')
  await ensureDetails()
  await openMapSettings(page)
  await expect(labelsToggle).toBeChecked()
  await closeMapSettings(page)
  await ensureDetails()
  expect((await world(page)).position).toEqual({ sectorId: 'atlas:58:28', x: 6, y: 4 })
  const verifyPlayerRows = async () => {
    // Presence can change between awaited locator calls. Measure the currently
    // rendered rows and their children in one DOM snapshot instead of retaining
    // positional locators that may refer to a different or removed player.
    const rows = await panel.locator('[data-world-player]').evaluateAll((elements) =>
      elements.map((row) => {
        const rect = (element: Element | null) => {
          if (!element?.getClientRects().length) return null
          const { x, y, width, height } = element.getBoundingClientRect()
          return { x, y, width, height }
        }
        return {
          identity: rect(row.querySelector('strong')),
          portrait: rect(row.querySelector('img, span')),
          actions: rect(row.querySelector('[data-world-player-actions]')),
          bounds: rect(row),
          buttons: Array.from(row.querySelectorAll('button'), rect),
        }
      }),
    )
    for (const { identity, portrait, actions, bounds, buttons } of rows) {
      if (!bounds) continue
      expect(identity).not.toBeNull()
      expect(portrait).not.toBeNull()
      expect(portrait!.width).toBeLessThanOrEqual(36)
      expect(portrait!.height).toBeLessThanOrEqual(36)
      expect(actions).not.toBeNull()
      // Common one/two-line identities must allow more rows in the same panel.
      // Narrow panels and longer names retain full readable wrapping.
      if (bounds.width >= 220 && identity!.height <= 45)
        expect(bounds.height).toBeLessThanOrEqual(info.project.name === 'mobile-chromium' ? 95 : 65)
      if (actions!.y < identity!.y + identity!.height - 1)
        expect(actions!.x).toBeGreaterThanOrEqual(identity!.x + identity!.width - 1)
      expect(actions!.x + actions!.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1)
      for (const box of buttons) {
        expect(box).not.toBeNull()
        expect(box!.x).toBeGreaterThanOrEqual(bounds.x)
        expect(box!.x + box!.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1)
        expect(box!.height).toBeGreaterThanOrEqual(
          info.project.name === 'mobile-chromium' ? 44 : 29,
        )
      }
    }
  }
  if (info.project.name === 'mobile-chromium') {
    await verifyPlayerRows()
    await expect(coordinates).toBeVisible()
    const bounds = (await panel.boundingBox())!,
      readout = (await coordinates.boundingBox())!
    expect(readout.x).toBeGreaterThanOrEqual(bounds.x)
    expect(readout.x + readout.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1)
    expect(readout.y + readout.height).toBeLessThanOrEqual(bounds.y + bounds.height)
    await closeWorldDrawer(page)
  }
  const cursor = await page.locator('body').evaluate((el) => getComputedStyle(el).cursor)
  expect(cursor).toMatch(/url\(".*\/cursors\/aurevane-arrow-v02\.png"\) 3 2, auto$/)
  await expect(canvas).toHaveCSS('cursor', cursor)
  await expect(workspace.locator('footer')).toHaveCount(0)
  if (info.project.name === 'desktop-chromium') {
    for (const width of [800, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const frame = (await workspace.boundingBox())!,
        bounds = (await panel.boundingBox())!
      expect(bounds.width).toBeGreaterThanOrEqual(255)
      expect(bounds.width).toBeLessThanOrEqual(frame.width * 0.36)
      for (const tab of await panel.getByRole('tab').all()) {
        const box = (await tab.boundingBox())!
        expect(box.x).toBeGreaterThanOrEqual(bounds.x)
        expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1)
      }
      await verifyPlayerRows()
      const map = (await canvas.boundingBox())!
      expect(bounds.x - (map.x + map.width)).toBeGreaterThanOrEqual(8)
      expect(Math.abs(map.y + map.height - (frame.y + frame.height - 1))).toBeLessThanOrEqual(1)
    }
    const gear = settingsButton
    await expect(gear).toHaveCSS(
      'cursor',
      /url\(".*\/cursors\/aurevane-hand-v02\.png"\) 8 2, pointer$/,
    )
    await expect(gear.locator('svg')).toBeVisible()
    const bounds = (await panel.boundingBox())!,
      button = (await gear.boundingBox())!,
      map = (await canvas.boundingBox())!
    expect(button.y + button.height).toBeLessThanOrEqual(map.y)
    const readout = (await coordinates.boundingBox())!
    expect(readout.x).toBeGreaterThanOrEqual(bounds.x)
    expect(readout.x + readout.width).toBeLessThanOrEqual(bounds.x + bounds.width + 1)
    expect(readout.y + readout.height).toBeLessThanOrEqual(bounds.y + bounds.height)
  }
  const before = await world(page),
    box = (await canvas.boundingBox())!,
    camera = await canvas.evaluate((el) => [el.dataset.cameraX, el.dataset.cameraY])
  // Real pointer drag must neither move the camera nor submit a route.
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 75, box.y + box.height / 2 + 25, { steps: 6 })
  await page.mouse.up()
  expect(await canvas.evaluate((el) => [el.dataset.cameraX, el.dataset.cameraY])).toEqual(camera)
  expect((await world(page)).position).toEqual(before.position)
  expect((await world(page)).route).toHaveLength(0)
  await expect(workspace.locator('[data-world-travel-status]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Stop travel', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'View 360°', exact: true })).toHaveCount(0)
  await canvas.press('d')
  await expect
    .poll(
      async () => {
        // Movement may invalidate both bounded scene-read attempts. Wait for a
        // coherent snapshot; every other failed response remains a hard failure.
        const response = await page.request.get('/api/world')
        if (response.status() === 409) {
          expect((await response.json()).error?.code).toBe('STALE_VERSION')
          return null
        }
        expect(response.ok(), `World movement snapshot status ${response.status()}`).toBe(true)
        const { position, route } = (await response.json()) as WorldView
        return { position, remainingSteps: route.length }
      },
      { timeout: 12000 },
    )
    .toEqual({ position: { sectorId: 'atlas:58:28', x: 7, y: 4 }, remainingSteps: 0 })
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-camera-x')), { timeout: 5000 })
    .toBe(58 * GRID_WIDTH + 7.5)
  await expect(coordinates).toContainText('Sector 817')
  await expect(coordinates).toContainText('X:761 · Y:256')
  const after = (await canvas.boundingBox())!
  expect(after).toEqual(box)
  await capture(page, info, 'world-refined-controls')
  // A single ground click avoids the separate walk issued when a direction key is released.
  const rejectedWalks: { commandId: string; expectedVersion: number }[] = []
  const serviceMessage = 'Simulated upstream failure.'
  await page.route('**/api/world', (route) => {
    const request = route.request()
    if (request.method() !== 'POST') return route.continue()
    const command = request.postDataJSON()
    if (command?.intent?.kind !== 'walk' || command.intent.direction) return route.continue()
    const { destination } = command.intent
    if (
      destination?.sectorId !== before.position.sectorId ||
      destination.x !== before.position.x ||
      destination.y !== before.position.y
    )
      return route.continue()
    const { commandId, expectedVersion } = command
    rejectedWalks.push({ commandId, expectedVersion })
    return route.fulfill({ status: 503, json: { error: { message: serviceMessage } } })
  })
  const sector = before.sectors.find((entry) => entry.id === before.position.sectorId)
  expect(sector).toBeDefined()
  await clickWorldGroundSequence(page, sector!, [before.position])
  const notice = workspace.getByRole('alert')
  await expect(notice).toContainText('World travel is temporarily unavailable.')
  await expect(notice).not.toContainText(serviceMessage)
  expect(rejectedWalks).toHaveLength(2)
  expect(rejectedWalks[0]?.commandId).toBeTruthy()
  expect(rejectedWalks[1]).toEqual(rejectedWalks[0])
  await expect(notice).toBeInViewport({ ratio: 1 })
  await capture(page, info, 'world-visible-travel-error')
}

export function registerWorldInputCases({
  enter,
  world,
  place,
  stageWalk,
  capture,
  openJournal,
}: {
  enter: (page: Page) => Promise<string>
  world: (page: Page) => Promise<WorldView>
  place: (characterId: string, sectorId: string, x: number, y: number) => void
  stageWalk: (
    page: Page,
    destination: WorldView['position'],
    snapshot?: Pick<WorldView, 'sectors'>,
  ) => Promise<void>
  capture: (page: Page, info: TestInfo, name: string) => Promise<void>
  openJournal: (page: Page) => Promise<void>
}) {
  test('the reported Emberreach position renders surrounding ground at normal and minimum zoom', async ({
    page,
  }, info) => {
    test.setTimeout(60000)
    test.skip(
      info.project.name === 'laptop-chromium',
      'Check the reported ground on desktop and phone.',
    )
    await enter(page)
    const initial = await world(page)
    place(initial.characterId, 'atlas:76:25', 9, 4)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
    const view = await world(page)
    expect(view.position).toEqual({ sectorId: 'atlas:76:25', x: 9, y: 4 })
    const baseTile = await canvas.evaluate((el) => (el.clientWidth < 600 ? 48 : 64))
    for (const zoom of [0, worldZoomPercent(1)]) {
      await openMapSettings(page)
      const slider = page.getByRole('slider', { name: 'Zoom level', exact: true })
      await slider.fill(String(zoom))
      await expect(slider).toHaveValue(String(zoom))
      await closeMapSettings(page)
      await expect(canvas).toHaveAttribute(
        'data-tile-size',
        String(baseTile * worldZoomFromPercent(zoom)),
      )
      await expect
        .poll(() => canvas.evaluate((el) => Number(el.dataset.cachedSectors)))
        .toBeGreaterThan(1)
      await capture(page, info, `emberreach-reported-ground-${zoom}`)
    }
  })
  test('a large map preloads its public viewport and accepts clicks beyond the peer scene', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Exercise the larger mouse viewport once.')
    test.setTimeout(60000)
    await enter(page)
    const initial = await world(page)
    place(initial.characterId, 'atlas:62:28', 6, 4)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
    const expanded = page.waitForResponse((response) => {
      const url = new URL(response.url())
      return (
        response.request().method() === 'GET' &&
        url.pathname === '/api/world' &&
        Number(url.searchParams.get('sceneWidth')) > 1296
      )
    })
    // At the new minimum zoom a 3200px window fits in the initial scene.
    // A larger window still requires an expanded public viewport receipt.
    await page.setViewportSize({ width: 3840, height: 2304 })
    const receipt = await expanded
    expect(receipt.ok()).toBe(true)
    const view = (await receipt.json()) as WorldView
    const size = await canvas.evaluate((el) => ({ width: el.clientWidth, height: el.clientHeight }))
    expect(size.width).toBeGreaterThan(1296)
    expect(new URL(receipt.url()).searchParams.get('sceneWidth')).toBe(String(size.width))
    const camera = mapPoint(view.position, view.sectors)
    expect(worldSceneCoversViewport(view, [camera], { ...size, tile: 64 * WORLD_MIN_ZOOM })).toBe(
      true,
    )
    expect(view.sectors.length).toBeLessThanOrEqual(25)
    await openMapSettings(page)
    const zoom = page.getByRole('slider', { name: 'Zoom level', exact: true })
    await zoom.focus()
    await zoom.press('Home')
    await expect(zoom).toHaveValue('0')
    await closeMapSettings(page)
    await expect(canvas).toHaveAttribute('data-tile-size', String(64 * WORLD_MIN_ZOOM))
    const target = worldRenderTerrain(view)
      .filter((sector) => !view.sectors.some((known) => known.id === sector.id))
      .flatMap((sector) =>
        sector.cells
          .filter((cell) => cell.walkable)
          .map((cell) => {
            const position = { sectorId: sector.id, x: cell.x, y: cell.y }
            return {
              position,
              point: projectMapPoint(
                mapPoint(position, [sector], camera),
                camera,
                { x: 0, y: 0 },
                64 * WORLD_MIN_ZOOM,
                size.width,
                size.height,
              ),
            }
          }),
      )
      .find(
        ({ point }) =>
          point.x > 40 && point.x < size.width * 0.7 && point.y > 80 && point.y < size.height - 80,
      )
    expect(target).toBeDefined()
    const approval = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/api/world' &&
        response.request().postDataJSON()?.intent?.kind === 'walk',
    )
    await canvas.click({ position: target!.point })
    const approved = await approval
    expect(approved.status()).toBe(200)
    const route = (await approved.json()) as WorldView
    expect(route.routeDestination ?? route.route.at(-1)?.position).toEqual(target!.position)
    await capture(page, info, 'large-viewport-public-ground-click-approved')
    const stopped = page.waitForResponse(
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/api/world' &&
        response.request().postDataJSON()?.intent?.kind === 'stop',
    )
    await canvas.press('Escape')
    expect((await stopped).status()).toBe(200)
    expect((await world(page)).route).toHaveLength(0)
  })
  test('snowy supplied ground survives a 25-sector movement replacement while scene loading waits', async ({
    page,
  }, info) => {
    test.skip(
      info.project.name === 'laptop-chromium',
      'Desktop and phone exercise the same receipt boundary.',
    )
    test.setTimeout(90000)
    await enter(page)
    const initial = await world(page)
    place(initial.characterId, 'frostmere', 6, 4)
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const reads: Promise<void>[] = []
    const requests: { method: string; at: number }[] = []
    const recordRequest = (request: import('@playwright/test').Request) => {
      if (new URL(request.url()).pathname === '/api/world')
        requests.push({ method: request.method(), at: Date.now() })
    }
    page.on('request', recordRequest)
    const holdScenes = (route: import('@playwright/test').Route) => {
      const request = route.request()
      if (request.method() !== 'GET' || new URL(request.url()).pathname !== '/api/world')
        return route.continue()
      const pending = gate.then(() => route.continue())
      reads.push(pending)
      return pending
    }
    await page.route('**/api/world*', holdScenes)
    try {
      // The server-rendered initial view supplies the canonical baseline. Only
      // subsequent scene reads wait; every movement command remains real.
      await page.reload()
      const canvas = page.locator('canvas[data-world-stage]')
      await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
      const baseline = await world(page)
      const supplied = worldRenderTerrain(baseline)
      expect(baseline.sectors).toHaveLength(25)
      const displaced = baseline.sectors[24]!
      expect(displaced.charted).toBe(true)
      // This real Atlas arrival is one row south of the displaced chunk, so
      // it remains visible on the phone's north-up map as well as on desktop.
      const destination = { sectorId: 'atlas:64:16', x: 6, y: 4 }
      const landing = baseline.atlas?.find(({ id }) => id === destination.sectorId)
      expect(landing?.charted).toBe(true)
      const targetX = landing!.column * GRID_WIDTH + destination.x + 0.5
      const targetY = landing!.row * GRID_HEIGHT + destination.y + 0.5
      const known = new Set(baseline.sectors.map(({ id }) => id))
      expect(known.has(destination.sectorId)).toBe(false)
      await openMapSettings(page)
      const zoom = page.getByRole('slider', { name: 'Zoom level', exact: true })
      await zoom.focus()
      await zoom.press('Home')
      await expect(zoom).toHaveValue('0')
      await closeMapSettings(page)
      const viewport = await canvas.evaluate(
        (element, minimumZoom) => ({
          width: element.clientWidth,
          height: element.clientHeight,
          tile: (element.clientWidth < 600 ? 48 : 64) * minimumZoom,
        }),
        WORLD_MIN_ZOOM,
      )
      expect(
        missingPublicGround([displaced], {
          ...viewport,
          at: 0,
          x: targetX,
          y: targetY,
          painted: [],
        }),
        'The outside-sector arrival must keep the displaced ground on screen.',
      ).toEqual([displaced.id])
      await canvas.evaluate(installWorldRenderTiming)
      await canvas.evaluate(installWorldGroundCoverage)
      await expect.poll(() => canvas.getAttribute('data-painted-ground-ids')).not.toBeNull()
      const accepted = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          new URL(response.url()).pathname === '/api/world' &&
          response.request().postDataJSON()?.intent?.kind === 'walk',
      )
      const replaced = page.waitForResponse(async (response) => {
        if (
          response.request().method() !== 'POST' ||
          new URL(response.url()).pathname !== '/api/world' ||
          response.status() !== 200
        )
          return false
        const receipt: WorldMovementReceipt = await response.json()
        return (
          receipt.kind === 'movement' &&
          [receipt.currentSector, receipt.upcomingSector].some(
            (sector) => sector && !known.has(sector.id),
          )
        )
      })
      // Avoid an unhandled rejection if the initial Atlas command itself fails.
      void replaced.catch(() => {})
      await stageWalk(page, destination)
      // Globe-based travel replaces the map canvas. Its new paint recorder must
      // be enabled before inspecting the fully approved movement across sectors.
      await expect(canvas).toHaveAttribute('data-test-ground-coverage', /^\[/)
      const approval = await accepted
      expect(approval.status()).toBe(200)
      expect(approval.request().postDataJSON()?.intent?.destination).toEqual(destination)
      await replaced
      await expect
        .poll(
          () =>
            observeWorldRead(
              () => page.request.get('/api/world', { maxRetries: 1 }),
              ({ position }) => samePosition(position, destination),
            ),
          { timeout: 30000 },
        )
        .toBe(true)
      await expect
        .poll(() =>
          canvas.evaluate((element) => ({
            x: Number(element.dataset.cameraX),
            y: Number(element.dataset.cameraY),
          })),
        )
        .toMatchObject({ x: expect.closeTo(targetX, 1), y: expect.closeTo(targetY, 1) })
      const frames = await canvas.evaluate((element) => {
        element.dataset.testGroundCoverageStopped = 'true'
        return JSON.parse(element.dataset.testGroundCoverage ?? '[]') as GroundCoverageFrame[]
      })
      expect(frames.length).toBeGreaterThan(20)
      const holes = frames.flatMap((frame) =>
        missingPublicGround(supplied, frame).map((id) => ({ at: frame.at, id })),
      )
      expect(
        holes,
        'Previously supplied canonical public ground must remain painted each frame.',
      ).toEqual([])
      const witnesses = frames.filter(
        (frame) =>
          Math.hypot(wrappedMapX(targetX, frame.x) - frame.x, targetY - frame.y) < 3 &&
          missingPublicGround([displaced], { ...frame, painted: [] }).length,
      )
      expect(
        witnesses.length,
        'The displaced 25th sector body must be on screen after the real crossing.',
      ).toBeGreaterThan(0)
      await capture(page, info, 'snowy-ground-after-authority-replacement')
      const timings = await canvas.getAttribute('data-test-render-timings')
      await info.attach('snowy-ground-coverage-and-timing.json', {
        body: JSON.stringify({ frames, timings: JSON.parse(timings ?? '[]'), requests }),
        contentType: 'application/json',
      })
    } finally {
      release()
      await Promise.allSettled(reads)
      await page.unroute('**/api/world*', holdScenes)
      page.off('request', recordRequest)
      place(initial.characterId, initial.position.sectorId, initial.position.x, initial.position.y)
    }
  })
  test('minimum-zoom public scenery stays painted while walking with delayed scene hydration', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'laptop-chromium', 'Check mouse and touch coverage once each.')
    test.setTimeout(60000)
    // Keep more than 25 sectors in the desktop field of view at the new minimum zoom.
    if (info.project.name === 'desktop-chromium')
      await page.setViewportSize({ width: 2400, height: 1500 })
    await enter(page)
    const initial = await world(page)
    place(initial.characterId, 'atlas:62:28', 6, 4)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
    await openMapSettings(page)
    const zoom = page.getByRole('slider', { name: 'Zoom level', exact: true })
    await zoom.focus()
    await zoom.press('Home')
    await expect(zoom).toHaveValue('0')
    await closeMapSettings(page)
    await canvas.evaluate(installWorldGroundCoverage)
    await canvas.evaluate(installWorldRenderTiming)
    const delayedReads: Promise<void>[] = []
    let delayEnabled = true
    const delayScene = (route: import('@playwright/test').Route) => {
      if (delayEnabled && route.request().method() === 'GET') {
        const response = (async () => {
          const receipt = await route.fetch()
          await page.waitForTimeout(900)
          await route.fulfill({ response: receipt })
        })()
        delayedReads.push(response)
        void response.catch(() => {})
        return response
      }
      return route.continue()
    }
    await page.route('**/api/world*', delayScene)
    try {
      const travelStarted = await page.evaluate(() => performance.now())
      const dispatched = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          new URL(response.url()).pathname === '/api/world' &&
          response.request().postDataJSON()?.intent?.kind === 'walk' &&
          response.request().postDataJSON()?.intent?.destination?.sectorId === 'atlas:63:28',
      )
      await stageWalk(page, { sectorId: 'atlas:63:28', x: 6, y: 4 })
      expect((await dispatched).status()).toBe(200)
      const minPainted = info.project.name === 'desktop-chromium' ? 25 : 0
      await expect
        .poll(async () => {
          const painted = await canvas.getAttribute('data-painted-ground-ids')
          return painted ? new Set<string>(JSON.parse(painted)).size : 0
        })
        .toBeGreaterThan(minPainted)
      // Check the composited result even when many sectors share one cached draw.
      const shot = await canvas.screenshot()
      const { width, height } = await sharp(shot).metadata()
      const side = Math.floor(Math.min(width!, height!) / 6)
      for (const left of [0, width! - side]) {
        for (const top of [0, height! - side]) {
          const { data, info: raster } = await sharp(shot)
            .extract({ left, top, width: side, height: side })
            .removeAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true })
          const colours = new Set<number>()
          for (let i = 0; i < data.length; i += raster.channels * 3) {
            colours.add((data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!)
          }
          expect(colours.size, 'Ground detail reaches every corner').toBeGreaterThan(48)
        }
      }
      await capture(page, info, 'minimum-zoom-scenery-during-walk')
      await expect
        .poll(async () => (await world(page)).position, { timeout: 12000 })
        .toEqual({ sectorId: 'atlas:63:28', x: 6, y: 4 })
      const timings = (await canvas.evaluate(readWorldRenderTiming)).filter(
        ({ frameAt }) => frameAt >= travelStarted,
      )
      const gaps = timings.slice(1).map(({ frameAt }, index) => frameAt - timings[index]!.frameAt!)
      const sorted = [...gaps].sort((a, b) => a - b)
      await info.attach('minimum-zoom-travel-timing', {
        body: JSON.stringify({
          frames: timings.length,
          paintedGapP95Ms: sorted[Math.floor(sorted.length * 0.95)] ?? null,
          maxPaintedGapMs: sorted.at(-1) ?? null,
          timings,
        }),
        contentType: 'application/json',
      })
      await capture(page, info, 'minimum-zoom-scenery-arrival')
    } finally {
      delayEnabled = false
      const reads = await Promise.allSettled(delayedReads)
      await page.unroute('**/api/world*', delayScene)
      const failure = reads.find((response) => response.status === 'rejected')
      if (failure?.status === 'rejected') throw failure.reason
      // A later viewport project must not click this fixture's portrait at
      // the same destination instead of the intended ground tile.
      place(initial.characterId, initial.position.sectorId, initial.position.x, initial.position.y)
    }
  })
  test('a distant click stays continuous when a delayed confirmation takes another legal route', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Verify delayed route reconciliation once.')
    test.setTimeout(60000)
    await enter(page)
    const initial = await world(page)
    place(initial.characterId, 'atlas:58:28', 6, 4)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
    const destination = { sectorId: 'atlas:58:28', x: 9, y: 1 }
    const sector = (await world(page)).sectors.find((s) => s.id === destination.sectorId)!
    const alternative = [
      [7, 4],
      [7, 3],
      [8, 3],
      [8, 2],
      [8, 1],
      [9, 1],
    ].map(([x, y]) => ({
      position: { sectorId: destination.sectorId, x: x!, y: y! },
      durationMs: 200,
    }))
    expect(
      alternative.every((step) =>
        sector.cells.some(
          (cell) => cell.x === step.position.x && cell.y === step.position.y && cell.walkable,
        ),
      ),
    ).toBe(true)
    let release!: () => void
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let intercepted = false
    // Rendering fixture only: retain the real command/version/destination, but
    // present an equally legal route as if the server's tie-breaking differed.
    // The projection/motion unit integration separately exercises real authority.
    await page.route('**/api/world', async (route) => {
      if (
        !intercepted &&
        route.request().method() === 'POST' &&
        route.request().postDataJSON()?.intent?.kind === 'walk'
      ) {
        intercepted = true
        const response = await route.fetch()
        expect(response.ok()).toBe(true)
        const receipt = (await response.json()) as WorldView
        expect(receipt.route.at(-1)!.position).toEqual(destination)
        await gate
        await route.fulfill({ response, json: { ...receipt, route: alternative } })
      } else await route.continue()
    })
    try {
      await stageWalk(page, destination)
      const expectedX = sector.atlasColumn! * GRID_WIDTH + destination.x + 0.5
      await expect
        .poll(() => canvas.evaluate((el) => Number(el.dataset.cameraX)), { timeout: 8000 })
        .toBeCloseTo(expectedX, 2)
      await canvas.evaluate((el) => {
        const samples = [Number(el.dataset.cameraX)],
          start = performance.now()
        const record = () => {
          samples.push(Number(el.dataset.cameraX))
          if (performance.now() - start < 2200) requestAnimationFrame(record)
          else el.dataset.testDistantCamera = JSON.stringify(samples)
        }
        requestAnimationFrame(record)
      })
      release()
      await expect(canvas).toHaveAttribute('data-test-distant-camera', /\[/, { timeout: 8000 })
      const samples = JSON.parse(
        (await canvas.getAttribute('data-test-distant-camera'))!,
      ) as number[]
      expect(Math.min(...samples)).toBeGreaterThanOrEqual(expectedX - 0.1)
      await expect
        .poll(
          async () => ({
            position: (await world(page)).position,
            remaining: (await world(page)).route.length,
          }),
          { timeout: 12000 },
        )
        .toEqual({ position: destination, remaining: 0 })
      await expect
        .poll(() => canvas.evaluate((el) => Number(el.dataset.cameraY)))
        .toBeCloseTo(sector.atlasRow! * GRID_HEIGHT + destination.y + 0.5, 2)
      await capture(page, info, 'distant-click-different-confirmed-path')
    } finally {
      release()
    }
  })
  test('a pointer direction change keeps moving past three tiles while approval is delayed', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'laptop-chromium', 'Check mouse and touch once each.')
    test.setTimeout(60000)
    await enter(page)
    const initial = await world(page)
    // Keep each layout away from the shared arrival fixtures and from the
    // other layout's traveller: a real touch on a peer opens its details.
    const origin = {
      sectorId: info.project.name === 'mobile-chromium' ? 'atlas:66:23' : 'atlas:20:33',
      x: 6,
      y: 4,
    }
    place(initial.characterId, origin.sectorId, origin.x, origin.y)
    await page.clock.install()
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
    const scene = await world(page)
    expect(scene.players).toHaveLength(0)
    const destination = { ...origin, y: 0 }
    const point = (position: typeof origin) => mapPoint(position, scene.sectors)
    const clickGround = async (position: typeof origin) => {
      const metrics = await canvas.evaluate((el) => {
        const box = el.getBoundingClientRect()
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          camera: { x: Number(el.dataset.cameraX), y: Number(el.dataset.cameraY) },
          travellerX: Number(el.dataset.travellerX),
          tile: Number(el.dataset.tileSize),
        }
      })
      const target = projectMapPoint(
        point(position),
        metrics.camera,
        { x: 0, y: 0 },
        metrics.tile,
        metrics.width,
        metrics.height,
      )
      expect(target.x).toBeGreaterThan(0)
      expect(target.x).toBeLessThan(metrics.width)
      expect(target.y).toBeGreaterThan(0)
      expect(target.y).toBeLessThan(metrics.height)
      if (position.y === destination.y) {
        expect(metrics.travellerX).toBeGreaterThan(point(origin).x)
        expect(metrics.travellerX).toBeLessThan(point(origin).x + 1)
      }
      if (info.project.name === 'mobile-chromium')
        await page.touchscreen.tap(metrics.x + target.x, metrics.y + target.y)
      else await page.mouse.click(metrics.x + target.x, metrics.y + target.y)
    }
    let delayed = false,
      firstHeld = false
    let releaseFirst!: () => void, releaseTurn!: () => void, turnReady!: () => void
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve
    })
    const turnGate = new Promise<void>((resolve) => {
      releaseTurn = resolve
    })
    const turnResponseReady = new Promise<void>((resolve) => {
      turnReady = resolve
    })
    await page.route('**/api/world', async (route) => {
      const request = route.request()
      const target =
        request.method() === 'POST' ? request.postDataJSON()?.intent?.destination : null
      if (!firstHeld && target?.x === 9 && target?.y === origin.y) {
        firstHeld = true
        const response = await route.fetch()
        expect(response.ok()).toBe(true)
        await firstGate
        await route.fulfill({ response })
      } else if (!delayed && request.method() === 'POST' && target?.y === destination.y) {
        delayed = true
        const response = await route.fetch()
        expect(response.ok()).toBe(true)
        // Keep the real receipt and route. Deliver at an exact visual-clock
        // phase so protocol/runner delays cannot miss the partial turn.
        turnReady()
        await turnGate
        await route.fulfill({ response })
      } else await route.continue()
    })
    await page.clock.pauseAt(new Date(Date.now() + 1000))
    const nextWalk = () =>
      page.waitForRequest(
        (request) =>
          request.method() === 'POST' &&
          new URL(request.url()).pathname === '/api/world' &&
          request.postDataJSON()?.intent?.kind === 'walk',
      )
    try {
      const firstRequest = nextWalk()
      await clickGround({ ...origin, x: 9 })
      expect((await firstRequest).postDataJSON().intent.destination).toEqual({ ...origin, x: 9 })
      const startPoint = point(origin)
      const firstTurnThreshold = startPoint.x + 0.25
      let travellerX = startPoint.x
      // With the clock paused, polling the canvas cannot advance the next
      // paint. Step through the frame cadence while still in the first tile.
      for (
        let elapsed = 0;
        elapsed < STEP_MS - 16 && travellerX <= firstTurnThreshold;
        elapsed += 16
      ) {
        await page.clock.runFor(16)
        travellerX = await canvas.evaluate((el) => Number(el.dataset.travellerX))
      }
      expect(travellerX).toBeGreaterThan(firstTurnThreshold)
      expect(travellerX).toBeLessThan(startPoint.x + 1)
      await canvas.evaluate((el) => {
        el.addEventListener(
          'pointerup',
          () => {
            const samples: { time: number; x: number; y: number }[] = []
            const start = performance.now()
            const record = () => {
              const time = performance.now() - start
              samples.push({
                time,
                x: Number(el.dataset.travellerX),
                y: Number(el.dataset.travellerY),
              })
              el.dataset.testTurnSamples = JSON.stringify(samples)
              if (time < 1100) requestAnimationFrame(record)
            }
            requestAnimationFrame(record)
          },
          { once: true },
        )
      })
      const turnRequest = nextWalk()
      await clickGround(destination)
      releaseFirst()
      expect((await turnRequest).postDataJSON().intent.destination).toEqual(destination)
      await turnResponseReady
      await page.clock.runFor(710)
      await expect(canvas).toHaveAttribute('data-test-turn-samples', /\[/)
      expect(delayed).toBe(true)
      const samples = JSON.parse((await canvas.getAttribute('data-test-turn-samples'))!) as {
        time: number
        x: number
        y: number
      }[]
      // Ignore initial pointer scheduling; the new route has four legal steps,
      // so it cannot have reached its destination during this observation.
      const during = samples.filter((sample) => sample.time >= 120 && sample.time <= 705)
      expect(during.length).toBeGreaterThan(10)
      let lastMove = during[0]!.time
      let longestPause = 0
      for (let i = 1; i < during.length; i++) {
        const previous = during[i - 1]!,
          current = during[i]!
        if (Math.hypot(current.x - previous.x, current.y - previous.y) > 0.001)
          lastMove = current.time
        else longestPause = Math.max(longestPause, current.time - lastMove)
      }
      await info.attach('pointer-turn-motion', {
        body: JSON.stringify({ samples, longestPause }),
        contentType: 'application/json',
      })
      expect(longestPause).toBeLessThan(60)
      const approval = page.waitForResponse(
        (response) =>
          response.request().method() === 'POST' &&
          new URL(response.url()).pathname === '/api/world' &&
          response.request().postDataJSON()?.intent?.destination?.y === destination.y,
      )
      releaseTurn()
      await (await approval).finished()
      const afterApproval = await canvas.evaluate((el) => ({
        x: Number(el.dataset.travellerX),
        y: Number(el.dataset.travellerY),
      }))
      // Sample the full existing 48 ms window. With 16 ms clock frames, a
      // balanced 30 fps paint can fall in the first frame of that window.
      await page.clock.runFor(48)
      const continuing = await canvas.evaluate((el) => ({
        x: Number(el.dataset.travellerX),
        y: Number(el.dataset.travellerY),
      }))
      expect(continuing).not.toEqual(afterApproval)
      await page.clock.resume()
      await expect
        .poll(
          async () => {
            const current = await world(page)
            return { position: current.position, remaining: current.route.length }
          },
          { timeout: 12000 },
        )
        .toEqual({ position: destination, remaining: 0 })
      await capture(page, info, 'pointer-turn-delayed-approval-arrival')
    } finally {
      releaseFirst()
      releaseTurn()
      await page.clock.resume()
    }
  })
  for (const mode of ['effects off', 'reduced motion']) {
    test(`a ground click fully draws its arrival without further pointer input with ${mode}`, async ({
      page,
    }, info) => {
      test.skip(
        info.project.name !== 'desktop-chromium',
        'Verify the terminal drawing once per animation mode.',
      )
      test.setTimeout(60000)
      if (mode === 'reduced motion') await page.emulateMedia({ reducedMotion: 'reduce' })
      await enter(page)
      const initial = await world(page)
      place(initial.characterId, 'atlas:58:28', 6, 4)
      await page.reload()
      const canvas = page.locator('canvas[data-world-stage]')
      await expect(canvas).toBeVisible()
      if (mode === 'effects off') {
        await openMapSettings(page)
        await page.getByRole('checkbox', { name: 'Ambient animation', exact: true }).uncheck()
        await closeMapSettings(page)
      }
      await canvas.evaluate(captureLocalIdentity, LOCAL_AUTHORED_ACTOR)
      // Separate empty destinations keep a preceding case's token out of the click.
      const destination = { sectorId: 'atlas:58:28', x: mode === 'effects off' ? 9 : 8, y: 4 }
      await stageWalk(page, destination)
      // No pointer input may wake the renderer after this click.
      await expect
        .poll(
          async () => ({
            position: (await world(page)).position,
            remaining: (await world(page)).route.length,
          }),
          { timeout: 12000 },
        )
        .toEqual({ position: destination, remaining: 0 })
      const sector =
        initial.sectors.find((s) => s.id === destination.sectorId) ??
        (await world(page)).sectors.find((s) => s.id === destination.sectorId)!
      const target = {
        x: sector.atlasColumn! * GRID_WIDTH + destination.x + 0.5,
        y: sector.atlasRow! * GRID_HEIGHT + destination.y + 0.5,
      }
      await expect
        .poll(() =>
          canvas.evaluate((el, target) => {
            const x = Number(el.dataset.cameraX),
              y = Number(el.dataset.cameraY),
              tile = Number(el.dataset.tileSize)
            const expectedX =
                el.clientWidth / 2 + (target.x - x) * tile * Number(el.dataset.mapScaleX),
              expectedY =
                el.clientHeight / 2 + (target.y - y) * tile * Number(el.dataset.mapScaleY),
              draw = JSON.parse(el.dataset.testIdentityDraw ?? 'null'),
              tolerance = 0.5 / (draw?.ratio ?? 1) + 1e-9
            return {
              camera: { x, y },
              drawnAtTarget:
                draw?.actor === true &&
                Math.abs(draw.x - expectedX) <= tolerance &&
                Math.abs(draw.y - expectedY) <= tolerance,
            }
          }, target),
        )
        .toEqual({ camera: target, drawnAtTarget: true })
      await capture(page, info, `motionless-cursor-arrival-${mode.replaceAll(' ', '-')}`)
    })
  }

  test('player nameplates stay readable on native-density desktop and mobile at all terrain zooms', async ({
    page,
  }, info) => {
    test.skip(
      info.project.name === 'laptop-chromium',
      'Desktop and high-DPI touch layouts cover density.',
    )
    const name = await enter(page)
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-character-name', name)
    await canvas.evaluate(captureLocalNameplate)
    await openMapSettings(page)
    await page.getByRole('checkbox', { name: 'Ambient animation', exact: true }).uncheck()
    const slider = page.getByRole('slider', { name: 'Zoom level', exact: true })
    for (const zoom of [0, 100, worldZoomPercent(1)]) {
      await slider.fill(String(zoom))
      await expect(slider).toHaveValue(String(zoom))
      const baseTileSize = await canvas.evaluate((el) => (el.clientWidth < 600 ? 48 : 64))
      const metrics = await readLocalNameplate(
        canvas,
        name,
        baseTileSize * worldZoomFromPercent(zoom),
      )
      await info.attach(`nameplate-native-${zoom}`, {
        body: JSON.stringify({ zoom, ...metrics }, null, 2),
        contentType: 'application/json',
      })
      await capture(page, info, `portrait-zoom-nameplates-${zoom}`)
    }
    await closeMapSettings(page)
  })

  test('zoom controls live in Settings and the shared lock blocks map and globe wheel zoom', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Exercise mouse/trackpad zoom once.')
    test.setTimeout(90000)
    const name = await enter(page)
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-character-name', name)
    await canvas.evaluate(captureLocalNameplate)
    await canvas.evaluate(captureLocalIdentity, LOCAL_AUTHORED_ACTOR)
    const verifyPortraitZoom = async (zoom: number) => {
      await expect(canvas).toHaveAttribute(
        'data-tile-size',
        String(64 * worldZoomFromPercent(zoom)),
      )
      await expect
        .poll(() =>
          canvas.evaluate(
            (el, { frame, overview }) => {
              if (!el.dataset.testIdentityDraw) return false
              const { width, height, ratio, actor, cached } = JSON.parse(
                el.dataset.testIdentityDraw,
              ) as {
                width: number
                height: number
                ratio: number
                actor: boolean
                cached: boolean
              }
              const zoomScale = Number(el.dataset.tileSize) / 64
              if (overview) {
                const diameter = Math.round(34 * zoomScale * ratio) / ratio
                return !actor && width === diameter && height === diameter
              }
              const scale = zoomScale * frame.scale
              const expected = (side: number) =>
                cached ? (Math.ceil(side * (scale * ratio)) + 8) / ratio : side * scale
              return actor && width === expected(frame.width) && height === expected(frame.height)
            },
            { frame: LOCAL_AUTHORED_ACTOR, overview: zoom === 0 },
          ),
        )
        .toBe(true)
      const nameplate = await readLocalNameplate(canvas, name, 64 * worldZoomFromPercent(zoom))
      const metrics = await canvas.evaluate((el) => ({
        tileSize: Number(el.dataset.tileSize),
        ...JSON.parse(el.dataset.testIdentityDraw!),
      }))
      await info.attach(`portrait-zoom-${zoom}`, {
        body: JSON.stringify({ zoom, ...metrics, nameplate }, null, 2),
        contentType: 'application/json',
      })
      await capture(page, info, `portrait-zoom-${zoom}`)
    }
    await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toHaveCount(0)
    await openMapSettings(page)
    const slider = page.getByRole('slider', { name: 'Zoom level', exact: true })
    await slider.press('Home')
    await expect(slider).toHaveValue('0')
    await page.getByRole('checkbox', { name: 'Ambient animation', exact: true }).uncheck()
    await expect(canvas).toHaveAttribute('data-tile-size', String(64 * WORLD_MIN_ZOOM))
    await verifyPortraitZoom(0)
    await slider.press('End')
    await expect(slider).toHaveValue('100')
    await verifyPortraitZoom(100)
    const normalZoom = worldZoomPercent(1)
    await slider.fill(String(normalZoom))
    await expect(slider).toHaveValue(String(normalZoom))
    await verifyPortraitZoom(normalZoom)
    await slider.press('Home')
    await expect(slider).toHaveValue('0')
    await expect(canvas).toHaveAttribute('data-tile-size', String(64 * WORLD_MIN_ZOOM))
    const beforeZoom = await canvas.screenshot()
    for (let i = 0; i < 5; i++) await slider.press('ArrowRight')
    await expect(slider).toHaveValue('5')
    await expect(page.getByRole('button', { name: 'Zoom in', exact: true })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Zoom out', exact: true })).toHaveCount(0)
    // The popup blocks input, not rendering: slider changes must paint while open.
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-tile-size')))
      .toBeCloseTo(64 * worldZoomFromPercent(5))
    // Browser screenshots remain readable when public avatars taint the canvas.
    expect((await canvas.screenshot()).equals(beforeZoom)).toBe(false)
    await page.getByRole('button', { name: 'Zoom lock Off', exact: true }).click()
    await capture(page, info, 'restored-map-settings')
    await closeMapSettings(page)
    await canvas.hover()
    const locked = await canvas.getAttribute('data-tile-size')
    const pageScale = await page.evaluate(() => ({
      width: innerWidth,
      ratio: devicePixelRatio,
      scale: visualViewport?.scale,
    }))
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -120)
    await page.keyboard.up('Control')
    await page.mouse.wheel(0, -160)
    await page.waitForTimeout(250)
    expect(await canvas.getAttribute('data-tile-size')).toBe(locked)
    expect(
      await page.evaluate(() => ({
        width: innerWidth,
        ratio: devicePixelRatio,
        scale: visualViewport?.scale,
      })),
    ).toEqual(pageScale)
    await page.getByRole('button', { name: /Open world atlas/ }).click()
    await expect(
      page.getByRole('button', { name: 'Isola · Return to local map', exact: true }),
    ).toBeVisible()
    const globe = page.getByRole('group', { name: /World globe/ })
    await globe.hover()
    const pin = page.getByLabel('Your current position', { exact: true }),
      oldPin = await pin.getAttribute('style')
    await page.keyboard.down('Control')
    await page.mouse.wheel(0, -120)
    await page.keyboard.up('Control')
    await page.mouse.wheel(0, -160)
    await page.waitForTimeout(250)
    expect(await pin.getAttribute('style')).toBe(oldPin)
    expect(
      await page.evaluate(() => ({
        width: innerWidth,
        ratio: devicePixelRatio,
        scale: visualViewport?.scale,
      })),
    ).toEqual(pageScale)
    await openMapSettings(page)
    await expect(page.getByRole('slider', { name: 'Zoom level', exact: true })).toHaveValue(
      String(worldZoomPercent(0.94, GLOBE_MAX_ZOOM)),
    )
    await slider.press('End')
    await expect(globe).toHaveAttribute('data-globe-zoom', String(GLOBE_MAX_ZOOM))
    await closeMapSettings(page)
    await globe.hover()
    await page.mouse.wheel(0, 600)
    await expect(globe).toHaveAttribute('data-globe-zoom', String(GLOBE_MAX_ZOOM))
    await openMapSettings(page)
    await page.getByRole('button', { name: 'Zoom lock On', exact: true }).click()
    await closeMapSettings(page)
    await globe.hover()
    await page.mouse.wheel(0, 600)
    await expect
      .poll(async () => Number(await globe.getAttribute('data-globe-zoom')))
      .toBeLessThan(GLOBE_MAX_ZOOM)
    await page.getByRole('button', { name: /Return to local map/ }).click()
    await canvas.hover()
    await page.mouse.wheel(0, -160)
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-tile-size')))
      .toBeGreaterThan(Number(locked))
  })

  test('outside settings dismissal consumes the click and focused map Escape preserves Stop authority', async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== 'desktop-chromium',
      'Exercise pointer dismissal and focused map keys once.',
    )
    await enter(page)
    const canvas = page.locator('canvas[data-world-stage]')
    const before = await world(page),
      commands: string[] = []
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/world' && request.method() === 'POST')
        commands.push(request.postDataJSON()?.intent?.kind)
    })
    await openMapSettings(page)
    await expect(page.getByRole('dialog', { name: 'Map settings', exact: true })).toBeVisible()
    await page.getByRole('slider', { name: 'Zoom level', exact: true }).press('Escape')
    await expect(page.getByRole('dialog', { name: 'Map settings', exact: true })).toBeHidden()
    expect(commands).not.toContain('stop')
    await openMapSettings(page)
    const box = (await canvas.boundingBox())!
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page.getByRole('dialog', { name: 'Map settings', exact: true })).toBeHidden()
    await page.waitForTimeout(250)
    expect(commands.filter((kind) => ['walk', 'stop'].includes(kind))).toEqual([])
    expect((await world(page)).position).toEqual(before.position)
    const stop = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/world' &&
        response.request().method() === 'POST' &&
        response.request().postDataJSON()?.intent?.kind === 'stop',
    )
    await canvas.press('Escape')
    expect((await stop).status()).toBe(200)
    expect((await world(page)).route).toHaveLength(0)
    await capture(page, info, 'settings-dismissal-without-map-command')
  })

  test('the north-up World keeps arrow taps, held WASD and turns on their screen axes', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Exercise physical keyboard input once.')
    test.setTimeout(120000)
    await enter(page)
    const initial = await world(page)
    const sectorId = 'atlas:58:28'
    place(initial.characterId, sectorId, 6, 4)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-traveller-facing', /north|south|east|west/)
    await canvas.focus()
    await expect(page.getByRole('group', { name: 'World movement pad' })).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Maximize World map' })).toHaveCount(0)

    const painted = () =>
      canvas.evaluate((el) => ({
        x: Number(el.dataset.travellerX),
        y: Number(el.dataset.travellerY),
      }))
    const waitUntilSettled = async (ready: (view: WorldView) => boolean = () => true) => {
      let settled: WorldView | undefined
      await expect
        .poll(
          () =>
            observeWorldRead(
              () => page.request.get('/api/world', { maxRetries: 1 }),
              (view) => {
                if (view.route.length !== 0 || !ready(view)) return false
                settled = view
                return true
              },
            ),
          { timeout: 12000 },
        )
        .toBe(true)
      return settled!
    }
    for (const [key, dx, dy, facing] of [
      ['ArrowUp', 0, -1, 'north'],
      ['ArrowRight', 1, 0, 'east'],
      ['ArrowDown', 0, 1, 'south'],
      ['ArrowLeft', -1, 0, 'west'],
    ] as const) {
      const before = (await world(page)).position
      await page.keyboard.press(key)
      await waitUntilSettled(
        ({ position }) =>
          position.sectorId === sectorId &&
          position.x === before.x + dx &&
          position.y === before.y + dy,
      )
      await expect(canvas).toHaveAttribute('data-traveller-facing', facing)
    }

    for (const [key, axis, sign, facing] of [
      ['d', 'x', 1, 'east'],
      ['s', 'y', 1, 'south'],
      ['a', 'x', -1, 'west'],
      ['w', 'y', -1, 'north'],
    ] as const) {
      place(initial.characterId, sectorId, 6, 4)
      await page.reload()
      await expect(canvas).toHaveAttribute('data-traveller-facing', /north|south|east|west/)
      await canvas.focus()
      const perpendicular = axis === 'x' ? 'y' : 'x'
      const before = await painted()
      await page.keyboard.down(key)
      try {
        await expect
          .poll(async () => sign * ((await painted())[axis] - before[axis]))
          .toBeGreaterThan(1)
        expect((await painted())[perpendicular]).toBeCloseTo(before[perpendicular], 7)
        await expect(canvas).toHaveAttribute('data-traveller-facing', facing)
      } finally {
        await page.keyboard.up(key)
      }
      const end = await waitUntilSettled()
      // Driver latency can extend a held key across a legal sector boundary.
      // Check the final authoritative lane in the same coordinates as the sprite.
      const landing = mapPoint(end.position, end.sectors, before)
      expect(landing[perpendicular]).toBeCloseTo(before[perpendicular], 7)
      expect(sign * (landing[axis] - before[axis])).toBeGreaterThan(1)
    }
    place(initial.characterId, sectorId, 6, 4)
    await page.reload()
    await expect(canvas).toHaveAttribute('data-traveller-facing', /north|south|east|west/)
    await canvas.focus()
    const turnStart = await painted()
    await page.keyboard.down('d')
    try {
      await expect(canvas).toHaveAttribute('data-traveller-facing', 'east')
      await page.keyboard.down('w')
      await page.keyboard.up('d')
      await expect(canvas).toHaveAttribute('data-traveller-facing', 'north')
      await expect.poll(async () => (await painted()).y).toBeLessThan(turnStart.y - 1)
    } finally {
      await page.keyboard.up('w')
      await page.keyboard.up('d')
    }
    const end = await waitUntilSettled()
    const turned = mapPoint(end.position, end.sectors, turnStart)
    expect(turned.x).toBeGreaterThan(turnStart.x)
    expect(turned.y).toBeLessThan(turnStart.y)
    await capture(page, info, 'north-up-cardinal-travel')
  })

  test('mobile World can reclaim and restore the shell space in both map views', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'mobile-chromium', 'Exercise the mobile World shell.')
    await enter(page)
    const masthead = page.locator('[data-av-site-header]')
    const rail = page.locator('[data-av-game-rail]')
    const stage = page.locator('#world-map-content')
    const expand = page.getByRole('button', { name: 'Maximize World map' })
    const minimize = page.getByRole('button', { name: 'Minimize World map' })
    const mapSwitch = page.getByRole('button', { name: /Open world atlas/ })
    await expect(masthead).toBeVisible()
    await expect(rail).toBeVisible()
    const original = (await stage.boundingBox())!
    const weather = page.locator('[data-world-environment]')
    const sector = page.locator('[data-world-header-coordinates]')
    const switchLabel = page.locator('[data-world-map-switch]')
    const expectInline = async (toggle: Locator) => {
      const button = (await toggle.boundingBox())!
      const badge = (await weather.boundingBox())!
      const label = (await switchLabel.boundingBox())!
      const coordinates = (await sector.boundingBox())!
      for (const item of [button, label, coordinates]) {
        expect(Math.abs(item.y + item.height / 2 - badge.y - badge.height / 2)).toBeLessThan(2)
      }
      expect(coordinates.x + coordinates.width).toBeLessThanOrEqual(label.x)
      expect(button.x + button.width).toBeLessThanOrEqual(badge.x)
    }
    await expectInline(expand)
    await expand.tap()
    await expect(minimize).toHaveAttribute('aria-expanded', 'true')
    await expectInline(minimize)
    await expect(masthead).toBeHidden()
    await expect(rail).toBeHidden()
    await expect
      .poll(async () => (await stage.boundingBox())!.height)
      .toBeGreaterThan(original.height + 50)
    await expect(page.getByRole('group', { name: 'World movement pad' })).toBeVisible()
    await mapSwitch.tap()
    await expect(page.getByRole('button', { name: /Return to local map/ })).toBeVisible()
    await expect(minimize).toBeVisible()
    await expectInline(minimize)
    await expect(masthead).toBeHidden()
    await minimize.tap()
    await expect(expand).toBeVisible()
    await expect(masthead).toBeVisible()
    await expect(rail).toBeVisible()
    await page.getByRole('button', { name: /Return to local map/ }).tap()
    await expect
      .poll(async () => (await stage.boundingBox())!.height)
      .toBeCloseTo(original.height, 0)
  })

  test('maximum-zoom walking stays visible on desktop and in both mobile layouts', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'laptop-chromium', 'Check desktop and both phone layouts once.')
    test.setTimeout(90000)
    await enter(page)
    const initial = await world(page)
    const sectorId = 'atlas:58:28'
    place(initial.characterId, sectorId, 6, 4)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-tile-size', /[0-9]/)
    const atDefault = Number(await canvas.getAttribute('data-tile-size'))
    await openMapSettings(page)
    const zoom = page.getByRole('slider', { name: 'Zoom level', exact: true })
    await zoom.focus()
    await zoom.press('End')
    await expect(zoom).toHaveValue('100')
    await closeMapSettings(page)
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-tile-size')))
      .toBeGreaterThan(atDefault)
    const layoutToggle = page.getByRole('button', { name: 'Maximize World map' })
    const normalBackingHeight = await canvas.evaluate((el) => (el as HTMLCanvasElement).height)
    const layouts = info.project.name === 'mobile-chromium' ? ['normal', 'expanded'] : ['desktop']
    for (const layout of layouts) {
      if (layout === 'expanded') {
        await layoutToggle.tap()
        await expect(page.locator('[data-world-mobile-size="expanded"]')).toBeVisible()
        await expect(page.locator('[data-av-site-header]')).toBeHidden()
        await expect(page.getByRole('navigation', { name: 'Primary game navigation' })).toBeHidden()
        await expect
          .poll(() => canvas.evaluate((el) => (el as HTMLCanvasElement).height))
          .toBeGreaterThan(normalBackingHeight)
      }
      await canvas.evaluate(installWorldRenderTiming)
      await canvas.evaluate(installWorldGroundCoverage)
      const timings = []
      for (const x of [8, 6, 8, 6]) {
        const started = await page.evaluate(() => performance.now())
        await stageWalk(page, { sectorId, x, y: 4 })
        await expect.poll(async () => (await world(page)).position).toEqual({ sectorId, x, y: 4 })
        const observations = (await canvas.evaluate(readWorldRenderTiming)).filter(
          ({ frameAt }) => frameAt >= started,
        )
        timings.push(
          observations.slice(1).map(({ frameAt }, i) => frameAt - observations[i]!.frameAt!),
        )
      }
      const gaps = timings.flat().sort((a, b) => a - b)
      expect(gaps.length).toBeGreaterThan(0)
      await expect(canvas).toHaveAttribute('data-painted-ground-ids', new RegExp(sectorId))
      await info.attach(`maximum-zoom-${layout}-travel-timing`, {
        body: JSON.stringify({
          frames: gaps.length,
          paintedGapP95Ms: gaps[Math.floor(gaps.length * 0.95)],
          maxPaintedGapMs: gaps.at(-1),
        }),
        contentType: 'application/json',
      })
    }
  })

  test('measures ten minutes of signed-in World travel @world-walk-soak', async ({
    page,
  }, info) => {
    const profile = process.env.AV_WORLD_WALK_SOAK
    const phone = info.project.name === 'mobile-chromium'
    test.skip(
      !profile ||
        info.project.name === 'laptop-chromium' ||
        phone !== profile.startsWith('mobile-'),
      'Select one renderer profile on a disposable runner.',
    )
    test.setTimeout(14 * 60_000)
    const server = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://invalid')
    const app = new URL(info.project.use.baseURL ?? 'http://invalid')
    expect(['localhost', '127.0.0.1']).toContain(server.hostname)
    expect(['localhost', '127.0.0.1']).toContain(app.hostname)
    await enter(page)
    const initial = await world(page)
    const start = { sectorId: 'atlas:58:28', x: 1, y: 4 }
    const far = { sectorId: 'atlas:59:28', x: 7, y: 4 }
    place(initial.characterId, start.sectorId, start.x, start.y)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-tile-size', /[0-9]/)
    if (profile?.includes('expanded'))
      await page.getByRole('button', { name: 'Maximize World map' }).tap()
    await openMapSettings(page)
    const zoom = page.getByRole('slider', { name: 'Zoom level', exact: true })
    const wide = profile?.endsWith('-min')
    await zoom.focus()
    await zoom.press(wide ? 'Home' : 'End')
    await expect(zoom).toHaveValue(wide ? '0' : '100')
    await closeMapSettings(page)
    const supplied = await world(page)
    const segments = [
      [start, far],
      [far, start],
    ].flatMap(([from, to]) => {
      const route = localRoute(supplied, from!, to!)
      if (!route?.length) throw new Error('The disposable sustained walk has no legal route.')
      // A two-tile click stays in the phone camera at its closest zoom.
      return route
        .filter((_, i) => i % 2 === 1 || i === route.length - 1)
        .map(({ position }) => position)
    })
    await canvas.evaluate(installWorldRenderTiming)
    const client = await page.context().newCDPSession(page)
    try {
      await client.send('Performance.enable')
      const rounds = []
      const walkStarted = performance.now()
      for (let leg = 0; performance.now() - walkStarted < 600_000; leg++) {
        const destination = segments[leg % segments.length]!
        const began = await page.evaluate(() => performance.now())
        await stageWalk(page, destination, supplied)
        await expect
          .poll(
            async () => {
              const result = await world(page)
              return { position: result.position, remaining: result.route.length }
            },
            { timeout: 16_000 },
          )
          .toEqual({ position: destination, remaining: 0 })
        const timings = (await canvas.evaluate(readWorldRenderTiming)).filter(
          ({ frameAt }) => frameAt >= began,
        )
        const gaps = timings.slice(1).map(({ frameAt }, index) => frameAt - timings[index]!.frameAt)
        expect(gaps.length).toBeGreaterThan(0)
        gaps.sort((a, b) => a - b)
        await expect(canvas).toHaveAttribute(
          'data-painted-ground-ids',
          new RegExp(destination.sectorId),
        )
        const { metrics } = await client.send('Performance.getMetrics')
        rounds.push({
          frames: gaps.length,
          paintedGapP95Ms: gaps[Math.floor(gaps.length * 0.95)],
          maxPaintedGapMs: gaps.at(-1),
          jsHeapBytes: metrics.find(({ name }) => name === 'JSHeapUsedSize')?.value ?? null,
          groundProjectionPixels: Number(
            await canvas.getAttribute('data-cached-ground-projection-pixels'),
          ),
        })
      }
      const receipt = { profile, durationMs: performance.now() - walkStarted, rounds }
      const output = info.outputPath('world-walk-soak.json')
      await writeFile(output, JSON.stringify(receipt))
      await info.attach('world-walk-soak', { path: output, contentType: 'application/json' })
    } finally {
      await client.detach()
    }
  })

  test('the mobile thumbstick steers a single touch through a diagonal and stops on release', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'mobile-chromium', 'Exercise native touch input on a phone.')
    await enter(page)
    const initial = await world(page)
    const sectorId = 'atlas:58:28'
    place(initial.characterId, sectorId, 6, 4)
    await page.reload()

    const { sectors } = await world(page)
    const sectorAt = (id: string) => sectors.find((sector) => sector.id === id)
    const firstLanding = { sectorId, x: 7, y: 4 }
    expect(directionalStep(firstLanding, walkOffset.northeast, sectorAt)?.position).toEqual({
      sectorId,
      x: 8,
      y: 3,
    })
    const pad = page.getByRole('group', { name: 'World movement pad' })
    await expect(pad).toBeVisible()
    await expect(pad.getByRole('button', { name: /^Walk / })).toHaveCount(8)
    const stick = pad.locator('[data-world-thumbstick]')
    await stick.scrollIntoViewIfNeeded()
    const hit = (await stick.boundingBox())!
    expect((await pad.boundingBox())!.width).toBeLessThan(120)
    const client = await page.context().newCDPSession(page)
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-traveller-x', /\d/)
    const start = await canvas.evaluate((el) => ({
      x: Number(el.dataset.travellerX),
      y: Number(el.dataset.travellerY),
    }))
    const point = (bounds: typeof hit) => ({
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height / 2,
    })
    const center = point(hit)
    const rim = pad.getByRole('button', { name: 'Resize movement stick' })
    const before = await rim.evaluate((el) => getComputedStyle(el).backgroundImage)
    await client.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [center],
    })
    try {
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: center.x + 30, y: center.y }],
      })
      await expect
        .poll(async () => Number(await canvas.getAttribute('data-traveller-x')), {
          intervals: [16, 16, 25, 25],
        })
        .toBeGreaterThan(start.x + 0.15)
      expect(await rim.evaluate((el) => getComputedStyle(el).backgroundImage)).toBe(before)
      await client.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: center.x + 29, y: center.y - 29 }],
      })
      await expect
        .poll(async () => Number(await canvas.getAttribute('data-traveller-y')))
        .toBeLessThan(start.y - 0.5)
      await expect(canvas).toHaveAttribute('data-traveller-facing', 'northeast')
      await expect(pad.locator('[data-held]')).toHaveCount(0)
    } finally {
      await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await client.detach()
    }
    await expect
      .poll(async () => {
        const settled = await world(page)
        const arrived = mapPoint(settled.position, settled.sectors, start)
        return settled.route.length === 0 && arrived.x > start.x + 1 && arrived.y < start.y
      })
      .toBe(true)
    await expect(pad.locator('[data-held]')).toHaveCount(0)
    await expect(pad).toBeVisible()
  })

  test('mobile thumbstick grip and long-press resize persist without walking', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'mobile-chromium', 'Exercise native touch input on a phone.')
    await enter(page)
    const pad = page.getByRole('group', { name: 'World movement pad' })
    const grip = pad.getByRole('button', { name: 'Move movement stick' })
    await expect(grip).toBeVisible()
    const original = (await pad.boundingBox())!
    const start = await world(page)
    const touch = await page.context().newCDPSession(page)
    const press = (x: number, y: number) =>
      touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      })
    const drag = (x: number, y: number) =>
      touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y }],
      })
    const release = () =>
      touch.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      })
    try {
      const handle = (await grip.boundingBox())!
      const x = handle.x + handle.width / 2
      const y = handle.y + handle.height / 2
      await press(x, y)
      await drag(x - 72, y - 59)
      await release()
      const moved = (await pad.boundingBox())!
      expect(moved.x).toBeLessThan(original.x - 60)
      expect(moved.y).toBeLessThan(original.y - 45)
      const rimX = moved.x + moved.width - 6
      const rimY = moved.y + moved.height / 2
      await press(rimX, rimY)
      await expect(pad).toHaveAttribute('data-resizing', '')
      await drag(rimX + 15, rimY)
      await release()
      await expect(pad).not.toHaveAttribute('data-resizing', '')
      const resized = (await pad.boundingBox())!
      expect(resized.width).toBeGreaterThan(original.width + 20)
      const resizedGrip = (await grip.boundingBox())!
      expect((resizedGrip.x + resizedGrip.width / 2 - resized.x) / resized.width).toBeCloseTo(
        0.15,
        2,
      )
      expect((await world(page)).position).toEqual(start.position)
      await page.reload()
      await expect(pad).toBeVisible()
      await expect.poll(async () => (await pad.boundingBox())!.width).toBeCloseTo(resized.width, 0)
      expect((await pad.boundingBox())!.x).toBeCloseTo(resized.x, 0)
    } finally {
      await touch.detach()
    }
  })

  test('holding WASD walks repeatedly from a focused World sidebar tab until release', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Exercise real held keyboard input once.')
    await enter(page)
    const initial = await world(page)
    place(initial.characterId, 'atlas:58:28', 6, 4)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    await expect(canvas).toHaveAttribute('data-camera-x', /\d/)
    let walks = 0,
      walkConflicts = 0
    const walkDestinations: WorldView['position'][] = []
    const approvalTimings: { status: number; responseMs: number; serverTiming: string }[] = []
    const timingReads: Promise<void>[] = []
    page.on('request', (request) => {
      if (
        new URL(request.url()).pathname === '/api/world' &&
        request.method() === 'POST' &&
        request.postDataJSON()?.intent?.kind === 'walk'
      ) {
        walks++
        walkDestinations.push(request.postDataJSON().intent.destination)
      }
    })
    page.on('response', (response) => {
      const request = response.request()
      if (
        new URL(response.url()).pathname === '/api/world' &&
        request.method() === 'POST' &&
        request.postDataJSON()?.intent?.kind === 'walk'
      ) {
        if (response.status() === 409) walkConflicts++
        const timing = (async () => {
          await response.finished()
          approvalTimings.push({
            status: response.status(),
            responseMs: request.timing().responseEnd,
            serverTiming: response.headers()['server-timing'] ?? '',
          })
        })()
        timingReads.push(timing)
        void timing.catch(() => {})
      }
    })
    await canvas.evaluate((element) => {
      const stage = element as HTMLCanvasElement
      document.addEventListener(
        'keydown',
        (event) => {
          if (event.key.toLowerCase() === 'd' && !event.repeat)
            stage.dataset.heldDownAt = String(performance.now())
        },
        { capture: true },
      )
      document.addEventListener(
        'keyup',
        (event) => {
          if (event.key.toLowerCase() === 'd') stage.dataset.heldUpAt = String(performance.now())
        },
        { capture: true },
      )
    })
    const sidebarTab = page.getByRole('tab', { name: /Nearby/ })
    await sidebarTab.focus()
    await expect(sidebarTab).toBeFocused()
    await page.keyboard.down('d')
    await page.waitForTimeout(700)
    await page.keyboard.up('d')
    const landed = async (destination: () => WorldView['position'] | undefined) =>
      await expect
        .poll(
          () =>
            observeWorldRead(
              () => page.request.get('/api/world'),
              ({ position, route }) => {
                const target = destination()
                return route.length === 0 && target !== undefined && samePosition(position, target)
              },
            ),
          { timeout: 12000 },
        )
        .toBe(true)
    await landed(() => walkDestinations.at(-1))
    // A pre-release intent already queued behind authority may still finish.
    // Once that settles, key-up must create no further walking requests.
    const settledWalks = walks
    const heldMs = await canvas.evaluate(
      (element) =>
        Number((element as HTMLCanvasElement).dataset.heldUpAt) -
        Number((element as HTMLCanvasElement).dataset.heldDownAt),
    )
    expect(Number.isFinite(heldMs)).toBe(true)
    expect(heldMs).toBeGreaterThanOrEqual(700)
    // The driver delay excludes keyboard round trips; measure the actual browser
    // key window and exclude authoritative retries from the input cadence count.
    const maximumWalks = 1 + Math.ceil(heldMs / STEP_MS)
    // Release has one intentional terminal retarget to the unfinished landing.
    // Identify that shorter target rather than relaxing held-input cadence.
    const shortening = walkDestinations.filter((target, index) => {
      const previous = walkDestinations[index - 1]
      return previous && target.sectorId === previous.sectorId && target.x < previous.x
    })
    expect(shortening.length).toBeLessThanOrEqual(1)
    if (shortening.length) expect(walkDestinations.at(-1)).toEqual(shortening[0])
    console.info('held-world-key-window', {
      heldMs,
      settledWalks,
      walkConflicts,
      maximumWalks,
      terminalRetargets: shortening.length,
    })
    expect(settledWalks - walkConflicts - shortening.length).toBeGreaterThanOrEqual(2)
    expect(settledWalks - walkConflicts - shortening.length).toBeLessThanOrEqual(maximumWalks)
    const arrived = walkDestinations.at(-1)!
    expect(arrived.sectorId).toBe('atlas:58:28')
    expect(arrived.x).toBeGreaterThanOrEqual(8)
    await page.waitForTimeout(600)
    await landed(() => arrived)
    expect(walks).toBe(settledWalks)
    await Promise.all(timingReads)
    await info.attach('held-walk-approval-timings', {
      body: JSON.stringify(approvalTimings, null, 2),
      contentType: 'application/json',
    })
    await capture(page, info, 'held-walk-key-release')
  })

  test('releasing a held key at a painted landing keeps the tile through a slow approval', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'desktop-chromium', 'Exercise the World keyboard path once.')
    await enter(page)
    const initial = await world(page)
    const sectorId = 'atlas:42:31'
    place(initial.characterId, sectorId, 0, 4)
    await page.reload()
    const canvas = page.locator('canvas[data-world-stage]')
    const targetX = 42 * GRID_WIDTH + 6.5
    await expect(canvas).toHaveAttribute('data-traveller-x', String(targetX - 6))
    await canvas.evaluate((element, landingX) => {
      const workspace = element.closest('[data-world-workspace]')!
      const traveller = element as HTMLElement
      new MutationObserver(() => {
        if (
          workspace.textContent?.includes('World travel is temporarily unavailable. Reconnecting')
        )
          traveller.dataset.sawTravelReconnect = 'true'
      }).observe(workspace, { subtree: true, childList: true, characterData: true })
      // Deliver the release on the intended painted edge. A round trip from a
      // Playwright wait to a separate key-up can run after a newer frame.
      const release = new MutationObserver(() => {
        const paintedX = Number(traveller.dataset.travellerX)
        if (paintedX <= landingX - 1) return
        release.disconnect()
        traveller.dataset.testKeyReleaseX = String(paintedX)
        traveller.dispatchEvent(new KeyboardEvent('keyup', { key: 'd', bubbles: true }))
      })
      release.observe(traveller, { attributes: true, attributeFilter: ['data-traveller-x'] })
    }, targetX)
    await page.route('**/api/world', async (route) => {
      const request = route.request()
      if (request.method() !== 'POST' || request.postDataJSON()?.intent?.kind !== 'walk')
        return route.continue()
      const response = await route.fetch()
      await new Promise((resolve) => setTimeout(resolve, 1800))
      await route.fulfill({ response })
    })
    const landingReceipt = page.waitForResponse((response) => {
      const request = response.request()
      return (
        new URL(response.url()).pathname === '/api/world' &&
        request.method() === 'POST' &&
        request.postDataJSON()?.intent?.finishLanding === true
      )
    })
    await canvas.focus()
    await page.keyboard.down('d')
    try {
      await expect(canvas).toHaveAttribute('data-test-key-release-x', /\d/, { timeout: 10000 })
    } finally {
      await page.keyboard.up('d')
    }
    const released = Number(await canvas.getAttribute('data-test-key-release-x'))
    expect(released).toBeGreaterThan(targetX - 1)
    expect(released).toBeLessThanOrEqual(targetX)
    const receipt = await landingReceipt
    expect(receipt.ok()).toBe(true)
    expect(receipt.request().postDataJSON().intent.destination).toEqual({ sectorId, x: 6, y: 4 })
    await expect
      .poll(async () => (await world(page)).position, { timeout: 10000 })
      .toEqual({ sectorId, x: 6, y: 4 })
    await expect(canvas).toHaveAttribute('data-traveller-x', String(targetX))
    await expect(canvas).not.toHaveAttribute('data-saw-travel-reconnect', 'true')
  })

  for (const hold of [
    {
      name: 'east',
      key: 'd',
      sectorId: 'atlas:42:31',
      x: 0,
      y: 4,
      axis: 'x',
      sectorSpan: GRID_WIDTH,
      minimumTransitions: 20,
    },
    {
      name: 'south',
      key: 'ArrowDown',
      sectorId: 'atlas:45:6',
      x: 0,
      y: 0,
      axis: 'y',
      sectorSpan: GRID_HEIGHT,
      minimumTransitions: 30,
    },
  ] as const) {
    test(`a one-minute ${hold.name} key hold renders continuously across World sectors`, async ({
      page,
    }, info) => {
      test.skip(
        process.env.AUREVANE_WORLD_LONG_HOLD !== '1',
        'Run the release-only full-minute movement gate on its isolated hosted job.',
      )
      test.skip(info.project.name !== 'desktop-chromium', 'Exercise real held keyboard input once.')
      test.setTimeout(150000)
      await enter(page)
      const initial = await world(page)
      place(initial.characterId, hold.sectorId, hold.x, hold.y)
      await page.reload()
      const canvas = page.locator('canvas[data-world-stage]')
      await expect(canvas).toHaveAttribute('data-camera-x', /\d/)

      let delayedResponses = 0,
        walkConflicts = 0,
        undelayedWrites = 0
      const lateWriteEvidence: {
        startEpochMs: number
        endEpochMs: number
        status: number
        serverTiming: string
      }[] = []
      let releasing = false
      const releaseWrites: Response[] = []
      const observeWorldWrite = (response: Response) => {
        if (
          response.request().method() !== 'POST' ||
          new URL(response.url()).pathname !== '/api/world'
        )
          return
        if (response.headers()[WORLD_WRITE_DELAY_HEADER] !== String(WORLD_WRITE_DELAY_MS)) {
          undelayedWrites++
          return
        }
        delayedResponses++
        if (releasing && releaseWrites.length < 8) releaseWrites.push(response)
        const timing = response.request().timing()
        const responseEnd = timing.responseEnd >= 0 ? timing.responseEnd : timing.responseStart
        if (timing.startTime > 0 && responseEnd >= 0) {
          lateWriteEvidence.push({
            startEpochMs: timing.startTime,
            endEpochMs: timing.startTime + responseEnd,
            status: response.status(),
            serverTiming: response.headers()['server-timing'] ?? '',
          })
        }
        if (response.status() === 409) walkConflicts++
      }
      page.on('response', observeWorldWrite)
      try {
        await canvas.evaluate((element, scenario) => {
          interface LongHoldState {
            active: boolean
            keyDownAt?: number
            firstRafAt?: number
            lastRafAt?: number
            lastRenderedAt?: number
            startX?: number
            startY?: number
            lastX?: number
            lastY?: number
            endX?: number
            endY?: number
            release?: { x: number; y: number; cameraX: number; cameraY: number; heldMs: number }
            firstReleasePaint?: { x: number; y: number }
            durationMs: number
            rafFrames: number
            renderedFrames: number
            maxRafGapMs: number
            maxRenderedGapMs: number
            worstRafAt?: number
            worstRenderAt?: number
            timeOrigin: number
            worstFrame?: {
              callbackAt: number
              paintAt: number
              paintStartedAt: number
              x: number
              y: number
            }
            browserTasks: {
              type: string
              start: number
              duration: number
              renderStart?: number
              blockingDuration?: number
              scripts?: { functionName: string; start: number; duration: number }[]
            }[]
            maxLateralDrift: number
            reversals: number
            sectorTransitions: number
          }
          const stage = element as HTMLCanvasElement & { __releaseLongHold?: LongHoldState }
          const state: LongHoldState = {
            active: false,
            durationMs: 0,
            timeOrigin: performance.timeOrigin,
            rafFrames: 0,
            renderedFrames: 0,
            maxRafGapMs: 0,
            maxRenderedGapMs: 0,
            browserTasks: [],
            maxLateralDrift: 0,
            reversals: 0,
            sectorTransitions: 0,
          }
          const sectors = new Set<number>()
          stage.__releaseLongHold = state
          const observedTypes = ['longtask', 'long-animation-frame'].filter((type) =>
            PerformanceObserver.supportedEntryTypes.includes(type),
          )
          const browserTasks = new PerformanceObserver((records) => {
            const keyDownAt = state.keyDownAt
            if (!state.active || keyDownAt === undefined) return
            for (const entry of records.getEntries()) {
              if (entry.startTime + entry.duration <= keyDownAt) continue
              const animation =
                entry.entryType === 'long-animation-frame'
                  ? (entry as PerformanceEntry & {
                      renderStart: number
                      blockingDuration: number
                      scripts: { sourceFunctionName: string; startTime: number; duration: number }[]
                    })
                  : null
              state.browserTasks.push({
                type: entry.entryType,
                start: entry.startTime,
                duration: entry.duration,
                renderStart: animation?.renderStart,
                blockingDuration: animation?.blockingDuration,
                scripts: animation?.scripts.map((script) => ({
                  functionName: script.sourceFunctionName,
                  start: script.startTime,
                  duration: script.duration,
                })),
              })
              if (state.browserTasks.length > 100) state.browserTasks.shift()
            }
          })
          if (observedTypes.length) browserTasks.observe({ entryTypes: observedTypes })
          document.addEventListener(
            'keydown',
            (event) => {
              if (event.key !== scenario.key || event.repeat || state.keyDownAt !== undefined)
                return
              // Begin sampling at the input under test, after CDP tracing is active.
              state.keyDownAt = performance.now()
              state.active = true
              requestAnimationFrame(sample)
            },
            { capture: true },
          )
          document.addEventListener(
            'keyup',
            (event) => {
              if (event.key === scenario.key && state.active && state.keyDownAt !== undefined) {
                state.release = {
                  x: Number(stage.dataset.travellerX),
                  y: Number(stage.dataset.travellerY),
                  cameraX: Number(stage.dataset.cameraX),
                  cameraY: Number(stage.dataset.cameraY),
                  heldMs: performance.now() - state.keyDownAt,
                }
                state.active = false
                browserTasks.disconnect()
                const previousPaint = stage.dataset.frameNow
                const releasePaint = new MutationObserver(() => {
                  if (stage.dataset.frameNow === previousPaint) return
                  state.firstReleasePaint = {
                    x: Number(stage.dataset.travellerX),
                    y: Number(stage.dataset.travellerY),
                  }
                  releasePaint.disconnect()
                })
                releasePaint.observe(stage, {
                  attributes: true,
                  attributeFilter: ['data-frame-now'],
                })
              }
            },
            { capture: true },
          )
          const sample = (rafAt: number) => {
            const keyDownAt = state.keyDownAt
            if (!state.active || keyDownAt === undefined) return
            if (rafAt < keyDownAt) {
              requestAnimationFrame(sample)
              return
            }
            const x = Number(stage.dataset.cameraX),
              y = Number(stage.dataset.cameraY),
              renderedAt = Number(stage.dataset.frameNow)
            if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(renderedAt)) {
              state.rafFrames++
              if (state.firstRafAt === undefined) {
                state.firstRafAt = rafAt
                state.startX = x
                state.startY = y
              } else {
                const forward = scenario.axis === 'x' ? x - state.lastX! : y - state.lastY!
                if (forward < -0.001) state.reversals++
              }
              state.durationMs = rafAt - keyDownAt
              const rafGap = rafAt - (state.lastRafAt ?? keyDownAt)
              if (rafGap > state.maxRafGapMs) {
                state.maxRafGapMs = rafGap
                state.worstRafAt = rafAt
                state.worstFrame = {
                  callbackAt: performance.now(),
                  paintAt: renderedAt,
                  paintStartedAt: Number(stage.dataset.frameStarted),
                  x,
                  y,
                }
              }
              if (renderedAt >= keyDownAt && renderedAt !== state.lastRenderedAt) {
                state.renderedFrames++
                const renderedGap = renderedAt - (state.lastRenderedAt ?? keyDownAt)
                if (renderedGap > state.maxRenderedGapMs) {
                  state.maxRenderedGapMs = renderedGap
                  state.worstRenderAt = renderedAt
                }
                state.lastRenderedAt = renderedAt
              }
              const lateral = scenario.axis === 'x' ? y - state.startY! : x - state.startX!
              state.maxLateralDrift = Math.max(state.maxLateralDrift, Math.abs(lateral))
              sectors.add(Math.floor((scenario.axis === 'x' ? x : y) / scenario.sectorSpan))
              state.sectorTransitions = Math.max(0, sectors.size - 1)
              state.lastRafAt = rafAt
              state.lastX = state.endX = x
              state.lastY = state.endY = y
            }
            requestAnimationFrame(sample)
          }
        }, hold)
        await canvas.focus()
        const nativeTrace = process.env.AUREVANE_WORLD_NATIVE_TRACE === '1'
        await measureWorldContinuity(
          async () => {
            await page.keyboard.down(hold.key)
            await page.waitForTimeout(60100)
            releasing = true
            await page.keyboard.up(hold.key)
            const released = await canvas.evaluate((element) => {
              const stage = element as HTMLCanvasElement & {
                __releaseLongHold?: {
                  release?: {
                    x: number
                    y: number
                    cameraX: number
                    cameraY: number
                    heldMs: number
                  }
                }
              }
              const release = stage.__releaseLongHold?.release
              if (!release) throw new Error('The held movement key did not release.')
              return release
            })
            await expect
              .poll(async () => (await world(page)).route.length, { timeout: 12000 })
              .toBe(0)
            await page.waitForTimeout(STEP_MS + 100)
            const settled = await canvas.evaluate((element) => ({
              x: Number(element.dataset.travellerX),
              y: Number(element.dataset.travellerY),
              cameraX: Number(element.dataset.cameraX),
              cameraY: Number(element.dataset.cameraY),
            }))
            await page.waitForTimeout(600)
            const afterSettle = await canvas.evaluate((element) => ({
              x: Number(element.dataset.travellerX),
              y: Number(element.dataset.travellerY),
              cameraX: Number(element.dataset.cameraX),
              cameraY: Number(element.dataset.cameraY),
            }))
            const state = await canvas.evaluate((element) => {
              const stage = element as HTMLCanvasElement & {
                __releaseLongHold?: Record<string, unknown> & {
                  firstReleasePaint?: { x: number; y: number }
                }
              }
              return { ...stage.__releaseLongHold }
            })
            const forwardProgress =
                hold.axis === 'x'
                  ? Number(state.endX) - Number(state.startX)
                  : Number(state.endY) - Number(state.startY),
              // The camera eases behind the player. Measure the one-step release
              // rule on the rendered sprite and retain the camera's follow separately.
              releaseSettling = settled[hold.axis] - released[hold.axis],
              firstReleaseAdvance =
                (state.firstReleasePaint?.[hold.axis] ?? NaN) - released[hold.axis],
              postSettleDrift = Math.hypot(afterSettle.x - settled.x, afterSettle.y - settled.y),
              cameraPostSettleDrift = Math.hypot(
                afterSettle.cameraX - settled.cameraX,
                afterSettle.cameraY - settled.cameraY,
              ),
              evidence = {
                scenario: hold.name,
                browserVersion: page.context().browser()?.version(),
                nativeTrace,
                heldMs: released.heldMs,
                forwardProgress,
                releaseSettling,
                firstReleaseAdvance,
                postSettleDrift,
                cameraPostSettleDrift,
                releasePosition: released,
                settledPosition: settled,
                releaseWrites: await Promise.all(
                  releaseWrites.map(async (response) => {
                    const request = response.request()
                    const { intent, expectedVersion } = request.postDataJSON()
                    const receipt = await response.json().catch(() => null)
                    return {
                      kind: intent?.kind,
                      target: intent?.kind === 'walk' ? intent.destination : undefined,
                      finishLanding:
                        intent?.kind === 'walk' ? intent.finishLanding === true : undefined,
                      expectedVersion,
                      version: receipt?.version,
                      position: receipt?.position,
                      nextStepAt: receipt?.nextStepAt,
                      remainingSteps: receipt?.route?.length,
                      status: response.status(),
                      timing: request.timing(),
                    }
                  }),
                ),
                delayedResponses,
                walkConflicts,
                undelayedWrites,
                writesNearWorstFrame: lateWriteEvidence
                  .map(({ startEpochMs, endEpochMs, status, serverTiming }) => ({
                    requestAt: startEpochMs - Number(state.timeOrigin),
                    responseAt: endEpochMs - Number(state.timeOrigin),
                    status,
                    serverTiming,
                  }))
                  .filter(
                    ({ requestAt, responseAt }) =>
                      requestAt <= Number(state.worstRafAt) + 100 &&
                      responseAt >= Number(state.worstRafAt) - Number(state.maxRafGapMs) - 100,
                  ),
                state,
                final: (await world(page)).position,
              }
            const evidenceName = `held-minute-${hold.name}-continuity.json`
            const evidencePath = info.outputPath(evidenceName)
            await writeFile(evidencePath, JSON.stringify(evidence, null, 2))
            await info.attach(evidenceName, {
              path: evidencePath,
              contentType: 'application/json',
            })
            expect(released.heldMs).toBeGreaterThanOrEqual(60000)
            expect(Number(state.firstRafAt)).toBeGreaterThanOrEqual(Number(state.keyDownAt))
            expect(forwardProgress).toBeGreaterThan(295)
            expect(state.sectorTransitions).toBeGreaterThanOrEqual(hold.minimumTransitions)
            expect(state.reversals).toBe(0)
            expect(state.maxLateralDrift).toBeLessThan(0.01)
            expect(state.renderedFrames).toBeGreaterThan(500)
            expect(state.maxRafGapMs).toBeLessThan(100)
            expect(state.maxRenderedGapMs).toBeLessThan(100)
            expect(releaseSettling).toBeGreaterThanOrEqual(-0.001)
            expect(releaseSettling).toBeLessThanOrEqual(1.000001)
            expect(firstReleaseAdvance).toBeGreaterThanOrEqual(-0.001)
            expect(firstReleaseAdvance).toBeLessThanOrEqual(releaseSettling + 0.001)
            expect(postSettleDrift).toBeLessThan(0.001)
            expect(cameraPostSettleDrift).toBeLessThan(0.001)
            expect(delayedResponses).toBeGreaterThan(200)
            expect(undelayedWrites).toBe(0)
            expect(walkConflicts).toBe(0)
          },
          nativeTrace
            ? {
                openSession: () => page.context().newCDPSession(page),
                save: (result) =>
                  writeFile(info.outputPath('world-browser-tasks.json'), JSON.stringify(result)),
              }
            : undefined,
        )
      } finally {
        await page.keyboard.up(hold.key).catch(() => {})
        await canvas
          .evaluate((element) => {
            const stage = element as HTMLCanvasElement & {
              __releaseLongHold?: { active: boolean }
            }
            if (stage.__releaseLongHold) stage.__releaseLongHold.active = false
          })
          .catch(() => {})
        page.off('response', observeWorldWrite)
      }
    })
  }

  test('two-finger map pinch zooms without walking and respects zoom lock', async ({
    page,
  }, info) => {
    test.skip(info.project.name !== 'mobile-chromium', 'Exercise actual touch input once.')
    test.setTimeout(90000)
    await enter(page)
    const initial = await world(page),
      canvas = page.locator('canvas[data-world-stage]')
    const box = (await canvas.boundingBox())!,
      session = await page.context().newCDPSession(page)
    const pinch = async (spread: number) => {
      const points = (distance: number) => [
        { x: box.x + box.width / 2 - distance, y: box.y + box.height / 2, id: 1 },
        { x: box.x + box.width / 2 + distance, y: box.y + box.height / 2, id: 2 },
      ]
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: points(45),
      })
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: points(spread),
      })
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const before = Number(await canvas.getAttribute('data-tile-size'))
    await pinch(60)
    await expect
      .poll(async () => Number(await canvas.getAttribute('data-tile-size')))
      .toBeGreaterThan(before)
    const camera = [
      await canvas.getAttribute('data-camera-x'),
      await canvas.getAttribute('data-camera-y'),
    ]
    await pinch(10)
    await expect(canvas).toHaveAttribute('data-tile-size', String(48 * WORLD_MIN_ZOOM))
    expect([
      await canvas.getAttribute('data-camera-x'),
      await canvas.getAttribute('data-camera-y'),
    ]).toEqual(camera)
    await capture(page, info, 'mobile-map-max-zoom-out')
    await openMapSettings(page)
    await expect(page.getByRole('slider', { name: 'Zoom level', exact: true })).toHaveValue('0')
    await page.getByRole('button', { name: 'Zoom lock Off', exact: true }).click()
    await closeMapSettings(page)
    const locked = await canvas.getAttribute('data-tile-size')
    await pinch(60)
    await page.waitForTimeout(300)
    expect(await canvas.getAttribute('data-tile-size')).toBe(locked)
    const final = await world(page)
    expect(final.position).toEqual(initial.position)
    expect(final.route).toHaveLength(0)
  })

  test('long auto-path travel replenishes saved route windows and reaches the actual final destination', async ({
    page,
  }, info) => {
    test.skip(
      info.project.name !== 'desktop-chromium',
      'Elapsed-time continuation authority is shared.',
    )
    test.setTimeout(120000)
    await enter(page)
    const receipts: WorldView[] = []
    const requests: Promise<void>[] = []
    let plans = 0
    page.on('response', (response) => {
      if (
        new URL(response.url()).pathname !== '/api/world' ||
        response.request().method() !== 'POST'
      )
        return
      const request = (async () => {
        expect(response.ok()).toBe(true)
        if (response.request().postDataJSON()?.intent?.kind === 'autopath') plans++
        receipts.push(await response.json())
      })()
      requests.push(request)
      void request.catch(() => {})
    })
    await openJournal(page)
    await page.getByRole('button', { name: /Start Auto-path/ }).click()
    await expect
      .poll(async () => (await world(page)).routeDestination)
      .toEqual({ sectorId: 'umbral-march', x: 6, y: 0 })
    await expect
      .poll(async () => (await world(page)).position, { timeout: 90000, intervals: [1000] })
      .toEqual({ sectorId: 'umbral-march', x: 6, y: 0 })
    await Promise.all(requests)
    expect(receipts.every((receipt) => receipt.route.length <= 256)).toBe(true)
    expect(plans).toBeGreaterThanOrEqual(2)
    const arrived = await world(page)
    expect(arrived.route).toEqual([])
    expect(arrived.routeDestination).toBeNull()
    await capture(page, info, 'long-journey-arrived')
  })
}
