export interface NationIntroduction {
  id: string
  version: number
  name: string
  values: string
  obligations: string
  representative: string
  sectorId: string
  place: string
  acceptingPledges: boolean
}

export interface NationCampaign {
  id: string
  title: string
  goal: number
  endsAt: string
  status: 'open' | 'paused' | 'closed'
  arrivals: boolean
  victories: boolean
  accountNationId: string | null
  creditedToday: boolean
  entries: { nationId: string; name: string; contributions: number }[]
}

export interface NationsView {
  version: number
  status: 'undecided' | 'deferred' | 'pledged'
  allegiance: NationIntroduction | null
  nations: NationIntroduction[]
  campaigns: NationCampaign[]
}

export type NationChoice =
  | { action: 'defer' | 'leave' }
  | {
      action: 'pledge'
      nationId: string
      nationVersion: number
    }
