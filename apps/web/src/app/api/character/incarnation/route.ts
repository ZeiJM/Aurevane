import { isImplementedIncarnationId } from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { AurevaneError } from '@aurevane/game-core/errors'
import {
  getActiveBattleForUser,
  getActiveSpectatingForUser,
} from '@/server/account/active-game-session'
import { getAuthenticatedActor } from '@/server/auth/actor'
import {
  incarnationTrialsEnabled,
  selectCharacterIncarnationTrial,
} from '@/server/character/incarnation-store'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'

export async function PUT(request: Request) {
  try {
    if (!incarnationTrialsEnabled())
      throw new AurevaneError('INVALID_REQUEST', 'Incarnation selection is unavailable.')
    const actor = await getAuthenticatedActor()
    const body: { id?: unknown; characterId?: unknown } | null = await request
      .json()
      .catch(() => null)
    if (!isImplementedIncarnationId(body?.id) || typeof body?.characterId !== 'string')
      throw new AurevaneError(
        'INVALID_REQUEST',
        'Choose an Incarnation for the selected character.',
      )
    const [character, battle, spectating] = await Promise.all([
      loadSelectedCharacter(actor),
      getActiveBattleForUser(actor.userId),
      getActiveSpectatingForUser(actor.userId),
    ])
    if (!character || character.id !== body.characterId || battle || spectating)
      throw new AurevaneError(
        'INVALID_REQUEST',
        'Return to Nexus on the selected character to switch Incarnations.',
      )

    await selectCharacterIncarnationTrial(actor.userId, character.id, body.id)
    return Response.json({ id: body.id }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
