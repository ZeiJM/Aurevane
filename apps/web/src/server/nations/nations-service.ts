import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'

import type { NationChoice, NationsView } from '@/components/nations/nations-view'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

type NationActor = { userId: string; characterId: string }

function actorParams(actor: NationActor) {
  return { p_user_id: actor.userId, p_character_id: actor.characterId }
}

function throwNationError(error?: { code: string; message: string } | null): never {
  if (error?.code === '42501') {
    throw new AurevaneError('FORBIDDEN', 'This character cannot perform that nation action.')
  }
  if (error?.code === 'PT409') {
    if (error.message === 'NATION_CAMPAIGN_ALREADY_PUBLISHED') {
      throw new AurevaneError('STALE_VERSION', 'This World Event already has a nation campaign.')
    }
    throw new AurevaneError(
      'STALE_VERSION',
      'Nation information has changed. Review the latest details and try again.',
    )
  }
  if (error?.code === '22023') {
    const message = {
      NATION_CHOICE_INVALID: 'That allegiance action is unavailable.',
      NATION_PUBLICATION_INVALID: 'Review the nation introduction fields.',
      NATION_REPRESENTATIVE_UNAVAILABLE:
        'Publish this representative in the selected World location first.',
      NATION_CAMPAIGN_EVENT_UNAVAILABLE:
        'Choose an upcoming production World Event with an end time and an arrival or victory objective.',
      NATION_CAMPAIGN_REQUIRES_NATIONS: 'Publish at least one nation before opening a campaign.',
    }[error.message]
    throw new AurevaneError('INVALID_REQUEST', message ?? 'Review the nation request.')
  }
  throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Nation records are unavailable right now.')
}

function readView(value: unknown, error: Parameters<typeof throwNationError>[0]): NationsView {
  if (error) throwNationError(error)
  const view = value as Partial<NationsView> | null
  if (
    !view ||
    !Number.isSafeInteger(view.version) ||
    (view.status !== 'undecided' && view.status !== 'deferred' && view.status !== 'pledged') ||
    (view.status === 'pledged' ? !view.allegiance : view.allegiance !== null) ||
    !Array.isArray(view.nations) ||
    !Array.isArray(view.campaigns)
  ) {
    throwNationError()
  }
  return view as NationsView
}

export async function loadNations(actor: NationActor): Promise<NationsView> {
  const { data, error } = await createSupabaseAdminClient().rpc(
    'read_nations_v1',
    actorParams(actor),
  )
  return readView(data, error)
}

export async function commitNationChoice(
  actor: NationActor,
  expectedVersion: number,
  choice: NationChoice,
) {
  const { data, error } = await createSupabaseAdminClient().rpc('commit_nation_allegiance_v1', {
    ...actorParams(actor),
    p_expected_version: expectedVersion,
    p_action: choice.action,
    p_nation_id: choice.action === 'pledge' ? choice.nationId : null,
    p_nation_version: choice.action === 'pledge' ? choice.nationVersion : null,
  })
  return readView(data, error)
}

export async function publishNation(
  actor: NationActor,
  publication: {
    nationId: string
    expectedVersion: number
    name: string
    values: string
    obligations: string
    representativeId: string
    sectorId: string
    place: string
    acceptingPledges: boolean
  },
) {
  const { data, error } = await createSupabaseAdminClient().rpc('publish_nation_v1', {
    ...actorParams(actor),
    p_nation_id: publication.nationId,
    p_expected_version: publication.expectedVersion,
    p_name: publication.name,
    p_values: publication.values,
    p_obligations: publication.obligations,
    p_representative_id: publication.representativeId,
    p_sector_id: publication.sectorId,
    p_place: publication.place,
    p_accepting_pledges: publication.acceptingPledges,
  })
  if (error || typeof data !== 'number') throwNationError(error)
  return data
}

export async function publishNationCampaign(actor: NationActor, runId: string, goal: number) {
  const { data, error } = await createSupabaseAdminClient().rpc('publish_nation_campaign_v1', {
    ...actorParams(actor),
    p_run_id: runId,
    p_goal: goal,
  })
  if (error || typeof data !== 'string') throwNationError(error)
  return data
}
