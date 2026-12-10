import 'server-only'

import {
  activeIncarnationBehavior,
  activeInvokedTechnique,
  combatIncarnationIssue,
} from '@aurevane/game-core/combat/combat-incarnation'
import {
  combatAbilityCooldown,
  readSkillCooldown,
} from '@aurevane/game-core/combat/skill-cooldowns'
import {
  INCARNATION_ROSTER,
  incarnationPresentation,
  isIncarnationId,
} from '@aurevane/game-core/content/incarnation-roster'
import { INVOKED_TAGS } from '@aurevane/game-core/combat/combat-exclusive-tags'
import {
  hasInvokedEffect,
  invokedHorizonBoundaries,
  projectInvokedChambers,
} from '@aurevane/game-core/combat/combat-invoked-effects'
import {
  invokedSwordClaim,
  invokedSwordObjectives,
} from '@aurevane/game-core/combat/combat-invoked-sovereignty'
import type { CombatEncounterState } from '@aurevane/game-core/combat/actions'
import { incarnationAbilityArt } from '@/media/incarnation-art'
import type { BattleViewerEntitlement } from './battle-viewer-entitlement'

export function projectBattleIncarnationCommands(
  state: CombatEncounterState,
  viewer: BattleViewerEntitlement,
) {
  if (viewer.kind !== 'participant') return []
  return (state.capturedAbilitySources ?? []).flatMap((source) => {
    if (
      source.sourceKind !== 'incarnation' ||
      !viewer.controlledCombatantIds.has(source.ownerCombatantId) ||
      !state.abilityRuntime?.activeSourceIds.includes(source.sourceInstanceId)
    )
      return []
    const id = source.abilityId.slice('incarnation.'.length)
    const actor = state.tactical.battle.combatants.find((row) => row.id === source.ownerCombatantId)
    if (!isIncarnationId(id) || !actor) return []
    const identity = INCARNATION_ROSTER[id]
    const active = state.incarnations?.[actor.id]
    const soulState = active?.soulState ?? 'ascension'
    const behaviorId = hasInvokedEffect(state, actor.id, 'invoked-executioners-stance')
      ? 'severence-strike'
      : activeIncarnationBehavior(active)
    const display = incarnationPresentation(
      source.abilityId,
      behaviorId,
      source.incarnationPresentation,
    )!
    const behavior = source.definition.behaviors.find((row) => row.id === behaviorId)!
    const cooldown = combatAbilityCooldown(state, source, behavior.cooldown)
    const remaining = cooldown
      ? Math.min(cooldown.ownerTurns, readSkillCooldown(actor, cooldown).ticksRemaining)
      : 0
    const issue = combatIncarnationIssue(state, source, behavior)
    const costs = behavior.costs
    const generated = activeInvokedTechnique(state, actor.id)
    const generatedBehaviors =
      generated?.definition.behaviors.filter(
        (row) => row.activation === 'manual' && row.mode === 'action',
      ) ?? []
    return [
      {
        combatantId: actor.id,
        actionId: source.abilityId,
        name: display.name,
        label: source.incarnationPresentation?.name ?? identity.name,
        artwork: incarnationAbilityArt(display.artId),
        generated: generated
          ? {
              id: generated.abilityId,
              behaviors: generatedBehaviors.map((row) => ({
                id: row.id,
                costs: row.costs,
              })),
            }
          : null,
        scriptActive: hasInvokedEffect(state, actor.id, 'invoked-random-technique'),
        soulState,
        behaviorId: behavior.id,
        verticalBehaviorId: source.definition.behaviors.some(
          (row) => row.id === `${behavior.id}-vertical`,
        )
          ? `${behavior.id}-vertical`
          : null,
        target: behavior.targeting?.kind ?? 'self',
        costs: costs.map((row) => ({ ...row })),
        cooldownTurns: remaining,
        reason: issue ?? (remaining > 0 ? `Available in ${remaining} owner turns.` : null),
        canReverse: !active && actor.hp > 0,
        activated:
          !!active?.committed &&
          (soulState === 'ascension' || behaviorId === 'severence-strike' || remaining > 0),
        reserve: active?.reserve?.banked ?? 0,
        debt: active?.debt
          ? {
              allowance: active.debt.allowance,
              active: active.debt.activeOnTurn === state.tactical.battle.turnNumber,
            }
          : null,
      },
    ]
  })
}

export function projectBattleHorizons(state: CombatEncounterState) {
  return invokedHorizonBoundaries(state).map(({ axis, coordinate, inverted }) => ({
    axis,
    coordinate,
    inverted,
  }))
}

export function projectBattleSwords(state: CombatEncounterState, viewer: BattleViewerEntitlement) {
  const actorId = state.tactical.battle.currentTurn?.combatantId
  const claim =
    actorId && viewer.controlledCombatantIds.has(actorId) ? invokedSwordClaim(state, actorId) : null
  return {
    objectives: invokedSwordObjectives(state).map(({ position, claimantId }) => ({
      position,
      claimantId,
    })),
    claim: claim
      ? { position: claim.sword.position, cost: claim.sword.cost, affordable: claim.affordable }
      : null,
  }
}

export function projectBattleInvokedEffects(state: CombatEncounterState) {
  return state.tactical.battle.combatants.flatMap((unit) => {
    const effects = state.invokedEffects?.[unit.id] ?? []
    if (!effects.length || unit.hp <= 0) return []
    return [
      {
        combatantId: unit.id,
        chambers: projectInvokedChambers(state, unit),
        judgement: effects.filter((row) => row.payload.type === 'invoked-judgement').length,
        effects: effects.map((row) => ({
          id: row.payload.type,
          label: INVOKED_TAGS[row.payload.type].label,
          remainingTurns: row.remainingTurns,
        })),
      },
    ]
  })
}
