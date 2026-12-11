// Keep the authored World atlas independent of the legacy and battle sheets.
export const AUTHORED_WORLD_MOTION = {
  filename: 'world-motion-v11.webp',
  width: 96,
  height: 128,
  frames: 16,
  facings: 4,
} as const

export const WORLD_DIAGONAL_FACINGS = ['southeast', 'northeast', 'northwest', 'southwest'] as const
export type WorldDiagonalFacing = (typeof WORLD_DIAGONAL_FACINGS)[number]
export const WORLD_DIAGONAL_MOTION_FILENAME = 'world-motion-diagonal-v4.webp'

export function isWorldDiagonalFacing(facing: string): facing is WorldDiagonalFacing {
  return WORLD_DIAGONAL_FACINGS.some((direction) => direction === facing)
}
