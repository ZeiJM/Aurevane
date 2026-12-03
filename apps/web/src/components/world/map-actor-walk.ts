import {
  APPEARANCE_MOTION_FRAME,
  APPEARANCE_WALK_CYCLE_MS,
  appearanceWalkFrame,
} from '@/appearance/appearance-manifest'

import { MAP_X, MAP_Y } from './map-projection'

/** Measure the stride on the projected ground plane, including the compressed ferry deck. */
export function worldWalkPhase(
  previous: number | null | undefined,
  dx: number,
  dy: number,
  rowScale = 1,
) {
  if (previous == null || Math.hypot(dx, dy) > 1.5) return 0
  const along = Math.abs(dx * MAP_X)
  const depth = Math.abs(dy * MAP_Y * rowScale)
  const stride = along >= depth ? 1.04 : 0.74
  return (
    (previous + (Math.hypot(along, depth) / stride) * APPEARANCE_WALK_CYCLE_MS) %
    APPEARANCE_WALK_CYCLE_MS
  )
}

/** A rendered image represents the middle of its travel interval. */
export function worldWalkFrame(phase: number) {
  return appearanceWalkFrame(
    phase + APPEARANCE_WALK_CYCLE_MS / (2 * APPEARANCE_MOTION_FRAME.frames),
  )
}
