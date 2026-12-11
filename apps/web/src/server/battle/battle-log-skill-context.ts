import { itemActionMedia } from '@aurevane/game-core/content/items'
import { equipmentBehaviorActionId } from '@aurevane/game-core/combat/combat-equipment'
import 'server-only'

import type { CapturedCombatAbilitySource } from '@aurevane/game-core/combat/combat-behavior-capture'
import { contentArtworkKey } from '@aurevane/game-core/combat/content-media'
import { PV1F_BASIC_ATTACK_ID } from '@aurevane/game-core/combat/pv1f-skills'

import type { BattleEventRecord } from '@aurevane/db/battle-session'
import {
  resolveMatureSkillVersion,
  type MatureSkillDefinition,
} from '@aurevane/game-core/combat/mature-skills'
import { combatTagPayloadExplanation } from '@aurevane/game-core/combat/combat-tag-registry'
import {
  abilityPresentationValues,
  abilityPresentationTextIssues,
  renderAbilityPresentationText,
  battleFlavorTemplateIssues,
  defaultSkillBattleText,
} from '@aurevane/game-core/combat/battle-narration'
import { resolveEssenceForBuild, essenceCombatSkill } from '@aurevane/game-core/combat/essence'
import {
  resolveResonanceForPair,
  type ResonanceSnapshotReference,
} from '@aurevane/game-core/combat/resonance'
import type { CombatEffectOrigin } from '@aurevane/game-core/combat/actions'
import {
  skillDisplayName,
  skillEffectDescription,
} from '../../components/character/skill-detail-presentation'
import type { CombatContentResolver } from '../combat/combat-content-resolver'
import type { BattleBuildAuthoritySnapshot } from './battle-build-authority'
import type { BattleLogEntry, BattleLogView } from './battle-log-service'

type SkillReference = { skillId: string; contentVersion: number; sourceDisciplineId?: string }
type SkillContext = NonNullable<BattleLogEntry['actionContext']>
type ContextResolver = Pick<
  CombatContentResolver,
  | 'resolvePinnedSkillDefinition'
  | 'resolvePinnedEssenceDefinition'
  | 'resolvePinnedResonanceDefinition'
>

function contextualText(definition: {
  presentation?: import('@aurevane/game-core/combat/battle-narration').AbilityPresentationText
}): Pick<SkillContext, 'presentation'> {
  if (!definition.presentation || abilityPresentationTextIssues(definition).length) return {}
  return {
    presentation: { ...definition.presentation, values: abilityPresentationValues(definition) },
  }
}

function safeFlavor(flavor: string | undefined): string | null {
  return battleFlavorTemplateIssues(flavor).length === 0 ? flavor! : null
}

function pinnedSkillDescription(definition: MatureSkillDefinition): string {
  if (Object.hasOwn(definition, 'ability')) {
    const effects = definition.ability!.behaviors.flatMap((behavior) => behavior.effects)
    const authored =
      definition.effectDescriptions?.length === effects.length
        ? definition.effectDescriptions
        : undefined
    // Recorded context cannot infer an inherited timing policy from today's global rules.
    return effects
      .map(
        (effect, index) => authored?.[index] ?? combatTagPayloadExplanation(effect.payload).concise,
      )
      .join(' · ')
  }
  return definition.effects
    .map(
      (effect, index) =>
        definition.effectDescriptions?.[index] ??
        skillEffectDescription(effect, { legacyReflectBarrier: true }),
    )
    .join(' ')
}

function eventObject(record: BattleEventRecord): Record<string, unknown> | null {
  return record.event && typeof record.event === 'object' && !Array.isArray(record.event)
    ? (record.event as Record<string, unknown>)
    : null
}

/** Periodic source IDs reach enrichment only after viewer projection has proven attribution. */
function recordedActionId(entry: BattleLogEntry, event: Record<string, unknown>): string | null {
  const candidate =
    entry.periodicStatusId && event.statusId === entry.periodicStatusId
      ? (event.sourceActionId ?? event.actionId)
      : event.actionId
  return typeof candidate === 'string' ? candidate : null
}

function recordKey(record: Pick<BattleEventRecord, 'battleVersion' | 'eventIndex'>): string {
  return `${record.battleVersion}:${record.eventIndex}`
}

function referenceKey(reference: SkillReference): string {
  return `${reference.skillId}@${reference.contentVersion}`
}

function precedes(
  earlier: Pick<BattleEventRecord, 'battleVersion' | 'eventIndex'>,
  later: Pick<BattleEventRecord, 'battleVersion' | 'eventIndex'>,
): boolean {
  return (
    earlier.battleVersion < later.battleVersion ||
    (earlier.battleVersion === later.battleVersion && earlier.eventIndex <= later.eventIndex)
  )
}

/** Enrichment receives only projected history; hidden commands cannot trigger content reads. */
export async function attachRecordedBattleLogSkillContext(
  view: BattleLogView,
  projected: readonly BattleEventRecord[],
  authority: BattleBuildAuthoritySnapshot | undefined,
  resolver?: ContextResolver,
  captures: readonly CapturedCombatAbilitySource[] = [],
): Promise<BattleLogView> {
  const records = new Map(projected.map((record) => [recordKey(record), record]))
  // Keep the single preparation outcome; its paired cast receipt could identify
  // the hidden family through a pinned Skill report or authored name.
  const reversalPreparations = new Set(
    projected.flatMap((record) => {
      const event = eventObject(record)
      return event?.event === 'reversal_prepared'
        ? [JSON.stringify([record.battleVersion, event.combatantId, event.actionId])]
        : []
    }),
  )
  const matchingReversalPreparation = (entry: BattleLogEntry) =>
    reversalPreparations.has(
      JSON.stringify([entry.battleVersion, entry.actorCombatantId, entry.actionId]),
    )
  view = {
    ...view,
    entries: view.entries
      .filter(
        (entry) => entry.eventType !== 'combat_action_used' || !matchingReversalPreparation(entry),
      )
      .map((entry) =>
        entry.eventType === 'reversal_prepared' || matchingReversalPreparation(entry)
          ? {
              ...entry,
              actionId: null,
              actionLabel: 'Reversal',
              actionContext: undefined,
              effectOrigin: undefined,
              ...(entry.eventType === 'reversal_prepared'
                ? {
                    message: 'Reversal prepared.',
                    messageTemplate: '{actor} prepares a Reversal.',
                    templateValues: {},
                    headline: 'Reversal',
                  }
                : {}),
            }
          : entry,
      ),
  }
  view = {
    ...view,
    entries: view.entries.map((entry) => {
      const record = records.get(recordKey(entry))
      const event = record ? eventObject(record) : null
      if (
        !entry.actorCombatantId ||
        !entry.actionId ||
        !event ||
        recordedActionId(entry, event) !== entry.actionId
      )
        return entry
      if (
        entry.eventType === 'combat_action_used' &&
        typeof event.incarnationBehaviorId === 'string'
      ) {
        const display = incarnationPresentation(entry.actionId, event.incarnationBehaviorId)
        if (display)
          return {
            ...entry,
            actionLabel: display.name,
            actionContext: {
              family: display.family,
              skillId: entry.actionId,
              contentId: `incarnation.${display.id}`,
              contentVersion:
                typeof event.incarnationContentVersion === 'number'
                  ? event.incarnationContentVersion
                  : 1,
              name: display.name,
              artworkKey: `incarnation.${typeof event.incarnationArtworkId === 'string' ? event.incarnationArtworkId : display.artId}.art.v1`,
              description: '',
              flavor: null,
              battleText: '{actor} uses {ability}.',
            },
          }
      }
      const equipment = captures.filter(
        (source) =>
          source.ownerCombatantId === entry.actorCombatantId &&
          source.equipment &&
          source.definition.behaviors.some(
            (behavior) =>
              equipmentBehaviorActionId(source.equipment!, behavior.id) === entry.actionId,
          ),
      )
      if (equipment.length === 1) {
        const captured = equipment[0]!.equipment!
        const item = captured.unit.item
        const role = (['attack', 'support', 'use'] as const).find(
          (role) =>
            captured.roles[role] &&
            equipmentBehaviorActionId(captured, captured.roles[role]!) === entry.actionId,
        )
        const media = itemActionMedia(item, role ?? 'attack')
        return {
          ...entry,
          actionContext: {
            family: 'skill' as const,
            skillId: entry.actionId,
            contentId: item.id,
            contentVersion: item.contentVersion,
            name: role === 'support' ? item.actions!.support!.name : item.name,
            ...(contentArtworkKey({ ...media, iconKey: media.artworkId })
              ? { artworkKey: contentArtworkKey({ ...media, iconKey: media.artworkId })! }
              : {}),
            description: item.description,
            flavor: null,
            battleText: '{actor} uses {ability}.',
          },
        }
      }
      const id = entry.actionId === PV1F_BASIC_ATTACK_ID ? 'unarmed.basic' : entry.actionId
      const matches = captures.filter(
        (source) =>
          source.ownerCombatantId === entry.actorCombatantId &&
          source.sourceKind === 'basic' &&
          source.abilityId === id &&
          source.basic,
      )
      // Ambiguous historical captures have no exact per-event version receipt: leave unavailable.
      if (matches.length !== 1) return entry
      const basic = matches[0]!.basic!
      if (!basic.enabled) return entry
      return {
        ...entry,
        actionContext: {
          family: 'skill' as const,
          skillId: basic.id,
          contentId: basic.id,
          contentVersion: basic.contentVersion,
          name: basic.name,
          ...contextualText(basic),
          description:
            renderAbilityPresentationText(basic, 'public', { ability: basic.name }) ??
            basic.description,
          flavor: null,
          battleText:
            basic.presentation?.activation ??
            safeFlavor(basic.battleText) ??
            '{actor} uses {ability}.',
        },
      }
    }),
  }
  if (!authority) return view
  const referencesByEntry = new Map<BattleLogEntry, SkillReference>()
  const uniqueReferences = new Map<string, SkillReference>()
  for (const entry of view.entries) {
    if (!entry.actionId || !entry.actorCombatantId) continue
    const record = records.get(recordKey(entry))
    const event = record ? eventObject(record) : null
    if (!record || !event) continue
    const actionId = recordedActionId(entry, event)
    const reference =
      actionId === entry.actionId
        ? authority.combatants
            .find((combatant) => combatant.combatantId === entry.actorCombatantId)
            ?.disciplineSkills.find((skill) => skill.skillId === entry.actionId)
        : undefined
    if (!reference || reference.skillId !== entry.actionId) continue
    referencesByEntry.set(entry, reference)
    uniqueReferences.set(referenceKey(reference), reference)
  }

  const contexts = new Map<string, SkillContext>()
  const sourceDisciplines = new Map<string, string>()
  // At most one lookup per visible pinned identity. Four workers bound fan-out across the complete history.
  const pending = [...uniqueReferences.values()]
  let nextIndex = 0
  await Promise.all(
    Array.from({ length: Math.min(4, pending.length) }, async () => {
      while (nextIndex < pending.length) {
        const reference = pending[nextIndex++]!
        try {
          const definition =
            authority.catalogVersion === 3
              ? await resolver?.resolvePinnedSkillDefinition(
                  reference.skillId,
                  reference.contentVersion,
                )
              : resolveMatureSkillVersion(reference.skillId, reference.contentVersion)
          if (
            !definition ||
            !definition.enabled ||
            definition.id !== reference.skillId ||
            definition.contentVersion !== reference.contentVersion
          )
            continue
          contexts.set(referenceKey(reference), {
            family: 'skill',
            skillId: definition.id,
            contentVersion: definition.contentVersion,
            name: skillDisplayName(definition),
            ...contextualText(definition),
            description:
              renderAbilityPresentationText(definition, 'public', {
                ability: skillDisplayName(definition),
              }) ?? pinnedSkillDescription(definition),
            flavor: safeFlavor(definition.flavorLine),
            battleText:
              definition.presentation?.activation ??
              safeFlavor(definition.battleText) ??
              defaultSkillBattleText(definition),
          })
          sourceDisciplines.set(referenceKey(reference), definition.sourceDisciplineId)
        } catch {
          // Optional content enrichment must not make recorded authoritative results unavailable.
        }
      }
    }),
  )

  const skillView = {
    ...view,
    entries: view.entries.map((entry) => {
      const reference = referencesByEntry.get(entry)
      const actionContext = reference ? contexts.get(referenceKey(reference)) : undefined
      if (!actionContext) return entry
      if (
        reference?.sourceDisciplineId &&
        sourceDisciplines.get(referenceKey(reference)) !== reference.sourceDisciplineId
      )
        return entry
      return { ...entry, actionContext }
    }),
  }
  const extensionView = await attachRecordedBuildExtensionContext(
    skillView,
    projected,
    authority,
    resolver,
    captures,
  )
  const summonView = await attachRecordedSummonSkillContext(
    extensionView,
    projected,
    authority,
    resolver,
    captures,
  )
  return {
    ...summonView,
    entries: summonView.entries.map((entry) => {
      const record = records.get(recordKey(entry))
      const effectOrigin = record ? verifiedRecordedEffectOrigin(entry, record, authority) : null
      const actorIdentity =
        (entry.actionContext || entry.actionId === 'battle.lowered-guard.apply') &&
        entry.actorCombatantId
          ? authority.combatants.find(
              (combatant) => combatant.combatantId === entry.actorCombatantId,
            )?.narratorIdentity
          : undefined
      const targetIdentity =
        actorIdentity && entry.targetCombatantId
          ? authority.combatants.find(
              (combatant) => combatant.combatantId === entry.targetCombatantId,
            )?.narratorIdentity
          : undefined
      return {
        ...entry,
        ...(effectOrigin ? { effectOrigin } : {}),
        ...(actorIdentity && entry.actionId === 'battle.lowered-guard.apply'
          ? { actorNarrator: { ...actorIdentity } }
          : {}),
        ...(actorIdentity && entry.actionContext
          ? {
              actionContext: {
                ...entry.actionContext,
                ...(record && typeof eventObject(record)?.triggeringActorId === 'string'
                  ? { triggeringActorId: eventObject(record)!.triggeringActorId as string }
                  : {}),
                narrator: {
                  actor: { ...actorIdentity },
                  ...(targetIdentity ? { target: { ...targetIdentity } } : {}),
                },
              },
            }
          : {}),
      }
    }),
  }
}

/** Origin attribution is a receipt, never guessed from matching amounts or current content. */
export function verifiedRecordedEffectOrigin(
  entry: BattleLogEntry,
  record: BattleEventRecord,
  authority: BattleBuildAuthoritySnapshot,
): CombatEffectOrigin | null {
  const event = eventObject(record)
  const candidate = event?.effectOrigin
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    Array.isArray(candidate) ||
    !event ||
    !recordedActionId(entry, event) ||
    !entry.actorCombatantId
  )
    return null
  const origin = candidate as Record<string, unknown>
  if (
    Object.keys(origin).some((key) => !['family', 'contentId', 'contentVersion'].includes(key)) ||
    typeof origin.contentId !== 'string' ||
    !Number.isSafeInteger(origin.contentVersion) ||
    (origin.contentVersion as number) < 1
  )
    return null
  const actionId = recordedActionId(entry, event)!
  const build = authority.combatants.find(
    (combatant) => combatant.combatantId === entry.actorCombatantId,
  )
  const skill = build?.disciplineSkills.find((reference) => reference.skillId === actionId)
  const essence = build?.extensions.essence
  const resonance = build?.extensions.resonance
  let valid = false
  if (origin.family === 'skill') {
    valid = skill?.skillId === origin.contentId && skill?.contentVersion === origin.contentVersion
  } else if (origin.family === 'essence') {
    valid =
      essence?.skillId === actionId &&
      essence?.essenceId === origin.contentId &&
      essence?.contentVersion === origin.contentVersion
  } else if (origin.family === 'resonance') {
    valid =
      Boolean(skill || essence?.skillId === actionId) &&
      resonance?.resonanceId === origin.contentId &&
      resonance?.contentVersion === origin.contentVersion
  }
  return valid
    ? {
        family: origin.family as CombatEffectOrigin['family'],
        contentId: origin.contentId,
        contentVersion: origin.contentVersion as number,
      }
    : null
}

async function attachRecordedBuildExtensionContext(
  view: BattleLogView,
  projected: readonly BattleEventRecord[],
  authority: BattleBuildAuthoritySnapshot,
  resolver?: ContextResolver,
  captures: readonly CapturedCombatAbilitySource[] = [],
): Promise<BattleLogView> {
  const records = new Map(projected.map((record) => [recordKey(record), record]))
  const builds = new Map(authority.combatants.map((build) => [build.combatantId, build]))
  type Build = BattleBuildAuthoritySnapshot['combatants'][number]
  const pending = new Map<string, { family: 'essence' | 'resonance'; build: Build }>()
  const keys = new Map<BattleLogEntry, string>()
  for (const entry of view.entries) {
    if (!entry.actorCombatantId || !entry.actionId || entry.actionContext) continue
    const build = builds.get(entry.actorCombatantId)
    const record = records.get(recordKey(entry))
    const event = record ? eventObject(record) : null
    if (!build || !event) continue
    const essence = build.extensions.essence
    const resonance = build.extensions.resonance
    let family: 'essence' | 'resonance'
    let id: string
    let version: number
    if (
      essence &&
      recordedActionId(entry, event) === essence.skillId &&
      entry.actionId === essence.skillId
    ) {
      family = 'essence'
      id = essence.essenceId
      version = essence.contentVersion
    } else if (
      resonance &&
      entry.actionId === resonance.resonanceId &&
      ((event.event === 'resonance_activated' &&
        event.actorId === build.combatantId &&
        event.resonanceId === resonance.resonanceId &&
        event.contentVersion === resonance.contentVersion) ||
        (recordedActionId(entry, event) === resonance.resonanceId &&
          (event.contentVersion === undefined ||
            event.contentVersion === resonance.contentVersion) &&
          capturedResonanceMatches(captures, build.combatantId, resonance)))
    ) {
      family = 'resonance'
      id = resonance.resonanceId
      version = resonance.contentVersion
    } else continue
    // Include build identity so content cannot be borrowed across a mismatched Discipline pair.
    const key = `${family}:${id}@${version}:${build.combatantId}`
    pending.set(key, { family, build })
    keys.set(entry, key)
  }

  const contexts = new Map<string, SkillContext>()
  const lookups = [...pending.entries()]
  let nextIndex = 0
  await Promise.all(
    Array.from({ length: Math.min(4, lookups.length) }, async () => {
      while (nextIndex < lookups.length) {
        const [key, { family, build }] = lookups[nextIndex++]!
        const primary = build.primary.disciplineId
        const secondary = build.secondary?.disciplineId ?? null
        try {
          if (family === 'essence') {
            const reference = build.extensions.essence!
            const definition =
              authority.catalogVersion === 3
                ? await resolver?.resolvePinnedEssenceDefinition?.(
                    primary,
                    secondary,
                    reference.essenceId,
                    reference.contentVersion,
                  )
                : resolveEssenceForBuild(primary, secondary, reference.contentVersion)
            if (
              !definition?.enabled ||
              !definition.skill.enabled ||
              definition.essenceId !== reference.essenceId ||
              definition.contentVersion !== reference.contentVersion ||
              definition.sourceDisciplineId !== reference.sourceDisciplineId ||
              definition.skill.id !== reference.skillId ||
              definition.skill.contentVersion !== reference.skillContentVersion ||
              definition.skill.sourceDisciplineId !== reference.sourceDisciplineId
            )
              continue
            contexts.set(key, {
              family,
              contentId: definition.essenceId,
              skillId: definition.skill.id,
              contentVersion: definition.contentVersion,
              name: definition.name,
              ...contextualText(definition.skill),
              description:
                renderAbilityPresentationText(definition.skill, 'public', {
                  ability: definition.name,
                }) ?? definition.description,
              flavor: safeFlavor(definition.flavorLine),
              battleText:
                definition.skill.presentation?.activation ??
                safeFlavor(definition.skill.battleText) ??
                defaultSkillBattleText(essenceCombatSkill(definition)),
            })
          } else {
            const reference = build.extensions.resonance!
            const definition =
              authority.catalogVersion === 3
                ? await resolver?.resolvePinnedResonanceDefinition?.(
                    primary,
                    secondary,
                    reference.resonanceId,
                    reference.contentVersion,
                  )
                : resolveResonanceForPair(primary, secondary, reference.contentVersion)
            if (
              !definition?.enabled ||
              definition.id !== reference.resonanceId ||
              definition.contentVersion !== reference.contentVersion ||
              definition.disciplinePair[0] !== reference.disciplinePair[0] ||
              definition.disciplinePair[1] !== reference.disciplinePair[1]
            )
              continue
            contexts.set(key, {
              family,
              contentId: definition.id,
              skillId: definition.id,
              contentVersion: definition.contentVersion,
              name: definition.name,
              ...(definition.media?.artwork
                ? { artworkKey: contentArtworkKey(definition.media)! }
                : {}),
              ...contextualText(definition),
              description:
                renderAbilityPresentationText(definition, 'public', { ability: definition.name }) ??
                definition.description,
              battleText: definition.presentation?.activation,
              flavor: safeFlavor(definition.flavorLine),
            })
          }
        } catch {
          // Optional presentation content never prevents access to authorized recorded outcomes.
        }
      }
    }),
  )
  return {
    ...view,
    entries: view.entries.map((entry) => {
      const key = keys.get(entry)
      const actionContext = key ? contexts.get(key) : undefined
      return actionContext ? { ...entry, actionContext } : entry
    }),
  }
}

/** Canonical receipts omit a version; the exact frozen build and unique pair capture must agree. */
function capturedResonanceMatches(
  captures: readonly CapturedCombatAbilitySource[],
  ownerCombatantId: string,
  reference: ResonanceSnapshotReference,
): boolean {
  const sources = captures.filter(
    (source) =>
      source.ownerCombatantId === ownerCombatantId &&
      source.sourceKind === 'resonance' &&
      source.abilityId === reference.resonanceId,
  )
  return (
    sources.length === 1 &&
    sources[0]!.contentVersion === reference.contentVersion &&
    sources[0]!.sourceInstanceId ===
      JSON.stringify([
        'resonance',
        ownerCombatantId,
        ...reference.disciplinePair,
        reference.resonanceId,
        reference.contentVersion,
      ])
  )
}

/** Visible spawn receipts pin ability names/text even after a summon is removed from live state. */
async function attachRecordedSummonSkillContext(
  view: BattleLogView,
  projected: readonly BattleEventRecord[],
  authority: BattleBuildAuthoritySnapshot,
  resolver?: ContextResolver,
  captures: readonly CapturedCombatAbilitySource[] = [],
): Promise<BattleLogView> {
  const sources = new Map<
    string,
    {
      record: BattleEventRecord
      ownerCombatantId?: string
      skillId: string
      version: number
      profileId: string
    }
  >()
  for (const record of projected) {
    const event = eventObject(record)
    if (
      event?.event !== 'summon_spawned' ||
      typeof event.combatantId !== 'string' ||
      typeof event.sourceSkillId !== 'string' ||
      typeof event.sourceSkillVersion !== 'number' ||
      typeof event.profileId !== 'string'
    )
      continue
    sources.set(event.combatantId, {
      record,
      ownerCombatantId:
        typeof event.ownerCombatantId === 'string' ? event.ownerCombatantId : undefined,
      skillId: event.sourceSkillId,
      version: event.sourceSkillVersion,
      profileId: event.profileId,
    })
  }
  const contexts = new Map<string, SkillContext>()
  const identities = new Map<string, { name: string }>()
  const activeSources = new Set(
    view.entries.flatMap((entry) => [entry.actorCombatantId, entry.targetCombatantId]),
  )
  const pending = [...sources.entries()].filter(([id]) => activeSources.has(id))
  let nextIndex = 0
  await Promise.all(
    Array.from({ length: Math.min(4, pending.length) }, async () => {
      while (nextIndex < pending.length) {
        const [id, source] = pending[nextIndex++]!
        try {
          // Invocation is a captured Basic action, not a catalogue Mature Skill.
          // The visible spawn pins its exact owner/version; never borrow today's profile.
          const capturedBasics = captures.filter(
            (capture) =>
              capture.sourceKind === 'basic' &&
              capture.ownerCombatantId === source.ownerCombatantId &&
              capture.abilityId === source.skillId &&
              capture.contentVersion === source.version,
          )
          if (capturedBasics.length > 1) continue
          const capturedBasic = capturedBasics[0]
          if (capturedBasic?.basic?.enabled === false) continue
          const definition = capturedBasic
            ? undefined
            : authority.catalogVersion === 3
              ? await resolver?.resolvePinnedSkillDefinition(source.skillId, source.version)
              : resolveMatureSkillVersion(source.skillId, source.version)
          if (
            !capturedBasic &&
            (!definition?.enabled ||
              definition.id !== source.skillId ||
              definition.contentVersion !== source.version)
          )
            continue
          const canonical =
            capturedBasic?.definition ??
            (definition && Object.hasOwn(definition, 'ability') ? definition.ability : undefined)
          const profiles = canonical
            ? canonical.behaviors.flatMap((behavior) =>
                behavior.effects.flatMap((effect) =>
                  effect.payload.type === 'summon' && effect.payload.profile.id === source.profileId
                    ? [effect.payload.profile]
                    : [],
                ),
              )
            : definition?.summonProfile?.id === source.profileId
              ? [definition.summonProfile]
              : []
          // A canonical definition cannot borrow a native adapter's stale summon profile.
          if (profiles.length !== 1) continue
          const profile = profiles[0]!
          identities.set(id, { name: profile.name })
          for (const ability of profile.abilities)
            contexts.set(`${id}:${ability.id}`, {
              family: 'skill',
              skillId: ability.id,
              contentId: ability.id,
              contentVersion: source.version,
              name: ability.name,
              ...contextualText(ability),
              description:
                renderAbilityPresentationText(ability, 'public', { ability: ability.name }) ??
                ability.description,
              flavor: null,
              battleText:
                ability.presentation?.activation ??
                safeFlavor(ability.battleText) ??
                defaultSkillBattleText(ability),
              narrator: { actor: { name: profile.name } },
            })
        } catch {
          /* Optional pinned prose must not block recorded outcomes. */
        }
      }
    }),
  )
  return {
    ...view,
    entries: view.entries.map((entry) => {
      const source = entry.actorCombatantId ? sources.get(entry.actorCombatantId) : undefined
      const context = contexts.get(`${entry.actorCombatantId}:${entry.actionId}`)
      const target = entry.targetCombatantId
        ? authority.combatants.find((build) => build.combatantId === entry.targetCombatantId)
            ?.narratorIdentity
        : undefined
      const targetSource = entry.targetCombatantId
        ? sources.get(entry.targetCombatantId)
        : undefined
      const actorIdentity =
        source && precedes(source.record, entry)
          ? identities.get(entry.actorCombatantId!)
          : undefined
      const targetIdentity =
        targetSource && precedes(targetSource.record, entry)
          ? identities.get(entry.targetCombatantId!)
          : undefined
      const namedEntry = {
        ...entry,
        ...(actorIdentity ? { actorNarrator: { ...actorIdentity } } : {}),
        ...(targetIdentity ? { targetNarrator: { ...targetIdentity } } : {}),
      }
      return source && context && precedes(source.record, entry)
        ? {
            ...namedEntry,
            actionContext: {
              ...context,
              narrator: { ...context.narrator!, ...(target ? { target: { ...target } } : {}) },
            },
          }
        : namedEntry
    }),
  }
}
import { incarnationPresentation } from '@aurevane/game-core/content/incarnation-roster'
