import { ASTERWAKE_REGION_ID } from '@/world/asterwake'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { hashString } from '@/world/terrain-gen'
import { ATLAS_COLUMNS, ATLAS_ROWS, wrapAtlasColumn } from '@/world/topology'
import type { WorldAtlasCell } from '@/world/types'

type ChartedCell = (column: number, row: number) => WorldAtlasCell | undefined
type ShoreSample = (x: number, y: number) => number
type Breaker = { x: number; y: number; dx: number; dy: number; offset: number; seed: number }
const breakers = new WeakMap<ShoreSample, Breaker[]>()

function shoreBlend(from: number, to: number, value: number) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/** Reconstruct a sub-tile shore from the public terrain, including across chunk edges. */
export function asterwakeShore(
  column: number,
  row: number,
  charted: ChartedCell,
  archipelago = false,
) {
  const stride = GRID_WIDTH + 2
  const mask = new Uint8Array(stride * (GRID_HEIGHT + 2))
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const sector = charted(wrapAtlasColumn(column + dx), row + dy)
      if (!sector?.charted || (!archipelago && sector.regionId !== ASTERWAKE_REGION_ID)) continue
      const fromX = dx < 0 ? -1 : dx > 0 ? GRID_WIDTH : 0
      const toX = dx === 0 ? GRID_WIDTH - 1 : fromX
      const fromY = dy < 0 ? -1 : dy > 0 ? GRID_HEIGHT : 0
      const toY = dy === 0 ? GRID_HEIGHT - 1 : fromY
      const ocean = archipelago ? sector.oceanTiles : sector.waterTiles
      for (let y = fromY; y <= toY; y++) {
        for (let x = fromX; x <= toX; x++) {
          const type = ocean?.[(y - dy * GRID_HEIGHT) * GRID_WIDTH + x - dx * GRID_WIDTH]
          mask[(y + 1) * stride + x + 1] = type === '~' || type === 'w' ? 0 : 1
        }
      }
    }
  }
  if (mask.every((sample) => sample === 1) || mask.every((sample) => sample === 0)) return undefined
  const west = column * GRID_WIDTH
  const worldWidth = ATLAS_COLUMNS * GRID_WIDTH
  const longitudeScale = (2 * Math.PI) / worldWidth
  const sample: ShoreSample = (x, y) => {
    const left = Math.min(GRID_WIDTH - 1, Math.floor(x - 0.5)),
      top = Math.min(GRID_HEIGHT - 1, Math.floor(y - 0.5)),
      fx = x - 0.5 - left,
      fy = y - 0.5 - top,
      index = (top + 1) * stride + left + 1
    const north = mask[index]! * (1 - fx) + mask[index + 1]! * fx
    const south = mask[index + stride]! * (1 - fx) + mask[index + stride + 1]! * fx
    const coverage = north * (1 - fy) + south * fy
    if (coverage <= 0 || coverage >= 1) return coverage
    const wx = west + x
    const longitude =
      (wx < 0 ? wx + worldWidth : wx >= worldWidth ? wx - worldWidth : wx) * longitudeScale
    const wy = row * GRID_HEIGHT + y
    // Several world-space wavelengths soften tile corners and break straight
    // reaches into pockets without changing the fully wet or dry cell centers.
    const contour =
      Math.sin(longitude * 379 + wy * 0.52) * 0.145 +
      Math.sin(longitude * 881 - wy * 1.15) * 0.075 +
      Math.sin(longitude * 2633 + wy * 2.93) * 0.03
    return coverage + contour * 4 * coverage * (1 - coverage)
  }
  return sample
}

/** Cache short shoreward wave paths derived from the painted coast, not the tile edge. */
function shoreBreakers(sample: ShoreSample) {
  const cached = breakers.get(sample)
  if (cached) return cached
  const paths: Breaker[] = []
  for (let y = 0.5; y < GRID_HEIGHT; y++) {
    for (let x = 0.5; x < GRID_WIDTH; x++) {
      if (sample(x, y) !== 0) continue
      for (const [dx, dy] of [
        [0, -1],
        [1, 0],
        [0, 1],
        [-1, 0],
      ] as const) {
        // At a chunk edge the adjoining raster supplies the other half of the
        // shore. Only the water cell owns foam, so chunk boundaries never double it.
        const landX = x + dx
        const landY = y + dy
        if (sample(landX, landY) < 0.5) continue
        let wet = 0
        let dry = 1
        for (let step = 0; step < 5; step++) {
          const middle = (wet + dry) / 2
          if (sample(x + dx * middle, y + dy * middle) < 0.29) wet = middle
          else dry = middle
        }
        paths.push({ x, y, dx, dy, offset: wet, seed: hashString(`${x}:${y}:${dx}:${dy}`) })
      }
    }
  }
  breakers.set(sample, paths)
  return paths
}

export function paintIslandSurf(
  context: CanvasRenderingContext2D,
  sample: ShoreSample,
  tile: number,
  time: number,
  worldX: number,
  worldY: number,
  windSpeed: number,
  budget: number,
  onScreen: (x: number, y: number) => boolean,
) {
  if (budget <= 0) return 0
  const wind = Math.min(1, Math.abs(windSpeed) / 0.055)
  let painted = 0
  context.save()
  context.lineCap = 'round'
  for (const { x, y, dx, dy, offset, seed } of shoreBreakers(sample)) {
    if (!onScreen(x, y)) continue
    const elapsed =
      time / (6200 + (seed % 4100)) + (seed % 97) / 97 + worldX * 0.043 + worldY * 0.071
    const phase = elapsed - Math.floor(elapsed)
    const crest = shoreBlend(0.12, 0.7, phase) * (1 - shoreBlend(0.72, 0.95, phase))
    if (crest < 0.04) continue
    const reach = offset - (1 - phase) * 0.4
    const half = 0.23 + (seed % 53) / 250 + wind * 0.06
    const px = (x + dx * reach) * tile
    const py = (y + dy * reach) * tile
    const sideX = -dy * half * tile
    const sideY = dx * half * tile
    const curl = (0.065 + wind * 0.08) * tile
    context.globalAlpha = crest * (0.59 + wind * 0.23)
    context.strokeStyle = '#e6f5e9'
    context.lineWidth = Math.max(0.6, tile * (0.024 + crest * 0.023))
    context.beginPath()
    context.moveTo(px - sideX, py - sideY)
    context.quadraticCurveTo(
      px + dx * curl - sideX * 0.2,
      py + dy * curl - sideY * 0.2,
      px + sideX,
      py + sideY,
    )
    if (crest > 0.54) {
      // A shorter, offset fragment gives the crest a breaking edge under
      // the same stroke and draw budget.
      const wash = tile * (0.062 + (seed % 7) * 0.007)
      const sx = px - dx * wash
      const sy = py - dy * wash
      context.moveTo(sx - sideX * 0.57, sy - sideY * 0.57)
      context.quadraticCurveTo(
        sx + dx * curl * 0.3,
        sy + dy * curl * 0.3,
        sx + sideX * 0.26,
        sy + sideY * 0.26,
      )
    }
    context.stroke()
    if (++painted >= budget) break
  }
  context.restore()
  return painted
}

/** Supply a paint-only offshore fringe so sediment can cross a missing ocean sector. */
export function asterwakeOceanFringes(
  charted: ReadonlyMap<string, WorldAtlasCell>,
  archipelago = false,
) {
  const fringes = new Map<string, WorldAtlasCell>()
  const waterTiles = '~'.repeat(GRID_WIDTH * GRID_HEIGHT)
  for (const island of charted.values()) {
    if (!archipelago && island.regionId !== ASTERWAKE_REGION_ID) continue
    for (let dy = -1; dy <= 1; dy++) {
      const row = island.row + dy
      if (row < 0 || row >= ATLAS_ROWS) continue
      for (let dx = -1; dx <= 1; dx++) {
        const column = wrapAtlasColumn(island.column + dx)
        const key = `${column}:${row}`
        if (charted.has(key) || fringes.has(key)) continue
        if (!asterwakeShore(column, row, (x, y) => charted.get(`${x}:${y}`), archipelago)) continue
        fringes.set(key, {
          ...island,
          id: `asterwake-offshore:${key}`,
          column,
          row,
          waterTiles,
          ...(archipelago ? { oceanTiles: waterTiles } : {}),
        })
      }
    }
  }
  return fringes
}

/** The cached shoreline leaves wet sediment visible without changing any walkable cell. */
export function paintAsterwakeShore(
  context: CanvasRenderingContext2D,
  tile: number,
  sample: ShoreSample,
  originX: number,
  originY: number,
) {
  const density = 8
  const layer = document.createElement('canvas')
  layer.width = GRID_WIDTH * density
  layer.height = GRID_HEIGHT * density
  const surface = layer.getContext('2d')!
  const mask = surface.createImageData(layer.width, layer.height)
  const shore = surface.createImageData(layer.width, layer.height)
  for (let y = 0; y < layer.height; y++) {
    for (let x = 0; x < layer.width; x++) {
      const localX = (x + 0.5) / density
      const localY = (y + 0.5) / density
      const coverage = sample(localX, localY)
      if (coverage <= 0) continue
      const index = (y * layer.width + x) * 4
      mask.data[index + 3] = 255 * shoreBlend(0.43, 0.72, coverage)
      if (coverage >= 0.91) continue
      const sediment = shoreBlend(0.35, 0.67, coverage)
      const wx = originX + localX
      const wy = originY + localY
      const flecks = Math.sin(wx * 9.1 + wy * 3.7) * Math.sin(wy * 11.4 - wx * 2.6)
      const foam =
        shoreBlend(0.14, 0.25, coverage) *
        (1 - shoreBlend(0.25, 0.38, coverage)) *
        shoreBlend(-0.32, 0.82, flecks)
      shore.data[index] = 47 + sediment * 146 + foam * 129
      shore.data[index + 1] = 118 + sediment * 40 + foam * 84
      shore.data[index + 2] = 111 - sediment * 25 + foam * 92
      shore.data[index + 3] =
        237 * shoreBlend(0.02, 0.44, coverage) * (1 - shoreBlend(0.49, 0.91, coverage))
    }
  }
  const width = GRID_WIDTH * tile,
    height = GRID_HEIGHT * tile
  context.save()
  context.globalCompositeOperation = 'destination-in'
  surface.putImageData(mask, 0, 0)
  context.drawImage(layer, 0, 0, width, height)
  context.restore()
  surface.putImageData(shore, 0, 0)
  context.drawImage(layer, 0, 0, width, height)
  layer.width = layer.height = 0
}
