import type { GridPosition } from './board'

export type CombatBoardTopology = 'hex-odd-q'

export const combatCardinalDirections = ['north', 'east', 'south', 'west'] as const
const hexDirections = [
  'north',
  'north-east',
  'south-east',
  'south',
  'south-west',
  'north-west',
] as const
export type CombatDirection =
  (typeof combatCardinalDirections)[number] | (typeof hexDirections)[number]

const squareVectors = {
  north: { x: 0, y: -1 },
  east: { x: 1, y: 0 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
}

// The new engine adapts flat-top odd-q coordinates and cube rounding from the upstream hexgrid.
function toAxial({ x, y }: GridPosition) {
  return { q: x, r: y - Math.floor(x / 2) }
}

function fromAxial(q: number, r: number): GridPosition {
  return { x: q, y: r + Math.floor(q / 2) }
}

const hexVectors = {
  north: { q: 0, r: -1 },
  'north-east': { q: 1, r: -1 },
  'south-east': { q: 1, r: 0 },
  south: { q: 0, r: 1 },
  'south-west': { q: -1, r: 1 },
  'north-west': { q: -1, r: 0 },
}

export function combatDirections(topology?: CombatBoardTopology): readonly CombatDirection[] {
  return topology === 'hex-odd-q' ? hexDirections : combatCardinalDirections
}

export function combatTileDistance(
  left: GridPosition,
  right: GridPosition,
  topology?: CombatBoardTopology,
) {
  if (topology !== 'hex-odd-q') return Math.abs(left.x - right.x) + Math.abs(left.y - right.y)
  const a = toAxial(left)
  const b = toAxial(right)
  const q = a.q - b.q
  const r = a.r - b.r
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
}

export function combatStep(
  origin: GridPosition,
  direction: CombatDirection,
  steps: number,
  topology?: CombatBoardTopology,
): GridPosition | undefined {
  if (topology !== 'hex-odd-q') {
    if (!Object.hasOwn(squareVectors, direction)) return undefined
    const { x, y } = squareVectors[direction as keyof typeof squareVectors]
    return { x: origin.x + x * steps, y: origin.y + y * steps }
  }
  // Four saved facing choices remain available for recoil and movement keys.
  // East and west map to the near diagonal at each column parity.
  if (direction === 'east') direction = origin.x % 2 === 0 ? 'south-east' : 'north-east'
  if (direction === 'west') direction = origin.x % 2 === 0 ? 'south-west' : 'north-west'
  const source = toAxial(origin)
  const vector = hexVectors[direction]
  return fromAxial(source.q + vector.q * steps, source.r + vector.r * steps)
}

export function combatNeighbors(
  origin: GridPosition,
  topology?: CombatBoardTopology,
  wrap?: { width: number; height: number },
): GridPosition[] {
  const directions =
    topology === 'hex-odd-q' ? hexDirections : (['east', 'west', 'south', 'north'] as const)
  const neighbors = directions.map((direction) => combatStep(origin, direction, 1, topology)!)
  return wrap
    ? neighbors.map(({ x, y }) => ({
        x: (x + wrap.width) % wrap.width,
        y: (y + wrap.height) % wrap.height,
      }))
    : neighbors
}

export function combatDirectionBetween(
  origin: GridPosition,
  target: GridPosition,
  topology?: CombatBoardTopology,
): CombatDirection | undefined {
  const distance = combatTileDistance(origin, target, topology)
  if (!distance) return undefined
  return combatDirections(topology).find((direction) => {
    const position = combatStep(origin, direction, distance, topology)!
    return position.x === target.x && position.y === target.y
  })
}

/** Centre position in units of vertical hex spacing. */
export function combatProjectedPosition(
  position: GridPosition,
  topology?: CombatBoardTopology,
): GridPosition {
  return topology === 'hex-odd-q'
    ? { x: (position.x * Math.sqrt(3)) / 2, y: position.y + (position.x & 1) / 2 }
    : position
}

/** Canonical endpoint order ensures reciprocal line of sight even on rounding ties. */
export function hexSightBetween(origin: GridPosition, target: GridPosition): GridPosition[] {
  const ordered = origin.x < target.x || (origin.x === target.x && origin.y <= target.y)
  const from = ordered ? origin : target
  const to = ordered ? target : origin
  const a = toAxial(from)
  const b = toAxial(to)
  const distance = combatTileDistance(from, to, 'hex-odd-q')
  const points: GridPosition[] = []
  for (let step = 1; step < distance; step++) {
    const fraction = step / distance
    const q = a.q + (b.q - a.q) * fraction
    const r = a.r + (b.r - a.r) * fraction
    const s = -q - r
    let roundedQ = Math.round(q)
    let roundedR = Math.round(r)
    const roundedS = Math.round(s)
    const dq = Math.abs(roundedQ - q)
    const dr = Math.abs(roundedR - r)
    const ds = Math.abs(roundedS - s)
    if (dq > ds && dq > dr) roundedQ = -roundedR - roundedS
    else if (dr >= ds) roundedR = -roundedQ - roundedS
    points.push(fromAxial(roundedQ, roundedR))
  }
  return ordered ? points : points.reverse()
}
