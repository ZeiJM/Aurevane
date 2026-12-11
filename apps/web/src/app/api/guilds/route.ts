import { AurevaneError } from '@aurevane/game-core/errors'

import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'
import { loadGuildState, updateGuildState } from '@/server/social/guild-service'
import type { GuildCommand, GuildState } from '@/social/guild-contract'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function invalidRequest(): never {
  throw new AurevaneError('INVALID_REQUEST', 'That guild request is invalid.')
}

function requiredUuid(input: unknown): string {
  return typeof input === 'string' && uuid.test(input) ? input : invalidRequest()
}

function requiredText(input: unknown, maxLength: number): string {
  return typeof input === 'string' && input.trim() && input.length <= maxLength
    ? input.trim()
    : invalidRequest()
}

async function commandInput(
  request: Request,
): Promise<{ characterId: string; command: GuildCommand }> {
  if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? ''))
    invalidRequest()
  const value: unknown = await request.json().catch(invalidRequest)
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalidRequest()
  const input = value as Record<string, unknown>
  const characterId = requiredUuid(input.characterId)
  const action = input.action
  switch (action) {
    case 'create':
      return { characterId, command: { action, value: requiredText(input.value, 30) } }
    case 'invite':
      return {
        characterId,
        command: {
          action,
          guildId: requiredUuid(input.guildId),
          value: requiredText(input.value, 80),
        },
      }
    case 'accept':
    case 'decline':
    case 'withdraw':
      return { characterId, command: { action, subjectId: requiredUuid(input.subjectId) } }
    case 'leave':
    case 'remove':
    case 'transfer':
      return {
        characterId,
        command: {
          action,
          guildId: requiredUuid(input.guildId),
          subjectId: requiredUuid(input.subjectId),
        },
      }
    default:
      return invalidRequest()
  }
}

async function guildActor() {
  const actor = await getAuthenticatedActor()
  const character = await loadSelectedCharacter(actor)
  if (!character) throw new AurevaneError('FORBIDDEN', 'Choose a character to use guilds.')
  return { userId: actor.userId, characterId: character.id }
}

function privateResponse(state: GuildState) {
  return Response.json(state, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET(request: Request) {
  try {
    const { userId, characterId } = await guildActor()
    if (new URL(request.url).searchParams.get('characterId') !== characterId) {
      throw new AurevaneError('STALE_VERSION', 'Your selected character changed. Reopen Guilds.')
    }
    return privateResponse(await loadGuildState(userId, characterId))
  } catch (error) {
    return toServerErrorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const { userId, characterId } = await guildActor()
    const input = await commandInput(request)
    if (characterId !== input.characterId) {
      throw new AurevaneError('STALE_VERSION', 'Your selected character changed. Reopen Guilds.')
    }
    return privateResponse(await updateGuildState(userId, characterId, input.command))
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
