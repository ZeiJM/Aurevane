import { currentDisciplinePresentation } from '@/lib/discipline-display-name'
import type { DisciplinePresentationMedia } from '@aurevane/game-core/character/discipline-build'
import 'server-only'
import {
  DISCIPLINE_ATLAS,
  type DisciplineAtlasEntry,
  type DisciplineUnlockRule,
} from '@aurevane/game-core/character/discipline-atlas'
import {
  parseNoncombatContentDefinition,
  type AuthoredDiscipline,
} from '@aurevane/game-core/content/authored-content'
import { disciplineAttributePolicyFromCore } from '@aurevane/game-core/character/attribute-allocation'
import {
  FOUNDATION_DISCIPLINES,
  type FoundationBaseAttributes,
  type FoundationAttributeId,
} from '@aurevane/game-core/character/foundation-disciplines'
import { AurevaneError } from '@aurevane/game-core/errors'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
export interface PublishedPrimaryDiscipline {
  media?: DisciplinePresentationMedia
  id: string
  name: string
  summary: string
  profileVersion: number
  definitionVersion: number
  enabledForPrimary: boolean
  enabledForSecondary: boolean
  authoredDefinition: AuthoredDiscipline | null
  nativeUnlock: DisciplineUnlockRule | null
  baseAttributes: FoundationBaseAttributes
  focusAttributes: readonly FoundationAttributeId[]
}
export type PublishedFoundationDiscipline = Omit<
  PublishedPrimaryDiscipline,
  'authoredDefinition' | 'nativeUnlock'
>

export async function loadPublishedPrimaryDisciplines(): Promise<PublishedPrimaryDiscipline[]> {
  const { data, error } = await createSupabaseAdminClient().rpc('get_current_discipline_catalog_v1')
  return parsePublishedPrimaryDisciplines(error ? null : data)
}

function parsePublishedPrimaryDisciplines(
  data: unknown,
  includeRosterLore = true,
): PublishedPrimaryDiscipline[] {
  const unavailable = () =>
    new AurevaneError('PERSISTENCE_UNAVAILABLE', 'The current Discipline catalogue is unavailable.')
  if (!Array.isArray(data)) throw unavailable()
  return data.map((row: Record<string, unknown>) => {
    if (
      typeof row.discipline_id !== 'string' ||
      typeof row.name !== 'string' ||
      typeof row.summary !== 'string' ||
      typeof row.enabled_for_primary !== 'boolean' ||
      typeof row.enabled_for_secondary !== 'boolean' ||
      !Number.isSafeInteger(row.profile_version) ||
      !Number.isSafeInteger(row.definition_version)
    )
      throw unavailable()
    const policy = disciplineAttributePolicyFromCore(
      row.discipline_id,
      row.profile_version as number,
      row.core_base_attributes,
      row.focus_attributes,
      row.off_focus_cap,
    )
    if (!policy) throw unavailable()
    const authoredDefinition =
      row.authored_definition == null
        ? null
        : (parseNoncombatContentDefinition(
            'discipline',
            row.authored_definition,
          ) as AuthoredDiscipline)
    if (
      authoredDefinition &&
      (authoredDefinition.id !== row.discipline_id ||
        authoredDefinition.contentVersion !== row.definition_version ||
        !authoredDefinition.atlas)
    )
      throw unavailable()
    const presentation = currentDisciplinePresentation(row.discipline_id, row.name)
    return {
      ...(authoredDefinition ? { media: authoredDefinition.media } : {}),
      enabledForPrimary: row.enabled_for_primary,
      enabledForSecondary: row.enabled_for_secondary,
      authoredDefinition,
      nativeUnlock: (row.native_unlock ?? null) as DisciplineUnlockRule | null,
      id: row.discipline_id,
      name: presentation?.name ?? row.name,
      summary: (includeRosterLore ? presentation?.description : undefined) ?? row.summary,
      profileVersion: row.profile_version as number,
      definitionVersion: row.definition_version as number,
      baseAttributes: policy.baseAttributes,
      focusAttributes: policy.focusAttributes,
    }
  })
}
const starterOrder = new Map<string, number>(
  FOUNDATION_DISCIPLINES.map((discipline, index) => [discipline.id, index]),
)

export async function loadPublishedFoundations(
  userId: string,
): Promise<PublishedFoundationDiscipline[]> {
  const { data, error } = await createSupabaseAdminClient().rpc(
    'get_character_creation_catalog_v1',
    {
      p_user_id: userId,
    },
  )
  // The creation grid uses the compact catalogue summaries alongside the new names.
  return parsePublishedPrimaryDisciplines(error ? null : data, false)
    .sort(
      (a, b) =>
        (starterOrder.get(a.id) ?? starterOrder.size) -
        (starterOrder.get(b.id) ?? starterOrder.size),
    )
    .map((row) => ({
      ...(row.media ? { media: row.media } : {}),
      id: row.id,
      name: row.name,
      summary: row.summary,
      profileVersion: row.profileVersion,
      definitionVersion: row.definitionVersion,
      enabledForPrimary: row.enabledForPrimary,
      enabledForSecondary: row.enabledForSecondary,
      baseAttributes: row.baseAttributes,
      focusAttributes: row.focusAttributes,
    }))
}

export async function loadPublishedDisciplineAtlas(): Promise<DisciplineAtlasEntry[]> {
  const current = await loadPublishedPrimaryDisciplines()
  return [
    ...current.map((row) => {
      const authored = row.authoredDefinition
      if (authored?.atlas)
        return {
          ...(row.media ? { media: row.media } : {}),
          id: row.id,
          name: row.name,
          summary: row.summary,
          publication: 'published' as const,
          ...authored.atlas,
          unlock: authored.unlock,
        }
      const native = DISCIPLINE_ATLAS.find((entry) => entry.id === row.id)
      if (!native || !row.nativeUnlock)
        throw new AurevaneError(
          'PERSISTENCE_UNAVAILABLE',
          'Discipline Atlas metadata is unavailable.',
        )
      return {
        ...native,
        ...(row.media ? { media: row.media } : {}),
        name: row.name,
        summary: row.summary,
        unlock: row.nativeUnlock,
        publication: 'published' as const,
      }
    }),
    ...DISCIPLINE_ATLAS.filter(
      (entry) => entry.publication === 'planned' && !current.some((row) => row.id === entry.id),
    ),
  ]
}
