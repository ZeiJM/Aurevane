import type { WorldSectorView } from '@/world/types'

export type WorldHeaderPlace = 'atlas' | 'passage' | 'uncharted' | 'settlement' | 'wilds'

type HeaderSector = Pick<
  WorldSectorView,
  'id' | 'regionId' | 'townId' | 'settlementOutskirtsOf' | 'warpedTheme' | 'buildings'
>

/** Presentation-only classification. It never widens chart, travel, or discovery authority. */
export function worldHeaderScenery(
  mode: 'local' | 'global',
  sector: HeaderSector,
  positionSectorId: string,
): { scene: string; place: WorldHeaderPlace } {
  if (mode === 'global') return { scene: 'atlas', place: 'atlas' }
  if (positionSectorId.startsWith('ferry:') || sector.id.startsWith('ferry:'))
    return { scene: 'sea', place: 'passage' }
  if (sector.warpedTheme) return { scene: 'uncharted', place: 'uncharted' }
  if (sector.townId || sector.settlementOutskirtsOf || sector.buildings?.length)
    return { scene: sector.regionId, place: 'settlement' }
  return { scene: sector.regionId, place: 'wilds' }
}
