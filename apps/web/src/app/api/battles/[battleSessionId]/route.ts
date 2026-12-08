import { getAuthenticatedActor } from '@/server/auth/actor'
import { handleGetBattleSessionRequest } from '@/server/battle/battle-session-handler'
import { createBattleSessionService } from '@/server/battle/battle-session-service'
import { createSupabaseBattleSessionRepository } from '@/server/battle/supabase-battle-session-repository'
import { createSupabaseCharacterRepository } from '@/server/character/supabase-character-repository'

interface RouteContext {
  params: Promise<{ battleSessionId: string }>
}

export async function GET(request: Request, context: RouteContext) {
  const { battleSessionId } = await context.params
  const value = request.headers.get('x-battle-version')
  const version = value && /^\d{1,16}$/.test(value) ? Number(value) : NaN
  return handleGetBattleSessionRequest(
    battleSessionId,
    {
      getActor: getAuthenticatedActor,
      service: createBattleSessionService({
        characters: createSupabaseCharacterRepository(),
        battles: createSupabaseBattleSessionRepository(),
      }),
    },
    Number.isSafeInteger(version) && version > 0 ? version : undefined,
  )
}
