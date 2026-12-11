import animeAssets from './map-anime-assets.json'
import fleet from '@/world/ferry-fleet.json'

const base = '/media/art/world/runtime/'

export const regionalGround: Readonly<Partial<Record<string, number>>> = {
  'aureth-crown': 0,
  'verdant-expanse': 1,
  frostmere: 2,
  'starfall-highlands': 3,
  emberreach: 4,
  'glasswind-desert': 5,
  'hollow-coast': 6,
  'umbral-march': 7,
  asterwake: 6,
}

const refreshedDressing = new Set([
  'hamlet-dressing',
  'rare-scenery',
  'regional-scenery',
  'regional-scenery-extra',
  'settlement-dressing',
  'town-centres-north',
  'town-centres-south',
  'wild-verges',
  'void-dressing',
  'void-frontier',
  'void-relics',
])

export const worldDressingArtVersion = (sheet: string) =>
  refreshedDressing.has(sheet) ? 'v02' : 'v01'

const anime = new Set([
  ...animeAssets,
  ...Array.from(refreshedDressing, (sheet) => `${sheet}-v02.webp`),
  'asterwake-ferry-terminal-v03.webp',
  'ferry-terminal-v03.webp',
  'asterwake-ferry-terminal-v04.webp',
  'ferry-terminal-v04.webp',
  'ferry-void-terminal-v01.webp',
  'ferry-pine-coast-v03.webp',
  'ferry-cliff-coast-v03.webp',
  'ferry-passenger-hull-v05.webp',
  'ferry-passenger-hull-v06.webp',
  'ferry-passenger-hull-v07.webp',
  'ferry-travel-hull-v05.webp',
  'ferry-travel-hull-v06.webp',
  'ferry-travel-hull-v07.webp',
  ...Object.keys(fleet).flatMap((service) => [
    `ferry-passenger-hull-${service}-v01.webp`,
    `ferry-travel-hull-${service}-v01.webp`,
  ]),
  'ferry-deck-planks-v02.webp',
  'ferry-deck-planks-v03.webp',
  'ferry-water-v01.webp',
  'ferry-wake-v01.webp',
  'ferry-sea-life-v01.webp',
  'living-trees-v02.webp',
  'living-trees-v03.webp',
  'painterly-landmarks-v01.webp',
  'regional-outcrops-v01.webp',
  'regional-trails-v01.webp',
  'regional-trails-v02.webp',
  'gildroot-oak-v02.webp',
  'frostmere-v02.webp',
  'regional-settlements-v02.webp',
  'crown-wall-kit-v02.webp',
  'grand-bridges-v02.webp',
  'lavafalls-v02.webp',
  'void-ground-v02.webp',
  'void-ground-v03.webp',
  'void-water-v01.webp',
  'void-water-v02.webp',
  'void-bridge-treads-v01.webp',
  'void-waterfalls-v01.webp',
  'void-realm-sites-v01.webp',
  'warped-landmarks-v02.webp',
  'warped-refuges-v02.webp',
  'impact-basins-v02.webp',
  'natural-lakes-v02.webp',
  'waterfalls-v02.webp',
  'mountains-v02.webp',
  'mountains-hd-v02.webp',
  'regional-ground-v04.webp',
  'verdant-meadow-v03.webp',
  'ocean-swell-v01.webp',
  'ocean-swell-v02.webp',
  'inland-liquids-v01.webp',
  'inland-liquids-v02.webp',
  'inland-liquids-v03.webp',
  'regional-ground-v05.webp',
  'regional-ground-v06.webp',
  'regional-ground-v07.webp',
  'verdant-meadow-v04.webp',
  'rounded-outcrops-v01.webp',
  'painterly-regional-features-v01.webp',
  'painterly-wildlife-v01.webp',
  'painterly-wildlife-extra-v01.webp',
  'town-grand-architecture-v02.webp',
  'umbral-cardinal-buildings-v01.webp',
  'town-ordinary-architecture-v02.webp',
  'remote-colosseum-v02.webp',
  'elemental-waterfall-valley-v02.webp',
  'grand-discoveries-v02.webp',
  'ocean-grand-islet-v02.webp',
  'buildings-v03.webp',
  'props-v03.webp',
  'hamlet-buildings-v02.webp',
  'hamlet-buildings-winter-v02.webp',
  'colosseum-left-detail-v02.webp',
  'colosseum-rear-detail-v02.webp',
  'colosseum-right-detail-v02.webp',
  'valley-cascade-detail-v02.webp',
  'valley-fire-detail-v02.webp',
  'valley-ice-detail-v02.webp',
  'settlement-floors-v02.webp',
  'settlement-floors-v03.webp',
  'verdant-paving-v02.webp',
  'verdant-paving-v03.webp',
])
const archipelago = new Set([
  'isola-ferry-terminal-v01.webp',
  'isola-ferry-terminal-v02.webp',
  'isola-ferry-terminal-v03.webp',
  'wisteria-span-v01.webp',
  'moontide-crossing-v01.webp',
])

/** Resolve the currently authored map artwork without changing its atlas layout. */
export function worldMapArtSource(sheet: string) {
  if (archipelago.has(sheet)) return `/media/art/world/archipelago/${sheet}`
  return `${base}${anime.has(sheet) ? 'anime/' : ''}${sheet}`
}

export type DecodedWorldImage = ReturnType<typeof decodedWorldImage>
export type WorldMapImage = HTMLImageElement | DecodedWorldImage

export function decodedWorldImage(src: string, bitmap: ImageBitmap) {
  return {
    bitmap,
    src,
    complete: true as const,
    width: bitmap.width,
    height: bitmap.height,
    naturalWidth: bitmap.width,
    naturalHeight: bitmap.height,
  }
}

export function worldCanvasImage(image: WorldMapImage) {
  return 'bitmap' in image ? image.bitmap : image
}
