import { expect, it } from 'vitest'
import { worldShifterDirection, worldShifterDirections } from './world-shifter-direction'

it('steers continuously around the compass and releases in the neutral center', () => {
  let previous: ReturnType<typeof worldShifterDirection> = null
  for (const [index, heading] of worldShifterDirections.entries()) {
    const angle = (index * Math.PI) / 4
    previous = worldShifterDirection(40 * Math.sin(angle), -40 * Math.cos(angle), previous)
    expect(previous).toBe(heading)
  }
  expect(worldShifterDirection(1, 1, previous)).toBeNull()
  expect(worldShifterDirection(13, 0, null)).toBeNull()
  expect(worldShifterDirection(13, 0, 'east')).toBe('east')
})

it('ignores small thumb jitter across a boundary without sticking when a turn is deliberate', () => {
  const steer = (degrees: number, previous: 'north' | 'northeast') => {
    const angle = (degrees * Math.PI) / 180
    return worldShifterDirection(30 * Math.sin(angle), -30 * Math.cos(angle), previous)
  }
  expect(steer(24, 'north')).toBe('north')
  expect(steer(30, 'north')).toBe('northeast')
  expect(steer(21, 'northeast')).toBe('northeast')
  expect(steer(15, 'northeast')).toBe('north')
})
