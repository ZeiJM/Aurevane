import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'

import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { startPvpLobbyWithQuality } from './pvp-lobby-quality-service'

export type RankedDuelAction = 'status' | 'join' | 'leave' | 'accept' | 'decline' | 'launch'

export interface RankedDuelView {
  state: 'idle' | 'busy' | 'queued' | 'offered' | 'accepted' | 'ready' | 'battle'
  rating: number
  wins: number
  losses: number
  draws: number
  offerId: string | null
  offerExpiresAt: string | null
  battleSessionId: string | null
}

export function isRankedDuelPilotEnabled() {
  return process.env.AUREVANE_RANKED_DUEL_PILOT === '1'
}

export async function updateRankedDuelQueue(
  userId: string,
  characterId: string,
  action: RankedDuelAction,
  offerId: string | null,
): Promise<RankedDuelView> {
  const supabase = createSupabaseAdminClient()
  const { data, error } = await supabase.rpc('update_ranked_duel_queue_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_action: action,
    p_offer_id: offerId,
  })
  if (error?.code === '42501') {
    throw new AurevaneError('FORBIDDEN', 'Select an available character to enter the arena queue.')
  }
  if (error?.message === 'RANKED_SEASON_CLOSED') {
    throw new AurevaneError('INVALID_REQUEST', 'The arena is between ranked seasons.')
  }
  if (error || !data) {
    throw new AurevaneError(
      'PERSISTENCE_UNAVAILABLE',
      'The arena queue is temporarily unavailable.',
    )
  }

  const view = data as RankedDuelView
  if (
    (action === 'accept' || action === 'launch') &&
    view.state === 'ready' &&
    offerId &&
    view.offerId === offerId
  ) {
    const battle = await startPvpLobbyWithQuality(userId, offerId, { rankedDuel: true })
    return {
      ...view,
      state: 'battle',
      offerId: null,
      offerExpiresAt: null,
      battleSessionId: battle.battleSessionId,
    }
  }
  return view
}
