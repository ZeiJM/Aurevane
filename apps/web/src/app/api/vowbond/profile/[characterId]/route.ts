import { AurevaneError } from '@aurevane/game-core/errors'

import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'
import { loadVowbondProfileLink } from '@/server/social/vowbond-service'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(
  _request: Request,
  context: { params: Promise<{ characterId: string }> },
) {
  try {
    const actor = await getAuthenticatedActor()
    const viewer = await loadSelectedCharacter(actor)
    const { characterId } = await context.params
    if (!UUID.test(characterId)) throw new AurevaneError('INVALID_REQUEST', 'Invalid character.')
    const partner = viewer
      ? await loadVowbondProfileLink(actor.userId, viewer.id, characterId)
      : null
    return Response.json({ partner }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
