import { describe, expect, it } from 'vitest'
import type { WorldSectorView } from '@/world/types'
import { worldHeaderScenery } from './world-header-scenery'

const sector = (overrides: Partial<WorldSectorView> = {}): WorldSectorView => ({
  id: 'sector:178',
  name: 'Asterwake',
  coordinate: '178',
  regionId: 'verdant-expanse',
  art: null,
  east: 0,
  north: 0,
  charted: true,
  cells: [],
  exits: [],
  landmarks: [],
  ...overrides,
})

describe('world header scenery', () => {
  it('uses the atlas panorama for the global map', () => {
    expect(worldHeaderScenery('global', sector(), 'sector:178')).toEqual({
      scene: 'atlas',
      place: 'atlas',
    })
  })

  it('uses open-water art during an active ferry passage', () => {
    expect(
      worldHeaderScenery(
        'local',
        sector({ id: 'ferry:asterwake-outbound:1800000000000' }),
        'ferry:asterwake-outbound:1800000000000',
      ),
    ).toEqual({ scene: 'sea', place: 'passage' })
  })

  it('uses Uncharted art for warped private terrain', () => {
    expect(
      worldHeaderScenery(
        'local',
        sector({ id: 'void:ashen:4:7', warpedTheme: 'ashen' }),
        'void:ashen:4:7',
      ),
    ).toEqual({ scene: 'uncharted', place: 'uncharted' })
  })

  it.each([
    sector({ townId: 'asterwake' }),
    sector({ buildings: [{ id: 'inn', x: 3, y: 2, width: 2, height: 2, artIndex: 0 }] }),
    sector({ settlementOutskirtsOf: 'asterwake' }),
  ])('recognizes built locations as settlements', (current) => {
    expect(worldHeaderScenery('local', current, current.id)).toEqual({
      scene: 'verdant-expanse',
      place: 'settlement',
    })
  })

  it('keeps the current region panorama in the open world', () => {
    expect(worldHeaderScenery('local', sector({ regionId: 'frostmere' }), 'sector:178')).toEqual({
      scene: 'frostmere',
      place: 'wilds',
    })
  })
})
