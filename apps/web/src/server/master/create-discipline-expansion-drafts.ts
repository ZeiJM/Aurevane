import 'server-only'
import {
  DISCIPLINE_EXPANSION,
  EXPANSION_PAIRED_RESONANCES,
} from '@aurevane/game-core/content/discipline-expansion'
import { AurevaneError } from '@aurevane/game-core/errors'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export async function createDisciplineExpansionDrafts(actorUserId: string) {
  const { data, error } = await createSupabaseAdminClient().rpc(
    'create_discipline_expansion_drafts_v2',
    {
      p_actor_user_id: actorUserId,
      p_packs: DISCIPLINE_EXPANSION,
      p_pair_resonances: EXPANSION_PAIRED_RESONANCES,
    },
  )
  if (error?.code === '42501')
    throw new AurevaneError('FORBIDDEN', 'Only the Game Owner can add these drafts.')
  if (error?.code === 'PT409' && error.message === 'DISCIPLINE_EXPANSION_IDENTITY_CONFLICT')
    throw new AurevaneError(
      'IDEMPOTENCY_CONFLICT',
      'Some expansion records already exist. Open them in Game Content to review their current state.',
    )
  if (
    error ||
    typeof data?.created !== 'boolean' ||
    data?.firstDisciplineId !== DISCIPLINE_EXPANSION[0]?.discipline.id
  )
    throw new AurevaneError(
      'PERSISTENCE_UNAVAILABLE',
      'The Discipline expansion drafts could not be added.',
    )
  return { created: data.created as boolean, firstDisciplineId: data.firstDisciplineId as string }
}
