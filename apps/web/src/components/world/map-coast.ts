import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { ASTERWAKE_REGION_ID } from '@/world/asterwake'
import { hashString } from '@/world/terrain-gen'
import type { WorldSectorView, WorldView } from '@/world/types'
import { atlasNeighbor, WORLD_MAP_WIDTH, wrapAtlasColumn } from '@/world/topology'
import { MAP_X, MAP_Y, projectMapPoint, unprojectMapPoint } from './map-projection'
import type { MapPoint } from './world-motion'
import type { SurfaceWeather } from './map-water'

export interface CoastEdge {
  side: 0 | 1 | 2 | 3
  from: number
  to: number
  seed: number
  openStart: boolean
  openEnd: boolean
}

/** A conservative proof that supplied opaque public ground hides the open sea. */
export function publicGroundCoversViewport(
  sectors: readonly WorldSectorView[],
  coasts: ReadonlyMap<string, readonly CoastEdge[]>,
  camera: MapPoint,
  tile: number,
  width: number,
  height: number,
  sampledShore = false,
) {
  if (
    ![width, height, tile, camera.x, camera.y].every(Number.isFinite) ||
    tile <= 0 ||
    width <= 0 ||
    height <= 0
  )
    return false
  const ground = new Set<string>()
  for (const sector of sectors) {
    if (
      sector.charted &&
      sector.cells.length === GRID_WIDTH * GRID_HEIGHT &&
      sector.atlasColumn !== undefined &&
      sector.atlasRow !== undefined &&
      !sector.warpedTheme &&
      !sector.oceanTiles &&
      !(
        sector.regionId === ASTERWAKE_REGION_ID && sector.cells.some((cell) => cell.terrain === '~')
      ) &&
      coasts.get(sector.id)?.length === 0
    )
      ground.add(`${sector.atlasColumn}:${sector.atlasRow}`)
  }
  // Pad the world rectangle around the viewport. Leave room for the filtered edge of the last backing pixel.
  // The sampled coast can be transparent within a dry sector's edge when the
  // neighbouring sector is ocean. Prove coverage of the sampling border too.
  const shoreMargin = sampledShore ? 1 : 0
  const horizontal = (width / 2 + 2) / (tile * MAP_X) + shoreMargin
  const vertical = (height / 2 + 2) / (tile * MAP_Y) + shoreMargin
  const left = Math.floor((camera.x - horizontal) / GRID_WIDTH)
  const right = Math.floor((camera.x + horizontal) / GRID_WIDTH)
  const top = Math.floor((camera.y - vertical) / GRID_HEIGHT)
  const bottom = Math.floor((camera.y + vertical) / GRID_HEIGHT)
  if ((right - left + 1) * (bottom - top + 1) > ground.size) return false
  for (let row = top; row <= bottom; row++)
    for (let column = left; column <= right; column++)
      if (!ground.has(`${wrapAtlasColumn(column)}:${row}`)) return false
  return true
}
const offsets = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const

/** A missing loaded chunk is never an ocean: consult the complete public overview. */
export function buildPublicCoasts(view: Pick<WorldView, 'sectors' | 'atlas'>) {
  const occupied = new Set([
    ...(view.atlas ?? [])
      .filter((cell) => cell.charted)
      .map((cell) => `${cell.column}:${cell.row}`),
    ...view.sectors
      .filter((s) => s.charted && s.atlasColumn !== undefined && s.atlasRow !== undefined)
      .map((s) => `${s.atlasColumn}:${s.atlasRow}`),
  ])
  const field = new Map<string, CoastEdge[]>()
  for (const sector of view.sectors) {
    const column = sector.atlasColumn,
      row = sector.atlasRow
    let cells: Map<string, string> | undefined
    const edges =
      view.atlas && sector.charted && column !== undefined && row !== undefined
        ? publicCoastEdges(
            column,
            row,
            (c, r) => occupied.has(`${c}:${r}`),
            (x, y) => {
              cells ??= new Map(sector.cells.map((cell) => [`${cell.x}:${cell.y}`, cell.terrain]))
              return cells.get(`${x}:${y}`)
            },
          )
        : []
    field.set(sector.id, edges)
  }
  return field
}

export function publicCoastEdges(
  column: number,
  row: number,
  occupied: (column: number, row: number) => boolean,
  surface: (x: number, y: number) => string | undefined,
) {
  const edges: CoastEdge[] = []
  // Interior chunks cannot expose a coast. Avoid indexing all their cells.
  if (
    offsets.every(([dx, dy]) => {
      const neighbor = atlasNeighbor(column, row, dx, dy)
      return neighbor && occupied(neighbor.column, neighbor.row)
    })
  )
    return edges
  for (let side = 0; side < 4; side++) {
    const [dx, dy] = offsets[side]!
    const neighbor = atlasNeighbor(column, row, dx, dy)
    if (neighbor && occupied(neighbor.column, neighbor.row)) continue
    const length = side % 2 ? GRID_HEIGHT : GRID_WIDTH
    let start: number | null = null
    for (let i = 0; i <= length; i++) {
      const x = side === 1 ? GRID_WIDTH - 1 : side === 3 ? 0 : i,
        y = side === 0 ? 0 : side === 2 ? GRID_HEIGHT - 1 : i,
        terrain = i < length ? surface(x, y) : undefined,
        land =
          terrain !== undefined &&
          terrain !== '~' &&
          terrain !== 'w' &&
          terrain !== 'l' &&
          terrain !== '?'
      if (land && start === null) start = i
      if (!land && start !== null) {
        edges.push({
          side: side as CoastEdge['side'],
          from: start,
          to: i,
          seed: hashString(`${column}:${row}:${side}`),
          openStart: false,
          openEnd: false,
        })
        start = null
      }
    }
  }
  // An exposed side can end at another occupied chunk or in the middle of
  // its own water channel. Round only the open-sea corners where two full
  // land edges meet and the diagonal has no public terrain.
  const corners = [
    { x: -1, y: -1, horizontal: 0, vertical: 3 },
    { x: 1, y: -1, horizontal: 0, vertical: 1 },
    { x: -1, y: 1, horizontal: 2, vertical: 3 },
    { x: 1, y: 1, horizontal: 2, vertical: 1 },
  ] as const
  for (const corner of corners) {
    const diagonal = atlasNeighbor(column, row, corner.x, corner.y)
    if (diagonal && occupied(diagonal.column, diagonal.row)) continue
    const xEnd = corner.x > 0 ? 'openEnd' : 'openStart'
    const yEnd = corner.y > 0 ? 'openEnd' : 'openStart'
    const horizontal = edges.find(
      (edge) =>
        edge.side === corner.horizontal &&
        (corner.x > 0 ? edge.to === GRID_WIDTH : edge.from === 0),
    )
    const vertical = edges.find(
      (edge) =>
        edge.side === corner.vertical && (corner.y > 0 ? edge.to === GRID_HEIGHT : edge.from === 0),
    )
    if (horizontal && vertical) {
      horizontal[xEnd] = true
      vertical[yEnd] = true
    }
  }
  return edges
}

/** Positive distance points out to sea. Dry material uses a separate inland pass. */
export function coastPoint(
  edge: CoastEdge,
  t: number,
  distance: number,
): readonly [number, number] {
  const along = edge.from + (edge.to - edge.from) * t,
    // Keep the legal ground intact. This wet apron only extends into public
    // sea, tapering to the authored endpoints and away from the bank's face.
    apron =
      Math.sin(t * Math.PI) ** 2 *
      (0.32 +
        Math.sin(along * 0.67 + edge.seed) * 0.17 +
        Math.sin(along * 1.46 + edge.seed) * 0.075),
    outward =
      distance +
      apron * Math.max(0, 1 - Math.abs(distance) / 0.92) +
      (Math.sin(along * 1.23 + edge.seed) * 0.12 + Math.sin(along * 2.81 + edge.seed) * 0.045) *
        distance *
        Math.sin(t * Math.PI)
  return edge.side === 0
    ? [along, -outward]
    : edge.side === 1
      ? [GRID_WIDTH + outward, along]
      : edge.side === 2
        ? [along, GRID_HEIGHT + outward]
        : [-outward, along]
}
function trace(
  context: CanvasRenderingContext2D,
  edge: CoastEdge,
  tile: number,
  distance: number,
  reverse = false,
  broken = false,
) {
  const steps = Math.max(6, (edge.to - edge.from) * 3)
  for (let i = 0; i <= steps; i++) {
    const point = coastPoint(edge, reverse ? 1 - i / steps : i / steps, distance)
    if ((i === 0 && !reverse) || (broken && (i + edge.seed) % 7 === 0))
      context.moveTo(point[0] * tile, point[1] * tile)
    else context.lineTo(point[0] * tile, point[1] * tile)
  }
}

export const AUTHORED_BEACHES = [
  { id: 'Southstrand', regionId: 'hollow-coast', column: 68, row: 51, radius: 3, major: true },
  {
    id: 'Sunlit Strand',
    regionId: 'verdant-expanse',
    column: 68,
    row: 21,
    radius: 2,
    major: false,
  },
  { id: 'Golden Inlet', regionId: 'aureth-crown', column: 56, row: 34, radius: 2, major: false },
] as const

/** Exactly three named sandy coast clusters; missing/private coast never becomes land. */
export function authoredBeach(regionId: string, column?: number, row?: number) {
  if (column === undefined || row === undefined) return null
  return (
    AUTHORED_BEACHES.find(
      (beach) =>
        beach.regionId === regionId &&
        Math.hypot(column - beach.column, row - beach.row) <= beach.radius,
    ) ?? null
  )
}

type CoastPalette = {
  dry: string
  wet: string
  shelf: string
  stone: string
  width: number
}

const commonCoast: CoastPalette = {
  dry: '181,159,113',
  wet: '#635f4c',
  shelf: '#65998f',
  stone: '#9a947d',
  width: 0.7,
}
const rockyCoast: CoastPalette = {
  dry: '132,129,112',
  wet: '#4c5149',
  shelf: '#578b86',
  stone: '#b3ac96',
  width: 0.44,
}
const regionalCoasts: Record<string, CoastPalette> = {
  frostmere: {
    dry: '165,150,125',
    wet: '#575b54',
    shelf: '#72a3a0',
    stone: '#d0c7b8',
    width: 0.82,
  },
  'hollow-coast': rockyCoast,
  'starfall-highlands': rockyCoast,
  'umbral-march': {
    dry: '104,110,78',
    wet: '#4e5242',
    shelf: '#5a8070',
    stone: '#8b9b78',
    width: 0.56,
  },
  'glasswind-desert': {
    dry: '199,176,130',
    wet: '#77674a',
    shelf: '#6b9f92',
    stone: '#c6b79c',
    width: 0.9,
  },
  emberreach: {
    dry: '110,101,96',
    wet: '#494846',
    shelf: '#638982',
    stone: '#948785',
    width: 0.56,
  },
}

function colourBand(
  context: CanvasRenderingContext2D,
  edge: CoastEdge,
  tile: number,
  from: number,
  to: number,
) {
  // A perpendicular gradient uses the nominal offsets. A perturbed midpoint
  // can leave the far edge tinted where the wavy shelf is narrower.
  const near = coastPoint(edge, 0, from)
  const far = coastPoint(edge, 0, to)
  return context.createLinearGradient(near[0] * tile, near[1] * tile, far[0] * tile, far[1] * tile)
}

function paintBand(
  context: CanvasRenderingContext2D,
  edge: CoastEdge,
  tile: number,
  from: number,
  to: number,
  colour: CanvasGradient | string,
) {
  context.beginPath()
  trace(context, edge, tile, from)
  trace(context, edge, tile, to, true)
  context.closePath()
  context.fillStyle = colour
  context.fill()
}

/** Inland texture must not inherit the sea apron: the raster clips at legal ground. */
function landPoint(edge: CoastEdge, t: number, depth: number): readonly [number, number] {
  const along = edge.from + (edge.to - edge.from) * t
  const inland =
    depth *
    (0.89 + Math.sin(along * 4.3 + edge.seed) * 0.22 + Math.sin(along * 8.1 + edge.seed) * 0.11)
  return edge.side === 0
    ? [along, inland]
    : edge.side === 1
      ? [GRID_WIDTH - inland, along]
      : edge.side === 2
        ? [along, GRID_HEIGHT - inland]
        : [inland, along]
}

function paintLandBand(
  context: CanvasRenderingContext2D,
  edge: CoastEdge,
  tile: number,
  width: number,
  colour: CanvasGradient,
  from = 0,
  to = 1,
  broken = false,
) {
  const steps = Math.max(8, Math.ceil((edge.to - edge.from) * (to - from) * 8))
  context.beginPath()
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i <= steps; i++) {
      const fraction = side ? 1 - i / steps : i / steps
      const t = from + (to - from) * fraction
      // Taper each wrack patch to an inland tip; leave clear sediment gaps.
      const taper = broken ? Math.sin(fraction * Math.PI) : 1
      const depth = side ? 0.04 + width * taper : broken ? 0.04 * Math.max(0, 1 - taper * 2) : 0
      const [x, y] = landPoint(edge, t, depth)
      if (side === 0 && i === 0) context.moveTo(x * tile, y * tile)
      else context.lineTo(x * tile, y * tile)
    }
  }
  context.closePath()
  context.fillStyle = colour
  context.fill()
}

/** Cache dry sediment and stone details with the land raster. */
export function paintCoastLand(
  context: CanvasRenderingContext2D,
  edges: readonly CoastEdge[],
  tile: number,
  regionId: string,
  address?: { atlasColumn?: number; atlasRow?: number },
) {
  const beach = edges.length
    ? authoredBeach(regionId, address?.atlasColumn, address?.atlasRow)
    : null
  const palette = beach
    ? {
        dry: beach.major ? '229,204,145' : '217,193,139',
        wet: '#a38b68',
        shelf: '#7caeaa',
        stone: '#bba47c',
        width: beach.major ? 2.55 : 1.36,
      }
    : (regionalCoasts[regionId] ?? commonCoast)
  context.save()
  for (const edge of edges) {
    if (beach) {
      // A soft rock-to-sand elevation drop backs the legal beach shelf, never
      // placing traversable terrain or fabricating land in unrevealed ocean.
      const slope = colourBand(context, edge, tile, -palette.width - 0.65, -palette.width)
      slope.addColorStop(0, 'rgba(61,66,59,0)')
      slope.addColorStop(0.6, 'rgba(93,93,76,.34)')
      slope.addColorStop(1, 'rgba(159,138,104,.20)')
      paintLandBand(context, edge, tile, palette.width + 0.65, slope)
    }
    const gradient = colourBand(context, edge, tile, 0, -palette.width)
    gradient.addColorStop(0, `rgba(${palette.dry},.96)`)
    gradient.addColorStop(0.19, `rgba(${palette.dry},.83)`)
    gradient.addColorStop(0.59, `rgba(${palette.dry},.27)`)
    gradient.addColorStop(1, 'transparent')
    paintLandBand(context, edge, tile, palette.width, gradient)
    // Dark wet-sediment tongues reach into legal ground in short, separated
    // patches. They change only the cached surface material: the authored
    // border, walkability and sea apron remain exactly where they were.
    const wash = colourBand(context, edge, tile, 0, -0.72)
    wash.addColorStop(0, palette.wet)
    wash.addColorStop(0.38, `rgba(${palette.dry},.58)`)
    wash.addColorStop(1, 'transparent')
    const washPatches = Math.max(3, Math.ceil((edge.to - edge.from) / 1.7))
    for (let i = 0; i < washPatches; i++) {
      const seed = hashString(`${edge.seed}:${edge.from}:${i}:wash`)
      const from = (i + 0.04 + (seed % 11) / 100) / washPatches
      const to = Math.min(1, (i + 0.5 + ((seed >>> 7) % 19) / 100) / washPatches)
      paintLandBand(context, edge, tile, 0.34 + ((seed >>> 15) % 15) / 100, wash, from, to, true)
    }
    const wrack = colourBand(context, edge, tile, 0, -0.36)
    wrack.addColorStop(0, 'rgba(48,49,44,.72)')
    wrack.addColorStop(0.42, `rgba(${palette.dry},.51)`)
    wrack.addColorStop(1, 'rgba(48,49,44,0)')
    const patches = Math.ceil((edge.to - edge.from) * 1.6)
    for (let i = 0; i < patches; i++) {
      const seed = hashString(`${edge.seed}:${edge.from}:${i}:wrack`)
      const from = (i + 0.06 + (seed % 13) / 100) / patches
      const to = (i + 0.62 + ((seed >>> 8) % 21) / 100) / patches
      paintLandBand(context, edge, tile, 0.12 + (seed % 19) / 100, wrack, from, to, true)
    }
    context.fillStyle = palette.stone
    const count = (edge.to - edge.from) * 5
    for (let i = 0; i < count; i++) {
      const seed = hashString(`${edge.seed}:${edge.from}:${i}:gravel`)
      const fraction = (i + (seed % 79) / 79) / count
      const [x, y] = landPoint(edge, fraction, 0.09 + ((seed >>> 8) % 47) / 100)
      const size = tile * (0.015 + ((seed >>> 16) % 42) / 1000)
      context.globalAlpha = 0.15 + (seed % 23) / 100
      context.fillRect(x * tile, y * tile, size * 1.6, size)
      if (seed % 7 === 0)
        context.fillRect((x + 0.025) * tile, (y - 0.045) * tile, size * 0.9, size * 1.25)
    }
    context.globalAlpha = 1
    // Rooted tufts interrupt long grassy or marshy banks while rocky and cold
    // shores keep their more exposed silhouettes.
    if (
      !beach &&
      (regionId === 'verdant-expanse' || regionId === 'hollow-coast' || regionId === 'umbral-march')
    ) {
      context.beginPath()
      context.strokeStyle =
        regionId === 'hollow-coast' ? 'rgba(141,149,109,.56)' : 'rgba(103,119,66,.62)'
      context.lineWidth = tile * 0.012
      for (let i = 0; i < edge.to - edge.from; i++) {
        const seed = hashString(`${edge.seed}:${edge.from + i}:reeds`)
        if (seed % 5 < 2) continue
        const t = (i + 0.24 + (seed % 47) / 100) / (edge.to - edge.from)
        const [x, y] = landPoint(edge, t, 0.25 + (seed % 19) / 100)
        for (let blade = -1; blade <= 1; blade++) {
          context.moveTo((x + blade * 0.025) * tile, y * tile)
          context.lineTo((x + blade * 0.062) * tile, (y - 0.09 - (seed % 7) / 100) * tile)
        }
      }
      context.stroke()
    }
  }
  context.restore()
}

const SHELF_DEPTH = 2.65
// The outline varies by at most 16.5%. Finish fading inside its shallowest dip
// so a deep shelf cannot paint over the shallows from an adjoining coastline.
const SHELF_BLEND = SHELF_DEPTH * 0.82
function shelfStops(gradient: CanvasGradient, palette: CoastPalette) {
  gradient.addColorStop(0, palette.wet)
  gradient.addColorStop(0.18, palette.shelf)
  gradient.addColorStop(0.56, 'rgba(57,107,115,.82)')
  gradient.addColorStop(1, 'rgba(40,75,87,0)')
}
function paintOpenCorner(
  context: CanvasRenderingContext2D,
  edge: CoastEdge,
  tile: number,
  end: 0 | 1,
  palette: CoastPalette,
) {
  const [x, y] = coastPoint(edge, end, 0)
  const cx = x * tile
  const cy = y * tile
  const size = SHELF_DEPTH * tile
  const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, SHELF_BLEND * tile)
  shelfStops(gradient, palette)
  context.fillStyle = gradient
  context.fillRect(cx + (end === 0 ? -size : 0), cy + (edge.side === 0 ? -size : 0), size, size)
}

/** Paint the submerged shelf outside legal ground. Only the surf phase varies. */
export function paintCoastSea(
  context: CanvasRenderingContext2D,
  edges: readonly CoastEdge[],
  tile: number,
  now: number,
  animate: boolean,
  budget = 16,
  regionId = '',
  waves = 3,
  windSpeed = 0,
  address?: { atlasColumn?: number; atlasRow?: number },
) {
  const roughness = animate ? Math.min(1, Math.abs(windSpeed) / 0.055) : 0
  const visibleEdges = edges.slice(0, Math.max(0, Math.min(16, budget)))
  const beach = visibleEdges.length
    ? authoredBeach(regionId, address?.atlasColumn, address?.atlasRow)
    : null
  const palette = beach
    ? { ...commonCoast, dry: '229,204,145', wet: '#a38b68', shelf: '#77adae', width: 1.4 }
    : (regionalCoasts[regionId] ?? commonCoast)
  context.save()
  context.lineCap = 'butt'
  for (const edge of visibleEdges) {
    if (edge.side === 0 || edge.side === 2) {
      if (edge.openStart) paintOpenCorner(context, edge, tile, 0, palette)
      if (edge.openEnd) paintOpenCorner(context, edge, tile, 1, palette)
    }
    const gradient = colourBand(context, edge, tile, 0, SHELF_BLEND)
    shelfStops(gradient, palette)
    paintBand(context, edge, tile, 0, SHELF_DEPTH, gradient)
    // The cached dry raster ends at the rectangular sector border. Back the
    // curved wet lip before that raster is drawn, so the border cannot show
    // through as a straight gap between land and the displaced shallows.
    const lip = colourBand(context, edge, tile, -0.3, 0.3)
    lip.addColorStop(0, `rgb(${palette.dry})`)
    lip.addColorStop(0.45, `rgb(${palette.dry})`)
    lip.addColorStop(1, palette.wet)
    paintBand(context, edge, tile, -0.3, 0, lip)
    // Long swell groups occasionally break; gusts strengthen them, never add crests.
    const swellPhase = animate
      ? (now / (23000 + (edge.seed % 7000)) + (edge.seed % 131) / 131) % 1
      : 0
    const breaker = animate ? Math.max(0, Math.sin(swellPhase * Math.PI * 2)) ** 8 : 0
    for (let wave = 0; wave < Math.max(0, Math.min(3, waves)); wave++) {
      const phase = animate
        ? (now / (9600 + (edge.seed % 2000)) + wave / waves + (edge.seed % 97) / 97) % 1
        : (wave + 1) / (waves + 1)
      context.globalAlpha =
        Math.sin(phase * Math.PI) * (0.22 + roughness * 0.17 + breaker * (0.16 + roughness * 0.12))
      context.strokeStyle = '#d1e3cd'
      context.lineWidth = tile * (0.013 + roughness * 0.01 + breaker * (0.022 + roughness * 0.026))
      context.beginPath()
      trace(context, edge, tile, 0.08 + (1 - phase) * (1.15 + roughness * 0.62), false, true)
      context.stroke()
    }
    context.globalAlpha = 1
  }
  context.restore()
  return visibleEdges.length
}

const seaPatterns = new WeakMap<
  CanvasRenderingContext2D,
  { source: HTMLImageElement; pattern: CanvasPattern }
>()

function openSeaPattern(context: CanvasRenderingContext2D, image: HTMLImageElement) {
  const cached = seaPatterns.get(context)
  if (cached?.source === image) return cached.pattern
  if (!image.complete || !image.naturalWidth) return
  const swatch = document.createElement('canvas')
  swatch.width = swatch.height = 256
  const ctx = swatch.getContext('2d')!
  const sx = image.naturalWidth / 2 + 2
  const sw = image.naturalWidth / 2 - 4
  const sh = image.naturalHeight / 2 - 4
  for (const [x, y] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ] as const) {
    ctx.setTransform(x ? -1 : 1, 0, 0, y ? -1 : 1, x * 256, y * 256)
    ctx.drawImage(image, sx, 2, sw, sh, 0, 0, 128, 128)
  }
  const pattern = context.createPattern(swatch, 'repeat')
  if (pattern) seaPatterns.set(context, { source: image, pattern })
  return pattern
}

/** Screen-space ocean background, drawn before land; no geography is consulted.
 * `camera` is the effective camera + pan centre in world tiles.
 */
export function paintOpenSea(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  tile: number,
  camera: MapPoint,
  now: number,
  animate: boolean,
  weather?: SurfaceWeather,
  budget = 48,
  material?: HTMLImageElement,
) {
  if (
    ![width, height, tile, camera.x, camera.y].every(Number.isFinite) ||
    width <= 0 ||
    height <= 0 ||
    tile <= 0
  )
    return 0
  const origin = { x: 0, y: 0 }
  const project = (point: MapPoint) => projectMapPoint(point, camera, origin, tile, width, height)
  const bands = Math.min(20, Math.max(2, Math.ceil(height / (tile * MAP_Y * 64)) + 2))
  const band = Math.floor(camera.y / 64) - Math.floor(bands / 2)
  const a = project({ x: camera.x, y: band * 64 }),
    b = project({ x: camera.x, y: (band + bands) * 64 })
  context.save()
  // Broad repeating depth bands retain their world phase during camera motion.
  const depth = context.createLinearGradient(a.x, a.y, b.x, b.y)
  for (let i = 0; i < bands; i++) {
    depth.addColorStop(i / bands, '#14384d')
    depth.addColorStop((i + 0.5) / bands, '#2f6875')
  }
  depth.addColorStop(1, '#14384d')
  context.fillStyle = depth
  context.fillRect(0, 0, width, height)
  const grain = material && openSeaPattern(context, material)
  if (grain && typeof DOMMatrix !== 'undefined') {
    const phase = project({ x: Math.floor(camera.x / 8) * 8, y: Math.floor(camera.y / 8) * 8 })
    const size = (tile * 8) / 256
    grain.setTransform(new DOMMatrix([MAP_X * size, 0, 0, MAP_Y * size, phase.x, phase.y]))
    context.fillStyle = grain
    context.globalAlpha = 0.38
    context.fillRect(0, 0, width, height)
    context.globalAlpha = 1
  }
  const limit = Number.isFinite(budget) ? Math.max(0, Math.min(48, Math.floor(budget))) : 0
  if (!limit) {
    context.restore()
    return 0
  }
  const corners = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ].map(([x, y]) => unprojectMapPoint({ x: x!, y: y! }, camera, origin, tile, width, height))
  const left = Math.min(...corners.map((p) => p.x)),
    right = Math.max(...corners.map((p) => p.x))
  const top = Math.min(...corners.map((p) => p.y)),
    bottom = Math.max(...corners.map((p) => p.y))
  const required = Math.sqrt(((right - left) * (bottom - top)) / Math.max(1, limit * 0.8))
  const spacing = 4 * 2 ** Math.max(0, Math.ceil(Math.log2(required / 4)))
  const roughness = animate ? Math.min(1, Math.abs(weather?.windSpeed ?? 0) / 0.06) : 0
  const rain = animate ? Math.max(0, Math.min(1, weather?.rain ?? 0)) : 0
  const clock = animate && Number.isFinite(now) ? now : 0
  let count = 0,
    attempts = 0
  context.lineCap = 'round'
  for (let y = Math.floor(top / spacing); y <= Math.ceil(bottom / spacing) && count < limit; y++) {
    for (
      let x = Math.floor(left / spacing);
      x <= Math.ceil(right / spacing) && count < limit;
      x++
    ) {
      if (++attempts > 128) break
      const wx = x * spacing,
        wy = y * spacing
      const canonicalX = ((wx % WORLD_MAP_WIDTH) + WORLD_MAP_WIDTH) % WORLD_MAP_WIDTH
      const seed = hashString(`${canonicalX}:${wy}:open-sea`)
      const centre = {
        x: wx + spacing * (0.15 + (seed % 127) / 181),
        y: wy + spacing * (0.15 + ((seed >>> 8) % 127) / 181),
      }
      const p = project(centre)
      if (p.x < -tile * 2 || p.x > width + tile * 2 || p.y < -tile * 2 || p.y > height + tile * 2)
        continue
      // World-space swells have independent lifetimes and drift. Neither
      // panning nor crossing a sector can restart their phase.
      const cycle = clock / (8200 + (seed % 9400)) + (seed % 997) / 997
      const phase = cycle % 1
      const gust = Math.sin(cycle * 2.17 + ((seed >>> 12) % 43))
      const length = (0.55 + (seed % 191) / 112) * (1 + roughness * 0.28 + gust * 0.12)
      const tilt = (((seed >>> 11) % 23) - 11) / 38 + gust * roughness * 0.14
      const advance = animate ? (phase - 0.5) * (0.5 + roughness * 0.7) : 0
      const swell = Math.sin(phase * Math.PI)
      const bend = (0.04 + roughness * 0.1) * swell * (1 + gust * 0.38)
      const crest = (t: number, lift = 0) =>
        project({ x: centre.x + t * length, y: centre.y + advance + t * length * tilt - lift })
      const start = crest(-0.5),
        c1 = crest(-1 / 6, bend),
        c2 = crest(1 / 6, bend * 0.65),
        end = crest(0.5)
      const whitecap =
        animate && seed % 5 === 0 ? Math.max(0, Math.sin(phase * Math.PI - 0.45)) ** 14 : 0
      context.globalAlpha =
        (0.15 + roughness * 0.16) * (animate ? swell * swell : 0.72) + whitecap * 0.35
      context.strokeStyle = whitecap > 0.1 ? '#dcece5' : seed % 3 ? '#a6cbd0' : '#6fa9b9'
      context.lineWidth = Math.max(0.45, tile * 0.008) * (1 + roughness * 0.8 + whitecap * 1.15)
      context.beginPath()
      context.moveTo(start.x, start.y)
      context.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, end.x, end.y)
      if (whitecap > 0.35) {
        const spray = crest(-0.08, bend + 0.035)
        const fall = crest(0.19, bend + 0.02)
        context.moveTo(spray.x, spray.y)
        context.lineTo(fall.x, fall.y)
      }
      // Sparse rain rings share the same fixed crest budget.
      if (rain > 0.015 && seed % 3 === 0 && phase < 0.35) {
        const radius = tile * (0.015 + phase * 0.25)
        context.moveTo(p.x + radius, p.y)
        context.ellipse(p.x, p.y, radius, radius * 0.52, 0, 0, Math.PI * 2)
      }
      context.stroke()
      count++
    }
    if (attempts > 128) break
  }
  context.restore()
  return count
}
