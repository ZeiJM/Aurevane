import { ASTERWAKE_GOLDEN_TREE, ASTERWAKE_REGION_ID } from '@/world/asterwake'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { asterwakeShore } from './asterwake-shore'
import { globeVeilTexture } from './globe-veil'
import {
  globeHash as hash,
  globeNoise as noise,
  globeSmooth as smooth,
  globeRangeHeight,
  globeMaterials,
} from './globe-terrain'
import type { WorldAtlasCell } from '@/world/types'
import { ATLAS_COLUMNS, ATLAS_ROWS, longitudeCountrysideLatitude } from '@/world/atlas'
import { globeSectorCenter, projectGlobePoint, type GlobeLocation } from '@/world/globe-math'

const colors: Record<string, readonly number[]> = {
  'verdant-expanse': [83, 121, 75],
  'aureth-crown': [153, 147, 91],
  frostmere: [173, 193, 199],
  'hollow-coast': [107, 142, 134],
  'glasswind-desert': [199, 173, 121],
  emberreach: [128, 83, 65],
  'starfall-highlands': [145, 140, 163],
  'umbral-march': [58, 85, 78],
  asterwake: [113, 132, 103],
}
/** RGBA map cells come only from the server's charted overview. Ocean/private cells
 * remain transparent; this texture contains no undiscovered identities or terrain. */
export function globeAtlasPixels(atlas: readonly WorldAtlasCell[], columns: number, rows: number) {
  const pixels = new Uint8Array(columns * rows * 4)
  for (const cell of atlas) {
    if (
      !cell.charted ||
      cell.column < 0 ||
      cell.column >= columns ||
      cell.row < 0 ||
      cell.row >= rows
    )
      continue
    const index = (cell.row * columns + cell.column) * 4
    pixels.set([...(colors[cell.regionId] ?? colors['verdant-expanse']!), 255], index)
  }
  return pixels
}

export const GLOBE_DETAIL_SCALE = 16
/** Visible settlement extent includes public outskirts, independently of safety. */
export function globeTowns(atlas: readonly WorldAtlasCell[]) {
  return atlas
    .filter((cell) => cell.charted && cell.townId === cell.id)
    .map((sector) => ({
      sector,
      districts: atlas.filter(
        (cell) =>
          cell.charted && (cell.townId === sector.id || cell.settlementOutskirtsOf === sector.id),
      ),
    }))
}
export function projectGlobeTowns(
  atlas: readonly WorldAtlasCell[],
  camera: GlobeLocation,
  zoom: number,
) {
  return globeTowns(atlas).flatMap((town) => {
    const location = globeSectorCenter(town.sector.coordinate, ATLAS_COLUMNS, ATLAS_ROWS)
    if (!location) return []
    const point = projectGlobePoint(location, camera)
    const x = point.x * zoom,
      y = point.y * zoom
    return point.visible && Math.hypot(x, y) < Math.min(0.95, zoom * 0.95)
      ? [{ ...town, left: (x + 1) * 50, top: (1 - y) * 50 }]
      : []
  })
}
export interface GlobePainting {
  pixels: Uint8Array | Uint8ClampedArray
  width: number
  height: number
}
const atlasPaintings = new WeakMap<HTMLImageElement, GlobePainting>()
const globeImages = new Map<string, Promise<HTMLImageElement>>()

/** Share decoded public artwork across the WebGL and software renderers. */
export function loadGlobeImage(src: string) {
  const cached = globeImages.get(src)
  if (cached) return cached
  const request = new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    const clearListeners = () => {
      image.onload = null
      image.onerror = null
    }
    image.onload = () => {
      clearListeners()
      resolve(image)
    }
    image.onerror = () => {
      clearListeners()
      reject(new Error('World map artwork could not be loaded.'))
    }
    image.src = src
  })
  globeImages.set(src, request)
  if (globeImages.size > 2) globeImages.delete(globeImages.keys().next().value!)
  void request.catch(() => {
    if (globeImages.get(src) === request) globeImages.delete(src)
  })
  return request
}

export function readGlobePainting(image: HTMLImageElement): GlobePainting {
  const cached = atlasPaintings.get(image)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  canvas.height = Math.round((2048 * image.naturalHeight) / image.naturalWidth)
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  const painting = {
    pixels: ctx.getImageData(0, 0, canvas.width, canvas.height).data,
    width: canvas.width,
    height: canvas.height,
  }
  atlasPaintings.set(image, painting)
  return painting
}
/** Terrain relief is illustrative biome detail inside the exact server land mask.
 * No hidden terrain, private identities or speculative coastlines are imported. */
let detailCache:
  | {
      key: string
      painting?: GlobePainting
      image: {
        pixels: Uint8Array
        width: number
        height: number
        ocean: { pixels: Uint8Array; width: number; height: number }
        veil: ReturnType<typeof globeVeilTexture>
      }
    }
  | undefined

export function globeAtlasDetailKey(
  atlas: readonly WorldAtlasCell[],
  columns: number,
  rows: number,
) {
  // World confirmations deserialize an equivalent overview every 200ms. Keep
  // just one public image; repeated confirmations must not rebuild millions of
  // terrain pixels, and a changed liquid footprint must invalidate immediately.
  return (
    `${columns}:${rows}:` +
    atlas
      .filter((cell) => cell.charted)
      .map(
        (cell) =>
          `${cell.id}:${cell.column}:${cell.row}:${cell.regionId}:${cell.waterTiles ?? ''}:${cell.townId ?? ''}:${cell.settlementOutskirtsOf ?? ''}`,
      )
      .join('|')
  )
}

export function globeAtlasDetailPixels(
  atlas: readonly WorldAtlasCell[],
  columns: number,
  rows: number,
  painting?: GlobePainting,
) {
  const key = globeAtlasDetailKey(atlas, columns, rows)
  if (detailCache?.key === key && detailCache.painting === painting) return detailCache.image
  const scale = GLOBE_DETAIL_SCALE,
    width = columns * scale,
    height = rows * scale
  const bandLatitude =
    columns === ATLAS_COLUMNS && rows === ATLAS_ROWS
      ? Float32Array.from({ length: width }, (_, x) =>
          longitudeCountrysideLatitude((x + 0.5) / scale - 0.5),
        )
      : null
  const pixels = new Uint8Array(width * height * 4)
  const cells = new Map(atlas.filter((c) => c.charted).map((c) => [`${c.column}:${c.row}`, c]))
  const anchors = new Map(
    atlas.filter((c) => c.charted && c.id === c.regionId).map((c) => [c.regionId, c]),
  )
  const asterwakeCenter = atlas.find((c) => c.charted && c.id === ASTERWAKE_GOLDEN_TREE.sectorId)
  if (asterwakeCenter) anchors.set(ASTERWAKE_REGION_ID, asterwakeCenter)
  // Four neighbours per detail pixel. Index only charted cells once rather
  // than constructing millions of string addresses in the fallback worker.
  const mask = new Float32Array(columns * rows)
  const chart = new Array<WorldAtlasCell | undefined>(mask.length)
  for (const cell of cells.values())
    if (cell.column >= 0 && cell.column < columns && cell.row >= 0 && cell.row < rows) {
      const offset = cell.row * columns + cell.column
      mask[offset] = 1
      chart[offset] = cell
    }
  const weights = [1, 4, 6, 4, 1]
  const horizontal = new Float32Array(mask.length),
    coastField = new Float32Array(mask.length)
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++)
      for (let n = -2; n <= 2; n++)
        horizontal[row * columns + column]! +=
          (mask[row * columns + ((column + n + columns) % columns)]! * weights[n + 2]!) / 16
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++)
      for (let n = -2; n <= 2; n++)
        if (row + n >= 0 && row + n < rows)
          coastField[row * columns + column]! +=
            (horizontal[(row + n) * columns + column]! * weights[n + 2]!) / 16
  const coastAt = (column: number, row: number) =>
    row >= 0 && row < rows
      ? coastField[row * columns + (((column % columns) + columns) % columns)]!
      : 0
  const thresholds = new Float32Array(mask.length),
    broadCoasts = new Float32Array(mask.length)
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      let maximum = 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) maximum = Math.max(maximum, coastAt(column + dx, row + dy))
      broadCoasts[row * columns + column] = smooth(0.8, 0.98, maximum)
      // Thin known islands/circumnavigation land retain a narrow continuous body.
      thresholds[row * columns + column] = Math.max(
        0.035,
        Math.min(0.75, maximum - (maximum < 0.3 ? 0.02 : 0.08)),
      )
    }
  const sampleField = (field: Float32Array, left: number, top: number, fx: number, fy: number) => {
    const at = (dx: number, dy: number) =>
      field[
        Math.max(0, Math.min(rows - 1, top + dy)) * columns +
          ((((left + dx) % columns) + columns) % columns)
      ]!
    return (
      (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy
    )
  }
  const material = painting ? globeMaterials(painting) : undefined
  const materialColor = [0, 0, 0]
  // Periodic contour noise keeps the same inlet on either side of longitude 0.
  // Use unequal scales: a single octave makes a repeated scalloped shoreline.
  const coastalNoise = (x: number, y: number, frequency: number) => {
    const blend = smooth(0, 1, x / width)
    return (
      noise(x * frequency, y * frequency) * (1 - blend) +
      noise((x - width) * frequency, y * frequency) * blend
    )
  }
  // Reconstruct a continuous coastline from public neighbours. The contour is
  // clipped inward to supplied charted sectors; contour relief breaks up broad
  // rounded lobes without generating land in a missing or private sector.
  const surfaceAt = (x: number, y: number, fallback: readonly number[]) => {
    const gx = x / scale - 0.5,
      gy = y / scale - 0.5
    const left = Math.floor(gx),
      top = Math.floor(gy)
    const fx = gx - left,
      fy = gy - top
    let coverage = 0,
      mountain = 0,
      forest = 0,
      snow = 0,
      settlement = 0
    let sampledRegion: string | undefined
    const rgb = [0, 0, 0]
    for (let dy = 0; dy <= 1; dy++)
      for (let dx = 0; dx <= 1; dx++) {
        const column = (((left + dx) % columns) + columns) % columns
        const neighbor = chart[(top + dy) * columns + column]
        if (!neighbor) continue
        const weight = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy)
        coverage += weight
        if (['frostmere', 'starfall-highlands', 'emberreach'].includes(neighbor.regionId))
          mountain += weight
        if (['verdant-expanse', 'umbral-march'].includes(neighbor.regionId)) forest += weight
        if (neighbor.regionId === 'frostmere') snow += weight
        settlement += weight * (neighbor.townId ? 1 : neighbor.settlementOutskirtsOf ? 0.45 : 0)
        const color = colors[neighbor.regionId] ?? fallback
        // Adjacent cells in the same region use the same swatch coordinates
        // for this pixel. Sample the material once and keep the original blend.
        if (material && neighbor.regionId !== sampledRegion) {
          sampledRegion = neighbor.regionId
          const anchor = anchors.get(neighbor.regionId)
          let offset = x / scale - (anchor?.column ?? 0)
          offset -= Math.round(offset / columns) * columns
          const island = neighbor.regionId === ASTERWAKE_REGION_ID
          material(
            neighbor.regionId,
            0.5 + offset / (island ? 40 : 26),
            0.5 + (y / scale - (anchor?.row ?? 0)) / (island ? 30 : 24),
            materialColor,
          )
        }
        for (let channel = 0; channel < 3; channel++)
          rgb[channel]! +=
            (color[channel]! + (material ? materialColor[channel]! * 0.95 : 0)) * weight
      }
    for (let channel = 0; channel < 3; channel++)
      rgb[channel] = coverage ? rgb[channel]! / coverage : fallback[channel]!
    const blurred =
      (coastAt(left, top) * (1 - fx) + coastAt(left + 1, top) * fx) * (1 - fy) +
      (coastAt(left, top + 1) * (1 - fx) + coastAt(left + 1, top + 1) * fx) * fy
    // The contour and its threshold must vary in the same continuous space.
    // Nearest-sector thresholds cut vertical steps through narrow island ends.
    const threshold = sampleField(thresholds, left, top, fx, fy)
    // Broad coasts can support bays/headlands. Thin islands and corridors keep
    // their existing support rather than being severed by the same displacement.
    const relief = smooth(0.25, 0.75, threshold)
    const baseDistance = blurred - threshold
    // Narrow, domain-warped cuts form unequal inlets rather than a repeated
    // row of rounded scallops. Stop inland and spare small islands/corridors.
    let inlet = 0
    const broad = sampleField(broadCoasts, left, top, fx, fy)
    if (broad > 0 && baseDistance < 0.22) {
      const warp = coastalNoise(x, y + 97, 0.009) * 18
      inlet =
        (1 - smooth(0.02, 0.14, Math.abs(coastalNoise(x + warp, y - warp, 0.011) - 0.5))) *
        broad *
        (1 - smooth(0.16, 0.22, baseDistance))
    }
    const shapedCoast =
      baseDistance -
      inlet * 0.8 +
      (coastalNoise(x, y, 0.028) - 0.5) * 0.025 +
      relief *
        ((coastalNoise(x, y + 31, 0.035) - 0.5) * 0.24 + (coastalNoise(x, y, 0.13) - 0.5) * 0.08)
    // Keep a land core along the authored wraparound band. The caller paints
    // only charted cells, so the core cannot join islands outside that band or reveal hidden land.
    const band = bandLatitude?.[Math.floor(x)]
    const coastDistance =
      band === undefined ? shapedCoast : Math.max(shapedCoast, (0.58 - Math.abs(gy - band)) * 0.2)
    return {
      rgb,
      alpha: Math.round(smooth(-0.018, 0.018, coastDistance) * 255),
      coastDistance,
      coverage,
      mountain: mountain / (coverage || 1),
      forest: forest / (coverage || 1),
      snow: snow / (coverage || 1),
      settlement: settlement / (coverage || 1),
    }
  }
  for (const cell of atlas) {
    if (
      !cell.charted ||
      cell.column < 0 ||
      cell.column >= columns ||
      cell.row < 0 ||
      cell.row >= rows
    )
      continue
    const base = colors[cell.regionId] ?? colors['verdant-expanse']!
    const island = cell.regionId === ASTERWAKE_REGION_ID
    const islandShore = island
      ? asterwakeShore(cell.column, cell.row, (column, row) => cells.get(`${column}:${row}`))
      : undefined
    for (let sy = 0; sy < scale; sy++)
      for (let sx = 0; sx < scale; sx++) {
        const x = cell.column * scale + sx,
          y = cell.row * scale + sy
        const surface = surfaceAt(x + 0.5, y + 0.5, base)
        // The painted swatches already contain relief. Only synthesize it if
        // the artwork failed to load, keeping the same grain in either path.
        const grain = (hash(x, y) - 0.5) * 0.016
        let shade = 0.97 + grain * 0.2
        let snow = 0
        if (!material) {
          const anchor = anchors.get(cell.regionId)
          const u = x / scale - (anchor?.column ?? 0),
            v = y / scale - (anchor?.row ?? 0)
          const height = globeRangeHeight(u, v)
          const light = globeRangeHeight(u - 0.07, v - 0.07) - globeRangeHeight(u + 0.07, v + 0.07)
          const forestPatch = smooth(0.28, 0.72, noise(x * 0.023, y * 0.023))
          const forestGrain = (noise(x * 0.18, y * 0.18) - 0.5) * 0.045
          shade =
            0.95 +
            (noise(x * 0.019, y * 0.019) - 0.5) * 0.12 +
            grain -
            surface.forest * (forestPatch * 0.19 + forestGrain)
          shade =
            shade * (1 - surface.mountain) +
            (0.68 + height * 0.36 + light * 2.7 + grain) * surface.mountain
          snow = surface.snow * smooth(0.43, 0.9, height) * 105
        }
        const coverage = island
          ? (islandShore?.(((sx + 0.5) * GRID_WIDTH) / scale, ((sy + 0.5) * GRID_HEIGHT) / scale) ??
            1)
          : undefined
        const beach =
          coverage === undefined
            ? 1 - smooth(0.018, 0.115, surface.coastDistance)
            : 1 - smooth(0.5, 0.91, coverage)
        const index = (y * width + x) * 4
        const terrain =
          cell.waterTiles?.length === 117
            ? cell.waterTiles[
                Math.floor(((sy + 0.5) * 9) / scale) * 13 + Math.floor(((sx + 0.5) * 13) / scale)
              ]
            : '.'
        const water = !island && (terrain === '~' || terrain === 'w'),
          lava = terrain === 'l'
        const fabric = (hash(Math.floor(x / 2), Math.floor(y / 2)) - 0.5) * 22
        const builtUp = surface.settlement * 0.42 * (1 - beach)
        for (let channel = 0; channel < 3; channel++)
          pixels[index + channel] = Math.max(
            0,
            Math.min(
              255,
              water
                ? [43, 105, 130][channel]! * (0.92 + grain * 0.05)
                : lava
                  ? [192, 70, 32][channel]! * (0.95 + grain * 0.08)
                  : ((surface.rgb[channel]! * shade + snow) * (1 - beach * 0.65) +
                      [200, 181, 137][channel]! * beach * 0.65) *
                      (1 - builtUp) +
                    ([168, 154, 132][channel]! + fabric) * builtUp,
            ),
          )
        // Coast antialiasing changes depiction only; movement/picking keep their canonical addresses.
        pixels[index + 3] =
          coverage === undefined ? surface.alpha : Math.round(255 * smooth(0.54, 0.65, coverage))
      }
  }
  const distance = new Float32Array(width * height)
  for (let i = 0; i < distance.length; i++) distance[i] = pixels[i * 4 + 3]! > 0 ? 0 : 1000
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (x) distance[i] = Math.min(distance[i]!, distance[i - 1]! + 1)
      if (y)
        distance[i] = Math.min(
          distance[i]!,
          distance[i - width]! + 1,
          x ? distance[i - width - 1]! + 1.414 : 1000,
          x + 1 < width ? distance[i - width + 1]! + 1.414 : 1000,
        )
    }
  for (let y = height - 1; y >= 0; y--)
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x
      if (x + 1 < width) distance[i] = Math.min(distance[i]!, distance[i + 1]! + 1)
      if (y + 1 < height)
        distance[i] = Math.min(
          distance[i]!,
          distance[i + width]! + 1,
          x ? distance[i + width - 1]! + 1.414 : 1000,
          x + 1 < width ? distance[i + width + 1]! + 1.414 : 1000,
        )
    }
  // Bathymetric colour is derived only from the public coast. It never adds
  // land alpha or uses an undiscovered shoreline.
  const shallow = new Uint8Array(pixels.length)
  for (let i = 0; i < distance.length; i++)
    if (distance[i]! > 0 && distance[i]! < 32) {
      shallow[i * 4] = 34
      shallow[i * 4 + 1] = 116
      shallow[i * 4 + 2] = 124
      shallow[i * 4 + 3] = Math.round((1 - smooth(1, 32, distance[i]!)) * 0.68 * 255)
    }
  const image = {
    pixels,
    width,
    height,
    ocean: { pixels: shallow, width, height },
    veil: globeVeilTexture(painting),
  }

  detailCache = { key, painting, image }
  return image
}
