import { AurevaneError } from '@aurevane/game-core/errors'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { isRankedDuelPilotEnabled } from '@/server/battle/ranked-duel-service'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'

async function ladderResponse(request?: Request) {
  if (!isRankedDuelPilotEnabled()) return new Response(null, { status: 404 })
  try {
    const actor = await getAuthenticatedActor()
    const character = await loadSelectedCharacter(actor)
    if (!character) throw new AurevaneError('FORBIDDEN', 'Select a character to view standings.')

    let listed: boolean | null = null
    if (request) {
      const payload: unknown = await request.json().catch(() => null)
      if (
        !payload ||
        typeof payload !== 'object' ||
        !('listed' in payload) ||
        typeof payload.listed !== 'boolean'
      ) {
        throw new AurevaneError(
          'INVALID_REQUEST',
          'Choose whether your character appears on the ladder.',
        )
      }
      listed = payload.listed
    }
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase.rpc('read_ranked_duel_ladder_v1', {
      p_user_id: actor.userId,
      p_character_id: character.id,
      p_listed: listed,
    })
    if (error?.code === '42501') {
      throw new AurevaneError('FORBIDDEN', 'Select an available character to view standings.')
    }
    if (error || !data)
      throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Standings are temporarily unavailable.')
    return Response.json(data, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}

export async function GET() {
  return ladderResponse()
}

export async function PATCH(request: Request) {
  return ladderResponse(request)
}
