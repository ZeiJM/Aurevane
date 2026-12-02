import artworkIds from './discipline-expansion-art.json'

const expansionArtworkIds = new Set(artworkIds)

export function disciplineExpansionArtwork(id: string): string | null {
  return expansionArtworkIds.has(id)
    ? `/media/art/discipline-expansion/${id.replaceAll('.', '-')}-v01.webp`
    : null
}
