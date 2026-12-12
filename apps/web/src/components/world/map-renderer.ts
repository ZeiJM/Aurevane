import { worldMapBitmapCache } from './map-bitmap-cache'
import { isWorldDiagonalFacing } from '@/appearance/appearance-world-motion-layout'
import { groundMaterialPreview } from './map-ground-preview'
import type { WorldWalkDirection } from '@/world/directional-walk'
import { colosseumDetailArt } from './map-colosseum-detail-art'
import {
  asterwakeOceanFringes,
  asterwakeShore,
  paintAsterwakeShore,
  paintIslandSurf,
} from './asterwake-shore'
import { createMapPortraitCrops } from './map-portrait-crops'
import { createMapActorFrames } from './map-actor-frames'
import {
  authoredWorldWalkFacing,
  authoredWorldWalkFrame,
  worldWalkFrame,
  worldWalkPhase,
} from './map-actor-walk'
import { createGroundProjectionCache } from './map-ground-projection'
import { drawGroundSurface } from './map-ground-surface'
import { createRetainedGround } from './map-retained-ground'
import { boundsOverlap } from './new-engine-travel-bounds'
import type { createNewEngineTravelTerrain } from './new-engine-travel-terrain'
import {
  createStaticRasterLayer,
  releaseStaticRaster,
  snapshotStaticRaster,
  type StaticMapRaster,
} from './map-static-raster'
import { bridgeDeckContains, paintNorthUpBridge, type BridgeDeck } from './map-bridge-deck'
import { ARCHIPELAGO_BRIDGES } from '@/world/archipelago-bridges'
import { paintArchipelagoBridge } from './map-archipelago-bridge'
import { mapSceneDomain } from './map-scene-domain'
import {
  decodedWorldImage,
  worldCanvasImage,
  worldDressingArtVersion,
  worldMapArtSource,
  regionalGround,
  type DecodedWorldImage,
  type WorldMapImage,
} from './map-art-source'
import {
  ferryMooringApproach,
  ferryPierPlacement,
  ferryPierScreenBounds,
  keepFerryHullClear,
  paintFerryPier,
} from './map-ferry-pier'
import {
  forestCanopy,
  groveCompanion,
  mainlandTreeIndex,
  signatureGroveTree,
  vegetationPose,
  treeFlex,
  treeWindBend,
} from './map-vegetation'
import { OFFSHORE_DISCOVERY } from '@/world/discovery-sites'
import {
  indexMountainPlacements,
  isMajorMountainRangeSector,
  denseMountainRidge,
  drawMountainScree,
} from './map-mountains'
import { worldDayPhase } from '@/world/environment'
import { createWorldLightingCache, paintWorldLighting } from './map-daylight'
import {
  APPEARANCE_ASSET_PREFIX,
  APPEARANCE_FRAME,
  APPEARANCE_MOTION_FRAME,
  appearanceManifestFromImageUrl,
  appearanceMotionFrameIndex,
  type AppearanceFacing,
} from '@/appearance/appearance-manifest'
import {
  directionalStep,
  KEY_LOOKAHEAD_STEPS,
  walkLane,
  walkOffset,
} from '@/world/directional-walk'
import { GRID_HEIGHT, GRID_WIDTH, STEP_MS } from '@/world/catalog'
import {
  FERRY_NORTH_DOCK,
  FERRY_ASTERWAKE_DOCK,
  FERRY_CONVERSATION_ID,
  FERRY_DIRECTIONS,
  ferryAtPort,
  isFerryTerminalLandmark,
  nextFerryDeparture,
  projectIsolaVessel,
} from '@/world/ferry'
import { hashString } from '@/world/terrain-gen'
import {
  ASTERWAKE_GOLDEN_TREE,
  ASTERWAKE_GOLDEN_TREE_ID,
  ASTERWAKE_REGION_ID,
} from '@/world/asterwake'
import type {
  WorldAtlasCell,
  WorldBuilding,
  WorldCell,
  WorldLandmark,
  WorldPosition,
  WorldSectorView,
  WorldView,
} from '@/world/types'
import {
  ATLAS_ROWS,
  sectorMapOrigin,
  wrapAtlasColumn,
  wrappedMapX,
  WORLD_MAP_WIDTH,
} from '@/world/topology'
import { mapPoint, type MapPoint, WorldMotion } from './world-motion'
import { WorldPlayerMotion } from './map-player-motion'
import { clampWorldZoom, WORLD_MIN_ZOOM } from './world-zoom'
import { samePosition } from '@/world/travel'
import { isLocalVoidWalk, isVoidRealmSectorId } from '@/world/void-realms'
import { retainWorldSceneReferences } from '@/world/presence'
import {
  createCloudTexture,
  createWildlife,
  wildlifePose,
  wildlifeVisible,
  type Wildlife,
  type WildlifePose,
} from './map-ambient'
import {
  buildWaterField,
  clipWaterSurface,
  isWaterTerrain,
  liquidMaterial,
  paintChartLiquids,
  paintLavaMotion,
  paintLavaGround,
  paintPrivateLiquidShoreMask,
  type WaterCell,
  paintWaterGround,
  paintWaterMotion,
  paintWaterfallMotion,
} from './map-water'
import {
  buildPublicCoasts,
  paintCoastLand,
  paintCoastSea,
  paintOpenSea,
  publicGroundCoversViewport,
  publicCoastEdges,
} from './map-coast'
import {
  advanceSurfaceRain,
  advanceWorldWind,
  airborneMoteProfile,
  paintPrecipitation,
  paintTerrainAtmosphere,
  paintWeatherVeil,
  createWeatherVeilCache,
  precipitationKind,
  surfaceRainTarget,
  terrainHeatEmitters,
  worldWindTarget,
  type WorldWind,
} from './map-weather'
import { drawPaintedWildlife } from './map-wildlife'
import {
  buildBiomeTransitions,
  publicChartBiomeTransition,
  type BiomeTransitionCorner,
  type BiomeTransitionEdge,
} from './map-biome-transitions'

import { worldRenderTerrain } from './map-render-terrain'
import {
  type SceneActor,
  layoutTravelActors,
  newEngineTravelFrameRate,
  createNewEngineTravelScene,
} from './new-engine-travel-scene'
import { settlementComposition } from './map-settlement-composition'
import {
  buildSettlementGround,
  clipSettlementPaving,
  paintSettlementEdges,
} from './map-settlement-edge'
import {
  hamletFamilyIndex,
  naturalDressing,
  regionalScenery,
  paintTownLight,
  paintVoidGlimmer,
  sceneryDressing,
} from './map-dressing'
import { DEFAULT_MAP_QUALITY, mapQualityBudgets, type MapQuality } from './map-quality'
import {
  buildTrailGround,
  naturalTrailWear,
  paintNaturalTrail,
  trailSurfacePattern,
} from './map-trail'
import { paintSnowRoadShoulders } from './map-snow-road'
import { paintTerrainRelief, paintTerrainContours } from './map-relief'
import { impactSite, paintImpactGround } from './map-impact'
import {
  grandBridgeArt,
  grandBridgeDiscoveryArt,
  landmarkArtSize,
  lavaFallSite,
  waterfallArt,
} from './map-surface-art'
import { grandDiscoveryPlacements, oceanFeaturePlacements } from './map-grand-discoveries'
import { ShallowWaterRipples } from './map-shallow-ripples'
import { colosseumArenaMaterial, valleyDetailArt } from './map-grand-detail-art'
import { townArchitectureArt, crownWallArt, crownWallSegments } from './map-town-architecture'
import { settlementFloorIndex } from './map-settlement-floor'
import {
  ferryVesselVersion,
  ferryWaterFrame,
  paintFerryHull,
  paintFerrySea,
  paintTravelingFerry,
  SAILING_FERRY_WIDTH_TILES,
} from './map-ferry-deck'
import {
  buildWarpedTerrainEdges,
  paintWarpedScree,
  voidTerrainIndex,
  voidWaterTheme,
  WARPED_GROUND_COLOR,
} from './map-warped-ground'
import {
  regionalBuildingIndex,
  regionalRockPair,
  legacyStructureContact,
  settlementChimneys,
  townPaving,
  warpedChimneys,
  warpedPalette,
  winterChimneys,
  WORLD_STRUCTURE_ASPECT,
  WORLD_STRUCTURE_FLOOR,
  type Chimney,
} from './map-regional-art'
import { createChimneyPuff, paintChimneySmoke } from './map-chimney'

import {
  FERRY_ROW_SCALE,
  MAP_X,
  MAP_Y,
  mapWalkFacing,
  projectMapPoint,
  unprojectMapPoint,
} from './map-projection'

const WINTER_ART = 'frostmere'
const WINTER_ATLAS_ASPECT = 336 / 384

function winterBuildingIndex(sector: WorldSectorView, building: WorldBuilding) {
  if (sector.regionId !== 'frostmere') return
  if (building.propIndex === 0) return 3
  if (building.artIndex !== 2) return
  if (sector.id === 'frostmere' && building.x === 4) return 0
  if (sector.id === 'frostmere' && building.x === 8) return 1
  if (hashString(building.id) % 4 === 0) return 2
  if (hashString(building.id) % 4 === 1) return 1
}
const MAX_EMBODIED_ACTORS = 32
const MAX_VISIBLE_IMAGE_REQUESTS = 108
const PORTRAIT_CACHE_LIMIT = 110
type WorldRenderNpc = { id: string; name: string; position: WorldPosition; imageUrl: string | null }
type WorldRenderView = WorldView & { npcs?: readonly WorldRenderNpc[] }
const landmarkProps: Partial<Record<WorldLandmark['kind'], number>> = {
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
const groundColours: Record<string, string> = {
  'verdant-expanse': '#709648',
  'aureth-crown': '#81a84c',
  frostmere: '#a5b1b5',
  'hollow-coast': '#95624a',
  'glasswind-desert': '#d9aa64',
  emberreach: '#5c5150',
  'starfall-highlands': '#7c7c77',
  'umbral-march': '#608b51',
  [ASTERWAKE_REGION_ID]: '#566454',
}
type MaterialCell = Pick<WorldCell, 'x' | 'y' | 'terrain'>
function terrainMaterialPainter(
  art: (name: string) => WorldMapImage | undefined,
  tile: number,
  originX: number,
  originY: number,
  warpedTheme?: WorldSectorView['warpedTheme'],
) {
  const groundArt = art('regional-ground')
  const privateGround = warpedTheme ? art('void-ground') : undefined
  return (
    target: CanvasRenderingContext2D,
    cell: MaterialCell,
    regionId: string,
    offsetX = 0,
    offsetY = 0,
    columnsOfTiles = 1,
    rowsOfTiles = 1,
  ) => {
    const x = cell.x * tile - offsetX,
      y = cell.y * tile - offsetY
    const theme =
      warpedTheme && Object.hasOwn(voidTerrainIndex, regionId)
        ? (regionId as keyof typeof voidTerrainIndex)
        : warpedTheme
    target.fillStyle = theme
      ? warpedPalette[theme]
      : (groundColours[regionId] ?? groundColours['verdant-expanse']!)
    const width = tile * columnsOfTiles + 1
    const height = tile * rowsOfTiles + 1
    target.fillRect(x, y, width, height)
    const privateIndex = theme ? voidTerrainIndex[theme] : undefined
    const sheet = theme ? privateGround : groundArt
    const loading = !sheet?.complete || !sheet.naturalWidth
    const source = loading ? groundMaterialPreview(Boolean(theme)) : worldCanvasImage(sheet)
    target.globalAlpha = 0.96
    const columns = privateIndex !== undefined ? 3 : 4
    const sw = source.width / columns,
      sh = source.height / 2
    const index = privateIndex ?? regionalGround[regionId] ?? 1
    const wx = originX + cell.x
    const wy = originY + cell.y
    const seamless = privateIndex === undefined
    const count = seamless ? 8 : 4
    // Public sheets and their preview share an eight-cell phase.
    const flipX = !seamless && Math.floor(wx / 4) % 2 !== 0
    const flipY = !seamless && Math.floor(wy / 4) % 2 !== 0
    const flipped = flipX || flipY
    if (flipped) {
      target.save()
      target.translate(x + (flipX ? tile + 1 : 0), y + (flipY ? tile + 1 : 0))
      target.scale(flipX ? -1 : 1, flipY ? -1 : 1)
    }
    const sampleX = ((wx % count) + count) % count
    const sampleY = ((wy % count) + count) % count
    const sx = flipX ? 3 - sampleX : sampleX
    const sy = flipY ? 3 - sampleY : sampleY
    // Skip the atlas gutters so resampling never mixes adjacent biomes.
    const inset = loading ? 0 : 2
    const sampleWidth = sw - inset * 2,
      sampleHeight = sh - inset * 2
    target.drawImage(
      source,
      (index % columns) * sw + inset + (sx * sampleWidth) / count,
      Math.floor(index / columns) * sh + inset + (sy * sampleHeight) / count,
      (sampleWidth * columnsOfTiles) / count,
      (sampleHeight * rowsOfTiles) / count,
      flipped ? 0 : x,
      flipped ? 0 : y,
      width,
      height,
    )
    if (flipped) target.restore()
    target.globalAlpha = 1
  }
}

function* paintBiomeBoundaries(
  c: CanvasRenderingContext2D,
  paintMaterial: ReturnType<typeof terrainMaterialPainter>,
  regionId: string,
  tile: number,
  groundScale: number,
  transition: { edges: readonly BiomeTransitionEdge[]; corners: readonly BiomeTransitionCorner[] },
  ground: Pick<WorldSectorView, 'cells' | 'oceanTiles'>,
  publicOrigin?: MapPoint,
): Generator<void> {
  const materialLayer = (x: number, y: number, width: number, height: number, regionId: string) => {
    const strip = document.createElement('canvas')
    strip.width = Math.ceil(width * groundScale)
    strip.height = Math.ceil(height * groundScale)
    const blend = strip.getContext('2d')!
    blend.scale(groundScale, groundScale)
    blend.imageSmoothingEnabled = true
    blend.imageSmoothingQuality = 'high'
    if (publicOrigin && !ground.oceanTiles && ground.cells.length === GRID_WIDTH * GRID_HEIGHT) {
      // The public texture repeats every eight cells. Sample whole runs at
      // native density so the strip does not rasterize each tile separately.
      const left = Math.round(x / tile)
      const top = Math.round(y / tile)
      const right = left + Math.round(width / tile)
      const bottom = top + Math.round(height / tile)
      for (let row = top; row < bottom;) {
        const rows = Math.min(bottom - row, 8 - ((publicOrigin.y + row) % 8))
        for (let column = left; column < right;) {
          const columns = Math.min(right - column, 8 - ((publicOrigin.x + column) % 8))
          paintMaterial(blend, { x: column, y: row, terrain: '.' }, regionId, x, y, columns, rows)
          column += columns
        }
        row += rows
      }
    } else {
      for (const cell of ground.cells)
        if (
          cell.x * tile < x + width &&
          (cell.x + 1) * tile > x &&
          cell.y * tile < y + height &&
          (cell.y + 1) * tile > y &&
          ground.oceanTiles?.[cell.y * GRID_WIDTH + cell.x] !== '~'
        )
          paintMaterial(blend, cell, regionId, x, y)
    }
    return { strip, blend }
  }
  const maskMaterial = (
    material: ReturnType<typeof materialLayer>,
    side: number,
    width: number,
    height: number,
  ) => {
    const { blend } = material,
      mask =
        side === 0
          ? blend.createLinearGradient(0, 0, 0, height)
          : side === 1
            ? blend.createLinearGradient(width, 0, 0, 0)
            : side === 2
              ? blend.createLinearGradient(0, height, 0, 0)
              : blend.createLinearGradient(0, 0, width, 0)
    mask.addColorStop(0, 'rgba(0,0,0,.5)')
    mask.addColorStop(0.35, 'rgba(0,0,0,.37)')
    mask.addColorStop(0.75, 'rgba(0,0,0,.08)')
    mask.addColorStop(1, 'rgba(0,0,0,0)')
    blend.globalCompositeOperation = 'destination-in'
    blend.fillStyle = mask
    blend.fillRect(0, 0, width, height)
    blend.globalCompositeOperation = 'source-over'
  }
  // Feather supplied public dry boundaries once in cached ground. The special
  // pavement/liquid/rock overlays below remain authoritative in every biome.
  for (const edge of transition.edges) {
    const vertical = edge.side % 2 === 1,
      width = (vertical ? edge.width : edge.to - edge.from) * tile,
      height = (vertical ? edge.to - edge.from : edge.width) * tile,
      x = (edge.side === 1 ? GRID_WIDTH - edge.width : vertical ? 0 : edge.from) * tile,
      y = (edge.side === 2 ? GRID_HEIGHT - edge.width : vertical ? edge.from : 0) * tile,
      material = materialLayer(x, y, width, height, edge.regionId)
    maskMaterial(material, edge.side, width, height)
    c.drawImage(material.strip, x, y, width, height)
    material.strip.width = material.strip.height = 0
    yield
  }
  // Rebuild shared corners with separable weights, rather than overlapping
  // two 50% strips in local edge order. All four quadrants meet at the same
  // material mixture: own(1-u)(1-v), east/west u(1-v), north/south v(1-u), diagonal uv.
  for (const corner of transition.corners) {
    const size = corner.width * tile,
      x = (corner.verticalSide === 1 ? GRID_WIDTH - corner.width : 0) * tile,
      y = (corner.horizontalSide === 2 ? GRID_HEIGHT - corner.width : 0) * tile,
      own = materialLayer(x, y, size, size, regionId),
      vertical = materialLayer(x, y, size, size, corner.verticalRegionId),
      horizontal = materialLayer(x, y, size, size, corner.horizontalRegionId),
      diagonal = materialLayer(x, y, size, size, corner.diagonalRegionId)
    maskMaterial(vertical, corner.verticalSide, size, size)
    own.blend.drawImage(vertical.strip, 0, 0, size, size)
    maskMaterial(diagonal, corner.verticalSide, size, size)
    horizontal.blend.drawImage(diagonal.strip, 0, 0, size, size)
    maskMaterial(horizontal, corner.horizontalSide, size, size)
    own.blend.drawImage(horizontal.strip, 0, 0, size, size)
    c.drawImage(own.strip, x, y, size, size)
    for (const material of [own, vertical, horizontal, diagonal])
      material.strip.width = material.strip.height = 0
    yield
  }
}

const trailColours: Readonly<Partial<Record<string, string>>> = {
  'verdant-expanse': '#9e865d',
  'aureth-crown': '#b6a473',
  frostmere: '#aaa28e',
  'starfall-highlands': '#9e9286',
  emberreach: '#887262',
  'glasswind-desert': '#c1a16b',
  'hollow-coast': '#a19b79',
  'umbral-march': '#817d61',
}
interface BridgeStrip {
  x: number
  y: number
  width: number
  height: number
  axis: number
}
interface LiquidSurface {
  canvas: StaticMapRaster
  tint?: WorldSectorView['warpedTheme']
  x: number
  y: number
  width: number
  height: number
  cells: { x: number; y: number; profile: WaterCell }[]
}
function bridgeBounds(strips: readonly BridgeStrip[]) {
  const x = Math.min(...strips.map((strip) => strip.x))
  const y = Math.min(...strips.map((strip) => strip.y))
  return {
    x,
    y,
    width: Math.max(...strips.map((strip) => strip.x + strip.width)) - x,
    height: Math.max(...strips.map((strip) => strip.y + strip.height)) - y,
  }
}
interface Scenery {
  x: number
  y: number
  width: number
  height: number
  image: WorldMapImage
  index: number
  columns: number
  rows: number
  tree: boolean
  rock?: boolean
  anchorX?: number
  anchorY?: number
  mirror?: boolean
  source?: readonly [number, number, number, number]
  underpass?: 'water' | 'lava'
  underpassSurface?: LiquidSurface
  bridgeStrips?: BridgeStrip[]
  deck?: BridgeDeck
  waterfall?: boolean
  waterfallStyle?: 'water' | 'grand' | 'lava'
  forge?: boolean
  chimney?: Chimney
  voidGlimmer?: string
  townLight?: 'town-centres-north' | 'town-centres-south'
  windFlex?: number
  windSeed?: number
  wall?: { axis: 'x' | 'y'; length: number }
  grandFeature?: boolean
  arenaFloor?: { cx: number; cy: number; rx: number; ry: number }
  oceanFeature?: boolean
}
interface SceneryBatch {
  layer: StaticMapRaster
  left: number
  top: number
}
const PHONE_TILE_SIZE = 48
const STATIONARY_SCENERY_PIXEL_LIMIT = 800_000
const BIOME_RASTER_PIXEL_LIMIT = 4_000_000
const decodedScenerySheets = new Set([
  'regional-ground',
  'void-ground',
  'buildings',
  'living-trees',
  'props',
  'mountains',
  'mountains-hd',
  'remote-colosseum',
  'rounded-outcrops',
  'regional-outcrops',
  'painterly-landmarks',
  'gildroot-oak',
  'painterly-regional-features',
  'painterly-wildlife',
  'painterly-wildlife-extra',
  'hamlet-dressing',
  'wild-verges',
  'umbral-cardinal-buildings',
  ...colosseumDetailArt.map(({ sheet }) => sheet),
])
function usesCompactScenery(item: Scenery) {
  return !item.wall && !item.underpass && !item.mirror && !item.waterfall && !item.oceanFeature
}
interface FeaturePlacement {
  point: MapPoint
  width: number
  height: number
  anchorX: number
  anchorY: number
  mirror: boolean
  source?: readonly [number, number, number, number]
  underpass?: 'water' | 'lava'
  span?: number
  deck?: BridgeDeck
  fallMaterial?: 'water' | 'lava'
  bridgeStrips?: BridgeStrip[]
}
function isBridgeRoad(cell: WorldCell | undefined): boolean {
  return Boolean(cell?.walkable && (cell.terrain === '=' || cell.terrain === 's'))
}
/** Positions are presentation-only and use exclusively supplied, known terrain. */
function indexFeaturePlacements(sectors: readonly WorldSectorView[]) {
  const fields = new Map<string, Map<string, FeaturePlacement | null>>()
  const known = new Map<string, WorldCell>()
  const namespace = mapSceneDomain
  const address = (sector: WorldSectorView, x: number, y: number) =>
    `${namespace(sector)}:${namespace(sector) === 'atlas' ? ((x % WORLD_MAP_WIDTH) + WORLD_MAP_WIDTH) % WORLD_MAP_WIDTH : x}:${y}`
  const at = (sector: WorldSectorView, x: number, y: number) => known.get(address(sector, x, y))
  const liquid = (cell: WorldCell | undefined) =>
    isWaterTerrain(cell?.terrain) || cell?.terrain === 'l'
  const fallMaterial = (cell: WorldCell | undefined) => {
    if (cell?.walkable) return undefined
    if (cell?.terrain === 'l') return 'lava'
    return isWaterTerrain(cell?.terrain) ? 'water' : undefined
  }
  for (const sector of sectors) {
    const origin = sectorMapOrigin(sector)
    for (const cell of sector.cells)
      known.set(address(sector, origin.x + cell.x, origin.y + cell.y), cell)
  }
  for (const sector of sectors) {
    const placements = new Map<string, FeaturePlacement | null>()
    fields.set(sector.id, placements)
    const origin = sectorMapOrigin(sector)
    for (const landmark of sector.landmarks) {
      const x = origin.x + landmark.x,
        y = origin.y + landmark.y
      if (landmark.kind === 'bridge') {
        placements.set(landmark.id, null)
        if (!isBridgeRoad(at(sector, x, y))) continue
        for (const axis of [0, 1]) {
          const dx = axis === 0 ? 1 : 0,
            dy = axis === 1 ? 1 : 0
          const crossing = (cx: number, cy: number) => {
            const cell = at(sector, cx, cy)
            if (!isBridgeRoad(cell)) return null
            const waterSide = (sign: number) => {
              for (let i = 1; i <= 4; i++) {
                const next = at(sector, cx + dy * sign * i, cy + dx * sign * i)
                if (liquid(next))
                  return { terrain: isWaterTerrain(next!.terrain) ? '~' : 'l', distance: i }
                if (!isBridgeRoad(next)) break
              }
              return null
            }
            const a = waterSide(-1),
              b = waterSide(1)
            return a !== null && b !== null && a.terrain === b.terrain
              ? { terrain: a.terrain, from: a.distance, to: b.distance }
              : null
          }
          if (!crossing(x, y)) continue
          let before = 0,
            after = 0
          while (before < 5 && crossing(x - (before + 1) * dx, y - (before + 1) * dy)) before++
          while (after < 5 && crossing(x + (after + 1) * dx, y + (after + 1) * dy)) after++
          if (before === 5 || after === 5) continue
          const a = at(sector, x - (before + 1) * dx, y - (before + 1) * dy),
            b = at(sector, x + (after + 1) * dx, y + (after + 1) * dy)
          if (!a?.walkable || !b?.walkable || liquid(a) || liquid(b)) continue
          const span = before + after + 2
          const bridgeStrips: BridgeStrip[] = []
          for (let offset = -before; offset <= after; offset++) {
            const cx = x + offset * dx,
              cy = y + offset * dy,
              support = crossing(cx, cy)!
            bridgeStrips.push({
              x: cx - dy * (support.from - 1),
              y: cy - dx * (support.from - 1),
              width: axis === 0 ? 1 : support.from + support.to - 1,
              height: axis === 0 ? support.from + support.to - 1 : 1,
              axis,
            })
          }
          const point = {
            x: x + 0.5 + ((after - before) * dx) / 2,
            y: y + 0.5 + ((after - before) * dy) / 2,
          }
          const bounds = bridgeBounds(bridgeStrips)
          const across = axis === 0 ? 'y' : 'x'
          const left = point[across] - bounds[across]
          placements.set(landmark.id, {
            point,
            width: axis === 0 ? span * MAP_X : bounds.width * MAP_X + 0.5,
            height: (axis === 1 ? span : bounds.height) * MAP_Y + 0.5,
            anchorX: 0.5,
            anchorY: 0.5,
            mirror: false,
            deck: {
              point,
              span,
              profile: 'footbridge',
              along: axis === 0 ? 'x' : 'y',
              left,
              right: bounds[axis === 0 ? 'height' : 'width'] - left,
            },
            source: [950 / 1774, 60 / 887, 460 / 1774, 380 / 887],
            underpass: crossing(x, y)!.terrain === 'l' ? 'lava' : 'water',
            bridgeStrips,
            span,
          })
          break
        }
      } else if (
        landmark.sceneryIndex === 4 ||
        (landmark.sceneryIndex === undefined &&
          (landmark.kind === 'spring' || landmark.kind === 'grove'))
      ) {
        placements.set(landmark.id, null)
        if (!at(sector, x, y)?.walkable) continue
        if (landmark.sceneryIndex === 4) {
          // The art is north-to-south. Use a channel with a real feeder and
          // receiving reach, even when the latter continues under a bridge.
          let best = 3.25
          for (let dy = -3; dy <= 3; dy++)
            for (let dx = -3; dx <= 3; dx++) {
              const distance = Math.hypot(dx, dy)
              if (distance >= best) continue
              const cx = x + dx,
                cy = y + dy
              const material = fallMaterial(at(sector, cx, cy))
              const next = at(sector, cx, cy + 1)
              if (
                !material ||
                fallMaterial(at(sector, cx, cy - 1)) !== material ||
                fallMaterial(at(sector, cx, cy - 2)) !== material ||
                (fallMaterial(next) !== material &&
                  (!isBridgeRoad(next) || fallMaterial(at(sector, cx, cy + 2)) !== material))
              )
                continue
              best = distance
              placements.set(landmark.id, {
                point: { x: cx + 0.5, y: cy + 0.73 },
                width: sector.charted ? 3.35 : 2.85,
                height: sector.charted ? 3.65 : 2.9,
                anchorX: 0.5,
                anchorY: 0.94,
                fallMaterial: material,
                mirror: false,
              })
            }
          continue
        }
        let closest: MapPoint | null = null,
          distance = 3.25
        for (const candidate of sectors) {
          if (namespace(candidate) !== namespace(sector)) continue
          const o = sectorMapOrigin(candidate, namespace(sector) === 'atlas' ? x : undefined)
          for (const cell of candidate.cells) {
            const material = fallMaterial(cell)
            if (material !== 'water') continue
            const wx = o.x + cell.x,
              wy = o.y + cell.y,
              d = Math.hypot(wx - x, wy - y)
            if (d < distance) {
              closest = { x: wx + 0.5, y: wy + 0.5 }
              distance = d
            }
          }
        }
        if (!closest) continue
        placements.set(landmark.id, {
          point: closest,
          width: 1.55,
          height: 1.55,
          anchorX: 0.53,
          anchorY: 0.66,
          source: [975 / 1774, 480 / 887, 453 / 1774, 372 / 887],
          mirror: false,
        })
      }
    }
  }
  return fields
}
/** Presentation beneath proven decks only; supplied collision cells are never rewritten. */
function indexBridgeWater(
  sectors: readonly WorldSectorView[],
  placements: Map<string, Map<string, FeaturePlacement | null>>,
  material: 'water' | 'lava' = 'water',
) {
  const namespace = mapSceneDomain
  const address = (sector: WorldSectorView, x: number, y: number) =>
    `${namespace(sector)}:${namespace(sector) === 'atlas' ? ((x % WORLD_MAP_WIDTH) + WORLD_MAP_WIDTH) % WORLD_MAP_WIDTH : x}:${y}`
  const decks = new Set<string>()
  for (const sector of sectors)
    for (const placement of placements.get(sector.id)?.values() ?? [])
      if (placement?.underpass === material)
        for (const strip of placement.bridgeStrips ?? [])
          for (let y = strip.y; y < strip.y + strip.height; y++)
            for (let x = strip.x; x < strip.x + strip.width; x++) decks.add(address(sector, x, y))
  const presentation = sectors.map((sector) => {
    if (!decks.size && (material !== 'water' || !sector.oceanTiles)) return sector
    const origin = sectorMapOrigin(sector)
    return {
      ...sector,
      cells: sector.cells.map((cell) => {
        const underDeck = decks.has(address(sector, origin.x + cell.x, origin.y + cell.y))
        if (underDeck && isBridgeRoad(cell))
          return { ...cell, terrain: material === 'water' ? '~' : 'l', walkable: false }
        if (
          material === 'water' &&
          !underDeck &&
          sector.oceanTiles?.[cell.y * GRID_WIDTH + cell.x] === '~' &&
          isWaterTerrain(cell.terrain)
        )
          // A separate shore and open-sea pass already paints these cells.
          return { ...cell, terrain: '?' }
        return cell
      }),
    }
  })
  const field = buildWaterField(presentation, material)
  const profiles = new Map<string, WaterCell>()
  for (const sector of presentation) {
    const origin = sectorMapOrigin(sector)
    for (const cell of field.get(sector.id)?.cells.values() ?? []) {
      const key = address(sector, origin.x + cell.x, origin.y + cell.y)
      if (decks.has(key)) profiles.set(key, cell)
    }
  }
  const keys = new Map<string, string>()
  for (const sector of sectors) {
    const relevant: (WaterCell | undefined)[] = []
    for (const placement of placements.get(sector.id)?.values() ?? [])
      if (placement?.underpass === material)
        for (const strip of placement.bridgeStrips ?? [])
          for (let y = strip.y; y < strip.y + strip.height; y++)
            for (let x = strip.x; x < strip.x + strip.width; x++)
              relevant.push(profiles.get(address(sector, x, y)))
    keys.set(sector.id, JSON.stringify(relevant))
  }
  return { profiles, address, keys, field }
}
function sprite(
  context: CanvasRenderingContext2D,
  image: WorldMapImage,
  index: number,
  columns: number,
  rows: number,
  x: number,
  y: number,
  width: number,
  height: number,
  source?: readonly [number, number, number, number],
) {
  const sw = image.width / columns,
    sh = image.height / rows
  context.drawImage(
    worldCanvasImage(image),
    source ? source[0] * image.width : (index % columns) * sw,
    source ? source[1] * image.height : Math.floor(index / columns) * sh,
    source ? source[2] * image.width : sw,
    source ? source[3] * image.height : sh,
    x,
    y,
    width,
    height,
  )
}
type LabelBounds = { left: number; top: number; right: number; bottom: number }

function labelsOverlap(a: LabelBounds, b: LabelBounds) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

const mapLabelPalette = {
  self: { text: '#f9f4ff', border: '#dfd1ed', top: '#6f638c', bottom: '#4f496d' },
  player: { text: '#a5efe2', border: '#5bb4a4', top: '#19383b', bottom: '#102628' },
  npc: { text: '#ffc2a6', border: '#c28069', top: '#3c2822', bottom: '#261a17' },
  location: { text: '#373451', border: '#a69abd', top: '#f1eef8f5', bottom: '#dad5e9ed' },
} as const

function paintMapLabel(
  ctx: CanvasRenderingContext2D,
  label: string,
  { left, top, right, bottom }: LabelBounds,
  fontSize: number,
  kind: keyof typeof mapLabelPalette,
  ratio: number,
) {
  const palette = mapLabelPalette[kind]
  const background = ctx.createLinearGradient(left, top, left, bottom)
  background.addColorStop(0, palette.top)
  background.addColorStop(1, palette.bottom)
  ctx.fillStyle = background
  ctx.strokeStyle = palette.border
  ctx.lineWidth = Math.max(1 / ratio, 0.85)
  ctx.beginPath()
  ctx.roundRect(left, top, right - left, bottom - top, 4)
  ctx.fill()
  ctx.stroke()
  ctx.font = `600 ${fontSize}px Arial, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = palette.text
  ctx.fillText(
    label,
    Math.round((left + 6) * ratio) / ratio,
    Math.round((top + fontSize + 2) * ratio) / ratio,
  )
}

export function createMapRenderer(
  canvas: HTMLCanvasElement,
  motion: WorldMotion,
  initial: WorldView,
  select: (
    position: WorldPosition,
    direction?: WorldWalkDirection,
    previewDestination?: WorldPosition,
    keyboard?: 'held' | 'release',
  ) => void,
  selectPlayer: (id: string) => void,
  onZoom: (zoom: number) => void = () => {},
  onVisiblePlayers: (ids: string[]) => void = () => {},
  onStop: () => void = () => {},
  identityCanvas?: HTMLCanvasElement,
  selectFerryman?: () => void,
  onHeldMovementChange?: (held: boolean) => void,
  groundPlane?: HTMLDivElement,
  terrainMeshes?: HTMLDivElement,
  allowSoftwareWebGL = false,
  preferSectorMap = false,
) {
  // These surfaces paint Aurevane's existing art. Pixi presents them together
  // when WebGL is available, and they remain the complete Canvas fallback.
  const context = canvas.getContext('2d', { alpha: Boolean(groundPlane), desynchronized: false })
  if (!context) return null
  const compactStage = canvas.clientWidth < 600 || window.matchMedia('(pointer: coarse)').matches
  const ctx = context
  const retainedGround = groundPlane
    ? createRetainedGround(groundPlane, compactStage ? 5_000_000 : 8_000_000)
    : null
  const sectorMapEnabled = Boolean(preferSectorMap && groundPlane)
  const sectorMapIsActive = () => sectorMapEnabled && !view.position.sectorId.startsWith('ferry:')
  let sectorSceneActive = false
  let sectorSceneAnimated = false
  let sectorClipFrameRate = 0
  let newEngineTerrain: Awaited<ReturnType<typeof createNewEngineTravelTerrain>> | null = null
  canvas.dataset.worldFrameOutput = 'canvas'
  let slowWebGLFrames = 0
  let warmTerrainFrame: number | undefined
  let groundLayerActive = false
  let waitingForGroundLayer = false
  let warmGroundAfter = 0
  const identityContext = identityCanvas?.getContext('2d')
  // Opt-in numeric profiling for native timing investigations; normal rendering
  // does not collect stage timings or publish diagnostic records.
  let timing: Record<string, number> | null = null
  let pendingTiming: Record<string, number> | null = null
  let callbackStarted = 0
  const coverageFrames: {
    at: number
    x: number
    y: number
    width: number
    height: number
    tile: number
    painted: string[]
  }[] = []
  const timingEnabled = () => canvas.dataset.renderDiagnostics === 'timing'
  let paintedIdentity: (string | number | boolean | null)[] | null = null
  let paintedIdentityBounds: { left: number; top: number; right: number; bottom: number } | null =
    null
  let identityOnStage = false
  let terrainContext: 'ready' | 'lost' | 'restoring' = 'ready'
  let view: WorldRenderView = initial,
    width = 0,
    height = 0,
    ratio = 1,
    identityRatio = 1,
    groundScale = 1,
    tile = 64,
    rasterTile = 64,
    rasterZoomAt: number | null = null,
    zoom = 1,
    disposed = false,
    frame = 0,
    last = 0,
    lastPaintRaf = -Infinity,
    nextWalkPaint = -Infinity,
    priorWalkRaf: number | null = null,
    walkRasterPressure = 0,
    nextSeaPaint = -Infinity,
    openSeaVisible = false,
    paintCost = 0,
    drawn = 0,
    dirty = true,
    wasMoving = false,
    wasRemoteMoving = false,
    wasGroundBusy = false,
    pendingGroundRefinement = false,
    nextMovingGroundBuildAt = 0,
    visiblePlayerKey: string | null = null
  const pan = { x: 0, y: 0 }
  const heldKeys = new Map<string | symbol, WorldWalkDirection>()
  const shifterInput = Symbol('World shifter')
  const pendingArtRefreshes = new Map<string, () => void>()
  let movingGround: {
    id: string
    key: string
    raster: ReturnType<typeof prepareGround>
  } | null = null
  const cancelMovingGround = () => {
    if (!movingGround) return
    const { canvas } = movingGround.raster
    canvas.width = canvas.height = 0
    movingGround = null
  }
  const movingGroundBuildReady = (now: number) =>
    now >= nextMovingGroundBuildAt &&
    walkRasterPressure < 8 &&
    (paintCost < 11 || now >= nextMovingGroundBuildAt + 750)
  let keyTimer: ReturnType<typeof setTimeout> | null = null
  let heldDirection: WorldWalkDirection | null = null
  let heldReleaseOrigin: WorldPosition | null = null
  let heldFirstDestination: WorldPosition | null = null
  let requestedKeyDestination: WorldPosition | null = null
  let heldPreviewDestination: WorldPosition | null = null
  let clickedDestination: { position: WorldPosition; at: number } | null = null
  let initialKeyStep = false
  let paintedHeldStep: {
    direction: WorldWalkDirection
    landing: WorldPosition
    point: MapPoint
  } | null = null
  function releaseHeldKeys(finishStep = true) {
    const direction = heldDirection
    const destination = requestedKeyDestination
    const origin = heldReleaseOrigin
    const first = heldFirstDestination
    const paintedStep = paintedHeldStep
    paintedHeldStep = null
    heldReleaseOrigin = null
    heldFirstDestination = null
    requestedKeyDestination = null
    heldPreviewDestination = null
    heldKeys.clear()
    heldDirection = null
    onHeldMovementChange?.(false)
    if (sceneryDecodeQueue.length) requestDraw()
    if (keyTimer !== null) clearTimeout(keyTimer)
    keyTimer = null
    if (finishStep && direction && destination && !view.movementBlocked && !view.battleSessionId) {
      const now = performance.now()
      const landing = motion.nextLanding(now)
      // The movement receipt can arrive after an immediate keyup. In that gap
      // WorldMotion still reports the old origin, which must not overwrite the
      // already-approved route. Finish its first legal step instead.
      let released =
        first && (initialKeyStep || (origin && samePosition(landing, origin))) ? first : landing
      // The motion clock can advance after the painted frame. Cap the release
      // at the landing that frame showed, including an exact tile center.
      if (!initialKeyStep && paintedStep?.direction === direction) {
        const target = mapPoint(released, view.sectors, paintedStep.point)
        const visible = mapPoint(paintedStep.landing, view.sectors, paintedStep.point)
        const offset = walkOffset[direction]
        const advance = (target.x - visible.x) * offset.x + (target.y - visible.y) * offset.y
        if (advance > 1e-7) {
          released = paintedStep.landing
          motion.finishPaintedLanding(released, view.sectors, now)
        }
      }
      if (
        !samePosition(released, destination) ||
        (!initialKeyStep &&
          !samePosition(motion.approvedPosition(now), released) &&
          !view.route.some(({ position }) => samePosition(position, released)))
      ) {
        select(released, direction, undefined, 'release')
        requestDraw()
      } else if (initialKeyStep) {
        // Keydown already requested this one-tile tap. Shorten only its
        // speculative lookahead. If a delayed repeat let the preview pass
        // that edge, reconcile the release through the authority queue.
        if (!motion.endPreviewAt(released, now)) select(released, direction, undefined, 'release')
        requestDraw()
      }
    }
  }
  let camera = motion.sample(performance.now()).point
  let cameraAboard = initial.position.sectorId.startsWith('ferry:')
  type PaintedProjection = {
    at: number
    camera: MapPoint
    pan: MapPoint
    tile: number
    width: number
    height: number
    rowScale: number
  }
  const paintedProjections: PaintedProjection[] = []
  const remoteMotion = new WorldPlayerMotion(initial, performance.now(), camera)
  const npcReceipt = (scene: WorldRenderView) => ({
    sectors: scene.sectors,
    players: (scene.npcs ?? [])
      .filter((npc) => npc.movement)
      .map((npc) => ({ characterId: npc.id, position: npc.position, movement: npc.movement })),
  })
  let previousNpcTracks = Boolean(initial.npcs?.some((npc) => npc.movement))
  const npcMotion = new WorldPlayerMotion(npcReceipt(initial), performance.now(), camera)
  let animate = true,
    showLocationLabels = true,
    visualMinuteOfDay = view.environment.minuteOfDay,
    quality: MapQuality = DEFAULT_MAP_QUALITY,
    zoomLocked = false,
    paused = false,
    preview = false,
    authorityOverlay = false,
    reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let drag: {
    x: number
    y: number
    position: WorldPosition | null
    player: { id: string; self: boolean } | null
  } | null = null
  const actorAssets = new Map<string, ReturnType<typeof appearanceManifestFromImageUrl>>()
  let actorPositions = new Map<
    string,
    {
      point: MapPoint
      facing: AppearanceFacing
      worldFacing: ReturnType<typeof authoredWorldWalkFacing>
      walkPhase: number | null
    }
  >()
  const images = new Map<string, HTMLImageElement>(),
    portraits = new Map<string, HTMLImageElement>()
  const decodedScenery = new Map<string, DecodedWorldImage>()
  const bitmapCache = worldMapBitmapCache(window)
  const sceneryBitmapLeases = new Map<string, () => void>()
  const pendingSceneryLeases = new Set<() => void>()
  const decodeRequests = new AbortController()
  const sceneryDecodeQueue: (() => Promise<void>)[] = []
  const groundDecodeQueue: (() => Promise<void>)[] = []
  let sceneryDecoding = false
  const decodeNextScenery = () => {
    if (disposed || sceneryDecoding) return
    // Keep the base ground and water available on approach. Decorative sheets
    // can finish downloading while walking, but their decodes share CPU with
    // the canvas compositor, even when the browser runs them on other threads.
    const decode =
      groundDecodeQueue.shift() ??
      (heldKeys.size || wasMoving ? undefined : sceneryDecodeQueue.shift())
    if (!decode) return
    sceneryDecoding = true
    void decode().finally(() => {
      sceneryDecoding = false
      decodeNextScenery()
    })
  }
  const queueSceneryDecode = (decode: () => Promise<void>, ground: boolean) => {
    if (disposed) return
    const queue = ground ? groundDecodeQueue : sceneryDecodeQueue
    queue.push(decode)
    decodeNextScenery()
  }
  const sceneryArt = (key: string) => decodedScenery.get(key) ?? images.get(key)
  const cache = new Map<
    string,
    {
      key: string
      scale: number
      ground: StaticMapRaster
      pendingMaterials: string[]
      artStale?: boolean
      publicSurface?: WorldAtlasCell
      surfaces: Map<string, LiquidSurface>
      pixels: number
    }
  >()
  // Small presentation-only rasters for charted ground beyond the streamed scene.
  const chartBackdrops = new Map<
    string,
    { metadata: WorldAtlasCell; ground: StaticMapRaster; pendingInlandArt: boolean; stale: boolean }
  >()
  const chartMaterials = new Map<string, StaticMapRaster>()
  const chartBackdropLimit = compactStage ? 16 : 64
  let chartWarmup: number | undefined
  let nextChartWarmupAt = 0
  let chartRefreshBudget = 0
  let paintedChart = new Set<string>()
  let groundBlend: {
    id: string
    key: string
    from: WorldAtlasCell | StaticMapRaster
    at: number
  } | null = null
  const finishGroundBlend = () => {
    if (groundBlend && !('charted' in groundBlend.from)) releaseStaticRaster(groundBlend.from)
    groundBlend = null
  }
  const groundBlendMs = 160
  const groundProjections = createGroundProjectionCache(
    compactStage ? 4_000_000 : 8_000_000,
    requestDraw,
  )
  const snapshot = (source: HTMLCanvasElement | OffscreenCanvas) => {
    const image = snapshotStaticRaster(source)
    if (timing) {
      timing.staticRasterBuilds!++
      if ('close' in image) timing.staticRasterTransfers!++
    }
    return image
  }
  const actorFrames = createMapActorFrames()
  const compactPortraits = createMapPortraitCrops()
  const weatherVeil = createWeatherVeilCache()
  const lighting = createWorldLightingCache()
  const biomeRasters = new Map<string, StaticMapRaster>()
  let biomeRasterPixels = 0
  const clearBiomeRasters = () => {
    for (const raster of biomeRasters.values()) releaseStaticRaster(raster)
    biomeRasters.clear()
    biomeRasterPixels = 0
  }
  const liquidScene = new WeakMap<WorldSectorView, readonly WorldCell[]>()
  const liquidCells = (sector: WorldSectorView) => {
    let cells = liquidScene.get(sector)
    if (!cells) {
      cells = sector.cells.filter(({ terrain }) => isWaterTerrain(terrain) || terrain === 'l')
      liquidScene.set(sector, cells)
    }
    return cells
  }
  let woodland = new WeakMap<WorldSectorView, { key: string; originX: number; items: Scenery[] }>()
  let stationaryScenery: Scenery[] | null = null
  let sceneryBatches = new Map<string, SceneryBatch>()
  const nameplateMetrics = new Map<string, { label: string; width: number }>()
  const clearStationaryScenery = () => {
    stationaryScenery = null
    for (const batch of sceneryBatches.values()) releaseStaticRaster(batch.layer)
    sceneryBatches.clear()
  }
  let stationaryGround: {
    camera: MapPoint
    ambient: boolean
    layer: StaticMapRaster | null
    start: number
    end: number
    ids: string
    padding: number
  } | null = null
  const clearStationaryGround = () => {
    if (stationaryGround?.layer) releaseStaticRaster(stationaryGround.layer)
    stationaryGround = null
  }
  let wind: WorldWind | undefined
  let surfaceRain: number | undefined
  let chimneyPuff: HTMLCanvasElement | undefined
  const loadFerryVessel = (id: string, art = 'ferry-passenger-hull') => {
    if (!id.startsWith('ferry:')) return
    const version = ferryVesselVersion(id)
    const key = `${art}-${version}`
    if (!images.has(key)) load(art, version, 'webp', key)
    return images.get(key)
  }
  let ferryClockAt = performance.now()
  let hitTargets: {
    id: string
    self: boolean
    x: number
    y: number
    radius: number
    halfWidth?: number
  }[] = []
  const frameTimes: number[] = []
  const terrainKeys = new Map<string, string>()
  const featureKeys = new Map<string, string>()
  const wildlife = new WeakMap<WorldSectorView, Wildlife[]>()
  const dressing = new WeakMap<WorldSectorView, ReturnType<typeof sceneryDressing>>()
  let renderSectors = worldRenderTerrain(view)
  let mountains: ReturnType<typeof indexMountainPlacements>
  let biomeField: ReturnType<typeof buildBiomeTransitions>
  let settlementGround: ReturnType<typeof buildSettlementGround>
  let featurePlacements: ReturnType<typeof indexFeaturePlacements>
  let bridgeWater: ReturnType<typeof indexBridgeWater>
  let waterField: typeof bridgeWater.field
  let bridgeLava: ReturnType<typeof indexBridgeWater>
  let lavaField: typeof bridgeLava.field
  let coastField: ReturnType<typeof buildPublicCoasts>
  let warpedEdges: ReturnType<typeof buildWarpedTerrainEdges>
  let heatEmitters: ReturnType<typeof terrainHeatEmitters>
  let grandDiscoveries: ReturnType<typeof grandDiscoveryPlacements>
  let oceanDiscoveries: ReturnType<typeof oceanFeaturePlacements>
  const shallowRipples = new ShallowWaterRipples()
  const clouds: StaticMapRaster[] = sectorMapEnabled
    ? []
    : [0, 1, 2].map((index) => snapshot(createCloudTexture('world-cloud:' + index)))
  let cachedPixels = 0
  let visibleGroundIds = new Set<string>()
  let activeVisibleTerrainIds = new Set<string>()
  let terrainSources = new Map<string, WorldSectorView>()
  const chartedTerrainAt = (atlas: WorldView['atlas']) =>
    new Map(
      atlas?.filter((cell) => cell.charted).map((cell) => [`${cell.column}:${cell.row}`, cell]),
    )
  const chartCoasts = new Map<string, ReturnType<typeof publicCoastEdges>>()
  const chartBiomeTransitions = new Map<string, ReturnType<typeof publicChartBiomeTransition>>()
  let chartedTerrain = chartedTerrainAt(view.atlas)
  const shoreSamples = new Map<string, ReturnType<typeof asterwakeShore>>()
  const lookupChart = (column: number, row: number) => chartedTerrain.get(`${column}:${row}`)
  const chartShore = (column: number, row: number, isIsola: boolean) => {
    const address = `${column}:${row}`
    if (!shoreSamples.has(address))
      shoreSamples.set(address, asterwakeShore(column, row, lookupChart, isIsola))
    return shoreSamples.get(address)
  }
  let islandFringes = asterwakeOceanFringes(
    chartedTerrain,
    view.geography === 'isola-archipelago-v1',
  )
  function sameAtlasTerrain(before: WorldView['atlas'], after: WorldView['atlas']) {
    return (
      before === after ||
      (before !== undefined &&
        after !== undefined &&
        before.length === after.length &&
        before.every((cell, index) => {
          const next = after[index]!
          return (
            cell === next ||
            (cell.id === next.id &&
              cell.charted === next.charted &&
              cell.column === next.column &&
              cell.row === next.row &&
              cell.regionId === next.regionId &&
              cell.townId === next.townId &&
              cell.settlementOutskirtsOf === next.settlementOutskirtsOf &&
              cell.waterTiles === next.waterTiles &&
              cell.oceanTiles === next.oceanTiles &&
              cell.terminal?.x === next.terminal?.x &&
              cell.terminal?.y === next.terminal?.y &&
              cell.terminalShoreSide === next.terminalShoreSide)
          )
        }))
    )
  }
  const terrainDependenciesChanged = (dependencies: ReadonlySet<string>) => {
    const current = new Map(renderSectors.map((sector) => [sector.id, sector]))
    for (const id of dependencies) if (terrainSources.get(id) !== current.get(id)) return true
    return false
  }
  function indexTerrain() {
    woodland = new WeakMap()
    clearStationaryGround()
    clearStationaryScenery()
    mountains = indexMountainPlacements(renderSectors, view.geography === 'isola-archipelago-v1')
    biomeField = buildBiomeTransitions(renderSectors)
    featurePlacements = indexFeaturePlacements(renderSectors)
    bridgeWater = indexBridgeWater(renderSectors, featurePlacements)
    waterField = bridgeWater.field
    bridgeLava = indexBridgeWater(renderSectors, featurePlacements, 'lava')
    lavaField = bridgeLava.field
    coastField = buildPublicCoasts({ ...view, sectors: renderSectors })
    settlementGround = buildSettlementGround(renderSectors, coastField)
    warpedEdges = buildWarpedTerrainEdges(renderSectors)
    heatEmitters = terrainHeatEmitters(renderSectors)
    grandDiscoveries = grandDiscoveryPlacements(
      renderSectors,
      view.publicGrandDiscoveries,
      view.geography,
    )
    oceanDiscoveries = oceanFeaturePlacements(renderSectors, coastField, view.atlas)
    terrainKeys.clear()
    featureKeys.clear()
    for (const sector of renderSectors) {
      const islandCoast = []
      if (
        sector.regionId === ASTERWAKE_REGION_ID &&
        sector.atlasColumn !== undefined &&
        sector.atlasRow !== undefined
      ) {
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const neighbor = chartedTerrain.get(
              `${wrapAtlasColumn(sector.atlasColumn + dx)}:${sector.atlasRow + dy}`,
            )
            islandCoast.push(
              neighbor?.regionId === ASTERWAKE_REGION_ID ? (neighbor.waterTiles ?? '') : null,
            )
          }
      }
      terrainKeys.set(
        sector.id,
        JSON.stringify([
          sector.regionId,
          sector.townId,
          sector.warpedTheme,
          sector.cells.map((cell) => [cell.x, cell.y, cell.terrain]),
          sector.regionId === WINTER_ART &&
            sector.landmarks
              .filter((landmark) => landmark.kind === 'marketplace')
              .map(({ x, y }) => [x, y]),
          coastField.get(sector.id),
          islandCoast,
          settlementGround.edges.get(sector.id),
          Array.from(settlementGround.shoreRoads.get(sector.id) ?? []),
          Array.from(settlementGround.pavedCells.get(sector.id) ?? []),
          warpedEdges.get(sector.id)?.key,
        ]),
      )
      featureKeys.set(
        sector.id,
        JSON.stringify([...(featurePlacements.get(sector.id)?.values() ?? [])]),
      )
      if (!wildlife.has(sector)) wildlife.set(sector, createWildlife(sector))
      if (!dressing.has(sector))
        dressing.set(sector, [
          ...sceneryDressing(sector),
          ...naturalDressing(sector),
          ...regionalScenery(sector),
          ...settlementComposition(sector),
        ])
    }
    terrainSources = new Map(renderSectors.map((sector) => [sector.id, sector]))
  }
  if (!sectorMapIsActive()) indexTerrain()
  const clearCache = () => {
    if (chartWarmup !== undefined) {
      cancelIdleCallback(chartWarmup)
      chartWarmup = undefined
    }
    nextChartWarmupAt = 0
    newEngineTerrain?.clear()
    retainedGround?.clear()
    waitingForGroundLayer = false
    finishGroundBlend()
    paintedChart.clear()
    cancelMovingGround()
    groundProjections.clear()
    for (const { ground } of chartBackdrops.values()) releaseStaticRaster(ground)
    chartBackdrops.clear()
    for (const material of chartMaterials.values()) releaseStaticRaster(material)
    chartMaterials.clear()
    for (const entry of cache.values()) {
      releaseStaticRaster(entry.ground)
      for (const surface of entry.surfaces.values()) releaseStaticRaster(surface.canvas)
    }
    cache.clear()
    cachedPixels = 0
    clearStationaryGround()
    clearStationaryScenery()
  }
  let travelArtRevision = 0
  const applyArtRefresh = (name: string) => {
    travelArtRevision++
    cancelMovingGround()
    if (
      ['living-trees', 'rounded-outcrops', 'regional-outcrops', 'painterly-landmarks'].includes(
        name,
      )
    )
      woodland = new WeakMap()
    if (name === 'regional-ground') {
      for (const material of chartMaterials.values()) releaseStaticRaster(material)
      chartMaterials.clear()
    }
    if (name === 'regional-ground' || name === 'inland-liquids') {
      for (const backdrop of chartBackdrops.values()) {
        if (name === 'inland-liquids' && !backdrop.pendingInlandArt) continue
        backdrop.stale = true
      }
      clearStationaryGround()
    }
    // The geometry still describes the same scene. Keep the previous image
    // drawable until the newly decoded material has a finished replacement.
    for (const entry of cache.values()) {
      if (name !== 'regional-ground' && !entry.pendingMaterials.includes(name)) continue
      entry.artStale = true
      clearStationaryGround()
    }
    clearStationaryScenery()
  }
  const load = (name: string, version = 'v02', format = 'webp', key = name) => {
    const image = new Image()
    const groundArt =
      name === 'regional-ground' ||
      name === 'void-ground' ||
      name === 'inland-liquids' ||
      name === 'ocean-swell'
    const coreScenery = groundArt || name === 'living-trees'
    image.fetchPriority = coreScenery ? 'high' : 'low'
    const ready = (publish: () => void) => {
      const publishAndRefresh = () => {
        publish()
        applyArtRefresh(name)
      }
      // Publish decoded art and invalidate its caches together. Otherwise a
      // live image swap can rebuild scenery mid-stride.
      if (heldKeys.size || heldDirection || wasMoving || wasRemoteMoving)
        pendingArtRefreshes.set(key, publishAndRefresh)
      else publishAndRefresh()
      requestDraw()
    }
    image.onload = () => {
      const publish = () => {
        if (!disposed) ready(() => images.set(key, image))
      }
      if (typeof image.decode === 'function')
        void queueSceneryDecode(() => image.decode().then(publish, publish), groundArt)
      else publish()
    }
    images.set(key, new Image())
    const url = worldMapArtSource(`${name}-${version}.${format}`)
    if (!decodedScenerySheets.has(name) || typeof createImageBitmap !== 'function') {
      image.src = url
      return
    }
    const retain = (lease: { bitmap: ImageBitmap; release: () => void }) => {
      pendingSceneryLeases.add(lease.release)
      ready(() => {
        pendingSceneryLeases.delete(lease.release)
        sceneryBitmapLeases.get(key)?.()
        sceneryBitmapLeases.set(key, lease.release)
        decodedScenery.set(key, decodedWorldImage(url, lease.bitmap))
      })
    }
    const cached = bitmapCache.acquire(url)
    if (cached) {
      pendingSceneryLeases.add(cached.release)
      queueMicrotask(() => {
        if (!disposed) retain(cached)
      })
      return
    }
    // These exact sheets triggered synchronous WebP decoding during movement
    // and canvas commits. Decode their compressed bytes before painting them.
    void fetch(url, {
      cache: 'force-cache',
      signal: decodeRequests.signal,
      priority: coreScenery ? 'high' : 'low',
    })
      .then((response) => {
        if (!response.ok) throw new Error('World scenery could not be loaded.')
        return response.blob()
      })
      .then((blob) =>
        queueSceneryDecode(async () => {
          try {
            const bitmap = await createImageBitmap(blob)
            if (disposed) {
              bitmap.close()
              return
            }
            retain(bitmapCache.publish(url, bitmap))
          } catch {
            if (!disposed) image.src = url
          }
        }, groundArt),
      )
      .catch(() => {
        if (!disposed) image.src = url
      })
  }
  const loadClassicArt = () => {
    const art = [
      ['regional-ground', 'v07'],
      ['buildings', 'v03'],
      ['props', 'v03'],
      ['painterly-landmarks', 'v01'],
      ['rounded-outcrops', 'v01'],
      ['living-trees', 'v03'],
    ] as const
    for (const [key, version] of art) if (!images.has(key)) load(key, version)
    if (!sectorMapEnabled) {
      if (!images.has('painterly-wildlife')) load('painterly-wildlife', 'v01')
      if (!images.has('painterly-wildlife-extra')) load('painterly-wildlife-extra', 'v01')
    }
  }
  const loadRegionalArt = () => {
    if (
      !images.has('ocean-swell') &&
      (view.geography === 'isola-archipelago-v1' ||
        renderSectors.some(
          ({ id, regionId, oceanTiles }) =>
            regionId === ASTERWAKE_REGION_ID || oceanTiles || coastField.get(id)?.length,
        ))
    )
      load('ocean-swell', 'v02')
    if (
      !images.has('verdant-paving') &&
      renderSectors.some((sector) => sector.townId === 'verdant-expanse')
    )
      load('verdant-paving', 'v03')
    for (const discovery of [...grandDiscoveries, ...oceanDiscoveries])
      if (!images.has(discovery.sheet))
        load(discovery.sheet, discovery.sheet === 'ocean-features' ? 'v01' : 'v02')
    if (
      !images.has('grand-discoveries') &&
      renderSectors.some((sector) =>
        [...(featurePlacements.get(sector.id)?.values() ?? [])].some(
          (placement) =>
            placement?.underpass && grandBridgeDiscoveryArt(sector, placement.span ?? 0),
        ),
      )
    )
      load('grand-discoveries', 'v02')
    if (
      !images.has('umbral-cardinal-buildings') &&
      renderSectors.some(
        (sector) =>
          sector.regionId === 'umbral-march' &&
          !sector.warpedTheme &&
          sector.buildings?.some(
            (building) => building.propIndex === undefined && building.artIndex < 9,
          ),
      )
    )
      load('umbral-cardinal-buildings', 'v01')
    for (const sector of renderSectors)
      for (const building of sector.buildings ?? []) {
        const art = crownWallArt(building) ?? townArchitectureArt(sector, building)
        if (art && !images.has(art.sheet)) load(art.sheet, 'v02')
      }
    if (
      !images.has('inland-liquids') &&
      renderSectors.some((sector) =>
        sector.cells.some(
          (cell) =>
            (cell.terrain === 'l' || isWaterTerrain(cell.terrain)) &&
            sector.regionId !== ASTERWAKE_REGION_ID &&
            sector.oceanTiles?.[cell.y * GRID_WIDTH + cell.x] !== '~',
        ),
      )
    )
      load('inland-liquids', 'v03')
    if (
      !images.has('settlement-floors') &&
      renderSectors.some((s) => settlementFloorIndex(s) !== undefined)
    )
      load('settlement-floors', 'v03')
    if (
      !images.has('regional-trails') &&
      renderSectors.some((sector) => sector.charted && sector.cells.some(isBridgeRoad))
    )
      load('regional-trails', 'v02')
    if (!images.has('impact-basins') && renderSectors.some((s) => impactSite(s)))
      load('impact-basins', 'v02')
    if (
      !images.has('mountains') &&
      renderSectors.some(
        (sector) =>
          isMajorMountainRangeSector(sector) || sector.cells.some((cell) => cell.terrain === '#'),
      )
    )
      load('mountains', 'v02')
    if (
      !images.has('grand-bridges') &&
      renderSectors.some(
        (s) =>
          !s.warpedTheme &&
          [...(featurePlacements.get(s.id)?.values() ?? [])].some(
            (p) => p?.underpass && grandBridgeArt(s, p.span ?? 0) !== undefined,
          ),
      )
    )
      load('grand-bridges', 'v02')
    if (
      !images.has('waterfalls') &&
      renderSectors.some(
        (s) =>
          !s.warpedTheme &&
          s.landmarks.some(
            (l) =>
              l.sceneryIndex === 4 &&
              featurePlacements.get(s.id)?.get(l.id)?.fallMaterial === 'water',
          ),
      )
    )
      load('waterfalls', 'v02')
    if (
      !images.has('lavafalls') &&
      renderSectors.some(
        (s) =>
          lavaFallSite(s) ||
          s.landmarks.some(
            (l) =>
              l.sceneryIndex === 4 &&
              featurePlacements.get(s.id)?.get(l.id)?.fallMaterial === 'lava',
          ),
      )
    )
      load('lavafalls', 'v02')
    if (!images.has('void-ground') && renderSectors.some((sector) => sector.warpedTheme))
      load('void-ground', 'v03')
    if (
      !images.has('void-bridge-treads') &&
      renderSectors.some(
        (sector) =>
          sector.warpedTheme &&
          [...(featurePlacements.get(sector.id)?.values() ?? [])].some(
            (placement) => placement?.deck,
          ),
      )
    )
      load('void-bridge-treads', 'v01')
    if (
      !images.has('void-water') &&
      renderSectors.some(
        (sector) =>
          sector.warpedTheme && sector.cells.some(({ terrain }) => isWaterTerrain(terrain)),
      )
    )
      load('void-water', 'v02')
    if (
      !images.has('void-waterfalls') &&
      renderSectors.some(
        (sector) =>
          sector.warpedTheme &&
          sector.landmarks.some(
            ({ id, sceneryIndex }) =>
              sceneryIndex === 4 &&
              featurePlacements.get(sector.id)?.get(id)?.fallMaterial === 'water',
          ),
      )
    )
      load('void-waterfalls', 'v01')
    for (const sector of renderSectors)
      for (const { sheet } of dressing.get(sector) ?? [])
        if (!images.has(sheet)) load(sheet, worldDressingArtVersion(sheet))
    if (
      !images.has('hamlet-buildings') &&
      renderSectors.some(
        (sector) =>
          sector.charted &&
          sector.landmarks.some(
            ({ kind, name }) => kind === 'hamlet' && hamletFamilyIndex(name) !== undefined,
          ),
      )
    )
      load('hamlet-buildings', 'v02')
    if (
      !images.has('hamlet-buildings-winter') &&
      renderSectors.some(
        (sector) =>
          sector.charted &&
          sector.regionId === WINTER_ART &&
          sector.landmarks.some(
            ({ kind, name }) => kind === 'hamlet' && hamletFamilyIndex(name) !== undefined,
          ),
      )
    )
      load('hamlet-buildings-winter', 'v02')
    if (
      !images.has('ferry-pine-coast') &&
      renderSectors.some(({ id }) => id.startsWith('ferry:'))
    ) {
      load('ferry-pine-coast', 'v03')
      load('ferry-cliff-coast', 'v03')
      load('ferry-sea-life', 'v01')
      if (!images.has('ocean-swell')) load('ocean-swell', 'v02')
      load('ferry-wake', 'v01')
    }
    if (
      !images.has('ferry-terminal') &&
      renderSectors.some((sector) => sector.landmarks.some(({ id }) => isFerryTerminalLandmark(id)))
    ) {
      load('ferry-terminal', 'v04')
      load('ferry-deck-planks', 'v03')
    }
    if (
      !images.has('isola-ferry-terminal') &&
      renderSectors.some((sector) =>
        sector.landmarks.some(({ id }) => id.startsWith('isola-port:')),
      )
    )
      load('isola-ferry-terminal', 'v03')
    if (
      !images.has('ferry-void-terminal') &&
      renderSectors.some(
        (sector) =>
          sector.warpedTheme && sector.landmarks.some(({ id }) => isFerryTerminalLandmark(id)),
      )
    )
      load('ferry-void-terminal', 'v01')
    if (
      !images.has('asterwake-ferry-terminal') &&
      renderSectors.some(({ id }) => id === FERRY_ASTERWAKE_DOCK.sectorId)
    )
      load('asterwake-ferry-terminal', 'v04')
    if (
      !images.has('gildroot-oak') &&
      renderSectors.some(({ id }) => id === ASTERWAKE_GOLDEN_TREE.sectorId)
    )
      load('gildroot-oak', 'v02')
    if (!images.has(WINTER_ART) && renderSectors.some((sector) => sector.regionId === WINTER_ART))
      load(WINTER_ART, 'v02')
    if (
      !images.has('regional-outcrops') &&
      renderSectors.some(
        (sector) =>
          (sector.warpedTheme || regionalRockPair[sector.regionId] !== undefined) &&
          sector.cells.some((cell) => cell.terrain === '#'),
      )
    )
      load('regional-outcrops', 'v01')
    if (
      !images.has('regional-settlements') &&
      renderSectors.some((sector) =>
        sector.buildings?.some((building) => regionalBuildingIndex(sector, building) !== undefined),
      )
    )
      load('regional-settlements', 'v02')
    if (
      !images.has('warped-landmarks') &&
      renderSectors.some((sector) =>
        sector.landmarks.some(
          (landmark) => landmark.warpedArt !== undefined && landmark.warpedArt < 6,
        ),
      )
    )
      load('warped-landmarks', 'v02')
    if (
      !images.has('warped-refuges') &&
      renderSectors.some((sector) =>
        sector.landmarks.some(
          (landmark) => landmark.warpedArt !== undefined && landmark.warpedArt >= 6,
        ),
      )
    )
      load('warped-refuges', 'v02')
  }
  if (!sectorMapIsActive()) {
    loadClassicArt()
    loadRegionalArt()
    loadFerryVessel(view.position.sectorId)
  }
  // Fit the complete hull at the normal zoom, including on narrow screens.
  const tileSize = () =>
    view.position.sectorId.startsWith('ferry:')
      ? Math.min(51, width / 19, height / 16) * zoom
      : (width < 600 ? PHONE_TILE_SIZE : 64) * zoom
  let expandedMobile = false
  const sceneBackingRatio = (selectedQuality: MapQuality) => {
    // The scenery canvas is submitted in full while the camera moves.
    // Bound its pixel area separately from the native portrait and label layer.
    const maxSceneRatio =
      selectedQuality === 'low' ? 1 : selectedQuality === 'high' ? 1 : width < 600 ? 1.25 : 1.5
    // A large desktop viewport can exceed the scenery budget even at 1×.
    // Bound the display raster independently of the CSS viewport and input.
    const area = Math.max(1, width * height)
    const pixels =
      width < 600 && selectedQuality === 'high'
        ? Math.max(area, 300_000)
        : expandedMobile && selectedQuality === 'balanced'
          ? Math.max(area, 460_000)
          : selectedQuality === 'high'
            ? Math.max(area, 1_500_000)
            : 4_000_000
    const deviceRatio = window.devicePixelRatio || 1
    if (sectorMapIsActive()) return Math.min(deviceRatio, 1, Math.sqrt(490_000 / area))
    // Large standard-density desktop scenes can spend much longer submitting
    // the stage canvas than painting it. Size it once per viewport, so two
    // travelling players submit fewer pixels without resizing mid-walk.
    const boundedDesktopSubmission =
      width >= 600 &&
      deviceRatio === 1 &&
      (selectedQuality === 'high' || (selectedQuality === 'balanced' && zoom === 1))
    const desktopSubmissionRatio = boundedDesktopSubmission
      ? Math.max(0.85, Math.sqrt(680_000 / area))
      : Infinity
    return Math.min(deviceRatio, maxSceneRatio, Math.sqrt(pixels / area), desktopSubmissionRatio)
  }
  // The native-density identity surface can be much larger than the terrain
  // raster on a phone. A lone traveller does not need a viewport of transparent
  // pixels. Use a fixed center area so walking does not resize it every frame.
  let identitySurface = { compact: false, left: 0, top: 0, w: 0, h: 0, x: 0, y: 0 }
  function fitIdentitySurface(compact: boolean, realign = false) {
    if (!identityCanvas || !identityContext) return
    const displayWidth = compact ? Math.min(344, width) : width
    const displayHeight = compact ? Math.min(264, height) : height
    const left = Math.round(((width - displayWidth) / 2) * identityRatio)
    const top = compact
      ? Math.round(Math.max(0, (height - displayHeight) / 2 - 54) * identityRatio)
      : 0
    const w = Math.round(displayWidth * identityRatio)
    const h = Math.round(displayHeight * identityRatio)
    if (
      !realign &&
      left === identitySurface.left &&
      top === identitySurface.top &&
      w === identitySurface.w &&
      h === identitySurface.h
    )
      return
    if (identityCanvas.width !== w) identityCanvas.width = w
    if (identityCanvas.height !== h) identityCanvas.height = h
    // Align the surface to the same physical grid as the terrain's DOM box.
    identityCanvas.style.width = `${w / identityRatio}px`
    identityCanvas.style.height = `${h / identityRatio}px`
    const bounds = canvas.getBoundingClientRect()
    const x = (Math.round(bounds.left * identityRatio) + left) / identityRatio - bounds.left
    const y = (Math.round(bounds.top * identityRatio) + top) / identityRatio - bounds.top
    identitySurface = { compact, left, top, w, h, x, y }
    identityCanvas.style.transform = `translate(${x}px, ${y}px)`
    paintedIdentity = null
    paintedIdentityBounds = null
  }
  const resize = () => {
    if (terrainContext === 'lost' || !canvas.clientWidth || !canvas.clientHeight) return
    const restored = terrainContext === 'restoring'
    terrainContext = 'ready'
    const previousWidth = width
    const previousHeight = height
    const previousRatio = ratio
    const previousIdentityRatio = identityRatio
    width = canvas.clientWidth
    height = canvas.clientHeight
    expandedMobile =
      compactStage && Boolean(canvas.closest?.('[data-world-mobile-size="expanded"]'))
    ratio = sceneBackingRatio(quality)
    identityRatio = identityContext ? window.devicePixelRatio || 1 : ratio
    const resized =
      previousWidth !== width ||
      previousHeight !== height ||
      previousRatio !== ratio ||
      previousIdentityRatio !== identityRatio
    if (!resized && !restored) return
    weatherVeil.clear()
    lighting.clear()
    const backingWidth = Math.round(width * ratio)
    const backingHeight = Math.round(height * ratio)
    if (canvas.width !== backingWidth) canvas.width = backingWidth
    if (canvas.height !== backingHeight) canvas.height = backingHeight
    // Backing-store resize and context restoration reset the drawing state.
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = quality === 'low' ? 'medium' : 'high'
    fitIdentitySurface(identitySurface.compact, true)
    const nextTile = tileSize()
    const tileChanged = nextTile !== tile
    if (tileChanged || restored) {
      tile = nextTile
      rasterTile = tile
      rasterZoomAt = null
      clearCache()
    } else {
      // Mobile browser chrome changes the height during a session. Viewport
      // layers need repainting, but a same-scale sector raster stays usable.
      clearStationaryGround()
      clearStationaryScenery()
      if (previousRatio !== ratio) groundProjections.clear()
    }
    if (previousRatio !== ratio || tileChanged || restored) clearBiomeRasters()
    requestDraw()
  }
  const loseTerrainContext = () => {
    terrainContext = 'lost'
    cancelAnimationFrame(frame)
    frame = 0
    paintedProjections.length = 0
    clearCache()
    clearBiomeRasters()
    weatherVeil.clear()
    lighting.clear()
  }
  const restoreTerrainContext = () => {
    terrainContext = 'restoring'
    resize()
  }
  canvas.addEventListener('contextlost', loseTerrainContext)
  canvas.addEventListener('contextrestored', restoreTerrainContext)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  resize()
  const deckRowScale = () => (view.position.sectorId.startsWith('ferry:') ? FERRY_ROW_SCALE : 1)
  const screen = (point: MapPoint) =>
    projectMapPoint(point, camera, pan, tile, width, height, deckRowScale())
  const world = (x: number, y: number, projection?: PaintedProjection) =>
    unprojectMapPoint(
      { x, y },
      projection?.camera ?? camera,
      projection?.pan ?? pan,
      projection?.tile ?? tile,
      projection?.width ?? width,
      projection?.height ?? height,
      projection?.rowScale ?? deckRowScale(),
    )
  const sectorOrigin = (sector: WorldSectorView) => sectorMapOrigin(sector, camera.x)
  const pick = (
    point: MapPoint,
    sectors = view.sectors,
    referenceX = camera.x,
    allowChart = false,
  ): WorldPosition | null => {
    const current = sectors.find(({ id }) => id === view.position.sectorId)
    const onFerry = view.position.sectorId.startsWith('ferry:')
    const ordered = current ? [current, ...sectors.filter((sector) => sector !== current)] : sectors
    for (const sector of onFerry ? ordered.slice(0, 1) : ordered) {
      if (onFerry && sector !== current) return null
      const origin = sectorMapOrigin(sector, referenceX),
        x = Math.floor(point.x - origin.x),
        y = Math.floor(point.y - origin.y)
      if (x < 0 || x >= GRID_WIDTH || y < 0 || y >= GRID_HEIGHT) continue
      const cell = sector.cells.find((c) => c.x === x && c.y === y)
      if (cell) return cell.walkable ? { sectorId: sector.id, x, y } : null
    }
    if (!allowChart || onFerry || !current?.charted) return null
    // A chart-only tile is still pickable when a wider zoom exposes it. The
    // local chart identifies liquid; the server owns all route validation.
    const column = Math.floor(point.x / GRID_WIDTH)
    const row = Math.floor(point.y / GRID_HEIGHT)
    const chart = chartedTerrain.get(`${wrapAtlasColumn(column)}:${row}`)
    const x = Math.floor(point.x - column * GRID_WIDTH)
    const y = Math.floor(point.y - row * GRID_HEIGHT)
    const material = chart?.waterTiles?.[y * GRID_WIDTH + x]
    return chart && material !== 'l' && !isWaterTerrain(material)
      ? { sectorId: chart.id, x, y }
      : null
  }
  const chartCellSize = 24
  function paintChartMaterial(
    target: CanvasRenderingContext2D,
    sector: WorldAtlasCell,
    pixelTile: number,
  ) {
    let material = chartMaterials.get(sector.regionId)
    if (!material) {
      // Both authored and fallback materials repeat every eight world cells.
      const { canvas: swatch, context: c } = createStaticRasterLayer(
        8 * chartCellSize,
        8 * chartCellSize,
      )
      const paint = terrainMaterialPainter(sceneryArt, chartCellSize, 0, 0)
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) paint(c, { x, y, terrain: '.' }, sector.regionId)
      material = snapshot(swatch)
      chartMaterials.set(sector.regionId, material)
    }
    const ox = sector.column * GRID_WIDTH,
      oy = sector.row * GRID_HEIGHT
    for (let y = 0; y < GRID_HEIGHT;) {
      const sy = (oy + y) % 8,
        height = Math.min(8 - sy, GRID_HEIGHT - y)
      for (let x = 0; x < GRID_WIDTH;) {
        const sx = (ox + x) % 8,
          width = Math.min(8 - sx, GRID_WIDTH - x)
        target.drawImage(
          material,
          sx * chartCellSize,
          sy * chartCellSize,
          width * chartCellSize,
          height * chartCellSize,
          x * pixelTile,
          y * pixelTile,
          width * pixelTile + 0.5,
          height * pixelTile + 0.5,
        )
        x += width
      }
      y += height
    }
  }
  function paintChartGround(
    target: CanvasRenderingContext2D | null,
    sector: WorldAtlasCell,
    preferDetail = true,
  ) {
    const isIsola = view.geography === 'isola-archipelago-v1'
    const sameSurface = (previous: WorldAtlasCell) =>
      previous.id === sector.id &&
      previous.column === sector.column &&
      previous.row === sector.row &&
      previous.regionId === sector.regionId &&
      previous.townId === sector.townId &&
      previous.settlementOutskirtsOf === sector.settlementOutskirtsOf &&
      previous.waterTiles === sector.waterTiles &&
      previous.oceanTiles === sector.oceanTiles
    const full = cache.get(sector.id)
    if (preferDetail && full?.publicSurface && sameSurface(full.publicSurface)) {
      if (target)
        drawGroundSurface(target, full.ground, GRID_WIDTH * tile, GRID_HEIGHT * tile, ratio)
      return
    }
    const island = sector.regionId === ASTERWAKE_REGION_ID
    const shore = chartShore(sector.column, sector.row, isIsola)
    const fringe = sector.id.startsWith('asterwake-offshore:')
    if (!fringe && !chartBiomeTransitions.has(sector.id))
      chartBiomeTransitions.set(sector.id, publicChartBiomeTransition(sector, lookupChart))
    const transition = chartBiomeTransitions.get(sector.id)
    if (!island && !shore && !transition && !sector.waterTiles && !sector.oceanTiles) {
      if (target) paintChartMaterial(target, sector, tile)
      return
    }
    let saved = chartBackdrops.get(sector.id)
    const sameBackdrop = saved && sameSurface(saved.metadata)
    // Decoded artwork can arrive during either traveller's walk. The cached
    // chart still has the right coast and liquids, so keep painting it until
    // there is a refinement slot. New or changed geometry must paint now.
    if (sameBackdrop && saved?.stale) {
      if (!target) return
      if (chartRefreshBudget > 0) chartRefreshBudget--
      else {
        pendingGroundRefinement = true
        drawGroundSurface(target, saved.ground, GRID_WIDTH * tile, GRID_HEIGHT * tile, ratio)
        return
      }
    }
    if (!sameBackdrop || saved?.stale) {
      const { canvas, context: c } = createStaticRasterLayer(
        GRID_WIDTH * chartCellSize,
        GRID_HEIGHT * chartCellSize,
      )
      // An offshore raster can hold the dry side of a curved bank. Give it
      // the same ground texture so the shore mask is continuous at the join.
      paintChartMaterial(c, sector, chartCellSize)
      if (transition) {
        const boundaries = paintBiomeBoundaries(
          c,
          terrainMaterialPainter(
            sceneryArt,
            chartCellSize,
            sector.column * GRID_WIDTH,
            sector.row * GRID_HEIGHT,
          ),
          sector.regionId,
          chartCellSize,
          1,
          transition,
          transition,
        )
        while (!boundaries.next().done) {
          // The public chart raster is needed for this paint.
        }
      }
      const pendingInlandArt =
        !island &&
        !images.get('inland-liquids')?.naturalWidth &&
        [...(sector.waterTiles ?? '')].some(
          (terrain, index) =>
            (terrain === 'l' || isWaterTerrain(terrain)) && sector.oceanTiles?.[index] !== '~',
        )
      if (pendingInlandArt && !images.has('inland-liquids')) load('inland-liquids', 'v03')
      if (!island && sector.waterTiles && !sector.id.startsWith('asterwake-offshore:'))
        paintChartLiquids(c, sector, chartCellSize, lookupChart, images.get('inland-liquids'))
      if (!isIsola && !island && !sector.id.startsWith('asterwake-offshore:'))
        paintCoastLand(
          c,
          publicCoastEdges(
            sector.column,
            sector.row,
            (column, row) => Boolean(lookupChart(column, row)),
            (x, y) => sector.waterTiles?.[y * GRID_WIDTH + x] ?? '.',
          ),
          chartCellSize,
          sector.regionId,
          { atlasColumn: sector.column, atlasRow: sector.row },
        )
      const ocean = isIsola ? sector.oceanTiles : island ? sector.waterTiles : undefined
      if (shore)
        paintAsterwakeShore(
          c,
          chartCellSize,
          shore,
          sector.column * GRID_WIDTH,
          sector.row * GRID_HEIGHT,
        )
      else if (ocean && !/[^~w]/.test(ocean)) c.clearRect(0, 0, canvas.width, canvas.height)
      if (saved) releaseStaticRaster(saved.ground)
      else if (chartBackdrops.size >= chartBackdropLimit) {
        const first = chartBackdrops.keys().next().value!
        releaseStaticRaster(chartBackdrops.get(first)!.ground)
        chartBackdrops.delete(first)
      }
      saved = { metadata: sector, ground: snapshot(canvas), pendingInlandArt, stale: false }
      chartBackdrops.set(sector.id, saved)
    }
    if (saved && target)
      drawGroundSurface(target, saved.ground, GRID_WIDTH * tile, GRID_HEIGHT * tile, ratio)
  }
  function warmChartGround(now: number) {
    if (
      chartWarmup !== undefined ||
      now < nextChartWarmupAt ||
      chartBackdrops.size >= chartBackdropLimit ||
      typeof requestIdleCallback !== 'function' ||
      typeof cancelIdleCallback !== 'function'
    )
      return
    nextChartWarmupAt = now + 250
    chartWarmup = requestIdleCallback((deadline) => {
      chartWarmup = undefined
      if (
        disposed ||
        paused ||
        terrainContext !== 'ready' ||
        document.visibilityState !== 'visible' ||
        deadline.timeRemaining() < 5 ||
        chartBackdrops.size >= chartBackdropLimit
      )
        return
      // Prime a nearby public fallback before it crosses the viewport. This
      // uses the same coast and liquid painter as the visible fallback. Never
      // use a warmup to evict the visible chart or replace compatible art.
      const margin = tile * 3
      const topLeft = world(-margin, -margin)
      const bottomRight = world(width + margin, height + margin)
      const centre = world(width / 2, height / 2)
      let next: WorldAtlasCell | undefined
      let nearest = Infinity
      for (let row = Math.floor(topLeft.y / GRID_HEIGHT); row <= bottomRight.y / GRID_HEIGHT; row++)
        for (
          let col = Math.floor(topLeft.x / GRID_WIDTH);
          col <= bottomRight.x / GRID_WIDTH;
          col++
        ) {
          const column = wrapAtlasColumn(col)
          const key = `${column}:${row}`
          const sector = chartedTerrain.get(key) ?? islandFringes.get(key)
          if (!sector || chartBackdrops.has(sector.id)) continue
          const entry = cache.get(sector.id)
          if (entry?.publicSurface === sector) continue
          if (
            sector.regionId !== ASTERWAKE_REGION_ID &&
            !sector.waterTiles &&
            !sector.oceanTiles &&
            !publicChartBiomeTransition(sector, lookupChart)
          )
            continue
          const distance =
            Math.abs((col + 0.5) * GRID_WIDTH - centre.x) +
            Math.abs((row + 0.5) * GRID_HEIGHT - centre.y)
          if (distance < nearest) {
            nearest = distance
            next = sector
          }
        }
      if (next && deadline.timeRemaining() >= 5) paintChartGround(null, next)
    })
  }
  const groundKey = (sector: WorldSectorView) =>
    terrainKeys.get(sector.id) +
    ':' +
    waterField.get(sector.id)?.key +
    ':' +
    bridgeWater.keys.get(sector.id) +
    ':' +
    lavaField.get(sector.id)?.key +
    ':' +
    bridgeLava.keys.get(sector.id) +
    ':' +
    biomeField.get(sector.id)?.key +
    ':' +
    featureKeys.get(sector.id) +
    ':' +
    rasterTile
  function prepareGround(sector: WorldSectorView, key: string, staged = false) {
    const began = timing ? performance.now() : 0
    const tile = rasterTile
    const scale = groundScale
    const pixelsPerTile = Math.max(1, Math.round(tile * scale))
    const { canvas, context } = createStaticRasterLayer(
      GRID_WIDTH * pixelsPerTile,
      GRID_HEIGHT * pixelsPerTile,
    )
    if (timing) timing.groundBuildMs! += performance.now() - began
    return {
      canvas,
      steps: paintGround(sector, key, { canvas, context, tile, scale, pixelsPerTile }, staged),
    }
  }
  function* paintGround(
    sector: WorldSectorView,
    key: string,
    {
      canvas: layer,
      context: c,
      tile,
      scale,
      pixelsPerTile,
    }: ReturnType<typeof createStaticRasterLayer> & {
      tile: number
      scale: number
      pixelsPerTile: number
    },
    staged: boolean,
  ): Generator<void, StaticMapRaster> {
    // Make a tile an integer number of source pixels before projecting it.
    // Otherwise clips can expose the previous layer between liquid cells.
    c.scale(pixelsPerTile / tile, pixelsPerTile / tile)
    c.imageSmoothingEnabled = true
    c.imageSmoothingQuality = 'high'
    const onFerry = sector.id.startsWith('ferry:')
    const islandOcean = sector.regionId === ASTERWAKE_REGION_ID
    const archipelagoShore = view.geography === 'isola-archipelago-v1' && sector.charted
    const islandShore =
      sector.charted &&
      view.atlas &&
      sector.atlasColumn !== undefined &&
      sector.atlasRow !== undefined
        ? chartShore(sector.atlasColumn, sector.atlasRow, archipelagoShore)
        : undefined
    const warped = sector.warpedTheme ? warpedPalette[sector.warpedTheme] : undefined
    const materialOrigin = sectorMapOrigin(sector)
    const waterTheme = voidWaterTheme(sector)
    // One world-anchored material gradient crosses every cell and sector without
    // resetting its colour at tile edges. Water/lava animation stays on the overlay.
    const waterMaterial = liquidMaterial(
      c,
      'water',
      tile,
      materialOrigin.x,
      materialOrigin.y,
      waterTheme ?? false,
    )
    const lavaMaterial = liquidMaterial(c, 'lava', tile, materialOrigin.x, materialOrigin.y)
    // Open water and the transparent arch use the same clipped bed, sampled
    // in world coordinates even when the underpass has its own cached raster.
    const paintLiquidBed = (
      target: CanvasRenderingContext2D,
      profile: WaterCell,
      material: 'water' | 'lava',
      base: CanvasGradient,
      worldX: number,
      worldY: number,
    ) => {
      const x = profile.x * tile
      const y = profile.y * tile
      target.save()
      target.translate(x, y)
      clipWaterSurface(target, profile, tile)
      target.translate(-x, -y)
      target.fillStyle = base
      target.fillRect(x, y, tile, tile)
      if (material === 'water')
        paintWaterGround(
          target,
          profile,
          tile,
          waterTheme ?? false,
          undefined,
          worldX,
          worldY,
          images.get(sector.warpedTheme ? 'void-water' : 'inland-liquids'),
        )
      else paintLavaGround(target, profile, tile, images.get('inland-liquids'), worldX, worldY)
      target.restore()
    }
    const paintMaterial = terrainMaterialPainter(
      sceneryArt,
      tile,
      materialOrigin.x,
      materialOrigin.y,
      sector.warpedTheme,
    )
    const waterGround = waterField.get(sector.id)
    const lavaGround = lavaField.get(sector.id)
    const sharedPublicBase =
      sector.charted &&
      !warped &&
      !onFerry &&
      !islandOcean &&
      !sector.oceanTiles &&
      sector.cells.length === GRID_WIDTH * GRID_HEIGHT
        ? chartedTerrain.get(`${sector.atlasColumn}:${sector.atlasRow}`)
        : undefined
    if (sharedPublicBase) paintChartMaterial(c, sharedPublicBase, tile)
    else if (!onFerry) {
      const water = waterField.get(sector.id)?.cells
      const lava = lavaField.get(sector.id)?.cells
      for (const [index, cell] of sector.cells.entries()) {
        if (index > 0 && index % GRID_WIDTH === 0) yield
        if (sector.oceanTiles?.[cell.y * GRID_WIDTH + cell.x] === '~') {
          if (islandShore) paintMaterial(c, { ...cell, terrain: '.' }, sector.regionId)
          continue
        }
        if (islandOcean && !islandShore && isWaterTerrain(cell.terrain)) continue
        const liquid = isWaterTerrain(cell.terrain)
          ? water
          : cell.terrain === 'l'
            ? lava
            : undefined
        const profile = liquid?.get(`${cell.x}:${cell.y}`)
        if (!warped && !islandOcean && profile?.banks.length === 0 && !profile.cornerCuts) continue
        paintMaterial(c, cell, sector.regionId)
      }
    }
    yield
    const transition = biomeField.get(sector.id)
    if (transition)
      yield* paintBiomeBoundaries(
        c,
        paintMaterial,
        sector.warpedTheme ?? sector.regionId,
        tile,
        scale,
        transition,
        sector,
        sector.charted && !warped ? materialOrigin : undefined,
      )
    yield
    const localTerrain = new Map(sector.cells.map((cell) => [`${cell.x}:${cell.y}`, cell]))
    const trailTerrain = buildTrailGround(sector, renderSectors)
    const winterMarket =
      sector.regionId === WINTER_ART
        ? sector.landmarks.filter((landmark) => landmark.kind === 'marketplace')
        : []
    const pavement = sector.townId ? townPaving[sector.townId] : undefined
    const floorIndex = settlementFloorIndex(sector)
    const verdantFloor =
      sector.townId === 'verdant-expanse' ? images.get('verdant-paving') : undefined
    const paintedVerdantFloor =
      verdantFloor?.complete && verdantFloor.naturalWidth ? verdantFloor : undefined
    const floorImage = images.get('settlement-floors')
    const dedicatedFloor =
      floorIndex !== undefined && floorImage?.complete && floorImage.naturalWidth
        ? floorImage
        : undefined
    const shoreRoads = settlementGround.shoreRoads.get(sector.id)
    const pavedCells = settlementGround.pavedCells.get(sector.id)
    const paved = new Set<string>()
    const naturalRoads = new Set<string>()
    const waterAdjacent = (terrain: ReadonlyMap<string, WorldCell>, x: number, y: number) =>
      isWaterTerrain(terrain.get(`${x + 1}:${y}`)?.terrain) ||
      isWaterTerrain(terrain.get(`${x - 1}:${y}`)?.terrain) ||
      isWaterTerrain(terrain.get(`${x}:${y + 1}`)?.terrain) ||
      isWaterTerrain(terrain.get(`${x}:${y - 1}`)?.terrain)
    for (const cell of sector.cells) {
      const key = `${cell.x}:${cell.y}`
      if (pavedCells?.has(key)) paved.add(key)
      else if (cell.terrain === '=' || cell.terrain === 's') {
        if (
          isBridgeRoad(cell) &&
          (waterField.get(sector.id)?.cells.has(key) || lavaField.get(sector.id)?.cells.has(key))
        )
          continue
        if (
          waterAdjacent(localTerrain, cell.x, cell.y) ||
          shoreRoads?.has(key) ||
          (!winterMarket.some(
            (landmark) => Math.abs(landmark.x - cell.x) + Math.abs(landmark.y - cell.y) <= 3,
          ) &&
            (!sector.townId || !cell.safe))
        )
          naturalRoads.add(key)
        else paved.add(key)
      }
    }
    const hasPaving = (x: number, y: number) => {
      const key = `${x}:${y}`
      if (x >= 0 && y >= 0 && x < GRID_WIDTH && y < GRID_HEIGHT) return paved.has(key)
      const neighbor = trailTerrain.get(key)
      return Boolean(neighbor?.safe && (neighbor.terrain === 's' || neighbor.terrain === '='))
    }
    const trailTexture = naturalRoads.size
      ? trailSurfacePattern(
          c,
          images.get('regional-trails'),
          regionalGround[sector.regionId] ?? 1,
          tile,
          materialOrigin.x,
          materialOrigin.y,
        )
      : undefined
    const hasInlandLiquid = Boolean(
      (!islandOcean && waterField.get(sector.id)?.cells.size) ||
      lavaField.get(sector.id)?.cells.size,
    )
    if (warped) paintTerrainContours(c, sector, tile)
    for (const [index, cell] of sector.cells.entries()) {
      if (index > 0 && index % GRID_WIDTH === 0) yield
      const x = cell.x * tile,
        y = cell.y * tile
      if (onFerry || sector.oceanTiles?.[cell.y * GRID_WIDTH + cell.x] === '~') continue
      // Legal road cells become the visible riverbed only under a proved
      // crossing. The road approaches keep their regional surface.
      const key = `${cell.x}:${cell.y}`
      if (
        isBridgeRoad(cell) &&
        (waterField.get(sector.id)?.cells.has(key) || lavaField.get(sector.id)?.cells.has(key))
      )
        continue
      if (naturalRoads.has(key) || paved.has(key)) {
        const square = winterMarket.some(
          (landmark) => Math.abs(landmark.x - cell.x) + Math.abs(landmark.y - cell.y) <= 3,
        )
        const winterPath =
          sector.regionId === WINTER_ART && !square && !waterAdjacent(localTerrain, cell.x, cell.y)
        const naturalTrail = naturalRoads.has(key)
        if (!naturalTrail) {
          c.save()
          clipSettlementPaving(
            c,
            tile,
            cell.x,
            cell.y,
            hasPaving,
            materialOrigin.x + cell.x + (materialOrigin.y + cell.y) * 13,
          )
        }
        c.fillStyle = naturalTrail
          ? (trailColours[sector.regionId] ?? '#96896e')
          : (pavement?.color ?? '#aa9d7b')
        if (naturalTrail) {
          paintNaturalTrail(
            c,
            cell,
            tile,
            trailTerrain,
            trailColours[sector.regionId] ?? '#96896e',
            sector.id,
            winterPath,
            naturalTrailWear(sector, cell),
            trailTexture,
          )
        } else {
          c.globalAlpha = winterPath ? 0.4 : 0.72
          c.fillRect(x, y, tile + 1, tile + 1)
          c.globalAlpha = 1
        }
        const pavingImage = paintedVerdantFloor ?? dedicatedFloor
        if (!naturalTrail && pavingImage?.complete && pavingImage.naturalWidth) {
          const columns = paintedVerdantFloor ? 1 : 4
          const sw = pavingImage.width / columns,
            sh = pavingImage.height / (paintedVerdantFloor ? 1 : 3)
          const index = paintedVerdantFloor ? 0 : floorIndex!
          const mapX = materialOrigin.x + cell.x
          const mapY = materialOrigin.y + cell.y
          const count = 8
          const gutter = 2
          const sampleWidth = (sw - 2 * gutter) / count
          const sampleHeight = (sh - 2 * gutter) / count
          if (winterPath) c.globalAlpha = sector.townId ? 0.78 : 0.6
          else c.globalAlpha = paintedVerdantFloor ? 0.76 : 0.84
          c.drawImage(
            pavingImage,
            (index % columns) * sw + gutter + (((mapX % count) + count) % count) * sampleWidth,
            Math.floor(index / columns) * sh +
              gutter +
              (((mapY % count) + count) % count) * sampleHeight,
            sampleWidth,
            sampleHeight,
            x,
            y,
            tile + 1,
            tile + 1,
          )
          c.globalAlpha = 1
        }
        c.fillStyle =
          naturalTrail || winterPath
            ? 'rgba(195,178,146,.15)'
            : (pavement?.glaze ?? 'rgba(192,180,146,.35)')
        if (!naturalTrail) {
          c.globalAlpha = dedicatedFloor ? 0.25 : 1
          c.fillRect(x, y, tile + 1, tile + 1)
          c.globalAlpha = 1
          c.restore()
        }
        if (
          sector.regionId === WINTER_ART &&
          !naturalTrail &&
          !waterAdjacent(localTerrain, cell.x, cell.y)
        )
          paintSnowRoadShoulders(
            c,
            cell,
            tile,
            localTerrain,
            sector.id,
            sector.townId ? 0.34 : 0.51,
            pavedCells,
          )
      }
      if (islandOcean && isWaterTerrain(cell.terrain)) continue
      // The liquid bed paints sediment along its curved banks. An additional
      // wash clipped to neighbouring land cells stamps square corners outside.
      if (isWaterTerrain(cell.terrain) || cell.terrain === 'l') {
        const water = isWaterTerrain(cell.terrain)
        const material = water ? waterGround : lavaGround
        const profile = material?.shore ? undefined : material?.cells.get(key)
        if (profile)
          paintLiquidBed(
            c,
            profile,
            water ? 'water' : 'lava',
            water ? waterMaterial : lavaMaterial,
            materialOrigin.x + cell.x,
            materialOrigin.y + cell.y,
          )
      }
      if (cell.terrain === '#') {
        // Rock contact shadows belong to the grounded sprite pass. A radial
        // shade clipped to this square still leaves visible diamond corners.
        if (warped) paintWarpedScree(c, cell, tile, sector.id)
      }
    }
    for (const [material, liquid, base] of [
      ['water', waterGround, waterMaterial],
      ['lava', lavaGround, lavaMaterial],
    ] as const) {
      if (!liquid?.shore) continue
      yield
      const surface = document.createElement('canvas')
      surface.width = layer.width
      surface.height = layer.height
      const bed = surface.getContext('2d')!
      bed.scale(pixelsPerTile / tile, pixelsPerTile / tile)
      for (const { x, y } of liquid.shore.cells) {
        const profile = liquid.cells.get(`${x}:${y}`)
        const continuous: WaterCell = {
          x,
          y,
          seed: profile?.seed ?? 0,
          channel: profile?.channel ?? false,
          flow: profile?.flow ?? [
            [0, 0.5],
            [0.33, 0.5],
            [0.66, 0.5],
            [1, 0.5],
          ],
          banks: [],
          depth: profile?.depth ?? 0,
          cornerDepths: profile?.cornerDepths,
        }
        paintLiquidBed(bed, continuous, material, base, materialOrigin.x + x, materialOrigin.y + y)
      }
      const mask = document.createElement('canvas')
      mask.width = GRID_WIDTH * 16
      mask.height = GRID_HEIGHT * 16
      paintPrivateLiquidShoreMask(
        mask.getContext('2d')!,
        liquid.shore,
        materialOrigin.x,
        materialOrigin.y,
      )
      bed.globalCompositeOperation = 'destination-in'
      bed.drawImage(mask, 0, 0, GRID_WIDTH * tile, GRID_HEIGHT * tile)
      c.drawImage(surface, 0, 0, GRID_WIDTH * tile, GRID_HEIGHT * tile)
      mask.width = mask.height = surface.width = surface.height = 0
    }
    yield
    paintTerrainRelief(c, sector, tile)
    paintImpactGround(c, sector, tile, images.get('impact-basins'))
    const edges = settlementGround.edges.get(sector.id)
    if (edges)
      paintSettlementEdges(
        c,
        edges,
        tile,
        pavement?.color ?? (sector.regionId === WINTER_ART ? '#a4aaa4' : '#95856a'),
      )
    if (!archipelagoShore && !islandOcean)
      paintCoastLand(c, coastField.get(sector.id) ?? [], tile, sector.regionId, sector)
    if (islandShore) paintAsterwakeShore(c, tile, islandShore, materialOrigin.x, materialOrigin.y)
    yield
    // Small unoccluded liquid surfaces share the terrain cache and its pixel cap.
    const surfaces = new Map<string, LiquidSurface>()
    for (const [id, placement] of featurePlacements.get(sector.id) ?? []) {
      if (!placement?.underpass || !placement.bridgeStrips?.length) continue
      const bounds = bridgeBounds(placement.bridgeStrips)
      const surface = document.createElement('canvas')
      surface.width = Math.ceil(bounds.width * tile * scale)
      surface.height = Math.ceil(bounds.height * tile * scale)
      const liquid = surface.getContext('2d')!
      liquid.scale(scale, scale)
      const material = liquidMaterial(
        liquid,
        placement.underpass,
        tile,
        bounds.x,
        bounds.y,
        waterTheme ?? false,
      )
      const cells: LiquidSurface['cells'] = []
      for (const strip of placement.bridgeStrips)
        for (let y = strip.y; y < strip.y + strip.height; y++)
          for (let x = strip.x; x < strip.x + strip.width; x++) {
            const field = placement.underpass === 'water' ? bridgeWater : bridgeLava
            const profile = field.profiles.get(field.address(sector, x, y))
            if (!profile) continue
            paintLiquidBed(
              liquid,
              { ...profile, x: x - bounds.x, y: y - bounds.y },
              placement.underpass,
              material,
              x,
              y,
            )
            cells.push({ x, y, profile })
          }
      surfaces.set(id, {
        canvas: snapshot(surface),
        tint: waterTheme,
        ...bounds,
        cells,
      })
    }
    const stale = cache.get(sector.id)
    const chart = chartedTerrain.get(`${sector.atlasColumn}:${sector.atlasRow}`)
    // Blend only one opaque, compatible surface at a time. Coast and liquid
    // masks must switch atomically with their current geometry.
    const canBlend =
      staged &&
      !reduced &&
      !groundBlend &&
      paintCost < 11 &&
      walkRasterPressure < 8 &&
      chart?.id === sector.id &&
      sector.regionId !== ASTERWAKE_REGION_ID &&
      !coastField.get(sector.id)?.length &&
      !sector.cells.some(({ terrain }) => isWaterTerrain(terrain) || terrain === 'l')
    if (canBlend) {
      const previous =
        stale?.key === key && stale.pixels <= 1_100_000
          ? stale.ground
          : !stale && paintedChart.has(sector.id)
            ? chart
            : undefined
      if (previous) groundBlend = { id: sector.id, key, from: previous, at: last }
    }
    if (stale) {
      cachedPixels -= stale.pixels
      newEngineTerrain?.remove(stale.ground)
      groundProjections.forget(stale.ground)
      if (groundBlend?.from !== stale.ground) releaseStaticRaster(stale.ground)
      for (const surface of stale.surfaces.values()) releaseStaticRaster(surface.canvas)
      cache.delete(sector.id)
    }
    const pixels =
      layer.width * layer.height +
      [...surfaces.values()].reduce(
        (sum, surface) => sum + surface.canvas.width * surface.canvas.height,
        0,
      )
    while (cache.size && cachedPixels + pixels > 8_000_000) {
      const oldest =
        [...cache.keys()].find((id) => !visibleGroundIds.has(id)) ?? cache.keys().next().value!
      const entry = cache.get(oldest)!
      cachedPixels -= entry.pixels
      newEngineTerrain?.remove(entry.ground)
      groundProjections.forget(entry.ground)
      releaseStaticRaster(entry.ground)
      for (const surface of entry.surfaces.values()) releaseStaticRaster(surface.canvas)
      cache.delete(oldest)
    }
    const image = snapshot(layer)
    const publicSurface =
      sector.charted && sector.cells.length === GRID_WIDTH * GRID_HEIGHT
        ? chartedTerrain.get(`${sector.atlasColumn}:${sector.atlasRow}`)
        : undefined
    const pendingMaterials: string[] = []
    const awaiting = (name: string) => !images.get(name)?.naturalWidth
    if (!paintedVerdantFloor && floorIndex !== undefined && awaiting('settlement-floors'))
      pendingMaterials.push('settlement-floors')
    if (sector.townId === 'verdant-expanse' && awaiting('verdant-paving'))
      pendingMaterials.push('verdant-paving')
    if (naturalRoads.size && awaiting('regional-trails')) pendingMaterials.push('regional-trails')
    if (warped && !sceneryArt('void-ground')?.naturalWidth) pendingMaterials.push('void-ground')
    if (awaiting('impact-basins') && impactSite(sector)) pendingMaterials.push('impact-basins')
    const wetCells = waterField.get(sector.id)?.cells
    if (hasInlandLiquid && !onFerry && awaiting('inland-liquids'))
      pendingMaterials.push('inland-liquids')
    if (wetCells?.size && !onFerry) {
      if (warped && awaiting('void-water')) pendingMaterials.push('void-water')
    }
    cache.set(sector.id, {
      key,
      scale,
      ground: image,
      publicSurface,
      pendingMaterials,
      surfaces,
      pixels,
    })
    cachedPixels += pixels
    return image
  }
  function advanceGround(
    { steps }: ReturnType<typeof prepareGround>,
    budgetMs: number,
  ): StaticMapRaster | null {
    const began = timing || budgetMs !== Infinity ? performance.now() : 0
    const deadline = began + budgetMs
    let step = steps.next()
    while (!step.done && (budgetMs === Infinity || performance.now() < deadline))
      step = steps.next()
    if (timing) {
      timing.groundBuildMs! += performance.now() - began
      if (step.done) timing.groundBuilds!++
    }
    return step.done ? step.value : null
  }
  const ground = (sector: WorldSectorView) => {
    const key = groundKey(sector)
    const previous = cache.get(sector.id)
    if (previous?.key === key && !previous.artStale) return previous.ground
    return advanceGround(prepareGround(sector, key), Infinity)!
  }
  function biomeRaster(item: Scenery, reserveBuild: () => boolean) {
    // Individual tree growth changes CSS sizes continuously. Round only the
    // backing resolution upward so nearby sizes share a sharp, bounded crop;
    // the supplied width, height, root anchor and canopy transform stay exact.
    const desktopOverview = tile < 32 && width >= 600
    const bucket = tile >= 32 ? 32 : desktopOverview ? 16 : 1
    // Keep these reusable source crops sharp even when the stage submits below 1×.
    const cropRatio = Math.max(1, ratio)
    const pixelWidth = Math.ceil((item.width * cropRatio) / bucket) * bucket
    const pixelHeight = Math.ceil((item.height * cropRatio) / bucket) * bucket
    const pixels = pixelWidth * pixelHeight
    const biomeRasterPixelLimit = compactStage ? 2_000_000 : BIOME_RASTER_PIXEL_LIMIT
    if (pixels > biomeRasterPixelLimit) return null
    const crop = item.source?.join(',') ?? `${item.index}/${item.columns}/${item.rows}`
    const key = `${item.image.src}:${crop}:${pixelWidth}:${pixelHeight}`
    const cached = biomeRasters.get(key)
    if (cached) {
      biomeRasters.delete(key)
      biomeRasters.set(key, cached)
      return cached
    }
    if (!reserveBuild()) return null

    // Pre-scale atlas crops that otherwise repeatedly resample large source
    // images for each canopy shear, including seasonal desktop foliage.
    const { canvas: layer, context } = createStaticRasterLayer(pixelWidth, pixelHeight)
    if (!context) return null
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = 'high'
    sprite(
      context,
      item.image,
      item.index,
      item.columns,
      item.rows,
      0,
      0,
      pixelWidth,
      pixelHeight,
      item.source,
    )
    while (
      biomeRasters.size &&
      (biomeRasters.size >= (desktopOverview ? 192 : 64) ||
        biomeRasterPixels + pixels > biomeRasterPixelLimit)
    ) {
      const oldest = biomeRasters.keys().next().value!
      const evicted = biomeRasters.get(oldest)!
      biomeRasterPixels -= evicted.width * evicted.height
      biomeRasters.delete(oldest)
      releaseStaticRaster(evicted)
    }
    const raster = snapshot(layer)
    biomeRasters.set(key, raster)
    biomeRasterPixels += pixels
    if (timing) timing.biomeRasterBuilds!++
    return raster
  }
  function fitCachedGround() {
    // Density may fall when more terrain enters the camera. Reuse the painted
    // content rather than rerunning all shore/biome geometry. Do not upscale it
    // again at every visibility threshold: that churn also degrades the image.
    // Zoom settles once; resize, loaded art and terrain changes still rebuild.
    for (const [id, entry] of cache) {
      if (!visibleGroundIds.has(id) || entry.scale <= groundScale) continue
      const resample = (source: StaticMapRaster, pixelWidth: number, pixelHeight: number) => {
        const resampleStarted = timing ? performance.now() : 0
        const target = document.createElement('canvas')
        target.width = pixelWidth
        target.height = pixelHeight
        const context = target.getContext('2d')!
        context.imageSmoothingEnabled = true
        context.imageSmoothingQuality = 'high'
        context.drawImage(source, 0, 0, target.width, target.height)
        if (timing) {
          timing.groundResamples!++
          timing.groundResampleMs! += performance.now() - resampleStarted
        }
        return snapshot(target)
      }
      const cellPixels = Math.round(rasterTile * groundScale)
      const ground = resample(entry.ground, GRID_WIDTH * cellPixels, GRID_HEIGHT * cellPixels)
      newEngineTerrain?.remove(entry.ground)
      groundProjections.forget(entry.ground)
      releaseStaticRaster(entry.ground)
      const surfaces = new Map<string, LiquidSurface>()
      for (const [id, surface] of entry.surfaces) {
        surfaces.set(id, {
          ...surface,
          canvas: resample(
            surface.canvas,
            Math.ceil(surface.width * rasterTile * groundScale),
            Math.ceil(surface.height * rasterTile * groundScale),
          ),
        })
        releaseStaticRaster(surface.canvas)
      }
      const pixels =
        ground.width * ground.height +
        [...surfaces.values()].reduce(
          (sum, surface) => sum + surface.canvas.width * surface.canvas.height,
          0,
        )
      cachedPixels += pixels - entry.pixels
      Object.assign(entry, { ground, surfaces, pixels, scale: groundScale })
      return true
    }
    return false
  }
  const liquidVisible = (point: MapPoint) =>
    point.x >= -tile * 2 &&
    point.x <= width + tile * 2 &&
    point.y >= -tile &&
    point.y <= height + tile

  function sceneryAreaVisible(
    item: Pick<Scenery, 'x' | 'y' | 'width' | 'height' | 'anchorX' | 'anchorY'>,
    target: readonly number[],
  ) {
    const p = screen(item)
    const [x, y, w, h] = target
    const left = p.x + (x! - (item.anchorX ?? 0.5)) * item.width
    const top = p.y + (y! - (item.anchorY ?? 1)) * item.height
    return left < width && left + w! * item.width > 0 && top < height && top + h! * item.height > 0
  }
  function paintColosseumDetails(item: Scenery, x: number, y: number) {
    if (item.image !== sceneryArt('remote-colosseum')) return
    for (const detail of colosseumDetailArt) {
      if (
        item.width * ratio <= detail.minProjectedMacroWidth ||
        !sceneryAreaVisible(item, detail.target)
      )
        continue
      const image = sceneryArt(detail.sheet)
      if (!image?.complete || !image.naturalWidth) continue
      const [dx, dy, w, h] = detail.target
      ctx.save()
      ctx.globalAlpha = Math.min(1, (item.width * ratio - detail.minProjectedMacroWidth) / 768)
      ctx.drawImage(
        worldCanvasImage(image),
        x + dx * item.width,
        y + dy * item.height,
        w * item.width,
        h * item.height,
      )
      ctx.restore()
    }
  }
  function stationaryGroundLayer(
    visible: readonly WorldSectorView[],
    ambient: boolean,
    moving: boolean,
  ) {
    const effective = { x: camera.x + pan.x, y: camera.y + pan.y }
    const previous = stationaryGround
    const shift = previous && projectMapPoint(previous.camera, camera, pan, tile, width, height)
    const left = shift ? (shift.x - width / 2) * ratio : 0
    const top = shift ? (shift.y - height / 2) * ratio : 0
    const withinRaster =
      previous &&
      previous.ambient === ambient &&
      (previous.padding
        ? Math.abs(left) <= previous.padding - 2 && Math.abs(top) <= previous.padding - 2
        : !left && !top)
    if (moving && !withinRaster) return null
    // Only combine a consecutive dry run. Liquid/coast ordering is unchanged.
    let start = 0,
      end = 0,
      runStart = 0
    visible.forEach((sector, index) => {
      const origin = sectorOrigin(sector)
      const entry = cache.get(sector.id)
      const coldChartedGround =
        drawn > 0 &&
        (entry?.key !== groundKey(sector) || entry.artStale) &&
        chartedTerrain.get(`${sector.atlasColumn}:${sector.atlasRow}`)?.id === sector.id
      if (
        coldChartedGround ||
        coastField.get(sector.id)?.length ||
        (ambient &&
          liquidCells(sector).some(({ x, y }) =>
            liquidVisible(screen({ x: origin.x + x, y: origin.y + y })),
          ))
      )
        runStart = index + 1
      else if (index + 1 - runStart > end - start) {
        start = runStart
        end = index + 1
      }
    })
    const ids = visible
      .slice(start, end)
      .map(({ id }) => id)
      .join(':')
    if (previous && withinRaster && previous.ids === ids) {
      // Only the terrain bitmap follows this translation. Scenery includes
      // moving canopies and screen culling, so it keeps its original frame path.
      if (left || top) stationaryScenery = null
      return {
        ...previous,
        start,
        end,
        left: left - previous.padding,
        top: top - previous.padding,
        stationary: !left && !top,
      }
    }
    // During motion a cache miss can draw the individual sector surfaces.
    // Compositing a new viewport-sized bitmap competes with the actor frames.
    if (moving) return null
    clearStationaryGround()
    clearStationaryScenery()
    if (end - start < 4) return null
    const run = visible.slice(start, end)
    const padding = tile >= 32 ? Math.ceil(128 * ratio) : 0
    const layerWidth = canvas.width + 2 * padding
    const layerHeight = canvas.height + 2 * padding
    if (layerWidth * layerHeight > 4_000_000) return null
    const { canvas: layer, context: target } = createStaticRasterLayer(layerWidth, layerHeight)
    target.save()
    for (const sector of run) {
      const entry = cache.get(sector.id)
      const p = screen(sectorOrigin(sector))
      const surface =
        entry?.key === groundKey(sector) && !entry.artStale ? entry.ground : ground(sector)
      // Once the stage is visible, composing the viewport must not also
      // allocate a batch of per-sector projections. Use the ready rasters or
      // the existing affine draw. A walk can then warm one missing projection.
      const projected =
        tile >= 32 && ratio === 1
          ? groundProjections.get(surface, GRID_WIDTH * tile, GRID_HEIGHT * tile, ratio, 16, !drawn)
          : null
      if (projected) {
        target.setTransform(1, 0, 0, 1, 0, 0)
        target.drawImage(
          projected.canvas,
          p.x * ratio + padding + projected.left,
          p.y * ratio + padding + projected.top,
        )
        continue
      }
      target.setTransform(
        ratio * MAP_X,
        0,
        0,
        ratio * MAP_Y,
        p.x * ratio + padding,
        p.y * ratio + padding,
      )
      drawGroundSurface(target, surface, GRID_WIDTH * tile, GRID_HEIGHT * tile, ratio)
    }
    target.restore()
    stationaryGround = {
      camera: effective,
      ambient,
      layer: snapshot(layer),
      start,
      end,
      ids,
      padding,
    }
    return { ...stationaryGround, left: -padding, top: -padding, stationary: true }
  }
  const portrait = (src: string | null) => {
    if (!src) return null
    let image = portraits.get(src)
    if (!image) {
      image = new Image()
      image.onload = requestDraw
      image.onerror = requestDraw
      image.src = src
      portraits.set(src, image)
      while (portraits.size > PORTRAIT_CACHE_LIMIT) portraits.delete(portraits.keys().next().value!)
    }
    return image.complete && image.naturalWidth ? image : null
  }
  const localMotionImages = new Map<
    string,
    {
      request: AbortController
      decoded: DecodedWorldImage | null
      useHtml: boolean
    }
  >()
  const releaseLocalMotionImage = (src: string) => {
    const entry = localMotionImages.get(src)
    localMotionImages.delete(src)
    entry?.request.abort()
    entry?.decoded?.bitmap.close()
  }
  const localMotionAtlas = (src: string) => {
    if (typeof createImageBitmap !== 'function') return portrait(src)
    let saved = localMotionImages.get(src)
    if (!saved) {
      const entry = {
        request: new AbortController(),
        decoded: null as DecodedWorldImage | null,
        useHtml: false,
      }
      localMotionImages.set(src, entry)
      saved = entry
      const useHtml = () => {
        if (localMotionImages.get(src) !== entry) return
        entry.useHtml = true
        requestDraw()
      }
      void fetch(src, { cache: 'force-cache', signal: entry.request.signal, priority: 'high' })
        .then((response) => {
          if (!response.ok) throw new Error('World motion artwork could not be loaded.')
          return response.blob()
        })
        .then((blob) =>
          queueSceneryDecode(async () => {
            if (localMotionImages.get(src) !== entry) return
            try {
              const bitmap = await createImageBitmap(blob)
              if (localMotionImages.get(src) === entry) {
                entry.decoded = decodedWorldImage(src, bitmap)
                requestDraw()
              } else bitmap.close()
            } catch {
              useHtml()
            }
          }, true),
        )
        .catch(useHtml)
    }
    return saved.useHtml ? portrait(src) : saved.decoded
  }
  const travelScene =
    sectorMapEnabled && groundPlane
      ? createNewEngineTravelScene(
          canvas,
          ctx,
          groundPlane,
          indexFeaturePlacements,
          (name, version) => {
            if (!images.has(name)) load(name, version)
            return sceneryArt(name)
          },
          portrait,
          localMotionAtlas,
          (id) => loadFerryVessel(id, 'ferry-travel-hull'),
        )
      : null

  function recordSample(sample: ReturnType<WorldMotion['sample']>, now: number) {
    const selfPoint = sample.point
    canvas.dataset.cameraX = String(camera.x + pan.x)
    canvas.dataset.cameraY = String(camera.y + pan.y)
    canvas.dataset.travellerX = String(selfPoint.x)
    canvas.dataset.travellerY = String(selfPoint.y)
    if (heldDirection && sample.moving) {
      const center = mapPoint(sample.position, view.sectors, selfPoint)
      const atCenter = Math.hypot(selfPoint.x - center.x, selfPoint.y - center.y) < 1e-7
      paintedHeldStep = {
        direction: heldDirection,
        landing: atCenter ? sample.position : motion.nextLanding(now),
        point: selfPoint,
      }
    } else paintedHeldStep = null
    canvas.dataset.tileSize = String(tile)
    canvas.dataset.mapScaleX = String(MAP_X)
    canvas.dataset.mapScaleY = String(MAP_Y * deckRowScale())
  }

  function recordProjection(now: number, ended: number) {
    paintedProjections.push({
      // Native input queued during this paint still refers to the preceding
      // completed frame. The callback's start time can predate that input.
      at: Math.max(now, ended),
      camera: { ...camera },
      pan: { ...pan },
      tile,
      width,
      height,
      rowScale: deckRowScale(),
    })
    if (paintedProjections.length > 64) paintedProjections.shift()
  }

  function recordGroundCoverage(now: number, getPainted: () => Iterable<string>) {
    // Coverage and timing are collected together by the native replacement
    // check. Keep coverage opt-in independent from the single timing mode so
    // enabling one diagnostic cannot silently disable the other.
    const coverageEnabled = canvas.dataset.testGroundCoverage !== undefined
    if (timing || coverageEnabled) {
      const painted = [...getPainted()]
      canvas.dataset.paintedGroundIds = JSON.stringify(painted)
      // Record coverage at the producer boundary after this frame has finished.
      // External observers and RAF loops can miss the renderer's final mutation
      // under native load; this opt-in diagnostic has no normal-game cost.
      if (coverageEnabled && !canvas.dataset.testGroundCoverageStopped) {
        if (canvas.dataset.testGroundCoverage === '[]' && coverageFrames.length)
          coverageFrames.length = 0
        if (coverageFrames.at(-1)?.at !== now) {
          coverageFrames.push({
            at: now,
            x: camera.x + pan.x,
            y: camera.y + pan.y,
            width: canvas.clientWidth,
            height: canvas.clientHeight,
            tile,
            painted,
          })
          if (coverageFrames.length > 1200) coverageFrames.shift()
          canvas.dataset.testGroundCoverage = JSON.stringify(coverageFrames)
        }
      }
    } else if (canvas.dataset.paintedGroundIds !== undefined) delete canvas.dataset.paintedGroundIds
  }

  function nameplateLayout(
    ctx: CanvasRenderingContext2D,
    name: string,
    point: MapPoint,
    tokenScale: number,
    personRatio: number,
  ) {
    // Small serif strokes and Canvas maxWidth condensation soften identity labels.
    // Keep glyphs at a readable whole-pixel size and shorten long names instead.
    const fontSize = Math.max(11, Math.round(12 * tokenScale))
    const labelHeight = fontSize + 6
    ctx.font = `600 ${fontSize}px Arial, sans-serif`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    const maxTextWidth = Math.max(112, 180 * tokenScale) - 12
    const metricKey = `${fontSize}:${maxTextWidth}:${name}`
    let metric = nameplateMetrics.get(metricKey)
    if (!metric) {
      let label = name
      if (ctx.measureText(label).width > maxTextWidth) {
        const letters = Array.from(label)
        let low = 0,
          high = letters.length
        while (low < high) {
          const middle = Math.ceil((low + high) / 2)
          if (ctx.measureText(letters.slice(0, middle).join('') + '…').width <= maxTextWidth)
            low = middle
          else high = middle - 1
        }
        label = letters.slice(0, low).join('') + '…'
      }
      metric = { label, width: ctx.measureText(label).width + 12 }
      if (nameplateMetrics.size >= 256)
        nameplateMetrics.delete(nameplateMetrics.keys().next().value!)
      nameplateMetrics.set(metricKey, metric)
    }
    const nameWidth = Math.ceil(metric.width * personRatio) / personRatio
    const left = Math.round((point.x - nameWidth / 2) * personRatio) / personRatio
    const top = Math.round((point.y + 2 * tokenScale) * personRatio) / personRatio
    const bounds = { left, top, right: left + nameWidth, bottom: top + labelHeight }

    return { metric, bounds, fontSize }
  }

  let travelPortrait: string | null = null

  function drawTravelScene(
    current: WorldSectorView,
    sample: ReturnType<WorldMotion['sample']>,
    now: number,
    start: number,
    remoteMoving: boolean,
  ) {
    if (!travelScene) return
    if (!sectorSceneActive) {
      sectorSceneActive = true
      setFrameOutput('canvas')
      canvas.dataset.worldMapScene = 'new-engine-travel'
      canvas.dataset.worldTerrainRenderer = 'new-engine-sector-map'
      canvas.dataset.retainedGround = 'true'
    }
    const actors: SceneActor[] = []
    const nearby: string[] = []
    for (const player of view.players) {
      const point = remoteMotion.sample(player.characterId, now, camera)
      if (!point) continue
      const p = screen(point)
      if (p.x > -21 && p.x < width + 21 && p.y > -4 && p.y < height + 38)
        nearby.push(player.characterId)
      if (p.x < -42 || p.x > width + 42 || p.y < -60 || p.y > height + 90) continue
      actors.push({ id: player.characterId, point, name: player.name, image: player.imageUrl })
    }
    nearby.sort()
    const nextPlayerKey = JSON.stringify(nearby)
    if (visiblePlayerKey !== nextPlayerKey) {
      visiblePlayerKey = nextPlayerKey
      onVisiblePlayers(nearby)
    }
    for (const npc of view.npcs ?? []) {
      if (!view.sectors.some((sector) => sector.id === npc.position.sectorId)) continue
      const point =
        npcMotion.sample(npc.id, now, camera) ?? mapPoint(npc.position, view.sectors, camera)
      actors.push({
        id: `npc:${npc.id}`,
        point,
        name: npc.name,
        image: npc.motionImageUrl ?? npc.imageUrl,
        spriteUrl: npc.spriteUrl,
        npc: true,
      })
    }
    const portraitUrl = canvas.dataset.portrait ?? null
    if (travelPortrait !== portraitUrl) {
      travelPortrait = portraitUrl
      const appearance = portraitUrl ? appearanceManifestFromImageUrl(portraitUrl) : null
      for (const source of localMotionImages.keys())
        if (
          source !== appearance?.worldMotionAtlas &&
          source !== appearance?.worldDiagonalMotionAtlas
        )
          releaseLocalMotionImage(source)
    }
    if (!preview)
      actors.push({
        id: view.characterId,
        name: canvas.dataset.characterName || 'Traveller',
        image: portraitUrl,
        point: sample.point,
        self: true,
      })
    if (clickedDestination && now - clickedDestination.at >= 450) clickedDestination = null
    // The nameplates and their frame metadata must describe the same projection.
    recordSample(sample, now)
    canvas.dataset.frameStarted = String(start)
    canvas.dataset.frameNow = String(now)
    // Only the local traveller needs a native-density surface. Keep the bounded
    // stage for crowds and use the full overlay when the camera pans away.
    const { stacks, useIdentitySurface } = layoutTravelActors(actors)
    const overlay = useIdentitySurface && !preview ? identityContext : null
    const localRatio = overlay ? identityRatio : ratio
    if (identityCanvas) {
      const visibility = overlay ? '' : 'hidden'
      if (identityCanvas.style.visibility !== visibility)
        identityCanvas.style.visibility = visibility
    }
    if (overlay) {
      const feet = screen(sample.point)
      fitIdentitySurface(
        height >= 420 &&
          tile <= 96 &&
          Math.abs(feet.x - width / 2) < 32 &&
          Math.abs(feet.y - height / 2) < 32,
      )
      overlay.setTransform(1, 0, 0, 1, 0, 0)
      overlay.clearRect(0, 0, identitySurface.w, identitySurface.h)
      overlay.setTransform(
        identityRatio,
        0,
        0,
        identityRatio,
        -identitySurface.left,
        -identitySurface.top,
      )
    }
    const prepared = performance.now()
    const result = travelScene.present({
      identity: {
        context: overlay ?? ctx,
        ratio: localRatio,
        nameplate(context, name, point) {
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
      sectors: renderSectors,
      atlas: chartedTerrain,
      width,
      height,
      tile,
      ratio,
      artRevision: travelArtRevision,
      now,
      screen,
      camera,
      sample,
      stacks,
      nextLanding: motion.nextLanding(now),
      serverNow: view.serverNow + Math.max(0, now - ferryClockAt),
      showLocationLabels,
      animate,
      reduced,
      quality,
      clicked: clickedDestination,
      moving:
        sample.moving || remoteMoving || sample.point.x !== camera.x || sample.point.y !== camera.y,
    })
    hitTargets = result.hits
    const artStatus = result.terrain.textured ? 'ready' : 'loading'
    if (canvas.dataset.worldSectorArt !== artStatus) canvas.dataset.worldSectorArt = artStatus
    waitingForGroundLayer = result.terrain.waiting
    pendingGroundRefinement = false
    sectorSceneAnimated = result.animated
    sectorClipFrameRate = result.clipFrameRate
    paintedChart = result.terrain.charted
    visibleGroundIds = new Set(result.visible)
    canvas.dataset.embodiedActors = String(result.embodied)
    canvas.dataset.mapQuality = quality
    canvas.dataset.precipitation = result.precipitation
    canvas.dataset.precipitationParticles = String(result.particles)
    canvas.dataset.visiblePlayers = String(view.players.length + 1)
    const ended = performance.now()
    recordProjection(now, ended)
    if (timing) {
      Object.assign(timing, result.timing, {
        prepareMs: prepared - start,
        biomeRasters: 0,
        biomeRasterPixels: 0,
        weatherVeilBuilds: 0,
        weatherVeilPixels: 0,
        groundBuilds: result.terrain.builds,
        groundBuildMs: result.terrain.buildMs,
        sectorRastersPainted: result.terrain.painted,
        sectorRastersRetained: result.terrain.chunks,
        completedAt: ended,
      })
      canvas.dataset.renderTiming = JSON.stringify(timing)
    }
    recordGroundCoverage(now, () => result.terrain.paintedSectors)
    const cost = ended - start
    paintCost += (cost - paintCost) * 0.2
    frameTimes.push(cost)
    if (frameTimes.length > 120) frameTimes.shift()
    drawn++
    if (canvas.dataset.renderDiagnostics === 'frames' || drawn % 60 === 0)
      canvas.dataset.renderFrames = String(drawn)
    if (drawn % 60 === 0 || canvas.dataset.frameP95 === undefined) {
      const sorted = [...frameTimes].sort((a, b) => a - b)
      canvas.dataset.frameP95 = String(Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0))
      canvas.dataset.cachedSectors = String(result.terrain.chunks)
      canvas.dataset.cachedPixels = String(result.terrain.pixels)
      canvas.dataset.visibleScenery = String(result.sceneryCount)
      canvas.dataset.detailedScenery = '0'
    }
  }

  function draw(now: number, rafAt: number, remoteMoving: boolean) {
    hitTargets = []
    groundProjections.beginFrame()
    weatherVeil.beginFrame()
    const start = performance.now(),
      sample = motion.sample(now),
      previousFrame = last,
      delta = Math.min(sample.moving && !wasMoving ? 16 : 64, now - last || 16)
    timing = timingEnabled()
      ? {
          updates: 0,
          updateMs: 0,
          peerUpdateMs: 0,
          lastPeerUpdateAt: 0,
          terrainIndexes: 0,
          terrainIndexMs: 0,
          ...pendingTiming,
          frameAt: now,
          rafAt,
          startedAt: start,
          callbackDelayMs: callbackStarted - rafAt,
          groundBuilds: 0,
          groundPaintMs: 0,
          groundBuildMs: 0,
          groundResamples: 0,
          biomeRasterBuilds: 0,
          groundResampleMs: 0,
          staticRasterBuilds: 0,
          staticRasterTransfers: 0,
          walkRasterPressure,
        }
      : null
    pendingTiming = null
    if (!timing && canvas.dataset.renderTiming !== undefined) delete canvas.dataset.renderTiming
    let phaseAt = start
    last = now
    lastPaintRaf = rafAt
    const aboard = sample.position.sectorId.startsWith('ferry:')
    if (aboard !== cameraAboard) {
      // Deck and shore coordinates live in different spaces.
      cameraAboard = aboard
      camera = sample.point
      paintedProjections.length = 0
    }
    // A delayed frame must not prolong easing after the traveller has stopped.
    // Keep the capped follow step for a moving target.
    const followElapsed = sample.moving || !previousFrame ? delta : now - previousFrame
    const follow = 1 - Math.exp(-followElapsed / (sample.moving ? 90 : 54))
    const cameraWasFollowing = sample.point.x !== camera.x || sample.point.y !== camera.y
    camera = {
      x: camera.x + (sample.point.x - camera.x) * follow,
      y: camera.y + (sample.point.y - camera.y) * follow,
    }
    const cameraDx = sample.point.x - camera.x
    const cameraDy = sample.point.y - camera.y
    // Once the traveller stops, finish camera easing at the visibility limit
    // of the native-density layer instead of painting a subpixel tail.
    const projectedDy = cameraDy * deckRowScale()
    if (
      Math.hypot(cameraDx, cameraDy) < 0.001 ||
      (!sample.moving &&
        Math.hypot(cameraDx * MAP_X, projectedDy * MAP_Y) * tile * identityRatio <= 0.5)
    )
      camera = sample.point
    if (sectorMapIsActive()) {
      const current = renderSectors.find((sector) => sector.id === view.position.sectorId)
      if (current) drawTravelScene(current, sample, now, start, remoteMoving)
      return
    }
    if (sectorSceneActive) {
      sectorSceneActive = false
      sectorSceneAnimated = false
      travelScene?.clear()
      waitingForGroundLayer = false
      paintedIdentity = null
      paintedIdentityBounds = null
      if (identityCanvas) identityCanvas.style.visibility = ''
      delete canvas.dataset.worldMapScene
      delete canvas.dataset.worldSectorArt
    }
    const cameraMoving = sample.moving || sample.point.x !== camera.x || sample.point.y !== camera.y
    const movementActive = cameraMoving || remoteMoving
    // Hold cold work through keyboard receipt gaps and the final movement
    // paint. A neighbour's movement needs the same budget as our camera.
    const localMotion =
      cameraMoving || cameraWasFollowing || wasMoving || heldPreviewDestination !== null
    const deferGroundRefinement = localMotion || remoteMoving || wasRemoteMoving
    // The moving stage already paints the whole viewport. Submit its identities
    // with that frame instead of making Chromium flush a second full-size canvas.
    const movingSharedSurface =
      (quality === 'high' || (compactStage && quality === 'balanced')) &&
      identityRatio > ratio &&
      !identitySurface.compact &&
      identitySurface.w * identitySurface.h >= 1_000_000
    const shareMovingSurface =
      Boolean(identityContext) &&
      (movingSharedSurface ||
        (identityRatio === 1 &&
          (ratio === 1 ||
            ((quality === 'high' || (quality === 'balanced' && zoom === 1)) &&
              ratio >= 0.85 &&
              ratio < 1)))) &&
      deferGroundRefinement
    const returningToIdentityLayer = identityOnStage && !shareMovingSurface
    if (identityCanvas && identityOnStage !== shareMovingSurface) {
      identityCanvas.style.visibility = shareMovingSurface ? 'hidden' : ''
      identityOnStage = shareMovingSurface
    }
    const retainedIdentityContext = shareMovingSurface ? null : identityContext
    const personContext = retainedIdentityContext ?? ctx
    const personRatio = movingSharedSurface && shareMovingSurface ? ratio : identityRatio
    const current = renderSectors.find((sector) => sector.id === view.position.sectorId)
    // A movement receipt may announce a charted sector before its authority
    // window arrives. Public chart identity still proves the ground under this frame.
    const chartedFrame =
      current?.charted ??
      view.atlas?.some((sector) => sector.charted && sector.id === view.position.sectorId)
    const regionId = current?.regionId ?? 'verdant-expanse'
    const weather = view.environment.weather
    if (
      groundBlend &&
      (reduced ||
        now - groundBlend.at >= groundBlendMs ||
        cache.get(groundBlend.id)?.key !== groundBlend.key ||
        !renderSectors.some(({ id }) => id === groundBlend?.id))
    )
      finishGroundBlend()
    const chartThisFrame = new Set<string>()
    if (animate) visualMinuteOfDay = view.environment.minuteOfDay
    const windTarget = worldWindTarget(weather, regionId)
    const ambient = animate && !reduced
    const windElapsed = ambient && wind ? Math.min(250, Math.max(0, now - previousFrame)) : 0
    wind = advanceWorldWind(wind ?? { speed: windTarget, offset: 0 }, windTarget, windElapsed)
    const rainTarget = surfaceRainTarget(weather, regionId)
    surfaceRain = advanceSurfaceRain(surfaceRain ?? rainTarget, rainTarget, windElapsed)
    const surfaceWeather = { rain: surfaceRain, windSpeed: wind.speed }
    const budget = mapQualityBudgets[quality]
    const effects =
      newEngineTerrain && deferGroundRefinement && walkRasterPressure >= 16
        ? mapQualityBudgets.low
        : budget
    const richAtmosphere = effects.clouds && (width >= 600 || quality === 'high')
    const colosseum = grandDiscoveries.find((site) => site.id === 'remote-colosseum')
    if (colosseum) {
      const item = {
        x: wrappedMapX(colosseum.worldx, camera.x),
        y: colosseum.worldy,
        width: colosseum.widthTiles * tile,
        height: colosseum.heightTiles * tile,
        anchorX: colosseum.anchorX,
        anchorY: colosseum.anchorY,
      }
      for (const detail of colosseumDetailArt)
        if (
          item.width * ratio > detail.minProjectedMacroWidth &&
          sceneryAreaVisible(item, detail.target) &&
          !images.has(detail.sheet)
        )
          load(detail.sheet, 'v02')
    }
    const valley = grandDiscoveries.find((site) => site.id === 'elemental-valley')
    if (valley) {
      const item = {
        x: wrappedMapX(valley.worldx, camera.x),
        y: valley.worldy,
        width: valley.widthTiles * tile,
        height: valley.heightTiles * tile,
        anchorX: valley.anchorX,
        anchorY: valley.anchorY,
      }
      if (sceneryAreaVisible(item, [0, 0, 1, 1]))
        for (const detail of valleyDetailArt)
          if (item.width * ratio > detail.minProjectedMacroWidth && !images.has(detail.sheet))
            load(detail.sheet, 'v02')
    }
    if (
      grandDiscoveries.some((site) => site.arenaFloor) &&
      !images.has(colosseumArenaMaterial.sheet)
    )
      load(colosseumArenaMaterial.sheet, 'v01')
    const ferryFrame = current?.id.startsWith('ferry:')
      ? ferryWaterFrame(
          view.ferry?.passage,
          view.serverNow + Math.max(0, now - ferryClockAt),
          now,
          wind,
          ambient,
        )
      : null
    const chunkWidth = GRID_WIDTH * tile * MAP_X
    const chunkHeight = GRID_HEIGHT * tile * MAP_Y
    const viewport = { minX: 0, minY: 0, maxX: width, maxY: height }
    const inViewport = ({ x, y }: MapPoint, padding: number) =>
      boundsOverlap(
        { minX: x, minY: y, maxX: x + chunkWidth, maxY: y + chunkHeight },
        viewport,
        padding,
      )
    const visible = renderSectors.filter((sector) =>
      inViewport(screen(sectorOrigin(sector)), tile * 4),
    )
    // Scene receipts slide a much larger supplied terrain window around the
    // camera. Re-index when a visible sector actually changed or a newly
    // supplied sector first enters the camera; distant window additions are
    // not an input to any ground layer currently being painted.
    const nextVisibleTerrainIds = new Set(visible.map((sector) => sector.id))
    const visibleTerrainChanged =
      nextVisibleTerrainIds.size !== activeVisibleTerrainIds.size ||
      [...nextVisibleTerrainIds].some((id) => !activeVisibleTerrainIds.has(id))
    if (visibleTerrainChanged && terrainDependenciesChanged(nextVisibleTerrainIds)) {
      indexTerrain()
      loadRegionalArt()
    }
    activeVisibleTerrainIds = nextVisibleTerrainIds
    // All visible layers must fit together. Otherwise higher-resolution terrain
    // evicts the next visible layer and rebuilds the entire scene every frame.
    const budgetScale = Math.sqrt(
      7_800_000 /
        (Math.max(
          1,
          visible.reduce(
            (sum, sector) =>
              sum +
              GRID_WIDTH * GRID_HEIGHT +
              [...(featurePlacements.get(sector.id)?.values() ?? [])].reduce((area, placement) => {
                if (!placement?.bridgeStrips?.length) return area
                const bounds = bridgeBounds(placement.bridgeStrips)
                return area + bounds.width * bounds.height
              }, 0),
            0,
          ),
        ) *
          rasterTile *
          rasterTile),
    )
    const requestedScale = Math.min(ratio, Math.floor(budgetScale * 10) / 10)
    // Fractional backing pixels multiply antialiasing at each liquid-cell clip,
    // exposing dark ground as a grid. Keep each cached cell pixel-aligned while
    // retaining the existing coarse density steps and total visible-pixel budget.
    groundScale =
      Math.max(
        1,
        Math.min(Math.ceil(rasterTile * requestedScale), Math.floor(rasterTile * budgetScale)),
      ) / rasterTile
    visibleGroundIds = new Set(visible.map((sector) => sector.id))
    const backingPixels = canvas.width * canvas.height
    const cacheStationaryGround =
      !ferryFrame &&
      backingPixels > 0 &&
      backingPixels <= 4_000_000 &&
      rasterZoomAt === null &&
      (tile >= 32 ||
        (width < 600 &&
          ratio > 1 &&
          !sample.moving &&
          camera.x === sample.point.x &&
          camera.y === sample.point.y))
    if (!cacheStationaryGround) {
      clearStationaryGround()
      clearStationaryScenery()
    }
    // Visibility also admits tall scenery whose ground is beyond the viewport.
    const groundInView = (p: MapPoint) => inViewport(p, 2 / ratio)
    // Budget public terrain misses on every frame, including after asset
    // publication and arrival. The chart remains drawable while detail bakes.
    const pendingDetail = new Map<string, WorldAtlasCell>()
    let groundReadyThisFrame = false
    if (chartedFrame && !ferryFrame) {
      const waiting: { sector: WorldSectorView; key: string; distance: number }[] = []
      for (const sector of visible) {
        if (!sector.charted) continue
        const key = groundKey(sector)
        const entry = cache.get(sector.id)
        if (entry?.key === key && !entry.artStale) continue
        const chart = chartedTerrain.get(`${sector.atlasColumn}:${sector.atlasRow}`)
        const p = screen(sectorOrigin(sector))
        if (
          !chart ||
          !groundInView(p) ||
          (!deferGroundRefinement &&
            !pendingGroundRefinement &&
            (chart.id !== sector.id || sector.cells.length !== GRID_WIDTH * GRID_HEIGHT))
        )
          continue
        const dx = p.x + (GRID_WIDTH * tile * MAP_X) / 2 - width / 2
        const dy = p.y + (GRID_HEIGHT * tile * MAP_Y) / 2 - height / 2
        waiting.push({ sector, key, distance: dx * dx + dy * dy })
        pendingDetail.set(sector.id, chart)
      }
      // Replacing a usable raster after artwork arrives can wait for slices.
      // First paint, new geometry and the final zoom still need their base layer.
      const replacingUsableGround = waiting.some(
        ({ sector, key }) => cache.get(sector.id)?.key === key,
      )
      if (
        !deferGroundRefinement &&
        !pendingGroundRefinement &&
        ((waiting.length < 2 && !replacingUsableGround) || (!drawn && (width < 600 || tile >= 32)))
      ) {
        waiting.length = 0
        pendingDetail.clear()
      }
      if (movingGround) {
        const { id, key } = movingGround
        if (!waiting.some((entry) => entry.sector.id === id && entry.key === key))
          cancelMovingGround()
      }
      const refineDuringMotion =
        (quality !== 'balanced' || !localMotion) &&
        (sample.moving || remoteMoving) &&
        movingGroundBuildReady(now)
      if (waiting.length && (!deferGroundRefinement || refineDuringMotion)) {
        if (!movingGround) {
          waiting.sort((a, b) => a.distance - b.distance)
          const { sector, key } = waiting[0]!
          movingGround = { id: sector.id, key, raster: prepareGround(sector, key, true) }
        }
        if (advanceGround(movingGround.raster, 4)) {
          pendingDetail.delete(movingGround.id)
          movingGround = null
          groundReadyThisFrame = true
          clearStationaryGround()
          nextMovingGroundBuildAt = now + 250
        }
      }
    } else cancelMovingGround()
    const refittedGround =
      !deferGroundRefinement &&
      pendingDetail.size === 0 &&
      !groundReadyThisFrame &&
      !groundBlend &&
      fitCachedGround()
    pendingGroundRefinement = pendingDetail.size > 0 || groundReadyThisFrame || refittedGround
    chartRefreshBudget = deferGroundRefinement || pendingGroundRefinement ? 0 : 1
    const seaCamera = { x: camera.x + pan.x, y: camera.y + pan.y }
    const hasOpaqueGround =
      !ferryFrame &&
      chartedFrame &&
      publicGroundCoversViewport(
        visible,
        coastField,
        seaCamera,
        tile,
        width,
        height,
        view.geography === 'isola-archipelago-v1',
      )
    let groundBehindStage = false
    let gpuGround = false
    const meshSectors = new Set<string>()
    waitingForGroundLayer = false
    const canComposeCoast = Boolean(
      newEngineTerrain && chartedFrame && !ferryFrame && view.geography === 'isola-archipelago-v1',
    )
    const canRetainGround = (hasOpaqueGround || canComposeCoast) && rasterZoomAt === null
    const tiles = canRetainGround
      ? visible.flatMap((sector) => {
          const ready = cache.get(sector.id)
          // Blend an updating chunk above the unchanged meshes.
          if (groundBlend?.id === sector.id) return []
          if (newEngineTerrain && sector.cells.length !== GRID_WIDTH * GRID_HEIGHT) return []
          if (!ready || ready.key !== groundKey(sector)) return []
          const point = screen(sectorOrigin(sector))
          return [{ id: sector.id, raster: ready.ground, ...point, required: groundInView(point) }]
        })
      : []
    const warmTerrain =
      !deferGroundRefinement ||
      (now >= warmGroundAfter && walkRasterPressure < 8 && performance.now() - start < 6)
    let groundLayer
    if (newEngineTerrain) {
      try {
        groundLayer = newEngineTerrain.prepare(
          tiles,
          { width, height, ratio, chunkWidth, chunkHeight },
          warmTerrain,
        )
        gpuGround = groundLayer.visible
        if (gpuGround)
          for (const tile of tiles)
            if (tile.required && newEngineTerrain.has(tile.raster)) meshSectors.add(tile.id)
      } catch {
        disposeTerrainMeshes()
      }
    }
    if (
      !newEngineTerrain &&
      canRetainGround &&
      hasOpaqueGround &&
      !groundBlend &&
      !visible.some(
        (sector) =>
          groundInView(screen(sectorOrigin(sector))) &&
          cache.get(sector.id)?.key !== groundKey(sector),
      )
    ) {
      groundLayer = retainedGround?.present(tiles, chunkWidth, chunkHeight, ratio, warmTerrain)
    }
    if (groundLayer && warmTerrain && canRetainGround) warmGroundAfter = now + 250
    groundBehindStage = groundLayer?.visible ?? false
    waitingForGroundLayer = groundLayer?.waiting ?? false
    if (!groundBehindStage || gpuGround) retainedGround?.hide()
    const terrainRenderer = gpuGround ? 'new-engine-mesh' : 'canvas'
    if (canvas.dataset.worldTerrainRenderer !== terrainRenderer)
      canvas.dataset.worldTerrainRenderer = terrainRenderer
    if (groundBehindStage !== groundLayerActive) {
      groundLayerActive = groundBehindStage
      if (groundBehindStage) canvas.dataset.retainedGround = 'true'
      else delete canvas.dataset.retainedGround
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    openSeaVisible = false
    const gpuOcean = gpuGround && !hasOpaqueGround ? newEngineTerrain : null
    let seaLayer
    if (ferryFrame && current) {
      openSeaVisible = true
      const origin = sectorOrigin(current)
      paintFerrySea(
        ctx,
        width,
        height,
        screen({ x: origin.x + 6.5, y: origin.y + 4.5 }),
        tile,
        ferryFrame,
        quality === 'low',
        {
          pine: images.get('ferry-pine-coast'),
          cliff: images.get('ferry-cliff-coast'),
          wildlife: images.get('ferry-sea-life'),
          water: images.get('ocean-swell'),
          wake: images.get('ferry-wake'),
        },
      )
    } else if (groundBehindStage) {
      ctx.clearRect(0, 0, width, height)
    } else {
      ctx.fillStyle = current?.warpedTheme
        ? WARPED_GROUND_COLOR
        : chartedFrame
          ? '#284b57'
          : '#233d3c'
      ctx.fillRect(0, 0, width, height)
    }
    if (!ferryFrame && chartedFrame && !hasOpaqueGround) {
      openSeaVisible = true
      const material = images.get('ocean-swell')
      const paint = (context: CanvasRenderingContext2D, width: number, height: number) =>
        paintOpenSea(
          context,
          width,
          height,
          tile,
          seaCamera,
          now,
          ambient,
          surfaceWeather,
          quality === 'low' ? 18 : 48,
          material,
        )
      if (gpuOcean)
        seaLayer = gpuOcean.paintOcean(
          seaCamera,
          tile,
          `${quality}:${weather}:${ambient}:${material?.naturalWidth ?? 0}`,
          ambient ? now : null,
          paint,
        )
      else paint(ctx, width, height)
    }
    let remainingBreakers = budget.surf * 4
    const paintShoreSurf = (column: number, row: number, p: MapPoint) => {
      if (!ambient || !openSeaVisible || remainingBreakers === 0) return
      const shore = chartShore(column, row, view.geography === 'isola-archipelago-v1')
      if (!shore) return
      ctx.save()
      ctx.transform(MAP_X, 0, 0, MAP_Y, p.x, p.y)
      remainingBreakers -= paintIslandSurf(
        ctx,
        shore,
        tile,
        now,
        wrapAtlasColumn(column) * GRID_WIDTH,
        row * GRID_HEIGHT,
        surfaceWeather.windSpeed,
        remainingBreakers,
        (x, y) => liquidVisible({ x: p.x + x * tile * MAP_X, y: p.y + y * tile * MAP_Y }),
      )
      ctx.restore()
    }
    // A route/read can briefly outpace full scenery. The public chart can paint
    // dry ground immediately without changing collision, fog, or real water.
    if ((!groundBehindStage || gpuOcean) && chartedFrame && chartedTerrain.size) {
      const topLeft = world(0, 0)
      const bottomRight = world(width, height)
      const completeIds = visible.every(
        (sector) => sector.cells.length === GRID_WIDTH * GRID_HEIGHT,
      )
        ? nextVisibleTerrainIds
        : new Set(
            visible
              .filter((sector) => sector.cells.length === GRID_WIDTH * GRID_HEIGHT)
              .map((sector) => sector.id),
          )
      for (let row = Math.floor(topLeft.y / GRID_HEIGHT); row <= bottomRight.y / GRID_HEIGHT; row++)
        for (
          let column = Math.floor(topLeft.x / GRID_WIDTH);
          column <= bottomRight.x / GRID_WIDTH;
          column++
        ) {
          const key = `${wrapAtlasColumn(column)}:${row}`
          const sector = chartedTerrain.get(key) ?? islandFringes.get(key)
          if (!sector || completeIds.has(sector.id)) continue
          const p = screen({ x: column * GRID_WIDTH, y: row * GRID_HEIGHT })
          if (
            p.x > width + 1 ||
            p.x + GRID_WIDTH * tile * MAP_X < -1 ||
            p.y > height + 1 ||
            p.y + GRID_HEIGHT * tile * MAP_Y < -1
          )
            continue
          ctx.save()
          ctx.transform(MAP_X, 0, 0, MAP_Y, p.x, p.y)
          let edges = chartCoasts.get(sector.id)
          if (!edges) {
            edges =
              sector.regionId === ASTERWAKE_REGION_ID || view.geography === 'isola-archipelago-v1'
                ? []
                : publicCoastEdges(
                    sector.column,
                    sector.row,
                    (c, r) => chartedTerrain.has(`${c}:${r}`),
                    (x, y) => sector.waterTiles?.[y * GRID_WIDTH + x] ?? '.',
                  )
            chartCoasts.set(sector.id, edges)
          }
          const address = { atlasColumn: sector.column, atlasRow: sector.row }
          if (edges.length)
            paintCoastSea(
              ctx,
              edges,
              tile,
              now,
              false,
              edges.length,
              sector.regionId,
              0,
              0,
              address,
            )
          if (!cache.get(sector.id)?.publicSurface) chartThisFrame.add(sector.id)
          paintChartGround(ctx, sector)
          ctx.restore()
          paintShoreSurf(sector.column, sector.row, p)
        }
    }
    // Use bilinear sampling for the balanced stage where the compositor has
    // to resample moving scenery or a zoomed-out, high-DPI phone view.
    const overview = tile < 32
    const phoneOverview = width < 600 && overview
    if (quality === 'balanced' && (movementActive || (phoneOverview && ratio > 1))) {
      ctx.imageSmoothingQuality = 'low'
    } else {
      ctx.imageSmoothingQuality = movementActive || quality === 'low' ? 'medium' : 'high'
    }
    const projection =
      !groundBehindStage &&
      cacheStationaryGround &&
      !groundBlend &&
      !groundReadyThisFrame &&
      !refittedGround &&
      !pendingDetail.size
        ? stationaryGroundLayer(visible, ambient, deferGroundRefinement)
        : null
    // With ambient animation disabled, still give deferred stationary ground
    // one idle paint after the camera snaps to the destination.
    if (
      !groundBehindStage &&
      cameraWasFollowing &&
      !cameraMoving &&
      cacheStationaryGround &&
      !projection
    )
      pendingGroundRefinement = true
    if (timing) {
      timing.retainedGround = groundBehindStage ? 1 : 0
      timing.projectedGroundSectors = projection?.layer ? projection.end - projection.start : 0
      timing.projectedGroundPixels = projection?.layer
        ? projection.layer.width * projection.layer.height
        : 0
    }
    if (timing) {
      const ended = performance.now()
      timing.prepareMs = ended - phaseAt
      phaseAt = ended
    }
    const cacheScenery =
      width < 600 &&
      tile < 32 &&
      ratio > 1 &&
      (groundBehindStage ? !cameraMoving : projection?.layer && projection.stationary) &&
      !sample.moving
    const cachedScenery = cacheScenery ? stationaryScenery : null
    const scenery = cachedScenery ?? []
    const docks = visible.flatMap((sector) => {
      const landmark = sector.landmarks.find(({ id }) => isFerryTerminalLandmark(id))
      if (!landmark) return []
      const north =
        landmark.id === 'north-shore:ferry-terminal' || sector.id === FERRY_NORTH_DOCK.sectorId
      const asterwake = sector.id === FERRY_ASTERWAKE_DOCK.sectorId
      const shoreSide = sector.ferryDock?.shoreSide ?? (north ? 'north' : 'south')
      const origin = sectorOrigin(sector)
      return [
        {
          sectorId: sector.id,
          x: origin.x + landmark.x + 0.5,
          y: origin.y + landmark.y + 0.5,
          shoreSide,
          port: landmark.id.startsWith('isola-port:')
            ? null
            : asterwake
              ? ('asterwake' as const)
              : north
                ? ('north-shore' as const)
                : sector.charted
                  ? ('mainland' as const)
                  : ('uncharted' as const),
        },
      ]
    })
    const pierTerrainAt = (point: MapPoint, domain: string) => {
      const column = Math.floor(point.x / GRID_WIDTH)
      const row = Math.floor(point.y / GRID_HEIGHT)
      const x = Math.floor(point.x - column * GRID_WIDTH)
      const y = Math.floor(point.y - row * GRID_HEIGHT)
      const sector = renderSectors.find((candidate) => {
        if (mapSceneDomain(candidate) !== domain) return false
        const origin = sectorOrigin(candidate)
        return origin.x === column * GRID_WIDTH && origin.y === row * GRID_HEIGHT
      })
      const cell = sector?.cells.find((cell) => cell.x === x && cell.y === y)
      if (cell) return isWaterTerrain(cell.terrain)
      if (domain !== 'atlas' || !chartedTerrain.size || row < 0 || row >= ATLAS_ROWS) return false
      const chart = chartedTerrain.get(`${wrapAtlasColumn(column)}:${row}`)
      return !chart || isWaterTerrain((chart.oceanTiles ?? chart.waterTiles)?.[y * GRID_WIDTH + x])
    }
    const piers = docks.flatMap((dock) => {
      const sector = visible.find(({ id }) => id === dock.sectorId)!
      const domain = mapSceneDomain(sector)
      const pier = ferryPierPlacement(dock, dock.shoreSide, (point) => pierTerrainAt(point, domain))
      return pier
        ? [
            {
              dock,
              pier,
              bounds: ferryPierScreenBounds(pier, screen, tile),
              side: pier.mooringSide,
            },
          ]
        : []
    })
    const dockBySector = new Map(docks.map((dock) => [dock.sectorId, dock]))
    const bridgeBanks: MapPoint[] = []
    if (!cachedScenery) {
      for (const sector of visible) {
        for (const placement of featurePlacements.get(sector.id)?.values() ?? []) {
          const deck = placement?.deck
          if (!deck) continue
          for (const sign of [-1, 1]) {
            const bank = { ...deck.point }
            bank[deck.along] += (sign * deck.span) / 2
            if (sector.charted) bank.x = wrappedMapX(bank.x, camera.x)
            bridgeBanks.push(screen(bank))
          }
        }
      }
    }
    const addScenery = (item: Scenery) => {
      const p = screen(item)
      const anchorX = item.anchorX ?? 0.5
      const anchorY = item.anchorY ?? 1
      const left = p.x - item.width * (item.mirror ? 1 - anchorX : anchorX)
      if (
        left + item.width <= 0 ||
        left >= width ||
        p.y + item.height * (1 - anchorY) <= 0 ||
        p.y - item.height * anchorY >= height
      )
        return
      // Only test visible trees against bridge approaches. The wide view
      // supplies a large apron of scenery outside the actual viewport.
      if (
        item.tree &&
        bridgeBanks.some(
          (bank) =>
            bank.y < p.y &&
            bank.y > p.y - item.height * (anchorY - 0.12) &&
            bank.x > left + item.width * 0.18 - tile * 0.18 &&
            bank.x < left + item.width * 0.82 + tile * 0.18,
        )
      )
        return
      scenery.push(item)
    }
    const needsSummitDetail = (feature: (typeof mountains)[number]) =>
      quality !== 'low' &&
      (feature.index === 1 || feature.index === 5) &&
      feature.heightTiles * tile * ratio > 384 &&
      sceneryAreaVisible(
        {
          x: feature.charted ? wrappedMapX(feature.x, camera.x) : feature.x,
          y: feature.y,
          width: feature.widthTiles * tile,
          height: feature.heightTiles * tile,
          anchorX: 0.5,
          anchorY: 0.94,
        },
        [0, 0, 1, 1],
      )
    if (mountains.some(needsSummitDetail) && !images.has('mountains-hd'))
      load('mountains-hd', 'v02')
    const hdMountains = sceneryArt('mountains-hd')
    const mountainSheet = sceneryArt('mountains')
    const livingTrees = sceneryArt('living-trees'),
      buildings = sceneryArt('buildings'),
      props = sceneryArt('props'),
      paintedLandmarks = sceneryArt('painterly-landmarks'),
      regionalOutcrops = sceneryArt('regional-outcrops'),
      winterArt = images.get(WINTER_ART),
      settlementArt = images.get('regional-settlements'),
      umbralBuildings = sceneryArt('umbral-cardinal-buildings'),
      hamletBuildings = images.get('hamlet-buildings'),
      winterHamletBuildings = images.get('hamlet-buildings-winter'),
      warpedLandmarks = images.get('warped-landmarks'),
      warpedRefuges = images.get('warped-refuges'),
      roundedOutcrops = sceneryArt('rounded-outcrops'),
      paintedWildlife = sceneryArt('painterly-wildlife'),
      paintedWildlifeExtra = sceneryArt('painterly-wildlife-extra')
    // Wind and culling follow the camera each frame. Species and growth can
    // be reused until terrain, available artwork, dock clearances or scale change.
    const availableTreeArt = [livingTrees, paintedLandmarks, roundedOutcrops, regionalOutcrops]
      .map((image) => (image?.complete ? image.naturalWidth : 0))
      .join(',')
    const woodlandKey = `${tile}:${availableTreeArt}:${docks.map(({ x, y }) => `${x},${y}`).join(';')}`
    // One affordable projection can be warmed during a longer walk. Its
    // subsequent paints are simple translations instead of nine affine draws.
    let prepareProjection =
      movementActive &&
      tile >= 32 &&
      !movingGround &&
      !groundReadyThisFrame &&
      movingGroundBuildReady(now)
    let waterCells = 0,
      wildlifeCount = 0,
      coastEdges = 0,
      wildlifeWalking = 0
    if (!cachedScenery) {
      if (mountainSheet?.complete && mountainSheet.naturalWidth) {
        for (const feature of mountains) {
          const detail =
            hdMountains?.complete && hdMountains.naturalWidth && needsSummitDetail(feature)
          addScenery({
            x: feature.charted ? wrappedMapX(feature.x, camera.x) : feature.x,
            y: feature.y,
            width: tile * feature.widthTiles,
            height: tile * feature.heightTiles,
            image: detail ? hdMountains! : mountainSheet,
            index: detail ? (feature.index === 1 ? 0 : 1) : feature.index,
            columns: detail ? 2 : 4,
            rows: detail ? 1 : 3,
            anchorX: 0.5,
            anchorY: 0.94,
            tree: false,
            grandFeature: true,
          })
        }
      }
      for (const discovery of [...grandDiscoveries, ...oceanDiscoveries]) {
        const image = sceneryArt(discovery.sheet)
        if (!image?.complete || !image.naturalWidth) continue
        addScenery({
          x: wrappedMapX(discovery.worldx, camera.x),
          y: discovery.worldy,
          width: discovery.widthTiles * tile,
          height: discovery.heightTiles * tile,
          image,
          index: discovery.index,
          columns: discovery.columns,
          rows: discovery.rows,
          anchorX: discovery.anchorX,
          anchorY: discovery.anchorY,
          tree: false,
          grandFeature: !('coastSide' in discovery),
          oceanFeature: 'coastSide' in discovery,
          ...('arenaFloor' in discovery ? { arenaFloor: discovery.arenaFloor } : {}),
          ...('waterfall' in discovery
            ? { waterfall: discovery.waterfall, waterfallStyle: 'grand' as const }
            : {}),
        })
      }
    }
    for (const [index, sector] of visible.entries()) {
      const origin = sectorOrigin(sector),
        p = screen(origin)
      const groundPaintStarted = timing ? performance.now() : 0
      if (ferryFrame && sector.id === current?.id) {
        paintFerryHull(
          ctx,
          (x, y) => screen({ x: origin.x + x, y: origin.y + y }),
          tile,
          ferryFrame,
          quality === 'low',
          loadFerryVessel(sector.id),
          images.get('ferry-wake'),
        )
      } else if (
        !groundBehindStage &&
        projection?.layer &&
        index >= projection.start &&
        index < projection.end
      ) {
        if (index === projection.start) {
          ctx.save()
          ctx.setTransform(1, 0, 0, 1, 0, 0)
          // These rasters already match the backing density. Place them on
          // device pixels so a moving camera does not resample the terrain.
          ctx.drawImage(projection.layer, Math.round(projection.left), Math.round(projection.top))
          ctx.restore()
        }
      } else if (!groundBehindStage || (gpuGround && !meshSectors.has(sector.id))) {
        ctx.save()
        ctx.transform(MAP_X, 0, 0, MAP_Y, p.x, p.y)
        // The cached Asterwake shore carries its own shallows through the inlets.
        if (sector.regionId !== ASTERWAKE_REGION_ID && view.geography !== 'isola-archipelago-v1')
          coastEdges += paintCoastSea(
            ctx,
            coastField.get(sector.id) ?? [],
            tile,
            now,
            false,
            16 - coastEdges,
            sector.regionId,
            0,
            wind.speed,
            sector,
          )
        const chart = pendingDetail.get(sector.id)
        const cached = chart ? cache.get(sector.id) : undefined
        // An art-only refresh can still use the exact same device-aligned
        // terrain. Geometry changes use the trusted current chart instead.
        const retained = cached && cached.key === groundKey(sector) ? cached.ground : undefined
        if (chart && !retained) {
          chartThisFrame.add(sector.id)
          paintChartGround(ctx, chart)
        } else if (groundInView(p)) {
          const surface = retained ?? ground(sector)
          // Cache at settled scale, including the phone overview. While moving or zooming
          // draw existing surfaces directly until the new raster size is ready.
          const desktopOverview = tile < 32 && width >= 600
          const projectionLimit = desktopOverview ? 96 : 16
          const blend = groundBlend?.id === sector.id ? groundBlend : null
          if (blend) {
            if ('charted' in blend.from) paintChartGround(ctx, blend.from, false)
            else drawGroundSurface(ctx, blend.from, GRID_WIDTH * tile, GRID_HEIGHT * tile, ratio)
            ctx.globalAlpha = Math.min(1, Math.max(0, (now - blend.at) / groundBlendMs))
            if (timing) timing.groundBlendAlpha = ctx.globalAlpha
          }
          const canProject =
            !blend && rasterZoomAt === null && (tile >= 32 || desktopOverview || ratio > 1)
          let projected = canProject
            ? groundProjections.get(
                surface,
                GRID_WIDTH * tile,
                GRID_HEIGHT * tile,
                ratio,
                projectionLimit,
                !deferGroundRefinement && !groundReadyThisFrame && !refittedGround,
              )
            : null
          if (canProject && !projected && prepareProjection && performance.now() - start < 6) {
            prepareProjection = false
            projected = groundProjections.get(
              surface,
              GRID_WIDTH * tile,
              GRID_HEIGHT * tile,
              ratio,
              projectionLimit,
            )
          }
          if (projected) {
            ctx.setTransform(1, 0, 0, 1, 0, 0)
            ctx.drawImage(
              projected.canvas,
              Math.round(p.x * ratio) + projected.left,
              Math.round(p.y * ratio) + projected.top,
            )
          } else drawGroundSurface(ctx, surface, GRID_WIDTH * tile, GRID_HEIGHT * tile, ratio)
        }
        ctx.restore()
      }
      if (
        !ferryFrame &&
        groundInView(p) &&
        sector.atlasColumn !== undefined &&
        sector.atlasRow !== undefined &&
        sector.charted
      )
        paintShoreSurf(sector.atlasColumn, sector.atlasRow, p)
      if (timing) timing.groundPaintMs! += performance.now() - groundPaintStarted
      if (!cachedScenery && !sector.id.startsWith('ferry:')) {
        const saved = woodland.get(sector)
        const reusable = saved?.key === woodlandKey && saved.originX === origin.x
        const items: Scenery[] = reusable ? saved.items : []
        if (!reusable) {
          const mixedTreeRegions = biomeField.get(sector.id)?.treeRegions
          const edgeCells = warpedEdges.get(sector.id)?.cells
          const denseRidge = denseMountainRidge(sector)
          const shore =
            sector.charted && sector.atlasColumn !== undefined && sector.atlasRow !== undefined
              ? chartShore(
                  sector.atlasColumn,
                  sector.atlasRow,
                  view.geography === 'isola-archipelago-v1',
                )
              : undefined
          const denseCanopy =
            sector.warpedTheme && sector.cells.filter(({ terrain }) => terrain === 't').length >= 14
          for (const cell of sector.cells) {
            if (
              sector.landscape === 'wildflowers' &&
              cell.terrain === '.' &&
              paintedLandmarks?.complete &&
              paintedLandmarks.naturalWidth &&
              hashString(`${sector.id}:${cell.x}:${cell.y}`) % 5 === 0
            ) {
              items.push({
                x: origin.x + cell.x + 0.5,
                y: origin.y + cell.y + 0.75,
                width: tile * 1.15,
                height: tile * 1.1,
                image: paintedLandmarks,
                index: 7,
                columns: 4,
                rows: 2,
                tree: false,
              })
            }
            if (cell.terrain !== 't' && cell.terrain !== '#') continue
            if (shore && shore(cell.x + 0.5, cell.y + 0.75) < 0.71) continue
            // Open the dock itself and its view-side approach across sector seams.
            if (
              docks.some((dock) => {
                const dx = origin.x + cell.x + 0.5 - dock.x
                const dy = origin.y + cell.y + 0.5 - dock.y
                return (
                  Math.abs(dx) + Math.abs(dy) <= 3 ||
                  (dx + dy > 0 && dx + dy <= 6 && Math.abs(dx - dy) <= 3)
                )
              })
            )
              continue
            if (denseRidge && cell.terrain === '#' && !drawMountainScree(sector.id, cell.x, cell.y))
              continue
            // Keep the viewing side of surveyed private landmarks clear of
            // canopy. Ground and walkability retain their authoritative terrain.
            if (
              cell.terrain === 't' &&
              sector.warpedTheme &&
              sector.landmarks.some((landmark) => {
                const dx = cell.x - landmark.x
                const dy = cell.y - landmark.y
                return (
                  landmark.warpedArt !== undefined &&
                  dx + dy >= 0 &&
                  dx + dy <= 3 &&
                  Math.abs(dx - dy) <= 2
                )
              })
            )
              continue
            const rock = cell.terrain === '#'
            const coastal = sector.regionId === ASTERWAKE_REGION_ID
            const gildroot = sector.id === ASTERWAKE_GOLDEN_TREE.sectorId
            if (
              gildroot &&
              Math.abs(cell.x - ASTERWAKE_GOLDEN_TREE.x) <= 1 &&
              Math.abs(cell.y - ASTERWAKE_GOLDEN_TREE.y) <= 1
            )
              continue
            const wx = origin.x + cell.x
            const wy = origin.y + cell.y
            if (rock) {
              const seed = hashString(`outcrop:${sector.id}:${cell.x}:${cell.y}`)
              const regionPair = sector.warpedTheme ? 6 : regionalRockPair[sector.regionId]
              const sheet = regionPair === undefined ? roundedOutcrops : regionalOutcrops
              if (!sheet?.naturalWidth) continue
              const edgeMask = edgeCells?.get(`${cell.x}:${cell.y}`)
              if (sector.warpedTheme && (edgeMask ? seed % 5 !== 0 : seed % 5 > 2)) continue
              const scale = denseRidge
                ? 0.48 + (seed % 7) * 0.045
                : sector.warpedTheme
                  ? 0.63 + (seed % 6) * 0.095
                  : 1
              items.push({
                x: wx + 0.5,
                y: wy + 0.5,
                width: tile * (regionPair === undefined ? 1.12 : 1.5) * scale,
                height: tile * scale,
                image: sheet,
                index: regionPair === undefined ? seed % 4 : regionPair + (seed % 2),
                columns: regionPair === undefined ? 2 : 4,
                rows: 2,
                anchorY: regionPair === undefined ? 0.65 : 477 / 512,
                tree: false,
                rock: true,
              })
              continue
            }
            if (!livingTrees?.naturalWidth) continue
            const canopy = sector.warpedTheme
              ? forestCanopy(sector.id, cell.x, cell.y, sector.warpedTheme)
              : undefined
            if (denseCanopy && canopy && !canopy.visible) continue
            const anchored =
              Boolean(mixedTreeRegions) ||
              Boolean(sector.townId) ||
              sector.landmarks.some((l) => Math.abs(l.x - cell.x) + Math.abs(l.y - cell.y) <= 3)
            const pose = vegetationPose(
              sector.warpedTheme ? sector.id : 'public',
              wx,
              wy,
              anchored,
              Boolean(sector.warpedTheme),
            )
            const mixedTreeRegion = mixedTreeRegions?.get(cell)
            const localSpecies = coastal
              ? gildroot && hashString(`${sector.id}:${cell.x}:${cell.y}`) % 3 !== 0
                ? 0
                : mainlandTreeIndex('hollow-coast', wx, wy)
              : mainlandTreeIndex(
                  mixedTreeRegion ?? sector.regionId,
                  wx,
                  wy,
                  Boolean(mixedTreeRegion),
                )
            const index =
              groveCompanion(sector.landscape, wx, wy) ??
              (sector.landscape && sector.landscape !== 'wildflowers'
                ? signatureGroveTree[sector.landscape]
                : (canopy?.index ?? localSpecies ?? 0))
            const scale = (mixedTreeRegion ? 0.84 : 1) * pose.scale * (canopy?.scale ?? 1)
            items.push({
              x: wx + 0.5 + pose.x + (canopy?.x ?? 0),
              y: wy + 0.75 + pose.y + (canopy?.y ?? 0),
              width: tile * (canopy?.width ?? 1.9) * scale,
              height: tile * (canopy?.height ?? 2.8) * scale,
              image: livingTrees,
              index,
              columns: 4,
              rows: 2,
              anchorX: 0.5,
              anchorY: 488 / 512,
              tree: true,
              windFlex: treeFlex(sector.id, wx, wy, index) || undefined,
            })
          }
          for (const item of items)
            if (item.windFlex !== undefined)
              item.windSeed = hashString(`${item.x}:${item.y}:${item.index}`)
          woodland.set(sector, { key: woodlandKey, originX: origin.x, items })
        }
        for (const item of items) addScenery(item)
      }
      for (const building of cachedScenery ? [] : (sector.buildings ?? [])) {
        const wall = crownWallArt(building)
        if (wall) {
          const image = images.get(wall.sheet)
          if (!image?.complete || !image.naturalWidth) continue
          for (const segment of crownWallSegments(building)) {
            addScenery({
              x: origin.x + segment.x,
              y: origin.y + segment.y,
              width: tile * (segment.axis === 'x' ? segment.length * MAP_X : 0.3),
              height: tile * (segment.axis === 'y' ? segment.length * MAP_Y + 0.65 : 0.85),
              wall: segment,
              image,
              index: wall.index,
              columns: wall.columns,
              rows: wall.rows,
              anchorX: 0.5,
              anchorY: segment.axis === 'x' ? 0.87 : 0.58,
              tree: false,
            })
          }
          continue
        }
        const winterIndex =
          winterArt?.complete && winterArt.naturalWidth
            ? winterBuildingIndex(sector, building)
            : undefined
        const point = {
          x: origin.x + building.x + building.width / 2,
          y: origin.y + building.y + building.height,
        }
        const dwellingScale = building.propIndex === undefined && building.artIndex < 10 ? 0.84 : 1
        const width = tile * (building.width + building.height) * 0.85 * dwellingScale
        if (winterIndex !== undefined && winterArt) {
          addScenery({
            ...point,
            width,
            height: width * WINTER_ATLAS_ASPECT,
            image: winterArt,
            index: winterIndex,
            columns: 4,
            rows: 1,
            anchorX: 0.5,
            anchorY: 306 / 336,
            tree: false,
            forge: winterIndex === 1,
            chimney: winterChimneys[winterIndex],
          })
          continue
        }
        if (
          sector.regionId === 'umbral-march' &&
          !sector.warpedTheme &&
          building.propIndex === undefined &&
          building.artIndex < 9 &&
          umbralBuildings?.naturalWidth
        ) {
          addScenery({
            ...point,
            width,
            height: width,
            image: umbralBuildings,
            index: hashString(building.id) % 4,
            columns: 4,
            rows: 1,
            anchorX: 0.5,
            anchorY: 487 / 512,
            tree: false,
          })
          continue
        }
        const architecture = townArchitectureArt(sector, building)
        if (architecture) {
          const image = images.get(architecture.sheet)
          if (image?.complete && image.naturalWidth) {
            const size = width * (building.artIndex >= 10 ? 1.2 : 1.08)
            addScenery({
              ...point,
              width: size,
              height: size * architecture.aspect,
              image,
              index: architecture.index,
              columns: architecture.columns,
              rows: architecture.rows,
              anchorX: architecture.anchorX,
              anchorY: architecture.anchorY,
              tree: false,
            })
            continue
          }
          if (building.artIndex >= 10) continue
        }
        const regionalIndex =
          settlementArt?.complete && settlementArt.naturalWidth
            ? regionalBuildingIndex(sector, building)
            : undefined
        if (regionalIndex !== undefined && settlementArt) {
          const size = width * (sector.id === sector.townId ? 1.28 : 1.12)
          addScenery({
            ...point,
            width: size,
            height: size * WORLD_STRUCTURE_ASPECT,
            image: settlementArt,
            index: regionalIndex,
            columns: 4,
            rows: 2,
            anchorX: 0.5,
            anchorY: WORLD_STRUCTURE_FLOOR,
            tree: false,
            forge: regionalIndex === 3,
            chimney: settlementChimneys[regionalIndex],
          })
          continue
        }
        const asset = building.propIndex === undefined ? buildings : props
        if (!asset?.complete || !asset.naturalWidth) continue
        const contact =
          building.propIndex === undefined
            ? ([0.5, 486 / 512] as const)
            : legacyStructureContact('props', building.propIndex)
        addScenery({
          ...point,
          width,
          height:
            building.propIndex === undefined
              ? tile * (building.height + 2) * dwellingScale
              : tile * (building.width + building.height) * 0.85,
          image: asset,
          index: building.propIndex ?? building.artIndex,
          columns: building.propIndex === undefined ? 3 : 4,
          rows: building.propIndex === undefined ? 3 : 2,
          ...(contact ? { anchorX: contact[0], anchorY: contact[1] } : {}),
          tree: false,
        })
      }
      if (!cachedScenery)
        for (const prop of dressing.get(sector) ?? []) {
          const image = sceneryArt(prop.sheet)
          if (!image?.complete || !image.naturalWidth) continue
          const verge = prop.sheet === 'wild-verges'
          const townLight =
            prop.sheet === 'town-centres-north' || prop.sheet === 'town-centres-south'
              ? prop.sheet
              : undefined
          const size =
            tile *
            (verge ? 0.63 : prop.sheet === 'settlement-dressing' ? 0.8 : 1.35) *
            (prop.scale ?? 1)
          addScenery({
            x: origin.x + prop.x + 0.5,
            y: origin.y + prop.y + 0.55,
            width: size,
            height: size,
            image,
            index: prop.index,
            columns: prop.sheet === 'regional-scenery' || prop.sheet === 'void-realm-sites' ? 4 : 2,
            rows: 2,
            anchorY: 0.94,
            tree: false,
            voidGlimmer: prop.glow,
            townLight,
            windFlex: verge ? 0.34 : undefined,
          })
        }
      // Landmark structures share scenery depth/culling and identity occlusion.
      // Painting them after the character pass would hide someone on a bridge/anchor.
      if (!cachedScenery)
        for (const landmark of sector.landmarks) {
          if (landmark.id === ASTERWAKE_GOLDEN_TREE_ID) {
            const oak = sceneryArt('gildroot-oak')
            if (oak?.complete && oak.naturalWidth)
              addScenery({
                x: origin.x + ASTERWAKE_GOLDEN_TREE.x + 0.5,
                y: origin.y + ASTERWAKE_GOLDEN_TREE.y + 0.9,
                width: tile * 12,
                height: tile * 12 * (oak.naturalHeight / oak.naturalWidth),
                image: oak,
                index: 0,
                columns: 1,
                rows: 1,
                anchorX: 0.5,
                anchorY: 0.95,
                tree: false,
                grandFeature: true,
              })
            continue
          }
          if (isFerryTerminalLandmark(landmark.id)) {
            const dock = dockBySector.get(sector.id)!
            const northReach = dock.port === 'asterwake'
            const terminal =
              (landmark.id.startsWith('isola-port:')
                ? images.get('isola-ferry-terminal')
                : undefined) ??
              (sector.warpedTheme ? images.get('ferry-void-terminal') : undefined) ??
              (northReach ? images.get('asterwake-ferry-terminal') : undefined) ??
              images.get('ferry-terminal')
            if (terminal?.complete && terminal.naturalWidth) {
              const size = tile * (northReach ? 2.95 : 2.65)
              addScenery({
                x:
                  dock.x +
                  (dock.shoreSide === 'west' ? 0.76 : dock.shoreSide === 'east' ? -0.76 : 0),
                y: dock.y + (dock.shoreSide === 'north' ? 0.74 : -0.36),
                width: size,
                height: (size * terminal.naturalHeight) / terminal.naturalWidth,
                image: terminal,
                index: 0,
                columns: 1,
                rows: 1,
                anchorX: 0.5,
                anchorY: 0.95,
                tree: false,
              })
            }
            continue
          }
          if (!props?.complete || !props.naturalWidth) continue
          if (sector.id.startsWith('ferry:')) continue

          if (landmark.warpedArt !== undefined && landmark.sceneryIndex !== 4) {
            const asset = landmark.warpedArt < 6 ? warpedLandmarks : warpedRefuges
            if (asset?.complete && asset.naturalWidth) {
              const size =
                tile *
                landmarkArtSize(
                  sector,
                  landmark,
                  landmark.kind === 'hamlet' || landmark.kind === 'ruin' ? 3 : 2.55,
                )
              addScenery({
                x: origin.x + landmark.x + 0.5,
                y: origin.y + landmark.y + 0.67,
                width: size,
                height: size * WORLD_STRUCTURE_ASPECT,
                image: asset,
                index: landmark.warpedArt % 6,
                columns: 3,
                rows: 2,
                anchorX: 0.5,
                anchorY: WORLD_STRUCTURE_FLOOR,
                tree: false,
                chimney: warpedChimneys[landmark.warpedArt],
              })
              continue
            }
          }
          if (landmark.id === OFFSHORE_DISCOVERY.towerLandmarkId) {
            if (!buildings?.complete || !buildings.naturalWidth) continue
            const size = tile * landmarkArtSize(sector, landmark, 1.55)
            addScenery({
              x: origin.x + landmark.x + 0.5,
              y: origin.y + landmark.y + 0.5,
              width: size,
              height: size,
              image: buildings,
              index: 8,
              columns: 3,
              rows: 3,
              anchorX: 0.5,
              anchorY: 486 / 512,
              tree: false,
            })
            continue
          }
          const hamlet =
            sector.charted && landmark.kind === 'hamlet'
              ? hamletFamilyIndex(landmark.name)
              : undefined
          const hamletArt =
            sector.regionId === WINTER_ART &&
            winterHamletBuildings?.complete &&
            winterHamletBuildings.naturalWidth
              ? winterHamletBuildings
              : hamletBuildings
          if (hamlet !== undefined && hamletArt?.complete && hamletArt.naturalWidth) {
            const size = tile * 3.2
            addScenery({
              x: origin.x + landmark.x + 0.5,
              y: origin.y + landmark.y + 0.67,
              width: size,
              height: size * WORLD_STRUCTURE_ASPECT,
              image: hamletArt,
              index: hamlet,
              columns: 2,
              rows: 2,
              anchorX: 0.5,
              anchorY: WORLD_STRUCTURE_FLOOR,
              tree: false,
            })
            continue
          }
          const scenic =
            landmark.sceneryIndex !== undefined &&
            paintedLandmarks?.complete &&
            paintedLandmarks.naturalWidth
          const placement = featurePlacements.get(sector.id)?.get(landmark.id)
          if (placement === null) continue
          const privateTread =
            placement?.deck && sector.warpedTheme ? voidTerrainIndex[sector.warpedTheme] : undefined
          const grandIndex =
            placement?.underpass && privateTread === undefined
              ? grandBridgeArt(sector, placement.span ?? 0)
              : undefined
          const grand = images.get('grand-bridges')
          const grandReady = grandIndex !== undefined && grand?.complete && grand.naturalWidth
          const discoveryBridge = placement?.underpass
            ? grandBridgeDiscoveryArt(sector, placement.span ?? 0)
            : undefined
          const discoveryImage = discoveryBridge && images.get(discoveryBridge.sheet)
          const discoveryReady =
            discoveryBridge && discoveryImage?.complete && discoveryImage.naturalWidth
          const lavaFalls = placement?.fallMaterial === 'lava'
          const falls = images.get(
            lavaFalls ? 'lavafalls' : sector.warpedTheme ? 'void-waterfalls' : 'waterfalls',
          )
          const fallsReady =
            landmark.sceneryIndex === 4 && placement && falls?.complete && falls.naturalWidth
          if (landmark.sceneryIndex === 4 && !fallsReady) continue
          const asset = discoveryReady
            ? discoveryImage!
            : grandReady
              ? grand!
              : fallsReady
                ? falls!
                : scenic
                  ? paintedLandmarks!
                  : props
          const index =
            privateTread !== undefined
              ? privateTread
              : discoveryReady
                ? discoveryBridge.index
                : grandReady
                  ? grandIndex!
                  : fallsReady
                    ? lavaFalls
                      ? 0
                      : sector.warpedTheme
                        ? sector.warpedTheme === 'amber'
                          ? 2
                          : ['amethyst', 'fracture', 'wayfarer'].includes(sector.warpedTheme)
                            ? 1
                            : 0
                        : waterfallArt(sector.regionId)
                    : scenic
                      ? landmark.sceneryIndex
                      : landmarkProps[landmark.kind]
          if (index === undefined) continue
          const ordinarySize = landmark.kind === 'bridge' ? 2.7 : scenic ? 2.4 : 1.55
          const size = tile * landmarkArtSize(sector, landmark, ordinarySize)
          const deckProfile = discoveryReady ? 'causeway' : grandIndex === 1 ? 'timber' : 'stone'
          const adjusted =
            placement?.deck && (discoveryReady || grandReady)
              ? {
                  ...placement,
                  source: undefined,
                }
              : placement && fallsReady && lavaFalls
                ? {
                    ...placement,
                    width: 2.65,
                    height: 2.65,
                    anchorX: 0.49,
                    anchorY: 0.9,
                    source: undefined,
                  }
                : placement
          const deck = adjusted?.deck && {
            ...adjusted.deck,
            profile: (privateTread !== undefined
              ? 'crystal'
              : discoveryReady || grandReady
                ? deckProfile
                : 'footbridge') as BridgeDeck['profile'],
          }
          const contact =
            !adjusted && asset === props ? legacyStructureContact('props', index) : undefined
          addScenery({
            x: adjusted
              ? sector.charted
                ? wrappedMapX(adjusted.point.x, camera.x)
                : adjusted.point.x
              : origin.x + landmark.x + 0.5,
            y:
              adjusted?.point.y ??
              origin.y + landmark.y + 0.5 + (contact ? 0 : ordinarySize * 0.25),
            width: adjusted ? adjusted.width * tile : size,
            height: adjusted ? adjusted.height * tile : size,
            ...(adjusted
              ? {
                  anchorX: adjusted.anchorX,
                  anchorY: adjusted.anchorY,
                  mirror: adjusted.mirror,
                  source: adjusted.source,
                  underpass: adjusted.underpass,
                  underpassSurface: cache.get(sector.id)?.surfaces.get(landmark.id),
                  bridgeStrips: adjusted.bridgeStrips,
                  deck,
                }
              : contact
                ? { anchorX: contact[0], anchorY: contact[1] }
                : {}),
            image: asset,
            index,
            columns: discoveryReady
              ? 2
              : fallsReady && lavaFalls
                ? 2
                : grandReady || fallsReady
                  ? 3
                  : 4,
            rows: discoveryReady ? 2 : grandReady || fallsReady ? 1 : 2,
            tree: false,
            waterfall: landmark.sceneryIndex === 4,
            waterfallStyle: fallsReady ? (lavaFalls ? 'lava' : 'grand') : 'water',
          })
        }
      if (!cachedScenery) {
        const fall = lavaFallSite(sector),
          art = images.get('lavafalls')
        if (fall && art?.complete && art.naturalWidth)
          addScenery({
            x: origin.x + fall.x,
            y: origin.y + fall.y,
            width: tile * 2.55,
            height: tile * 2.55,
            image: art,
            index: fall.index,
            columns: 2,
            rows: 1,
            tree: false,
            anchorX: 0.49,
            anchorY: 0.9,
            waterfall: true,
            waterfallStyle: 'lava',
          })
      }
      if (
        ambient &&
        waterCells < budget.water &&
        sector.regionId !== ASTERWAKE_REGION_ID &&
        !sector.id.startsWith('ferry:')
      ) {
        const waterTheme = voidWaterTheme(sector)
        for (const cell of liquidCells(sector)) {
          if (waterCells >= budget.water) break
          if (sector.oceanTiles?.[cell.y * GRID_WIDTH + cell.x] === '~') continue
          const point = screen({ x: origin.x + cell.x, y: origin.y + cell.y })
          if (!liquidVisible(point)) continue
          waterCells++
          const key = `${cell.x}:${cell.y}`
          ctx.save()
          ctx.transform(MAP_X, 0, 0, MAP_Y, point.x, point.y)
          if (isWaterTerrain(cell.terrain)) {
            const profile = waterField.get(sector.id)?.cells.get(key)
            if (profile)
              paintWaterMotion(ctx, profile, tile, now, waterTheme ?? false, surfaceWeather, false)
          } else {
            paintLavaMotion(
              ctx,
              tile,
              now,
              origin.x + cell.x,
              origin.y + cell.y,
              lavaField.get(sector.id)?.cells.get(key),
            )
          }
          ctx.restore()
        }
      }
    }
    // Both piers and ships use the completed water plane across sector edges.
    for (const { pier } of piers)
      paintFerryPier(ctx, pier, screen, tile, images.get('ferry-deck-planks'))
    const ferryTime = view.serverNow + Math.max(0, now - ferryClockAt)
    for (const berth of piers) {
      const { dock, pier } = berth
      if (!dock.port || !ferryAtPort(dock.port, ferryTime)) continue
      const departure = nextFerryDeparture(dock.port, ferryTime)
      const vessel = loadFerryVessel(`ferry:${FERRY_DIRECTIONS[dock.port]}:${departure}`)
      if (!vessel?.complete || !vessel.naturalWidth) continue
      const vesselWidth = tile * 5.3
      const vesselHeight = vesselWidth * (vessel.naturalHeight / vessel.naturalWidth)
      const { x, y } = keepFerryHullClear(
        screen(pier.mooring),
        vesselWidth,
        vesselHeight,
        [berth],
        tile * 0.1,
      )
      if (x < width && x + vesselWidth > 0 && y < height && y + vesselHeight > 0)
        ctx.drawImage(vessel, x, y, vesselWidth, vesselHeight)
    }
    if (view.geography === 'isola-archipelago-v1') {
      const vesselWidth = tile * SAILING_FERRY_WIDTH_TILES
      for (const lane of view.isolaFerryLanes ?? []) {
        const passage = projectIsolaVessel(lane, ferryTime)
        if (!passage) continue
        const routePoint = { x: wrappedMapX(passage.x, camera.x), y: passage.y }
        const point = screen(
          passage.berthing ? ferryMooringApproach(routePoint, piers) : routePoint,
        )
        if (
          point.x < -vesselWidth ||
          point.x > width + vesselWidth ||
          point.y < -vesselWidth ||
          point.y > height + vesselWidth
        )
          continue
        const vessel = loadFerryVessel(passage.trip, 'ferry-travel-hull')
        if (!vessel?.complete || !vessel.naturalWidth) continue
        if (!images.has('ferry-wake')) load('ferry-wake', 'v01')
        const vesselHeight = (vesselWidth * vessel.naturalHeight) / vessel.naturalWidth
        const hull = keepFerryHullClear(
          point,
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
          ambient ? now : 0,
          images.get('ferry-wake'),
        )
      }
      for (const bridge of ARCHIPELAGO_BRIDGES) {
        const project = ({ x, y }: MapPoint) =>
          screen({ x: wrappedMapX(x + 0.5, camera.x), y: y + 0.5 })
        const start = project(bridge.start)
        const end = project(bridge.end)
        if (
          Math.max(start.x, end.x) < 0 ||
          Math.min(start.x, end.x) > width ||
          Math.max(start.y, end.y) + tile * 13 < 0 ||
          Math.min(start.y, end.y) - tile * 6 > height
        )
          continue
        const artwork = images.get(bridge.id)
        if (!artwork) load(bridge.id, 'v01')
        const artReady = artwork?.complete && artwork.naturalWidth
        if (start.x === end.x || !artReady) {
          const halfWidth = (tile * (start.x === end.x ? MAP_X : MAP_Y)) / 2
          paintNorthUpBridge(
            ctx,
            start,
            end,
            halfWidth,
            halfWidth,
            tile,
            'causeway',
            artReady
              ? (length, top, cross) =>
                  ctx.drawImage(
                    artwork,
                    0,
                    artwork.naturalHeight * 0.27,
                    artwork.naturalWidth,
                    artwork.naturalHeight * 0.12,
                    0,
                    top,
                    length,
                    cross,
                  )
              : undefined,
          )
        } else paintArchipelagoBridge(ctx, artwork, start, end, tile, 0.26)
      }
    }
    if (cacheScenery && !cachedScenery) stationaryScenery = scenery
    if (timing) {
      const ended = performance.now()
      timing.terrainMs = ended - phaseAt
      phaseAt = ended
    }
    // Wildlife shares depth with scenery. Wandering never changes collision or authority.
    const animals: {
      y: number
      type: 'animal'
      animal: Wildlife
      point: MapPoint
      bob: number
      facing: number
      pose: WildlifePose
    }[] = []
    const daylight = worldDayPhase(visualMinuteOfDay)
    if (paintedWildlife?.naturalWidth || paintedWildlifeExtra?.naturalWidth)
      for (const sector of visible) {
        const origin = sectorOrigin(sector)
        for (const animal of wildlife.get(sector) ?? []) {
          const art = animal.index < 8 ? paintedWildlife : paintedWildlifeExtra
          if (!art?.naturalWidth || !wildlifeVisible(animal, daylight, weather)) continue
          const pose = wildlifePose(animal, now, ambient)
          const point = { x: origin.x + pose.x, y: origin.y + pose.y },
            p = screen(point)
          if (
            p.x < -40 ||
            p.x > width + 40 ||
            p.y < 0 ||
            p.y > height ||
            wildlifeCount >= effects.wildlife
          )
            continue
          wildlifeCount++
          if (!animal.flying && pose.moving) wildlifeWalking++
          animals.push({
            y: point.y + (animal.flying ? 5 : 0),
            type: 'animal',
            animal,
            point,
            bob: pose.bob,
            facing: pose.facing,
            pose,
          })
        }
      }
    const stacks = new Map<
      string,
      {
        point: MapPoint
        people: {
          id: string
          name: string
          image: string | null
          self: boolean
          npc?: boolean
          spriteUrl?: string
        }[]
      }
    >()
    // Early reject bodies outside the same padded drawing window. A one-pixel
    // margin leaves the final rounded sprite bounds and hit tests untouched.
    const identityMayBeVisible = (point: MapPoint) =>
      point.x >= -41 && point.x <= width + 41 && point.y >= -61 && point.y <= height + 61
    const visibleIds: string[] = []
    for (const player of view.players) {
      const point = remoteMotion.sample(player.characterId, now, camera)
      if (!point) continue
      const projected = screen(point)
      if (
        projected.x > -21 &&
        projected.x < width + 21 &&
        projected.y > -4 &&
        projected.y < height + 38
      )
        visibleIds.push(player.characterId)
      if (!identityMayBeVisible(projected)) continue
      const key = `${point.x}:${point.y}`,
        stack = stacks.get(key) ?? { point, people: [] }
      stack.people.push({
        id: player.characterId,
        name: player.name,
        image: player.imageUrl,
        self: false,
      })
      stacks.set(key, stack)
    }
    visibleIds.sort()
    const nextPlayerKey = JSON.stringify(visibleIds)
    if (visiblePlayerKey !== nextPlayerKey) {
      visiblePlayerKey = nextPlayerKey
      onVisiblePlayers(visibleIds)
    }
    for (const npc of view.npcs ?? []) {
      if (!view.sectors.some((sector) => sector.id === npc.position.sectorId)) continue
      const point =
        npcMotion.sample(npc.id, now, camera) ?? mapPoint(npc.position, view.sectors, camera)
      if (!identityMayBeVisible(screen(point))) continue
      stacks.set(`npc:${npc.id}`, {
        point,
        people: [
          {
            id: `npc:${npc.id}`,
            name: npc.name,
            image: npc.motionImageUrl ?? npc.imageUrl,
            self: false,
            npc: true,
            spriteUrl: npc.spriteUrl,
          },
        ],
      })
    }
    const selfPoint = sample.point,
      selfKey = `${selfPoint.x}:${selfPoint.y}`,
      selfStack = stacks.get(selfKey) ?? { point: selfPoint, people: [] }
    if (!preview) {
      selfStack.people.unshift({
        id: view.characterId,
        name: canvas.dataset.characterName || 'Traveller',
        image: canvas.dataset.portrait ?? null,
        self: true,
      })
      stacks.set(selfKey, selfStack)
    }
    const objects = [
      ...animals,
      ...scenery.map((item, ordinal) => ({
        y: item.y,
        type: 'scenery' as const,
        item,
        ordinal,
      })),
    ].sort((a, b) => a.y - b.y)
    const tokenScale = ferryFrame ? Math.max(0.35, tile / 48) : tile / 64
    const actorScaleFor = (self: boolean) => tokenScale * (self ? 1.53 : 1.36)
    const radius = Math.round(34 * tokenScale * personRatio) / personRatio / 2
    const previousActorPositions = actorPositions
    actorPositions = new Map()
    let requestedActors = 0
    let embodiedActors = 0
    const manifestFor = (image: string | null) => {
      if (!image?.startsWith(APPEARANCE_ASSET_PREFIX)) return null
      if (!actorAssets.has(image)) {
        actorAssets.set(image, appearanceManifestFromImageUrl(image))
        if (actorAssets.size > 256) actorAssets.delete(actorAssets.keys().next().value!)
      }
      return actorAssets.get(image) ?? null
    }
    const compactPortraitSource = (image: string | null) => manifestFor(image)?.icon ?? image
    const requestedImages = new Set<string>()
    const localImage = selfStack.people[0]?.image ?? null
    const selfIcon = compactPortraitSource(localImage)
    const selfAppearance = manifestFor(localImage)
    const selfAtlas = selfAppearance?.worldMotionAtlas
    for (const source of localMotionImages.keys())
      if (source !== selfAtlas && source !== selfAppearance?.worldDiagonalMotionAtlas)
        releaseLocalMotionImage(source)
    if (selfIcon) requestedImages.add(selfIcon)
    const localOverview = !ferryFrame && zoom <= WORLD_MIN_ZOOM + 0.0001
    if (selfAtlas && !localOverview) requestedImages.add(selfAtlas)
    const visibleImage = (source: string | null) => {
      if (!source) return null
      // Keep the per-frame working set below the cache capacity, or dense scenes
      // continually evict and re-request every portrait. The marker remains pickable.
      if (!requestedImages.has(source) && requestedImages.size >= MAX_VISIBLE_IMAGE_REQUESTS)
        return null
      requestedImages.add(source)
      return portrait(source)
    }
    const visibleActor = (
      image: string | null,
      id: string,
      point: MapPoint,
      self: boolean,
      spriteUrl?: string,
      npc = false,
    ) => {
      if (
        (self && localOverview) ||
        (tile < (npc ? 22 : !self ? 42 : 22) && !ferryFrame) ||
        (!self && requestedActors >= MAX_EMBODIED_ACTORS - 1)
      )
        return null
      if (spriteUrl) {
        requestedActors++
        const sprite = visibleImage(spriteUrl)
        if (!sprite) return null
        embodiedActors++
        return { atlas: sprite, column: 0, row: 0, still: true, frameScale: 1 }
      }
      const asset = manifestFor(image)
      if (!asset) return null
      requestedActors++
      const previous = previousActorPositions.get(id)
      const dx = previous ? wrappedMapX(point.x, previous.point.x) - previous.point.x : 0
      const dy = previous ? point.y - previous.point.y : 0
      const moving = Math.abs(dx) + Math.abs(dy) > 0.001
      let headingX = dx,
        headingY = dy
      if (self && sample.moving) {
        // A paint can straddle two edges at a corner. Face the edge we are
        // currently walking, while phase still follows the painted distance.
        const from = mapPoint(sample.position, view.sectors, point)
        const to = mapPoint(motion.nextLanding(now), view.sectors, from)
        if (from.x !== to.x || from.y !== to.y) {
          headingX = to.x - from.x
          headingY = to.y - from.y
        }
      }
      const hasHeading = Math.abs(headingX) + Math.abs(headingY) > 0.001
      const facing = hasHeading ? mapWalkFacing(headingX, headingY) : (previous?.facing ?? 'south')
      const worldFacing = !hasHeading
        ? (previous?.worldFacing ?? facing)
        : asset.worldDiagonalMotionAtlas
          ? authoredWorldWalkFacing(headingX, headingY)
          : facing
      const diagonalSource =
        worldFacing !== facing && isWorldDiagonalFacing(worldFacing)
          ? asset.worldDiagonalMotionAtlas
          : null
      const loadMotion = self && asset.blueprint.v === 7 ? localMotionAtlas : visibleImage
      const diagonalAtlas = diagonalSource ? loadMotion(diagonalSource) : null
      const worldAtlas = diagonalAtlas ?? loadMotion(asset.worldMotionAtlas)
      const failedAtlas = portraits.get(asset.worldMotionAtlas)
      const atlas =
        !worldAtlas && failedAtlas?.complete && !failedAtlas.naturalWidth
          ? visibleImage(asset.motionAtlas)
          : worldAtlas
      if (self && atlas && !deferGroundRefinement && asset.worldDiagonalMotionAtlas)
        loadMotion(asset.worldDiagonalMotionAtlas)
      const walking = self ? sample.moving : moving
      const walkPhase =
        !reduced && walking ? worldWalkPhase(previous?.walkPhase, dx, dy, deckRowScale()) : null
      actorPositions.set(id, { point, facing, worldFacing, walkPhase })
      if (self) canvas.dataset.travellerFacing = diagonalAtlas ? worldFacing : facing
      if (!atlas) return null
      embodiedActors++
      return {
        atlas,
        ...(atlas === worldAtlas && asset.blueprint.v === 7
          ? authoredWorldWalkFrame(diagonalAtlas ? worldFacing : facing, walkPhase)
          : appearanceMotionFrameIndex(
              facing,
              walkPhase === null ? 'idle' : 'walk',
              walkPhase === null
                ? npc && ambient
                  ? Math.floor((now + (hashString(id) % 2600)) / 240) %
                    APPEARANCE_MOTION_FRAME.frames
                  : 0
                : worldWalkFrame(walkPhase),
            )),
        still: false,
        frameScale: asset.blueprint.v === 7 ? 2 : 1,
      }
    }
    type Nameplate = { point: MapPoint; person: (typeof selfStack.people)[number] }
    const nameplates: Nameplate[] = []
    let nearbyPosePreparationAvailable = true
    const prepareNearbyPose = () => {
      if (!nearbyPosePreparationAvailable) return false
      nearbyPosePreparationAvailable = false
      return true
    }
    const identityPoint = (projected: MapPoint) => ({
      x: Math.round((projected.x - radius) * personRatio) / personRatio + radius,
      y: Math.round(projected.y * personRatio) / personRatio,
    })
    let identityBounds: { left: number; top: number; right: number; bottom: number } | null = null
    const includeIdentityBounds = (left: number, top: number, right: number, bottom: number) => {
      const padding = Math.max(2 / personRatio, 1)
      const bounds = {
        left: left - padding,
        top: top - padding,
        right: right + padding,
        bottom: bottom + padding,
      }
      if (!identityBounds) identityBounds = bounds
      else {
        identityBounds.left = Math.min(identityBounds.left, bounds.left)
        identityBounds.top = Math.min(identityBounds.top, bounds.top)
        identityBounds.right = Math.max(identityBounds.right, bounds.right)
        identityBounds.bottom = Math.max(identityBounds.bottom, bounds.bottom)
      }
    }
    const drawPerson = (
      stack: typeof selfStack,
      projected: MapPoint,
      ghost: boolean,
      actor: ReturnType<typeof visibleActor>,
      picture: HTMLImageElement | null,
      previousPicture: HTMLImageElement | null,
      paintClip?: LabelBounds,
    ) => {
      const ctx = personContext
      const point = identityPoint(projected)
      if (point.x < -40 || point.x > width + 40 || point.y < -60 || point.y > height + 60) return
      const people = stack.people,
        selfIndex = people.findIndex((person) => person.self),
        index =
          selfIndex >= 0
            ? selfIndex
            : reduced || !animate
              ? 0
              : Math.floor(now / 3600) % people.length,
        person = people[index]!
      const actorScale = actorScaleFor(person.self)
      if (!ghost || actor) nameplates.push({ point, person })
      if (paintClip) {
        // A stationary crowd does not need its canvas commands replayed for
        // a local NPC pose. Keep its nameplates in the layout calculation.
        const padding = Math.max(radius * 2 + 16 * tokenScale, 20 * tokenScale, 8)
        const actorHeight = actor ? APPEARANCE_FRAME.height * actorScale : 0
        if (
          point.x + padding < paintClip.left ||
          point.x - padding > paintClip.right ||
          point.y + padding < paintClip.top ||
          point.y - Math.max(padding, actorHeight + 8) > paintClip.bottom
        )
          return
      }
      ctx.save()
      ctx.globalAlpha = 1
      if (actor) {
        const { width, height, anchorX } = APPEARANCE_FRAME
        const anchorY = actor.frameScale === 2 ? 56.5 : APPEARANCE_FRAME.anchorY
        const scale = actorScale
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        ctx.globalAlpha = ghost ? 0.85 : 1
        if (person.self) {
          ctx.beginPath()
          ctx.ellipse(point.x, point.y, 12 * scale, 4 * scale, 0, 0, Math.PI * 2)
          ctx.strokeStyle = '#ead399'
          ctx.lineWidth = Math.max(1, scale)
          ctx.stroke()
        }
        includeIdentityBounds(
          point.x - Math.max(anchorX * scale, 12 * scale),
          point.y - anchorY * scale,
          point.x + Math.max((width - anchorX) * scale, 12 * scale),
          point.y + Math.max((height - anchorY) * scale, 4 * scale),
        )
        // Filtering a cold authored pose on the viewport canvas can cost more
        // than preparing its small raster. During High movement, retain a slot
        // for the traveller and one peer cache miss even under raster pressure.
        const preparePose =
          !movementActive ||
          (walkRasterPressure < 8 && performance.now() - start < 8) ||
          (quality === 'high' &&
            actor.frameScale === 2 &&
            !person.npc &&
            (person.self || prepareNearbyPose))
        actorFrames.draw(
          ctx,
          actor,
          point.x - anchorX * scale,
          point.y - anchorY * scale,
          scale,
          personRatio,
          ghost,
          preparePose,
        )
      } else {
        const shadow = 10 * tokenScale
        includeIdentityBounds(
          point.x - radius - shadow,
          point.y - radius * 2 - shadow,
          point.x + radius + shadow,
          point.y + shadow + 5 * tokenScale,
        )
        ctx.fillStyle = ghost ? '#a6b1b0' : '#182e32'
        ctx.strokeStyle = person.self ? '#ead399' : '#c6cbc0'
        ctx.lineWidth = Math.max(1 / personRatio, Math.min(1, tokenScale))
        ctx.shadowColor = 'rgba(0,0,0,.45)'
        ctx.shadowBlur = 10 * tokenScale
        ctx.shadowOffsetY = 5 * tokenScale
        ctx.beginPath()
        ctx.arc(point.x, point.y - radius, radius + ctx.lineWidth / 2, 0, Math.PI * 2)
        ctx.fill()
        ctx.shadowBlur = 0
        ctx.shadowOffsetY = 0
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(point.x, point.y - radius, radius, 0, Math.PI * 2)
        ctx.clip()
        const image = picture
        const drawPortrait = (picture: HTMLImageElement) => {
          const crop = tile < 42 && compactPortraits.get(picture, radius * 2, personRatio, ghost)
          if (crop) {
            ctx.drawImage(crop, point.x - radius, point.y - radius * 2, radius * 2, radius * 2)
            return
          }
          if (ghost) ctx.filter = 'grayscale(1)'
          // Match battle's centered cover crop; wide/tall uploads keep their proportions.
          const w = picture.naturalWidth || picture.width,
            h = picture.naturalHeight || picture.height,
            side = Math.min(w, h)
          ctx.imageSmoothingEnabled = true
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(
            picture,
            (w - side) / 2,
            (h - side) / 2,
            side,
            side,
            point.x - radius,
            point.y - radius * 2,
            radius * 2,
            radius * 2,
          )
        }
        if (image) {
          const fade =
            selfIndex < 0 && people.length > 1 && animate && !reduced
              ? Math.min(1, (now % 3600) / 500)
              : 1
          if (previousPicture && fade < 1) {
            ctx.globalAlpha = 1 - fade
            drawPortrait(previousPicture)
          }
          ctx.globalAlpha = fade
          drawPortrait(image)
        } else {
          ctx.fillStyle = ghost ? '#c2c9c7' : '#bcac84'
          ctx.font = `${Math.max(7, 16 * tokenScale)}px Georgia`
          ctx.textAlign = 'center'
          ctx.fillText(person.name[0] ?? '?', point.x, point.y - radius + 6 * tokenScale)
        }
      }
      ctx.restore()
      if (people.length > 1) {
        ctx.fillStyle = '#e8d7a3'
        ctx.font = `bold ${Math.max(7, 10 * tokenScale)}px sans-serif`
        ctx.textAlign = 'center'
        ctx.fillText(String(people.length), point.x + 19 * tokenScale, point.y - 26 * tokenScale)
        const countWidth = ctx.measureText(String(people.length)).width
        const countHeight = Math.max(7, 10 * tokenScale)
        includeIdentityBounds(
          point.x + 19 * tokenScale - countWidth / 2,
          point.y - 26 * tokenScale - countHeight,
          point.x + 19 * tokenScale + countWidth / 2,
          point.y - 26 * tokenScale + 2,
        )
      }
    }
    function paintNameplate({ point, person }: Nameplate, occupied: LabelBounds[], dense: boolean) {
      const ctx = personContext
      const { metric, bounds, fontSize } = nameplateLayout(
        ctx,
        person.name,
        point,
        tokenScale,
        personRatio,
      )
      if (
        dense &&
        !person.self &&
        (bounds.left < 0 ||
          bounds.right > width ||
          bounds.top < 0 ||
          bounds.bottom > height ||
          occupied.some((other) => labelsOverlap(bounds, other)))
      )
        return
      occupied.push(bounds)
      includeIdentityBounds(bounds.left, bounds.top, bounds.right, bounds.bottom)
      paintMapLabel(
        ctx,
        metric.label,
        bounds,
        fontSize,
        person.self ? 'self' : person.npc ? 'npc' : 'player',
        personRatio,
      )
    }
    // Warm one ready scene surface in the direction of travel, before its
    // first visible draw. An offscreen miss must never bake on the main thread.
    if (
      !groundBehindStage &&
      sample.moving &&
      !ferryFrame &&
      rasterZoomAt === null &&
      walkRasterPressure < 8
    ) {
      const heading = screen(mapPoint(motion.nextLanding(now), view.sectors, camera))
      const sideX = Math.sign(heading.x - width / 2)
      const sideY = Math.sign(heading.y - height / 2)
      const overview = tile < 32 && width >= 600
      if (tile >= 32 || overview || ratio > 1) {
        for (const sector of visible) {
          const p = screen(sectorOrigin(sector))
          if (groundInView(p)) continue
          const ahead =
            (sideX > 0 && p.x > width) ||
            (sideX < 0 && p.x + GRID_WIDTH * tile * MAP_X < 0) ||
            (sideY > 0 && p.y > height) ||
            (sideY < 0 && p.y + GRID_HEIGHT * tile * MAP_Y < 0)
          if (!ahead) continue
          const ready = cache.get(sector.id)
          if (!ready || ready.artStale || ready.key !== groundKey(sector)) continue
          groundProjections.get(
            ready.ground,
            GRID_WIDTH * tile,
            GRID_HEIGHT * tile,
            ratio,
            overview ? 96 : 16,
            true,
            true,
          )
          break
        }
      }
    }
    const cacheBiomeRasters = rasterZoomAt === null && (tile >= 32 || width >= 600 || ratio > 1)
    let sceneryBuildsLeft = 2
    const reserveSceneryBuild = () => {
      if (!movementActive) return true
      if (walkRasterPressure >= 8 || !sceneryBuildsLeft || performance.now() - start >= 8)
        return false
      sceneryBuildsLeft--
      return true
    }
    // At overview scale, reuse the small crops as large source sheets move
    // through the viewport. The existing budget limits new crops during travel.
    const paintCompact = (
      target: CanvasRenderingContext2D,
      item: Scenery,
      x: number,
      y: number,
    ) => {
      const raster =
        cacheBiomeRasters &&
        ((overview && (phoneOverview || movementActive) && usesCompactScenery(item)) ||
          item.image === regionalOutcrops ||
          item.image === livingTrees ||
          item.image === paintedLandmarks ||
          (item.image === props && !item.underpass && item.index === 3))
          ? biomeRaster(item, reserveSceneryBuild)
          : null
      if (raster) target.drawImage(raster, x, y, item.width, item.height)
      else
        sprite(
          target,
          item.image,
          item.index,
          item.columns,
          item.rows,
          x,
          y,
          item.width,
          item.height,
          item.source,
        )
    }
    const nextBatches = cacheScenery ? new Map<string, SceneryBatch>() : null
    let remainingBatchPixels = STATIONARY_SCENERY_PIXEL_LIMIT
    const paintBatch = (items: Scenery[], key: string) => {
      if (!nextBatches || items.length < 8) return false
      let batch = sceneryBatches.get(key)
      if (!batch) {
        const points = items.map((item) => {
          const point = screen(item)
          return {
            item,
            x: point.x - item.width * (item.anchorX ?? 0.5),
            y: point.y - item.height * (item.anchorY ?? 1),
          }
        })
        const left = Math.max(0, Math.floor(Math.min(...points.map(({ x }) => x)) * ratio))
        const top = Math.max(0, Math.floor(Math.min(...points.map(({ y }) => y)) * ratio))
        const right = Math.min(
          canvas.width,
          Math.ceil(Math.max(...points.map(({ item, x }) => x + item.width)) * ratio),
        )
        const bottom = Math.min(
          canvas.height,
          Math.ceil(Math.max(...points.map(({ item, y }) => y + item.height)) * ratio),
        )
        const pixels = (right - left) * (bottom - top)
        if (right <= left || bottom <= top || pixels > remainingBatchPixels) return false
        const layer = document.createElement('canvas')
        layer.width = right - left
        layer.height = bottom - top
        const target = layer.getContext('2d')
        if (!target) return false
        target.setTransform(ratio, 0, 0, ratio, -left, -top)
        for (const { item, x, y } of points) paintCompact(target, item, x, y)
        batch = { layer: snapshot(layer), left, top }
      }
      const pixels = batch.layer.width * batch.layer.height
      if (pixels > remainingBatchPixels) return false
      remainingBatchPixels -= pixels
      nextBatches.set(key, batch)
      ctx.save()
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.drawImage(batch.layer, batch.left, batch.top)
      ctx.restore()
      return true
    }
    // The camera changes depth order as the avatar walks. Give wind its own
    // stable pass so crossing the shadow budget never snaps a canopy upright.
    const foliage = ambient ? effects.foliage * Math.max(0, Math.min(1, (tile - 22) / 10)) : 0
    let detailedScenery = 0
    let glimmerCount = 0
    let townLightCount = 0
    let runEnd = 0
    for (let index = 0; index < objects.length; index++) {
      const object = objects[index]!
      if (nextBatches && index >= runEnd) {
        // Compose only consecutive compact sprites. Moving animals and bridges
        // still paint in place, preserving their original overlaps.
        const items: Scenery[] = []
        const ordinals: number[] = []
        runEnd = index
        while (runEnd < objects.length) {
          const next = objects[runEnd]!
          if (
            next.type !== 'scenery' ||
            !usesCompactScenery(next.item) ||
            // Moving canopies stay individual only at useful pixel sizes.
            (foliage > 0 && next.item.windFlex !== undefined)
          )
            break
          items.push(next.item)
          ordinals.push(next.ordinal)
          runEnd++
        }
        if (paintBatch(items, ordinals.join(','))) {
          index = runEnd - 1
          continue
        }
      }
      if (object.type === 'animal') {
        const p = screen(object.point)
        const art = object.animal.index < 8 ? paintedWildlife! : paintedWildlifeExtra!
        drawPaintedWildlife(ctx, worldCanvasImage(art), object.animal, object.pose, p.x, p.y, tile)
        continue
      }
      const item = object.item,
        p = screen({ x: item.x, y: item.y })
      // Every supplied, viewport-clipped body remains visible. Spend the
      // detail budget on larger sprites; small/overflow sprites need only one
      // cropped draw, without per-object shadows, transforms or canopy sway.
      const detailed = tile >= 32 && detailedScenery < 180
      if (detailed) detailedScenery++
      const windFlex = item.windFlex
      const movingTree = foliage > 0 && windFlex !== undefined
      const treeBend = movingTree
        ? treeWindBend(
            item.windSeed ?? hashString(`${item.x}:${item.y}:${item.index}`),
            now,
            wind.speed,
            windFlex,
            foliage,
          )
        : 0
      if (!detailed && usesCompactScenery(item)) {
        if (movingTree) {
          ctx.save()
          ctx.transform(1, 0, -treeBend, 1, p.x, p.y)
          paintCompact(
            ctx,
            item,
            -item.width * (item.anchorX ?? 0.5),
            -item.height * (item.anchorY ?? 1),
          )
          ctx.restore()
          continue
        }
        const x = p.x - item.width * (item.anchorX ?? 0.5)
        const y = p.y - item.height * (item.anchorY ?? 1)
        paintCompact(ctx, item, x, y)
        continue
      }
      ctx.save()
      if (item.wall) {
        const { axis, length } = item.wall
        const height = tile * 0.68
        const top = p.y - height
        const span = length * tile * (axis === 'x' ? MAP_X : MAP_Y)
        const x = p.x - (axis === 'x' ? span / 2 : tile * 0.14)
        const y = top - (axis === 'y' ? span / 2 : 0)
        const wallWidth = axis === 'x' ? span + 0.5 : tile * 0.28
        const wallHeight = axis === 'x' ? height : span + height
        ctx.fillStyle = '#6e6c5b'
        ctx.fillRect(x, y, wallWidth, wallHeight)
        ctx.globalAlpha = 0.65
        sprite(ctx, item.image, item.index, item.columns, item.rows, x, y, wallWidth, wallHeight)
        ctx.globalAlpha = 1
        ctx.fillStyle = '#9f9883'
        if (axis === 'x') ctx.fillRect(x, y, wallWidth, tile * 0.13)
        else ctx.fillRect(x, y, tile * 0.12, span + 0.5)
        ctx.restore()
        continue
      }
      if (item.rock) {
        ctx.save()
        ctx.translate(p.x, p.y)
        ctx.scale(item.width * 0.46, tile * 0.09)
        const shadow = ctx.createRadialGradient(0, 0, 0.15, 0, 0, 1)
        shadow.addColorStop(0, 'rgba(17,26,23,.3)')
        shadow.addColorStop(0.55, 'rgba(17,26,23,.16)')
        shadow.addColorStop(1, 'rgba(17,26,23,0)')
        ctx.fillStyle = shadow
        ctx.beginPath()
        ctx.ellipse(0, 0, 1, 1, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      } else if (!item.tree && !item.grandFeature && !item.oceanFeature) {
        ctx.fillStyle = 'rgba(20,32,25,.2)'
        ctx.beginPath()
        ctx.ellipse(p.x, p.y - 4, item.width * 0.36, 10, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      if (movingTree) ctx.transform(1, 0, -treeBend, 1, p.x, p.y)
      const anchored = item.anchorY !== undefined
      if (anchored) {
        if (!movingTree) ctx.translate(p.x, p.y)
        if (item.mirror) ctx.scale(-1, 1)
      }
      if (item.underpass) {
        // Source-art transparency cannot invent a river on an adjacent road.
        // Intersect the arch opening with the proven same-liquid crossing.
        ctx.save()
        ctx.beginPath()
        for (const strip of item.bridgeStrips ?? []) {
          const corners = [
            [strip.x, strip.y],
            [strip.x + strip.width, strip.y],
            [strip.x + strip.width, strip.y + strip.height],
            [strip.x, strip.y + strip.height],
          ] as const
          corners.forEach(([x, y], i) => {
            const dx = (wrappedMapX(x, item.x) - item.x) * tile,
              dy = (y - item.y) * tile
            const sx = dx * MAP_X,
              sy = dy * MAP_Y
            if (i === 0) ctx.moveTo(sx, sy)
            else ctx.lineTo(sx, sy)
          })
          ctx.closePath()
        }
        ctx.clip()
        const surface = item.underpassSurface
        if (surface) {
          ctx.transform(MAP_X, 0, 0, MAP_Y, 0, 0)
          ctx.drawImage(
            surface.canvas,
            (wrappedMapX(surface.x, item.x) - item.x) * tile,
            (surface.y - item.y) * tile,
            surface.width * tile,
            surface.height * tile,
          )
          if (ambient)
            for (const cell of surface.cells) {
              if (waterCells >= budget.water) break
              waterCells++
              ctx.save()
              ctx.translate((wrappedMapX(cell.x, item.x) - item.x) * tile, (cell.y - item.y) * tile)
              if (item.underpass === 'water')
                paintWaterMotion(
                  ctx,
                  cell.profile,
                  tile,
                  now,
                  surface.tint ?? false,
                  surfaceWeather,
                )
              else paintLavaMotion(ctx, tile, now, cell.x, cell.y, cell.profile)
              ctx.restore()
            }
        }
        ctx.restore()
      }
      if (item.deck) {
        const deck = item.deck
        const vertical = deck.along === 'y'
        const halfSpan = (deck.span * tile * (vertical ? MAP_Y : MAP_X)) / 2
        const across = tile * (vertical ? MAP_X : MAP_Y)
        paintNorthUpBridge(
          ctx,
          vertical ? { x: 0, y: -halfSpan } : { x: -halfSpan, y: 0 },
          vertical ? { x: 0, y: halfSpan } : { x: halfSpan, y: 0 },
          deck.left * across,
          deck.right * across,
          tile,
          deck.profile,
          (length, top, cross) => {
            if (deck.profile === 'crystal') {
              const tread = images.get('void-bridge-treads')
              if (!tread?.complete || !tread.naturalWidth) return
              const cellSize = tread.naturalWidth / 3
              const swatch = Math.min(cross, tile * 2.5)
              for (let y = 0; y < cross; y += swatch)
                for (let x = 0; x < length; x += swatch) {
                  const w = Math.min(length - x, swatch)
                  const h = Math.min(cross - y, swatch)
                  ctx.drawImage(
                    tread,
                    (item.index % 3) * cellSize,
                    Math.floor(item.index / 3) * cellSize,
                    (w / swatch) * cellSize,
                    (h / swatch) * cellSize,
                    x,
                    top + y,
                    w,
                    h,
                  )
                }
              return
            }
            if (!item.image.complete || !item.image.naturalWidth) return
            sprite(
              ctx,
              item.image,
              item.index,
              item.columns,
              item.rows,
              0,
              top,
              length,
              cross,
              item.source,
            )
          },
        )
        ctx.restore()
        continue
      }
      const spriteX = (movingTree || anchored ? 0 : p.x) - item.width * (item.anchorX ?? 0.5)
      const spriteY = (movingTree || anchored ? 0 : p.y) - item.height * (item.anchorY ?? 1)
      if (item.arenaFloor) {
        const floor = item.arenaFloor
        ctx.beginPath()
        ctx.rect(spriteX, spriteY, item.width, item.height)
        ctx.ellipse(
          spriteX + floor.cx * item.width,
          spriteY + floor.cy * item.height,
          floor.rx * item.width,
          floor.ry * item.height,
          0,
          0,
          Math.PI * 2,
        )
        ctx.clip('evenodd')
      }
      paintCompact(ctx, item, spriteX, spriteY)
      paintColosseumDetails(item, spriteX, spriteY)
      if (item.image === images.get('elemental-waterfall-valley')) {
        for (const detail of valleyDetailArt) {
          if (item.width * ratio <= detail.minProjectedMacroWidth) continue
          const image = images.get(detail.sheet)
          if (!image?.complete || !image.naturalWidth) continue
          const [sx, sy, sw, sh] = detail.source,
            [x, y, width, height] = detail.target
          // Each feathered frame retains the selected master's surrounding
          // rocks/water, so no isolated silhouette mask can shift an avatar.
          ctx.save()
          ctx.globalAlpha = Math.min(1, (item.width * ratio - detail.minProjectedMacroWidth) / 768)
          ctx.drawImage(
            image,
            sx * image.width,
            sy * image.height,
            sw * image.width,
            sh * image.height,
            spriteX + x * item.width,
            spriteY + y * item.height,
            width * item.width,
            height * item.height,
          )
          ctx.restore()
        }
        if (ambient) {
          // Soft light follows the painted statue details, never the whole scene.
          const strength = daylight === 'Night' ? 0.15 : 0.085
          for (const [u, v, width, colour, phase] of [
            [0.16, 0.41, 0.044, '255,154,70', 0],
            [0.22, 0.53, 0.034, '255,193,96', 1.2],
            [0.79, 0.39, 0.027, '166,144,255', 2.4],
          ] as const) {
            const x = spriteX + u * item.width
            const y = spriteY + v * item.height
            const radius = width * item.width
            const pulse = 0.64 + 0.24 * Math.sin(now / 1500 + phase)
            const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
            glow.addColorStop(0, `rgba(${colour},${strength * pulse})`)
            glow.addColorStop(1, `rgba(${colour},0)`)
            ctx.fillStyle = glow
            ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
          }
        }
      }
      if (item.oceanFeature && ambient) {
        const roughness = Math.min(1, Math.abs(wind.speed) / 0.06)
        const seed = hashString(`${item.x}:${item.y}:offshore-swell`)
        ctx.save()
        ctx.strokeStyle = '#c4e7df'
        ctx.lineWidth = Math.max(0.6, tile * 0.012)
        for (let crest = 0; crest < 3; crest++) {
          const phase = (now / (7300 - roughness * 2200) + crest / 3 + (seed % 997) / 997) % 1
          const x = spriteX + item.width * (0.23 + crest * 0.18)
          const y = spriteY + item.height * (0.83 + phase * 0.065)
          ctx.globalAlpha = Math.sin(phase * Math.PI) * (0.17 + roughness * 0.19)
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.bezierCurveTo(
            x + item.width * 0.035,
            y - item.height * 0.014,
            x + item.width * 0.075,
            y + item.height * 0.012,
            x + item.width * 0.11,
            y,
          )
          ctx.stroke()
        }
        ctx.restore()
      }
      if (item.forge && ambient && effects.clouds) {
        const x = item.width * 0.12
        const y = -item.height * 0.22
        const radius = item.width * 0.082
        const glow = ctx.createRadialGradient(x, y, 0, x, y, radius)
        const alpha = 0.1 + (0.5 + Math.sin(now / 360) * 0.5) * 0.08
        glow.addColorStop(0, `rgba(255,182,97,${alpha})`)
        glow.addColorStop(1, 'rgba(255,140,55,0)')
        ctx.fillStyle = glow
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
      }
      if (item.townLight && ambient && effects.clouds && townLightCount < 5) {
        townLightCount++
        paintTownLight(
          ctx,
          item.townLight,
          item.index,
          spriteX,
          spriteY,
          item.width,
          now,
          weather,
          daylight === 'Night',
        )
      }
      if (item.voidGlimmer && ambient && effects.clouds && glimmerCount < 6) {
        glimmerCount++
        paintVoidGlimmer(
          ctx,
          item.voidGlimmer,
          spriteX,
          spriteY,
          item.width,
          now,
          hashString(`${item.x}:${item.y}`),
          wind.speed,
          weather,
        )
      }
      if (item.chimney && ambient && effects.clouds) {
        chimneyPuff ??= createChimneyPuff()
        paintChimneySmoke(
          ctx,
          chimneyPuff,
          item.chimney,
          spriteX,
          spriteY,
          item.width,
          item.height,
          hashString(`${item.x}:${item.y}`),
          now,
          wind.speed,
        )
      }
      if (item.waterfall && ambient)
        paintWaterfallMotion(
          ctx,
          -item.width * (item.anchorX ?? 0.5),
          -item.height * (item.anchorY ?? 1),
          item.width,
          item.height,
          now,
          wind.speed,
          effects.clouds,
          item.waterfallStyle,
        )
      ctx.restore()
    }
    if (nextBatches) {
      for (const [key, batch] of sceneryBatches)
        if (!nextBatches.has(key)) releaseStaticRaster(batch.layer)
      sceneryBatches = nextBatches
    }
    for (const ripple of shallowRipples.sample({
      point: sample.point,
      moving: sample.moving,
      now,
      enabled: ambient,
      sectors: renderSectors,
      currentSectorId: sample.position.sectorId,
    })) {
      const point = screen({ x: ripple.worldx, y: ripple.worldy })
      ctx.save()
      ctx.transform(MAP_X, 0, 0, MAP_Y, point.x, point.y)
      ctx.globalAlpha = ripple.alpha
      ctx.strokeStyle = '#d5ece2'
      ctx.lineWidth = Math.max(0.65, tile * 0.012)
      ctx.beginPath()
      ctx.ellipse(0, 0, ripple.radius * tile, ripple.radius * tile, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
    }
    for (const item of scenery) {
      if (!item.arenaFloor) continue
      const p = screen(item)
      const x = p.x - item.width * (item.anchorX ?? 0.5)
      const y = p.y - item.height * (item.anchorY ?? 1)
      const floor = item.arenaFloor
      ctx.save()
      ctx.beginPath()
      ctx.ellipse(
        x + floor.cx * item.width,
        y + floor.cy * item.height,
        floor.rx * item.width,
        floor.ry * item.height,
        0,
        0,
        Math.PI * 2,
      )
      ctx.clip()
      sprite(
        ctx,
        item.image,
        item.index,
        item.columns,
        item.rows,
        x,
        y,
        item.width,
        item.height,
        item.source,
      )
      paintColosseumDetails(item, x, y)
      const grain = images.get(colosseumArenaMaterial.sheet)
      const pattern =
        grain?.complete && grain.naturalWidth ? ctx.createPattern(grain, 'repeat') : null
      if (pattern) {
        const scale = (tile * colosseumArenaMaterial.worldTileSize) / colosseumArenaMaterial.width
        ctx.translate(x, y)
        ctx.scale(scale, scale)
        ctx.globalAlpha = colosseumArenaMaterial.opacity
        ctx.fillStyle = pattern
        ctx.fillRect(0, 0, item.width / scale, item.height / scale)
      }
      ctx.restore()
    }
    const majorScenery = scenery.filter((item) => item.grandFeature)
    const locationLabels: { text: string; x: number; y: number }[] = []
    for (const sector of visible) {
      if (sector.id.startsWith('ferry:')) continue
      const origin = sectorOrigin(sector)
      for (const landmark of sector.landmarks) {
        const p = screen({ x: origin.x + landmark.x + 0.5, y: origin.y + landmark.y + 0.5 })
        if (p.x < 20 || p.x > width - 20 || p.y < 20 || p.y > height - 20) continue
        // Major artwork must not conceal a supplied location when labels are
        // hidden. Keep a small map marker at its exact saved ground coordinate.
        const occludedByMajor = majorScenery.some((item) => {
          const anchor = screen(item)
          const left = anchor.x - item.width * (item.anchorX ?? 0.5)
          const top = anchor.y - item.height * (item.anchorY ?? 1)
          return (
            p.x > left &&
            p.x < left + item.width &&
            p.y > top &&
            p.y < top + item.height &&
            origin.y + landmark.y + 0.5 < item.y
          )
        })
        if (occludedByMajor) {
          ctx.save()
          ctx.fillStyle = 'rgba(6,28,35,.96)'
          ctx.strokeStyle = '#ffe2a1'
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.moveTo(p.x, p.y - 9)
          ctx.lineTo(p.x + 7, p.y)
          ctx.lineTo(p.x, p.y + 9)
          ctx.lineTo(p.x - 7, p.y)
          ctx.closePath()
          ctx.fill()
          ctx.stroke()
          ctx.fillStyle = '#ffe2a1'
          ctx.fillRect(p.x - 1.5, p.y - 3, 3, 6)
          ctx.restore()
        }
        if (!showLocationLabels) continue
        locationLabels.push({
          text: landmark.name,
          x: p.x,
          y: isFerryTerminalLandmark(landmark.id) ? p.y - tile * 1.9 - 16 : p.y + 25,
        })
      }
    }
    if (timing) {
      const ended = performance.now()
      timing.sceneryMs = ended - phaseAt
      phaseAt = ended
    }
    // Time changes light gradually. Night never removes the ability to read terrain.
    paintWorldLighting(ctx, width, height, visualMinuteOfDay, weather, lighting)
    let cloudCount = 0
    canvas.dataset.precipitation = precipitationKind(weather, regionId) ?? 'none'
    canvas.dataset.mapQuality = quality
    canvas.dataset.precipitationParticles = '0'
    canvas.dataset.terrainMotes = '0'
    if (ambient && richAtmosphere && !ferryFrame) {
      // Keep integer lattice identities separate from floating-point drift.
      // Subtracting drift back out of a centre and flooring can round down to
      // the previous identity, flickering between silhouettes on successive frames.
      const spacing = 18,
        drift = wind.offset / 120,
        w = tile * 11,
        h = tile * 5
      // Expand the viewport by the full shadow extent before unprojecting.
      // Cull offscreen shadows, never truncate visible ones by iteration order.
      const corners = [
        world(-w / 2, -h / 2),
        world(width + w / 2, -h / 2),
        world(-w / 2, height + h / 2),
        world(width + w / 2, height + h / 2),
      ]
      const fromX = Math.ceil((Math.min(...corners.map((p) => p.x)) - drift) / spacing),
        toX = Math.floor((Math.max(...corners.map((p) => p.x)) - drift) / spacing),
        fromY = Math.ceil(Math.min(...corners.map((p) => p.y)) / spacing),
        toY = Math.floor(Math.max(...corners.map((p) => p.y)) / spacing)
      for (let y = fromY; y <= toY; y++)
        for (let x = fromX; x <= toX; x++) {
          const p = screen({ x: x * spacing + drift, y: y * spacing })
          if (p.x + w / 2 < 0 || p.x - w / 2 > width || p.y + h / 2 < 0 || p.y - h / 2 > height)
            continue
          ctx.save()
          ctx.globalAlpha = weather === 'clear' ? 0.5 : 0.8
          const cloudIndex = (((x + y) % 3) + 3) % 3
          ctx.drawImage(clouds[cloudIndex]!, p.x - w / 2, p.y - h / 2, w, h)
          ctx.restore()
          cloudCount++
        }
    }
    if (ambient) {
      canvas.dataset.precipitationParticles = String(
        paintPrecipitation(ctx, width, height, now, weather, regionId, wind, effects.weather),
      )
      canvas.dataset.terrainMotes = String(
        paintTerrainAtmosphere(
          ctx,
          width,
          height,
          now,
          regionId,
          heatEmitters,
          (point) => screen({ x: wrappedMapX(point.x, camera.x), y: point.y }),
          wind,
          effects.weather,
        ),
      )
      paintWeatherVeil(
        ctx,
        width,
        height,
        weather,
        wind.offset,
        richAtmosphere ? 1 : 0.55,
        weatherVeil,
        ratio,
      )
      const petals = current?.landscape === 'sakura' || current?.landscape === 'wisteria'
      const temperate = !['glasswind-desert', 'emberreach', 'frostmere'].includes(regionId)
      const motes = airborneMoteProfile(weather, petals)
      if (motes) ctx.fillStyle = motes.colour
      for (let i = 0; i < (temperate && motes ? Math.ceil(14 * effects.weather) : 0); i++) {
        const phase = (now / (11000 + i * 370) + i * 0.13) % 1
        const span = width + 160
        const x = ((((i * 137 + wind.offset * motes!.drift) % span) + span) % span) - 80,
          y = (i * 101 + Math.sin(now / 2400 + i) * 26 + phase * 70) % height
        ctx.save()
        ctx.translate(x, y)
        ctx.globalAlpha = Math.sin(phase * Math.PI) * 0.8
        ctx.rotate(Math.sin(now / 900 + i) * 0.8)
        ctx.beginPath()
        ctx.ellipse(0, 0, motes!.width, petals ? 1.4 : 0.85, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
      }
      if (richAtmosphere && temperate && (weather === 'wind' || weather === 'clear' || petals)) {
        ctx.strokeStyle = 'rgba(232,238,215,.22)'
        ctx.lineWidth = 1
        for (let i = 0; i < 3; i++) {
          const phase = (now / 7000 + i * 0.31) % 1
          const span = width + 200
          const x = ((((i * 211 + wind.offset * 2.2) % span) + span) % span) - 100,
            y = height * (0.2 + i * 0.27)
          ctx.globalAlpha = Math.sin(phase * Math.PI)
          ctx.beginPath()
          ctx.moveTo(x - 55, y)
          ctx.bezierCurveTo(x - 15, y - 9, x + 15, y + 10, x + 55, y)
          ctx.stroke()
        }
        ctx.globalAlpha = 1
      }
    }
    if (!ambient && (weather === 'fog' || weather === 'overcast' || weather === 'storm'))
      paintWeatherVeil(ctx, width, height, weather, wind.offset, quality === 'low' ? 0.5 : 1)
    if (clickedDestination) {
      const age = now - clickedDestination.at
      if (age >= 450) clickedDestination = null
      else {
        const target = screen(mapPoint(clickedDestination.position, view.sectors, camera))
        const r = Math.min(12, tile * 0.3) + (reduced ? 0 : age / 90)
        ctx.save()
        ctx.globalAlpha = reduced ? 0.85 : Math.min(1, (450 - age) / 250)
        ctx.beginPath()
        ctx.ellipse(target.x, target.y, r, r * 0.69, 0, 0, Math.PI * 2)
        ctx.lineWidth = 3.5
        ctx.strokeStyle = '#211930'
        ctx.stroke()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#f1d590'
        ctx.stroke()
        ctx.restore()
      }
    }
    if (preview && authorityOverlay) {
      const visibleIds = new Set(visible.map((sector) => sector.id))
      for (const sector of view.sectors) {
        if (!visibleIds.has(sector.id)) continue
        const point = screen(sectorOrigin(sector))
        ctx.save()
        ctx.transform(MAP_X, 0, 0, MAP_Y, point.x, point.y)
        ctx.fillStyle = 'rgba(129,38,122,.56)'
        ctx.beginPath()
        for (const cell of sector.cells)
          if (!cell.walkable) ctx.rect(cell.x * tile, cell.y * tile, tile, tile)
        ctx.fill()
        ctx.fillStyle = '#f1ca62'
        for (const { from } of sector.exits)
          ctx.fillRect((from.x + 0.44) * tile, (from.y + 0.44) * tile, 0.12 * tile, 0.12 * tile)
        ctx.strokeStyle = '#fff3ce'
        ctx.lineWidth = 2
        for (const landmark of sector.landmarks)
          ctx.strokeRect(
            (landmark.x + 0.34) * tile,
            (landmark.y + 0.34) * tile,
            0.32 * tile,
            0.32 * tile,
          )
        ctx.restore()
      }
    }
    canvas.dataset.waterCells = String(waterCells)
    canvas.dataset.clouds = String(cloudCount)
    canvas.dataset.cloudPhase = animate && !reduced ? String(Math.round(now / 100)) : '0'
    canvas.dataset.wildlife = String(wildlifeCount)
    canvas.dataset.wildlifeWalking = String(wildlifeWalking)
    canvas.dataset.coastEdges = String(coastEdges)
    if (timing) {
      const ended = performance.now()
      timing.atmosphereMs = ended - phaseAt
      timing.weatherVeilBuilds = weatherVeil.builds
      timing.weatherVeilPixels = weatherVeil.pixels
      phaseAt = ended
    }
    // Keep labels and portraits on the retained layer above the weather.
    const idlePoseChanges = new Map<number, LabelBounds>()
    const identity: (string | number | boolean | null)[] = [
      personRatio,
      width,
      height,
      tokenScale,
      radius,
      locationLabels.length,
    ]
    for (const { text, x, y } of locationLabels) identity.push(text, x, y)
    const occluderCell = 96
    const decks: BridgeDeck[] = []
    const occluders = scenery.map((item) => {
      if (item.deck) decks.push(item.deck)
      const point = screen({ x: item.x, y: item.y })
      return {
        item,
        point,
        left: point.x - item.width * 0.35,
        right: point.x + item.width * 0.35,
        top: point.y - item.height * (item.anchorY ?? 0.8),
        bottom: point.y + item.height * (1 - (item.anchorY ?? 1)),
      }
    })
    // A few visible identities cost less to test directly than rebuilding
    // spatial bins for every large close-up prop on each camera frame.
    const occluderIndex = stacks.size > 3 ? new Map<string, typeof occluders>() : null
    if (occluderIndex)
      for (const occluder of occluders) {
        const left = Math.floor(occluder.left / occluderCell),
          right = Math.floor(occluder.right / occluderCell),
          top = Math.floor(occluder.top / occluderCell),
          bottom = Math.floor(occluder.bottom / occluderCell)
        for (let y = top; y <= bottom; y++)
          for (let x = left; x <= right; x++) {
            const key = `${x}:${y}`,
              candidates = occluderIndex.get(key) ?? []
            candidates.push(occluder)
            occluderIndex.set(key, candidates)
          }
      }
    let identityOccluderChecks = 0
    const identities = Array.from(stacks.values())
      .sort((a, b) => a.point.y - b.point.y)
      .flatMap((stack) => {
        const p = screen(stack.point)
        const x = Math.round((p.x - radius) * personRatio) / personRatio + radius
        const y = Math.round(p.y * personRatio) / personRatio
        if (x < -40 || x > width + 40 || y < -60 || y > height + 60) return []
        const deck = decks.find((candidate) => bridgeDeckContains(candidate, stack.point))
        const people = stack.people,
          selfIndex = people.findIndex((person) => person.self),
          index =
            selfIndex >= 0
              ? selfIndex
              : reduced || !animate
                ? 0
                : Math.floor(now / 3600) % people.length,
          person = people[index]!,
          fade =
            selfIndex < 0 && people.length > 1 && animate && !reduced
              ? Math.min(1, (now % 3600) / 500)
              : 1,
          candidates = occluderIndex
            ? (occluderIndex.get(
                `${Math.floor(p.x / occluderCell)}:${Math.floor(p.y / occluderCell)}`,
              ) ?? [])
            : occluders,
          ghost = candidates.some(({ item, point: s, left, right, top, bottom }) => {
            identityOccluderChecks++
            return (
              (!deck || item.deck !== deck) &&
              stack.point.y < item.y &&
              p.x > left &&
              p.x < right &&
              p.y > top &&
              p.y < bottom &&
              (!item.arenaFloor ||
                ((p.x - (s.x + (item.arenaFloor.cx - (item.anchorX ?? 0.5)) * item.width)) /
                  (item.arenaFloor.rx * item.width)) **
                  2 +
                  ((p.y - (s.y + (item.arenaFloor.cy - (item.anchorY ?? 1)) * item.height)) /
                    (item.arenaFloor.ry * item.height)) **
                    2 >
                  1)
            )
          })
        const actor = visibleActor(
          person.image,
          person.id,
          stack.point,
          person.self,
          person.spriteUrl,
          person.npc,
        )
        const image = actor ? null : visibleImage(compactPortraitSource(person.image))
        const previous =
          !actor && fade < 1
            ? visibleImage(
                compactPortraitSource(people[(index + people.length - 1) % people.length]!.image),
              )
            : null
        // Only the Ferryman uses a map interaction; NPCs stay out of player targeting.
        const ferryman = person.id === `npc:${FERRY_CONVERSATION_ID}`
        if (!person.npc || (ferryman && (view.ferry?.port || view.ferry?.passage))) {
          hitTargets.push({
            id: person.id,
            self: person.self,
            x,
            y: y - (ferryman && actor ? radius * 1.65 : radius),
            radius: radius + 4 * tokenScale,
            halfWidth: ferryman && actor ? 9 * tokenScale : undefined,
          })
        }
        identity.push(
          x,
          y,
          person.id,
          person.name,
          person.self,
          person.image,
          people.length,
          fade,
          image?.naturalWidth ?? 0,
          image?.naturalHeight || image?.height || 0,
          previous?.src ?? null,
          previous?.naturalWidth ?? 0,
          previous?.naturalHeight || previous?.height || 0,
          ghost,
          actor?.column ?? null,
          actor?.row ?? null,
        )
        const poseIndex = identity.length - 2
        const oldColumn = paintedIdentity?.[poseIndex]
        if (
          person.npc &&
          actor &&
          !actor.still &&
          typeof oldColumn === 'number' &&
          oldColumn !== actor.column
        ) {
          const { x, y } = identityPoint(p)
          const { width, height, anchorX } = APPEARANCE_FRAME
          const anchorY = actor.frameScale === 2 ? 56.5 : APPEARANCE_FRAME.anchorY
          const actorScale = actorScaleFor(person.self)
          // Cover the filtered pose's shadow and its device-pixel rounding.
          const pad = 8 / personRatio
          idlePoseChanges.set(poseIndex, {
            left: x - anchorX * actorScale - pad,
            top: y - anchorY * actorScale - pad,
            right: x + (width - anchorX) * actorScale + pad,
            bottom: y + (height - anchorY) * actorScale + pad,
          })
        }
        return [{ stack, feet: p, ghost, actor, image, previous }]
      })
    recordSample(sample, now)
    canvas.dataset.embodiedActors = String(embodiedActors)
    canvas.dataset.frameNow = String(now)
    canvas.dataset.frameStarted = String(start)
    if (retainedIdentityContext) {
      const loneTraveller = identities.length === 1 ? identities[0] : undefined
      const feet = loneTraveller?.feet
      fitIdentitySurface(
        compactStage &&
          identityRatio > 1 &&
          // If a peer or label needs the larger layer during a walk, keep it
          // until arrival. A landmark entering and leaving view must not
          // allocate a new surface on every crossing.
          (identitySurface.compact || !deferGroundRefinement) &&
          height >= 420 &&
          !ferryFrame &&
          (expandedMobile || (width < 600 && zoom >= 1.25)) &&
          locationLabels.length === 0 &&
          loneTraveller?.stack.people.length === 1 &&
          Boolean(loneTraveller.stack.people[0]?.self) &&
          Boolean(feet && Math.abs(feet.x - width / 2) < 48 && Math.abs(feet.y - height / 2) < 48),
      )
    }
    const repaintAllIdentities =
      !retainedIdentityContext ||
      returningToIdentityLayer ||
      !paintedIdentity ||
      identity.length !== paintedIdentity.length ||
      identity.some(
        (value, index) => value !== paintedIdentity![index] && !idlePoseChanges.has(index),
      )
    let poseBounds: LabelBounds | undefined
    if (!repaintAllIdentities)
      for (const bounds of idlePoseChanges.values()) {
        poseBounds = poseBounds
          ? {
              left: Math.min(poseBounds.left, bounds.left),
              top: Math.min(poseBounds.top, bounds.top),
              right: Math.max(poseBounds.right, bounds.right),
              bottom: Math.max(poseBounds.bottom, bounds.bottom),
            }
          : bounds
      }
    if (repaintAllIdentities || poseBounds) {
      let paintClip: LabelBounds | undefined
      if (retainedIdentityContext) {
        retainedIdentityContext.setTransform(
          identityRatio,
          0,
          0,
          identityRatio,
          -identitySurface.left,
          -identitySurface.top,
        )
        const clearBounds = poseBounds ?? paintedIdentityBounds
        if (clearBounds) {
          const left = Math.max(0, Math.floor(clearBounds.left * identityRatio) / identityRatio)
          const top = Math.max(0, Math.floor(clearBounds.top * identityRatio) / identityRatio)
          const right = Math.min(
            width,
            Math.ceil(clearBounds.right * identityRatio) / identityRatio,
          )
          const bottom = Math.min(
            height,
            Math.ceil(clearBounds.bottom * identityRatio) / identityRatio,
          )
          const clearWidth = Math.max(0, right - left)
          const clearHeight = Math.max(0, bottom - top)
          retainedIdentityContext.clearRect(left, top, clearWidth, clearHeight)
          if (poseBounds) {
            paintClip = { left, top, right, bottom }
            identityBounds = paintedIdentityBounds ? { ...paintedIdentityBounds } : null
            // Keep the original depth and label ordering where the pose overlaps
            // other identities. Pixels elsewhere already contain the same scene.
            retainedIdentityContext.save()
            retainedIdentityContext.beginPath()
            retainedIdentityContext.rect(left, top, clearWidth, clearHeight)
            retainedIdentityContext.clip()
          }
        } else retainedIdentityContext.clearRect(0, 0, width, height)
      } else {
        ctx.save()
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      }
      for (const { stack, feet, ghost, actor, image, previous } of identities) {
        drawPerson(stack, feet, ghost && Boolean(actor), actor, image, previous, paintClip)
        if (ghost && !actor) drawPerson(stack, feet, true, null, image, previous, paintClip)
      }
      // Labels are independent of actor bodies, click targets and the nearby-player list.
      // In a crowd prioritize the player and the center of the viewport, then skip collisions.
      const labelLimit = 12
      const dense = nameplates.length > labelLimit
      if (dense) {
        const centerDistance = ({ point }: Nameplate) =>
          (point.x - width / 2) ** 2 + (point.y - height / 2) ** 2
        nameplates.sort(
          (a, b) =>
            Number(b.person.self) - Number(a.person.self) || centerDistance(a) - centerDistance(b),
        )
      }
      const occupied: LabelBounds[] = []
      for (const nameplate of nameplates) {
        if (dense && occupied.length >= labelLimit) break
        paintNameplate(nameplate, occupied, dense)
      }
      if (locationLabels.length) {
        const fontSize = Math.max(11, Math.min(14, Math.round(12 * tokenScale)))
        const labelHeight = fontSize + 6
        const spacing = labelHeight + 4
        personContext.font = `600 ${fontSize}px Arial, sans-serif`
        for (const { text, x, y } of locationLabels) {
          const labelWidth = Math.ceil(personContext.measureText(text).width + 12)
          const left = Math.max(3, Math.min(width - labelWidth - 3, Math.round(x - labelWidth / 2)))
          const top = Math.max(3, Math.min(height - labelHeight - 3, Math.round(y)))
          for (const offset of [0, spacing, -spacing, spacing * 2]) {
            const bounds = {
              left,
              top: top + offset,
              right: left + labelWidth,
              bottom: top + offset + labelHeight,
            }
            if (
              bounds.top < 3 ||
              bounds.bottom > height - 3 ||
              occupied.some((other) => labelsOverlap(bounds, other))
            )
              continue
            occupied.push(bounds)
            includeIdentityBounds(left, bounds.top, bounds.right, bounds.bottom)
            paintMapLabel(personContext, text, bounds, fontSize, 'location', personRatio)
            break
          }
        }
      }
      if (poseBounds) retainedIdentityContext?.restore()
      if (retainedIdentityContext) {
        paintedIdentity = identity
        paintedIdentityBounds = identityBounds
      } else ctx.restore()
    }
    if (newEngineTerrain) {
      try {
        const shown = newEngineTerrain.present(
          canvas,
          seaLayer,
          retainedIdentityContext && identityCanvas
            ? {
                canvas: identityCanvas,
                x: identitySurface.x,
                y: identitySurface.y,
                width: identitySurface.w / identityRatio,
                height: identitySurface.h / identityRatio,
                changed: repaintAllIdentities || Boolean(poseBounds),
              }
            : undefined,
        )
        if (!shown) throw new Error('World frame could not be presented')
        setFrameOutput('pixi')
      } catch {
        disposeTerrainMeshes()
        draw(now, rafAt, remoteMoving)
        return
      }
    }
    const ended = performance.now()
    recordProjection(now, ended)
    if (timing) {
      timing.identityMs = ended - phaseAt
      timing.identityOccluders = occluders.length
      timing.identityOccluderChecks = identityOccluderChecks
      timing.immutableStaticImages =
        [...cache.values()].reduce(
          (total, entry) =>
            total +
            Number('close' in entry.ground) +
            [...entry.surfaces.values()].filter(({ canvas }) => 'close' in canvas).length,
          0,
        ) +
        [...sceneryBatches.values()].filter(({ layer }) => 'close' in layer).length +
        Number(Boolean(stationaryGround?.layer && 'close' in stationaryGround.layer)) +
        groundProjections.immutableImages +
        [...biomeRasters.values()].filter((raster) => 'close' in raster).length
      timing.completedAt = ended
      timing.biomeRasters = biomeRasters.size
      timing.biomeRasterPixels = biomeRasterPixels
      canvas.dataset.renderTiming = JSON.stringify(timing)
    }
    paintedChart = chartThisFrame
    recordGroundCoverage(now, () => visible.map(({ id }) => id))
    const cost = ended - start
    paintCost += (cost - paintCost) * 0.2
    frameTimes.push(cost)
    if (frameTimes.length > 120) frameTimes.shift()
    drawn++
    if (chartedFrame && !ferryFrame && walkRasterPressure < 8) warmChartGround(now)
    // Native throughput checks need completed frames, not the rounded batch
    // used by the ordinary low-frequency statistics. Timing remains opt-in.
    if (canvas.dataset.renderDiagnostics === 'frames') canvas.dataset.renderFrames = String(drawn)
    if (drawn % 60 === 0) {
      const sorted = [...frameTimes].sort((a, b) => a - b)
      canvas.dataset.frameP95 = String(Math.round(sorted[Math.floor(sorted.length * 0.95)] ?? 0))
      canvas.dataset.cachedSectors = String(cache.size)
      canvas.dataset.cachedPixels = String(cachedPixels)
      canvas.dataset.cachedGroundProjectionPixels = String(groundProjections.pixels)
      canvas.dataset.visibleScenery = String(scenery.length)
      canvas.dataset.detailedScenery = String(detailedScenery)
      canvas.dataset.renderFrames = String(drawn)
      canvas.dataset.visiblePlayers = String(view.players.length + 1)
    }
  }
  function loop(rafAt: number) {
    frame = 0
    if (disposed || paused || terrainContext !== 'ready' || document.visibilityState !== 'visible')
      return
    // A delayed RAF stamp can predate a receipt already applied on performance.now().
    // Sample every visual at callback entry on that same monotonic clock, retaining
    // the scheduled stamp separately for diagnostics. Never sample before a receipt.
    const callbackAt = performance.now(),
      now = Math.max(rafAt, callbackAt)
    const sample = motion.sample(now)
    // Motion can commit before React presents its matching ferry or shore view.
    // The motion subscription and view update both wake the frame loop.
    if (
      sectorMapEnabled &&
      sample.position.sectorId.startsWith('ferry:') !== view.position.sectorId.startsWith('ferry:')
    )
      return
    if (timingEnabled()) callbackStarted = callbackAt
    if (rasterZoomAt !== null && now >= rasterZoomAt) {
      rasterTile = tile
      rasterZoomAt = null
      clearCache()
      dirty = true
    }
    // Resize together with a settled zoom repaint, never during a walk frame or
    // while preserving the previous raster for a pinch or wheel gesture.
    if (rasterZoomAt === null && ratio !== sceneBackingRatio(quality)) resize()
    const remoteMoving = remoteMotion.moving(now) || npcMotion.moving(now),
      cameraMoving = sample.moving || sample.point.x !== camera.x || sample.point.y !== camera.y,
      groundBusy = cameraMoving || remoteMoving || heldPreviewDestination !== null
    // A step or a short walk can keep its existing rasters through the landing.
    // Longer motion earns a bounded refinement slot after its first few frames.
    if (groundBusy && !wasGroundBusy) nextMovingGroundBuildAt = now + 250
    wasGroundBusy = groundBusy
    const pacedWalking = quality !== 'low' && (cameraMoving || (quality === 'high' && remoteMoving))
    if (newEngineTerrain && groundBusy && !allowSoftwareWebGL && priorWalkRaf !== null) {
      // A single hitch can occur on either backend. Fall back for this map only
      // when successive refreshes repeatedly miss the interactive frame budget.
      const missed = rafAt - priorWalkRaf >= 50 || callbackAt - rafAt >= 50
      slowWebGLFrames = missed ? slowWebGLFrames + 2 : Math.max(0, slowWebGLFrames - 1)
      if (slowWebGLFrames >= 16) {
        disposeTerrainMeshes()
        dirty = true
      }
    } else slowWebGLFrames = 0
    if (groundBusy) {
      // Canvas submission can run late even when draw() returned quickly. It
      // can miss the refresh after a skipped paint or delay callback entry
      // without changing the timestamp of the scheduled refresh.
      const latePaint =
        priorWalkRaf !== null && (callbackAt - rafAt >= 16 || rafAt - priorWalkRaf >= 25)
      walkRasterPressure =
        quality === 'low'
          ? 0
          : latePaint
            ? Math.min(18, walkRasterPressure + 14)
            : Math.max(0, walkRasterPressure - 1)
      priorWalkRaf = rafAt
    } else {
      priorWalkRaf = null
      walkRasterPressure = 0
    }
    const finishingMotion = !groundBusy && (wasMoving || wasRemoteMoving)
    if (
      pendingArtRefreshes.size &&
      !finishingMotion &&
      (!groundBusy || ((sample.moving || remoteMoving) && movingGroundBuildReady(now)))
    ) {
      // Apply one cache-invalidating decode per frame, including immediately after key release.
      const [key, publish] = pendingArtRefreshes.has('regional-ground')
        ? (['regional-ground', pendingArtRefreshes.get('regional-ground')!] as const)
        : pendingArtRefreshes.entries().next().value!
      pendingArtRefreshes.delete(key)
      publish()
      nextMovingGroundBuildAt = now + 250
      dirty = true
    }
    // The compositor can take longer than draw() to submit a frame. When
    // late refreshes accumulate, give the queued frame room to finish.
    // Motion and ambient effects still sample the same monotonic clock.
    const constrainedWalk = paintCost > 13 || walkRasterPressure >= 16
    const pacedWalkFps = constrainedWalk ? 40 : 60
    const // Fill the gaps in water motion only when the visible scene fits the budget.
      smoothSea =
        openSeaVisible &&
        animate &&
        !reduced &&
        !cameraMoving &&
        !remoteMoving &&
        quality !== 'low' &&
        paintCost < 12,
      interval = sectorMapIsActive()
        ? 1000 /
          Math.min(
            pacedWalking ? pacedWalkFps : 60,
            newEngineTravelFrameRate({
              isFrozen: !groundBusy && (!animate || reduced),
              isMoving: groundBusy,
              clipFrameRate: sectorClipFrameRate,
            }),
          )
        : cameraMoving || remoteMoving
          ? 1000 / (pacedWalking ? pacedWalkFps : 60)
          : animate && !reduced
            ? 1000 /
              (smoothSea ? (quality === 'high' ? 45 : 40) : mapQualityBudgets[quality].idleFps)
            : 250
    // A callback delayed by canvas submission can arrive after the paint
    // budget even when its original refresh timestamp falls before the target.
    const walkingPaintDue = constrainedWalk
      ? now - last >= interval - 1
      : rafAt >= nextWalkPaint - 1 || now - last >= interval
    // Finishing motion must paint its endpoint before switching to the idle cadence.
    if (
      (dirty && !pacedWalking) ||
      ((pendingGroundRefinement || waitingForGroundLayer || (groundBlend && now - last >= 16)) &&
        !groundBusy) ||
      (clickedDestination !== null && now - last >= 16) ||
      (identityOnStage && !groundBusy) ||
      (wasMoving && !sample.moving) ||
      (wasRemoteMoving && !remoteMoving) ||
      (pacedWalking
        ? walkingPaintDue
        : smoothSea
          ? rafAt >= nextSeaPaint - 1
          : rafAt - lastPaintRaf >= interval - 1)
    ) {
      draw(now, rafAt, remoteMoving)
      // Keep healthy movement on the refresh clock. A late callback must
      // not also postpone the next refresh if the renderer still has headroom.
      nextWalkPaint = pacedWalking
        ? Math.max(
            nextWalkPaint + interval,
            (constrainedWalk ? now : rafAt) + Math.min(interval, 1000 / 60),
          )
        : -Infinity
      nextSeaPaint = smoothSea
        ? Math.max(nextSeaPaint + interval, rafAt + Math.min(interval, 1000 / 60))
        : -Infinity
      dirty = false
    }
    wasMoving = sample.moving
    wasRemoteMoving = remoteMoving
    if (!sample.moving && !heldKeys.size) decodeNextScenery()
    if (
      !frame &&
      (sample.moving ||
        remoteMoving ||
        sample.point.x !== camera.x ||
        sample.point.y !== camera.y ||
        rasterZoomAt !== null ||
        pendingGroundRefinement ||
        waitingForGroundLayer ||
        clickedDestination ||
        groundBlend ||
        identityOnStage ||
        (pendingArtRefreshes.size > 0 && heldPreviewDestination === null) ||
        (sectorMapIsActive()
          ? sectorSceneAnimated || canvas.dataset.renderDiagnostics === 'frames'
          : animate && !reduced))
    )
      frame = requestAnimationFrame(loop)
  }
  function requestDraw() {
    dirty = true
    if (
      !disposed &&
      !paused &&
      terrainContext === 'ready' &&
      !frame &&
      document.visibilityState === 'visible'
    )
      frame = requestAnimationFrame(loop)
  }
  function setFrameOutput(output: 'pixi' | 'canvas') {
    if (canvas.dataset.worldFrameOutput === output) return
    canvas.dataset.worldFrameOutput = output
    canvas.style.opacity = output === 'pixi' ? '0' : ''
    if (identityCanvas) identityCanvas.style.opacity = canvas.style.opacity
  }
  function disposeTerrainMeshes() {
    const terrain = newEngineTerrain
    newEngineTerrain = null
    setFrameOutput('canvas')
    terrain?.dispose()
  }
  // Give the first Canvas frame to the player before probing the GPU and
  // loading the mesh runtime. Devices without WebGL never download it.
  if (!sectorMapEnabled && terrainMeshes && typeof WebGLRenderingContext !== 'undefined')
    warmTerrainFrame = requestAnimationFrame(() => {
      warmTerrainFrame = requestAnimationFrame(() => {
        warmTerrainFrame = undefined
        void warmTerrain(terrainMeshes)
      })
    })

  async function warmTerrain(mount: HTMLDivElement) {
    const surface = document.createElement('canvas')
    const context = surface.getContext('webgl', {
      alpha: true,
      antialias: false,
      stencil: true,
      powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: !allowSoftwareWebGL,
    })
    if (!context) return
    if (!allowSoftwareWebGL) {
      const info = context.getExtension('WEBGL_debug_renderer_info')
      const backend = String(
        context.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER),
      )
      if (
        /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render/i.test(backend)
      ) {
        context.getExtension('WEBGL_lose_context')?.loseContext()
        return
      }
    }
    try {
      const { createNewEngineTravelTerrain } = await import('./new-engine-travel-terrain')
      if (disposed || context.isContextLost()) {
        context.getExtension('WEBGL_lose_context')?.loseContext()
        return
      }
      const terrain = await createNewEngineTravelTerrain(
        mount,
        context,
        compactStage ? 5_000_000 : 8_000_000,
        () => {
          queueMicrotask(() => {
            disposeTerrainMeshes()
            requestDraw()
          })
        },
      )
      if (disposed) terrain.dispose()
      else {
        newEngineTerrain = terrain
        requestDraw()
      }
    } catch {
      context.getExtension('WEBGL_lose_context')?.loseContext()
    }
  }
  const visibility = () => {
    if (document.visibilityState !== 'visible') {
      releaseHeldKeys()
      motion.suspend(performance.now())
    } else motion.resume(performance.now())
    if (frame) cancelAnimationFrame(frame)
    frame = 0
    if (
      !disposed &&
      !paused &&
      terrainContext === 'ready' &&
      document.visibilityState === 'visible'
    ) {
      last = 0
      lastPaintRaf = -Infinity
      nextWalkPaint = -Infinity
      priorWalkRaf = null
      walkRasterPressure = 0
      wasGroundBusy = false
      nextMovingGroundBuildAt = 0
      nextSeaPaint = -Infinity
      dirty = true
      frame = requestAnimationFrame(loop)
    }
  }
  document.addEventListener('visibilitychange', visibility)
  visibility()
  const pointers = new Map<number, { x: number; y: number }>()
  let pinch: { distance: number; zoom: number } | null = null,
    gestured = false
  const distance = () => {
    const [a, b] = [...pointers.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const applyZoom = (next: number) => {
    zoom = next
    tile = tileSize()
    if (!cache.size) {
      rasterTile = tile
      rasterZoomAt = null
    } else rasterZoomAt = performance.now() + 120
    requestDraw()
  }
  const changeZoom = (next: number) => {
    next = clampWorldZoom(Math.round(next * 100) / 100)
    if (zoomLocked || next === zoom) return
    applyZoom(next)
    onZoom(zoom)
  }
  const wheel = (event: WheelEvent) => {
    event.preventDefault()
    if (zoomLocked) return
    changeZoom(zoom * Math.exp(-event.deltaY * (event.ctrlKey ? 0.006 : 0.0015)))
  }
  const down = (event: PointerEvent) => {
    if (event.button !== 0) return
    canvas.setPointerCapture(event.pointerId)
    if (event.pointerType === 'touch') {
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.size === 2) {
        pinch = { distance: distance(), zoom }
        gestured = true
        drag = null
        return
      }
    }
    const bounds = canvas.getBoundingClientRect(),
      x = event.clientX - bounds.left,
      y = event.clientY - bounds.top,
      eventAt = Number(event.timeStamp),
      projection =
        (Number.isFinite(eventAt) && eventAt > 0
          ? paintedProjections.findLast((frame) => frame.at <= eventAt)
          : undefined) ?? paintedProjections.at(-1),
      ground = world(x, y, projection)
    const ferryTileCenter =
      projection?.rowScale === FERRY_ROW_SCALE &&
      Math.abs(ground.x - Math.floor(ground.x) - 0.5) < 0.17 &&
      Math.abs(ground.y - Math.floor(ground.y) - 0.5) < 0.17
    drag = {
      x: event.clientX,
      y: event.clientY,
      // Public scenery may extend beyond the navigation/peer snapshot. A click
      // submits intent there; only supplied navigation can preview the route,
      // and the server still validates the destination and every traversed cell.
      position: (() => {
        const position = pick(ground, renderSectors, projection?.camera.x ?? camera.x, true)
        if (
          !position ||
          (!position.sectorId.startsWith('void:') && !position.sectorId.startsWith('uncharted-'))
        )
          return position
        if (isLocalVoidWalk(view.position.sectorId, position.sectorId)) return position
        return view.sectors.some(
          (sector) =>
            sector.id === position.sectorId &&
            sector.cells.some(
              (cell) => cell.x === position.x && cell.y === position.y && cell.walkable,
            ),
        )
          ? position
          : null
      })(),
      player:
        hitTargets.find(
          (target) =>
            !target.self &&
            !(ferryTileCenter && target.id === `npc:${FERRY_CONVERSATION_ID}`) &&
            (target.halfWidth === undefined || Math.abs(target.x - x) <= target.halfWidth) &&
            Math.hypot(target.x - x, target.y - y) < target.radius,
        ) ?? null,
    }
  }
  const move = (event: PointerEvent) => {
    if (pointers.has(event.pointerId))
      pointers.set(event.pointerId, { x: event.clientX, y: event.clientY })
    if (pinch && pointers.size >= 2) {
      if (pinch.distance > 0) changeZoom((pinch.zoom * distance()) / pinch.distance)
      return
    }
    if (gestured) return
  }
  const up = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
    if (gestured) {
      if (pointers.size < 2) pinch = null
      if (!pointers.size) gestured = false
      drag = null
      return
    }
    if (event.button !== 0) return
    const start = drag
    drag = null
    if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 7) return
    const hit = start.player
    if (hit) {
      if (hit.id === `npc:${FERRY_CONVERSATION_ID}`) selectFerryman?.()
      else if (!hit.self) selectPlayer(hit.id)
      return
    }
    const position = start.position
    if (position) {
      releaseHeldKeys(false)
      if (!view.movementBlocked && !view.battleSessionId)
        clickedDestination = { position, at: performance.now() }
      select(position)
      requestDraw()
    }
  }
  const cancel = (event: PointerEvent) => {
    pointers.delete(event.pointerId)
    if (pointers.size < 2) pinch = null
    if (!pointers.size) gestured = false
    drag = null
  }
  const keyDirections: Record<string, WorldWalkDirection> = {
    arrowleft: 'west',
    arrowright: 'east',
    arrowup: 'north',
    arrowdown: 'south',
    w: 'north',
    a: 'west',
    s: 'south',
    d: 'east',
  }
  const diagonalHeadings = {
    '-1:-1': 'northwest',
    '1:-1': 'northeast',
    '-1:1': 'southwest',
    '1:1': 'southeast',
  } as const
  function heldHeading(): WorldWalkDirection | undefined {
    let direction: WorldWalkDirection | undefined
    let shifter = false
    let x = 0
    let y = 0
    for (const [input, heading] of heldKeys) {
      direction = heading
      shifter = input === shifterInput
      if (shifter) continue
      const offset = walkOffset[heading]
      // The most recently pressed key on each axis wins an opposing pair.
      if (offset.x) x = offset.x
      if (offset.y) y = offset.y
    }
    if (shifter || !x || !y) return direction
    return diagonalHeadings[`${x}:${y}` as keyof typeof diagonalHeadings]
  }
  function walkHeldKey(initial = false) {
    keyTimer = null
    const direction = heldHeading()
    if (!direction || disposed || paused || document.visibilityState !== 'visible') return
    const offset = walkOffset[direction]
    if (view.movementBlocked || view.battleSessionId) {
      releaseHeldKeys(false)
      return
    }
    const now = performance.now(),
      sample = motion.sample(now),
      approved = mapPoint(motion.approvedPosition(now), view.sectors, sample.point),
      pivot = motion.directionalOrigin(direction, view.sectors, now, sample),
      standing = mapPoint(pivot, view.sectors, sample.point)
    const lane = (point: MapPoint) => walkLane(offset, point)
    const sampleOnLane = Math.abs(lane(standing) - lane(sample.point)) < 1e-7
    const landing = mapPoint(motion.nextLanding(now), view.sectors, sample.point)
    const followingCurrentHeading =
      (landing.x - sample.point.x) * offset.x + (landing.y - sample.point.y) * offset.y > 1e-7
    // A fresh reversal starts from the visible tile. An older approval may be
    // ahead in the new direction only because the visual has already passed it.
    const useApproved =
      (!initial || followingCurrentHeading) &&
      Math.abs(lane(approved) - lane(standing)) < 1e-7 &&
      (approved.x - sample.point.x) * offset.x + (approved.y - sample.point.y) * offset.y > 0
    const p = useApproved ? approved : sampleOnLane ? sample.point : standing
    const base = { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }
    const localVoid = isVoidRealmSectorId(sample.position.sectorId)
    const pickStep = (point: MapPoint) =>
      pick(point) ?? pick(point, renderSectors, camera.x, !localVoid)
    const diagonal = offset.x !== 0 && offset.y !== 0
    const sectorAt = (id: string) => view.sectors.find((sector) => sector.id === id)
    let from = diagonal
      ? useApproved
        ? motion.approvedPosition(now)
        : pivot
      : (pickStep(base) ?? sample.position)
    let position: WorldPosition | null = null
    let first: WorldPosition | null = null
    let firstDuration: number | undefined
    // Keep a known legal route ahead of the key timer instead of exhausting a
    // single tile at every callback. WorldMotion still caps unconfirmed preview.
    for (let distance = 1; distance <= KEY_LOOKAHEAD_STEPS; distance++) {
      if (diagonal) {
        const step = directionalStep(from, offset, sectorAt)
        if (!step) break
        first ??= step.position
        firstDuration ??= step.durationMs
        position = from = step.position
        continue
      }
      const candidate = pickStep({
        x: base.x + offset.x * distance,
        y: base.y + offset.y * distance,
      })
      if (!candidate) break
      const source = view.sectors.find((sector) => sector.id === from.sectorId),
        adjacent =
          from.sectorId === candidate.sectorId &&
          Math.abs(from.x - candidate.x) + Math.abs(from.y - candidate.y) === 1,
        crossing = source?.exits.some(
          (exit) => samePosition(exit.from, from) && samePosition(exit.to, candidate),
        )
      // Void terrain connects across dry cardinal neighbors at sector edges.
      if (
        !adjacent &&
        !crossing &&
        !(localVoid && isLocalVoidWalk(sample.position.sectorId, candidate.sectorId))
      )
        break
      first ??= candidate
      position = candidate
      from = candidate
    }
    let cadence = STEP_MS
    if (position && first) {
      const sector = view.sectors.find((sector) => sector.id === sample.position.sectorId)
      const crossing = sector?.exits.find(
        (exit) => samePosition(exit.from, sample.position) && samePosition(exit.to, first),
      )
      cadence = Math.max(
        STEP_MS,
        firstDuration ?? crossing?.durationMs ?? sector?.stepMs ?? STEP_MS,
      )
      const requested = initial ? first : position
      const sendKeyWalk =
        initial ||
        heldDirection !== direction ||
        !requestedKeyDestination ||
        !samePosition(requestedKeyDestination, requested) ||
        (!sample.moving && !samePosition(sample.position, requested))
      if (sendKeyWalk) {
        initialKeyStep = initial
        heldReleaseOrigin = motion.nextLanding(now)
        heldFirstDestination = first
        requestedKeyDestination = requested
        heldPreviewDestination = position
      }
      heldDirection = direction
      // The release write can queue behind a delayed receipt. A tap must never
      // authorize three steps while it waits. Keep lookahead for interpolation
      // and extend the server route only after a held-key interval elapses.
      if (sendKeyWalk) {
        if (initial && !samePosition(first, position)) select(first, direction, position)
        else if (initial) select(position, direction)
        else select(position, direction, undefined, 'held')
        requestDraw()
      }
    } else if (heldDirection !== direction) {
      // A blocked turn must also cancel the previous click or held heading.
      requestedKeyDestination = null
      heldPreviewDestination = null
      heldDirection = direction
      onStop()
    }
    // Browser key-repeat never owns cadence or creates extra RPCs. The legal
    // terrain/exit duration controls the next intent; the server still commits it.
    // Selection/navigation work is part of this interval, not extra time
    // between steps. Keep the next intent on the captured authored deadline.
    keyTimer = setTimeout(walkHeldKey, Math.max(0, now + cadence - performance.now()))
  }
  const key = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return
    if (event.key === 'Escape') {
      event.preventDefault()
      releaseHeldKeys(false)
      if (!event.repeat) onStop()
      return
    }
    const name = event.key.toLowerCase(),
      direction = keyDirections[name]
    if (!Object.hasOwn(keyDirections, name) || !direction) return
    event.preventDefault()
    if (!event.repeat && !heldKeys.has(name)) holdDirection(name, direction)
  }
  function holdDirection(input: string | symbol, direction: WorldWalkDirection) {
    if (
      disposed ||
      paused ||
      document.visibilityState !== 'visible' ||
      navigator.onLine === false ||
      view.movementBlocked ||
      view.battleSessionId ||
      heldKeys.get(input) === direction
    )
      return
    const previous = heldHeading()
    heldKeys.delete(input)
    heldKeys.set(input, direction)
    if (!previous) onHeldMovementChange?.(true)
    if (previous === heldHeading()) return
    paintedHeldStep = null
    if (keyTimer !== null) clearTimeout(keyTimer)
    walkHeldKey(true)
  }
  function releaseDirection(input: string | symbol) {
    const previous = heldHeading()
    if (!heldKeys.delete(input)) return
    const direction = heldHeading()
    if (!direction) releaseHeldKeys()
    else if (direction !== previous) {
      paintedHeldStep = null
      if (keyTimer !== null) clearTimeout(keyTimer)
      walkHeldKey(true)
    }
  }
  const keyUp = (event: KeyboardEvent) => releaseDirection(event.key.toLowerCase())
  const blur = (event: FocusEvent) => {
    // A deliberate Approach/Attack replaces movement itself. Do not start an
    // extra release write immediately before its high-priority action click.
    const target = event.relatedTarget as HTMLElement | null
    releaseHeldKeys(!target?.getAttribute?.('data-world-primary-action'))
  }
  const worldKeyboardTarget = (target: EventTarget | null): target is Element => {
    if (!(target instanceof Element)) return false
    const workspace = canvas.closest('[data-world-workspace]')
    return Boolean(
      workspace &&
      (target === document.body ||
        target === document.documentElement ||
        workspace.contains(target)) &&
      !target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="slider"], [role="menu"], [role="dialog"], dialog',
      ) &&
      !workspace.querySelector('[role="dialog"], dialog[open]') &&
      !document.querySelector('[aria-modal="true"], dialog[open]'),
    )
  }
  const documentKey = (event: KeyboardEvent) => {
    // The World stays keyboard-controlled after opening it or using its sidebar.
    // Keep Escape local, and let controls that handled a key keep it.
    const name = event.key.toLowerCase()
    if (
      event.defaultPrevented ||
      !Object.hasOwn(keyDirections, name) ||
      !worldKeyboardTarget(event.target) ||
      (name.startsWith('arrow') && event.target.closest('[role="tablist"]'))
    )
      return
    key(event)
  }
  const focusChanged = (event: FocusEvent) => {
    if (heldKeys.size && !worldKeyboardTarget(event.target)) releaseHeldKeys()
  }
  const windowBlur = () => releaseHeldKeys()
  const windowOffline = () => {
    if (!heldKeys.size) return
    releaseHeldKeys(false)
    motion.clearPendingTurn()
    motion.hold(performance.now())
    requestDraw()
  }
  document.addEventListener('keydown', documentKey)
  document.addEventListener('keyup', keyUp, true)
  document.addEventListener('focusin', focusChanged)
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerup', up)
  canvas.addEventListener('pointercancel', cancel)
  canvas.addEventListener('keydown', key)
  canvas.addEventListener('blur', blur)
  window.addEventListener('blur', windowBlur)
  window.addEventListener('offline', windowOffline)
  canvas.addEventListener('wheel', wheel, { passive: false })
  const media = window.matchMedia('(prefers-reduced-motion: reduce)'),
    onReduced = () => {
      reduced = media.matches
      requestDraw()
    }
  media.addEventListener('change', onReduced)
  const stopMotionUpdates = sectorMapEnabled ? motion.subscribeVisual(requestDraw) : undefined
  const diagnosticRequests =
    sectorMapEnabled && typeof MutationObserver !== 'undefined'
      ? new MutationObserver(requestDraw)
      : null
  diagnosticRequests?.observe(canvas, { attributeFilter: ['data-render-diagnostics'] })
  return {
    setShifterDirection(direction: WorldWalkDirection | null) {
      if (direction) holdDirection(shifterInput, direction)
      else releaseDirection(shifterInput)
    },
    update(next: WorldView) {
      const profiling = timingEnabled()
      const started = profiling ? performance.now() : 0
      next = retainWorldSceneReferences(view, next)
      const terrain = worldRenderTerrain(next, renderSectors)
      const terrainChanged = terrain !== renderSectors
      const atlasChanged =
        view.geography !== next.geography || !sameAtlasTerrain(view.atlas, next.atlas)
      const discoveryProofChanged =
        (next.publicGrandDiscoveries ?? []).join(':') !==
        (view.publicGrandDiscoveries ?? []).join(':')
      renderSectors = terrain
      const peerStarted = performance.now()
      if (next.serverNow !== view.serverNow) ferryClockAt = peerStarted
      if (atlasChanged) {
        chartedTerrain = chartedTerrainAt(next.atlas)
        shoreSamples.clear()
        islandFringes = asterwakeOceanFringes(
          chartedTerrain,
          next.geography === 'isola-archipelago-v1',
        )
        clearCache()
        chartCoasts.clear()
        chartBiomeTransitions.clear()
      }
      if (view.position.sectorId !== next.position.sectorId) loadFerryVessel(next.position.sectorId)
      const changedDeck =
        view.position.sectorId.startsWith('ferry:') !== next.position.sectorId.startsWith('ferry:')
      view = next
      if (changedDeck) applyZoom(zoom)
      // Network refreshes deserialize a new object graph. Retain the exact
      // authority array only when all topology is equivalent, so ordinary
      // presence receipts avoid rebuilding remote navigation while real exits,
      // cadence and collision changes remain live.
      remoteMotion.update(next, peerStarted, camera)
      if (next.npcs?.some((npc) => npc.movement) || previousNpcTracks) {
        const receipt = npcReceipt(next)
        npcMotion.update(receipt, peerStarted, camera)
        previousNpcTracks = receipt.players.length > 0
      }
      const indexStarted = profiling ? performance.now() : 0
      const nextDependencies = new Set(visibleGroundIds)
      const relevantDependencies = new Set([...activeVisibleTerrainIds, ...nextDependencies])
      const indexRequired =
        !sectorMapIsActive() &&
        (changedDeck ||
          atlasChanged ||
          (terrainChanged &&
            (!activeVisibleTerrainIds.size || terrainDependenciesChanged(relevantDependencies))))
      if (indexRequired) {
        indexTerrain()
        loadClassicArt()
        loadRegionalArt()
      } else if (!sectorMapIsActive() && discoveryProofChanged) {
        grandDiscoveries = grandDiscoveryPlacements(
          renderSectors,
          view.publicGrandDiscoveries,
          view.geography,
        )
        clearStationaryScenery()
        loadRegionalArt()
      }
      if (profiling) {
        const ended = performance.now()
        pendingTiming ??= {
          updates: 0,
          updateMs: 0,
          peerUpdateMs: 0,
          lastPeerUpdateAt: 0,
          terrainIndexes: 0,
          terrainIndexMs: 0,
        }
        pendingTiming.updates!++
        pendingTiming.updateMs! += ended - started
        pendingTiming.peerUpdateMs! += indexStarted - peerStarted
        pendingTiming.lastPeerUpdateAt = peerStarted
        if (indexRequired) {
          pendingTiming.terrainIndexes!++
          pendingTiming.terrainIndexMs! += ended - indexStarted
        }
      }
      requestDraw()
    },
    settings(value: {
      animate: boolean
      zoom: number
      paused?: boolean
      zoomLocked?: boolean
      quality?: MapQuality
      preview?: boolean
      authorityOverlay?: boolean
      showLocationLabels?: boolean
    }) {
      animate = value.animate
      showLocationLabels = value.showLocationLabels ?? true
      const nextQuality = value.quality ?? DEFAULT_MAP_QUALITY
      const terrainResolutionChanged = ratio !== sceneBackingRatio(nextQuality)
      quality = nextQuality
      preview = value.preview ?? false
      authorityOverlay = value.authorityOverlay ?? false
      zoomLocked = value.zoomLocked ?? false
      paused = value.paused ?? false
      if (paused) releaseHeldKeys()
      if (paused && frame) {
        cancelAnimationFrame(frame)
        frame = 0
      }
      if (terrainResolutionChanged) resize()
      if (zoom !== value.zoom) applyZoom(value.zoom)
      requestDraw()
    },
    dispose() {
      if (disposed) return
      // A still-live host (such as switching to the globe) can shorten the route
      // before teardown. No timer or later disposal submits additional input.
      releaseHeldKeys()
      disposed = true
      stopMotionUpdates?.()
      diagnosticRequests?.disconnect()
      if (warmTerrainFrame !== undefined) cancelAnimationFrame(warmTerrainFrame)
      disposeTerrainMeshes()
      travelScene?.clear()
      groundProjections.dispose()
      decodeRequests.abort()
      sceneryDecodeQueue.length = 0
      groundDecodeQueue.length = 0
      for (const release of sceneryBitmapLeases.values()) release()
      for (const release of pendingSceneryLeases) release()
      sceneryBitmapLeases.clear()
      pendingSceneryLeases.clear()
      decodedScenery.clear()
      for (const source of localMotionImages.keys()) releaseLocalMotionImage(source)
      pendingArtRefreshes.clear()
      remoteMotion.dispose()
      compactPortraits.clear()
      actorFrames.clear()
      weatherVeil.clear()
      lighting.clear()
      for (const cloud of clouds) releaseStaticRaster(cloud)
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      document.removeEventListener('keydown', documentKey)
      document.removeEventListener('keyup', keyUp, true)
      document.removeEventListener('focusin', focusChanged)
      clearCache()
      for (const image of images.values()) image.onload = null
      for (const image of portraits.values()) {
        image.onload = null
        image.onerror = null
      }
      media.removeEventListener('change', onReduced)
      canvas.removeEventListener('contextlost', loseTerrainContext)
      canvas.removeEventListener('contextrestored', restoreTerrainContext)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', cancel)
      canvas.removeEventListener('keydown', key)
      canvas.removeEventListener('blur', blur)
      window.removeEventListener('blur', windowBlur)
      window.removeEventListener('offline', windowOffline)
      canvas.removeEventListener('wheel', wheel)
      pointers.clear()
      cache.clear()
      clearBiomeRasters()
      portraits.clear()
      actorAssets.clear()
      actorPositions.clear()
      paintedIdentity = null
      paintedIdentityBounds = null
      if (identityCanvas && identityContext) {
        identityCanvas.style.visibility = ''
        identityCanvas.width = 0
        identityCanvas.height = 0
      }
      for (const image of images.values()) image.onload = null
    },
  }
}
