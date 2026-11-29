import { starlessStatusPresentation } from '@aurevane/game-core/content/starless-crown'
import type { CombatStatusInstance } from '@aurevane/game-core/combat/actions'
import { gameplayStatusName } from '../../lib/battle/combat-interaction-presentation'
import { combatStatusDetails } from '@aurevane/game-core/combat/status-content'
import { PV1F_COMBAT_CONTENT } from '@aurevane/game-core/combat/pv1f-action-economy'
import { statusDamageMultiplierBasisPoints } from '../../lib/status-potency-presentation'
import { capturedBattleEffectStatus } from '../../lib/battle/battle-effect-captured-policy'
import { battleEffectLifetime } from './battle-effect-lifetime'
import {
  terrainBattleEffectPresentation,
  type BattlePresentedStatus,
} from '../../lib/battle/battle-elevation-effects'

const BASIS_POINTS = 10_000

export type BattleEffectSummaryTone = 'buff' | 'debuff' | 'neutral'
export type BattleEffectSummaryItem = {
  label: string
  value: string
  tone: BattleEffectSummaryTone
}

export type BattleStatusSummaryInput = Pick<
  CombatStatusInstance,
  'statusId' | 'statusVersion' | 'stacks'
> &
  Partial<
    Pick<
      CombatStatusInstance,
      | 'timingState'
      | 'activationRound'
      | 'durationScope'
      | 'remainingRoundBoundaries'
      | 'remainingOwnerTurnStarts'
      | 'remainingOwnerTurnEnds'
      | 'sourceScopedMark'
      | 'sourceCombatantId'
      | 'potencyBasisPoints'
      | 'applicationModifiers'
    >
  > &
  Pick<
    BattlePresentedStatus,
    | 'presentationDuration'
    | 'percentageDamage'
    | 'percentageDotProfile'
    | 'percentageDotStage'
    | 'effectStackingPolicyVersion'
    | 'elementalDamagePolicyVersion'
    | 'recoveryApplications'
    | 'recovery'
    | 'recoverySkipsCurrentTurnEnd'
    | 'barrier'
  >

function compactPercent(value: number): string {
  const percent = Math.abs(value) / 100
  return Number.isInteger(percent) ? String(percent) : percent.toFixed(1)
}

/**
 * Vulnerabilities are shown as the total incoming-damage rate so a 2.5x
 * multiplier reads as 250%. Reductions remain a signed delta from normal so
 * Guard's 0.85x multiplier keeps its familiar -15% presentation.
 */
export function formatIncomingDamageEffect(multiplierBasisPoints: number): string {
  if (multiplierBasisPoints > BASIS_POINTS) {
    return `${compactPercent(multiplierBasisPoints)}%`
  }

  const delta = multiplierBasisPoints - BASIS_POINTS
  if (delta === 0) return '±0%'
  return `${delta > 0 ? '+' : '−'}${compactPercent(delta)}%`
}

export function statusIsBeneficial(statusId: string, effect?: BattleStatusSummaryInput): boolean {
  const terrain = effect ? terrainBattleEffectPresentation(effect) : null
  if (terrain) return terrain.kind === 'Buff'
  const crown = starlessStatusPresentation(statusId, effect?.statusVersion)
  if (crown) return crown.kind === 'Buff'
  return combatStatusDetails(statusId).kind === 'Buff' || statusId.startsWith('buff.')
}

export function statusLabel(statusId: string, effect?: BattleStatusSummaryInput): string {
  const terrain = effect ? terrainBattleEffectPresentation(effect) : null
  if (terrain) return terrain.label
  return (
    starlessStatusPresentation(statusId, effect?.statusVersion)?.label ??
    gameplayStatusName(statusId)
  )
}

export function statusDurationLabel(effect: BattleStatusSummaryInput): string {
  const terrain = terrainBattleEffectPresentation(effect)
  if (terrain) return terrain.duration
  return battleEffectLifetime(effect).duration
}

export function formatStatusStackCount(statusId: string, stacks: number): string {
  const count = Math.max(1, stacks)
  return `×${count}`
}

export function aggregateBattleStatusStacks<T extends BattleStatusSummaryInput>(
  statuses: readonly T[],
): T[] {
  const grouped = new Map<string, T>()

  for (const status of statuses) {
    const stacks = Math.max(1, status.stacks)
    const key = JSON.stringify([
      status.statusId,
      status.statusVersion,
      status.timingState ?? 'active',
      status.activationRound,
      status.durationScope,
      status.presentationDuration,
      status.remainingRoundBoundaries,
      status.remainingOwnerTurnEnds ?? status.remainingOwnerTurnStarts,
      // Taunt's condition is bound to its caster, including before activation.
      status.sourceScopedMark || status.statusId === 'challenged'
        ? status.sourceCombatantId
        : undefined,
      status.potencyBasisPoints,
      status.applicationModifiers,
      status.percentageDamage,
      status.percentageDotProfile,
      status.percentageDotStage,
      status.recoveryApplications,
      status.recovery,
      status.recoverySkipsCurrentTurnEnd,
      status.barrier,
    ])
    const existing = grouped.get(key)
    if (!existing) {
      grouped.set(key, { ...status, stacks })
      continue
    }

    grouped.set(key, {
      ...existing,
      stacks: Math.max(1, existing.stacks) + stacks,
    })
  }

  return [...grouped.values()]
}

export function summarizeBattleEffects(
  statuses: readonly BattleStatusSummaryInput[],
): BattleEffectSummaryItem[] {
  let damageTakenMultiplier = BASIS_POINTS
  let measuredDamageTaken = false
  const groupedStatuses = aggregateBattleStatusStacks(statuses)

  for (const rawStatus of groupedStatuses) {
    const status = capturedBattleEffectStatus(rawStatus)
    if (status.timingState === 'pending') continue
    const stacks = Math.max(1, status.stacks)

    const definition = PV1F_COMBAT_CONTENT.statuses.find(
      (candidate) => candidate.id === status.statusId && candidate.version === status.statusVersion,
    )
    if (!definition || definition.damageTakenMultiplierBasisPoints === BASIS_POINTS) continue

    measuredDamageTaken = true
    for (const application of status.applicationModifiers ?? [
      { stacks, potencyBasisPoints: status.potencyBasisPoints },
    ]) {
      const multiplier = statusDamageMultiplierBasisPoints(
        definition.damageTakenMultiplierBasisPoints,
        application.potencyBasisPoints,
      )
      if (multiplier === BASIS_POINTS) continue
      for (let stack = 0; stack < application.stacks; stack += 1) {
        const next = Math.round((damageTakenMultiplier * multiplier) / BASIS_POINTS)
        if (!Number.isSafeInteger(next)) {
          damageTakenMultiplier = Infinity
          break
        }
        if (next === damageTakenMultiplier) break
        damageTakenMultiplier = next
      }
      if (!Number.isFinite(damageTakenMultiplier)) break
    }
  }

  const summary: BattleEffectSummaryItem[] = []
  if (measuredDamageTaken) {
    const delta = damageTakenMultiplier - BASIS_POINTS
    summary.push({
      label: 'DMG IN',
      value: Number.isFinite(damageTakenMultiplier)
        ? formatIncomingDamageEffect(damageTakenMultiplier)
        : 'Very high',
      tone: delta < 0 ? 'buff' : delta > 0 ? 'debuff' : 'neutral',
    })
  }

  return summary
}
