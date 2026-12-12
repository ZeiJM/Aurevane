import { pruneCombatEndure } from './combat-endure'
import { advanceCombatGroundAreas } from './combat-ground-areas'
import { createCombatNativeAbilityRuntime } from './combat-ability-command'
import { refreezeCapturedCombatAbilityState } from './combat-behavior-runtime'
import { observeCombatNativeMutation } from './combat-native-mutations'
import { removeDefeatedCombatSummons } from './combat-summons'
import { executeCombatAction, type CombatActionDefinition } from './actions'
import { finishCombatNativeConsequences } from './actions-legacy'
import {
  reorderBattleInitiative,
  type BattleCombatant,
  type BattleTemporaryResource,
} from './battle-state'
import { createTacticalBattleState } from './board'
import { PV1F_COMBAT_CONTENT, finishPv1fTurn, hasPv1fTurnActivity } from './pv1f-action-economy'
import {
  reattachStatDrivenCombatBridge,
  validateStatDrivenCombatEncounterState,
  type StatDrivenCombatEncounterState,
} from './stat-driven-combat'

export const PVP_MISSED_TURN_STREAK_KEY = 'pvp.missed-turn-streak' as const
export const AI_MISSED_TURN_STREAK_KEY = 'ai.missed-turn-streak' as const
export const PVP_LOWERED_GUARD_STATUS_ID = 'lowered-guard' as const
const RANKED_DUEL_MISSES_TO_FORFEIT = 2

const APPLY_LOWERED_GUARD: CombatActionDefinition = {
  id: 'battle.lowered-guard.apply',
  version: 1,
  sourceType: 'scenario',
  tags: ['afk', 'debuff'],
  target: {
    kind: 'self',
    teamPolicy: 'self',
    shape: { kind: 'single' },
    minimumRange: 0,
    maximumRange: 0,
    requiresLineOfSight: false,
    maximumElevationDifference: null,
    friendlyFire: 'allies-only',
  },
  cost: { spendsAction: false, mp: 0 },
  requirements: [],
  effects: [
    {
      type: 'apply-status',
      recipient: 'actor',
      statusId: PVP_LOWERED_GUARD_STATUS_ID,
      stacks: 1,
    },
  ],
}

export interface PvpQualityTransition {
  state: StatDrivenCombatEncounterState
  events: readonly unknown[]
}

export function createPvpQualityResources(): readonly BattleTemporaryResource[] {
  return createMissedTurnResources(PVP_MISSED_TURN_STREAK_KEY)
}

export function createAiQualityResources(): readonly BattleTemporaryResource[] {
  return createMissedTurnResources(AI_MISSED_TURN_STREAK_KEY)
}

export function prepareAiQualityCombatant(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
): StatDrivenCombatEncounterState {
  const combatant = getCombatant(state, combatantId)
  if (combatant.temporaryResources.some((resource) => resource.key === AI_MISSED_TURN_STREAK_KEY)) {
    return state
  }
  return rebuildCombatant(state, {
    ...combatant,
    temporaryResources: replaceResources(combatant.temporaryResources, createAiQualityResources()),
  })
}

export function timeoutPvpTurn(state: StatDrivenCombatEncounterState): PvpQualityTransition {
  return timeoutTrackedTurn(state, {
    streakKey: PVP_MISSED_TURN_STREAK_KEY,
    timeoutEvent: 'pvp_turn_timed_out',
    loweredGuardEvent: 'pvp_lowered_guard_applied',
    label: 'PvP',
    loweredGuardEveryTimeout: true,
    loweredGuardDurationOwnerTurnStarts: 1,
    forfeitAfterMisses:
      state.rankedDuelPolicyVersion === 1 ? RANKED_DUEL_MISSES_TO_FORFEIT : undefined,
  })
}

export function timeoutAiTurn(state: StatDrivenCombatEncounterState): PvpQualityTransition {
  return timeoutTrackedTurn(state, {
    streakKey: AI_MISSED_TURN_STREAK_KEY,
    timeoutEvent: 'ai_turn_timed_out',
    loweredGuardEvent: 'ai_lowered_guard_applied',
    label: 'AI battle',
    // Current battles penalize every AFK timeout; legacy snapshots retain their two-miss rule.
    loweredGuardEveryTimeout: state.effectTimingPolicy !== undefined,
    loweredGuardDurationOwnerTurnStarts: 1,
  })
}

export function surrenderPvpCombatant(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
): PvpQualityTransition {
  if (state.tactical.battle.lifecycle !== 'active') {
    throw new Error('Only an active PvP combatant can surrender.')
  }
  const target = getCombatant(state, combatantId)
  if (target.hp <= 0) return { state, events: [] }

  // Forfeit cancels this holder's charge before the ordinary end-turn lifecycle can release it.
  let nextState = reattachStatDrivenCombatBridge(
    pruneCombatEndure(state, [combatantId]),
    state.statBridge,
  )
  const events: unknown[] = []
  if (state.tactical.battle.currentTurn?.combatantId === combatantId) {
    const placement = state.tactical.placements.find(
      (candidate) => candidate.combatantId === combatantId,
    )
    if (!placement) throw new Error('The surrendering combatant has no tactical placement.')
    const handedOff = finishPv1fTurn(nextState, placement.facing, true)
    nextState = handedOff.state
    events.push(...handedOff.events)
  }

  // The turn handoff already removes a surrendering active summon.
  const currentTarget = nextState.tactical.battle.combatants.find((unit) => unit.id === combatantId)
  if (currentTarget) nextState = rebuildCombatant(nextState, { ...currentTarget, hp: 0 })
  events.push({ event: 'pvp_combatant_surrendered', combatantId })

  const livingTeams = new Set(
    nextState.tactical.battle.combatants
      .filter((combatant) => combatant.hp > 0)
      .map((combatant) => combatant.teamId),
  )

  if (livingTeams.size <= 1) {
    const winningTeamId = [...livingTeams][0] ?? null
    const battle = reorderBattleInitiative({
      ...nextState.tactical.battle,
      lifecycle: 'completed' as const,
      currentTurn: null,
    })
    const tactical = createTacticalBattleState({ ...nextState.tactical, battle })
    nextState = reattachStatDrivenCombatBridge(
      advanceCombatGroundAreas(pruneCombatEndure({ ...nextState, tactical })),
      nextState.statBridge,
    )
    events.push({ event: 'battle_completed', winningTeamId })
  }

  nextState = refreezeCapturedCombatAbilityState(nextState)
  assertValid(nextState)
  return { state: nextState, events }
}

export function resetPvpMissedTurnStreak(
  state: StatDrivenCombatEncounterState,
): StatDrivenCombatEncounterState {
  return resetMissedTurnStreak(state, PVP_MISSED_TURN_STREAK_KEY)
}

export function resetAiMissedTurnStreak(
  state: StatDrivenCombatEncounterState,
): StatDrivenCombatEncounterState {
  return resetMissedTurnStreak(state, AI_MISSED_TURN_STREAK_KEY)
}

export function isPvpQualityEncounter(state: StatDrivenCombatEncounterState): boolean {
  return hasQualityResource(state, PVP_MISSED_TURN_STREAK_KEY)
}

export function isAiQualityEncounter(state: StatDrivenCombatEncounterState): boolean {
  return hasQualityResource(state, AI_MISSED_TURN_STREAK_KEY)
}

function createMissedTurnResources(key: string): readonly BattleTemporaryResource[] {
  return [{ key, current: 0, maximum: 2 }]
}

function timeoutTrackedTurn(
  state: StatDrivenCombatEncounterState,
  options: {
    streakKey: string
    timeoutEvent: string
    loweredGuardEvent: string
    label: string
    loweredGuardEveryTimeout: boolean
    loweredGuardDurationOwnerTurnStarts: number | null
    forfeitAfterMisses?: number
  },
): PvpQualityTransition {
  const turn = state.tactical.battle.currentTurn
  if (state.tactical.battle.lifecycle !== 'active' || !turn) {
    throw new Error(`${options.label} timeout requires an active turn.`)
  }

  const actor = getCombatant(state, turn.combatantId)
  const streak = actor.temporaryResources.find((resource) => resource.key === options.streakKey)
  if (!streak) {
    throw new Error(`${options.label} timeout tracking is unavailable for this combatant.`)
  }

  const hadActivity = hasPv1fTurnActivity(state)
  const nativeHooks = createCombatNativeAbilityRuntime(state, PV1F_COMBAT_CONTENT)
  const nextStreak = hadActivity ? 0 : Math.min(2, streak.current + 1)
  let nextState = rebuildCombatant(state, {
    ...actor,
    temporaryResources: replaceResources(actor.temporaryResources, [
      { ...streak, current: nextStreak },
    ]),
  })
  const events: unknown[] = [
    {
      event: options.timeoutEvent,
      combatantId: actor.id,
      consecutiveMisses: nextStreak,
      hadActivity,
    },
  ]

  if (!hadActivity && (options.loweredGuardEveryTimeout || nextStreak >= 2)) {
    const applied = executeCombatAction(
      nextState,
      nextState.effectTimingPolicy
        ? {
            ...APPLY_LOWERED_GUARD,
            effects: APPLY_LOWERED_GUARD.effects.map((effect) => ({ ...effect, durationTurns: 1 })),
          }
        : APPLY_LOWERED_GUARD,
      { kind: 'self' },
      PV1F_COMBAT_CONTENT,
    )
    const statusApplied = applied.events.find(
      (event) => event.event === 'status_applied' && event.statusId === PVP_LOWERED_GUARD_STATUS_ID,
    )
    const statusPending = applied.events.some(
      (event) =>
        event.event === 'effect_pending' && event.effectTag === PVP_LOWERED_GUARD_STATUS_ID,
    )
    if ((!statusApplied || statusApplied.event !== 'status_applied') && !statusPending) {
      throw new Error('Lowered Guard application did not produce a status event.')
    }
    const observed = observeCombatNativeMutation(nativeHooks, nextState, applied, {
      actionId: APPLY_LOWERED_GUARD.id,
      triggeringCombatantId: actor.id,
      selectedCombatantId: actor.id,
      affectedCombatantIds: [actor.id],
    })
    const settled = nativeHooks?.settleOutcomes?.(observed) ?? observed
    nextState = reattachStatDrivenCombatBridge(settled.state, nextState.statBridge)
    if (options.loweredGuardDurationOwnerTurnStarts !== null && !nextState.effectTimingPolicy) {
      nextState = setStatusRemainingOwnerTurnStarts(
        nextState,
        actor.id,
        PVP_LOWERED_GUARD_STATUS_ID,
        options.loweredGuardDurationOwnerTurnStarts,
      )
    }
    events.push(...settled.events)
    events.push({
      event: options.loweredGuardEvent,
      combatantId: actor.id,
      remainingOwnerTurnStarts: options.loweredGuardDurationOwnerTurnStarts,
      damageTakenMultiplierBasisPoints: 25_000,
      stacks: statusApplied?.event === 'status_applied' ? statusApplied.stacks : 1,
      stacked: statusApplied?.event === 'status_applied' ? statusApplied.stacked : false,
      ...(statusPending ? { timingState: 'pending' } : {}),
    })
  }

  // Automatic children can defeat the timed-out actor or finish the battle.
  // Preserve that settled result; never finish a successor's turn or face a
  // terminal battle after the original timeout has already lost its authority.
  if (
    nextState.tactical.battle.lifecycle !== 'active' ||
    nextState.tactical.battle.currentTurn?.combatantId !== actor.id
  ) {
    return { state: nextState, events }
  }

  if (options.forfeitAfterMisses !== undefined && nextStreak >= options.forfeitAfterMisses) {
    const forfeited = forfeitRankedDuel(nextState, actor)
    return { state: forfeited.state, events: [...events, ...forfeited.events] }
  }

  const placement = nextState.tactical.placements.find(
    (candidate) => candidate.combatantId === actor.id,
  )
  if (!placement) throw new Error('The timed-out combatant has no tactical placement.')

  const ended = finishPv1fTurn(nextState, placement.facing, false, nativeHooks)
  return {
    state: ended.state,
    events: [...events, ...ended.events],
  }
}

function forfeitRankedDuel(
  state: StatDrivenCombatEncounterState,
  actor: BattleCombatant,
): PvpQualityTransition {
  // End the whole side, including any summons. A forfeited turn does not trigger end-turn actions.
  const battle = {
    ...state.tactical.battle,
    combatants: state.tactical.battle.combatants.map((combatant) =>
      combatant.teamId === actor.teamId ? { ...combatant, hp: 0 } : combatant,
    ),
  }
  const completed = finishCombatNativeConsequences({
    ...state,
    tactical: { ...state.tactical, battle },
  })
  const cleaned = removeDefeatedCombatSummons(
    reattachStatDrivenCombatBridge(pruneCombatEndure(completed.state), state.statBridge),
  )
  return {
    state: refreezeCapturedCombatAbilityState(cleaned.state),
    events: [
      { event: 'ranked_duel_forfeited', combatantId: actor.id },
      ...cleaned.events,
      ...completed.events,
    ],
  }
}

function setStatusRemainingOwnerTurnStarts(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
  statusId: string,
  remainingOwnerTurnStarts: number,
): StatDrivenCombatEncounterState {
  const statusState = state.statusState.map((row) =>
    row.combatantId === combatantId
      ? {
          ...row,
          statuses: row.statuses.map((status) =>
            status.statusId === statusId ? { ...status, remainingOwnerTurnStarts } : status,
          ),
        }
      : row,
  )
  const next = { ...state, statusState }
  assertValid(next)
  return next
}

function resetMissedTurnStreak(
  state: StatDrivenCombatEncounterState,
  streakKey: string,
): StatDrivenCombatEncounterState {
  const actorId = state.tactical.battle.currentTurn?.combatantId
  if (!actorId) return state
  const actor = getCombatant(state, actorId)
  const streak = actor.temporaryResources.find((resource) => resource.key === streakKey)
  if (!streak || streak.current === 0) return state
  return rebuildCombatant(state, {
    ...actor,
    temporaryResources: replaceResources(actor.temporaryResources, [{ ...streak, current: 0 }]),
  })
}

function hasQualityResource(state: StatDrivenCombatEncounterState, key: string): boolean {
  return state.tactical.battle.combatants.some((combatant) =>
    combatant.temporaryResources.some((resource) => resource.key === key),
  )
}

function getCombatant(state: StatDrivenCombatEncounterState, combatantId: string): BattleCombatant {
  const combatant = state.tactical.battle.combatants.find(
    (candidate) => candidate.id === combatantId,
  )
  if (!combatant) throw new Error(`Unknown combatant ${combatantId}.`)
  return combatant
}

function replaceResources(
  current: readonly BattleTemporaryResource[],
  replacements: readonly BattleTemporaryResource[],
): readonly BattleTemporaryResource[] {
  const replacementKeys = new Set(replacements.map((resource) => resource.key))
  return [
    ...current
      .filter((resource) => !replacementKeys.has(resource.key))
      .map((resource) => ({ ...resource })),
    ...replacements.map((resource) => ({ ...resource })),
  ].sort((left, right) => left.key.localeCompare(right.key))
}

function rebuildCombatant(
  state: StatDrivenCombatEncounterState,
  combatant: BattleCombatant,
): StatDrivenCombatEncounterState {
  const battle = {
    ...state.tactical.battle,
    combatants: state.tactical.battle.combatants.map((candidate) =>
      candidate.id === combatant.id ? combatant : candidate,
    ),
  }
  const tactical = createTacticalBattleState({ ...state.tactical, battle })
  const encounter = pruneCombatEndure({ ...state, tactical })
  const next = refreezeCapturedCombatAbilityState(
    reattachStatDrivenCombatBridge(encounter, state.statBridge),
  )
  assertValid(next)
  return next
}

function assertValid(state: StatDrivenCombatEncounterState): void {
  const issues = validateStatDrivenCombatEncounterState(state)
  if (issues.length > 0) {
    throw new Error(`Invalid battle quality state: ${issues[0]?.field}: ${issues[0]?.message}`)
  }
}
