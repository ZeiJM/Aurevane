import { AurevaneError } from '@aurevane/game-core/errors'

import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'
import { parsePartyCommand, readParty, updateParty } from '@/server/party/party-service'

async function partyRequest(request: Request) {
  const actor = await getAuthenticatedActor()
  const character = await loadSelectedCharacter(actor)
  if (!character) {
    throw new AurevaneError('FORBIDDEN', 'Choose a character to use the party board.')
  }
  if (request.headers.get('x-aurevane-party-character') !== character.id) {
    throw new AurevaneError('STALE_VERSION', 'Your selected character changed. Reload this page.')
  }
  return { userId: actor.userId, characterId: character.id }
}

export async function GET(request: Request) {
  try {
    const { userId, characterId } = await partyRequest(request)
    const party = await readParty(userId, characterId)
    return Response.json(party, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const { userId, characterId } = await partyRequest(request)
    const command = parsePartyCommand(await request.json().catch(() => null))
    const party = await updateParty(userId, characterId, command)
    return Response.json(party, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
