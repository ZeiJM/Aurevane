import { atlasSectors } from './atlas'
import { GRID_HEIGHT, GRID_WIDTH } from './catalog'
import { ATLAS_ROWS, WORLD_MAP_WIDTH } from './topology'
import { isWalkable, validCell } from './travel'
import type { WorldAtlasCell, WorldPosition, WorldSector } from './types'

const height = ATLAS_ROWS * GRID_HEIGHT
let walkingMap: ReturnType<typeof buildWalkingMap> | undefined
const chartWalkingMaps = new WeakMap<
  readonly WorldAtlasCell[],
  ReturnType<typeof buildWalkingMap>
>()

export function atlasNavigationMask(sector: WorldSector) {
  const total = GRID_WIDTH * GRID_HEIGHT
  let mask = ''
  for (let start = 0; start < total; start += 4) {
    let bits = 0
    for (let bit = 0; bit < 4 && start + bit < total; bit++) {
      const cell = start + bit
      if (isWalkable(sector, { x: cell % GRID_WIDTH, y: Math.floor(cell / GRID_WIDTH) }))
        bits |= 1 << bit
    }
    mask += bits.toString(16)
  }
  return mask
}

function buildWalkingMap(chart?: readonly WorldAtlasCell[]) {
  const size = WORLD_MAP_WIDTH * height
  const labels = new Int32Array(size)
  const origins = new Map<string, number>()
  if (chart) {
    for (const sector of chart) {
      if (!sector.charted || !sector.navigationMask) continue
      const origin = sector.row * GRID_HEIGHT * WORLD_MAP_WIDTH + sector.column * GRID_WIDTH
      const mask = [...sector.navigationMask].map((value) => parseInt(value, 16))
      origins.set(sector.id, origin)
      for (let y = 0; y < GRID_HEIGHT; y++)
        for (let x = 0; x < GRID_WIDTH; x++) {
          const index = y * GRID_WIDTH + x
          if (mask[index >> 2]! & (1 << (index % 4))) labels[origin + y * WORLD_MAP_WIDTH + x] = -1
        }
    }
  } else
    for (const sector of atlasSectors()) {
      const origin =
        sector.atlasRow! * GRID_HEIGHT * WORLD_MAP_WIDTH + sector.atlasColumn! * GRID_WIDTH
      origins.set(sector.id, origin)
      for (let y = 0; y < GRID_HEIGHT; y++)
        for (let x = 0; x < GRID_WIDTH; x++)
          if (isWalkable(sector, { x, y })) labels[origin + y * WORLD_MAP_WIDTH + x] = -1
    }
  const queue = new Int32Array(size)
  let component = 0
  for (let cell = 0; cell < size; cell++) {
    if (labels[cell] !== -1) continue
    component++
    labels[cell] = component
    queue[0] = cell
    let end = 1
    const visit = (index: number) => {
      if (labels[index] !== -1) return
      labels[index] = component
      queue[end++] = index
    }
    for (let start = 0; start < end; start++) {
      const current = queue[start]!
      const x = current % WORLD_MAP_WIDTH
      visit(current + (x === 0 ? WORLD_MAP_WIDTH - 1 : -1))
      visit(current + (x === WORLD_MAP_WIDTH - 1 ? 1 - WORLD_MAP_WIDTH : 1))
      visit(current - WORLD_MAP_WIDTH)
      visit(current + WORLD_MAP_WIDTH)
    }
  }
  return { labels, origins }
}

function chartWalkingMap(chart?: readonly WorldAtlasCell[]) {
  if (!chart) return (walkingMap ??= buildWalkingMap())
  let map = chartWalkingMaps.get(chart)
  if (!map) {
    map = buildWalkingMap(chart)
    chartWalkingMaps.set(chart, map)
  }
  return map
}

function arrivalComponent(position: WorldPosition, map: ReturnType<typeof buildWalkingMap>) {
  if (!validCell(position)) return 0
  const { labels, origins } = map
  const origin = origins.get(position.sectorId)
  return origin === undefined ? 0 : labels[origin + position.y * WORLD_MAP_WIDTH + position.x]!
}

/** Charted sectors use cardinal walking and matching land on both sides of every seam. */
export function canWalkPublicAtlas(
  from: WorldPosition,
  to: WorldPosition,
  chart?: readonly WorldAtlasCell[],
) {
  const map = chartWalkingMap(chart)
  const component = arrivalComponent(from, map)
  return component > 0 && component === arrivalComponent(to, map)
}

/** A sector entry may still be reachable when its preferred tile is blocked. */
export function reachableAtlasArrival(
  from: WorldPosition,
  preferred: WorldPosition,
  chart?: readonly WorldAtlasCell[],
) {
  const map = chartWalkingMap(chart)
  const component = arrivalComponent(from, map)
  const target = map.origins.get(preferred.sectorId)
  if (component === 0 || target === undefined) return null
  if (arrivalComponent(preferred, map) === component) return preferred

  const { labels } = map
  let nearest: WorldPosition | null = null
  let distance = Infinity
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      if (labels[target + y * WORLD_MAP_WIDTH + x] !== component) continue
      const steps = Math.abs(x - preferred.x) + Math.abs(y - preferred.y)
      if (steps >= distance) continue
      nearest = { sectorId: preferred.sectorId, x, y }
      distance = steps
    }
  }
  return nearest
}
