import type { WorldWalkDirection } from '@/world/directional-walk'

export const worldShifterDirections = [
  'north',
  'northeast',
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
] as const satisfies readonly WorldWalkDirection[]

export function worldShifterDirection(
  x: number,
  y: number,
  previous: WorldWalkDirection | null,
): WorldWalkDirection | null {
  // Keep a neutral center, and allow slight thumb jitter near sector boundaries.
  if (Math.hypot(x, y) < (previous ? 12 : 16)) return null
  const sector = Math.atan2(x, -y) / (Math.PI / 4)
  const last = previous ? worldShifterDirections.indexOf(previous) : -1
  const fromLast = ((sector - last + 12) % 8) - 4
  if (previous && Math.abs(fromLast) <= 0.6) return previous
  return worldShifterDirections[(Math.round(sector) + 8) % 8]!
}
