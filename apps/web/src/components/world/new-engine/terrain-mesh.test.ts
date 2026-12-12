import { expect, it } from 'vitest'
import type { WorldSectorView } from '@/world/types'
import { GRID_WIDTH } from '@/world/catalog'
import { ATLAS_COLUMNS } from '@/world/topology'
import { terrainChartAddress, travelGroundBatches, worldTerrainUnit } from './terrain-mesh'

function terrain(charted: boolean, cells: WorldSectorView['cells']) {
  const source = { id: 'sector', regionId: 'frostmere', charted, cells } as WorldSectorView
  return travelGroundBatches({ source, column: 0, row: 0, charted, sourceAt: () => undefined })
}

it('uses continuous world addresses across the public chart edge', () => {
  expect(terrainChartAddress(-1, 4, true)).toBe(`${ATLAS_COLUMNS - 1}:4`)
  expect(terrainChartAddress(ATLAS_COLUMNS, 4, true)).toBe('0:4')
  expect(terrainChartAddress(-1, 4, false)).toBe('-1:4')
})

it('only gives the renderer disclosed cells in a private scene', () => {
  const [bed, water, ground] = terrain(false, [
    { x: 2, y: 3, terrain: '.', walkable: true, safe: false },
  ])
  expect(bed!.positions).toHaveLength(0)
  expect(water!.positions).toHaveLength(0)
  expect(ground!.positions).toEqual(
    Float32Array.from([2, 3, 3, 3, 3, 4, 2, 3, 3, 4, 2, 4], (value) => value * worldTerrainUnit),
  )
})

it('batches water and its bed separately from the walkable island', () => {
  const [bed, water, ground] = terrain(false, [
    { x: 2, y: 3, terrain: 'i', walkable: false, safe: false },
    { x: 3, y: 3, terrain: '=', walkable: true, safe: false },
  ])
  expect(bed!.positions).toEqual(water!.positions)
  expect([...water!.kinds]).toEqual(Array(6).fill(3))
  expect([...bed!.kinds]).toEqual(Array(6).fill(4))
  expect([...ground!.kinds]).toEqual(Array(6).fill(6))
})

it('joins the same irregular shore at both sides of the public chart wrap', () => {
  const last = {
    id: 'last',
    charted: true,
    regionId: 'verdant-expanse',
    cells: [{ x: GRID_WIDTH - 1, y: 4, terrain: '.', walkable: true, safe: true }],
  } as WorldSectorView
  const first = {
    ...last,
    id: 'first',
    cells: [{ x: 0, y: 4, terrain: 'w', walkable: false, safe: true }],
  } as WorldSectorView
  const sourceAt = (column: number, row: number) =>
    row !== 4 ? undefined : column === ATLAS_COLUMNS ? first : column === -1 ? last : undefined
  const [, , land] = travelGroundBatches({
    source: last,
    column: ATLAS_COLUMNS - 1,
    row: 4,
    charted: true,
    sourceAt,
  })
  const [, water] = travelGroundBatches({
    source: first,
    column: 0,
    row: 4,
    charted: true,
    sourceAt,
  })
  const edge = (positions: Float32Array, border: number) =>
    [...positions].find(
      (value, i) =>
        i % 2 === 0 &&
        Math.abs(value - border) < 0.25 * worldTerrainUnit &&
        positions[i + 1] === 4.5 * worldTerrainUnit,
    )
  const landEdge = edge(land!.positions, GRID_WIDTH * worldTerrainUnit)
  const waterEdge = edge(water!.positions, 0)
  expect(landEdge).toBeDefined()
  expect(waterEdge).toBeDefined()
  expect(landEdge! - GRID_WIDTH * worldTerrainUnit).toBeCloseTo(waterEdge!, 4)
})
