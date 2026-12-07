import {
  APPEARANCE_FACINGS,
  APPEARANCE_MOTION_FRAME,
  APPEARANCE_WALK_CYCLE_MS,
  appearanceWalkFrame,
  type AppearanceFacing,
} from '@/appearance/appearance-manifest'

import { AUTHORED_WORLD_MOTION } from '@/appearance/appearance-world-motion-layout'

import { MAP_X, MAP_Y } from './map-projection'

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

export function authoredWorldWalkFrame(facing: AppearanceFacing, phase: number | null) {
  const frames = AUTHORED_WORLD_MOTION.frames
  return {
    row: APPEARANCE_FACINGS.indexOf(facing),
    column:
      phase === null
        ? 0
        : 1 + (Math.floor((phase * frames) / APPEARANCE_WALK_CYCLE_MS + 0.5) % frames),
  }
}
