import animeAssets from './map-anime-assets.json'

const base = '/media/art/world/runtime/'
const anime = new Set(animeAssets)
const archipelago = new Set([
  'isola-ferry-terminal-v01.webp',
  'isola-ferry-terminal-v02.webp',
  'wisteria-span-v01.webp',
  'moontide-crossing-v01.webp',
])

/** Use the repainted atlas with the same cells and anchors as its original. */
export function worldMapArtSource(sheet: string) {
  if (archipelago.has(sheet)) return `/media/art/world/archipelago/${sheet}`
  return `${base}${anime.has(sheet) ? 'anime/' : ''}${sheet}`
}
