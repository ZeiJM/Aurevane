import { AurevaneError } from '@aurevane/game-core/errors'

import type { NationChoice } from '@/components/nations/nations-view'
import { assertGameplayMutationAllowed } from '@/server/account/active-game-session'
import { toServerErrorResponse } from '@/server/http/error-response'
import {
  getSelectedNationActor,
  isNationVersion,
  nationSlug,
  readNationsRequest,
} from '@/server/nations/nations-request'
import { commitNationChoice } from '@/server/nations/nations-service'

export async function POST(request: Request) {
  try {
    const actor = await getSelectedNationActor()
    const body = await readNationsRequest(request)
    if (body.characterId !== actor.characterId) {
      throw new AurevaneError(
        'STALE_VERSION',
        'Your selected character has changed. Reload Nations to continue.',
      )
    }
    if (!isNationVersion(body.expectedVersion)) {
      throw new AurevaneError('INVALID_REQUEST', 'Reload Nations before making a choice.')
    }

    let choice: NationChoice
    if (
      body.action === 'pledge' &&
      typeof body.nationId === 'string' &&
      nationSlug.test(body.nationId) &&
      isNationVersion(body.nationVersion, 1)
    ) {
      choice = { action: 'pledge', nationId: body.nationId, nationVersion: body.nationVersion }
    } else if (
      (body.action === 'defer' || body.action === 'leave') &&
      body.nationId === undefined &&
      body.nationVersion === undefined
    ) {
      choice = { action: body.action }
    } else {
      throw new AurevaneError('INVALID_REQUEST', 'Choose an available allegiance action.')
    }
    await assertGameplayMutationAllowed(actor.userId)
    const view = await commitNationChoice(actor, body.expectedVersion, choice)
    return Response.json(view, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
