import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'

import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'

export const nationSlug = /^[a-z][a-z0-9-]{2,59}$/
export const nationUuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export async function readNationsRequest(request: Request): Promise<Record<string, unknown>> {
  if (request.headers.get('content-type')?.split(';', 1)[0] !== 'application/json') {
    throw new AurevaneError('INVALID_REQUEST', 'Send a JSON nation request.')
  }
  const value: unknown = await request.json().catch(() => null)
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new AurevaneError('INVALID_REQUEST', 'Send a valid nation request.')
  }
  return value as Record<string, unknown>
}

export async function getSelectedNationActor() {
  const actor = await getAuthenticatedActor()
  const character = await loadSelectedCharacter(actor)
  if (!character)
    throw new AurevaneError('FORBIDDEN', 'Choose a character before making a nation decision.')
  return { userId: actor.userId, characterId: character.id }
}

export function isNationVersion(value: unknown, minimum = 0): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= minimum &&
    value <= 2_147_483_647
  )
}
