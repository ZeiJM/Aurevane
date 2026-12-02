import { expect, it, vi } from 'vitest'
import { PUBLIC_FERRY_TERMINALS } from '@/world/ferry'
import { VOID_REALMS } from '@/world/void-realms'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { atlasSectors } from '@/world/atlas'
import { wrapAtlasColumn } from '@/world/topology'
import { resolveSector } from '@/server/world/world-content'
import { worldFerryDock } from '@/server/world/world-ferry'
import { voidRealmFerryDock } from '@/server/world/void-realms'
import {
  ferryMooringApproach,
  ferryPierPlacement,
  ferryPierScreenBounds,
  keepFerryHullClear,
} from './map-ferry-pier'
import { isWaterTerrain } from './map-water'

vi.mock('server-only', () => ({}))

const ids = [
  ...PUBLIC_FERRY_TERMINALS.map(({ dock }) => dock.sectorId),
  ...VOID_REALMS.map(({ id }) => voidRealmFerryDock(id).sectorId),
]

it.each(ids)('places the whole pier over water from the shore in %s', (sectorId) => {
  const position = worldFerryDock(sectorId)!
  const sector = resolveSector(sectorId)!
  const { shoreSide, x, y } = position
  const offsetX = (sector.atlasColumn ?? sector.sceneColumn!) * GRID_WIDTH
  const offsetY = (sector.atlasRow ?? sector.sceneRow!) * GRID_HEIGHT
  const atlas = new Map(
    atlasSectors().map((entry) => [`${entry.atlasColumn}:${entry.atlasRow}`, entry]),
  )
  const waterAt = ({ x, y }: { x: number; y: number }) => {
    const column = Math.floor(x / GRID_WIDTH)
    const row = Math.floor(y / GRID_HEIGHT)
    const cellX = Math.floor(x - column * GRID_WIDTH)
    const cellY = Math.floor(y - row * GRID_HEIGHT)
    const neighbor = sector.charted
      ? atlas.get(`${wrapAtlasColumn(column)}:${row}`)
      : resolveSector(sector.id.split(':').slice(0, 2).join(':') + `:${column}:${row}`)
    return neighbor ? isWaterTerrain(neighbor.rows[cellY]?.[cellX]) : sector.charted
  }
  const pier = ferryPierPlacement(
    { x: offsetX + x + 0.5, y: offsetY + y + 0.5 },
    shoreSide,
    waterAt,
  )
  expect(pier).not.toBeNull()
  const { from, normal, cross, length, mooring } = pier!
  // Only the lip meets land. Even the outer corners and piles stay over water.
  for (let along = 0.1; along <= length; along += 0.1)
    for (const side of [-0.39, 0.39])
      expect(
        waterAt({
          x: from.x + normal.x * along + cross.x * side,
          y: from.y + normal.y * along + cross.y * side,
        }),
      ).toBe(true)
  expect(waterAt(mooring)).toBe(true)
})

it('does not draw a pier or mooring through dry or withheld terrain', () => {
  expect(ferryPierPlacement({ x: 3.5, y: 6.5 }, 'west', () => false)).toBeNull()
  const pier = ferryPierPlacement({ x: 3.5, y: 6.5 }, 'west', ({ x }) => Math.floor(x) === 2)
  expect(pier?.to.x).toBeGreaterThan(2)
})

it.each(['north', 'east', 'south', 'west'] as const)(
  'keeps the full docked hull clear of a %s-facing jetty',
  (side) => {
    const tile = 64
    const project = ({ x, y }: { x: number; y: number }) => ({
      x: x * tile * 0.96,
      y: y * tile * 0.82,
    })
    const pier = ferryPierPlacement({ x: 8.5, y: 8.5 }, side, () => true)!
    const bounds = ferryPierScreenBounds(pier, project, tile)
    const width = tile * 5.3
    const height = width * (2 / 3)
    const gap = tile * 0.1
    const { x, y } = keepFerryHullClear(
      project(pier.mooring),
      width,
      height,
      [{ bounds, side: pier.mooringSide }],
      gap,
    )
    expect(
      x + width <= bounds.left - gap + 1e-7 ||
        x >= bounds.right + gap - 1e-7 ||
        y + height <= bounds.top - gap + 1e-7 ||
        y >= bounds.bottom + gap - 1e-7,
    ).toBe(true)
  },
)

it('keeps a west-coast ferry beside the outer pier while departing from its shoreline route tile', () => {
  const dock = { x: 8.5, y: 8.5 }
  const pier = ferryPierPlacement(dock, 'west', ({ x }) => x < 8)!
  const berths = [{ dock, pier }]
  const gap = 0.1
  const width = 3.5
  const height = 2.25
  const project = (point: typeof dock) => point
  const bounds = ferryPierScreenBounds(pier, project, 1)
  const point = ferryMooringApproach({ x: 7.5, y: 8.5 }, berths)
  expect(point).toEqual(pier.mooring)
  const hull = keepFerryHullClear(point, width, height, [{ bounds, side: pier.mooringSide }], gap)
  expect(hull.x + width + gap).toBeLessThan(8)
  expect(hull.y + height + gap).toBeLessThanOrEqual(bounds.top + 1e-7)
  const atSea = { x: 3.5, y: 8.5 }
  expect(ferryMooringApproach(atSea, berths)).toBe(atSea)
})
