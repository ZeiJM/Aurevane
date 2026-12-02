import animeAssets from './map-anime-assets.json'

const base = '/media/art/world/runtime/'
const anime = new Set([
  ...animeAssets,
  'asterwake-ferry-terminal-v03.webp',
  'ferry-terminal-v03.webp',
  'living-trees-v02.webp',
  'regional-ground-v04.webp',
  'verdant-meadow-v03.webp',
  'ocean-swell-v01.webp',
  'inland-liquids-v01.webp',
  'regional-ground-v05.webp',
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
  'verdant-paving-v02.webp',
])
const archipelago = new Set([
  'isola-ferry-terminal-v01.webp',
  'isola-ferry-terminal-v02.webp',
  'wisteria-span-v01.webp',
  'moontide-crossing-v01.webp',
])

/** Resolve the currently authored map artwork without changing its atlas layout. */
export function worldMapArtSource(sheet: string) {
  if (archipelago.has(sheet)) return `/media/art/world/archipelago/${sheet}`
  return `${base}${anime.has(sheet) ? 'anime/' : ''}${sheet}`
}
