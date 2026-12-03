import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'

import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { resolvePublicCharacterImageUrl } from '@/media/public-character-portrait'
import { publicPeerPortraits } from '@/server/character/public-portrait-cache'
import { atlasSectors } from '@/world/atlas'

import {
  resolveChatChannel,
  type ChatChannelRequest,
  type ResolvedChatChannel,
} from './chat-channel'
import { mapChatRpcError } from './chat-errors'

/** Everything the browser receives is plain JSON shaped by the database RPCs. */
export type ChatJson = Record<string, unknown>

async function rpc<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await createSupabaseAdminClient().rpc(name, args)
  if (error) mapChatRpcError(error)
  return data as T
}

async function withSenderPortraits(messages: ChatJson[]) {
  const ids = [
    ...new Set(
      messages.flatMap(({ kind, senderCharacterId }) =>
        kind === 'chat' && typeof senderCharacterId === 'string' ? [senderCharacterId] : [],
      ),
    ),
  ]
  if (!ids.length) return messages
  const custom = await publicPeerPortraits(ids)
  const missing = ids.filter((id) => !custom.get(id))
  const starters = new Map<string, string>()
  if (missing.length) {
    const { data } = await createSupabaseAdminClient()
      .from('characters')
      .select('id, portrait_ref')
      .in('id', missing)
    for (const row of data ?? []) if (row.portrait_ref) starters.set(row.id, row.portrait_ref)
  }
  return messages.map((message) => {
    const id = message.senderCharacterId
    if (message.kind !== 'chat' || typeof id !== 'string') return message
    const senderPortraitUrl = resolvePublicCharacterImageUrl(custom.get(id), starters.get(id), true)
    return senderPortraitUrl ? { ...message, senderPortraitUrl } : message
  })
}

let townBySector: ReadonlyMap<string, string> | null = null

/** A sector belongs to a village when the atlas marks it with a town (the town and its district). */
export function townIdForSector(sectorId: string | null): string | null {
  if (!sectorId) return null
  if (!townBySector) {
    townBySector = new Map(
      atlasSectors().flatMap((sector) =>
        sector.townId ? [[sector.id, sector.townId] as const] : [],
      ),
    )
  }
  return townBySector.get(sectorId) ?? null
}

export async function currentVillageKey(
  userId: string,
  characterId: string,
): Promise<string | null> {
  const sectorId = await rpc<string | null>('chat_world_sector_v1', {
    p_user_id: userId,
    p_character_id: characterId,
  })
  const townId = townIdForSector(sectorId)
  return townId ? `village:${townId}` : null
}

/** Turns a browser channel request into the canonical key the database authorizes. */
export async function resolveChannel(
  userId: string,
  characterId: string,
  request: ChatChannelRequest,
): Promise<ResolvedChatChannel> {
  const village = request.kind === 'village' ? await currentVillageKey(userId, characterId) : null
  return resolveChatChannel(characterId, request, village)
}

export async function listMessages(
  userId: string,
  characterId: string,
  channelKey: string,
  afterId: number,
) {
  const messages = await rpc<ChatJson[]>('chat_list_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_channel_key: channelKey,
    p_after_id: afterId,
    p_limit: 60,
  })
  return withSenderPortraits(messages).catch(() => messages)
}

export async function sendMessage(
  userId: string,
  characterId: string,
  channelKey: string,
  body: string,
  replyToId: number | null,
) {
  const message = await rpc<ChatJson>('chat_send_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_channel_key: channelKey,
    p_body: body,
    p_reply_to_id: replyToId,
  })
  return withSenderPortraits([message]).then(
    ([result]) => result ?? message,
    () => message,
  )
}

export async function markRead(
  userId: string,
  characterId: string,
  channelKey: string,
  lastId: number,
) {
  await rpc('chat_mark_read_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_channel_key: channelKey,
    p_last_id: lastId,
  })
}

export const mentionCandidates = (
  userId: string,
  characterId: string,
  channelKey: string,
  prefix: string,
) =>
  rpc<ChatJson[]>('chat_mention_candidates_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_channel_key: channelKey,
    p_prefix: prefix,
  })

export const getSettings = (userId: string, characterId: string) =>
  rpc<ChatJson>('chat_get_settings_v1', { p_user_id: userId, p_character_id: characterId })

export const setSettings = (userId: string, characterId: string, patch: ChatJson) =>
  rpc<ChatJson>('chat_set_settings_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_patch: patch,
  })

export const getInbox = (userId: string, characterId: string, villageKey: string | null) =>
  rpc<ChatJson>('chat_inbox_v2', {
    p_user_id: userId,
    p_character_id: characterId,
    p_village_key: villageKey,
  })

export const getFriends = (userId: string, characterId: string) =>
  rpc<ChatJson>('chat_friends_v1', { p_user_id: userId, p_character_id: characterId })

export const requestFriend = (userId: string, characterId: string, name: string) =>
  rpc<ChatJson>('chat_friend_request_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_target_name: name,
  })

export const respondFriend = (
  userId: string,
  characterId: string,
  otherId: string,
  accept: boolean,
) =>
  rpc<ChatJson>('chat_friend_respond_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_other_id: otherId,
    p_accept: accept,
  })

export const removeFriend = (userId: string, characterId: string, otherId: string) =>
  rpc<ChatJson>('chat_friend_remove_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_other_id: otherId,
  })

export const setBlocked = (userId: string, characterId: string, otherId: string, block: boolean) =>
  rpc<ChatJson>('chat_block_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_other_id: otherId,
    p_block: block,
  })

export const createGroup = (
  userId: string,
  characterId: string,
  name: string,
  inviteIds: string[],
) =>
  rpc<ChatJson>('chat_group_create_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_name: name,
    p_invite_ids: inviteIds,
  })

export const inviteToGroup = (
  userId: string,
  characterId: string,
  groupId: string,
  targetId: string,
) =>
  rpc('chat_group_invite_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_group_id: groupId,
    p_target_id: targetId,
  })

export const respondToGroup = (
  userId: string,
  characterId: string,
  groupId: string,
  accept: boolean,
) =>
  rpc('chat_group_respond_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_group_id: groupId,
    p_accept: accept,
  })

export const leaveGroup = (
  userId: string,
  characterId: string,
  groupId: string,
  targetId: string | null,
) =>
  rpc('chat_group_leave_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_group_id: groupId,
    p_target_id: targetId,
  })

export const renameGroup = (userId: string, characterId: string, groupId: string, name: string) =>
  rpc('chat_group_rename_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_group_id: groupId,
    p_name: name,
  })

export function requireString(value: unknown, message: string, max = 500): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > max) {
    throw new AurevaneError('INVALID_REQUEST', message)
  }
  return value
}

// Chat follow-ups keep authorization inside the database RPC layer.
export const reactToMessage = (
  userId: string,
  characterId: string,
  messageId: number,
  emoji: string,
) =>
  rpc<{ emoji: string; count: number; mine: boolean }[]>('chat_react_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_message_id: messageId,
    p_emoji: emoji,
  })

export const updateTyping = async (
  userId: string,
  characterId: string,
  channelKey: string,
  isTyping: boolean,
) => {
  await rpc('chat_typing_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_channel_key: channelKey,
    p_is_typing: isTyping,
  })
}

export const getTypers = (userId: string, characterId: string, channelKey: string) =>
  rpc<{ characterId: string; name: string }[]>('chat_typers_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_channel_key: channelKey,
  })

/** Best-effort, trusted server-only Game feed publisher. Never expose to a browser route. */
export async function postCharacterFeedEvent(
  characterId: string,
  kind: 'system' | 'story',
  body: string,
): Promise<void> {
  if (
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(characterId) ||
    body.trim().length < 1 ||
    body.trim().length > 500
  ) {
    throw new AurevaneError('INVALID_REQUEST', 'That Game feed event was invalid.')
  }
  await rpc('chat_post_system_v1', {
    p_channel_key: `feed:${characterId}`,
    p_kind: kind,
    p_body: body,
  })
}
