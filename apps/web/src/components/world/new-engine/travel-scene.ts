// Standalone World host adapted from the supplied travel scene at 4c4d923.
// The server still issues all routes and discloses the terrain the scene can use.
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { FERRY_CONVERSATION_ID } from '@/world/ferry'
import { retainWorldSceneReferences } from '@/world/presence'
import { sectorMapOrigin, wrapAtlasColumn } from '@/world/topology'
import type { WorldPosition, WorldSectorView, WorldView } from '@/world/types'
import { isLocalVoidWalk } from '@/world/void-realms'
import { worldMapArtSource } from '../map-art-source'
import { indexFeaturePlacements } from '../map-feature-placements'
import { ferryVesselVersion } from '../map-ferry-deck'
import { createNameplateLayout, paintMapLabel } from '../map-nameplate'
import { WorldPlayerMotion } from '../map-player-motion'
import { MAP_X, MAP_Y, projectMapPoint, unprojectMapPoint } from '../map-projection'
import { DEFAULT_MAP_QUALITY, type MapQuality } from '../map-quality'
import { worldRenderTerrain } from '../map-render-terrain'
import { mapSceneDomain } from '../map-scene-domain'
import { isWaterTerrain } from '../map-water'
import { createNewEngineSectorMap } from '../new-engine-sector-map'
import {
  createNewEngineTravelScene,
  layoutTravelActors,
  type SceneActor,
} from '../new-engine-travel-scene'
import { createWorldMapKeyboard, type WorldWalk } from '../world-map-keyboard'
import { mapPoint, type MapPoint, type WorldMotion } from '../world-motion'
import { clampWorldZoom } from '../world-zoom'
import { AMBIENT_FRAME_RATE, createFrameLoop, MAX_FRAME_RATE, STILL_FRAME_RATE } from './frameLoop'
import { createMapControls } from './mapControls'
import type { createTravelTerrainStage, TravelGroundPainter } from './terrain-stage'

const frames = createFrameLoop(
  (frame) => requestAnimationFrame(frame),
  (id) => cancelAnimationFrame(id),
)
const stagePixels = 490_000
const portraitLimit = 128
const viewportOrigin = { x: 0, y: 0 }

type Settings = {
  animate: boolean
  quality?: MapQuality
  zoom: number
  paused?: boolean
  zoomLocked?: boolean
  showLocationLabels?: boolean
}

function npcRoutes(view: WorldView) {
  return {
    sectors: view.sectors,
    players: (view.npcs ?? [])
      .filter(({ movement }) => movement)
      .map((npc) => ({
        characterId: npc.id,
        position: npc.position,
        movement: npc.movement,
      })),
  }
}

export function createTravelScene({
  canvas,
  identityCanvas,
  plane,
  initial,
  motion,
  select,
  selectPlayer,
  selectFerryman,
  onZoom,
  onVisiblePlayers,
  onStop,
  onHeldMovementChange,
  allowSoftwareWebGL,
}: {
  canvas: HTMLCanvasElement
  identityCanvas: HTMLCanvasElement
  plane: HTMLDivElement
  initial: WorldView
  motion: WorldMotion
  select: WorldWalk
  selectPlayer: (id: string) => void
  selectFerryman: () => void
  onZoom: (zoom: number) => void
  onVisiblePlayers: (ids: string[]) => void
  onStop: () => void
  onHeldMovementChange: (held: boolean) => void
  allowSoftwareWebGL: boolean
}) {
  const ctx = canvas.getContext('2d', { desynchronized: false })
  const identity = identityCanvas.getContext('2d')
  if (!ctx || !identity) return
  const lifetime = new AbortController()
  const listening = { signal: lifetime.signal }
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  let view = initial
  let sectors = worldRenderTerrain(view)
  let byId = new Map(sectors.map((sector) => [sector.id, sector]))
  const chartIndex = (data: WorldView['atlas']) =>
    new Map(
      data?.filter(({ charted }) => charted).map((cell) => [`${cell.column}:${cell.row}`, cell]),
    )
  let atlas = chartIndex(view.atlas)
  let clockAt = performance.now()
  let camera = motion.sample(clockAt).point
  let pan = viewportOrigin
  let zoom = 1,
    width = 0,
    height = 0,
    tile = 64,
    ratio = 1,
    identityRatio = 1
  let animate = true,
    paused = false,
    zoomLocked = false,
    showLocationLabels = true
  let quality: MapQuality = DEFAULT_MAP_QUALITY
  let needsFrame = true,
    unsubscribe: (() => void) | undefined
  let contextLost = false
  let lastFrame = -Infinity,
    lastPaint = -Infinity,
    drawingMotion = false
  let priorDomain = ''
  let click: { position: WorldPosition; at: number } | null = null
  let waitingForTerrain = false
  let frameCount = 0,
    artworkRevision = 0,
    lightingFrameRate = 0,
    peerKey: string | undefined
  const timings: number[] = []
  const coverage: {
    at: number
    x: number
    y: number
    width: number
    height: number
    tile: number
    painted: string[]
  }[] = []
  let hitTargets: ReturnType<ReturnType<typeof createNewEngineTravelScene>['present']>['hits'] = []
  const peers = new WorldPlayerMotion(initial, clockAt, camera)
  const npcs = new WorldPlayerMotion(npcRoutes(initial), clockAt, camera)
  const sourceImages = new Map<string, HTMLImageElement>()
  const portraits = new Map<string, HTMLImageElement>()
  const fallback = createNewEngineSectorMap(plane)
  let terrain: Awaited<ReturnType<typeof createTravelTerrainStage>> | undefined
  let ground: TravelGroundPainter = fallback
  const releaseTerrain = () => {
    terrain?.dispose()
    terrain = undefined
    ground = fallback
    canvas.dataset.worldFrameOutput = 'canvas'
    canvas.dataset.worldTerrainRenderer = 'new-engine-travel-canvas'
    invalidate()
  }

  function image(cache: Map<string, HTMLImageElement>, url: string, max: number) {
    const current = cache.get(url)
    if (current) {
      if (cache === portraits) {
        cache.delete(url)
        cache.set(url, current)
      }
      return current.complete && current.naturalWidth ? current : null
    }
    const next = new Image()
    if (cache.size >= max) {
      const oldest = cache.keys().next().value
      if (oldest) {
        cache.get(oldest)!.onload = null
        cache.delete(oldest)
      }
    }
    cache.set(url, next)
    next.decoding = 'async'
    next.onload = () => {
      artworkRevision++
      invalidate()
    }
    next.onerror = invalidate
    next.src = url
    return null
  }

  const art = (key: string, version: string) =>
    image(sourceImages, worldMapArtSource(`${key}-${version}.webp`), 100) ?? undefined
  const avatar = (url: string | null) => (url ? image(portraits, url, portraitLimit) : null)
  const painting = createNewEngineTravelScene(
    canvas,
    ctx,
    plane,
    indexFeaturePlacements,
    art,
    avatar,
    avatar,
    (id) => art('ferry-travel-hull', ferryVesselVersion(id)),
    () => ground,
  )
  canvas.dataset.worldMapScene = 'retained-travel'
  canvas.dataset.retainedGround = 'true'
  canvas.dataset.worldFrameOutput = 'canvas'
  canvas.dataset.worldTerrainRenderer = 'new-engine-travel-canvas'
  const screen = (point: MapPoint) => projectMapPoint(point, camera, pan, tile, width, height)
  type Projection = {
    at: number
    camera: MapPoint
    pan: MapPoint
    tile: number
    width: number
    height: number
  }
  const painted: Projection[] = []

  const viewportAddress = (
    point: MapPoint,
    allowChart: boolean,
    cameraX = camera.x,
  ): WorldPosition | null => {
    const current = byId.get(view.position.sectorId)
    if (!current) return null
    const domain = mapSceneDomain(current)
    // On private scenes a separate map may reuse the same coordinates. Pick
    // only terrain in this scene, and keep the server-issued discovery mask.
    for (const sector of sectors) {
      if (mapSceneDomain(sector) !== domain) continue
      const base = sectorMapOrigin(sector, cameraX)
      const x = Math.floor(point.x - base.x),
        y = Math.floor(point.y - base.y)
      if (x < 0 || y < 0 || x >= GRID_WIDTH || y >= GRID_HEIGHT) continue
      const cell = sector.cells.find((entry) => entry.x === x && entry.y === y)
      if (cell) {
        const known =
          domain === 'atlas' ||
          isLocalVoidWalk(current.id, sector.id) ||
          view.sectors.some(
            ({ id, cells }) =>
              id === sector.id && cells.some((c) => c.x === x && c.y === y && c.walkable),
          )
        return cell.walkable && known ? { sectorId: sector.id, x, y } : null
      }
      if (domain !== 'atlas') return null
    }
    if (!allowChart || domain !== 'atlas') return null
    const column = Math.floor(point.x / GRID_WIDTH),
      row = Math.floor(point.y / GRID_HEIGHT)
    const x = Math.floor(point.x - column * GRID_WIDTH),
      y = Math.floor(point.y - row * GRID_HEIGHT)
    const chart = atlas.get(`${wrapAtlasColumn(column)}:${row}`)
    const index = y * GRID_WIDTH + x
    const kind = chart?.waterTiles?.[index]
    return chart && chart.oceanTiles?.[index] !== '~' && kind !== 'l' && !isWaterTerrain(kind)
      ? { sectorId: chart.id, x, y }
      : null
  }

  function walk(...args: Parameters<WorldWalk>) {
    pan = viewportOrigin
    select(...args)
    invalidate()
  }

  const keyboard = createWorldMapKeyboard({
    canvas,
    motion,
    getView: () => view,
    pick: viewportAddress,
    isPaused: () => paused,
    select: walk,
    onStop,
    onHeldMovementChange,
    requestDraw: invalidate,
  })
  let tap: { position: WorldPosition | null; player?: (typeof hitTargets)[number] } | undefined
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0) return
      const rect = canvas.getBoundingClientRect()
      const x = event.clientX - rect.left,
        y = event.clientY - rect.top
      const frame = painted.findLast(({ at }) => at <= event.timeStamp) ?? painted.at(-1)
      if (!frame) return
      const point = unprojectMapPoint(
        { x, y },
        frame.camera,
        frame.pan,
        frame.tile,
        frame.width,
        frame.height,
      )
      tap = {
        position: viewportAddress(point, true, frame.camera.x),
        player: hitTargets.find(
          (hit) =>
            !hit.self &&
            Math.abs(hit.x - x) <= hit.halfWidth &&
            Math.hypot(hit.x - x, hit.y - y) < hit.radius,
        ),
      }
    },
    listening,
  )
  createMapControls(
    {
      canvas,
      renderer: {
        get width() {
          return width
        },
        get height() {
          return height
        },
      },
      listen(type, listener, options) {
        canvas.addEventListener(
          type,
          (event) => {
            listener(event)
            if (options?.invalidate !== false) invalidate()
          },
          listening,
        )
      },
      invalidate,
    },
    {
      enabled: () => !paused && width > 0 && height > 0,
      tap() {
        if (!tap) return
        const selected = tap
        tap = undefined
        if (selected.player?.id === `npc:${FERRY_CONVERSATION_ID}`) selectFerryman()
        else if (selected.player) selectPlayer(selected.player.id)
        else if (selected.position) {
          keyboard.release(false)
          if (!view.movementBlocked && !view.battleSessionId)
            click = { position: selected.position, at: performance.now() }
          walk(selected.position)
        }
      },
      pan(dx, dy) {
        pan = { x: pan.x - dx / (tile * MAP_X), y: pan.y - dy / (tile * MAP_Y) }
        invalidate()
      },
      zoom(factor) {
        if (zoomLocked) return
        const next = clampWorldZoom(Math.round(zoom * factor * 100) / 100)
        if (next === zoom) return
        zoom = next
        updateTile()
        onZoom(zoom)
        invalidate()
      },
    },
  )

  const nameplateLayout = createNameplateLayout()

  function draw(rafAt: number) {
    if (!ctx || !identity || lifetime.signal.aborted || paused || !width || !height) return
    const current = byId.get(view.position.sectorId)
    if (!current || document.visibilityState !== 'visible') {
      stopFrames()
      return
    }
    const now = performance.now()
    const sample = motion.sample(now)
    const domain = mapSceneDomain(current)
    if (sample.position.sectorId.startsWith('ferry:')) return
    if (priorDomain !== domain) {
      priorDomain = domain
      camera = sample.point
      pan = viewportOrigin
      painted.length = 0
    }
    const remoteMoving = peers.moving(now) || npcs.moving(now)
    const cameraMoving = sample.point.x !== camera.x || sample.point.y !== camera.y
    const moving = sample.moving || remoteMoving || cameraMoving
    const fps =
      moving || waitingForTerrain
        ? MAX_FRAME_RATE
        : !animate || media.matches
          ? STILL_FRAME_RATE
          : Math.max(AMBIENT_FRAME_RATE, lightingFrameRate)
    if (!needsFrame && moving === drawingMotion && rafAt - lastPaint < frames.minimumInterval(fps))
      return
    const started = performance.now()
    const elapsed = Math.min(64, now - lastFrame || 16)
    const follow = 1 - Math.exp(-elapsed / (sample.moving ? 90 : 54))
    camera = {
      x: camera.x + (sample.point.x - camera.x) * follow,
      y: camera.y + (sample.point.y - camera.y) * follow,
    }
    if (Math.hypot(sample.point.x - camera.x, sample.point.y - camera.y) * tile < 0.33)
      camera = sample.point
    lastFrame = now
    lastPaint = rafAt
    drawingMotion = moving
    needsFrame = false
    if (click && now - click.at >= 450) click = null
    const actors: SceneActor[] = []
    const nearby: string[] = []
    for (const player of view.players) {
      const point = peers.sample(player.characterId, now, camera)
      if (!point) continue
      const p = screen(point)
      if (p.x > -21 && p.x < width + 21 && p.y > -4 && p.y < height + 38)
        nearby.push(player.characterId)
      if (p.x > -42 && p.x < width + 42 && p.y > -60 && p.y < height + 90)
        actors.push({ id: player.characterId, point, name: player.name, image: player.imageUrl })
    }
    const nextPeerKey = JSON.stringify(nearby.sort())
    if (peerKey !== nextPeerKey) {
      peerKey = nextPeerKey
      onVisiblePlayers(nearby)
    }
    for (const npc of view.npcs ?? []) {
      if (!byId.has(npc.position.sectorId)) continue
      actors.push({
        id: `npc:${npc.id}`,
        name: npc.name,
        image: npc.motionImageUrl ?? npc.imageUrl,
        spriteUrl: npc.spriteUrl,
        npc: true,
        point: npcs.sample(npc.id, now, camera) ?? mapPoint(npc.position, view.sectors, camera),
      })
    }
    actors.push({
      id: view.characterId,
      name: canvas.dataset.characterName || 'Traveller',
      image: canvas.dataset.portrait || null,
      point: sample.point,
      self: true,
    })
    const { stacks, useIdentitySurface } = layoutTravelActors(actors)
    const localRatio = useIdentitySurface ? identityRatio : ratio
    identityCanvas.style.visibility = useIdentitySurface ? '' : 'hidden'
    if (useIdentitySurface) {
      const p = screen(sample.point)
      const compact =
        height >= 420 &&
        tile <= 96 &&
        Math.abs(p.x - width / 2) < 32 &&
        Math.abs(p.y - height / 2) < 32
      const w = Math.round(Math.min(compact ? 344 : width, width) * identityRatio)
      const h = Math.round(Math.min(compact ? 264 : height, height) * identityRatio)
      const left = Math.round((width * identityRatio - w) / 2),
        top = Math.round((height * identityRatio - h) / 2)
      if (identityCanvas.width !== w || identityCanvas.height !== h) {
        identityCanvas.width = w
        identityCanvas.height = h
        identityCanvas.style.width = `${w / identityRatio}px`
        identityCanvas.style.height = `${h / identityRatio}px`
      }
      identityCanvas.style.transform = `translate(${left / identityRatio}px, ${top / identityRatio}px)`
      identity.setTransform(1, 0, 0, 1, 0, 0)
      identity.clearRect(0, 0, w, h)
      identity.setTransform(identityRatio, 0, 0, identityRatio, -left, -top)
    }
    const cameraX = camera.x + pan.x
    const cameraY = camera.y + pan.y
    Object.assign(canvas.dataset, {
      frameNow: String(now),
      frameStarted: String(started),
      cameraX: String(cameraX),
      cameraY: String(cameraY),
      travellerX: String(sample.point.x),
      travellerY: String(sample.point.y),
      tileSize: String(tile),
      mapScaleX: String(MAP_X),
      mapScaleY: String(MAP_Y),
    })
    const frame = {
      identity: {
        context: useIdentitySurface ? identity : ctx,
        ratio: localRatio,
        nameplate(context: CanvasRenderingContext2D, name: string, point: MapPoint) {
          const { metric, bounds, fontSize } = nameplateLayout(
            context,
            name,
            point,
            tile / 64,
            localRatio,
          )
          paintMapLabel(context, metric.label, bounds, fontSize, 'self', localRatio)
        },
      },
      current,
      view,
      sectors,
      atlas,
      width,
      height,
      tile,
      ratio,
      now,
      artRevision: artworkRevision,
      screen,
      camera,
      sample,
      nextLanding: motion.nextLanding(now),
      stacks,
      showLocationLabels,
      animate,
      reduced: media.matches,
      quality,
      clicked: click,
      moving,
      serverNow: view.serverNow + Math.max(0, now - clockAt),
      terrainClock: animate && !media.matches ? (now % 1_000_000) / 1000 : 0,
    }
    let result: ReturnType<typeof painting.present>
    try {
      result = painting.present(frame)
    } catch (error) {
      if (!terrain) throw error
      console.warn('Travel terrain submission failed.', error)
      releaseTerrain()
      result = painting.present(frame)
    }
    keyboard.record(sample, now)
    hitTargets = result.hits
    waitingForTerrain = result.terrain.waiting
    lightingFrameRate = result.clipFrameRate
    const ended = performance.now()
    painted.push({ at: ended, camera, pan, tile, width, height })
    if (painted.length > 64) painted.shift()
    timings.push(ended - started)
    if (timings.length > 120) timings.shift()
    frameCount++
    Object.assign(canvas.dataset, {
      worldSectorArt: result.terrain.textured ? 'ready' : 'loading',
      mapQuality: quality,
      precipitation: result.precipitation,
      precipitationParticles: String(result.particles),
      visiblePlayers: String(view.players.length + 1),
      visibleScenery: String(result.sceneryCount),
      detailedScenery: '0',
      embodiedActors: String(result.embodied),
    })
    if (canvas.dataset.renderDiagnostics || frameCount === 1 || frameCount % 60 === 0)
      canvas.dataset.renderFrames = String(frameCount)
    if (frameCount === 1 || frameCount % 60 === 0) {
      canvas.dataset.frameP95 = String(
        Math.round(timings.toSorted((a, b) => a - b)[Math.floor(timings.length * 0.95)] ?? 0),
      )
      canvas.dataset.cachedSectors = String(result.terrain.chunks)
      canvas.dataset.cachedPixels = String(result.terrain.pixels)
    }
    if (canvas.dataset.renderDiagnostics === 'timing') {
      canvas.dataset.renderTiming = JSON.stringify({
        ...result.timing,
        frameAt: now,
        rafAt,
        startedAt: started,
        completedAt: ended,
        callbackDelayMs: started - rafAt,
        groundBuilds: result.terrain.builds,
        groundBuildMs: result.terrain.buildMs,
        sectorRastersPainted: result.terrain.painted,
        sectorRastersRetained: result.terrain.chunks,
      })
    }
    if (
      canvas.dataset.testGroundCoverage !== undefined ||
      canvas.dataset.renderDiagnostics === 'timing'
    ) {
      const ids = [...result.terrain.paintedSectors]
      canvas.dataset.paintedGroundIds = JSON.stringify(ids)
      if (
        !canvas.dataset.testGroundCoverageStopped &&
        canvas.dataset.testGroundCoverage !== undefined
      ) {
        if (canvas.dataset.testGroundCoverage === '[]') coverage.length = 0
        coverage.push({ at: now, x: cameraX, y: cameraY, width, height, tile, painted: ids })
        if (coverage.length > 1200) coverage.shift()
        canvas.dataset.testGroundCoverage = JSON.stringify(coverage)
      }
    }
    if (
      !moving &&
      !click &&
      !result.terrain.waiting &&
      !result.animated &&
      !needsFrame &&
      !canvas.dataset.renderDiagnostics
    )
      stopFrames()
  }

  function invalidate() {
    needsFrame = true
    if (lifetime.signal.aborted || paused || contextLost || document.visibilityState !== 'visible')
      return
    unsubscribe ??= frames.subscribe(draw)
  }

  function stopFrames() {
    unsubscribe?.()
    unsubscribe = undefined
  }

  function updateTile() {
    tile = (width < 600 ? 48 : 64) * zoom
  }

  function fit() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (w <= 0 || h <= 0) return
    const nextRatio = Math.min(window.devicePixelRatio || 1, 1, Math.sqrt(stagePixels / (w * h)))
    const nextIdentity = window.devicePixelRatio || 1
    if (w === width && h === height && ratio === nextRatio && identityRatio === nextIdentity) return
    width = w
    height = h
    ratio = nextRatio
    identityRatio = nextIdentity
    canvas.width = Math.max(1, Math.round(w * ratio))
    canvas.height = Math.max(1, Math.round(h * ratio))
    updateTile()
    invalidate()
  }

  const observer = new ResizeObserver(fit)
  observer.observe(canvas)
  const diagnostics = new MutationObserver(invalidate)
  diagnostics.observe(canvas, {
    attributeFilter: ['data-render-diagnostics'],
  })
  const unsubscribeMotion = motion.subscribeVisual(invalidate)
  canvas.addEventListener(
    'contextlost',
    () => {
      contextLost = true
      painted.length = 0
      stopFrames()
    },
    listening,
  )
  canvas.addEventListener(
    'contextrestored',
    () => {
      contextLost = false
      invalidate()
    },
    listening,
  )
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.visibilityState !== 'visible') {
        keyboard.release()
        motion.suspend(performance.now())
        stopFrames()
      } else {
        motion.resume(performance.now())
        invalidate()
      }
    },
    listening,
  )
  media.addEventListener('change', invalidate, listening)
  fit()
  const warmTerrain = requestAnimationFrame(() => {
    void import('./terrain-stage')
      .then(({ createTravelTerrainStage }) => {
        if (lifetime.signal.aborted) return
        return createTravelTerrainStage(plane, lifetime.signal, releaseTerrain, allowSoftwareWebGL)
      })
      .then((ready) => {
        if (!ready) return
        if (lifetime.signal.aborted) {
          ready.dispose()
          return
        }
        terrain = ready
        let visible = false
        ground = {
          clear: ready.clear,
          present(frame) {
            const next = ready.present(frame)
            if (visible) return next
            if (next.waiting) return { ...fallback.present(frame), waiting: true }
            fallback.clear()
            ready.show()
            visible = true
            canvas.dataset.worldFrameOutput = 'layered'
            canvas.dataset.worldTerrainRenderer = 'new-engine-travel-webgl'
            return next
          },
        }
        invalidate()
      })
      .catch((error: unknown) => {
        if (allowSoftwareWebGL && !lifetime.signal.aborted)
          console.warn('Travel terrain could not initialize.', error)
      })
  })

  return {
    setShifterDirection: keyboard.setShifterDirection,
    update(next: WorldView) {
      next = retainWorldSceneReferences(view, next)
      const terrainSnapshot = worldRenderTerrain(next, sectors)
      if (terrainSnapshot !== sectors) {
        sectors = terrainSnapshot
        byId = new Map(sectors.map((sector: WorldSectorView) => [sector.id, sector]))
      }
      if (next.atlas !== view.atlas) atlas = chartIndex(next.atlas)
      if (next.serverNow !== view.serverNow) clockAt = performance.now()
      view = next
      const now = performance.now()
      peers.update(next, now, camera)
      npcs.update(npcRoutes(next), now, camera)
      invalidate()
    },
    settings(next: Settings) {
      animate = next.animate
      quality = next.quality ?? DEFAULT_MAP_QUALITY
      paused = next.paused ?? false
      zoomLocked = next.zoomLocked ?? false
      showLocationLabels = next.showLocationLabels ?? true
      zoom = next.zoom
      updateTile()
      if (paused) {
        keyboard.release()
        stopFrames()
      } else invalidate()
    },
    dispose() {
      if (lifetime.signal.aborted) return
      lifetime.abort()
      delete canvas.dataset.worldMapScene
      cancelAnimationFrame(warmTerrain)
      keyboard.dispose()
      unsubscribeMotion()
      stopFrames()
      observer.disconnect()
      diagnostics.disconnect()
      peers.dispose()
      npcs.dispose()
      terrain?.dispose()
      painting.clear()
      fallback.clear()
      for (const cache of [sourceImages, portraits]) {
        for (const image of cache.values()) image.onload = image.onerror = null
        cache.clear()
      }
    },
  }
}
