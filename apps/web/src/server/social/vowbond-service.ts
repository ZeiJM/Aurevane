import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'

import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { VowbondCommand, VowbondState } from '@/social/vowbond-contract'

const messageByError = new Map<string, [AurevaneError['code'], string]>([
  ['VOWBOND_FORBIDDEN', ['FORBIDDEN', 'Your character cannot take that Vowbond action.']],
  [
    'VOWBOND_GONE',
    [
      'STALE_VERSION',
      'This Vowbond or proposal is no longer available. Refresh to see the current state.',
    ],
  ],
  ['VOWBOND_UNAVAILABLE', ['FORBIDDEN', 'This character cannot take part in that Vowbond action.']],
  [
    'VOWBOND_PROPOSAL_EXISTS',
    ['INVALID_REQUEST', 'Answer or withdraw the existing proposal before sending another.'],
  ],
  [
    'VOWBOND_PROPOSAL_LIMIT',
    ['INVALID_REQUEST', 'Wait before sending another proposal to this friend.'],
  ],
  ['VOWBOND_INVALID', ['INVALID_REQUEST', 'That Vowbond request is invalid.']],
])

async function vowbondRpc(
  procedure: 'vowbond_state_v1' | 'vowbond_command_v1',
  userId: string,
  characterId: string,
  args?: Record<string, string | boolean>,
): Promise<VowbondState> {
  const { data, error } = await createSupabaseAdminClient().rpc(procedure, {
    p_user_id: userId,
    p_character_id: characterId,
    ...args,
  })
  if (error || !data) {
    const known = error ? messageByError.get(error.message) : undefined
    if (known) throw new AurevaneError(...known)
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Vowbond is temporarily unavailable.')
  }
  return data as VowbondState
}

export const loadVowbond = (userId: string, characterId: string) =>
  vowbondRpc('vowbond_state_v1', userId, characterId)

export function updateVowbond(userId: string, characterId: string, command: VowbondCommand) {
  return vowbondRpc('vowbond_command_v1', userId, characterId, {
    p_action: command.action,
    p_subject_id: command.subjectId,
    ...('visible' in command ? { p_visible: command.visible } : {}),
  })
}

export async function loadVowbondProfileLink(userId: string, viewerId: string, subjectId: string) {
  const { data, error } = await createSupabaseAdminClient().rpc('vowbond_profile_link_v1', {
    p_user_id: userId,
    p_viewer_id: viewerId,
    p_subject_id: subjectId,
  })
  return error || typeof data !== 'string' ? null : data
}
