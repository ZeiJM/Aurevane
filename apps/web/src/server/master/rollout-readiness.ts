import 'server-only'

import { AurevaneError } from '@aurevane/game-core/errors'

import { createSupabaseAdminClient } from '@/lib/supabase/admin'

export const rolloutFeatures = {
  ranked: 'Ranked Arena Queue and standings',
  workshop: 'Crafting Workshop',
  professions: 'Profession apprenticeships',
  guilds: 'Guilds',
  nations: 'Nation allegiance and campaigns',
  parties: 'Cooperative parties',
  surveys: 'Shared survey expeditions',
  vowbond: 'Vowbond',
} as const

const featureKeys = Object.keys(rolloutFeatures) as (keyof typeof rolloutFeatures)[]
type InterfaceStatus = 'installed' | 'missing' | 'permission-mismatch'
type FeatureReadiness = { id: keyof typeof rolloutFeatures; status: InterfaceStatus }

export async function readRolloutReadiness(userId: string): Promise<
  | { status: 'unavailable' }
  | {
      status: 'available'
      features: FeatureReadiness[]
    }
> {
  const { data, error } = await createSupabaseAdminClient().rpc(
    'read_master_rollout_readiness_v1',
    {
      p_user_id: userId,
    },
  )
  if (error?.code === '42501') {
    throw new AurevaneError('FORBIDDEN', 'Only the Game Owner can read rollout readiness.')
  }
  if (error || !data || typeof data !== 'object' || Array.isArray(data)) {
    return { status: 'unavailable' }
  }
  const features: FeatureReadiness[] = []
  for (const id of featureKeys) {
    const status: unknown = data[id]
    if (status !== 'installed' && status !== 'missing' && status !== 'permission-mismatch') {
      return { status: 'unavailable' }
    }
    features.push({ id, status })
  }
  return { status: 'available', features }
}
