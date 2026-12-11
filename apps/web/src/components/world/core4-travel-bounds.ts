// From Core 4's rendering/visibility.ts at 4c4d923. Both axes here use Aurevane's map projection.
export type WorldBounds = { minX: number; minY: number; maxX: number; maxY: number }

export const boundsOverlap = (a: WorldBounds, b: WorldBounds, padding = 0) =>
  a.maxX + padding >= b.minX &&
  a.minX - padding <= b.maxX &&
  a.maxY + padding >= b.minY &&
  a.minY - padding <= b.maxY
