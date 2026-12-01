import { expect, it } from 'vitest'
import {
  FERRY_ROW_SCALE,
  mapWalkFacing,
  projectMapPoint,
  unprojectMapPoint,
} from './map-projection'
it('round-trips the painted perspective after camera movement, dragging and zoom', () => {
  for (const tile of [33.6, 64, 89.6])
    for (const point of [
      { x: 442.5, y: 130.5 },
      { x: 469, y: 129 },
      { x: 428, y: 144 },
    ]) {
      const camera = { x: 449, y: 131 },
        pan = { x: 3, y: -2 },
        screen = projectMapPoint(point, camera, pan, tile, 1000, 700)
      const restored = unprojectMapPoint(screen, camera, pan, tile, 1000, 700)
      expect(restored.x).toBeCloseTo(point.x, 9)
      expect(restored.y).toBeCloseTo(point.y, 9)
    }
})

it.each([
  [1, 0, 'east'],
  [0, 1, 'south'],
  [-1, 0, 'west'],
  [0, -1, 'north'],
] as const)('projects a (%s, %s) step straight %s on land and aboard ferries', (dx, dy, facing) => {
  const camera = { x: 416.5, y: 220.5 }
  const origin = { x: 0, y: 0 }
  const target = { x: camera.x + dx, y: camera.y + dy }
  for (const rowScale of [1, FERRY_ROW_SCALE]) {
    const point = projectMapPoint(target, camera, origin, 64, 900, 600, rowScale)
    if (dx) {
      expect(point.y).toBe(300)
      expect(Math.sign(point.x - 450)).toBe(dx)
    } else {
      expect(point.x).toBe(450)
      expect(Math.sign(point.y - 300)).toBe(dy)
    }
    expect(unprojectMapPoint(point, camera, origin, 64, 900, 600, rowScale)).toEqual(target)
  }
  expect(mapWalkFacing(dx, dy)).toBe(facing)
})
