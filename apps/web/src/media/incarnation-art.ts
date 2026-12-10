import { INCARNATION_IDS, INCARNATION_ROSTER } from '@aurevane/game-core/content/incarnation-roster'

const portraits = [
  ['sovereign-trial', 'Sovereign Trial'],
  ['endless-horizon', 'Endless Horizon'],
] as const
const abilities = INCARNATION_IDS.flatMap((id) => {
  const entry = INCARNATION_ROSTER[id]
  return [entry.ascension, entry.severence, ...('alternate' in entry ? [entry.alternate] : [])]
})

export const INCARNATION_ART = [...portraits, ...abilities].map(([id, label]) => ({
  id: `incarnation.${id}.art.v1`,
  kind: 'icon' as const,
  status: 'approved' as const,
  requestId: 'ART-INCARNATIONS-20261210',
  decorative: false,
  alt: label,
  src: `/media/art/incarnations/${id}-v01.webp`,
  width: 320,
  height: 320,
}))

export function incarnationAbilityArt(variantId: string): string | undefined {
  return INCARNATION_ART.find((asset) => asset.id === `incarnation.${variantId}.art.v1`)?.src
}
