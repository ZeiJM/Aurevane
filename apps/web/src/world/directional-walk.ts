import { STEP_MS } from './catalog'
import { sectorMapOrigin } from './topology'
import { diagonalTravelStep, isWalkableSectorCell, samePosition, validCell } from './travel'
import type { TravelStep, WorldPosition, WorldSector, WorldSectorView } from './types'

export const KEY_LOOKAHEAD_STEPS = 3
export const KEY_LANDING_STEPS = KEY_LOOKAHEAD_STEPS * 2 + 1
export const walkOffset = {
  north: { x: 0, y: -1 },
  northeast: { x: 1, y: -1 },
  east: { x: 1, y: 0 },
  southeast: { x: 1, y: 1 },
  south: { x: 0, y: 1 },
  southwest: { x: -1, y: 1 },
  west: { x: -1, y: 0 },
  northwest: { x: -1, y: -1 },
} as const

export type WorldWalkDirection = keyof typeof walkOffset
export const isWorldWalkDirection = (value: unknown): value is WorldWalkDirection =>
  typeof value === 'string' && Object.hasOwn(walkOffset, value)

type Point = { x: number; y: number }
type Sector = WorldSector | WorldSectorView
type SectorAt = (id: string) => Sector | null | undefined

export const walkLane = (offset: Point, point: Point) => offset.x * point.y - offset.y * point.x
export const walkProgress = (offset: Point, point: Point) => offset.x * point.x + offset.y * point.y
const worldPoint = (sector: Sector, position: WorldPosition, referenceX?: number) => {
  const origin = sectorMapOrigin(sector, referenceX)
  return { x: origin.x + position.x, y: origin.y + position.y }
}

function cardinalStep(
  from: WorldPosition,
  offset: Point,
  sectorAt: SectorAt,
  known?: (position: WorldPosition) => boolean,
): TravelStep | null {
  let sector = sectorAt(from.sectorId)
  if (!sector) return null
  let position = { ...from, x: from.x + offset.x, y: from.y + offset.y }
  let durationMs = sector.stepMs ?? STEP_MS
  let road: string | undefined
  if (!validCell(position)) {
    const target = worldPoint(sector, position)
    const exits = 'roads' in sector ? sector.roads : sector.exits
    const exit = exits?.find((candidate) => {
      if (!samePosition(from, candidate.from)) return false
      const neighbor = sectorAt(candidate.to.sectorId)
      if (!neighbor) return false
      const point = worldPoint(neighbor, candidate.to, target.x)
      return point.x === target.x && point.y === target.y
    })
    if (!exit) return null
    position = exit.to
    durationMs = exit.durationMs
    road = exit.name
    sector = sectorAt(position.sectorId)!
  }
  return isWalkableSectorCell(sector, position) && (!known || known(position))
    ? { position, durationMs, ...(road ? { road } : {}) }
    : null
}

/** A diagonal needs both orthogonal routes, so it cannot cut a corner or skip a crossing. */
export function directionalStep(
  from: WorldPosition,
  offset: Point,
  sectorAt: SectorAt,
  known?: (position: WorldPosition) => boolean,
): TravelStep | null {
  if (!offset.x || !offset.y) return cardinalStep(from, offset, sectorAt, known)
  const sector = sectorAt(from.sectorId)
  return sector
    ? diagonalTravelStep(
        sector,
        from,
        { ...from, x: from.x + offset.x, y: from.y + offset.y },
        known,
      )
    : null
}

/** Follow forward legal edges. A delayed target bounds distance without changing the lane. */
export function directionalWalk(
  from: WorldPosition,
  destination: WorldPosition,
  direction: WorldWalkDirection,
  sectorAt: SectorAt,
  known?: (position: WorldPosition) => boolean,
  underway?: TravelStep,
  finishLanding = false,
): TravelStep[] {
  const sector = sectorAt(from.sectorId)
  const target = sectorAt(destination.sectorId)
  if (!sector || !target) return []
  const offset = walkOffset[direction]
  let origin = worldPoint(sector, from)
  const goal = worldPoint(target, destination, origin.x)
  const route: TravelStep[] = []
  if (underway) {
    const corner = sectorAt(underway.position.sectorId)
    if (corner) {
      const landing = worldPoint(corner, underway.position, origin.x)
      const edge = { x: landing.x - origin.x, y: landing.y - origin.y }
      // A mid-edge turn can target the landing lane even when the new
      // heading undoes one component of the old diagonal. Keep that approved
      // edge and turn at its landing, as the client does when steering.
      if (
        Math.max(Math.abs(edge.x), Math.abs(edge.y)) === 1 &&
        walkLane(offset, landing) !== walkLane(offset, origin) &&
        walkLane(offset, landing) === walkLane(offset, goal)
      ) {
        route.push(underway)
        from = underway.position
        origin = landing
      }
    }
  }
  const delta = { x: goal.x - origin.x, y: goal.y - origin.y }
  // Both components must advance for a diagonal. A stale destination cannot
  // extend the route past the nearer component of the requested goal.
  const forward =
    offset.x && offset.y
      ? Math.min(offset.x * delta.x, offset.y * delta.y)
      : walkProgress(offset, delta)
  const steps =
    finishLanding && walkLane(offset, delta) === 0 ? KEY_LANDING_STEPS : KEY_LOOKAHEAD_STEPS
  for (let step = 0; step < Math.min(forward, steps); step++) {
    const next = directionalStep(from, offset, sectorAt, known)
    if (!next) break
    route.push(next)
    from = next.position
  }
  return route
}
