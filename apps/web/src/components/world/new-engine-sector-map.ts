import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { ATLAS_ROWS, wrapAtlasColumn } from '@/world/topology'
import type { WorldAtlasCell, WorldSectorView } from '@/world/types'
import {
  regionalGround,
  worldCanvasImage,
  worldMapArtSource,
  type WorldMapImage,
} from './map-art-source'
import { mapSceneDomain } from './map-scene-domain'
import { MAP_X, MAP_Y } from './map-projection'
import type { MapPoint } from './world-motion'

const RESOLUTION = 16
// About a second of normal walking, always within the retained one-sector ring.
const LOOKAHEAD_TILES = 5
const SHORE_REACH = 4
const WATER_FIELD_REACH = 6
const OCEAN = 0x245465
const OCEAN_COLOR = '#245465'
const OCEAN_MATERIAL = worldMapArtSource('ocean-swell-v02.webp')
const UNCHARTED_COLOR = '#282d35'
const CHUNK_WIDTH = GRID_WIDTH * RESOLUTION
const CHUNK_HEIGHT = GRID_HEIGHT * RESOLUTION

type SectorSource = WorldSectorView | WorldAtlasCell
type TerrainGrid = Map<string, SectorSource>
type Swatch = [number, number, number, number]
type GroundMaterial = { source: WorldMapImage; data: ImageData }
const TEXTURE_SIZE = RESOLUTION * 8
type Ground = { kind: string; region: string; color: number }

const palettes: Record<string, readonly [number, number, number]> = {
  'verdant-expanse': [0x7f8256, 0x5f724e, 0x6a695c],
  'aureth-crown': [0x7d8a53, 0x5a744a, 0x777762],
  'hollow-coast': [0x9e795b, 0x746548, 0x76685c],
  'starfall-highlands': [0x857b6a, 0x696b55, 0x696570],
  frostmere: [0xb8c8c5, 0x849995, 0x86979d],
  emberreach: [0x876353, 0x665348, 0x61545a],
  'glasswind-desert': [0xae8b63, 0x7f7549, 0x8e6e57],
  'umbral-march': [0x67736b, 0x4e6058, 0x626373],
  asterwake: [0x847e56, 0x516c56, 0x777464],
  haven: [0x727970, 0x52675d, 0x707781],
  ashen: [0x78645a, 0x5e504f, 0x625662],
  fracture: [0x625b72, 0x4e5568, 0x6d667e],
  wayfarer: [0x7b7772, 0x5e695e, 0x6d6879],
  amber: [0x887255, 0x675e4b, 0x726557],
  amethyst: [0x746377, 0x594f65, 0x655b76],
}

const channels = (ink: number): Swatch => [ink >> 16, (ink >> 8) & 255, ink & 255, 255]
const sectorAddress = (x: number, y: number) => `${x}:${y}`
const isChart = (source: SectorSource): source is WorldAtlasCell => 'row' in source
const isWater = (kind: string) => kind === '~' || kind === 'w' || kind === 'i'
const isFlat = (kind: string) => kind === '=' || kind === 'b' || kind === 'j'

function terrainColor(kind: string, region: string) {
  const [field, forest, rock] = palettes[region] ?? palettes['verdant-expanse']!
  switch (kind) {
    case '~':
      return OCEAN
    case 'w':
      return 0x40747b
    case 'i':
      return 0x9ab2b5
    case 'l':
      return 0x902f28
    case 's':
      return 0xb39c74
    case '=':
    case 'j':
    case 'b':
      return 0x9d896c
    case 't':
      return forest
    case '#':
    case 'm':
      return rock
    default:
      return field
  }
}

/** Bounded multi-source flood for the new engine, adapted from terrainElevation.ts at 4c4d923. */
function flood<T>(seeds: T[], reach: number, around: (tile: T) => T[]) {
  const distances = new Map(seeds.map((tile) => [tile, 0]))
  const queue = [...seeds]
  for (let index = 0; index < queue.length; index++) {
    const tile = queue[index]!
    const distance = distances.get(tile)
    if (distance === undefined || distance >= reach) continue
    for (const neighbor of around(tile))
      if (!distances.has(neighbor)) {
        distances.set(neighbor, distance + 1)
        queue.push(neighbor)
      }
  }
  return distances
}

const indexedCells = new WeakMap<WorldSectorView, string[]>()
export function travelMaterialAt(
  source: SectorSource | undefined,
  x: number,
  y: number,
  ocean: boolean,
): Ground {
  const offset = y * GRID_WIDTH + x
  let kind = ocean ? '~' : '.'
  let region = source?.regionId ?? 'verdant-expanse'
  if (source) {
    if (isChart(source)) {
      kind = source.oceanTiles?.[offset] === '~' ? '~' : (source.waterTiles?.[offset] ?? '.')
    } else {
      region = source.warpedTheme ?? region
      let indexed = indexedCells.get(source)
      if (!indexed) {
        indexed = []
        for (const { x, y, terrain } of source.cells) indexed[y * GRID_WIDTH + x] = terrain
        indexedCells.set(source, indexed)
      }
      kind = source.oceanTiles?.[offset] === '~' ? '~' : (indexed[offset] ?? kind)
    }
  }
  return { kind, region, color: terrainColor(kind, region) }
}

// This halo provides both cross-sector color blending and the full reach of the new engine's coast field.
const BORDER = WATER_FIELD_REACH + 1
const FIELD_WIDTH = GRID_WIDTH + BORDER * 2
const FIELD_HEIGHT = GRID_HEIGHT + BORDER * 2

// Use the same weights on both sides of a public sector edge, including
// diagonal neighbours. Sample the same world texel from each material.
function regionBlendAxis(size: number) {
  return Array.from({ length: size }, (_, i) => {
    const distance = (Math.min(i, size - 1 - i) + 0.5) / RESOLUTION
    const t = Math.min(1, Math.max(0, (distance - 0.16) / 1.75))
    return { step: i < size / 2 ? -1 : 1, weight: 0.5 * (1 - t * t * (3 - 2 * t)) }
  })
}
const blendColumns = regionBlendAxis(CHUNK_WIDTH)
const blendRows = regionBlendAxis(CHUNK_HEIGHT)

function* bakeSector(
  context: CanvasRenderingContext2D,
  neighbors: readonly (SectorSource | undefined)[],
  origin: MapPoint,
  ocean: boolean,
  texture: ImageData | undefined,
  liquids: ImageData | undefined,
) {
  const at = (x: number, y: number) => {
    const dx = Math.floor(x / GRID_WIDTH)
    const dy = Math.floor(y / GRID_HEIGHT)
    return travelMaterialAt(
      neighbors[(dy + 1) * 3 + dx + 1],
      x - dx * GRID_WIDTH,
      y - dy * GRID_HEIGHT,
      ocean,
    )
  }
  const ground = Array.from({ length: FIELD_WIDTH * FIELD_HEIGHT }, (_, i) =>
    at((i % FIELD_WIDTH) - BORDER, Math.floor(i / FIELD_WIDTH) - BORDER),
  )
  const coordinates = ground.map((_, i) => i)
  const around = (i: number) => {
    const x = i % FIELD_WIDTH
    const y = Math.floor(i / FIELD_WIDTH)
    const neighbors: number[] = []
    if (x > 0) neighbors.push(i - 1)
    if (x + 1 < FIELD_WIDTH) neighbors.push(i + 1)
    if (y > 0) neighbors.push(i - FIELD_WIDTH)
    if (y + 1 < FIELD_HEIGHT) neighbors.push(i + FIELD_WIDTH)
    return neighbors
  }
  const water = coordinates.filter((index) => isWater(ground[index]!.kind))
  const land = coordinates.filter((index) => !isWater(ground[index]!.kind))
  const offshore = flood(land, WATER_FIELD_REACH, around)
  const inland = flood(water, SHORE_REACH, around)
  const flat = flood(
    land.filter((i) => isFlat(ground[i]!.kind)),
    SHORE_REACH,
    around,
  )
  const colors = ground.map(({ color, kind }, index): Swatch => {
    const base = channels(color)
    if (kind === 'i') return base
    if (isWater(kind)) {
      const distance = offshore.get(index) ?? WATER_FIELD_REACH
      const bank =
        distance === 1
          ? around(index)
              .map((i) => ground[i]!)
              .find(({ kind }) => !isWater(kind))
          : undefined
      const shelf = Math.max(0, 4 - distance)
      if (bank?.region === 'frostmere') return [102, 148, 151, 255]
      return [
        base[0] + shelf * 13,
        base[1] + shelf * 16,
        base[2] + shelf * 11,
        kind === '~' && ocean ? Math.min(255, shelf * 82) : 255,
      ]
    }
    if (isFlat(kind) || kind === 'l') return base
    const height = kind === 'm' || kind === '#' ? 3 : kind === 't' ? 2 : 0
    const coast = (inland.get(index) ?? SHORE_REACH + 1) - 1
    const settled = (flat.get(index) ?? SHORE_REACH + 2) - 2
    const terrace = Math.min(height, Math.max(0, Math.min(coast, settled)))
    if (kind === 's') return base
    if (coast === 0) return [base[0] + 40, base[1] + 29, base[2] + 14, 255]
    return [base[0] - terrace * 3, base[1] - terrace * 2, base[2] - terrace, 255]
  })

  const materials = neighbors.map((source) => {
    if (!source || (!isChart(source) && source.warpedTheme)) return
    const slot = regionalGround[source.regionId]
    if (slot === undefined || !texture) return
    return ((slot % 4) + Math.floor(slot / 4) * texture.width) * TEXTURE_SIZE * 4
  })
  const centerMaterial = materials[4]
  const transitions =
    centerMaterial !== undefined && materials.some((m) => m !== undefined && m !== centerMaterial)
  const image = context.createImageData(CHUNK_WIDTH, CHUNK_HEIGHT)
  const worldX = origin.x * RESOLUTION
  const worldY = origin.y * RESOLUTION
  const blends = Array.from({ length: RESOLUTION }, (_, i) => {
    const fraction = (i + 0.5) / RESOLUTION - 0.5
    const edge = Math.min(0.5, Math.max(0, (Math.abs(fraction) - 0.17) / 0.66))
    return { edge, step: Math.sign(fraction) }
  })
  // Perturb the material lookup, leaving click targets and authority cells fixed.
  const bend = (position: number) =>
    Math.round(Math.sin(position * 0.037) * 2 + Math.sin(position * 0.124))
  const columns = Array.from({ length: CHUNK_WIDTH }, (_, x) => bend(worldX + x))
  const rows = Array.from({ length: CHUNK_HEIGHT }, (_, y) => bend(worldY + y + 300))
  // A cold sector can exceed an entire frame. Yield in small bands while
  // retaining the private buffer until every shoreline and road is complete.
  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    if (y > 0 && y % 4 === 0) yield
    for (let x = 0; x < CHUNK_WIDTH; x++) {
      const sampleX = x + rows[y]!
      const sampleY = y + columns[x]!
      const dx = blends[(sampleX + RESOLUTION) % RESOLUTION]!
      const dy = blends[(sampleY + RESOLUTION) % RESOLUTION]!
      const cellIndex =
        (BORDER + Math.floor(sampleY / RESOLUTION)) * FIELD_WIDTH +
        BORDER +
        Math.floor(sampleX / RESOLUTION)
      const cell = colors[cellIndex]!
      const across = colors[cellIndex + dx.step]!
      const down = colors[cellIndex + dy.step * FIELD_WIDTH]!
      const corner = colors[cellIndex + dx.step + dy.step * FIELD_WIDTH]!
      const index = (y * CHUNK_WIDTH + x) * 4
      const grain =
        (((Math.imul(worldX + x, 92837111) ^ Math.imul(worldY + y, 689287499)) >>> 24) % 9) - 4
      const { kind, region } = ground[cellIndex]!
      const wet = isWater(kind) || kind === 'l'
      const atlas = wet ? liquids : texture
      const regionIndex = wet ? (kind === 'l' ? 3 : 1) : regionalGround[region]
      const atlasColumns = wet ? 2 : 4
      const textured = atlas && regionIndex !== undefined && !isFlat(kind) && kind !== 'i'
      const paintX = (worldX + x) & (TEXTURE_SIZE - 1)
      const paintY = (worldY + y) & (TEXTURE_SIZE - 1)
      const texel = textured
        ? ((paintY + Math.floor(regionIndex / atlasColumns) * TEXTURE_SIZE) * atlas.width +
            paintX +
            (regionIndex % atlasColumns) * TEXTURE_SIZE) *
          4
        : 0
      const bx = blendColumns[x]!,
        by = blendRows[y]!
      const blend = transitions && textured && !wet && (bx.weight > 0 || by.weight > 0)
      const shoreEdge =
        (isWater(ground[cellIndex + dx.step]!.kind) ? dx.edge : 0) +
        (isWater(ground[cellIndex + dy.step * FIELD_WIDTH]!.kind) ? dy.edge : 0)
      const landStrength = Math.max(0, 1 - 2 * shoreEdge)
      const textureStrength = textured ? (wet ? 0.38 : 0.67 * landStrength) : 0
      if (blend) {
        const offset = (paintY * atlas.width + paintX) * 4
        const a = offset + centerMaterial
        const b = offset + (materials[4 + bx.step] ?? centerMaterial)
        const d = offset + (materials[4 + 3 * by.step] ?? centerMaterial)
        const e = offset + (materials[4 + bx.step + 3 * by.step] ?? centerMaterial)
        if (
          (bx.weight && a !== b) ||
          (by.weight && a !== d) ||
          (bx.weight && by.weight && a !== e)
        ) {
          const mix =
            2 *
            Math.max(
              a === b ? 0 : bx.weight,
              a === d ? 0 : by.weight,
              a === e ? 0 : Math.min(bx.weight, by.weight),
            )
          const strength = landStrength * (0.67 + mix * 0.33)
          for (let c = 0; c < 3; c++) {
            const upper = atlas.data[a + c]! * (1 - bx.weight) + atlas.data[b + c]! * bx.weight
            const lower = atlas.data[d + c]! * (1 - bx.weight) + atlas.data[e + c]! * bx.weight
            const surface = upper * (1 - by.weight) + lower * by.weight
            const top = cell[c]! + (across[c]! - cell[c]!) * dx.edge
            const bottom = down[c]! + (corner[c]! - down[c]!) * dx.edge
            const base = top + (bottom - top) * dy.edge
            image.data[index + c] = base + (surface - base) * strength + grain * (1 - mix * 0.75)
          }
          const topAlpha = cell[3] + (across[3] - cell[3]) * dx.edge
          const bottomAlpha = down[3] + (corner[3] - down[3]) * dx.edge
          image.data[index + 3] = topAlpha + (bottomAlpha - topAlpha) * dy.edge
          continue
        }
      }
      for (let c = 0; c < 4; c++) {
        const top = cell[c]! + (across[c]! - cell[c]!) * dx.edge
        const bottom = down[c]! + (corner[c]! - down[c]!) * dx.edge
        const base = top + (bottom - top) * dy.edge
        image.data[index + c] =
          c === 3
            ? base
            : base + grain + (textured ? (atlas.data[texel + c]! - base) * textureStrength : 0)
      }
    }
  }
  context.putImageData(image, 0, 0)

  // Keep road and jetty centers visible through blended shore and terrace colors.
  for (let y = 0; y < GRID_HEIGHT; y++)
    for (let x = 0; x < GRID_WIDTH; x++) {
      const { kind } = ground[(y + BORDER) * FIELD_WIDTH + x + BORDER]!
      if (!isFlat(kind)) continue
      context.fillStyle = kind === '=' ? '#c5b39255' : '#d8bc885e'
      context.fillRect(x * RESOLUTION, y * RESOLUTION, RESOLUTION, RESOLUTION)
    }
}

interface Chunk {
  canvas: HTMLCanvasElement
  refined: boolean
  work?: ReturnType<typeof bakeSector>
  texture: ImageData | undefined
  liquids?: ImageData
  neighbors: readonly (SectorSource | undefined)[]
  column: number
  row: number
}

// The new engine retains a sector scope by source and reconciles its neighbors
// as the window moves. Canvas chunks let the same scene run without WebGL.
export function createNewEngineSectorMap(plane: HTMLDivElement) {
  const chunks = new Map<string, Chunk>()
  let domain: string | undefined
  let source: readonly WorldSectorView[] | undefined
  let grid: TerrainGrid = new Map()
  let anchor: MapPoint | undefined
  let scale = -1
  let density = -1
  let material: GroundMaterial | undefined
  let liquids: GroundMaterial | undefined
  function sampleMaterial(source: WorldMapImage, columns: number) {
    const sampler = document.createElement('canvas')
    sampler.width = columns * TEXTURE_SIZE
    sampler.height = 2 * TEXTURE_SIZE
    const context = sampler.getContext('2d')
    if (!context) return
    // Each region has its own two-pixel gutter. Sampling the entire sheet at
    // once repeats these gutters as horizontal and vertical lines on the map.
    const image = worldCanvasImage(source)
    const w = source.naturalWidth / columns,
      h = source.naturalHeight / 2
    for (let y = 0; y < 2; y++)
      for (let x = 0; x < columns; x++) {
        context.drawImage(
          image,
          x * w + 2,
          y * h + 2,
          w - 4,
          h - 4,
          x * TEXTURE_SIZE,
          y * TEXTURE_SIZE,
          TEXTURE_SIZE,
          TEXTURE_SIZE,
        )
      }
    return { source, data: context.getImageData(0, 0, sampler.width, sampler.height) }
  }
  let background = ''

  function retire(id: string, chunk: Chunk) {
    chunk.canvas.remove()
    chunk.canvas.width = chunk.canvas.height = 0
    chunks.delete(id)
  }
  function clear() {
    for (const [id, chunk] of chunks) retire(id, chunk)
    anchor = undefined
    plane.hidden = true
    if (background && plane.parentElement) plane.parentElement.style.background = ''
    background = ''
  }

  return {
    clear,
    present({
      sectors,
      direction,
      current,
      atlas,
      origin,
      screen,
      width,
      height,
      tile,
      landTexture,
      liquidTexture,
    }: {
      sectors: readonly WorldSectorView[]
      direction?: MapPoint
      current: WorldSectorView
      atlas: ReadonlyMap<string, WorldAtlasCell>
      origin: (sector: WorldSectorView) => MapPoint
      screen: (point: MapPoint) => MapPoint
      width: number
      height: number
      tile: number
      landTexture?: WorldMapImage
      liquidTexture?: WorldMapImage
    }) {
      const nextDomain = mapSceneDomain(current)
      if (nextDomain !== domain) {
        clear()
        domain = nextDomain
        source = undefined
      }
      const ocean = domain === 'atlas'
      const address = (column: number, row: number) =>
        sectorAddress(ocean ? wrapAtlasColumn(column) : column, row)
      if (source !== sectors) {
        source = sectors
        grid = new Map()
        for (const sector of sectors) {
          if (mapSceneDomain(sector) !== domain) continue
          const point = origin(sector)
          grid.set(address(point.x / GRID_WIDTH, point.y / GRID_HEIGHT), sector)
        }
      }
      const nextBackground = ocean
        ? `linear-gradient(#183b4e68,#183b4e68), center / 480px auto repeat url(${OCEAN_MATERIAL}) ${OCEAN_COLOR}`
        : UNCHARTED_COLOR
      if (plane.parentElement && background !== nextBackground) {
        background = nextBackground
        plane.parentElement.style.background = background
      }
      if (landTexture?.naturalWidth && material?.source !== landTexture)
        material = sampleMaterial(landTexture, 4)
      if (liquidTexture?.naturalWidth && liquids?.source !== liquidTexture)
        liquids = sampleMaterial(liquidTexture, 2)
      const base = origin(current)
      const baseScreen = screen(base)
      const chunkWidth = GRID_WIDTH * tile * MAP_X
      const chunkHeight = GRID_HEIGHT * tile * MAP_Y
      const baseColumn = base.x / GRID_WIDTH
      const baseRow = base.y / GRID_HEIGHT
      // At overview zoom the camera can cross a sector before a delayed scene
      // response arrives. Prepaint a public strip on both sides of wide views.
      const lead = ocean && width >= 3 * chunkWidth ? 1 : 0
      const left = baseColumn + Math.floor(-baseScreen.x / chunkWidth) - lead
      const right = baseColumn + Math.floor((width - baseScreen.x) / chunkWidth) + lead
      const top = baseRow + Math.floor(-baseScreen.y / chunkHeight)
      const bottom = baseRow + Math.floor((height - baseScreen.y) / chunkHeight)
      const sourceAt = (column: number, row: number) => {
        const key = address(column, row)
        return grid.get(key) ?? (ocean && row >= 0 && row < ATLAS_ROWS ? atlas.get(key) : undefined)
      }
      const visible = new Set<string>()
      const charted = new Set<string>()
      const paintedSectors = new Set<string>()
      let painted = 0
      let builds = 0
      let buildMs = 0
      let waiting = false
      // Prepare only the approaching edge of the existing spare ring. The
      // viewport always gets first use of the shared four-millisecond budget.
      const tiles: { column: number; row: number; ahead: boolean }[] = []
      for (let row = top; row <= bottom; row++)
        for (let column = left; column <= right; column++) tiles.push({ column, row, ahead: false })
      if (direction) {
        const dx = Math.sign(direction.x) * LOOKAHEAD_TILES * tile * MAP_X
        const dy = Math.sign(direction.y) * LOOKAHEAD_TILES * tile * MAP_Y
        const nextLeft = baseColumn + Math.floor((dx - baseScreen.x) / chunkWidth)
        const nextRight = baseColumn + Math.floor((width + dx - baseScreen.x) / chunkWidth)
        const nextTop = baseRow + Math.floor((dy - baseScreen.y) / chunkHeight)
        const nextBottom = baseRow + Math.floor((height + dy - baseScreen.y) / chunkHeight)
        for (let row = nextTop; row <= nextBottom; row++)
          for (let column = nextLeft; column <= nextRight; column++)
            if (row < top || row > bottom || column < left || column > right)
              tiles.push({ column, row, ahead: true })
      }
      const deadline = performance.now() + 4
      for (const { column, row, ahead } of tiles) {
        if (ahead && performance.now() >= deadline) break
        const center = sourceAt(column, row)
        if (!center && !ocean) continue
        const key = sectorAddress(column, row)
        let chunk = chunks.get(key)
        const neighborhood = [
          sourceAt(column - 1, row - 1),
          sourceAt(column, row - 1),
          sourceAt(column + 1, row - 1),
          sourceAt(column - 1, row),
          center,
          sourceAt(column + 1, row),
          sourceAt(column - 1, row + 1),
          sourceAt(column, row + 1),
          sourceAt(column + 1, row + 1),
        ]
        // Ocean uses one static backdrop. Only bake ocean immediately alongside a bank.
        if (!center && !neighborhood.some(Boolean)) continue
        if (!ahead) visible.add(key)
        if (!ahead && center) {
          paintedSectors.add(center.id)
          if (isChart(center)) charted.add(center.id)
        }
        const sameTerrain = chunk?.neighbors.every((entry, i) => entry === neighborhood[i])
        if (
          chunk &&
          sameTerrain &&
          chunk.refined &&
          chunk.texture === material?.data &&
          chunk.liquids === liquids?.data
        )
          continue
        if (!chunk) {
          const canvas = document.createElement('canvas')
          canvas.width = CHUNK_WIDTH
          canvas.height = CHUNK_HEIGHT
          chunk = {
            canvas,
            neighbors: neighborhood,
            column,
            row,
            refined: false,
            texture: undefined,
          }
          chunks.set(key, chunk)
          plane.append(canvas)
          painted++
        }
        const context = chunk.canvas.getContext('2d')
        if (!context) continue
        if (!sameTerrain || chunk.texture !== material?.data || chunk.liquids !== liquids?.data) {
          chunk.work = undefined
          chunk.neighbors = neighborhood
          chunk.texture = material?.data
          chunk.liquids = liquids?.data
          chunk.refined = false
        }
        const buildStart = performance.now()
        if (builds === 0 || buildStart < deadline) {
          chunk.work ??= bakeSector(
            context,
            neighborhood,
            { x: column * GRID_WIDTH, y: row * GRID_HEIGHT },
            ocean,
            material?.data,
            liquids?.data,
          )
          do {
            if (chunk.work.next().done) {
              chunk.work = undefined
              chunk.refined = true
              break
            }
          } while (performance.now() < deadline)
          buildMs += performance.now() - buildStart
          builds++
        }
        if (!chunk.refined) {
          if (!ahead) waiting = true
          if (!sameTerrain) {
            context.clearRect(0, 0, CHUNK_WIDTH, CHUNK_HEIGHT)
            if (!center) continue
            for (let y = 0; y < GRID_HEIGHT; y++)
              for (let x = 0; x < GRID_WIDTH; x++) {
                const { kind, color } = travelMaterialAt(center, x, y, ocean)
                if (kind === '~' && ocean) continue
                context.fillStyle = `#${color.toString(16).padStart(6, '0')}`
                context.fillRect(x * RESOLUTION, y * RESOLUTION, RESOLUTION, RESOLUTION)
              }
          }
        }
      }

      // Retain one spare ring while traversing. Only the group origin and scale
      // change on a typical movement frame, including during a zoom gesture.
      for (const [id, chunk] of chunks)
        if (
          chunk.column < left - 1 ||
          chunk.column > right + 1 ||
          chunk.row < top - 1 ||
          chunk.row > bottom + 1
        )
          retire(id, chunk)
      const movedAnchor =
        !anchor ||
        Math.abs(anchor.x - base.x) > GRID_WIDTH * 5 ||
        Math.abs(anchor.y - base.y) > GRID_HEIGHT * 5
      if (movedAnchor) anchor = base
      const group = anchor!
      const point = screen(group)
      // These canvases compose on display pixels, independently of the foreground backing store.
      const pixelRatio = window.devicePixelRatio || 1
      const snap = (value: number) => Math.round(value * pixelRatio) / pixelRatio
      const leftAt = (column: number) => snap((column * GRID_WIDTH - group.x) * MAP_X * tile)
      const topAt = (row: number) => snap((row * GRID_HEIGHT - group.y) * MAP_Y * tile)
      for (const [id, { canvas, column, row }] of chunks) {
        const hidden = !visible.has(id)
        if (canvas.hidden !== hidden) canvas.hidden = hidden
        if (!movedAnchor && painted === 0 && tile === scale && density === pixelRatio) continue
        const left = leftAt(column)
        const top = topAt(row)
        canvas.style.left = `${left}px`
        canvas.style.top = `${top}px`
        canvas.style.width = `${leftAt(column + 1) - left}px`
        canvas.style.height = `${topAt(row + 1) - top}px`
      }
      scale = tile
      density = pixelRatio
      plane.style.transform = `translate3d(${snap(point.x)}px, ${snap(point.y)}px, 0)`
      plane.hidden = false
      return {
        charted,
        paintedSectors,
        chunks: chunks.size,
        pixels: chunks.size * CHUNK_WIDTH * CHUNK_HEIGHT,
        painted,
        builds,
        buildMs,
        waiting,
        textured: Boolean(material) && !waiting,
      }
    },
  }
}
