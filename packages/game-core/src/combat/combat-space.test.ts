import { describe, expect, it } from 'vitest'
import {
  combatDirectionBetween,
  combatDirections,
  combatNeighbors,
  combatStep,
  combatTileDistance,
  hexSightBetween,
} from './combat-space'

const hex = 'hex-odd-q' as const

describe('flat-top battle geometry', () => {
  it.each([
    { x: 2, y: 3 },
    { x: 3, y: 3 },
  ])('has six reciprocal cost-one neighbors from $x,$y', (position) => {
    const neighbors = combatNeighbors(position, hex)
    expect(new Set(neighbors.map(({ x, y }) => `${x},${y}`)).size).toBe(6)
    for (const next of neighbors) {
      expect(combatTileDistance(position, next, hex)).toBe(1)
      expect(combatNeighbors(next, hex)).toContainEqual(position)
    }
  })

  it('round-trips all six line bearings over alternating columns', () => {
    const origin = { x: 6, y: 4 }
    for (const direction of combatDirections(hex)) {
      const target = combatStep(origin, direction, 3, hex)!
      expect(combatDirectionBetween(origin, target, hex)).toBe(direction)
      expect(hexSightBetween(origin, target)).toEqual([
        combatStep(origin, direction, 1, hex),
        combatStep(origin, direction, 2, hex),
      ])
    }
    expect(hexSightBetween(origin, { x: 9, y: 5 })).toEqual(
      hexSightBetween({ x: 9, y: 5 }, origin).reverse(),
    )
  })

  it('keeps the old square distance and four legal line commands', () => {
    const origin = { x: 2, y: 1 },
      diagonal = { x: 3, y: 0 }
    expect(combatTileDistance(origin, diagonal)).toBe(2)
    expect(combatTileDistance(origin, diagonal, hex)).toBe(1)
    expect(combatDirections()).toEqual(['north', 'east', 'south', 'west'])
    expect(combatDirectionBetween(origin, diagonal)).toBeUndefined()
    expect(combatStep(origin, 'north-east', 1)).toBeUndefined()
  })
})
