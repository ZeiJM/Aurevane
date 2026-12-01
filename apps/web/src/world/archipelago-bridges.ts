import { archipelagoIslandAt, type ArchipelagoTile } from './archipelago-geography'

export const ARCHIPELAGO_BRIDGES = [
  {
    id: 'wisteria-span',
    name: 'The Wisteria Span',
    islands: ['starfall', 'heartlands'],
    start: { x: 541, y: 217 },
    end: { x: 541, y: 281 },
    ferryService: 'starfall-to-frostmere',
    underpass: { x: 541, y: 248 },
    art: '/media/art/world/archipelago/wisteria-span-v01.webp',
  },
  {
    id: 'sandglass-span',
    name: 'The Sandglass Span',
    islands: ['glasswind', 'hollow'],
    start: { x: 497, y: 455 },
    end: { x: 701, y: 455 },
    ferryService: 'verdant-to-hollow',
    underpass: { x: 599, y: 455 },
    art: '/media/art/world/archipelago/moontide-crossing-v01.webp',
  },
  {
    id: 'moontide-crossing',
    name: 'The Moontide Crossing',
    islands: ['hollow', 'umbral'],
    start: { x: 1055, y: 403 },
    end: { x: 1160, y: 403 },
    ferryService: 'hollow-to-umbral',
    underpass: { x: 1108, y: 403 },
    art: '/media/art/world/archipelago/moontide-crossing-v01.webp',
  },
] as const

type SeaBridge = (typeof ARCHIPELAGO_BRIDGES)[number]
const minimumAbutmentClearance = 12
const channelApproach = 6

/** Lead ferries straight through the middle of the arch at water level. */
export function archipelagoFerryUnderpass(bridge: SeaBridge): readonly ArchipelagoTile[] {
  const { x, y } = bridge.underpass
  return bridge.start.x === bridge.end.x
    ? [
        { x: x - channelApproach, y },
        { x, y },
        { x: x + channelApproach, y },
      ]
    : [
        { x, y: y - channelApproach },
        { x, y },
        { x, y: y + channelApproach },
      ]
}

/**
 * The walking deck is raised above the water mask. Only the end abutments
 * touch land, with a single continuous water opening through the channel.
 */
export function buildArchipelagoBridges(land: Uint8Array) {
  return ARCHIPELAGO_BRIDGES.map((bridge) => {
    const { start, end, islands } = bridge
    const dx = Math.sign(end.x - start.x)
    const dy = Math.sign(end.y - start.y)
    const span = Math.abs(end.x - start.x) + Math.abs(end.y - start.y)
    const deck = Array.from({ length: span + 1 }, (_, step) => ({
      x: start.x + step * dx,
      y: start.y + step * dy,
    }))
    const surfaces = deck.map((tile) => archipelagoIslandAt(land, tile))
    const firstWater = surfaces.indexOf(undefined)
    const lastWater = surfaces.lastIndexOf(undefined)
    const underpassIndex = deck.findIndex(
      ({ x, y }) => x === bridge.underpass.x && y === bridge.underpass.y,
    )
    if (
      surfaces[0] !== islands[0] ||
      surfaces.at(-1) !== islands[1] ||
      firstWater < 1 ||
      lastWater >= deck.length - 1 ||
      surfaces.slice(firstWater, lastWater + 1).some(Boolean) ||
      underpassIndex - firstWater < minimumAbutmentClearance ||
      lastWater - underpassIndex < minimumAbutmentClearance
    )
      throw new Error(`Bridge ${bridge.name} has no clear central sailing channel`)
    return { ...bridge, deck, waterSpan: lastWater - firstWater + 1 }
  })
}
