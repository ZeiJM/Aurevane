import {
  APPEARANCE_FRAME,
  appearanceManifestFromImageUrl,
  appearanceMotionFrameIndex,
  type AppearanceFacing,
} from '@/appearance/appearance-manifest'
import { isWorldDiagonalFacing } from '@/appearance/appearance-world-motion-layout'
import { ARCHIPELAGO_BRIDGES } from '@/world/archipelago-bridges'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { isFerryTerminalLandmark, projectIsolaVessel } from '@/world/ferry'
import { hashString } from '@/world/terrain-gen'
import { sectorMapOrigin, wrapAtlasColumn, wrappedMapX } from '@/world/topology'
import type {
  WorldAtlasCell,
  WorldLandmark,
  WorldPosition,
  WorldSectorView,
  WorldView,
} from '@/world/types'
import { createNewEngineSectorMap } from './new-engine-sector-map'
import { boundsOverlap } from './new-engine-travel-bounds'
import { createMapActorFrames } from './map-actor-frames'
import {
  authoredWorldWalkFacing,
  authoredWorldWalkFrame,
  worldWalkFrame,
  worldWalkPhase,
} from './map-actor-walk'
import { paintArchipelagoBridge } from './map-archipelago-bridge'
import { worldCanvasImage, type WorldMapImage } from './map-art-source'
import { paintNorthUpBridge } from './map-bridge-deck'
import { worldLightProfile } from './map-daylight'
import { paintTravelingFerry, SAILING_FERRY_WIDTH_TILES } from './map-ferry-deck'
import {
  ferryMooringApproach,
  ferryPierPlacement,
  ferryPierScreenBounds,
  keepFerryHullClear,
  paintFerryPier,
} from './map-ferry-pier'
import { grandDiscoveryPlacements } from './map-grand-discoveries'
import { indexMountainPlacements } from './map-mountains'
import { MAP_X, MAP_Y, mapWalkFacing } from './map-projection'
import { mapQualityBudgets, type MapQuality } from './map-quality'
import {
  regionalBuildingIndex,
  WORLD_STRUCTURE_ASPECT,
  WORLD_STRUCTURE_FLOOR,
} from './map-regional-art'
import { mapSceneDomain } from './map-scene-domain'
import { crownWallArt, crownWallSegments, townArchitectureArt } from './map-town-architecture'
import { mainlandTreeIndex, vegetationPose } from './map-vegetation'
import { isWaterTerrain } from './map-water'
import { paintPrecipitation, precipitationKind, worldWindTarget } from './map-weather'
import { mapPoint, type MapPoint, type WorldMotion } from './world-motion'

// Travel timing reference for the new engine at 4c4d923.
const MAX_FRAME_RATE = 60
const AMBIENT_FRAME_RATE = 30
const STILL_FRAME_RATE = 1

export const newEngineTravelFrameRate = (state: {
  isFrozen: boolean
  isMoving: boolean
  clipFrameRate: number
}) =>
  state.isFrozen
    ? STILL_FRAME_RATE
    : state.isMoving
      ? MAX_FRAME_RATE
      : Math.max(AMBIENT_FRAME_RATE, state.clipFrameRate)

type Asset = (key: string, version: string) => WorldMapImage | undefined

type SceneActor = {
  id: string
  name: string
  image: string | null
  spriteUrl?: string
  point: MapPoint
  self?: boolean
  npc?: boolean
}

type Sprite = MapPoint & {
  sheet: string
  version: string
  index?: number
  columns?: number
  rows?: number
  width: number
  height?: number
  anchorX?: number
  anchorY?: number
}

type SceneFrame = {
  view: WorldView
  sectors: readonly WorldSectorView[]
  current: WorldSectorView
  atlas: ReadonlyMap<string, WorldAtlasCell>
  now: number
  serverNow: number
  width: number
  height: number
  tile: number
  ratio: number
  artRevision: number
  camera: MapPoint
  screen: (point: MapPoint) => MapPoint
  sample: ReturnType<WorldMotion['sample']>
  nextLanding: WorldPosition
  actors: SceneActor[]
  showLocationLabels: boolean
  animate: boolean
  reduced: boolean
  quality: MapQuality
  clicked: { position: WorldPosition; at: number } | null
  moving: boolean
}

const landmarkArt: Partial<Record<WorldLandmark['kind'], number>> = {
  bridge: 2,
  ruin: 3,
  shrine: 4,
  camp: 5,
  spring: 6,
  waystone: 7,
  anchor: 3,
  hamlet: 0,
  grove: 6,
}

function scenery(sector: WorldSectorView): Sprite[] {
  const ordered: Sprite[] = []
  for (const cell of sector.cells) {
    if (cell.terrain === '#') {
      ordered.push({
        x: cell.x + 0.5,
        y: cell.y + 0.58,
        sheet: 'rounded-outcrops',
        version: 'v01',
        index: hashString(`${sector.id}:${cell.x}:${cell.y}`) % 8,
        columns: 4,
        rows: 2,
        width: 1.34,
        anchorY: 0.9,
      })
    }
    if (cell.terrain !== 't') continue
    const pose = vegetationPose(sector.id, cell.x, cell.y, false, Boolean(sector.warpedTheme))
    ordered.push({
      x: cell.x + 0.5 + pose.x,
      y: cell.y + 0.75 + pose.y,
      sheet: 'living-trees',
      version: 'v03',
      columns: 4,
      rows: 2,
      index: mainlandTreeIndex(sector.regionId, cell.x, cell.y) ?? 0,
      width: 1.5 * pose.scale,
      height: 2 * pose.scale,
      anchorY: 0.95,
    })
  }
  for (const building of sector.buildings ?? []) {
    const wall = crownWallArt(building)
    if (wall) {
      for (const segment of crownWallSegments(building))
        ordered.push({
          x: segment.x,
          y: segment.y,
          sheet: wall.sheet,
          version: 'v02',
          index: wall.index,
          columns: wall.columns,
          rows: wall.rows,
          width: segment.axis === 'x' ? segment.length * MAP_X : 0.3,
          height: segment.axis === 'y' ? segment.length * MAP_Y + 0.65 : 0.85,
          anchorY: segment.axis === 'x' ? 0.87 : 0.58,
        })
      continue
    }
    const { x, y, width, height, propIndex, artIndex } = building
    const base = { x: x + width / 2, y: y + height, width: (width + height) * 0.8 }
    const architecture = townArchitectureArt(sector, building)
    const regional = regionalBuildingIndex(sector, building)
    if (architecture) {
      ordered.push({
        ...base,
        ...architecture,
        version: 'v02',
        height: base.width * architecture.aspect,
      })
    } else if (regional !== undefined) {
      ordered.push({
        ...base,
        sheet: 'regional-settlements',
        version: 'v02',
        index: regional,
        columns: 4,
        rows: 2,
        height: base.width * WORLD_STRUCTURE_ASPECT,
        anchorY: WORLD_STRUCTURE_FLOOR,
      })
    } else if (propIndex !== undefined || artIndex >= 0) {
      ordered.push({
        ...base,
        sheet: propIndex === undefined ? 'buildings' : 'props',
        version: 'v03',
        index: propIndex ?? artIndex,
        columns: 3,
        rows: 3,
        anchorY: 0.95,
      })
    }
  }
  for (const landmark of sector.landmarks) {
    const { x, y, sceneryIndex, warpedArt } = landmark
    const point = { x: x + 0.5, y: y + 0.63 }
    if (isFerryTerminalLandmark(landmark.id)) {
      const side = sector.ferryDock?.shoreSide
      const [sheet, version] = landmark.id.startsWith('isola-port:')
        ? ['isola-ferry-terminal', 'v03']
        : sector.warpedTheme
          ? ['ferry-void-terminal', 'v01']
          : ['ferry-terminal', 'v04']
      ordered.push({
        x: point.x + (side === 'west' ? 0.76 : side === 'east' ? -0.76 : 0),
        y: point.y + (side === 'north' ? 0.61 : -0.49),
        sheet: sheet!,
        version: version!,
        width: 2.65,
        anchorY: 0.95,
      })
    } else if (sceneryIndex === 4) {
      const lava = sector.cells.some(({ terrain }) => terrain === 'l')
      ordered.push({
        ...point,
        sheet: lava ? 'lavafalls' : 'waterfalls',
        version: 'v02',
        index: 0,
        columns: lava ? 2 : 3,
        rows: 1,
        width: 2.65,
        anchorY: 0.9,
      })
    } else if (warpedArt !== undefined) {
      ordered.push({
        ...point,
        sheet: warpedArt < 6 ? 'warped-landmarks' : 'warped-refuges',
        version: 'v02',
        index: warpedArt % 6,
        columns: 3,
        rows: 2,
        width: 2.6,
        height: 2.6 * WORLD_STRUCTURE_ASPECT,
        anchorY: WORLD_STRUCTURE_FLOOR,
      })
    } else {
      const index = sceneryIndex ?? landmarkArt[landmark.kind]
      if (index === undefined) continue
      ordered.push({
        ...point,
        sheet: sceneryIndex === undefined ? 'props' : 'painterly-landmarks',
        version: sceneryIndex === undefined ? 'v03' : 'v01',
        index,
        columns: sceneryIndex === undefined ? 3 : 4,
        rows: sceneryIndex === undefined ? 3 : 2,
        width: landmark.kind === 'bridge' ? 2.7 : 2.1,
        anchorY: 0.85,
      })
    }
  }
  return ordered
}

function paintSprite(
  ctx: CanvasRenderingContext2D,
  art: Asset,
  item: Sprite,
  point: MapPoint,
  tile: number,
  width: number,
  height: number,
) {
  const w = item.width * tile
  const x = point.x - w * (item.anchorX ?? 0.5)
  if (x > width || x + w < 0 || point.y > height + 2 * w || point.y < -w) return
  const image = art(item.sheet, item.version)
  if (!image?.naturalWidth) return
  const columns = item.columns ?? 1
  const rows = item.rows ?? 1
  const index = item.index ?? 0
  const sw = image.naturalWidth / columns
  const sh = image.naturalHeight / rows
  const h = item.height === undefined ? (w * sh) / sw : item.height * tile
  ctx.drawImage(
    worldCanvasImage(image),
    (index % columns) * sw,
    Math.floor(index / columns) * sh,
    sw,
    sh,
    x,
    point.y - h * (item.anchorY ?? 1),
    w,
    h,
  )
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string) {
  ctx.font = '600 11px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const width = Math.min(160, ctx.measureText(text).width + 12)
  ctx.fillStyle = '#14242de8'
  ctx.strokeStyle = '#bda67caa'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.rect(x - width / 2, y - 8, width, 16)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = color
  ctx.fillText(text, x, y, width - 9)
}

type ActorPose = {
  point: MapPoint
  facing: AppearanceFacing
  authoredFacing: ReturnType<typeof authoredWorldWalkFacing>
  phase: number | null
}

/** The new engine travel scene follows the upstream travel.ts at 4c4d923. Terrain owns retained
 * sector lifetimes, scenery is culled, actors are composed last, and each scene
 * frame consumes a read-only World snapshot and the authoritative motion clock. */
export function createNewEngineTravelScene(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  plane: HTMLDivElement,
  art: Asset,
  portrait: (src: string | null) => HTMLImageElement | null,
  localAtlas: (src: string) => WorldMapImage | null,
  vesselArt: (id: string) => HTMLImageElement | undefined,
) {
  const ground = createNewEngineSectorMap(plane)
  const terrainArt = new WeakMap<WorldSectorView, Sprite[]>()
  const actorFrames = createMapActorFrames()
  const sceneryLayer = document.createElement('canvas')
  const lightLayer = document.createElement('div')
  lightLayer.dataset.worldLightLayer = ''
  const margin = 132
  Object.assign(sceneryLayer.style, { position: 'absolute', left: '0', top: '0' })
  Object.assign(lightLayer.style, { position: 'absolute', inset: '0' })
  let mounted = false
  let paintedLight = ''
  let sceneryFrame: {
    anchor: MapPoint
    camera: MapPoint
    width: number
    height: number
    ratio: number
    tile: number
    sectors: SceneFrame['sectors']
    proof: WorldView['publicGrandDiscoveries']
    revision: number
    domain: string
    count: number
  } | null = null
  const manifests = new Map<string, ReturnType<typeof appearanceManifestFromImageUrl>>()
  let actorPoses = new Map<string, ActorPose>()
  let sceneSources: readonly WorldSectorView[] | undefined
  let sceneDomain = ''
  let terrainIndex = new Map<string, WorldSectorView>()
  let mountains: ReturnType<typeof indexMountainPlacements> = []
  let discoveries: ReturnType<typeof grandDiscoveryPlacements> = []
  let discoveryProof: WorldView['publicGrandDiscoveries']
  let discoveriesDirty = true
  const address = (column: number, row: number) => `${column}:${row}`

  function manifestFor(image: string | null) {
    if (!image) return null
    if (!manifests.has(image)) {
      if (manifests.size === 128) manifests.delete(manifests.keys().next().value!)
      manifests.set(image, appearanceManifestFromImageUrl(image))
    }
    return manifests.get(image) ?? null
  }

  function paintActors(frame: SceneFrame) {
    const { actors, screen, tile, ratio, sample, nextLanding, view } = frame
    const nextPoses = new Map<string, ActorPose>()
    const hits: {
      id: string
      self: boolean
      x: number
      y: number
      radius: number
      halfWidth: number
    }[] = []
    const scale = Math.max(0.44, tile / 64)
    const radius = Math.max(9, 16 * scale)
    const stacks = new Map<string, { actor: SceneActor; peers: number }>()
    for (const actor of actors) {
      const key = actor.npc ? actor.id : `${actor.point.x}:${actor.point.y}`
      const current = stacks.get(key)
      if (current) {
        if (actor.self) current.actor = actor
        current.peers++
      } else stacks.set(key, { actor, peers: 1 })
    }
    let embodied = 0
    for (const { actor, peers } of [...stacks.values()].sort(
      (a, b) => a.actor.point.y - b.actor.point.y,
    )) {
      const position = screen(actor.point)
      const point = {
        x: Math.round(position.x * ratio) / ratio,
        y: Math.round(position.y * ratio) / ratio,
      }
      if (
        point.x < -40 ||
        point.y < -40 ||
        point.x > frame.width + 40 ||
        point.y > frame.height + 90
      )
        continue
      const previous = actorPoses.get(actor.id)
      const dx = previous ? wrappedMapX(actor.point.x, previous.point.x) - previous.point.x : 0
      const dy = previous ? actor.point.y - previous.point.y : 0
      const heading =
        actor.self && sample.moving ? mapPoint(nextLanding, view.sectors, actor.point) : null
      const from = heading ? mapPoint(sample.position, view.sectors, actor.point) : null
      const hx =
        heading && from && (heading.x !== from.x || heading.y !== from.y) ? heading.x - from.x : dx
      const hy =
        heading && from && (heading.x !== from.x || heading.y !== from.y) ? heading.y - from.y : dy
      const moving = Math.abs(dx) + Math.abs(dy) > 0.001
      const hasHeading = Math.abs(hx) + Math.abs(hy) > 0.001
      const facing = hasHeading ? mapWalkFacing(hx, hy) : (previous?.facing ?? 'south')
      const authoredFacing = hasHeading
        ? authoredWorldWalkFacing(hx, hy)
        : (previous?.authoredFacing ?? facing)
      const walking = actor.self ? sample.moving : moving
      const phase = !frame.reduced && walking ? worldWalkPhase(previous?.phase, dx, dy) : null
      nextPoses.set(actor.id, { point: actor.point, facing, authoredFacing, phase })
      const manifest = manifestFor(actor.image)
      let still = false
      let image: WorldMapImage | null = null
      let frameIndex = { column: 0, row: 0 }
      let frameScale = 1
      let displayedFacing = facing as ActorPose['authoredFacing']
      if (embodied < 24 && tile >= (actor.self || actor.npc ? 23 : 42)) {
        if (actor.spriteUrl) {
          image = portrait(actor.spriteUrl)
          still = true
        } else if (manifest) {
          const read = actor.self && manifest.blueprint.v === 7 ? localAtlas : portrait
          const diagonal =
            manifest.worldDiagonalMotionAtlas && isWorldDiagonalFacing(authoredFacing)
              ? read(manifest.worldDiagonalMotionAtlas)
              : null
          const walk = diagonal ?? read(manifest.worldMotionAtlas)
          image = walk ?? (manifest.blueprint.v < 7 ? portrait(manifest.motionAtlas) : null)
          if (walk && manifest.blueprint.v === 7) {
            frameScale = 2
            displayedFacing = diagonal ? authoredFacing : facing
            frameIndex = authoredWorldWalkFrame(displayedFacing, phase)
            if (actor.self && !frame.moving && manifest.worldDiagonalMotionAtlas)
              read(manifest.worldDiagonalMotionAtlas)
          } else if (image) {
            frameIndex = appearanceMotionFrameIndex(
              facing,
              phase === null ? 'idle' : 'walk',
              phase === null ? 0 : worldWalkFrame(phase),
            )
          }
        }
      }
      if (actor.self) canvas.dataset.travellerFacing = displayedFacing
      if (image) {
        const size = scale * (actor.self ? 1.53 : 1.36)
        actorFrames.draw(
          ctx,
          { atlas: image, ...frameIndex, still, frameScale },
          point.x - APPEARANCE_FRAME.anchorX * size,
          point.y - (frameScale === 2 ? 56.5 : APPEARANCE_FRAME.anchorY) * size,
          size,
          ratio,
          false,
          !frame.moving || Boolean(actor.self),
        )
        ctx.filter = 'none'
        embodied++
      } else {
        ctx.beginPath()
        ctx.arc(point.x, point.y - radius, radius, 0, Math.PI * 2)
        ctx.fillStyle = '#14242d'
        ctx.fill()
        ctx.strokeStyle = actor.self ? '#efcf8d' : '#b3c4be'
        ctx.lineWidth = 1
        ctx.stroke()
        const icon = portrait(manifest?.icon ?? actor.image)
        if (icon) {
          const size = Math.min(icon.naturalWidth, icon.naturalHeight)
          ctx.save()
          ctx.clip()
          ctx.drawImage(
            icon,
            (icon.naturalWidth - size) / 2,
            (icon.naturalHeight - size) / 2,
            size,
            size,
            point.x - radius,
            point.y - radius * 2,
            radius * 2,
            radius * 2,
          )
          ctx.restore()
        }
      }
      label(
        ctx,
        peers > 1 ? `${actor.name} +${peers - 1}` : actor.name,
        point.x,
        point.y + 12,
        actor.self ? '#ffe1a4' : '#eee4cf',
      )
      hits.push({
        id: actor.id,
        self: Boolean(actor.self),
        x: point.x,
        y: point.y - radius,
        radius: radius * 1.6,
        halfWidth: radius * 1.3,
      })
    }
    actorPoses = nextPoses
    return { embodied, hits }
  }

  function presentScenery(frame: SceneFrame, collect: () => Sprite[]) {
    const { width, height, ratio, tile, sectors, view, screen, camera, artRevision } = frame
    const cached = sceneryFrame
    const oldAnchor = cached ? screen(cached.camera) : null
    const offset =
      cached && oldAnchor
        ? { x: oldAnchor.x - cached.anchor.x, y: oldAnchor.y - cached.anchor.y }
        : { x: 0, y: 0 }
    if (
      !cached ||
      cached.tile !== tile ||
      cached.width !== width ||
      cached.height !== height ||
      cached.ratio !== ratio ||
      cached.sectors !== sectors ||
      cached.domain !== sceneDomain ||
      cached.proof !== view.publicGrandDiscoveries ||
      cached.revision !== artRevision ||
      Math.abs(offset.x) > margin * 0.75 ||
      Math.abs(offset.y) > margin * 0.75
    ) {
      const paintWidth = width + margin * 2
      const paintHeight = height + margin * 2
      const density = Math.min(ratio, Math.sqrt(550_000 / (paintWidth * paintHeight)))
      const w = Math.round(paintWidth * density)
      const h = Math.round(paintHeight * density)
      if (sceneryLayer.width !== w) sceneryLayer.width = w
      if (sceneryLayer.height !== h) sceneryLayer.height = h
      sceneryLayer.style.width = `${paintWidth}px`
      sceneryLayer.style.height = `${paintHeight}px`
      const target = sceneryLayer.getContext('2d')
      if (!target) return 0
      target.setTransform(density, 0, 0, density, 0, 0)
      target.clearRect(0, 0, paintWidth, paintHeight)
      target.imageSmoothingQuality = 'low'
      const artwork = collect()
      for (const item of artwork) {
        const point = screen(item)
        paintSprite(
          target,
          art,
          item,
          { x: point.x + margin, y: point.y + margin },
          tile,
          paintWidth,
          paintHeight,
        )
      }
      sceneryFrame = {
        anchor: screen(camera),
        camera: { ...camera },
        width,
        height,
        ratio,
        tile,
        sectors,
        proof: view.publicGrandDiscoveries,
        revision: artRevision,
        domain: sceneDomain,
        count: artwork.length,
      }
      sceneryLayer.style.transform = `translate3d(${-margin}px, ${-margin}px, 0)`
      return artwork.length
    }
    sceneryLayer.style.transform = `translate3d(${Math.round(offset.x - margin)}px, ${Math.round(offset.y - margin)}px, 0)`
    return cached.count
  }

  return {
    clear() {
      ground.clear()
      actorFrames.clear()
      sceneryLayer.remove()
      lightLayer.remove()
      sceneryLayer.width = sceneryLayer.height = 0
      sceneryFrame = null
      mounted = false
      actorPoses.clear()
    },
    present(frame: SceneFrame) {
      const started = performance.now()
      if (!mounted) {
        plane.after(sceneryLayer, lightLayer)
        mounted = true
      }
      const {
        view,
        sectors,
        current,
        atlas,
        now,
        serverNow,
        width,
        height,
        tile,
        ratio,
        screen,
        camera,
      } = frame
      const origin = (sector: WorldSectorView) => sectorMapOrigin(sector, camera.x)
      const domain = mapSceneDomain(current)
      const isAtlas = domain === 'atlas'
      if (sceneSources !== sectors || sceneDomain !== domain) {
        sceneSources = sectors
        sceneDomain = domain
        terrainIndex = new Map()
        for (const sector of sectors) {
          if (mapSceneDomain(sector) !== domain) continue
          const point = sectorMapOrigin(sector)
          terrainIndex.set(address(point.x / GRID_WIDTH, point.y / GRID_HEIGHT), sector)
        }
        mountains = indexMountainPlacements(
          [...terrainIndex.values()],
          view.geography === 'isola-archipelago-v1',
        )
        discoveriesDirty = true
      }
      if (isAtlas && (discoveriesDirty || discoveryProof !== view.publicGrandDiscoveries)) {
        discoveryProof = view.publicGrandDiscoveries
        discoveries = grandDiscoveryPlacements(sectors, discoveryProof, view.geography)
        discoveriesDirty = false
      }
      const terrain = ground.present({
        sectors,
        current,
        atlas,
        origin,
        screen,
        width,
        height,
        tile,
        landTexture: !frame.moving ? art('regional-ground', 'v07') : undefined,
      })
      const viewport = { minX: 0, maxX: width, minY: 0, maxY: height }
      const visible = [...terrainIndex.values()].filter((sector) => {
        const p = screen(origin(sector))
        return boundsOverlap(
          {
            minX: p.x,
            minY: p.y,
            maxX: p.x + GRID_WIDTH * MAP_X * tile,
            maxY: p.y + GRID_HEIGHT * MAP_Y * tile,
          },
          viewport,
          tile * 3,
        )
      })
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, width, height)
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'low'

      const piers = visible.flatMap((sector) => {
        const landmark = sector.landmarks.find(({ id }) => isFerryTerminalLandmark(id))
        if (!landmark) return []
        const point = origin(sector)
        const dock = { x: point.x + landmark.x + 0.5, y: point.y + landmark.y + 0.5 }
        const side = sector.ferryDock?.shoreSide ?? 'south'
        const pier = ferryPierPlacement(dock, side, ({ x, y }) => {
          const column = Math.floor(x / GRID_WIDTH)
          const row = Math.floor(y / GRID_HEIGHT)
          const key = address(isAtlas ? wrapAtlasColumn(column) : column, row)
          const neighbor = terrainIndex.get(key)
          const cx = Math.floor(x - column * GRID_WIDTH)
          const cy = Math.floor(y - row * GRID_HEIGHT)
          const index = cy * GRID_WIDTH + cx
          const terrain = neighbor?.cells[index]?.terrain ?? atlas.get(key)?.waterTiles?.[index]
          return terrain === undefined ? isAtlas : isWaterTerrain(terrain)
        })
        if (!pier) return []
        const planks = art('ferry-deck-planks', 'v03')
        paintFerryPier(
          ctx,
          pier,
          screen,
          tile,
          planks && !('bitmap' in planks) ? planks : undefined,
        )
        return [
          { dock, pier, side: pier.mooringSide, bounds: ferryPierScreenBounds(pier, screen, tile) },
        ]
      })
      let movingFerry = false
      if (isAtlas) {
        const vesselWidth = tile * SAILING_FERRY_WIDTH_TILES
        for (const lane of view.isolaFerryLanes ?? []) {
          const passage = projectIsolaVessel(lane, serverNow)
          if (!passage) continue
          const point = { x: wrappedMapX(passage.x, camera.x), y: passage.y }
          const p = screen(passage.berthing ? ferryMooringApproach(point, piers) : point)
          if (
            p.x < -vesselWidth ||
            p.x > width + vesselWidth ||
            p.y < -vesselWidth ||
            p.y > height + vesselWidth
          )
            continue
          const vessel = vesselArt(passage.trip)
          if (!vessel?.naturalWidth) continue
          const vesselHeight = (vesselWidth * vessel.naturalHeight) / vessel.naturalWidth
          const hull = keepFerryHullClear(
            p,
            vesselWidth,
            vesselHeight,
            passage.berthing ? piers : [],
            tile * 0.1,
          )
          paintTravelingFerry(
            ctx,
            vessel,
            { ...hull, width: vesselWidth, height: vesselHeight },
            passage.heading,
            { x: passage.heading.x * MAP_X, y: passage.heading.y * MAP_Y },
            passage.progress,
            frame.animate && !frame.reduced ? now : 0,
          )
          movingFerry = true
        }
      }
      if (isAtlas && view.geography === 'isola-archipelago-v1') {
        for (const bridge of ARCHIPELAGO_BRIDGES) {
          const project = ({ x, y }: MapPoint) =>
            screen({ x: wrappedMapX(x + 0.5, camera.x), y: y + 0.5 })
          const from = project(bridge.start)
          const to = project(bridge.end)
          if (
            !boundsOverlap(
              {
                minX: Math.min(from.x, to.x),
                minY: Math.min(from.y, to.y),
                maxX: Math.max(from.x, to.x),
                maxY: Math.max(from.y, to.y),
              },
              viewport,
              tile * 9,
            )
          )
            continue
          const artwork = art(bridge.id, 'v01')
          if (from.x !== to.x && artwork?.naturalWidth && !('bitmap' in artwork)) {
            paintArchipelagoBridge(ctx, artwork, from, to, tile, 0.26)
          } else {
            const half = (tile * (from.x === to.x ? MAP_X : MAP_Y)) / 2
            paintNorthUpBridge(ctx, from, to, half, half, tile, 'causeway')
          }
        }
      }
      const terrainEnded = performance.now()
      const sceneryCount = presentScenery(frame, () => {
        const placed: Sprite[] = []
        for (const sector of visible) {
          let items = terrainArt.get(sector)
          if (!items) {
            items = scenery(sector)
            terrainArt.set(sector, items)
          }
          const base = origin(sector)
          for (const item of items) placed.push({ ...item, x: base.x + item.x, y: base.y + item.y })
        }
        for (const feature of mountains) {
          placed.push({
            x: feature.charted ? wrappedMapX(feature.x, camera.x) : feature.x,
            y: feature.y,
            sheet: 'mountains',
            version: 'v02',
            index: feature.index,
            columns: 4,
            rows: 3,
            width: feature.widthTiles,
            height: feature.heightTiles,
            anchorY: 0.94,
          })
        }
        if (isAtlas) {
          for (const site of discoveries)
            placed.push({
              x: wrappedMapX(site.worldx, camera.x),
              y: site.worldy,
              sheet: site.sheet,
              version: 'v02',
              index: site.index,
              columns: site.columns,
              rows: site.rows,
              width: site.widthTiles,
              height: site.heightTiles,
              anchorX: site.anchorX,
              anchorY: site.anchorY,
            })
        }
        placed.sort((a, b) => a.y - b.y)
        return placed
      })
      const sceneryEnded = performance.now()
      const { minuteOfDay, weather } = view.environment
      const light = worldLightProfile(minuteOfDay, weather)
      const shade = `rgba(14,25,54,${Math.min(0.52, light.nightAlpha + light.cloudAlpha).toFixed(3)})`
      if (paintedLight !== shade) {
        paintedLight = shade
        lightLayer.style.backgroundColor = shade
      }
      const precipitation = precipitationKind(weather, current.regionId)
      const particles =
        frame.animate && !frame.reduced && precipitation
          ? paintPrecipitation(
              ctx,
              width,
              height,
              now,
              weather,
              current.regionId,
              { speed: worldWindTarget(weather, current.regionId), offset: 0 },
              mapQualityBudgets[frame.quality].weather,
            )
          : 0
      const visibleNames: MapPoint[] = []
      if (frame.showLocationLabels) {
        for (const sector of visible) {
          const base = origin(sector)
          for (const place of sector.landmarks) {
            const p = screen({ x: base.x + place.x + 0.5, y: base.y + place.y + 0.5 })
            const y = p.y + (isFerryTerminalLandmark(place.id) ? -tile * 1.5 : 21)
            if (p.x < 24 || p.x > width - 24 || y < 12 || y > height - 12) continue
            if (
              visibleNames.some(
                (other) => Math.abs(other.x - p.x) < 120 && Math.abs(other.y - y) < 18,
              )
            )
              continue
            visibleNames.push({ x: p.x, y })
            label(ctx, place.name, p.x, y, '#e6d7b2')
          }
        }
      }
      if (frame.clicked) {
        const p = screen(mapPoint(frame.clicked.position, view.sectors, camera))
        const age = now - frame.clicked.at
        ctx.beginPath()
        ctx.ellipse(
          p.x,
          p.y,
          Math.min(12, tile * 0.28),
          Math.min(8, tile * 0.19),
          0,
          0,
          Math.PI * 2,
        )
        ctx.strokeStyle = `rgba(246,212,144,${Math.min(1, Math.max(0, (450 - age) / 250))})`
        ctx.lineWidth = 2
        ctx.stroke()
      }
      const atmosphereEnded = performance.now()
      const actors = paintActors(frame)
      return {
        ...actors,
        terrain,
        sceneryCount,
        timing: {
          terrainMs: terrainEnded - started,
          sceneryMs: sceneryEnded - terrainEnded,
          atmosphereMs: atmosphereEnded - sceneryEnded,
          identityMs: performance.now() - atmosphereEnded,
        },
        visible: visible.map(({ id }) => id),
        animated: frame.animate && !frame.reduced && (movingFerry || Boolean(precipitation)),
        precipitation: precipitation ?? 'none',
        particles,
      }
    },
  }
}
