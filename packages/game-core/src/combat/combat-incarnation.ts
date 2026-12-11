import {
  applyInvokedEffects,
  hasInvokedEffect,
  invokedHorizonBoundaries,
  invokedTitanAnchor,
} from './combat-invoked-effects'
import type { CombatEncounterState } from './actions'
import type { BattleCombatant } from './battle-state'
import type { AbilityBehavior } from './combat-definition'
import { isInvokedEffect } from './combat-exclusive-tags'
import { captureIncarnation, defaultIncarnationAbility } from './combat-incarnation-definitions'
import type { CapturedCombatAbilitySource } from './combat-behavior-capture'
import { reconcileCombatAbilitySources } from './combat-behavior-runtime'
import { advanceBattleRng } from './battle-state'
import { combatAbilityCooldown, skillCooldownResourceKey } from './skill-cooldowns'
import { invokedSwordLocations } from './combat-invoked-sovereignty'

export { parseIncarnationAbility } from './combat-incarnation-definitions'
const AP_KEY = 'pv1f.action-economy'

export interface CombatIncarnationState {
  readonly sourceInstanceId: string
  readonly soulState: 'ascension' | 'severence'
  readonly reversedOnTurn?: number
  readonly committed: boolean
  readonly steadyStateTurns: number
  readonly splitMoment?: 'severence' | 'severence-earth'
  readonly splitMomentTurn?: number
  readonly generatedSkillSourceId?: string
  readonly lastGeneratedSkillId?: string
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

export function defaultTimevaultAbility() {
  return defaultIncarnationAbility('timevault')
}

export function capturedTimevault(ownerCombatantId: string, contentVersion = 1) {
  return captureIncarnation('timevault', ownerCombatantId, contentVersion)
}

export function activeIncarnationBehavior(runtime: CombatIncarnationState | undefined) {
  return runtime?.splitMoment ?? runtime?.soulState ?? 'ascension'
}

export function rotateInvokedTechnique<T extends CombatEncounterState>(
  state: T,
  actorId: string,
): T {
  const runtime = state.incarnations?.[actorId]
  const abilityRuntime = state.abilityRuntime
  if (!runtime || !abilityRuntime) return state
  const sources = state.capturedAbilitySources ?? []
  const invoking = sources.find((row) => row.sourceInstanceId === runtime.sourceInstanceId)
  if (!invoking?.invocationPool) return state
  const pool = hasInvokedEffect(state, actorId, 'invoked-random-technique')
    ? invoking.invocationPool[runtime.soulState].filter(
        (row) => row.abilityId !== runtime.lastGeneratedSkillId,
      )
    : []
  const removing = runtime.generatedSkillSourceId
  if (!pool.length && !removing) return state
  const battle = state.tactical.battle
  const draw = pool.length ? advanceBattleRng(battle.rng) : null
  const generated = draw ? pool[draw.value % pool.length] : undefined
  const cooldowns = new Set(
    generated?.definition.behaviors.flatMap((behavior) => {
      const cooldown = combatAbilityCooldown(state, generated, behavior.cooldown)
      return cooldown ? [skillCooldownResourceKey(cooldown)] : []
    }) ?? [],
  )
  const reset = Boolean(generated && hasInvokedEffect(state, actorId, 'invoked-cooldown-reset'))
  const next: T = {
    ...state,
    tactical: {
      ...state.tactical,
      battle: {
        ...battle,
        rng: draw?.state ?? battle.rng,
        combatants: reset
          ? battle.combatants.map((unit) =>
              unit.id === actorId
                ? {
                    ...unit,
                    temporaryResources: unit.temporaryResources.filter(
                      (row) => !cooldowns.has(row.key),
                    ),
                  }
                : unit,
            )
          : battle.combatants,
      },
    },
    incarnations: {
      ...state.incarnations,
      [actorId]: {
        ...runtime,
        generatedSkillSourceId: generated?.sourceInstanceId,
        lastGeneratedSkillId: generated?.abilityId ?? runtime.lastGeneratedSkillId,
      },
    },
  }
  return reconcileCombatAbilitySources(next, [
    ...sources.filter(
      (row) =>
        row.sourceInstanceId !== removing &&
        abilityRuntime.activeSourceIds.includes(row.sourceInstanceId),
    ),
    ...(generated ? [generated] : []),
  ]) as T
}

export function activeInvokedTechnique(
  state: Pick<CombatEncounterState, 'incarnations' | 'abilityRuntime' | 'capturedAbilitySources'>,
  actorId: string,
) {
  const id = state.incarnations?.[actorId]?.generatedSkillSourceId
  if (!id || !state.abilityRuntime?.activeSourceIds.includes(id)) return undefined
  return state.capturedAbilitySources?.find((row) => row.sourceInstanceId === id)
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
  const available = activeIncarnationBehavior(runtime)
  if (behavior.id === 'severence-strike')
    return hasInvokedEffect(state, actorId, 'invoked-executioners-stance') &&
      runtime?.soulState === 'severence'
      ? undefined
      : 'Activate Severence to draw Executioner’s Blade.'
  if (
    behavior.id !== available &&
    !(
      behavior.id === `${available}-vertical` &&
      behavior.effects.some(
        ({ payload }) =>
          payload.type === 'invoked-world-division' || payload.type === 'invoked-world-inversion',
      )
    )
  )
    return 'This Soul State is unavailable for this battle.'
  if (runtime?.reversedOnTurn === state.tactical.battle.turnNumber)
    return 'Severence can activate on your next turn.'
  if (BigInt(actor.hp) * 100n >= BigInt(actor.maxHp) * 90n)
    return 'Incarnation activation requires HP below 90%.'
  if (runtime?.reserve || runtime?.debt || hasInvokedEffect(state, actorId, 'invoked-deathless'))
    return 'Finish the current Incarnation effect before activating again.'
  if (
    behavior.effects.some(
      ({ payload }) =>
        payload.type === 'invoked-world-division' || payload.type === 'invoked-world-inversion',
    ) &&
    invokedHorizonBoundaries(state).length
  )
    return 'A horizon boundary already divides this battlefield.'
  const resize = behavior.effects.find(({ payload }) => payload.type === 'invoked-resize')?.payload
  if (
    resize?.type === 'invoked-resize' &&
    (hasInvokedEffect(state, actorId, 'invoked-resize') ||
      !invokedTitanAnchor(state, actorId, resize.footprintWidth))
  )
    return resize.footprintWidth === 3
      ? 'Titan Form requires an available nine-tile footprint.'
      : 'Titan Form requires an available four-tile footprint.'
  if (
    behavior.effects.some(({ payload }) => payload.type === 'invoked-random-technique') &&
    !source.invocationPool?.[runtime?.soulState ?? 'ascension'].length
  )
    return 'No eligible Discipline Skills were available when this battle began.'
}

export function applyCombatIncarnation(
  state: CombatEncounterState,
  source: CapturedCombatAbilitySource,
  behavior: AbilityBehavior,
  targetId: string | null = null,
  landed = true,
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
  if (landed)
    state = applyInvokedEffects(
      state,
      source,
      behavior,
      targetId,
      invokedSwordLocations(state, behavior),
    )
  const steadyStateTurns = Math.max(
    runtime.steadyStateTurns,
    runtime.reserve?.remainingTurns ?? 0,
    runtime.debt ? 2 : 0,
  )
  const result = {
    ...state,
    incarnations: {
      ...state.incarnations,
      [actorId]: { ...runtime, steadyStateTurns, committed: true },
    },
  }
  return landed &&
    behavior.effects.some(({ payload }) => payload.type === 'invoked-random-technique')
    ? rotateInvokedTechnique(result, actorId)
    : result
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
  let runtime = state.incarnations?.[actorId]
  if (!runtime) return { state, allowance: baseAp }
  const turnNumber = state.tactical.battle.turnNumber
  if (
    runtime.soulState === 'severence' &&
    runtime.reversedOnTurn !== turnNumber &&
    runtime.splitMomentTurn !== turnNumber
  ) {
    const source = state.capturedAbilitySources?.find(
      (row) => row.sourceInstanceId === runtime!.sourceInstanceId,
    )
    if (source?.definition.behaviors.some((behavior) => behavior.id === 'severence-earth')) {
      runtime = {
        ...runtime,
        splitMoment: runtime.splitMoment === 'severence' ? 'severence-earth' : 'severence',
        splitMomentTurn: turnNumber,
      }
      state = { ...state, incarnations: { ...state.incarnations, [actorId]: runtime } }
    }
  }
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
