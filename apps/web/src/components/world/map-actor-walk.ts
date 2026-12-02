import {
  APPEARANCE_MOTION_FRAME,
  APPEARANCE_WALK_CYCLE_MS,
  appearanceWalkFrame,
} from '@/appearance/appearance-manifest'
import { STEP_MS } from '@/world/catalog'

/**
 * Use displayed travel to advance the atlas. A tile at the standard pace has the
 * existing cadence. Slower routes and fast steps advance in proportion to travel.
 * Large position corrections start a new walk cycle.
 */
export function worldWalkPhase(previous: number | null | undefined, dx: number, dy: number) {
  const tiles = Math.hypot(dx, dy)
  if (previous == null || tiles > 1.5) return 0
  return (previous + tiles * STEP_MS) % APPEARANCE_WALK_CYCLE_MS
}

/** A rendered image represents the middle of its travel interval. */
export function worldWalkFrame(phase: number) {
  return appearanceWalkFrame(
    phase + APPEARANCE_WALK_CYCLE_MS / (2 * APPEARANCE_MOTION_FRAME.frames),
  )
}
