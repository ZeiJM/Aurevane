import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import type { WorldBuilding, WorldSectorView } from '@/world/types'
import { projectMapPoint } from './map-projection'
import {
  townArchitectureArt,
  crownWallArt,
  crownWallSegments,
  TOWN_ARCHITECTURE_REGIONS,
} from './map-town-architecture'
const sector = (regionId: string): WorldSectorView => ({
  id: regionId,
  name: 'Town',
  coordinate: '',
  regionId,
  townId: regionId,
  art: null,
  east: 0,
  north: 0,
  charted: true,
  cells: [],
  exits: [],
  landmarks: [],
})
const building: WorldBuilding = { id: 'building', x: 1, y: 1, width: 4, height: 2, artIndex: 0 }
describe('regional architectural art registration', () => {
  it('aligns each cardinal civic building to its opaque ground contact', async () => {
    const file = new URL(
      '../../../public/media/art/world/runtime/anime/town-grand-architecture-v02.webp',
      import.meta.url,
    )
    const { data, info } = await sharp(file.pathname)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    expect([info.width, info.height]).toEqual([2048, 1024])
    for (const [regionIndex, region] of TOWN_ARCHITECTURE_REGIONS.entries()) {
      const art = townArchitectureArt(sector(region), { ...building, artIndex: 10 + regionIndex })!
      expect(art).toMatchObject({
        sheet: 'town-grand-architecture',
        index: regionIndex,
        columns: 4,
        rows: 2,
        anchorX: 0.5,
      })
      const left = (regionIndex % 4) * 512
      const top = Math.floor(regionIndex / 4) * 512
      let bottom = 0
      for (let y = 0; y < 512; y++)
        for (let x = 0; x < 512; x++)
          if (data[((top + y) * info.width + left + x) * 4 + 3]! >= 128) bottom = y
      expect(bottom).toBeGreaterThan(450)
      expect(art.anchorY).toBe((bottom + 1) / 512)
    }
  })
  it('mixes local and standard building forms deterministically in every region', () => {
    for (const region of TOWN_ARCHITECTURE_REGIONS) {
      const shapes = Array.from({ length: 20 }, (_, i) =>
        townArchitectureArt(sector(region), { ...building, id: `building:${i}` }),
      )
      expect(shapes.some((art) => art?.sheet === 'town-ordinary-architecture')).toBe(true)
      expect(shapes.some((art) => art === undefined)).toBe(true)
    }
  })
  it('never applies town architecture to private, warped, non-town, props or wall records', () => {
    const base = sector('aureth-crown')
    for (const changed of [
      { ...base, charted: false },
      { ...base, warpedTheme: 'haven' as const },
      { ...base, townId: undefined },
    ])
      expect(townArchitectureArt(changed, building)).toBeUndefined()
    expect(townArchitectureArt(base, { ...building, propIndex: 1 })).toBeUndefined()
    expect(townArchitectureArt(base, { ...building, artIndex: 9 })).toBeUndefined()
  })
  it('registers both Crown wall axes and leaves open gates as intentional separate sprites', () => {
    expect(crownWallArt({ ...building, artIndex: 9, wallFacing: 'east' })).toMatchObject({
      sheet: 'crown-wall-kit',
      index: 0,
      columns: 2,
      rows: 2,
    })
    expect(crownWallArt({ ...building, artIndex: 9, wallFacing: 'south' })).toMatchObject({
      sheet: 'crown-wall-kit',
      index: 1,
      columns: 2,
      rows: 2,
    })
    expect(crownWallArt(building)).toBeUndefined()
  })
  it('joins bounded wall pieces on measured base contacts along both true world axes', () => {
    const origin = { x: 0, y: 0 }
    for (const wallFacing of ['east', 'south'] as const) {
      const wall = {
        ...building,
        width: wallFacing === 'east' ? 1 : 13,
        height: wallFacing === 'east' ? 9 : 1,
        artIndex: 9,
        wallFacing,
      }
      const pieces = crownWallSegments(wall)
      expect(pieces.length).toBe(wallFacing === 'east' ? 3 : 5)
      expect(pieces.reduce((total, piece) => total + piece.length, 0)).toBeCloseTo(
        wallFacing === 'east' ? 9 : 13,
      )
      expect(pieces.every((piece) => piece.length <= 3)).toBe(true)
      let offset = 0
      for (const piece of pieces) {
        expect(piece.axis).toBe(wallFacing === 'east' ? 'y' : 'x')
        for (const i of [0, 1]) {
          const end = offset + (i === 1 ? piece.length : 0)
          const expected = projectMapPoint(
            {
              x: wall.x + (wallFacing === 'east' ? wall.width : end),
              y: wall.y + (wallFacing === 'east' ? end : wall.height),
            },
            origin,
            origin,
            1,
            0,
            0,
          )
          const endpoint = { x: piece.x, y: piece.y }
          endpoint[piece.axis] += (i === 1 ? 0.5 : -0.5) * piece.length
          const actual = projectMapPoint(endpoint, origin, origin, 1, 0, 0)
          expect(actual.x).toBeCloseTo(expected.x, 8)
          expect(actual.y).toBeCloseTo(expected.y, 8)
        }
        offset += piece.length
      }
    }
  })
})
