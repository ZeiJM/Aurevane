// The paintings, collision, Atlas marker and river all share the same survey points.
export const SHADOWS_VIGIL_SCALE = 0.6
const valleyWidth = 60 * SHADOWS_VIGIL_SCALE
const valleyHeight = 40 * SHADOWS_VIGIL_SCALE
const valleyBasin = Math.round(29 * SHADOWS_VIGIL_SCALE)
export const VIGIL_MAINLAND = { x: 929, y: 238, sectorId: 'atlas:70:26' }
export const VIGIL_ARCHIPELAGO = { x: 890, y: 283, sectorId: 'atlas:67:31' }

// Relative to the basin. The stream meets the painted spillway at (+2,-28)
// and joins its right-hand outlet near (+7,+9). Width varies with altitude.
const vigilRiver = [
  [-47, -5, 0.9],
  [-44, -5, 4.8],
  [-39, -1, 3.2],
  [-34, 2, 2.5],
  [-28, 2, 2.4],
  [-19, 0, 2.8],
  [-10, -2, 3.7],
  [-4, -1, 6.6],
  [1, 0, 8.4],
  [6, 5, 5.0],
  [10, 7, 2.5],
  [14, 8, 2.5],
  [20, 10, 3.3],
] as const
const vigilMainlandBends = [
  ...vigilRiver,
  [28, 7, 3.5],
  [36, 2, 2.5],
  [42, 0, 2],
  [44, 0, 1],
] as const
const vigilArchipelagoBends = [...vigilRiver, [24, 9, 2.6], [28, 5, 2.4], [33, 2, 2]] as const

export function vigilRiverReach(worldY: number, archipelago = false) {
  const site = archipelago ? VIGIL_ARCHIPELAGO : VIGIL_MAINLAND
  const bends = archipelago ? vigilArchipelagoBends : vigilMainlandBends
  const y = worldY - site.y
  if (y < bends[0][0] || y > bends[bends.length - 1]![0]) return
  const next = bends.findIndex(([level]) => level >= y)
  const [from, start, narrow] = bends[Math.max(0, next - 1)]!
  const [to, end, wide] = bends[next]!
  const t = from === to ? 0 : (y - from) / (to - from)
  const center = site.x + start + (end - start) * t + 0.35 * Math.sin(y * 0.31)
  return { center, radius: narrow + (wide - narrow) * t }
}

const valleyWater = Array.from({ length: valleyHeight }, (_, y) =>
  Array.from({ length: valleyWidth }, (_, x) => {
    const { center, radius } = vigilRiverReach(VIGIL_MAINLAND.y - valleyBasin + y)!
    return Math.abs(VIGIL_MAINLAND.x - valleyWidth / 2 + x - center) < radius ? [{ x, y }] : []
  }).flat(),
).flat()

/** Roads outside the falls cross over the existing channel as raised decks. */
export function vigilRiverDeck(worldY: number, archipelago = false) {
  const distance = worldY - (archipelago ? VIGIL_ARCHIPELAGO.y : VIGIL_MAINLAND.y)
  return distance === -36 || distance === 18
}
/** Public mainland art footprints. No interaction, reward or private geography is authored here. */
export const GRAND_DISCOVERY_SITES = [
  { id: 'remote-fortress', left: 1028, top: 262, width: 10, height: 6, regionId: 'umbral-march' },
  { id: 'abandoned-town', left: 872, top: 334, width: 12, height: 6, regionId: 'hollow-coast' },
  {
    id: 'elemental-valley',
    name: 'The Shadows’ Vigil',
    sectorId: VIGIL_MAINLAND.sectorId,
    left: VIGIL_MAINLAND.x - valleyWidth / 2,
    top: VIGIL_MAINLAND.y - valleyBasin,
    width: valleyWidth,
    height: valleyHeight,
    basinY: valleyBasin,
    regionId: 'verdant-expanse',
    water: valleyWater,
    deepWater: [] as { x: number; y: number }[],
  },
  {
    id: 'remote-colosseum',
    name: 'The Thousand Steps',
    sectorId: 'atlas:44:37',
    left: 560,
    top: 316,
    width: 48,
    height: 36,
    regionId: 'glasswind-desert',
  },
] as const
export type GrandDiscoveryId = (typeof GRAND_DISCOVERY_SITES)[number]['id']

export type GrandDiscoverySite = {
  id: GrandDiscoveryId
  left: number
  top: number
  width: number
  height: number
  regionId: string
  name?: string
  sectorId?: string
  basinY?: number
  water?: readonly { x: number; y: number }[]
  deepWater?: readonly { x: number; y: number }[]
}

export function grandDiscoverySectorName(sectorId: string) {
  const site = GRAND_DISCOVERY_SITES.find(
    (site) => 'sectorId' in site && site.sectorId === sectorId,
  )
  return site && 'name' in site ? site.name : undefined
}

export const REMOTE_GRAND_CROSSING = {
  sectorId: 'atlas:71:32',
  landmarkId: 'atlas:71:32:grand-crossing',
  column: 71,
  row: 32,
  x: 6,
  y: 4,
} as const

export const OFFSHORE_DISCOVERY = {
  mainlandSectorId: 'atlas:103:29',
  bridgeSectorId: 'atlas:102:29',
  bridgeLandmarkId: 'atlas:102:29:bridge',
  islandSectorId: 'atlas:101:29',
  towerLandmarkId: 'atlas:101:29:tower',
  row: 29,
} as const

/** The sea channel opens onto the ocean on either side of the deck. */
export const OFFSHORE_SECTORS = [
  {
    id: OFFSHORE_DISCOVERY.bridgeSectorId,
    column: 102,
    name: 'The Farwater Span',
    rows: [
      '~~~~~~~~~~~~~',
      '~~~~~~~~~~~~~',
      '.~~~~~~~~~~~~',
      '..~~~~~~~~~..',
      '..=======....',
      '..~~~~~~~....',
      '.~~~~~~~~~~..',
      '~~~~~~~~~~~~.',
      '~~~~~~~~~~~~~',
    ],
    landmark: { id: OFFSHORE_DISCOVERY.bridgeLandmarkId, x: 5, y: 4, kind: 'bridge' },
  },
  {
    id: OFFSHORE_DISCOVERY.islandSectorId,
    column: 101,
    name: 'Lanternward Isle',
    rows: [
      '~~~~~~~~~~~~~',
      '~~~~....~~~~~',
      '~~..t.....~~~',
      '~............',
      '~...........=',
      '~............',
      '~~...t...t...',
      '~~~~......~~~',
      '~~~~~~~~~~~~~',
    ],
    landmark: { id: OFFSHORE_DISCOVERY.towerLandmarkId, x: 6, y: 4, kind: 'watchtower' },
  },
] as const
/** A narrow three-sector watercourse widens naturally beneath the grand central avenue. */
export function remoteCrossingWaterAt(column: number, row: number, x: number, y: number) {
  if (column !== REMOTE_GRAND_CROSSING.column || row < 31 || row > 33 || y === 4) return false
  if ((row === 31 && y === 0) || (row === 33 && y === 8)) return false
  const centre = 6 + (row === 32 ? 0.1 : 0.3) * Math.sin((row * 9 + y) * 0.45)
  const width = row === 32 ? 0.75 + 2.2 * Math.exp(-(((y - 4) / 2.4) ** 2)) : 0.75
  return Math.abs(x - centre) < width
}
