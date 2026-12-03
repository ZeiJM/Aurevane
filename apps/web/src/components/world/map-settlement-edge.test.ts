import { GRID_WIDTH } from '@/world/catalog'
import { ATLAS_COLUMNS } from '@/world/topology'
import type { WorldCell, WorldSectorView } from '@/world/types'
import { describe, expect, it, vi } from 'vitest'
import { buildPublicCoasts } from './map-coast'
import { buildSettlementGround, clipSettlementPaving } from './map-settlement-edge'

function cell(x: number, y: number, safe: boolean, terrain = '=', walkable = true): WorldCell {
  return { x, y, safe, terrain, walkable }
}

function sector(id: string, cells: WorldCell[], column?: number, townId?: string): WorldSectorView {
  return {
    id,
    name: id,
    regionId: 'frostmere',
    coordinate: id,
    charted: column !== undefined,
    atlasColumn: column,
    atlasRow: column === undefined ? undefined : 2,
    townId,
    east: 0,
    north: 0,
    art: null,
    cells,
    landmarks: [],
    exits: [],
  }
}

function builtTown(id: string, cells: WorldCell[], column = 1, buildingX = 3) {
  return {
    ...sector(id, cells, column, id),
    buildings: [{ id: 'house', x: buildingX, y: 3, width: 1, height: 1, artIndex: 0 }],
  }
}

describe('settlement ground edges', () => {
  it('does not index wilderness cells when no settlement surface can use them', () => {
    const cells = vi.fn(() => [cell(6, 4, false)])
    const wilderness = {
      ...sector('wild', [], 3),
      get cells() {
        return cells()
      },
    }
    expect(buildSettlementGround([wilderness])).toEqual({
      edges: new Map(),
      shoreRoads: new Map(),
      pavedCells: new Map(),
    })
    expect(cells).not.toHaveBeenCalled()
  })
  it('paves built-up dry yards and hamlet approaches while preserving gardens, shore and wilderness', () => {
    const town = builtTown('town', [
      cell(4, 3, true, '.'),
      cell(5, 3, true),
      cell(9, 3, true, '.'),
      cell(4, 4, true, 't'),
      cell(3, 4, true, '~', false),
    ])
    const hamlet = {
      ...sector('hamlet', [cell(6, 4, false), cell(6, 5, false, '.'), cell(0, 0, false, '.')], 2),
      landmarks: [{ id: 'hamlet', name: 'Northgate', kind: 'hamlet' as const, x: 6, y: 4 }],
    }
    const result = buildSettlementGround([town, hamlet])
    expect(result.pavedCells?.get('town')).toEqual(new Set(['5:3']))
    expect(result.pavedCells?.get('hamlet')).toEqual(new Set(['6:4', '6:5']))
    expect(buildSettlementGround([sector('wild', [cell(6, 4, false)], 3)]).pavedCells?.size).toBe(0)
  })
  it('paves dry road entrances close to buildings and leaves adjacent dirt and blocked ground alone', () => {
    const town = builtTown('town', [
      cell(5, 4, true),
      cell(6, 4, false),
      cell(5, 3, false, '.'),
      cell(4, 4, false, '#', false),
    ])
    const edges = buildSettlementGround([town]).edges.get('town')
    expect(edges?.map(({ x, y, side }) => [x, y, side])).toEqual([[5, 4, 1]])
  })

  it('keeps paving close to doorsteps and prevents yard stone from spreading across open ground', () => {
    const town = builtTown('town', [cell(4, 3, true, '.'), cell(5, 3, true, '.'), cell(6, 3, true)])
    expect(buildSettlementGround([town]).pavedCells.get('town')).toEqual(new Set(['4:3', '6:3']))
  })

  it('continues across the wrapped atlas seam only for dry roads leaving a built-up town', () => {
    const town = builtTown(
      'town',
      [cell(GRID_WIDTH - 1, 4, true)],
      ATLAS_COLUMNS - 1,
      GRID_WIDTH - 2,
    )
    const district = sector('district', [cell(0, 4, true)], 0, 'town')
    const wild = sector('wild', [cell(0, 4, false)], 0)
    const shore = sector('shore', [cell(0, 4, false), cell(1, 3, false, '~', false)], 0)

    expect(buildSettlementGround([town, district]).edges.get('town')).toBeUndefined()
    expect(
      buildSettlementGround([town, wild])
        .edges.get('town')
        ?.map(({ side }) => side),
    ).toEqual([1])
    expect(buildSettlementGround([town, shore]).edges.get('town')).toBeUndefined()
    const sharedBank = { ...shore, cells: [...shore.cells, cell(0, 3, false, '~', false)] }
    expect(buildSettlementGround([town, sharedBank]).shoreRoads.get('town')).toEqual(
      new Set([`${GRID_WIDTH - 1}:4`]),
    )
  })

  it('keeps stone off inland shores and exposed coastlines even on a town road', () => {
    const town = builtTown('town', [cell(5, 4, true), cell(6, 4, false)])
    const lake = { ...town, cells: [...town.cells, cell(6, 3, false, '~', false)] }
    expect(buildSettlementGround([lake]).edges.get('town')).toBeUndefined()

    const coastal = builtTown('town', [cell(5, 0, true), cell(6, 0, false)], 1, 5)
    const coasts = buildPublicCoasts({ sectors: [coastal], atlas: [] })
    const ground = buildSettlementGround([coastal], coasts)
    expect(ground.edges.get('town')).toBeUndefined()
    expect(ground.shoreRoads.get('town')).toEqual(new Set(['5:0', '6:0']))
  })

  it('leaves distant town edges, expedition landings and ferry decks unpaved', () => {
    const ground = [cell(9, 3, true, 's'), cell(9, 2, false)]
    const town = builtTown('distant-town', ground)
    const landing = sector('uncharted-landing', ground)
    const ferry = sector('ferry:test', ground)
    const camp = sector('camp', ground, 2)
    expect(buildSettlementGround([town, landing, ferry, camp]).edges.size).toBe(0)
  })
})

it('rounds exposed stone paths while keeping their joining tile edges straight', () => {
  const drawing = {
    translate: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    closePath: vi.fn(),
    clip: vi.fn(),
  }
  const context = drawing as unknown as CanvasRenderingContext2D
  clipSettlementPaving(context, 40, 3, 4, () => true, 0)
  expect(drawing.clip).not.toHaveBeenCalled()
  clipSettlementPaving(context, 40, 3, 4, (x, y) => x === 4 && y === 4, 0)
  expect(drawing.bezierCurveTo.mock.calls.length).toBeGreaterThan(3)
  expect(drawing.lineTo).toHaveBeenCalledWith(40, 40)
  expect(drawing.clip).toHaveBeenCalledOnce()
})
