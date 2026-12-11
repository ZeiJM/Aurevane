import { battleTagForStatus, type BattleTagWording } from '@/lib/battle/battle-tag-wording'
import {
  combatInteractionDescription,
  isBattleTerrainOverlayKind,
} from '../../lib/battle/combat-interaction-presentation'
import { battleDamageLabel } from '../../lib/battle/battle-damage-type'
import { combatStatusDetails, PHASE4_STATUSES } from '@aurevane/game-core/combat/status-content'
import { combatStatusPresentationTag } from '@aurevane/game-core/combat/gameplay-tags'
import type { CombatEffectOrigin } from '@aurevane/game-core/combat/actions'
import {
  combatEffectStrength,
  type CombatEffectStrength,
} from '@aurevane/game-core/combat/combat-status-tuning'
import { CURRENT_EFFECT_DURATION_MAXIMUM_TURNS } from '@aurevane/game-core/combat/combat-effect-duration'
import type { CombatTerrainProjection } from '@aurevane/game-core/combat/terrain-overlays'
import 'server-only'
import { STARLESS_CROWN, type StarlessEyeId } from '@aurevane/game-core/content/starless-crown'

import type {
  BattleEventCursor,
  BattleEventRecord,
  BattleEventRepository,
} from '@aurevane/db/battle-session'

import type { BattleNarratorIdentitySnapshot } from './battle-build-authority'
import type { BattleHistoryPrivacyRepository } from './battle-history-privacy-authority'
import { projectBattleHistoryForViewer } from './battle-history-privacy'
import type { CombatContentResolver } from '../combat/combat-content-resolver'
import {
  attachRecordedBattleLogSkillContext,
  verifiedRecordedEffectOrigin,
} from './battle-log-skill-context'

export type BattleLogKind =
  'offense' | 'movement' | 'defense' | 'recovery' | 'status' | 'resource' | 'turn' | 'system'

export type BattleLogTone = 'neutral' | 'damage' | 'healing' | 'benefit' | 'warning'

export interface BattleLogFact {
  label: string
  tone: BattleLogTone
}

export interface BattleLogEntry {
  battleTag?: BattleTagWording
  /** Terrain fields copied only from a sanitized, viewer-visible recorded event. */
  terrainChange?: CombatTerrainProjection
  battleVersion: number
  eventIndex: number
  /** Viewer-safe projection omitted an event after this entry; absence cannot prove idle. */
  historyGapAfter?: boolean
  /** Recorded delayed-effect settlement, never inferred from current content. */
  effectActivationRound?: number
  /** Lifetime recorded when the pending effect was committed; old history may omit it. */
  effectTiming?: {
    recoveryApplications?: number
    remainingOwnerTurnEnds?: number
    remainingRoundBoundaries?: number
    durationScope?: 'rounds' | 'instant' | 'until-removed' | 'until-spent'
  }
  /** Canonical periodic damage, distinct from a fresh cast or effect activation. */
  periodicStatusId?: 'poison' | 'burn' | 'bleed'
  damageTrigger?: 'burn-backlash' | 'poison-movement' | 'scheduled-tick'
  removalReason?: 'ruin'
  effectTimingState?: 'pending'
  actorNarrator?: BattleNarratorIdentitySnapshot
  targetNarrator?: BattleNarratorIdentitySnapshot
  occurredAt: string
  eventType: string
  message: string
  messageTemplate: string
  templateValues: Readonly<Record<string, string>>
  actorCombatantId: string | null
  targetCombatantId: string | null
  actionId: string | null
  actionLabel: string | null
  statusId?: string
  /** Captured, validated Suppress percentage from this viewer-visible receipt. */
  potencyBasisPoints?: number
  /** Exact recorded application strength; never inferred from current content or target stats. */
  effectStrength?: CombatEffectStrength
  effectOrigin?: CombatEffectOrigin
  actionContext?: {
    family?: 'skill' | 'essence' | 'resonance' | 'ascension' | 'severence'
    contentId?: string
    skillId: string
    contentVersion: number
    name: string
    /** Opaque finalized artwork identity from the exact viewer-visible pinned definition. */
    artworkKey?: string
    description: string
    flavor: string | null
    battleText?: string | null
    triggeringActorId?: string
    presentation?: import('@aurevane/game-core/combat/battle-narration').AbilityPresentationText & {
      readonly values: Readonly<Record<string, number>>
    }
    narrator?: { actor: BattleNarratorIdentitySnapshot; target?: BattleNarratorIdentitySnapshot }
  }
  round: number | null
  turnNumber: number | null
  kind: BattleLogKind
  headline: string
  tone: BattleLogTone
  facts: readonly BattleLogFact[]
}

export interface BattleLogView {
  battleSessionId: string
  entries: readonly BattleLogEntry[]
}

export interface BattleLogService {
  getLog(userId: string, battleSessionId: string): Promise<BattleLogView>
}

const BATTLE_LOG_PAGE_SIZE = 100

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function combatantLabel(value: unknown): string {
  if (typeof value !== 'string') return 'Combatant'
  if (value.startsWith('character:')) return 'Wayfarer'
  if (value.startsWith('recruit:')) return 'Recruit'
  return 'Combatant'
}

function presentationActionId(value: unknown): string | null {
  return stringValue(value)
}

function actionLabel(value: unknown): string {
  const actionId = presentationActionId(value)
  if (actionId?.startsWith('ground.pulse.')) return 'Ground Effect'
  if (actionId === 'basic.attack.unarmed.basic') return 'Basic Attack'
  if (actionId === 'status.reflect.current.v1') return 'Reflect'
  if (actionId === 'basic.guard') return 'Guard'
  if (actionId === 'basic.recover') return 'HP Recovery'
  if (actionId === 'basic.recover.mp') return 'MP Recovery'
  if (actionId === 'basic.pilfer') return 'Pilfer'
  if (actionId === 'basic.inspect') return 'Inspect'
  if (actionId?.startsWith('starless-crown.')) {
    const eye = actionId.slice('starless-crown.'.length)
    if (Object.hasOwn(STARLESS_CROWN, eye)) return STARLESS_CROWN[eye as StarlessEyeId].technique
  }
  if (actionId === 'basic.fleetstep') return 'Fleetstep'
  if (actionId === 'basic.invocation') return 'Invocation'
  if (actionId === 'invoked.claim-sword') return 'Claim Sword'
  if (!actionId) return 'Action'
  return actionId
    .split(/[._-]+/u)
    .filter(Boolean)
    .map((part) => part[0]?.toUpperCase() + part.slice(1))
    .join(' ')
}

function actionKind(value: unknown): BattleLogKind {
  const actionId = presentationActionId(value)
  if (actionId === 'basic.guard') return 'defense'
  if (actionId === 'basic.recover' || actionId === 'basic.recover.mp') return 'recovery'
  return 'offense'
}

function statusLabel(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) return 'Status'
  return combatStatusPresentationTag(value)
}

function recruitReasonLabel(value: unknown): string {
  if (value === 'legal-damage') return 'an attack opportunity'
  if (value === 'close-distance') return 'closing the distance'
  if (value === 'ranged-spacing') return 'a firing lane'
  if (value === 'guard-survival') return 'Guard'
  if (value === 'face-threat') return 'facing the threat'
  if (value === 'safe-end-turn') return 'ending the turn'
  return 'a legal tactical option'
}

function numberValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Full settled damage is presentation metadata; exact large integers never pass through Number. */
function resolvedDamageValue(value: unknown): number | string | null {
  if (typeof value === 'string') return /^\d+$/u.test(value) ? value : null
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

/** Only committed receipt metadata can describe Ruin; later target statuses are irrelevant. */
function recordedRuinBonus(value: unknown): string | undefined {
  const recorded = resolvedDamageValue(value)
  if (recorded === null) return undefined
  const basisPoints = BigInt(recorded)
  if (basisPoints <= 0n) return undefined
  const fraction = String(basisPoints % 100n)
    .padStart(2, '0')
    .replace(/0+$/u, '')
  return `${basisPoints / 100n}${fraction ? `.${fraction}` : ''}%`
}

function positionLabel(value: unknown): string | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const position = value as Record<string, unknown>
  const x = numberValue(position.x)
  const y = numberValue(position.y)
  if (x === null || y === null) return null
  return `${x + 1}, ${y + 1}`
}

function fact(label: string | null, tone: BattleLogTone = 'neutral'): BattleLogFact[] {
  return label ? [{ label, tone }] : []
}

function renderTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9_.-]*)\}/gu, (_match, token: string) => {
    return values[token] ?? ''
  })
}

function recordedSuppressPotency(value: unknown): number | undefined {
  return combatEffectStrength('suppress', { potencyBasisPoints: value })?.potencyBasisPoints
}

function createEntry(
  record: BattleEventRecord,
  eventType: string,
  input: {
    message?: string
    messageTemplate: string
    templateValues?: Readonly<Record<string, string>>
    actorCombatantId?: string | null
    targetCombatantId?: string | null
    actionId?: string | null
    actionLabel?: string | null
    statusId?: string | null
    terrainChange?: CombatTerrainProjection
    round?: number | null
    turnNumber?: number | null
    kind: BattleLogKind
    headline: string
    tone?: BattleLogTone
    facts?: readonly BattleLogFact[]
  },
): BattleLogEntry {
  const actorCombatantId = input.actorCombatantId ?? null
  const targetCombatantId = input.targetCombatantId ?? null
  const templateValues = input.templateValues ?? {}
  const activationRound = numberValue(
    (record.event as Record<string, unknown>).effectActivationRound,
  )
  const raw = record.event as Record<string, unknown>
  const strength =
    input.statusId && ['status_applied', 'effect_pending'].includes(eventType)
      ? combatEffectStrength(input.statusId, raw.effectStrength)
      : undefined
  const ownerTurns = numberValue(raw.remainingOwnerTurnEnds)
  const roundBoundaries = numberValue(raw.remainingRoundBoundaries)
  const applications = numberValue(raw.recoveryApplications)
  const recoveryApplications =
    ['healing', 'mp-recovery'].includes(String(raw.effectTag)) &&
    applications !== null &&
    Number.isSafeInteger(applications) &&
    applications >= 1 &&
    applications <= CURRENT_EFFECT_DURATION_MAXIMUM_TURNS + 1
      ? applications
      : undefined
  const effectTiming: NonNullable<BattleLogEntry['effectTiming']> = {
    ...(recoveryApplications !== undefined ? { recoveryApplications } : {}),
    ...(ownerTurns !== null && Number.isSafeInteger(ownerTurns) && ownerTurns > 0
      ? { remainingOwnerTurnEnds: ownerTurns }
      : {}),
    ...(roundBoundaries !== null && Number.isSafeInteger(roundBoundaries) && roundBoundaries > 0
      ? { remainingRoundBoundaries: roundBoundaries }
      : {}),
    ...(['rounds', 'instant', 'until-removed', 'until-spent'].includes(String(raw.durationScope))
      ? {
          durationScope: raw.durationScope as NonNullable<
            BattleLogEntry['effectTiming']
          >['durationScope'],
        }
      : {}),
  }
  const periodicStatusId =
    eventType === 'damage_applied' && ['poison', 'burn', 'bleed'].includes(String(raw.statusId))
      ? (raw.statusId as NonNullable<BattleLogEntry['periodicStatusId']>)
      : undefined
  const damageTrigger =
    eventType === 'damage_applied' &&
    ['burn-backlash', 'poison-movement', 'scheduled-tick'].includes(String(raw.damageTrigger))
      ? (raw.damageTrigger as BattleLogEntry['damageTrigger'])
      : undefined
  const defaultMessageValues = {
    ...templateValues,
    actor: combatantLabel(actorCombatantId),
    target: combatantLabel(targetCombatantId),
  }

  return {
    ...(damageTrigger ? { damageTrigger } : {}),
    ...(eventType === 'status_removed' && raw.removalReason === 'ruin'
      ? { removalReason: 'ruin' as const }
      : {}),
    battleVersion: record.battleVersion,
    eventIndex: record.eventIndex,
    occurredAt: record.createdAt,
    eventType,
    ...(eventType === 'effect_pending' && Object.keys(effectTiming).length > 0
      ? { effectTiming }
      : {}),
    ...(periodicStatusId ? { periodicStatusId } : {}),
    ...(['pvp_lowered_guard_applied', 'ai_lowered_guard_applied'].includes(eventType) &&
    raw.timingState === 'pending'
      ? { effectTimingState: 'pending' as const }
      : {}),
    ...(activationRound !== null && Number.isSafeInteger(activationRound) && activationRound > 0
      ? { effectActivationRound: activationRound }
      : {}),
    message: input.message ?? renderTemplate(input.messageTemplate, defaultMessageValues),
    messageTemplate: input.messageTemplate,
    templateValues,
    actorCombatantId,
    targetCombatantId,
    actionId: input.actionId ?? null,
    actionLabel: input.actionLabel ?? null,
    ...(input.statusId ? { statusId: input.statusId } : {}),
    ...(strength ? { effectStrength: strength } : {}),
    ...(input.statusId === 'suppress' &&
    recordedSuppressPotency(raw.potencyBasisPoints) !== undefined
      ? { potencyBasisPoints: recordedSuppressPotency(raw.potencyBasisPoints) }
      : {}),
    ...(input.terrainChange ? { terrainChange: input.terrainChange } : {}),
    round: input.round ?? null,
    turnNumber: input.turnNumber ?? null,
    kind: input.kind,
    headline: input.headline,
    tone: input.tone ?? 'neutral',
    facts: input.facts ?? [],
  }
}

function sanitizePersistedEvent(record: BattleEventRecord): BattleLogEntry | null {
  if (!record.event || typeof record.event !== 'object' || Array.isArray(record.event)) return null
  const event = record.event as Record<string, unknown>
  const eventType = stringValue(event.event)
  if (!eventType) return null

  if (
    [
      'terrain_overlay_changed',
      'terrain_overlay_expired',
      'combatant_displaced',
      'displacement_failed',
    ].includes(eventType)
  ) {
    const description = combatInteractionDescription(event)
    if (!description) return null
    const displaced = eventType === 'combatant_displaced' || eventType === 'displacement_failed'
    const displacementLabel = event.direction === 'pull' ? 'Pull' : 'Push'
    return createEntry(record, eventType, {
      message: displaced
        ? description.replace(/^Target\b/u, combatantLabel(event.combatantId))
        : description,
      messageTemplate: displaced ? description.replace(/^Target\b/u, '{target}') : description,
      actorCombatantId: stringValue(event.sourceCombatantId),
      targetCombatantId: stringValue(event.combatantId),
      actionId: presentationActionId(event.actionId),
      kind: eventType.includes('displace') ? 'movement' : 'status',
      headline: eventType.includes('displace') ? displacementLabel : 'Terrain',
      tone: eventType === 'displacement_failed' ? 'warning' : 'neutral',
      facts: fact(description, eventType === 'displacement_failed' ? 'warning' : 'neutral'),
      ...(eventType === 'terrain_overlay_changed' && isBattleTerrainOverlayKind(event.after)
        ? {
            terrainChange: {
              position: { ...(event.position as CombatTerrainProjection['position']) },
              before: isBattleTerrainOverlayKind(event.before) ? event.before : null,
              after: event.after,
              ...(event.frozenGroundPolicyVersion === 1
                ? { frozenGroundPolicyVersion: 1 as const }
                : {}),
              remainingRoundBoundaries: event.remainingRoundBoundaries as number,
              ...(Number.isSafeInteger(event.skillApSurcharge) &&
              (event.skillApSurcharge as number) >= 0 &&
              (event.skillApSurcharge as number) <= 100
                ? { skillApSurcharge: event.skillApSurcharge as number }
                : {}),
            },
          }
        : {}),
    })
  }

  switch (eventType) {
    case 'reversal_prepared': {
      if (!['physical', 'mystic'].includes(String(event.family))) return null
      const actorCombatantId = stringValue(event.combatantId)
      return createEntry(record, eventType, {
        messageTemplate: '{actor} prepares a Reversal.',
        actorCombatantId,
        targetCombatantId: actorCombatantId,
        actionId: null,
        kind: 'status',
        headline: 'Reversal prepared',
        facts: fact('One counter armed'),
      })
    }
    case 'reversal_triggered': {
      const prevented = numberValue(event.preventedDamage)
      const returned = numberValue(event.returnedDamage)
      if (
        prevented === null ||
        returned === null ||
        !Number.isSafeInteger(prevented) ||
        !Number.isSafeInteger(returned) ||
        prevented < 1 ||
        returned < 0
      )
        return null
      const displayedReturn = resolvedDamageValue(event.resolvedReturnedHpDamage) ?? returned
      return createEntry(record, eventType, {
        messageTemplate:
          '{actor} reverses the attack: prevents {prevented} HP damage and returns {returned} HP damage to {target}.',
        templateValues: { prevented: String(prevented), returned: String(displayedReturn) },
        actorCombatantId: stringValue(event.combatantId),
        targetCombatantId: stringValue(event.attackerCombatantId),
        actionId: presentationActionId(event.actionId),
        kind: 'offense',
        headline: 'Reversal',
        tone: 'damage',
        facts: [
          ...fact(`${prevented} HP damage prevented`),
          ...fact(`${displayedReturn} HP damage returned`, 'damage'),
        ],
      })
    }
    case 'reversal_ended': {
      const endings: Readonly<Record<string, string>> = {
        triggered: 'is consumed',
        expired: 'expires without activating',
        revealed: 'is disrupted by Reveal',
        cancelled: 'is cancelled',
        defeated: 'ends on defeat',
        'battle-ended': 'ends with the battle',
      }
      const reason = stringValue(event.reason)
      const ending = reason ? endings[reason] : undefined
      if (!ending) return null
      const actorCombatantId = stringValue(event.combatantId)
      return createEntry(record, eventType, {
        messageTemplate: "{actor}'s Reversal {ending}. Reversal Strain begins.",
        templateValues: { ending },
        actorCombatantId,
        targetCombatantId: actorCombatantId,
        actionId: presentationActionId(event.actionId),
        kind: 'status',
        headline: 'Reversal ended',
        tone: 'warning',
        facts: fact('Reversal Strain', 'warning'),
      })
    }
    case 'reversal_strain_ended': {
      const actorCombatantId = stringValue(event.combatantId)
      return createEntry(record, eventType, {
        messageTemplate: "{actor}'s Reversal Strain ends.",
        actorCombatantId,
        targetCombatantId: actorCombatantId,
        kind: 'status',
        headline: 'Reversal Strain ended',
        facts: fact('Reversal restriction ended'),
      })
    }
    case 'effect_pending': {
      const tag = stringValue(event.effectTag)
      const activationRound = numberValue(event.activationRound)
      const candidate = numberValue(event.recoveryApplications)
      const applications =
        ['healing', 'mp-recovery'].includes(String(tag)) &&
        candidate !== null &&
        Number.isSafeInteger(candidate) &&
        candidate >= 1 &&
        candidate <= CURRENT_EFFECT_DURATION_MAXIMUM_TURNS + 1
          ? candidate
          : undefined
      const label =
        applications === undefined
          ? tag === 'suppress' && recordedSuppressPotency(event.potencyBasisPoints) !== undefined
            ? `Suppress [${recordedSuppressPotency(event.potencyBasisPoints)! / 100}%]`
            : statusLabel(tag)
          : tag === 'healing'
            ? 'HP Recovery'
            : 'MP Recovery'
      const targetCombatantId = stringValue(event.targetCombatantId)
      return createEntry(record, eventType, {
        messageTemplate: targetCombatantId
          ? '{effect} pending on {target}{activation}.'
          : '{effect} pending on the ground{activation}.',
        templateValues: {
          effect: label,
          ...(activationRound !== null &&
          Number.isSafeInteger(activationRound) &&
          activationRound > 0
            ? { round: String(activationRound) }
            : {}),
          activation:
            (activationRound === null ? '' : ` until round ${activationRound}`) +
            (applications === undefined
              ? ''
              : ` · ${applications} application${applications === 1 ? '' : 's'}`),
        },
        actorCombatantId: stringValue(event.sourceCombatantId),
        targetCombatantId,
        actionId: presentationActionId(event.actionId),
        statusId:
          tag &&
          (combatStatusDetails(tag).kind !== 'Effect' || ['fortified', 'reckless'].includes(tag))
            ? tag
            : undefined,
        kind: 'status',
        headline: label,
        facts: fact(
          activationRound === null ? 'Pending' : `Pending until round ${activationRound}`,
        ),
      })
    }
    case 'persistent_effect_applied': {
      const statusId = stringValue(event.statusId)
      const label = statusLabel(statusId)
      return createEntry(record, eventType, {
        messageTemplate: '{target} gained {status}.',
        templateValues: { status: label },
        actorCombatantId: stringValue(event.sourceCombatantId),
        targetCombatantId: stringValue(event.targetCombatantId),
        actionId: presentationActionId(event.actionId),
        statusId,
        kind: 'status',
        headline: label,
        facts: fact(label),
      })
    }
    case 'combatant_rewind_blocked': {
      const descriptions: Readonly<Record<string, string>> = {
        rooted: 'Rooted blocks the return',
        occupied: 'the captured tile is occupied',
        impassable: 'the captured tile is impassable',
        elevation: 'the captured tile exceeds Jump',
        defeated: 'the caster is defeated',
      }
      const reason = stringValue(event.reason)
      const description = reason ? descriptions[reason] : undefined
      if (!description) return null
      const actorCombatantId = stringValue(event.combatantId)
      return createEntry(record, eventType, {
        messageTemplate: 'Rewind failed: {reason}.',
        templateValues: { reason: description },
        actorCombatantId,
        targetCombatantId: actorCombatantId,
        actionId: presentationActionId(event.actionId),
        kind: 'movement',
        headline: 'Rewind blocked',
        tone: 'warning',
        facts: fact(description, 'warning'),
      })
    }
    case 'combatant_rewound': {
      const actorCombatantId = stringValue(event.combatantId)
      const from = positionLabel(event.from)
      const to = positionLabel(event.to)
      return createEntry(record, eventType, {
        messageTemplate: '{actor} returned to {position}.',
        templateValues: { position: to ?? 'their turn-start position' },
        actorCombatantId,
        targetCombatantId: actorCombatantId,
        actionId: presentationActionId(event.actionId),
        kind: 'movement',
        headline: 'Rewind',
        facts: fact(from && to ? `${from} → ${to}` : null),
      })
    }
    case 'barrier_changed':
    case 'barrier_absorbed': {
      const amount = numberValue(event.amount)
      const after = numberValue(event.after)
      const absorbed = eventType === 'barrier_absorbed'
      const shattered = !absorbed && amount !== null && amount < 0
      const expired = !absorbed && event.reason === 'expired'
      return createEntry(record, eventType, {
        messageTemplate: expired
          ? "{target}'s Barrier expired."
          : shattered
            ? "{target}'s Barrier shattered."
            : absorbed
              ? "{target}'s Barrier absorbed {amount} damage."
              : '{target} gained {amount} Barrier.',
        templateValues: {
          amount: String(amount ?? 'resolved'),
          barrierRemaining: String(after ?? 'unavailable'),
        },
        actorCombatantId: stringValue(event.sourceCombatantId),
        targetCombatantId: stringValue(event.targetCombatantId),
        actionId: presentationActionId(event.actionId),
        statusId: 'barrier',
        kind: 'defense',
        headline: 'Barrier',
        tone: expired ? 'neutral' : shattered ? 'damage' : 'benefit',
        facts: [
          ...fact(
            expired
              ? amount === null
                ? null
                : `${Math.abs(amount)} Barrier expired`
              : shattered
                ? `${Math.abs(amount!)} Barrier destroyed`
                : amount === null
                  ? null
                  : absorbed
                    ? `${amount} damage absorbed`
                    : `+${amount} Barrier`,
            expired ? 'neutral' : shattered ? 'damage' : 'benefit',
          ),
          ...fact(after === null ? null : `${after} Barrier remaining`),
        ],
      })
    }
    case 'recovery_scheduled': {
      const resource = event.resource === 'hp' ? 'HP' : event.resource === 'mp' ? 'MP' : null
      const amount = numberValue(event.amountPerTick)
      const ticks = numberValue(event.remainingFutureTicks)
      return createEntry(record, eventType, {
        messageTemplate: '{target} has {amount} {resource} per tick scheduled{duration}.',
        templateValues: {
          amount: String(amount ?? 'resolved'),
          resource: resource ?? 'recovery',
          duration: ticks === null ? '' : ` for ${ticks} future tick${ticks === 1 ? '' : 's'}`,
        },
        actorCombatantId: stringValue(event.sourceCombatantId),
        targetCombatantId: stringValue(event.targetCombatantId),
        actionId: presentationActionId(event.actionId),
        kind: 'status',
        headline: 'Recovery scheduled',
        facts: [
          ...fact(amount === null || !resource ? null : `${amount} ${resource} per tick scheduled`),
          ...fact(ticks === null ? null : `${ticks} future tick${ticks === 1 ? '' : 's'}`),
        ],
      })
    }
    case 'hidden_combat_action': {
      const actorCombatantId = stringValue(event.actorCombatantId)
      return createEntry(record, eventType, {
        message: `${combatantLabel(actorCombatantId)} uses a skill.`,
        messageTemplate: '{actor} uses a skill.',
        actorCombatantId,
        kind: 'offense',
        headline: 'Action',
      })
    }
    case 'combatant_moved': {
      const actorCombatantId = stringValue(event.combatantId)
      const origin = positionLabel(event.from)
      const destination = positionLabel(event.to)
      const cost = numberValue(event.movementCost)
      const route = origin && destination ? `${origin} → ${destination}` : (destination ?? origin)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} moved${origin ? ` from ${origin}` : ''}${destination ? ` to ${destination}` : ''}${cost === null ? '' : ` for ${cost} Movement`}.`,
        messageTemplate: `{actor} moved${origin ? ` from ${origin}` : ''}${destination ? ` to ${destination}` : ''}.`,
        actorCombatantId,
        kind: 'movement',
        headline: 'Move',
        facts: [...fact(route), ...fact(cost === null ? null : `${cost} Move spent`)],
      })
    }
    case 'movement_spent': {
      const actorCombatantId = stringValue(event.combatantId)
      const amount = numberValue(event.amount)
      const remaining = numberValue(event.remaining)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} spent ${amount ?? 'resolved'} Movement${remaining === null ? '' : `; ${remaining} remains`}.`,
        messageTemplate: '{actor} spent {amount} Movement.',
        templateValues: { amount: String(amount ?? 'resolved') },
        actorCombatantId,
        kind: 'resource',
        headline: 'Movement',
        facts: [
          ...fact(amount === null ? null : `−${amount} Move`),
          ...fact(remaining === null ? null : `${remaining} left`),
        ],
      })
    }
    case 'combatant_facing_changed': {
      const actorCombatantId = stringValue(event.combatantId)
      const facing = stringValue(event.facing) ?? 'a new direction'
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} ended facing ${facing}.`,
        messageTemplate: '{actor} faces {facing}.',
        templateValues: { facing },
        actorCombatantId,
        kind: 'turn',
        headline: 'Facing',
        facts: fact(facing.toUpperCase()),
      })
    }
    case 'final_facing_selected':
      // Retain this safe boundary so Chronicle can distinguish a complete idle
      // command from missing/unknown event history. The Chronicle omits its copy.
      return createEntry(record, eventType, {
        actorCombatantId: stringValue(event.combatantId),
        messageTemplate: '{actor} selected final facing.',
        kind: 'turn',
        headline: 'Final Facing',
      })
    case 'resonance_armed':
    case 'resonance_expired':
      return createEntry(record, eventType, {
        actorCombatantId: stringValue(event.actorId),
        messageTemplate:
          eventType === 'resonance_armed'
            ? "{actor}'s Resonance is ready."
            : "{actor}'s Resonance setup expired.",
        kind: 'turn',
        headline: 'Resonance',
      })
    case 'skill_cooldown_advanced':
    case 'skill_cooldown_ready': {
      const actorCombatantId = stringValue(event.combatantId)
      const ticks = numberValue(event.ticksRemaining)
      if (
        !actorCombatantId ||
        !stringValue(event.cooldownKey) ||
        (eventType === 'skill_cooldown_advanced' &&
          (ticks === null || !Number.isSafeInteger(ticks) || ticks <= 0))
      )
        return null
      return createEntry(record, eventType, {
        actorCombatantId,
        messageTemplate: '{actor} advances a cooldown.',
        kind: 'turn',
        headline: 'Cooldown',
      })
    }
    case 'action_spent':
      return null
    case 'combat_action_interrupted': {
      const actorCombatantId = stringValue(event.actorId)
      const actionId = presentationActionId(event.actionId)
      if (
        !actorCombatantId ||
        !actionId ||
        !['actor-unavailable', 'battle-ended', 'turn-changed', 'selection-invalid'].includes(
          String(event.reason),
        )
      )
        return null
      const label = actionLabel(actionId)
      return createEntry(record, eventType, {
        actorCombatantId,
        actionId,
        actionLabel: label,
        messageTemplate: '{actor} could not complete {action}.',
        templateValues: { action: label },
        kind: actionKind(actionId),
        headline: 'Interrupted',
      })
    }
    case 'combat_action_used': {
      const actorCombatantId = stringValue(event.actorId)
      const actionId = presentationActionId(event.actionId)
      const label = actionLabel(actionId)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.actorId)} used ${label}.`,
        messageTemplate: '{actor} used {action}.',
        templateValues: { action: label },
        actorCombatantId,
        actionId,
        actionLabel: label,
        kind: actionKind(actionId),
        headline: label,
      })
    }
    case 'resonance_activated': {
      const actorCombatantId = stringValue(event.actorId)
      const resonanceId = stringValue(event.resonanceId)
      return createEntry(record, eventType, {
        messageTemplate: '{actor} activated {action}.',
        templateValues: { action: 'Resonance' },
        actorCombatantId,
        actionId: resonanceId,
        actionLabel: 'Resonance',
        kind: 'status',
        headline: 'Resonance',
        tone: 'benefit',
      })
    }
    case 'summon_spawned': {
      const ownerId = stringValue(event.ownerCombatantId)
      const combatantId = stringValue(event.combatantId)
      const sourceSkillId = presentationActionId(event.sourceSkillId)
      if (!ownerId || !combatantId || !sourceSkillId) return null
      return createEntry(record, eventType, {
        messageTemplate: '{actor} summoned an ally.',
        actorCombatantId: ownerId,
        targetCombatantId: combatantId,
        actionId: sourceSkillId,
        actionLabel: actionLabel(sourceSkillId),
        kind: 'status',
        headline: 'Summon',
        tone: 'benefit',
      })
    }
    case 'summon_expired':
    case 'summon_defeated': {
      const combatantId = stringValue(event.combatantId)
      if (!combatantId) return null
      const expired = eventType === 'summon_expired'
      return createEntry(record, eventType, {
        messageTemplate: expired
          ? '{actor} faded as the summon duration ended.'
          : '{actor} was dispelled after being defeated.',
        actorCombatantId: combatantId,
        kind: 'status',
        headline: expired ? 'Summon expired' : 'Summon dispelled',
        tone: 'neutral',
      })
    }
    case 'poison_duration_refreshed': {
      const targetCombatantId = stringValue(event.targetCombatantId)
      const turns = numberValue(event.remainingOwnerTurnEnds)
      if (
        !targetCombatantId ||
        turns === null ||
        !Number.isSafeInteger(turns) ||
        turns < 1 ||
        turns > 4
      )
        return null
      return createEntry(record, eventType, {
        messageTemplate:
          "{target}'s Poison duration reset to {turns} turns after five traversed tiles.",
        templateValues: { turns: String(turns) },
        targetCombatantId,
        statusId: 'poison',
        kind: 'status',
        headline: 'Poison duration refreshed',
        tone: 'warning',
        facts: fact(`${turns} turns`),
      })
    }
    case 'damage_applied': {
      const actorCombatantId = stringValue(event.sourceCombatantId)
      const targetCombatantId = stringValue(event.targetCombatantId)
      const periodic = ['poison', 'burn', 'bleed'].includes(String(event.statusId))
      const actionId = presentationActionId(
        periodic ? (event.sourceActionId ?? event.actionId) : event.actionId,
      )
      const amount = resolvedDamageValue(event.resolvedDamage) ?? numberValue(event.amount)
      const ruinBonus =
        periodic || event.damageTrigger ? undefined : recordedRuinBonus(event.ruinBonusBasisPoints)
      const ruinAnnotation = ruinBonus ? ` · Ruin +${ruinBonus}` : ''
      const hpAfter = numberValue(event.hpAfter)
      const damageLabel = battleDamageLabel(event.element, event.damageKind)
      const element =
        battleDamageLabel(event.element) === 'damage' ? undefined : String(event.element)
      const label = actionId
        ? actionLabel(actionId)
        : periodic
          ? statusLabel(event.statusId)
          : 'Damage'
      const cause =
        event.damageTrigger === 'burn-backlash' ||
        ['status.burn.backlash.current.v1', 'status.burn.backlash.current.v2'].includes(
          String(event.actionId),
        )
          ? ' from Burn backlash'
          : event.damageTrigger === 'poison-movement'
            ? ' from an extra Poison tick after movement'
            : ''
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.targetCombatantId)} took ${amount ?? 'resolved'} ${damageLabel}${cause}${ruinAnnotation}${hpAfter === null ? '' : ` and has ${hpAfter} HP remaining`}.`,
        messageTemplate: `{target} took {amount} ${damageLabel}${cause}${ruinAnnotation}.`,
        templateValues: {
          amount: String(amount ?? 'resolved'),
          ...(element ? { element } : {}),
          ...(event.damageKind === 'piercing' ? { damageKind: 'piercing' } : {}),
          ...(typeof event.critical === 'boolean' ? { critical: String(event.critical) } : {}),
          ...(ruinBonus ? { ruinBonus } : {}),
        },
        actorCombatantId,
        targetCombatantId,
        actionId,
        actionLabel: actionId ? actionLabel(actionId) : periodic ? label : null,
        kind: 'offense',
        headline: label,
        tone: 'damage',
        facts: [
          ...fact(amount === null ? null : `${amount} DMG`, 'damage'),
          ...fact(hpAfter === null ? null : `${hpAfter} HP remaining`),
        ],
      })
    }
    case 'healing_applied': {
      const actorCombatantId = stringValue(event.sourceCombatantId)
      const targetCombatantId = stringValue(event.targetCombatantId)
      const actionId = presentationActionId(event.actionId)
      const amount = numberValue(event.amount)
      const hpAfter = numberValue(event.hpAfter)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.targetCombatantId)} recovered ${amount ?? 'resolved'} HP${hpAfter === null ? '' : ` and now has ${hpAfter} HP`}.`,
        messageTemplate: '{target} recovered {amount} HP.',
        templateValues: { amount: String(amount ?? 'resolved') },
        actorCombatantId,
        targetCombatantId,
        actionId,
        actionLabel: actionId ? actionLabel(actionId) : 'HP Recovery',
        kind: 'recovery',
        headline: actionId ? actionLabel(actionId) : 'HP Recovery',
        tone: 'healing',
        facts: [
          ...fact(amount === null ? null : `+${amount} HP`, 'healing'),
          ...fact(hpAfter === null ? null : `${hpAfter} HP remaining`),
        ],
      })
    }
    case 'hp_spent':
    case 'mp_spent': {
      const resource = eventType === 'hp_spent' ? 'HP' : 'MP'
      const actorCombatantId = stringValue(event.combatantId)
      const amount = numberValue(event.amount)
      const remaining = numberValue(event.remaining)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} spent ${amount ?? 'resolved'} ${resource}${remaining === null ? '' : `; ${remaining} remains`}.`,
        messageTemplate: `{actor} spent {amount} ${resource}.`,
        templateValues: { amount: String(amount ?? 'resolved') },
        actorCombatantId,
        kind: 'resource',
        headline: resource,
        facts: [
          ...fact(amount === null ? null : `−${amount} ${resource}`),
          ...fact(remaining === null ? null : `${remaining} left`),
        ],
      })
    }
    case 'resource_changed': {
      const actorCombatantId = stringValue(event.sourceCombatantId)
      const targetCombatantId = stringValue(event.targetCombatantId)
      const actionId = presentationActionId(event.actionId)
      const delta = numberValue(event.delta)
      const resource = stringValue(event.resource)?.toUpperCase() ?? 'RESOURCE'
      const recovery = actionId === 'basic.recover.mp' && delta !== null && delta > 0
      const direction = recovery ? 'recovered' : delta !== null && delta < 0 ? 'spent' : 'gained'
      const amount = delta === null ? 'resolved' : Math.abs(delta)
      const label = actionId ? actionLabel(actionId) : null
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.targetCombatantId)} ${direction} ${amount} ${resource}.`,
        messageTemplate: '{target} {direction} {amount} {resource}.',
        templateValues: { direction, amount: String(amount), resource },
        actorCombatantId,
        targetCombatantId,
        actionId,
        actionLabel: label,
        kind: recovery ? 'recovery' : 'resource',
        headline: recovery ? 'MP Recovery' : resource,
        tone: recovery ? 'healing' : delta !== null && delta > 0 ? 'benefit' : 'neutral',
        facts: fact(
          delta === null ? resource : `${delta > 0 ? '+' : '−'}${Math.abs(delta)} ${resource}`,
          recovery ? 'healing' : 'neutral',
        ),
      })
    }
    case 'status_applied': {
      const targetCombatantId = stringValue(event.targetCombatantId)
      const statusId = stringValue(event.statusId)
      const label =
        statusId === 'suppress' && recordedSuppressPotency(event.potencyBasisPoints) !== undefined
          ? `Suppress [${recordedSuppressPotency(event.potencyBasisPoints)! / 100}%]`
          : statusLabel(statusId)
      const remaining = numberValue(event.remainingOwnerTurnStarts)
      const refreshed = event.refreshed === true
      const stacked = event.stacked === true
      const stacks = numberValue(event.stacks)
      const beneficial =
        combatStatusDetails(statusId ?? '').kind === 'Buff' ||
        statusId?.startsWith('buff.') === true
      const durationUnit =
        event.expiryBoundary === 'round-end'
          ? 'round'
          : event.expiryBoundary === 'owner-turn-end'
            ? 'affected turn'
            : PHASE4_STATUSES.find((status) => status.id === statusId)?.endOfTurn
              ? 'end-of-turn tick'
              : 'owner-turn start'
      return createEntry(record, eventType, {
        message: stacked
          ? `${combatantLabel(event.targetCombatantId)} stacked ${label}${stacks === null ? '' : ` to ×${stacks}`}${remaining === null ? '' : ` for ${remaining} ${durationUnit}${remaining === 1 ? '' : 's'}`}.`
          : refreshed
            ? `${combatantLabel(event.targetCombatantId)} refreshed ${label}${remaining === null ? '' : ` for ${remaining} ${durationUnit}${remaining === 1 ? '' : 's'}`}.`
            : `${combatantLabel(event.targetCombatantId)} gained ${label}${remaining === null ? '' : ` for ${remaining} ${durationUnit}${remaining === 1 ? '' : 's'}`}.`,
        messageTemplate: stacked
          ? "{target}'s {status} stacks to ×{stacks}."
          : refreshed
            ? "{target}'s {status} refreshed."
            : '{target} gained {status}.',
        templateValues: {
          status: label,
          statusChange: stacked ? 'STACKED' : refreshed ? 'REFRESHED' : 'APPLIED',
          ...(stacks === null ? {} : { stacks: String(stacks) }),
        },
        actorCombatantId: stringValue(event.sourceCombatantId),
        actionId: presentationActionId(event.actionId),
        statusId,
        targetCombatantId,
        kind: beneficial && statusId === 'guarded' ? 'defense' : 'status',
        headline: label,
        tone: beneficial ? 'benefit' : 'neutral',
        facts: [
          ...fact(label, beneficial ? 'benefit' : 'neutral'),
          ...fact(stacks !== null && stacks > 1 ? `×${stacks} stacks` : null),
          ...fact(
            remaining === null
              ? null
              : `${remaining} ${event.expiryBoundary === 'round-end' ? 'round' : 'turn'}${remaining === 1 ? '' : 's'}`,
          ),
        ],
      })
    }
    case 'status_removed': {
      const label = statusLabel(event.statusId)
      return createEntry(record, eventType, {
        message: `${label} was removed from ${combatantLabel(event.targetCombatantId)}.`,
        messageTemplate: '{status} was removed from {target}.',
        templateValues: { status: label },
        actorCombatantId: stringValue(event.sourceCombatantId),
        actionId: presentationActionId(event.actionId),
        statusId: stringValue(event.statusId),
        targetCombatantId: stringValue(event.targetCombatantId),
        kind: 'status',
        headline: 'Cleanse',
        facts: fact(label),
      })
    }
    case 'status_expired': {
      const targetCombatantId = stringValue(event.combatantId)
      const label = statusLabel(event.statusId)
      const endureOutcome =
        event.statusId === 'endure' && ['empty', 'no-targets'].includes(String(event.endureOutcome))
          ? String(event.endureOutcome)
          : null
      if (endureOutcome)
        return createEntry(record, eventType, {
          message:
            endureOutcome === 'empty'
              ? `${combatantLabel(event.combatantId)} has no stored power to release as Endure ends.`
              : `${combatantLabel(event.combatantId)} releases Endure's stored power, but no targets are in range.`,
          messageTemplate:
            endureOutcome === 'empty'
              ? '{target} has no stored power to release as Endure ends.'
              : "{target} releases Endure's stored power, but no targets are in range.",
          templateValues: { endureOutcome },
          actorCombatantId: targetCombatantId,
          targetCombatantId,
          actionId: 'status.endure.release',
          statusId: 'endure',
          kind: 'status',
          headline: 'Endure',
          facts: [],
        })
      return createEntry(record, eventType, {
        message: `${label} expired on ${combatantLabel(event.combatantId)}.`,
        messageTemplate: '{status} expired on {target}.',
        templateValues: { status: label },
        targetCombatantId,
        kind: 'status',
        headline: label,
        facts: [],
      })
    }
    case 'combatant_waited': {
      const actorCombatantId = stringValue(event.combatantId)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} waited.`,
        messageTemplate: '{actor} waited.',
        actorCombatantId,
        kind: 'turn',
        headline: 'Wait',
        facts: fact('No action'),
      })
    }
    case 'round_started': {
      const round = numberValue(event.round)
      return createEntry(record, eventType, {
        message: `Round ${round ?? '—'} began.`,
        messageTemplate: 'Round {round} began.',
        templateValues: { round: String(round ?? '—') },
        round,
        kind: 'turn',
        headline: `Round ${round ?? '—'}`,
      })
    }
    case 'turn_started': {
      const actorCombatantId = stringValue(event.combatantId)
      const round = numberValue(event.round)
      const turnNumber = numberValue(event.turnNumber)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} activation began${round === null ? '' : ` in Round ${round}`}${turnNumber === null ? '' : ` (activation ${turnNumber})`}.`,
        messageTemplate: '{actor} began turn {turn}.',
        templateValues: { turn: String(turnNumber ?? '—') },
        actorCombatantId,
        round,
        turnNumber,
        kind: 'turn',
        headline: 'Turn Start',
      })
    }
    case 'turn_ended': {
      const actorCombatantId = stringValue(event.combatantId)
      const turnNumber = numberValue(event.turnNumber)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} ended the activation${turnNumber === null ? '' : ` ${turnNumber}`}.`,
        messageTemplate: '{actor} ended turn {turn}.',
        templateValues: { turn: String(turnNumber ?? '—') },
        actorCombatantId,
        round: numberValue(event.round),
        turnNumber,
        kind: 'turn',
        headline: 'Turn End',
      })
    }
    case 'combat_status_resistance_resolved': {
      const actorCombatantId = stringValue(event.sourceCombatantId)
      const targetCombatantId = stringValue(event.targetCombatantId)
      const actionId = presentationActionId(event.actionId)
      if (event.resisted !== true || !actorCombatantId || !targetCombatantId || !actionId)
        return null
      return createEntry(record, eventType, {
        messageTemplate: '{target} resists the harmful effect tags.',
        actorCombatantId,
        targetCombatantId,
        actionId,
        actionLabel: actionLabel(actionId),
        kind: 'status',
        headline: 'Status Resistance',
        tone: 'benefit',
      })
    }
    case 'combat_critical_resolved': {
      const actorCombatantId = stringValue(event.sourceCombatantId)
      const targetCombatantId = stringValue(event.targetCombatantId)
      const actionId = presentationActionId(event.actionId)
      if (event.critical !== true || !actorCombatantId || !targetCombatantId || !actionId)
        return null
      return createEntry(record, eventType, {
        messageTemplate: 'Critical hit on {target}!',
        templateValues: { outcome: 'CRITICAL' },
        actorCombatantId,
        targetCombatantId,
        actionId,
        actionLabel: actionLabel(actionId),
        kind: 'offense',
        headline: 'Critical Hit',
        tone: 'damage',
      })
    }
    case 'combat_accuracy_resolved': {
      const actorCombatantId = stringValue(event.sourceCombatantId)
      const targetCombatantId = stringValue(event.targetCombatantId)
      const actionId = presentationActionId(event.actionId)
      // Missing or malformed receipts cannot establish either a hit or a miss.
      if (typeof event.hit !== 'boolean' || !actorCombatantId || !targetCombatantId || !actionId)
        return null
      const label = actionLabel(actionId)
      return createEntry(record, eventType, {
        messageTemplate: '{action} {outcome} {target}.',
        templateValues: { action: label, outcome: event.hit ? 'HIT' : 'MISSED' },
        actorCombatantId,
        targetCombatantId,
        actionId,
        actionLabel: label,
        kind: 'offense',
        headline: label,
        tone: event.hit ? 'neutral' : 'warning',
        facts: fact(event.hit ? 'HIT' : 'MISS', event.hit ? 'neutral' : 'warning'),
      })
    }
    case 'stat_driven_attack_resolved': {
      const actorCombatantId = stringValue(event.actorId)
      const targetCombatantId = stringValue(event.targetId)
      const actionId = presentationActionId(event.actionId) ?? 'basic.attack.unarmed.basic'
      const label = actionLabel(actionId)
      const hit = event.hit === true
      const chance = numberValue(event.hitChanceBasisPoints)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.actorId)} Basic Attack ${hit ? 'HIT' : 'MISSED'}${chance === null ? '' : ` (${Math.round(chance / 100)}% hit chance)`}.`,
        messageTemplate: '{actor} {action} {outcome}.',
        templateValues: { action: label, outcome: hit ? 'HIT' : 'MISSED' },
        actorCombatantId,
        targetCombatantId,
        actionId,
        actionLabel: label,
        kind: 'offense',
        headline: label,
        tone: hit ? 'damage' : 'warning',
        facts: [
          ...fact(hit ? 'HIT' : 'MISS', hit ? 'damage' : 'warning'),
          ...fact(chance === null ? null : `${Math.round(chance / 100)}% hit chance`),
        ],
      })
    }
    case 'recruit_ai_decision': {
      const actorCombatantId = stringValue(event.combatantId)
      const reason = recruitReasonLabel(event.reason)
      return createEntry(record, eventType, {
        message: `Recruit chose ${reason}.`,
        messageTemplate: '{actor} chose {reason}.',
        templateValues: { reason },
        actorCombatantId,
        kind: 'turn',
        headline: 'Tactical Choice',
      })
    }
    case 'pvp_turn_timed_out':
    case 'ai_turn_timed_out': {
      const actorCombatantId = stringValue(event.combatantId)
      const timeouts = numberValue(event.consecutiveMisses)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} timed out${timeouts === null ? '' : ` (${timeouts} consecutive timeout${timeouts === 1 ? '' : 's'})`}.`,
        messageTemplate: '{actor} timed out.',
        actorCombatantId,
        kind: 'turn',
        headline: 'Turn Timeout',
        tone: 'warning',
        facts:
          timeouts !== null && timeouts > 1
            ? fact(`${timeouts} consecutive timeouts`, 'warning')
            : [],
      })
    }
    case 'pvp_lowered_guard_applied':
    case 'ai_lowered_guard_applied': {
      const targetCombatantId = stringValue(event.combatantId)
      const remaining = numberValue(event.remainingOwnerTurnStarts)
      const multiplier = numberValue(event.damageTakenMultiplierBasisPoints)
      const stacks = numberValue(event.stacks)
      const stacked = event.stacked === true
      const multiplierValue = multiplier === null ? null : multiplier / 10_000
      const multiplierLabel =
        multiplierValue === null
          ? null
          : `Takes ${multiplierValue
              .toFixed(2)
              .replace(/\.0+$/u, '')
              .replace(/(\.\d*[1-9])0+$/u, '$1')}× damage`
      return createEntry(record, eventType, {
        message: stacked
          ? `${combatantLabel(event.combatantId)} stacked Defenseless${stacks === null ? '' : ` to ×${stacks}`} after the turn timer expired.`
          : `${combatantLabel(event.combatantId)} gained Defenseless after the turn timer expired.`,
        messageTemplate: stacked
          ? "{target}'s {status} stacks to ×{stacks}."
          : '{target} gained Defenseless.',
        templateValues: {
          status: 'Defenseless',
          statusChange: stacked ? 'STACKED' : 'APPLIED',
          ...(stacks === null ? {} : { stacks: String(stacks) }),
        },
        targetCombatantId,
        kind: 'status',
        headline: 'Defenseless',
        tone: 'warning',
        facts: [
          ...fact('Defenseless', 'warning'),
          ...fact(stacks !== null && stacks > 1 ? `×${stacks} stacks` : null),
          ...fact(
            remaining === null
              ? null
              : `${remaining} ${event.expiryBoundary === 'round-end' ? 'round' : 'turn'}${remaining === 1 ? '' : 's'}`,
          ),
          ...fact(multiplierLabel, 'warning'),
        ],
      })
    }
    case 'ranked_duel_forfeited': {
      const actorCombatantId = stringValue(event.combatantId)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} forfeited the duel after two inactive turns.`,
        messageTemplate: '{actor} forfeited the duel after two inactive turns.',
        actorCombatantId,
        kind: 'system',
        headline: 'Inactivity Forfeit',
        tone: 'warning',
      })
    }
    case 'pvp_combatant_surrendered': {
      const actorCombatantId = stringValue(event.combatantId)
      return createEntry(record, eventType, {
        message: `${combatantLabel(event.combatantId)} surrendered.`,
        messageTemplate: '{actor} surrendered.',
        actorCombatantId,
        kind: 'system',
        headline: 'Surrender',
        tone: 'warning',
        facts: fact('Surrendered', 'warning'),
      })
    }
    case 'battle_completed':
      return createEntry(record, eventType, {
        message: 'Battle completed.',
        messageTemplate: 'Battle completed.',
        kind: 'system',
        headline: 'Battle Complete',
        tone: 'benefit',
        facts: fact('Complete', 'benefit'),
      })
    case 'battle_started':
      return createEntry(record, eventType, {
        message: 'Battle began.',
        messageTemplate: 'Battle began.',
        kind: 'system',
        headline: 'Battle Start',
      })
    case 'administrative_no_contest':
      if (event.outcome !== 'NoContest' || event.rewards !== 'NoRewards') return null
      return createEntry(record, eventType, {
        message: 'Encounter ended: No contest. No rewards.',
        messageTemplate: 'Encounter ended: No contest. No rewards.',
        kind: 'system',
        headline: 'No Contest',
        tone: 'neutral',
        facts: fact('No rewards', 'neutral'),
      })
    case 'battle_abandoned':
      return createEntry(record, eventType, {
        message: 'Practice battle was aborted.',
        messageTemplate: 'Practice battle ended early.',
        kind: 'system',
        headline: 'Battle Ended',
        tone: 'warning',
        facts: fact('Ended early', 'warning'),
      })
    default:
      return null
  }
}

function eventKey(entry: Pick<BattleLogEntry, 'battleVersion' | 'eventIndex'>): string {
  return `${entry.battleVersion}:${entry.eventIndex}`
}

function annotateBattleContext(entries: readonly BattleLogEntry[]): BattleLogEntry[] {
  const oldestFirst = [...entries].sort((left, right) => {
    if (left.battleVersion !== right.battleVersion) return left.battleVersion - right.battleVersion
    return left.eventIndex - right.eventIndex
  })
  const context = new Map<string, { round: number; turnNumber: number | null }>()
  // Both callers load the complete history. startBattle initializes round/turn 1 in the
  // persisted opening snapshot; PvE does not separately persist those opening events.
  let round = 1
  let turnNumber: number | null = 1
  let completed: {
    battleVersion: number
    combatantId: string
    round: number
    turnNumber: number | null
  } | null = null

  for (const entry of oldestFirst) {
    if (entry.eventType === 'round_started') turnNumber = null
    if (entry.round !== null) round = entry.round
    if (entry.turnNumber !== null) turnNumber = entry.turnNumber
    if (entry.eventType === 'turn_ended' && entry.actorCombatantId) {
      completed = {
        battleVersion: entry.battleVersion,
        combatantId: entry.actorCombatantId,
        round,
        turnNumber,
      }
    }
    const outgoingTick =
      entry.periodicStatusId &&
      completed &&
      completed.battleVersion === entry.battleVersion &&
      completed.combatantId === entry.targetCombatantId &&
      entry.effectActivationRound === undefined &&
      entry.damageTrigger !== 'burn-backlash' &&
      entry.damageTrigger !== 'poison-movement'
    context.set(eventKey(entry), {
      round: outgoingTick ? completed!.round : (entry.round ?? round),
      turnNumber: outgoingTick ? completed!.turnNumber : (entry.turnNumber ?? turnNumber),
    })
  }

  return entries.map((entry) => {
    const resolved = context.get(eventKey(entry))
    return resolved ? { ...entry, ...resolved } : entry
  })
}

/** Build a log from complete persisted history, including commands before the first turn marker. */
export function buildBattleLogView(
  battleSessionId: string,
  records: readonly BattleEventRecord[],
): BattleLogView {
  const projected = records.map((record) => ({ record, entry: sanitizePersistedEvent(record) }))
  let previous: BattleLogEntry | null = null
  for (const { entry } of [...projected].sort(
    (a, b) =>
      a.record.battleVersion - b.record.battleVersion || a.record.eventIndex - b.record.eventIndex,
  )) {
    if (entry) previous = entry
    else if (previous) previous.historyGapAfter = true
  }
  const entries = projected
    .map(({ entry }) => entry)
    .filter((entry): entry is BattleLogEntry => entry !== null)

  return {
    battleSessionId,
    entries: annotateBattleContext(entries),
  }
}

export async function collectBattleEventHistory(
  fetchPage: (
    pageSize: number,
    before?: BattleEventCursor,
  ) => Promise<readonly BattleEventRecord[]>,
): Promise<BattleEventRecord[]> {
  const records: BattleEventRecord[] = []
  const seen = new Set<string>()
  let before: BattleEventCursor | undefined

  while (true) {
    const page = await fetchPage(BATTLE_LOG_PAGE_SIZE, before)
    if (page.length === 0) break

    for (const record of page) {
      const key = `${record.battleVersion}:${record.eventIndex}`
      if (seen.has(key)) continue
      seen.add(key)
      records.push(record)
    }

    if (page.length < BATTLE_LOG_PAGE_SIZE) break
    const oldest = page.at(-1)
    if (!oldest) break
    const nextBefore: BattleEventCursor = {
      battleVersion: oldest.battleVersion,
      eventIndex: oldest.eventIndex,
    }
    if (
      before?.battleVersion === nextBefore.battleVersion &&
      before.eventIndex === nextBefore.eventIndex
    ) {
      throw new Error('Battle event history pagination did not advance.')
    }
    before = nextBefore
  }

  return records
}

export function createBattleLogService(repository: BattleEventRepository): BattleLogService {
  return {
    async getLog(userId, battleSessionId) {
      const records = await collectBattleEventHistory((pageSize, before) =>
        before
          ? repository.findBattleEvents(userId, battleSessionId, pageSize, before)
          : repository.findBattleEvents(userId, battleSessionId, pageSize),
      )
      return buildBattleLogView(battleSessionId, records)
    },
  }
}

export function createViewerSafeBattleLogService(
  repository: BattleEventRepository,
  privacyRepository: BattleHistoryPrivacyRepository,
  resolver?: Pick<
    CombatContentResolver,
    | 'resolvePinnedSkillDefinition'
    | 'resolvePinnedEssenceDefinition'
    | 'resolvePinnedResonanceDefinition'
  >,
): BattleLogService {
  return {
    async getLog(userId, battleSessionId) {
      const records = await collectBattleEventHistory((pageSize, before) =>
        before
          ? repository.findBattleEvents(userId, battleSessionId, pageSize, before)
          : repository.findBattleEvents(userId, battleSessionId, pageSize),
      )
      const battleVersions = [...new Set(records.map((record) => record.battleVersion))]
      const authority = await privacyRepository.findBattleHistoryPrivacy(
        userId,
        battleSessionId,
        battleVersions,
      )
      const projected = projectBattleHistoryForViewer(
        records,
        authority.journals,
        authority.viewer,
        authority.buildAuthority
          ? (record) => {
              const entry = buildBattleLogView(battleSessionId, [record]).entries[0]
              return entry
                ? verifiedRecordedEffectOrigin(entry, record, authority.buildAuthority!)
                : null
            }
          : undefined,
      )
      const view = buildBattleLogView(battleSessionId, projected)
      const admitted = {
        ...view,
        entries: view.entries.map((entry) => {
          const statusId = entry.statusId ?? entry.periodicStatusId
          const battleTag = statusId
            ? battleTagForStatus(authority.buildAuthority?.tagPresentations, { statusId })
            : undefined
          return battleTag ? { ...entry, battleTag } : entry
        }),
      }
      return attachRecordedBattleLogSkillContext(
        admitted,
        projected,
        authority.buildAuthority,
        resolver,
        authority.capturedAbilitySources,
      )
    },
  }
}
