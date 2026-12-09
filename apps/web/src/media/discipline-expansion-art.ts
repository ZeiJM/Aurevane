import artworkIds from './discipline-expansion-art.json'

const expansionArtworkIds = new Set(artworkIds)
const expansionTechniqueIds = new Set(artworkIds.filter((id) => id.split('.').length === 2))

export function disciplineExpansionArtwork(id: string): string | null {
  if (!expansionArtworkIds.has(id)) return null
  const version = expansionTechniqueIds.has(id) ? 'painted-v02' : 'v01'
  return `/media/art/discipline-expansion/${id.replaceAll('.', '-')}-${version}.webp`
}
