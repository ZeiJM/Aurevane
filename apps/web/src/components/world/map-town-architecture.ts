import { hashString } from '@/world/terrain-gen'
import type { WorldBuilding, WorldSectorView } from '@/world/types'
import { townArchitecturePivots } from './map-town-architecture-pivots'

export const TOWN_ARCHITECTURE_REGIONS = [
  'verdant-expanse',
  'aureth-crown',
  'frostmere',
  'hollow-coast',
  'glasswind-desert',
  'emberreach',
  'starfall-highlands',
  'umbral-march',
] as const
// Contact rows measured from the opaque pixels of each 512px atlas cell.
const civicFloorRows = [479, 481, 467, 461, 466, 465, 476, 459]
const dwellingFloorRows = [461, 463, 451, 455, 480, 480, 452, 452]
export interface TownArchitectureArt {
  sheet: 'town-grand-architecture' | 'town-ordinary-architecture'
  index: number
  columns: 4
  rows: 2
  anchorX: number
  anchorY: number
  aspect: 1
}
/** Civic buildings establish the regional silhouette. Homes mix local and standard forms. */
export function townArchitectureArt(
  sector: WorldSectorView,
  building: WorldBuilding,
): TownArchitectureArt | undefined {
  if (
    !sector.charted ||
    sector.warpedTheme ||
    !sector.townId ||
    building.propIndex !== undefined ||
    building.artIndex === 9
  )
    return
  const index = TOWN_ARCHITECTURE_REGIONS.findIndex((region) => region === sector.regionId)
  if (index < 0) return
  const grand = building.artIndex >= 10 && building.artIndex < 18
  if (grand && building.artIndex !== index + 10) return
  if (!grand && hashString(`${building.id}:construction`) % 3 === 0) return
  const sheet = grand ? 'town-grand-architecture' : 'town-ordinary-architecture'
  return {
    sheet,
    index,
    columns: 4,
    rows: 2,
    aspect: 1,
    anchorX: 0.5,
    anchorY: (grand ? civicFloorRows : dwellingFloorRows)[index]! / 512,
  }
}
/** Wall variants retain their authored material for the two ground axes. */
export function crownWallArt(building: WorldBuilding) {
  if (building.artIndex !== 9 || !building.wallFacing) return
  const index = building.wallFacing === 'east' ? 0 : 1
  return {
    sheet: 'crown-wall-kit' as const,
    index,
    columns: 2 as const,
    rows: 2 as const,
    aspect: 1 as const,
    ...townArchitecturePivots['crown-wall-kit'][index],
  }
}

/** Balanced short runs keep wall height consistent and all masonry base endpoints joined. */
export function crownWallSegments(building: WorldBuilding) {
  const art = crownWallArt(building)
  if (!art) return []
  const east = building.wallFacing === 'east'
  const run = east ? building.height : building.width
  if (!Number.isFinite(run) || run <= 0 || run > 13) return []
  const count = Math.ceil(run / 3),
    length = run / count
  return Array.from({ length: count }, (_, index) => ({
    x: building.x + (east ? building.width : (index + 0.5) * length),
    y: building.y + (east ? (index + 0.5) * length : building.height),
    axis: east ? ('y' as const) : ('x' as const),
    length,
  }))
}
