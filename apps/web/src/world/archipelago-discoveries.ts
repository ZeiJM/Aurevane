import { ARCHIPELAGO_LANDMARK_ADDRESSES, archipelagoTile } from './archipelago-geography'
import {
  GRAND_DISCOVERY_SITES,
  VIGIL_ARCHIPELAGO,
  type GrandDiscoveryId,
  type GrandDiscoverySite,
} from './discovery-sites'

const addresses = {
  'remote-fortress': [96, 42],
  'abandoned-town': [71, 54],
  'elemental-valley': ARCHIPELAGO_LANDMARK_ADDRESSES['The Shadows’ Vigil'],
  'remote-colosseum': ARCHIPELAGO_LANDMARK_ADDRESSES['The Thousand Steps'],
} as const satisfies Record<GrandDiscoveryId, readonly [number, number]>

/** Keep each original art footprint and feature identity at its authored new address. */
export const archipelagoDiscoveries: readonly GrandDiscoverySite[] = GRAND_DISCOVERY_SITES.map(
  (site) => {
    const address = addresses[site.id]
    const anchor = site.id === 'elemental-valley' ? VIGIL_ARCHIPELAGO : archipelagoTile(address)
    return {
      ...site,
      sectorId: `atlas:${address[0]}:${address[1]}`,
      left: anchor.x - Math.floor(site.width / 2),
      top: anchor.y - Math.floor('basinY' in site ? site.basinY : site.height / 2),
    }
  },
)
