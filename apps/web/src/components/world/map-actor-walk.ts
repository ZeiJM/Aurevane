import {
  APPEARANCE_FACINGS,
  APPEARANCE_MOTION_FRAME,
  APPEARANCE_WALK_CYCLE_MS,
  appearanceWalkFrame,
  type AppearanceFacing,
} from '@/appearance/appearance-manifest'

import {
  AUTHORED_WORLD_MOTION,
  isWorldDiagonalFacing,
  WORLD_DIAGONAL_FACINGS,
  type WorldDiagonalFacing,
} from '@/appearance/appearance-world-motion-layout'

import { MAP_X, MAP_Y, mapWalkFacing } from './map-projection'

/**
 * Track each left/right cycle over three projected map units. At the usual
 * 200 ms tile cadence this takes 0.63–0.73 s, and changes in speed or
 * compressed ferry-deck rows slow the gait with the ground underneath.
 */
export function worldWalkPhase(
  previous: number | null | undefined,
  dx: number,
  dy: number,
  rowScale = 1,
) {
  if (previous == null || Math.hypot(dx, dy) > 1.5) return 0
  const distance = Math.hypot(dx * MAP_X, dy * MAP_Y * rowScale)
  const cycleDistance = 3
  return (
    (previous + (distance / cycleDistance) * APPEARANCE_WALK_CYCLE_MS) % APPEARANCE_WALK_CYCLE_MS
  )
}

/** A rendered image represents the middle of its travel interval. */
export function worldWalkFrame(phase: number) {
  return appearanceWalkFrame(
    phase + APPEARANCE_WALK_CYCLE_MS / (2 * APPEARANCE_MOTION_FRAME.frames),
  )
}

export function authoredWorldWalkFacing(
  dx: number,
  dy: number,
): AppearanceFacing | WorldDiagonalFacing {
  const across = Math.abs(dx * MAP_X)
  const depth = Math.abs(dy * MAP_Y)
  // The diagonal sectors open 22.5 degrees either side of the screen-space
  // diagonal. Small perpendicular interpolation noise keeps its cardinal view.
  if (Math.min(across, depth) > (Math.SQRT2 - 1) * Math.max(across, depth))
    return dy < 0 ? (dx > 0 ? 'northeast' : 'northwest') : dx > 0 ? 'southeast' : 'southwest'
  return mapWalkFacing(dx, dy)
}

export function authoredWorldWalkFrame(
  facing: AppearanceFacing | WorldDiagonalFacing,
  phase: number | null,
) {
  const frames = AUTHORED_WORLD_MOTION.frames
  return {
    row: isWorldDiagonalFacing(facing)
      ? WORLD_DIAGONAL_FACINGS.indexOf(facing)
      : APPEARANCE_FACINGS.indexOf(facing),
    column:
      phase === null
        ? 0
        : 1 + (Math.floor((phase * frames) / APPEARANCE_WALK_CYCLE_MS + 0.5) % frames),
  }
}
