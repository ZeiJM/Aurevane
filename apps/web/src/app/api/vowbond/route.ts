import { AurevaneError } from '@aurevane/game-core/errors'

import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'
import { loadVowbond, updateVowbond } from '@/server/social/vowbond-service'
import type { VowbondCommand, VowbondState } from '@/social/vowbond-contract'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function invalid(): never {
  throw new AurevaneError('INVALID_REQUEST', 'That Vowbond request is invalid.')
}

function parseCommand(input: Record<string, unknown>): VowbondCommand {
  const { action, subjectId, visible } = input
  if (typeof subjectId !== 'string' || !UUID.test(subjectId)) invalid()
  switch (action) {
    case 'propose':
    case 'accept':
    case 'visibility':
      if (typeof visible !== 'boolean') invalid()
      return { action, subjectId, visible }
    case 'decline':
    case 'withdraw':
    case 'dissolve':
      return { action, subjectId }
    default:
      return invalid()
  }
}

async function selectedVowbondActor() {
  const actor = await getAuthenticatedActor()
  const character = await loadSelectedCharacter(actor)
  if (!character) throw new AurevaneError('FORBIDDEN', 'Choose a character to use Vowbond.')
  return { userId: actor.userId, characterId: character.id }
}

function assertSameCharacter(activeId: string, expectedId: unknown) {
  if (activeId !== expectedId) {
    throw new AurevaneError('STALE_VERSION', 'Your selected character changed. Reopen Vowbond.')
  }
}

function privateState(state: VowbondState) {
  return Response.json(state, { headers: { 'Cache-Control': 'private, no-store' } })
}

export async function GET(request: Request) {
  try {
    const { userId, characterId } = await selectedVowbondActor()
    assertSameCharacter(characterId, new URL(request.url).searchParams.get('characterId'))
    return privateState(await loadVowbond(userId, characterId))
  } catch (error) {
    return toServerErrorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const { userId, characterId } = await selectedVowbondActor()
    if (!/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) invalid()
    const raw: unknown = await request.json().catch(invalid)
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) invalid()
    const input = raw as Record<string, unknown>
    assertSameCharacter(characterId, input.characterId)
    return privateState(await updateVowbond(userId, characterId, parseCommand(input)))
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
