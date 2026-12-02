import { FERRY_JETTY_MAX_TILES, FERRY_SHORE_VECTOR, type FerryShoreSide } from '@/world/ferry'
import type { MapPoint } from './world-motion'

export function ferryPierPlacement(
  dock: MapPoint,
  shoreSide: FerryShoreSide,
  waterAt: (point: MapPoint) => boolean,
) {
  const normal = FERRY_SHORE_VECTOR[shoreSide]
  const at = (distance: number) => ({
    x: dock.x + normal.x * distance,
    y: dock.y + normal.y * distance,
  })
  let first = 1
  while (first <= 8 && !waterAt(at(first))) first++
  if (first > 8) return null

  // Follow a single surveyed run outward from shore. The pier's half-width
  // fits inside one water cell and the outermost piles stay short of its edge.
  let tiles = 1
  while (tiles < FERRY_JETTY_MAX_TILES && waterAt(at(first + tiles))) tiles++
  const from = at(first - 0.57)
  const to = at(first + tiles - 0.65)
  const cross = { x: -normal.y, y: normal.x }
  const along = at(first + Math.max(0, tiles - 0.6))
  const starboard = { x: along.x + cross.x, y: along.y + cross.y }
  const port = { x: along.x - cross.x, y: along.y - cross.y }
  const side = waterAt(starboard) ? 1 : waterAt(port) ? -1 : 0
  const mooring = side === 1 ? starboard : side === -1 ? port : to
  const mooringSide = side ? { x: cross.x * side, y: cross.y * side } : normal
  return { from, to, normal, cross, length: tiles - 0.08, mooring, mooringSide }
}

type FerryPier = NonNullable<ReturnType<typeof ferryPierPlacement>>
type ScreenRect = { left: number; right: number; top: number; bottom: number }
const pierHalfWidth = 0.39

export function ferryPierScreenBounds(
  pier: FerryPier,
  project: (point: MapPoint) => MapPoint,
  tile: number,
): ScreenRect {
  const { from, to, cross } = pier
  const corners = [from, to].flatMap((end) =>
    [-pierHalfWidth, pierHalfWidth].map((side) =>
      project({ x: end.x + cross.x * side, y: end.y + cross.y * side }),
    ),
  )
  // Include the plank fascia and pilings in the boat clearance.
  return {
    left: Math.min(...corners.map(({ x }) => x)) - tile * 0.07,
    right: Math.max(...corners.map(({ x }) => x)) + tile * 0.07,
    top: Math.min(...corners.map(({ y }) => y)) - tile * 0.31,
    bottom: Math.max(...corners.map(({ y }) => y)) + tile * 0.17,
  }
}

/** Ease the passenger hull to the outer berth as the route reaches its shoreline tile. */
export function ferryMooringApproach(
  point: MapPoint,
  berths: readonly { dock: MapPoint; pier: FerryPier }[],
): MapPoint {
  let nearest: FerryPier | undefined
  let distance = 4.5
  for (const { dock, pier } of berths) {
    const away = Math.hypot(point.x - dock.x, point.y - dock.y)
    if (away < distance) {
      nearest = pier
      distance = away
    }
  }
  if (!nearest) return point
  const t = Math.min(1, (4.5 - distance) / 3.25)
  const weight = t * t * (3 - 2 * t)
  return {
    x: point.x + (nearest.mooring.x - point.x) * weight,
    y: point.y + (nearest.mooring.y - point.y) * weight,
  }
}

export function keepFerryHullClear(
  anchor: MapPoint,
  width: number,
  height: number,
  jetties: readonly { bounds: ScreenRect; side: MapPoint }[],
  gap: number,
) {
  let x = anchor.x - width * 0.46
  let y = anchor.y - height * 0.76
  for (const { bounds, side } of jetties) {
    if (
      x >= bounds.right + gap ||
      x + width <= bounds.left - gap ||
      y >= bounds.bottom + gap ||
      y + height <= bounds.top - gap
    )
      continue
    if (side.x < 0) x = bounds.left - width - gap
    else if (side.x > 0) x = bounds.right + gap
    else if (side.y < 0) y = bounds.top - height - gap
    else y = bounds.bottom + gap
  }
  return { x, y }
}

export function paintFerryPier(
  ctx: CanvasRenderingContext2D,
  pier: FerryPier,
  project: (point: MapPoint) => MapPoint,
  tile: number,
  texture?: HTMLImageElement,
) {
  const { from, normal, cross, length } = pier
  const point = (along: number, side: number) =>
    project({
      x: from.x + normal.x * along + cross.x * side,
      y: from.y + normal.y * along + cross.y * side,
    })
  const halfWidth = pierHalfWidth
  const level = tile * 0.14
  const corners = [
    point(0, -halfWidth),
    point(0, halfWidth),
    point(length, halfWidth),
    point(length, -halfWidth),
  ] as const
  const path = (vertices: readonly MapPoint[]) => {
    ctx.beginPath()
    ctx.moveTo(vertices[0]!.x, vertices[0]!.y)
    for (const vertex of vertices.slice(1)) ctx.lineTo(vertex.x, vertex.y)
    ctx.closePath()
  }
  const offset = (p: MapPoint, rise: number) => ({ x: p.x, y: p.y + rise })

  ctx.save()
  ctx.lineCap = 'round'
  const supports: MapPoint[] = []
  for (const along of [Math.min(0.43, length / 2), length - 0.16]) {
    for (const side of [-halfWidth, halfWidth]) supports.push(point(along, side))
  }
  for (const p of supports) {
    const wood = ctx.createLinearGradient(p.x - tile * 0.055, 0, p.x + tile * 0.055, 0)
    wood.addColorStop(0, '#332b23')
    wood.addColorStop(0.44, '#836244')
    wood.addColorStop(1, '#4e3a2b')
    ctx.fillStyle = wood
    ctx.fillRect(p.x - tile * 0.055, p.y - level, tile * 0.11, tile * 0.29)
  }
  ctx.fillStyle = '#4b392b'
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i]!
    const b = corners[(i + 1) % corners.length]!
    path([offset(a, -level), offset(b, -level), offset(b, -level * 0.4), offset(a, -level * 0.4)])
    ctx.fill()
  }
  const wood = ctx.createLinearGradient(corners[0].x, corners[0].y, corners[2].x, corners[2].y)
  wood.addColorStop(0, '#a18059')
  wood.addColorStop(0.52, '#816444')
  wood.addColorStop(1, '#a4855f')
  ctx.fillStyle = wood
  path(corners.map((p) => offset(p, -level)))
  ctx.fill()
  ctx.strokeStyle = '#55412e'
  ctx.lineWidth = Math.max(0.65, tile * 0.023)
  ctx.stroke()

  if (texture?.complete && texture.naturalWidth) {
    const left = corners[0]
    const right = corners[1]
    const end = corners[3]
    ctx.save()
    ctx.clip()
    ctx.transform(
      right.x - left.x,
      right.y - left.y,
      end.x - left.x,
      end.y - left.y,
      left.x,
      left.y - level,
    )
    ctx.globalAlpha = 0.9
    // Reuse the deck's painted planks with their grain laid across the jetty.
    const repeat = 1.35 / length
    for (let along = 0; along < 1; along += repeat) ctx.drawImage(texture, 0, along, 1, repeat)
    ctx.restore()
  } else {
    for (let along = 0.12; along < length; along += 0.117) {
      const a = point(along, -halfWidth)
      const b = point(along, halfWidth)
      ctx.strokeStyle = 'rgba(63,43,28,.63)'
      ctx.lineWidth = Math.max(0.45, tile * 0.012)
      ctx.beginPath()
      ctx.moveTo(a.x, a.y - level)
      ctx.lineTo(b.x, b.y - level)
      ctx.stroke()
    }
  }
  for (const { x, y } of supports) {
    const top = y - level - tile * 0.15
    ctx.fillStyle = '#6b4b31'
    ctx.fillRect(x - tile * 0.05, top, tile * 0.1, tile * 0.18)
    ctx.fillStyle = '#aa845c'
    ctx.beginPath()
    ctx.ellipse(x, top, tile * 0.05, Math.max(1, tile * 0.023), 0, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
