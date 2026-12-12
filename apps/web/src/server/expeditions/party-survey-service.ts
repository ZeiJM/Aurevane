import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'

import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { resolveSector } from '@/server/world/world-content'
import { EASTERN_WATCH, VERDANT_SETTLEMENT } from '@/server/world/world-objectives'
import { isWalkable } from '@/world/travel'
import type { WorldPosition } from '@/world/types'

type Checkpoint = WorldPosition & { label: string }

export interface PartySurvey {
  id: string
  status: 'active' | 'completed' | 'abandoned' | 'expired'
  checkpoint: number
  checkpoints: Checkpoint[]
  expiresAt: string
  leader: boolean
  members: { name: string; self: boolean; arrived: boolean }[]
}

export type PartySurveyAction =
  | { action: 'view' | 'start' }
  | { action: 'abandon'; surveyId: string }
  | { action: 'check-in'; surveyId: string; checkpoint: number }

const surveyRoute: readonly Checkpoint[] = [
  { ...VERDANT_SETTLEMENT, label: 'Gather at Forest Settlement' },
  { ...EASTERN_WATCH, label: 'Inspect the Eastern Watchtower' },
  { ...VERDANT_SETTLEMENT, label: 'Return to Forest Settlement' },
]

const surveyErrors: Record<string, string> = {
  SURVEY_PARTY_NOT_READY: 'As party leader, finish a ready check with two or three players first.',
  SURVEY_PARTY_BUSY: 'A party member already has an active survey.',
  SURVEY_CHECKPOINT_NOT_REACHED: 'Walk to the current survey point in World before checking in.',
}

export async function updatePartySurvey(
  userId: string,
  characterId: string,
  command: PartySurveyAction,
): Promise<PartySurvey | null> {
  if (command.action === 'start') {
    for (const point of surveyRoute) {
      const sector = resolveSector(point.sectorId)
      if (!sector?.charted || !isWalkable(sector, point)) {
        throw new AurevaneError(
          'PERSISTENCE_UNAVAILABLE',
          'The survey route is unavailable on the current chart.',
        )
      }
    }
  }
  const supabase = createSupabaseAdminClient()
  const { data, error } = await supabase.rpc('update_party_survey_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_action: command.action,
    p_survey_id: 'surveyId' in command ? command.surveyId : null,
    p_checkpoint: 'checkpoint' in command ? command.checkpoint : null,
    p_checkpoints: command.action === 'start' ? surveyRoute : null,
  })
  if (error?.code === '42501') {
    throw new AurevaneError('FORBIDDEN', 'That survey action is unavailable to this character.')
  }
  if (error && Object.hasOwn(surveyErrors, error.message)) {
    throw new AurevaneError('INVALID_REQUEST', surveyErrors[error.message]!)
  }
  if (error || !data)
    throw new AurevaneError(
      'PERSISTENCE_UNAVAILABLE',
      'The expedition board is temporarily unavailable.',
    )
  return (data as { survey: PartySurvey | null }).survey
}
