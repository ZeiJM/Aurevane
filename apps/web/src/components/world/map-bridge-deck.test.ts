import { expect, it } from 'vitest'
import { bridgeDeckContains, type BridgeDeck } from './map-bridge-deck'

it.each(['footbridge', 'timber', 'stone', 'causeway'] as const)(
  'keeps the canonical lanes connected bank to bank on the %s',
  (profile) => {
    for (const along of ['x', 'y'] as const) {
      const deck: BridgeDeck = {
        point: { x: 10.5, y: 20.5 },
        along,
        span: 6,
        profile,
        left: 1.5,
        right: 0.5,
      }
      const across = along === 'x' ? 'y' : 'x'
      for (let step = 0; step <= 48; step++) {
        for (const offset of [-1, 0, 0.4]) {
          const ground = { ...deck.point }
          ground[along] += step / 8 - 3
          ground[across] += offset
          expect(bridgeDeckContains(deck, ground)).toBe(true)
        }
      }
      expect(bridgeDeckContains(deck, { ...deck.point, [across]: deck.point[across] + 1 })).toBe(
        false,
      )
    }
  },
)
