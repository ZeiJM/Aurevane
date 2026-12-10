import type { CombatEncounterState } from './actions'
import type { BattleCombatant } from './battle-state'
import { defaultInvokedEffect, isInvokedEffect } from './combat-exclusive-tags'
import {
  parseAbilityDefinition,
  type AbilityBehavior,
  type AbilityDefinition,
} from './combat-definition'
import type { CapturedCombatAbilitySource } from './combat-behavior-capture'

const SOUL_ACTIVATION_AP = 100
const SOUL_REVERSAL_AP = 10
const TIMEVAULT_ID = 'incarnation.timevault'
const AP_KEY = 'pv1f.action-economy'
const ACTOR_TARGET = {
  kind: 'self',
  teamPolicy: 'self',
  friendlyFire: 'allies-only',
  shape: { kind: 'single' },
  minimumRange: 0,
  maximumRange: 0,
  maximumSelections: 1,
  requiresLineOfSight: false,
  maximumElevationDifference: null,
} as const
const timevaultEffects = {
  ascension: ['invoked-ap-reserve', 'invoked-steady-state'],
  severence: ['invoked-ap-refresh', 'invoked-ap-debt', 'invoked-steady-state'],
  'soul-reversal': ['invoked-soul-reversal'],
} as const

export interface CombatIncarnationState {
  readonly sourceInstanceId: string
  readonly soulState: 'ascension' | 'severence'
  readonly reversedOnTurn?: number
  readonly committed: boolean
  readonly steadyStateTurns: number
  readonly reserve?: {
    readonly maximum: number
    readonly remainingTurns: number
    readonly banked: number
  }
  readonly debt?: {
    readonly allowance: number
    readonly chargedOnTurn: number
    readonly activeOnTurn?: number
  }
}

export function defaultTimevaultAbility(): AbilityDefinition {
  return {
    schemaVersion: 1,
    behaviors: (Object.keys(timevaultEffects) as (keyof typeof timevaultEffects)[]).map((id) => ({
      id,
      activation: 'manual',
      mode: 'action',
      classification: 'utility',
      costs: [
        { resource: 'ap', amount: id === 'soul-reversal' ? SOUL_REVERSAL_AP : SOUL_ACTIVATION_AP },
      ],
      cooldown:
        id === 'soul-reversal' ? null : { key: id, ownerTurns: id === 'ascension' ? 99 : 10 },
      requirements: null,
      targeting: ACTOR_TARGET,
      effects: timevaultEffects[id].map((tag) => ({
        id: tag,
        timing: 'instant',
        payload:
          tag === 'invoked-steady-state' && id === 'severence'
            ? { type: tag, recipient: 'actor', durationTurns: 2 }
            : defaultInvokedEffect(tag),
      })),
    })),
  }
}

export function parseIncarnationAbility(value: unknown, abilityId: string): AbilityDefinition {
  if (abilityId !== TIMEVAULT_ID) throw new TypeError('Unsupported Incarnation identity.')
  const definition = parseAbilityDefinition(value, { kind: 'incarnation', id: abilityId })
  if (definition.behaviors.length !== 3)
    throw new TypeError('An Incarnation requires both Soul States and Soul Reversal.')
  for (const behavior of definition.behaviors) {
    const id = behavior.id as keyof typeof timevaultEffects
    const allowed = Object.hasOwn(timevaultEffects, id) ? timevaultEffects[id] : undefined
    const activationAp = id === 'soul-reversal' ? SOUL_REVERSAL_AP : SOUL_ACTIVATION_AP
    if (
      !allowed ||
      behavior.effects.length !== allowed.length ||
      behavior.effects.some(
        (effect, ordinal) =>
          effect.payload.type !== allowed[ordinal] || effect.requirements != null,
      ) ||
      behavior.costs.find((entry) => entry.resource === 'ap')?.amount !== activationAp ||
      behavior.targeting?.kind !== 'self' ||
      behavior.targeting.maximumSelections !== 1 ||
      behavior.groundArea ||
      behavior.classification !== 'utility' ||
      (id === 'soul-reversal' &&
        (behavior.costs.length !== 1 || behavior.requirements || behavior.cooldown))
    )
      throw new TypeError('Invalid Incarnation Soul State or activation contract.')
  }
  return definition
}

export function capturedTimevault(
  ownerCombatantId: string,
  contentVersion = 1,
): CapturedCombatAbilitySource {
  return {
    schemaVersion: 1,
    sourceInstanceId: JSON.stringify([TIMEVAULT_ID, ownerCombatantId, contentVersion]),
    ownerCombatantId,
    abilityId: TIMEVAULT_ID,
    contentVersion,
    sourceKind: 'incarnation',
    tags: ['incarnation'],
    definition: defaultTimevaultAbility(),
  }
}

export function combatIncarnationIssue(
  state: CombatEncounterState,
  source: CapturedCombatAbilitySource,
  behavior: AbilityBehavior,
): string | undefined {
  const actorId = source.ownerCombatantId
  const actor = state.tactical.battle.combatants.find((unit) => unit.id === actorId)
  const runtime = state.incarnations?.[actorId]
  if (
    !actor ||
    state.tactical.battle.currentTurn?.combatantId !== actorId ||
    !state.abilityRuntime?.activeSourceIds.includes(source.sourceInstanceId) ||
    (state.capturedAbilitySources ?? []).filter(
      (row) =>
        row.ownerCombatantId === actorId &&
        row.sourceKind === 'incarnation' &&
        state.abilityRuntime!.activeSourceIds.includes(row.sourceInstanceId),
    ).length !== 1 ||
    state.effectState?.summons?.some((summon) => summon.combatantId === actorId) ||
    (runtime && runtime.sourceInstanceId !== source.sourceInstanceId)
  )
    return 'This combatant has no available Incarnation.'
  if (behavior.id === 'soul-reversal')
    return runtime ? 'Your Soul State is already committed for this battle.' : undefined
  if (behavior.id !== (runtime?.soulState ?? 'ascension'))
    return 'This Soul State is unavailable for this battle.'
  if (runtime?.reversedOnTurn === state.tactical.battle.turnNumber)
    return 'Severence can activate on your next turn.'
  if (BigInt(actor.hp) * 100n >= BigInt(actor.maxHp) * 90n)
    return 'Incarnation activation requires HP below 90%.'
  if (runtime?.reserve || runtime?.debt)
    return 'Finish the current Incarnation effect before activating again.'
}

export function applyCombatIncarnation(
  state: CombatEncounterState,
  source: CapturedCombatAbilitySource,
  behavior: AbilityBehavior,
): CombatEncounterState {
  if (combatIncarnationIssue(state, source, behavior)) return state
  const actorId = source.ownerCombatantId
  const turnNumber = state.tactical.battle.turnNumber
  let runtime: CombatIncarnationState = state.incarnations?.[actorId] ?? {
    sourceInstanceId: source.sourceInstanceId,
    soulState: 'ascension',
    committed: false,
    steadyStateTurns: 0,
  }
  for (const { payload } of behavior.effects) {
    if (!isInvokedEffect(payload)) continue
    switch (payload.type) {
      case 'invoked-soul-reversal':
        runtime = {
          ...runtime,
          soulState: 'severence',
          committed: true,
          reversedOnTurn: turnNumber,
        }
        break
      case 'invoked-ap-reserve':
        runtime = {
          ...runtime,
          reserve: {
            maximum: payload.maximumReserve,
            remainingTurns: payload.durationTurns,
            banked: 0,
          },
        }
        break
      case 'invoked-ap-refresh':
        state = withActionEconomy(state, actorId, payload.availableAp)
        break
      case 'invoked-ap-debt':
        runtime = {
          ...runtime,
          debt: { allowance: payload.availableAp, chargedOnTurn: turnNumber },
        }
        break
      case 'invoked-steady-state':
        runtime = {
          ...runtime,
          steadyStateTurns: Math.max(runtime.steadyStateTurns, payload.durationTurns),
        }
        break
    }
  }
  const steadyStateTurns = Math.max(
    runtime.steadyStateTurns,
    runtime.reserve?.remainingTurns ?? 0,
    runtime.debt ? 2 : 0,
  )
  return {
    ...state,
    incarnations: {
      ...state.incarnations,
      [actorId]: { ...runtime, steadyStateTurns, committed: true },
    },
  }
}

function withActionEconomy(
  state: CombatEncounterState,
  id: string,
  allowance: number,
): CombatEncounterState {
  const battle = state.tactical.battle
  return {
    ...state,
    tactical: {
      ...state.tactical,
      battle: {
        ...battle,
        combatants: battle.combatants.map((unit) =>
          unit.id !== id
            ? unit
            : {
                ...unit,
                temporaryResources: unit.temporaryResources.map((resource) =>
                  resource.key !== AP_KEY
                    ? resource
                    : { ...resource, current: allowance, maximum: allowance },
                ),
              },
        ),
      },
    },
  }
}

export function finishIncarnationOwnerTurn<T extends CombatEncounterState>(
  state: T,
  outgoing: BattleCombatant,
  turnNumber: number,
): T {
  const runtime = state.incarnations?.[outgoing.id]
  if (!runtime) return state
  const { reserve, debt, ...rest } = runtime
  const ap = outgoing.temporaryResources.find((resource) => resource.key === AP_KEY)
  const banked =
    ap && reserve && ap.maximum - ap.current <= 100 ? Math.min(100, ap.current, reserve.maximum) : 0
  return {
    ...state,
    incarnations: {
      ...state.incarnations,
      [outgoing.id]: {
        ...rest,
        steadyStateTurns: Math.max(0, runtime.steadyStateTurns - 1),
        ...(reserve && reserve.remainingTurns > 1
          ? { reserve: { ...reserve, banked, remainingTurns: reserve.remainingTurns - 1 } }
          : {}),
        ...(debt && debt.activeOnTurn !== turnNumber ? { debt } : {}),
      },
    },
  }
}

export function prepareIncarnationEconomy<T extends CombatEncounterState>(
  state: T,
  actorId: string,
  baseAp: number,
) {
  const runtime = state.incarnations?.[actorId]
  if (!runtime) return { state, allowance: baseAp }
  const turnNumber = state.tactical.battle.turnNumber
  const { debt, reserve } = runtime
  if (debt && debt.chargedOnTurn < turnNumber) {
    const next = { ...runtime, debt: { ...debt, activeOnTurn: turnNumber } }
    return {
      state: { ...state, incarnations: { ...state.incarnations, [actorId]: next } },
      allowance: debt.allowance,
    }
  }
  return { state, allowance: baseAp + (reserve?.banked ?? 0) }
}
