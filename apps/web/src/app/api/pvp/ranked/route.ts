import { AurevaneError } from '@aurevane/game-core/errors'
import { parsePvpLobbyId } from '@aurevane/validation/combat/pvp'

import { getAuthenticatedActor } from '@/server/auth/actor'
import {
  isRankedDuelPilotEnabled,
  updateRankedDuelQueue,
} from '@/server/battle/ranked-duel-service'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'

export async function POST(request: Request) {
  if (!isRankedDuelPilotEnabled()) return new Response(null, { status: 404 })

  try {
    const actor = await getAuthenticatedActor()
    const character = await loadSelectedCharacter(actor)
    if (!character)
      throw new AurevaneError('FORBIDDEN', 'Select a character to join the arena queue.')

    const payload: unknown = await request.json().catch(() => null)
    if (!payload || typeof payload !== 'object' || !('action' in payload)) {
      throw new AurevaneError('INVALID_REQUEST', 'Choose an arena queue action.')
    }
    const { action } = payload
    if (
      action !== 'status' &&
      action !== 'join' &&
      action !== 'leave' &&
      action !== 'accept' &&
      action !== 'decline' &&
      action !== 'launch'
    ) {
      throw new AurevaneError('INVALID_REQUEST', 'Choose an arena queue action.')
    }
    const offerId = 'offerId' in payload ? parsePvpLobbyId(payload.offerId) : null
    if ((action === 'accept' || action === 'decline' || action === 'launch') && !offerId) {
      throw new AurevaneError('INVALID_REQUEST', 'Choose a current match offer.')
    }

    const queue = await updateRankedDuelQueue(actor.userId, character.id, action, offerId)
    return Response.json({ queue }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
