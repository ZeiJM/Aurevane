import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'

import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type { GuildCommand, GuildState } from '@/social/guild-contract'

const guildErrors = new Map<string, [AurevaneError['code'], string]>([
  ['GUILD_FORBIDDEN', ['FORBIDDEN', 'Your character cannot make that guild change.']],
  ['GUILD_CHANGED', ['STALE_VERSION', 'The guild roster changed. Refresh and try again.']],
  [
    'GUILD_NAME_INVALID',
    ['INVALID_REQUEST', 'Use 3–30 characters and at least three letters or numbers.'],
  ],
  ['GUILD_NAME_TAKEN', ['INVALID_REQUEST', 'That guild name is already in use.']],
  ['GUILD_ALREADY_MEMBER', ['INVALID_REQUEST', 'This character already belongs to a guild.']],
  ['GUILD_INVITATION_GONE', ['INVALID_REQUEST', 'That invitation is no longer available.']],
  ['GUILD_INVITE_UNAVAILABLE', ['FORBIDDEN', 'No eligible character matched this invitation.']],
  [
    'GUILD_TRANSFER_FIRST',
    ['INVALID_REQUEST', 'Transfer ownership to another member before leaving.'],
  ],
  ['GUILD_FULL', ['INVALID_REQUEST', 'This guild has reached its roster capacity.']],
  [
    'GUILD_INVITE_LIMIT',
    ['INVALID_REQUEST', 'You cannot send that invitation right now. Try again later.'],
  ],
  ['GUILD_INVALID', ['INVALID_REQUEST', 'That guild request is invalid.']],
])

async function guildRpc(
  operation: 'guild_state_v1' | 'guild_command_v1',
  userId: string,
  characterId: string,
  args?: Record<string, string>,
): Promise<GuildState> {
  const { data, error } = await createSupabaseAdminClient().rpc(operation, {
    p_user_id: userId,
    p_character_id: characterId,
    ...args,
  })
  if (error) {
    const known = guildErrors.get(error.message)
    if (known) throw new AurevaneError(...known)
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Guilds are temporarily unavailable.')
  }
  return data as GuildState
}

export const loadGuildState = (userId: string, characterId: string) =>
  guildRpc('guild_state_v1', userId, characterId)

export function updateGuildState(userId: string, characterId: string, command: GuildCommand) {
  return guildRpc('guild_command_v1', userId, characterId, {
    p_action: command.action,
    ...('guildId' in command ? { p_guild_id: command.guildId } : {}),
    ...('subjectId' in command ? { p_subject_id: command.subjectId } : {}),
    ...('value' in command ? { p_value: command.value } : {}),
  })
}
