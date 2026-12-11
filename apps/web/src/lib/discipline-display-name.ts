import { DISCIPLINE_ATLAS_BY_ID } from '@aurevane/game-core/character/discipline-atlas'
import {
  DISCIPLINE_ROSTER_LORE,
  type RosterDisciplineId,
} from '@aurevane/game-core/content/discipline-roster-lore'

const retiredNames: Partial<Record<RosterDisciplineId, string>> = {
  aetherist: 'Wickless',
  bastion: 'Lastwall',
  chronist: 'Bellkeeper',
  dawnshield: 'Dawnvigil',
  edgedancer: 'Seventh Step',
  farstrider: 'Longwatch',
  faultsmith: 'Underbrace',
  frostweaver: 'Rimebound',
  hourblade: 'Exile’s Blade',
  ironfist: 'Oathfist',
  ivoryweaver: 'Sixfold',
  lifebinder: 'Greenwake',
  mirrorwrit: 'Oathmirror',
  ravager: 'Red Reckoner',
  runeblade: 'Glyphwright',
  sablevein: 'Garnet Vein',
  saltvow: 'Quaybound',
  shadehand: 'Blackstep',
  slagfang: 'Obsidian Fang',
  starbinder: 'Starweight',
  stormsinger: 'Thunder Cant',
  vanguard: 'Firstward',
  wildwarden: 'Briarmarked',
}

export function currentDisciplinePresentation(id: string, name: string) {
  if (!Object.hasOwn(retiredNames, id)) return undefined
  const key = id as RosterDisciplineId
  const normalise = (label: string) => label.toLowerCase().replace(/[’'\s]/g, '')
  const oldNames = [retiredNames[key]!, DISCIPLINE_ATLAS_BY_ID[id]?.name]
  return oldNames.some((label) => label && normalise(label) === normalise(name))
    ? DISCIPLINE_ROSTER_LORE[key]
    : undefined
}

/** A custom publication takes precedence over the default roster presentation. */
export function readableDisciplineName(
  id: string | null,
  publishedName?: string | null,
): string | null {
  if (!id) return null
  const name = publishedName?.trim() || DISCIPLINE_ATLAS_BY_ID[id]?.name
  return name ? (currentDisciplinePresentation(id, name)?.name ?? name) : 'Unknown Discipline'
}
