export interface VowbondState {
  bond: {
    id: string
    formedAt: string
    partner: string | null
    showOnProfile: boolean
    profileVisible: boolean
    hearthCharacterId: string | null
  } | null
  proposals: { id: string; name: string; expiresAt: string; incoming: boolean }[]
  friends: { id: string; name: string }[]
}

export type VowbondCommand =
  | { action: 'propose' | 'accept' | 'visibility'; subjectId: string; visible: boolean }
  | { action: 'decline' | 'withdraw' | 'dissolve'; subjectId: string }
