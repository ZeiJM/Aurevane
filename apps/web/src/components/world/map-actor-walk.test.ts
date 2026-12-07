import { describe, expect, it } from 'vitest'
import { APPEARANCE_WALK_CYCLE_MS } from '@/appearance/appearance-manifest'
import { STEP_MS } from '@/world/catalog'
import {
  authoredWorldWalkFacing,
  authoredWorldWalkFrame,
  worldWalkFrame,
  worldWalkPhase,
} from './map-actor-walk'

describe('World actor walk phase', () => {
  it('advances by the same amount for the same journey sampled at different rates', () => {
    const east = worldWalkPhase(0, 1, 0)
    const eastInSteps = [0.25, 0.25, 0.25, 0.25].reduce(
      (phase, step) => worldWalkPhase(phase, step, 0),
      0,
    )
    expect(eastInSteps).toBeCloseTo(east)
  })

  it('completes a full two-step cycle at walking cadence on both axes', () => {
    for (const [dx, dy] of [
      [1, 0],
      [0, -1],
    ] as const) {
      const phasePerTile = worldWalkPhase(0, dx, dy)
      const timePerCycle = (STEP_MS * APPEARANCE_WALK_CYCLE_MS) / phasePerTile
      expect(timePerCycle).toBeGreaterThan(600)
      expect(timePerCycle).toBeLessThan(750)
    }
  })

  it('accounts for the compressed ferry deck and holds the pose without displacement', () => {
    const north = worldWalkPhase(0, 0, -0.5)
    expect(worldWalkPhase(0, 0, -0.5, 0.42)).toBeCloseTo(north * 0.42)
    expect(worldWalkPhase(north, 0, 0)).toBe(north)
  })

  it('resets after starting from idle or correcting a position across tiles', () => {
    expect(worldWalkPhase(null, 0.25, 0)).toBe(0)
    expect(worldWalkPhase(400, 3, -4)).toBe(0)
    expect(worldWalkPhase(600, 0.5, 0)).toBeCloseTo(worldWalkPhase(0, 0.5, 0) - 40)
  })

  it('centers the contact pose on distance and wraps cleanly into the passing pose', () => {
    expect([0, 39, 40, 80, 599, 600, 639].map(worldWalkFrame)).toEqual([0, 0, 1, 1, 7, 0, 0])
  })
})

it.each([
  [1, 1, 'southeast', 0],
  [1, -1, 'northeast', 1],
  [-1, -1, 'northwest', 2],
  [-1, 1, 'southwest', 3],
  [0.01, -1, 'north', 2],
  [1, 0.01, 'east', 1],
] as const)('selects the authored heading and pose row for (%s, %s)', (dx, dy, expected, row) => {
  const facing = authoredWorldWalkFacing(dx, dy)
  expect(facing).toBe(expected)
  expect(authoredWorldWalkFrame(facing, null)).toEqual({ row, column: 0 })
  expect(authoredWorldWalkFrame(facing, 320)).toEqual({ row, column: 9 })
})
