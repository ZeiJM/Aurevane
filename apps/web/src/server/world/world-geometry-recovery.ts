import 'server-only'
import { ASTERWAKE_REGION_ID } from '@/world/asterwake'
import { atlasSectors } from '@/world/atlas'
import { isolaGeography, worldAtlasSector } from './world-layout'
import { isWalkable } from '@/world/travel'
import type { WorldPosition, WorldSector } from '@/world/types'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { ATLAS_COLUMNS } from '@/world/topology'

const CELLS = GRID_WIDTH * GRID_HEIGHT
type PublicComponent = {
  sectors: readonly WorldSector[]
  index: Map<string, number>
  connected: Map<string, WorldPosition[]>
}

/** Construct the canonical public travel component only when a saved liquid
 * origin needs repair. The cached map is based on the same sector rows and
 * cross-sector roads as the normal server pathfinder. */
let componentCache: PublicComponent | null = null
let atlasById: Map<string, WorldSector> | null = null
export function previousChartedSector(id: string) {
  if (!atlasById) atlasById = new Map(atlasSectors().map((sector) => [sector.id, sector]))
  return atlasById.get(id)
}

function nearestPosition(sector: WorldSector, position: WorldPosition) {
  let destination: WorldPosition | null = null
  let bestDistance = Infinity
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      const distance = (position.x - x) ** 2 + (position.y - y) ** 2
      if (distance >= bestDistance || !isWalkable(sector, { x, y })) continue
      destination = { sectorId: sector.id, x, y }
      bestDistance = distance
    }
  }
  return destination
}

function isolaRecovery(position: WorldPosition) {
  const current = worldAtlasSector(position.sectorId)
  if (current && isWalkable(current, position)) return null
  if (current) {
    const closest = nearestPosition(current, position)
    if (closest) return closest
  }
  const previous = previousChartedSector(position.sectorId)
  if (!previous) return null
  // A former shore may be open sea. Return its residents to the same region's
  // inhabited town, where they can continue on the new road and ferry network.
  const town = worldAtlasSector(previous.regionId) ?? worldAtlasSector('umbral-march')
  return town ? nearestPosition(town, { sectorId: town.id, x: 6, y: 4 }) : null
}
function publicComponent(): PublicComponent {
  if (componentCache) return componentCache
  const sectors = atlasSectors()
  const index = new Map(sectors.map((sector, i) => [sector.id, i]))
  const bridge = new Map<number, number[]>()
  for (let i = 0; i < sectors.length; i++) {
    for (const road of sectors[i]!.roads) {
      const to = index.get(road.to.sectorId)
      if (to === undefined) continue
      const fromCell = i * CELLS + road.from.y * GRID_WIDTH + road.from.x
      const toCell = to * CELLS + road.to.y * GRID_WIDTH + road.to.x
      const edges = bridge.get(fromCell) ?? []
      edges.push(toCell)
      bridge.set(fromCell, edges)
    }
  }
  const visited = new Uint8Array(sectors.length * CELLS)
  const queue: number[] = []
  const enqueue = (code: number) => {
    if (visited[code]) return
    const si = Math.floor(code / CELLS)
    const local = code % CELLS
    const x = local % GRID_WIDTH
    const y = Math.floor(local / GRID_WIDTH)
    if (!isWalkable(sectors[si]!, { x, y })) return
    visited[code] = 1
    queue.push(code)
  }
  const start = index.get('umbral-march')
  if (start === undefined) throw new Error('Canonical Umbral March recovery is unavailable')
  enqueue(start * CELLS + 4 * GRID_WIDTH + 6)
  for (let head = 0; head < queue.length; head++) {
    const code = queue[head]!
    const local = code % CELLS
    const x = local % GRID_WIDTH
    const y = Math.floor(local / GRID_WIDTH)
    if (x > 0) enqueue(code - 1)
    if (x + 1 < GRID_WIDTH) enqueue(code + 1)
    if (y > 0) enqueue(code - GRID_WIDTH)
    if (y + 1 < GRID_HEIGHT) enqueue(code + GRID_WIDTH)
    for (const target of bridge.get(code) ?? []) enqueue(target)
  }
  const connected = new Map<string, WorldPosition[]>()
  for (const code of queue) {
    const si = Math.floor(code / CELLS)
    const local = code % CELLS
    const sectorId = sectors[si]!.id
    const list = connected.get(sectorId) ?? []
    list.push({ sectorId, x: local % GRID_WIDTH, y: Math.floor(local / GRID_WIDTH) })
    connected.set(sectorId, list)
  }
  componentCache = { sectors, index, connected }
  return componentCache
}

/** Return null for ordinary legal locations and all private worlds. Only a
 * genuinely impassable persisted mainland origin is repaired into the canonical
 * connected component when a later map has open liquid at that tile. No browser may
 * choose this destination. */
export function savedWorldGeometryRecovery(position: WorldPosition): WorldPosition | null {
  if (
    !position ||
    !Number.isInteger(position.x) ||
    !Number.isInteger(position.y) ||
    position.x < 0 ||
    position.x >= GRID_WIDTH ||
    position.y < 0 ||
    position.y >= GRID_HEIGHT
  )
    return null
  // Avoid building a 200k-cell reachability map on ordinary world reads.
  if (position.sectorId.startsWith('void:') || position.sectorId.startsWith('uncharted-'))
    return null
  if (isolaGeography) return isolaRecovery(position)
  const sector = previousChartedSector(position.sectorId)
  if (!sector) return null
  if (isWalkable(sector, position)) return null
  if (sector.regionId === ASTERWAKE_REGION_ID) return nearestPosition(sector, position)
  const globalX = sector.atlasColumn! * GRID_WIDTH + position.x
  const globalY = sector.atlasRow! * GRID_HEIGHT + position.y
  const { sectors, connected } = publicComponent()
  // Pick the nearest legal cell in the same public connected component, with
  // geographic wrapping. Deterministic ordering makes repeated reads idempotent.
  let best: WorldPosition | null = null
  let bestDistance = Infinity
  const worldWidth = ATLAS_COLUMNS * GRID_WIDTH
  const choose = (target: WorldPosition, candidateSector: WorldSector) => {
    const tx = candidateSector.atlasColumn! * GRID_WIDTH + target.x
    const ty = candidateSector.atlasRow! * GRID_HEIGHT + target.y
    const dx = Math.abs(tx - globalX)
    const distance = Math.min(dx, worldWidth - dx) ** 2 + (ty - globalY) ** 2
    if (
      distance < bestDistance ||
      (distance === bestDistance &&
        target.sectorId + ':' + target.y + ':' + target.x <
          (best?.sectorId ?? '~') + ':' + (best?.y ?? 0) + ':' + (best?.x ?? 0))
    ) {
      best = target
      bestDistance = distance
    }
  }
  for (const targetSector of sectors) {
    const candidates = connected.get(targetSector.id)
    if (!candidates?.length) continue
    const deltaX = Math.abs(targetSector.atlasColumn! - sector.atlasColumn!)
    const sectorDistance =
      Math.min(deltaX, ATLAS_COLUMNS - deltaX) + Math.abs(targetSector.atlasRow! - sector.atlasRow!)
    if (sectorDistance > 4) continue
    for (const candidate of candidates) choose(candidate, targetSector)
  }
  if (best) return best
  return { sectorId: 'umbral-march', x: 6, y: 4 }
}
