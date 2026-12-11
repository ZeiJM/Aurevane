import {
  observeCombatNativeMutation,
  type CombatNativeExecutionHooks,
} from './combat-native-mutations'
import { collectCommittedHostileCommandDamage } from './combat-committed-damage'
import type {
  CombatContentCatalog,
  CombatEncounterState,
  CombatResolutionEvent,
  CombatResolutionTransition,
} from './actions'
import { validateCombatStatusDefinition } from './combat-authoring-validation'
import { healingDownAdjustedRecovery } from './combat-recovery-modifiers'
import { readInvokedResourceCeiling } from './combat-invoked-effects'

const ABSORB_BASIS_POINTS = 10_000
const ABSORB_HP_ACTION_ID = 'status.absorb-hp.current.v1'
const ABSORB_MP_ACTION_ID = 'status.absorb-mp.current.v1'

/** Consume only the original command's committed events, never reactive output. */
export function applyCommittedAbsorbRecovery(
  state: CombatEncounterState,
  events: readonly CombatResolutionEvent[],
  content: CombatContentCatalog,
  command: { sourceCombatantId: string; actionId: string },
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  const battle = state.tactical.battle
  const combatants = new Map(battle.combatants.map((unit) => [unit.id, unit]))
  const damageByTarget = collectCommittedHostileCommandDamage(state, events, command)

  const recoveredPools = new Map<string, { hp: number; mp: number }>()
  const recoveryEvents: CombatResolutionEvent[] = []
  for (const [targetId, damage] of damageByTarget) {
    const target = combatants.get(targetId)
    if (!target || target.hp <= 0) continue
    const rates = activeAbsorbBasisPoints(state, content, targetId)
    // Both resources use original HP damage, never the net loss after healing.
    const reduceRecovery = (amount: bigint) =>
      state.healingDownPolicyVersion === 1
        ? healingDownAdjustedRecovery(state, targetId, amount, content)
        : amount
    const hpRecovery = recoveryAmount(
      damage,
      rates.hp,
      readInvokedResourceCeiling(state, target, 'hp') - target.hp,
      reduceRecovery,
    )
    const mpRecovery = recoveryAmount(
      damage,
      rates.mp,
      readInvokedResourceCeiling(state, target, 'mp') - target.mp,
      reduceRecovery,
    )
    if (hpRecovery === 0 && mpRecovery === 0) continue

    const hpAfter = target.hp + hpRecovery
    const mpAfter = target.mp + mpRecovery
    recoveredPools.set(targetId, { hp: hpAfter, mp: mpAfter })
    if (hpRecovery > 0) {
      recoveryEvents.push({
        event: 'healing_applied',
        actionId: ABSORB_HP_ACTION_ID,
        sourceCombatantId: targetId,
        targetCombatantId: targetId,
        amount: hpRecovery,
        hpBefore: target.hp,
        hpAfter,
      })
    }
    if (mpRecovery > 0) {
      recoveryEvents.push({
        event: 'resource_changed',
        actionId: ABSORB_MP_ACTION_ID,
        sourceCombatantId: targetId,
        targetCombatantId: targetId,
        resource: 'mp',
        delta: mpRecovery,
        before: target.mp,
        after: mpAfter,
      })
    }
  }

  if (recoveryEvents.length === 0) return { state, events }

  let next = state
  for (const [targetId, pools] of recoveredPools) {
    const receipts = recoveryEvents.filter(
      (event) => 'targetCombatantId' in event && event.targetCombatantId === targetId,
    )
    next = observeCombatNativeMutation(
      nativeHooks,
      next,
      {
        state: {
          ...next,
          tactical: {
            ...next.tactical,
            battle: {
              ...next.tactical.battle,
              combatants: next.tactical.battle.combatants.map((unit) =>
                unit.id === targetId ? { ...unit, ...pools } : unit,
              ),
            },
          },
        },
        events: receipts,
      },
      { triggeringCombatantId: targetId, affectedCombatantIds: [targetId] },
    ).state
  }
  return { state: next, events: [...events, ...recoveryEvents] }
}

function recoveryAmount(
  damage: number,
  basisPoints: number,
  capacity: number,
  reduceRecovery: (amount: bigint) => bigint,
): number {
  if (basisPoints === 0 || capacity <= 0) return 0
  // Integer arithmetic keeps the percentage floor exact before the minimum-1 rule.
  const requested = (BigInt(damage) * BigInt(basisPoints)) / BigInt(ABSORB_BASIS_POINTS)
  const positive = reduceRecovery(requested > 0n ? requested : 1n)
  return Number(positive < BigInt(capacity) ? positive : BigInt(capacity))
}

function activeAbsorbBasisPoints(
  state: CombatEncounterState,
  content: CombatContentCatalog,
  targetId: string,
): { hp: number; mp: number } {
  const statuses = state.statusState.find((row) => row.combatantId === targetId)?.statuses ?? []
  let hp = 0n
  let mp = 0n
  for (const instance of statuses) {
    if (instance.remainingOwnerTurnStarts <= 0 || instance.stacks <= 0) continue
    const definition = content.statuses.find(
      (status) => status.id === instance.statusId && status.version === instance.statusVersion,
    )
    if (
      !definition ||
      (definition.absorbHpBasisPoints === undefined && definition.absorbMpBasisPoints === undefined)
    )
      continue
    validateCombatStatusDefinition(definition)
    hp += BigInt(definition.absorbHpBasisPoints ?? 0) * BigInt(instance.stacks)
    mp += BigInt(definition.absorbMpBasisPoints ?? 0) * BigInt(instance.stacks)
  }
  if (state.effectStackingPolicyVersion === 1) {
    if (hp > BigInt(Number.MAX_SAFE_INTEGER) || mp > BigInt(Number.MAX_SAFE_INTEGER))
      throw new RangeError('Combined Absorb rate exceeds the safe integer range.')
    return { hp: Number(hp), mp: Number(mp) }
  }
  return {
    hp: Number(hp < BigInt(ABSORB_BASIS_POINTS) ? hp : BigInt(ABSORB_BASIS_POINTS)),
    mp: Number(mp < BigInt(ABSORB_BASIS_POINTS) ? mp : BigInt(ABSORB_BASIS_POINTS)),
  }
}
