export type PartyCommand =
  | { action: 'create' }
  | { action: 'invite'; partyId: string; name: string }
  | { action: 'accept' | 'decline' | 'cancelInvite'; partyId: string; inviteId: string }
  | { action: 'leave' | 'startReady'; partyId: string }
  | { action: 'ready'; partyId: string; checkId: string; ready: boolean }

export interface PartyView {
  otherCharacterName: string | null
  otherCharacterPartyId: string | null
  party: {
    id: string
    leaderCharacterId: string
    members: { characterId: string; name: string; ready: boolean }[]
    sentInvitations: { id: string; characterName: string; expiresAt: string }[]
    readyCheck: { id: string; expiresAt: string } | null
  } | null
  invitations: { id: string; partyId: string; fromName: string; expiresAt: string }[]
}
