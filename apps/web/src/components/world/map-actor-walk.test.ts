import { describe, expect, it } from 'vitest'
import { appearanceWalkFrame } from '@/appearance/appearance-manifest'
import { worldWalkFrame, worldWalkPhase } from './map-actor-walk'

describe('World actor walk phase', () => {
  it('advances by the same amount for the same journey sampled at different rates', () => {
    const east = worldWalkPhase(0, 1, 0)
    const eastInSteps = [0.25, 0.25, 0.25, 0.25].reduce(
      (phase, step) => worldWalkPhase(phase, step, 0),
      0,
    )
    expect(eastInSteps).toBeCloseTo(east)
    expect(appearanceWalkFrame(east)).toBeGreaterThanOrEqual(6)
  })

  it('uses shorter forward steps and slows the visual gait on the compressed ferry deck', () => {
    const north = worldWalkPhase(0, 0, -0.5)
    expect(north).toBeGreaterThan(worldWalkPhase(0, 0.5, 0))
    expect(worldWalkPhase(0, 0, -0.5, 0.42)).toBeCloseTo(north * 0.42)
    expect(worldWalkPhase(north, 0, 0)).toBe(north)
  })

  it('resets after starting from idle or correcting a position across tiles', () => {
    expect(worldWalkPhase(null, 0.25, 0)).toBe(0)
    expect(worldWalkPhase(400, 3, -4)).toBe(0)
    expect(worldWalkPhase(600, 0.5, 0)).toBeCloseTo((600 + (0.48 / 1.04) * 640) % 640)
  })

  it('centers the contact pose on distance and wraps cleanly into the passing pose', () => {
    expect([0, 39, 40, 80, 599, 600, 639].map(worldWalkFrame)).toEqual([0, 0, 1, 1, 7, 0, 0])
  })
})
