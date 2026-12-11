import {
  commitCombatAbilityCommand,
  prepareCombatAbilityCommand,
  createCombatNativeAbilityRuntime,
} from './combat-ability-command'
import { combatAbilityCommandContext } from './combat-behavior-runtime'
import { defaultStarlessAbility, starlessAbilityEffect } from './combat-starless-definition'
import {
  addStarlessStatus,
  inspectStarlessSelection,
  applyStarlessEffect,
  findStarlessSource,
} from './starless-crown-effects'
import { combatEffectTimingRoundOffset } from './combat-effect-timing'
import { STARLESS_AP_COMMAND, type StarlessEyeId } from '../content/starless-crown'
import { executeCombatAction, type CombatTargetSelection } from './actions'
import { PV1F_COMBAT_CONTENT } from './pv1f-combat-content'
import { preparePv1fTurnEconomy, spendPv1fActionEconomy } from './pv1f-action-economy'
import {
  reattachStatDrivenCombatBridge,
  type StatDrivenCombatEncounterState,
} from './stat-driven-combat'

export { STARLESS_AP_COMMAND }
export { findStarlessSource, starlessCommand } from './starless-crown-effects'
export {
  isCanonicalStarlessPhantom,
  starlessAppraisalBonus,
  starlessCooldown,
} from './starless-crown-state'

function starlessCommandInput(
  state: StatDrivenCombatEncounterState,
  eye: StarlessEyeId | null,
  selection: CombatTargetSelection,
) {
  const actorId = state.tactical.battle.currentTurn?.combatantId
  if (!actorId || (eye === 'vorathiel' && state.starlessCrown?.echoes?.[actorId])) return undefined
  const source = findStarlessSource(state, actorId, eye)
  if (!source) return undefined
  return {
    state,
    actorId,
    root: { kind: 'canonical' as const, source },
    selection:
      selection.kind === 'self' ? { kind: 'unit' as const, combatantId: actorId } : selection,
    content: PV1F_COMBAT_CONTENT,
    context: combatAbilityCommandContext(state, source),
  }
}

export function quoteStarlessCommand(
  state: StatDrivenCombatEncounterState,
  eye: StarlessEyeId | null,
  selection: CombatTargetSelection,
) {
  state = preparePv1fTurnEconomy(state)
  const quote = inspectStarlessSelection(state, eye, selection, PV1F_COMBAT_CONTENT)
  const input = starlessCommandInput(state, eye, selection)
  if (!input) return quote
  const canonical = prepareCombatAbilityCommand(input)
  return {
    ...quote,
    error: canonical.evaluation.issues[0]?.message,
    evaluation: canonical.evaluation,
  }
}

export function executeStarlessCommand(
  state: StatDrivenCombatEncounterState,
  eye: StarlessEyeId | null,
  selection: CombatTargetSelection,
) {
  state = preparePv1fTurnEconomy(state)
  const input = starlessCommandInput(state, eye, selection)
  if (input) {
    const result = commitCombatAbilityCommand(input)
    return {
      ...result,
      state: reattachStatDrivenCombatBridge(
        result.state,
        (result.state as StatDrivenCombatEncounterState).statBridge ?? state.statBridge,
      ),
    }
  }
  const quote = inspectStarlessSelection(state, eye, selection, PV1F_COMBAT_CONTENT)
  const { actor, command, target } = quote
  if (quote.error) throw new Error(quote.error)
  state = spendPv1fActionEconomy(quote.state, command.cost)
  const events: unknown[] = [
    {
      event: 'combat_action_used',
      actorId: actor.id,
      actionId: quote.echo?.action.id ?? (eye ? `starless-crown.${eye}` : 'basic.inspect'),
    },
    {
      event: 'action_economy_spent',
      combatantId: actor.id,
      amount: command.cost,
      remaining: quote.before - command.cost,
    },
  ]
  if (quote.echo) {
    const echoes = { ...state.starlessCrown?.echoes }
    delete echoes[actor.id]
    const source = findStarlessSource(state, actor.id, eye)
    const result = executeCombatAction(
      { ...state, starlessCrown: { ...state.starlessCrown, echoes } },
      quote.echo.action,
      selection,
      PV1F_COMBAT_CONTENT,
      source ? combatAbilityCommandContext(state, source) : undefined,
    )
    return {
      state: result.state as StatDrivenCombatEncounterState,
      events: [events[1], ...result.events],
    }
  }
  if (eye) {
    const result = applyStarlessEffect(
      state,
      actor.id,
      starlessAbilityEffect(defaultStarlessAbility(eye)),
      selection,
      PV1F_COMBAT_CONTENT,
      undefined,
      createCombatNativeAbilityRuntime(state, PV1F_COMBAT_CONTENT),
    )
    return { ...result, events: [...events, ...result.events] }
  }
  {
    const round = state.tactical.battle.round
    const activatesOnRound = round + combatEffectTimingRoundOffset('delayed')
    const inspections = state.starlessCrown?.inspections ?? []
    const sameInspection = inspections.find(
      (row) =>
        row.observerId === actor.id &&
        row.targetId === target!.id &&
        row.activatesOnRound === activatesOnRound,
    )
    state = {
      ...state,
      starlessCrown: {
        ...state.starlessCrown,
        inspections: [
          ...inspections.filter((row) => row !== sameInspection),
          {
            observerId: actor.id,
            targetId: target!.id,
            activatesOnRound,
            stacks: (sameInspection?.stacks ?? 0) + 1,
          },
        ],
      },
    }
    state = addStarlessStatus(
      state,
      actor.id,
      'anticipation',
      2,
      round + combatEffectTimingRoundOffset('next-round'),
    )
  }
  return { state, events }
}
