import 'server-only'

import { toCharacterNameKey } from '@aurevane/game-core/character/creation'
import { AurevaneError } from '@aurevane/game-core/errors'

import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { PartyCommand, PartyView } from '@/party/contract'

const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i

function partyId(value: unknown): string {
  if (typeof value === 'string' && uuidPattern.test(value)) return value
  throw new AurevaneError('INVALID_REQUEST', 'Choose a current party action.')
}

export function parsePartyCommand(input: unknown): PartyCommand {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new AurevaneError('INVALID_REQUEST', 'Choose a party action.')
  }
  const { action, partyId: id, name, inviteId, checkId, ready } = input as Record<string, unknown>
  switch (action) {
    case 'create':
      return { action }
    case 'leave':
    case 'startReady':
      return { action, partyId: partyId(id) }
    case 'invite':
      if (typeof name !== 'string' || name.length > 80 || !toCharacterNameKey(name)) {
        throw new AurevaneError('INVALID_REQUEST', 'Enter your friend’s character name.')
      }
      return { action, partyId: partyId(id), name }
    case 'accept':
    case 'decline':
    case 'cancelInvite':
      return { action, partyId: partyId(id), inviteId: partyId(inviteId) }
    case 'ready':
      if (typeof ready !== 'boolean') {
        throw new AurevaneError('INVALID_REQUEST', 'Choose whether you are ready.')
      }
      return { action, partyId: partyId(id), checkId: partyId(checkId), ready }
    default:
      throw new AurevaneError('INVALID_REQUEST', 'Choose a party action.')
  }
}

const partyErrors: Record<string, [AurevaneError['code'], string]> = {
  CHAT_FORBIDDEN: ['FORBIDDEN', 'Choose an available character to use the party board.'],
  PARTY_INVALID: ['INVALID_REQUEST', 'Choose a party action.'],
  PARTY_CHANGED: ['STALE_VERSION', 'Your party changed. Refresh the party board.'],
  PARTY_READY_CHANGED: ['STALE_VERSION', 'This ready check has ended or the roster changed.'],
  PARTY_ALREADY_JOINED: ['STALE_VERSION', 'Leave your current party before joining another.'],
  PARTY_TARGET_UNAVAILABLE: ['FORBIDDEN', 'This character cannot receive your party invitation.'],
  PARTY_INVITE_UNAVAILABLE: ['STALE_VERSION', 'This invitation is no longer available.'],
  PARTY_LEADER_REQUIRED: ['FORBIDDEN', 'The party leader can take this action.'],
  PARTY_FULL: ['STALE_VERSION', 'This party is full.'],
  PARTY_READY_NEEDS_TEAM: ['INVALID_REQUEST', 'Invite a teammate before starting a ready check.'],
  PARTY_INVITE_LIMIT: ['INVALID_REQUEST', 'Cancel a pending invitation before sending another.'],
  PARTY_INVITE_RATE: ['INVALID_REQUEST', 'Wait a few seconds before inviting another friend.'],
}

async function partyRpc(name: string, args: Record<string, unknown>): Promise<PartyView> {
  const { data, error } = await createSupabaseAdminClient().rpc(name, args)
  if (error || !data) {
    const mapped = error ? partyErrors[error.message] : undefined
    if (mapped) throw new AurevaneError(...mapped)
    throw new AurevaneError(
      'PERSISTENCE_UNAVAILABLE',
      'The party board is temporarily unavailable.',
    )
  }
  return data as PartyView
}

export function readParty(userId: string, characterId: string) {
  return partyRpc('read_party_v1', { p_user_id: userId, p_character_id: characterId })
}

export function updateParty(userId: string, characterId: string, command: PartyCommand) {
  return partyRpc('update_party_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_action: command.action,
    p_party_id: 'partyId' in command ? command.partyId : null,
    p_invite_id: 'inviteId' in command ? command.inviteId : null,
    p_target_name_key: 'name' in command ? toCharacterNameKey(command.name) : null,
    p_check_id: 'checkId' in command ? command.checkId : null,
    p_ready: 'ready' in command ? command.ready : null,
  })
}
