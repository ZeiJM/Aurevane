import {
  APPEARANCE_MOTION_FRAME,
  APPEARANCE_WALK_CYCLE_MS,
  appearanceWalkFrame,
} from '@/appearance/appearance-manifest'

// The same eight-frame character sheets now use a stride proportional to the
// figure's on-map size. Three-plus tiles per cycle made planted feet slide.
const WALK_CYCLE_TILES = 1.6

/** Advance the walk poses by rendered distance, and reset at genuine position corrections. */
export function worldWalkPhase(previous: number | null | undefined, dx: number, dy: number) {
  const tiles = Math.hypot(dx, dy)
  if (previous == null || tiles > 1.5) return 0
  return (
    (previous + (tiles / WALK_CYCLE_TILES) * APPEARANCE_WALK_CYCLE_MS) % APPEARANCE_WALK_CYCLE_MS
  )
}

/** A rendered image represents the middle of its travel interval. */
export function worldWalkFrame(phase: number) {
  return appearanceWalkFrame(
    phase + APPEARANCE_WALK_CYCLE_MS / (2 * APPEARANCE_MOTION_FRAME.frames),
  )
}
