export type GuildRole = 'owner' | 'member'

export interface GuildMember {
  id: string
  name: string
  role: GuildRole
  isYou: boolean
  joinedAt: string
  canReceiveOwnership: boolean
}

export interface GuildInvitation {
  id: string
  guildName: string
  characterName: string
  expiresAt: string
}

export interface GuildState {
  guild: {
    id: string
    membershipId: string
    name: string
    foundedAt: string
    role: GuildRole
    capacity: number
    occupied: number
    roster: GuildMember[]
  } | null
  incoming: GuildInvitation[]
  outgoing: GuildInvitation[]
}

export type GuildCommand =
  | { action: 'create'; value: string }
  | { action: 'invite'; guildId: string; value: string }
  | { action: 'accept' | 'decline' | 'withdraw'; subjectId: string }
  | { action: 'leave' | 'remove' | 'transfer'; guildId: string; subjectId: string }
