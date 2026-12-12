import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { ChooseProfessionCommand, ProfessionsView } from '@/lib/professions/professions'
import { throwItemRpcError } from '@/server/character/supabase-character-items-repository'

type SelectedOwner = { userId: string; characterId: string }

async function readView(
  actor: SelectedOwner,
  name: string,
  params: Record<string, unknown> = {},
): Promise<ProfessionsView> {
  const { data, error } = await createSupabaseAdminClient().rpc(name, {
    p_user_id: actor.userId,
    p_character_id: actor.characterId,
    ...params,
  })
  switch (error?.message) {
    case 'PROFESSION_PREVIEW_STALE':
      throw new AurevaneError('STALE_VERSION', 'Your profession changed. Refresh the choices.')
    case 'PROFESSION_REQUEST_CONFLICT':
      throw new AurevaneError('IDEMPOTENCY_CONFLICT', 'This profession request was already used.')
    case 'PROFESSION_CONFIRM_SWITCH':
      throw new AurevaneError(
        'INVALID_REQUEST',
        'Review the progress you will lose before switching.',
      )
    case 'PROFESSION_REQUEST_INVALID':
    case 'PROFESSION_UNAVAILABLE':
      throw new AurevaneError('INVALID_REQUEST', 'Choose a current profession.')
  }
  if (error) throwItemRpcError(error)
  if (
    !data ||
    data.characterId !== actor.characterId ||
    !Array.isArray(data.options) ||
    !Array.isArray(data.selections)
  )
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Professions are unavailable right now.')
  return data as ProfessionsView
}

export function readProfessions(actor: SelectedOwner) {
  return readView(actor, 'read_character_professions_v1')
}

export function chooseProfession(actor: SelectedOwner, command: ChooseProfessionCommand) {
  return readView(actor, 'choose_character_profession_v1', {
    p_request_id: command.requestId,
    p_profession_id: command.professionId,
    p_expected_apprenticeship_id: command.expectedApprenticeshipId,
    p_expected_xp: command.expectedXp,
    p_confirm_switch: command.confirmSwitch,
  })
}
