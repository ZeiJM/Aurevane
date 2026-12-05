import { expect, it, vi } from 'vitest'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import type { WorldAtlasCell } from '@/world/types'
import { asterwakeOceanFringes, asterwakeShore, paintIslandSurf } from './asterwake-shore'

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
  expect(waterline).toBeGreaterThan(0.25)
  expect(waterline).toBeLessThan(0.75)
  expect(sampleWest(GRID_WIDTH, 4)).toBe(waterline)
})

it('treats an uncharted neighbor as ocean even when it carries dry tile data', () => {
  const cells = [island(5), { ...island(6), charted: false }]
  const sample = asterwakeShore(5, 10, (column, row) =>
    cells.find((sector) => sector.column === column && sector.row === row),
  )!

  expect(sample(GRID_WIDTH - 0.5, 4.5)).toBe(1)
  expect(sample(GRID_WIDTH + 0.5, 4.5)).toBe(0)
})

it('varies long straight beaches and bounds the breaking surf to the visible wet cells', () => {
  const cells = Array.from({ length: GRID_HEIGHT }, (_, y) =>
    (y < 4 ? '~' : '.').repeat(GRID_WIDTH),
  ).join('')
  const coast = island(5, cells)
  const sample = asterwakeShore(5, 10, (x, y) => (x === 5 && y === 10 ? coast : undefined))!
  const waterline = Array.from({ length: GRID_WIDTH - 2 }, (_, x) => sample(x + 1.5, 4))
  expect(Math.max(...waterline) - Math.min(...waterline)).toBeGreaterThan(0.18)
  const context = {
    save: vi.fn(),
    restore: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    stroke: vi.fn(),
  }
  const paint = (budget: number, onScreen: (x: number, y: number) => boolean) =>
    paintIslandSurf(
      context as unknown as CanvasRenderingContext2D,
      sample,
      64,
      3000,
      0,
      0,
      0.03,
      budget,
      onScreen,
    )
  expect(paint(2, () => false)).toBe(0)
  expect(paint(2, (x, y) => x > 1 && x < GRID_WIDTH - 1 && y === 3.5)).toBe(2)
  expect(context.stroke).toHaveBeenCalledTimes(2)
  for (const [, y] of context.moveTo.mock.calls) expect(y).toBeLessThan(4.3 * 64)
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

it('rounds a mainland headland on both sides of the sector seam without draining an inland pond', () => {
  const land = { ...island(25), regionId: 'verdant-expanse' }
  const pond = { ...land, waterTiles: '.'.repeat(58) + '~' + '.'.repeat(58) }
  const lookup = (column: number, row: number) => (column === 25 && row === 10 ? pond : undefined)
  const north = asterwakeShore(25, 10, lookup)
  const offshore = asterwakeShore(25, 9, lookup)

  expect(north).toBeDefined()
  expect(offshore).toBeDefined()
  expect(north!(6.5, 4.5)).toBe(1)
  expect(north!(0, 0)).toBeLessThan(north!(6.5, 0))
  expect(north!(6.5, 0)).toBeCloseTo(offshore!(6.5, GRID_HEIGHT), 12)
  expect(offshore!(6.5, GRID_HEIGHT - 0.75)).toBeGreaterThan(0)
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

it('keeps a long Isola coast varied and continuous across adjacent chunks', () => {
  const mask = Array.from({ length: GRID_HEIGHT }, (_, y) =>
    (y < 4 ? '~' : '.').repeat(GRID_WIDTH),
  ).join('')
  const west = { ...island(30), regionId: 'hollow-coast', oceanTiles: mask }
  const east = { ...west, id: 'atlas:31:10', column: 31 }
  const lookup = (column: number, row: number) =>
    [west, east].find((sector) => sector.column === column && sector.row === row)
  const left = asterwakeShore(west.column, west.row, lookup, true)!
  const right = asterwakeShore(east.column, east.row, lookup, true)!
  const waterline = Array.from({ length: 2 * GRID_WIDTH }, (_, x) =>
    x < GRID_WIDTH ? left(x + 0.5, 4) : right(x - GRID_WIDTH + 0.5, 4),
  )
  expect(Math.max(...waterline) - Math.min(...waterline)).toBeGreaterThan(0.34)
  for (const y of [3.5, 3.8, 4, 4.25, 4.5]) {
    expect(left(GRID_WIDTH, y)).toBeCloseTo(right(0, y), 10)
  }
  expect(right(4.5, 3.5)).toBe(0)
  expect(right(4.5, 4.5)).toBe(1)
})
