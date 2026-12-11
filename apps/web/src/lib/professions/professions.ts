export const PROFESSION_IDS = [
  'weaponwright',
  'outfitter',
  'enchanter',
  'prospector',
  'forager',
  'tracker',
] as const

export type ProfessionId = (typeof PROFESSION_IDS)[number]
export type ProfessionTrack = 'craft' | 'gathering'

export interface ProfessionOption {
  id: ProfessionId
  track: ProfessionTrack
  name: string
  description: string
}

export interface ProfessionSelection {
  professionId: ProfessionId
  track: ProfessionTrack
  apprenticeshipId: string
  xp: number
  level: number
  nextLevelXp: number | null
}

export interface ProfessionsView {
  characterId: string
  options: ProfessionOption[]
  selections: ProfessionSelection[]
}

export interface ChooseProfessionCommand {
  characterId: string
  requestId: string
  professionId: ProfessionId
  expectedApprenticeshipId: string | null
  expectedXp: number
  confirmSwitch: boolean
}
