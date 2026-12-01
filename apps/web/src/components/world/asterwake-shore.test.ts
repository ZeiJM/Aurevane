import { expect, it } from 'vitest'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import type { WorldAtlasCell } from '@/world/types'
import { asterwakeOceanFringes, asterwakeShore } from './asterwake-shore'

function island(column: number, waterTiles?: string): WorldAtlasCell {
  return {
    id: `atlas:${column}:10`,
    name: 'Asterwake',
    coordinate: '',
    regionId: 'asterwake',
    column,
    row: 10,
    charted: true,
    waterTiles,
  }
}

it('joins the visual shoreline across the longitude seam and preserves water and dry tile centers', () => {
  const rows = [
    ...Array<string>(4).fill('~'.repeat(GRID_WIDTH)),
    ...Array<string>(GRID_HEIGHT - 4).fill('.'.repeat(GRID_WIDTH)),
  ]
  const west = island(127, rows.join(''))
  const east = island(0, rows.join(''))
  const charted = (column: number, row: number) =>
    [west, east].find((sector) => sector.column === column && sector.row === row)
  const sampleWest = asterwakeShore(127, 10, charted)!
  const sampleEast = asterwakeShore(0, 10, charted)!

  expect(sampleWest(GRID_WIDTH - 0.5, 3.5)).toBe(0)
  expect(sampleEast(0.5, 4.5)).toBe(1)
  const waterline = sampleEast(0, 4)
  expect(waterline).toBeGreaterThan(0.45)
  expect(waterline).toBeLessThan(0.55)
  expect(sampleWest(GRID_WIDTH, 4)).toBe(waterline)
})

it('treats an uncharted neighbor as ocean even when it carries dry tile data', () => {
  const cells = [island(5), { ...island(6), charted: false }]
  const sample = asterwakeShore(5, 10, (column, row) =>
    cells.find((sector) => sector.column === column && sector.row === row),
  )!

  expect(sample(GRID_WIDTH - 0.5, 4.5)).toBe(1)
  expect(sample(GRID_WIDTH, 4.5)).toBeLessThan(0.55)
})

it('continues the shallow fringe into otherwise empty offshore sectors', () => {
  const coast = island(5)
  const chart = new Map([['5:10', coast]])
  const lookup = (x: number, y: number) => chart.get(`${x}:${y}`)
  const ocean = asterwakeOceanFringes(chart)
  expect(ocean.has('5:10')).toBe(false)
  expect(ocean.get('5:11')?.waterTiles).toBe('~'.repeat(GRID_WIDTH * GRID_HEIGHT))
  const onshore = asterwakeShore(5, 10, lookup)!
  const offshore = asterwakeShore(5, 11, lookup)!
  expect(offshore(4, 0)).toBe(onshore(4, GRID_HEIGHT))
  expect(offshore(4, 0.25)).toBeGreaterThan(0)
  expect(offshore(4, 0.5)).toBe(0)
  expect(asterwakeShore(5, 12, lookup)).toBeUndefined()
})

it('blends mixed sea corners with neighboring fully dry Isola sectors', () => {
  const onshore = { ...island(4), regionId: 'hollow-coast' }
  const east = {
    ...island(5),
    regionId: 'hollow-coast',
    oceanTiles: Array.from({ length: GRID_WIDTH * GRID_HEIGHT }, (_, i) =>
      i % GRID_WIDTH < 2 && i >= GRID_WIDTH * 2 ? '.' : '~',
    ).join(''),
  }
  const lookup = (x: number, y: number) =>
    [onshore, east].find(({ column, row }) => column === x && row === y)
  const dry = asterwakeShore(4, 10, lookup, true)!
  const wet = asterwakeShore(5, 10, lookup, true)!
  expect(dry(GRID_WIDTH - 0.5, 1.5)).toBe(1)
  expect(wet(0.5, 1.5)).toBe(0)
  expect(dry(GRID_WIDTH, 1.5)).toBe(wet(0, 1.5))
  expect(dry(GRID_WIDTH, 2.5)).toBe(wet(0, 2.5))
  expect(wet(0, 1.5)).toBeLessThan(wet(0, 2.5))
})
