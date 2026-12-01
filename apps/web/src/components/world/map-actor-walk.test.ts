import { describe, expect, it } from 'vitest'
import { appearanceWalkFrame } from '@/appearance/appearance-manifest'
import { worldWalkPhase } from './map-actor-walk'

describe('World actor walk phase', () => {
  it('advances by the same amount for the same journey sampled at different rates', () => {
    const east = worldWalkPhase(0, 1, 0)
    const north = Array.from({ length: 4 }).reduce<number>(
      (phase) => worldWalkPhase(phase, 0, -0.25),
      0,
    )
    expect(north).toBe(east)
    expect(appearanceWalkFrame(east)).toBe(2)
  })

  it('stays still without travel and accumulates distance across a reversal', () => {
    const forward = worldWalkPhase(0, 0, 0.5)
    expect(worldWalkPhase(forward, 0, 0)).toBe(forward)
    expect(worldWalkPhase(forward, 0, -0.5)).toBe(worldWalkPhase(0, 0, 1))
  })

  it('resets after starting from idle or correcting a position across tiles', () => {
    expect(worldWalkPhase(null, 0.25, 0)).toBe(0)
    expect(worldWalkPhase(400, 3, -4)).toBe(0)
    expect(worldWalkPhase(600, 0.5, 0)).toBe(60)
  })
})
