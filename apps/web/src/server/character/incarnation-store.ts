import 'server-only'

import type { AbilityDefinition } from '@aurevane/game-core/combat/combat-definition'
import {
  defaultIncarnationAbility,
  isImplementedIncarnationId,
  parseIncarnationAbility,
  type ImplementedIncarnationId,
} from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { AurevaneError } from '@aurevane/game-core/errors'
import {
  parseAuthoredIncarnationPresentation,
  type AuthoredIncarnationPresentation,
} from '@aurevane/game-core/content/incarnation-roster'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getOptionalPublicSupabaseConfig } from '@/lib/supabase/config'

export interface PublishedIncarnation {
  readonly id: ImplementedIncarnationId
  readonly version: number
  readonly definition: AbilityDefinition
  readonly presentation?: AuthoredIncarnationPresentation
}
export interface IncarnationPublication extends PublishedIncarnation {
  readonly enabled: boolean
}

export async function readIncarnationTechniquePool(characterId: string) {
  const { data, error } = await createSupabaseAdminClient().rpc(
    'read_incarnation_technique_pool_v1',
    {
      p_character_id: characterId,
    },
  )
  if (error || !Array.isArray(data))
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Incarnation Skill pool is unavailable.')
  return data.map((row) => {
    if (
      typeof row.skill_id !== 'string' ||
      typeof row.eligibility_id !== 'string' ||
      !Number.isSafeInteger(row.content_version) ||
      row.content_version < 1
    )
      throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Invalid Incarnation Skill pool entry.')
    return {
      skillId: row.skill_id as string,
      contentVersion: row.content_version as number,
      eligibilityId: row.eligibility_id as string,
    }
  })
}

function parseRow(value: unknown, minimumVersion = 1): PublishedIncarnation {
  if (!value || typeof value !== 'object')
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Invalid Incarnation record.')
  const row = value as { id?: unknown; version?: unknown; definition?: unknown }
  if (
    !isImplementedIncarnationId(row.id) ||
    typeof row.version !== 'number' ||
    !Number.isSafeInteger(row.version) ||
    row.version < minimumVersion ||
    !row.definition ||
    typeof row.definition !== 'object' ||
    Array.isArray(row.definition)
  )
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Invalid Incarnation identity or version.')
  const { presentation, ...definition } = row.definition as Record<string, unknown>
  const authored = parseAuthoredIncarnationPresentation(presentation, row.id)
  return {
    id: row.id,
    version: row.version,
    definition: parseIncarnationAbility(definition, `incarnation.${row.id}`),
    ...(authored === undefined ? {} : { presentation: authored }),
  }
}

export function incarnationTrialsEnabled() {
  const environment = getOptionalPublicSupabaseConfig()?.environment
  return (
    environment === 'staging' ||
    environment === 'local' ||
    (environment === 'production' && process.env.AUREVANE_INCARNATION_TRIALS === '1')
  )
}

export async function selectCharacterIncarnationTrial(
  userId: string,
  characterId: string,
  id: ImplementedIncarnationId,
) {
  const { error } = await createSupabaseAdminClient().rpc('select_character_incarnation_trial_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_incarnation_id: id,
  })
  if (error?.code === '42501')
    throw new AurevaneError('INVALID_REQUEST', 'The selected character is unavailable.')
  if (error) throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Could not switch Incarnations.')
}

export async function readCharacterIncarnation(
  characterId: string,
): Promise<PublishedIncarnation | null> {
  const admin = createSupabaseAdminClient()
  const [{ data, error }, trial] = await Promise.all([
    admin.rpc('read_character_incarnation_v1', { p_character_id: characterId }),
    incarnationTrialsEnabled()
      ? admin.rpc('read_character_incarnation_trial_v1', { p_character_id: characterId })
      : null,
  ])
  if (trial?.error && trial.error.code !== 'PGRST202')
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Incarnation selection is unavailable.')
  if (isImplementedIncarnationId(trial?.data))
    return { id: trial.data, version: 1, definition: defaultIncarnationAbility(trial.data) }
  if (error?.code === 'PGRST202') return null
  if (error)
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Incarnation authority is unavailable.')
  return data == null ? null : parseRow(data)
}
export async function listIncarnationPublications(): Promise<IncarnationPublication[]> {
  const { data, error } = await createSupabaseAdminClient().rpc('list_incarnation_versions_v1')
  if (error || !Array.isArray(data))
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Incarnation publications are unavailable.')
  return data.map((row) => ({ ...parseRow(row), enabled: row.enabled === true }))
}
export async function listIncarnationDrafts(authorId: string): Promise<IncarnationPublication[]> {
  const { data, error } = await createSupabaseAdminClient().rpc('list_incarnation_drafts_v1', {
    p_author_user_id: authorId,
  })
  if (error || !Array.isArray(data))
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Incarnation drafts are unavailable.')
  return data.map((row) => ({ ...parseRow(row, 0), enabled: row.enabled === true }))
}
export async function publishIncarnation(input: {
  draft?: boolean
  authorId: string
  id: ImplementedIncarnationId
  definition: unknown
  presentation?: unknown
  enabled: boolean
  expectedVersion: number
}) {
  let definition: AbilityDefinition
  let presentation: AuthoredIncarnationPresentation | undefined
  try {
    definition = parseIncarnationAbility(input.definition, `incarnation.${input.id}`)
    presentation = parseAuthoredIncarnationPresentation(input.presentation, input.id)
  } catch (error) {
    throw new AurevaneError(
      'INVALID_REQUEST',
      error instanceof Error ? error.message : 'Invalid Incarnation definition.',
    )
  }
  const { data, error } = await createSupabaseAdminClient().rpc(
    input.draft ? 'save_incarnation_draft_v1' : 'publish_incarnation_version_v1',
    {
      p_author_user_id: input.authorId,
      p_incarnation_id: input.id,
      p_definition: presentation === undefined ? definition : { ...definition, presentation },
      p_enabled: input.enabled,
      p_expected_version: input.expectedVersion,
    },
  )
  if (error?.code === 'PT409')
    throw new AurevaneError(
      'STALE_VERSION',
      'This Incarnation changed. Refresh its versions and retry.',
    )
  if (error || (!input.draft && typeof data !== 'number'))
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Could not publish the Incarnation.')
  return {
    id: input.id,
    definition,
    ...(presentation === undefined ? {} : { presentation }),
    version: input.draft ? input.expectedVersion : Number(data),
    enabled: input.enabled,
  }
}
export async function assignCharacterIncarnation(input: {
  authorId: string
  characterId: string
  id: ImplementedIncarnationId | null
  version: number | null
}) {
  const { error } = await createSupabaseAdminClient().rpc('assign_character_incarnation_v1', {
    p_author_user_id: input.authorId,
    p_character_id: input.characterId,
    p_incarnation_id: input.id,
    p_content_version: input.version,
  })
  if (error?.code === '22023' || error?.code === '23503')
    throw new AurevaneError(
      'INVALID_REQUEST',
      'Choose an existing character and enabled Incarnation version.',
    )
  if (error)
    throw new AurevaneError(
      'PERSISTENCE_UNAVAILABLE',
      'Could not update the character’s Incarnation.',
    )
}
