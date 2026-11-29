import { effectiveCombatStatProfile } from './combat-stat-bonuses'
import { starlessStatus } from './starless-crown-state'
import { hasConfiguredRevealed } from './combat-status-tuning'
import { accuracyActionForRecipient } from './combat-effect-delivery-eligibility'
import { combatEvaluatedEffectRecipientIds } from './combat-effect-recipients'
import { validAccuracy, type CombatAccuracyRule } from './combat-definition'
import {
  airborneGroundMiss,
  airborneAttackAction,
  combatActionHasGroundDelivery,
} from './combat-airborne'
import { terrainEvasionBonusBasisPoints } from './combat-stat-balance'
import { facingHitChanceModifierBasisPoints } from './combat-duel-balance'
import { advanceBattleRng } from './battle-state'
import { combatAccuracyStatusModifier } from './combat-accuracy-status'
import { combatTargetAllowsHostileHit } from './combat-targeting-shapes'
import type {
  CombatActionDefinition,
  CombatActionEvaluation,
  CombatEncounterState,
  CombatContentCatalog,
} from './actions'

const BASIS_POINTS = 10_000
export const COMBAT_SKILL_ACCURACY_RULES_VERSION = 1 as const

export interface CombatAccuracyAuthoring {
  /** Private canonical hit rule; mutually exclusive with legacy authoring. */
  readonly accuracyRule?: CombatAccuracyRule
  readonly accuracyMode?: 'automatic' | 'per-target'
  readonly accuracyModifierBasisPoints?: number
}

export interface CombatTargetHitChance {
  targetCombatantId: string
  hitChanceBasisPoints: number
}

export interface CombatSkillAccuracyResolvedEvent extends CombatTargetHitChance {
  event: 'combat_accuracy_resolved'
  actionId: string
  sourceCombatantId: string
  rollBasisPoints: number
  hit: boolean
  effectOrdinals?: readonly number[]
  accuracyRulesVersion: typeof COMBAT_SKILL_ACCURACY_RULES_VERSION
}

export function validateCombatAccuracyDefinition(
  definition: CombatAccuracyAuthoring & {
    readonly nativeBasicAttackCommand?: true
    readonly equipmentBasicAttackCommand?: true
    readonly sourceType?: string
    readonly target?: CombatActionDefinition['target']
    readonly effects?: readonly { readonly recipient: string; readonly target?: unknown }[]
  },
): void {
  if (
    definition.equipmentBasicAttackCommand !== undefined &&
    (definition.equipmentBasicAttackCommand !== true ||
      definition.nativeBasicAttackCommand !== true ||
      definition.sourceType !== 'basic-attack')
  )
    throw new TypeError('invalid-equipment-basic-command-marker')
  if (
    definition.nativeBasicAttackCommand !== undefined &&
    (definition.nativeBasicAttackCommand !== true ||
      definition.sourceType !== 'basic-attack' ||
      (!definition.equipmentBasicAttackCommand &&
        (definition.target?.kind !== 'unit' || definition.accuracyRule !== undefined)) ||
      definition.accuracyMode !== undefined ||
      definition.accuracyModifierBasisPoints !== undefined)
  )
    throw new TypeError('invalid-native-basic-command-marker')
  if (definition.accuracyRule !== undefined) {
    if (!validAccuracy(definition.accuracyRule))
      throw new TypeError('Invalid canonical combat accuracy rule.')
    if (
      definition.accuracyMode !== undefined ||
      definition.accuracyModifierBasisPoints !== undefined
    )
      throw new TypeError('Canonical and legacy combat accuracy authoring conflict.')
    if (definition.sourceType === 'basic-attack' && !definition.equipmentBasicAttackCommand)
      throw new TypeError(
        'Canonical Basic Attack accuracy requires its canonical activation adapter.',
      )
    if (definition.target && !combatTargetAllowsHostileHit(definition.target, definition.effects))
      throw new TypeError('Canonical accuracy requires an applicable hostile recipient hit check.')
    if (
      definition.effects &&
      !definition.effects.some((effect) =>
        ['primary-unit', 'affected-units'].includes(effect.recipient),
      )
    )
      throw new TypeError('Canonical accuracy requires an applicable hit-dependent packet.')
  }
  if (
    definition.accuracyMode !== undefined &&
    definition.accuracyMode !== 'automatic' &&
    definition.accuracyMode !== 'per-target'
  ) {
    throw new TypeError('Combat accuracy mode is not supported.')
  }
  if (
    definition.accuracyModifierBasisPoints !== undefined &&
    (!Number.isSafeInteger(definition.accuracyModifierBasisPoints) ||
      Math.abs(definition.accuracyModifierBasisPoints) > 3_000)
  ) {
    throw new RangeError('Combat accuracy modifier must be an integer within +/-3000 basis points.')
  }
  if (definition.sourceType === 'basic-attack' && definition.accuracyMode !== undefined) {
    throw new TypeError(
      'Basic Attack retains its existing accuracy adapter; explicit Skill accuracy mode is not supported.',
    )
  }
}

/** Shared arithmetic only. Callers validate committed ratings and authored modifiers. */
export function calculateHitChanceBasisPoints(
  actor: { accuracy: number },
  target: { evasion: number },
  modifierBasisPoints = 0,
): number {
  return Math.max(0, Math.min(BASIS_POINTS, actor.accuracy - target.evasion + modifierBasisPoints))
}

export function forecastCombatSkillAccuracyForTarget(
  state: CombatEncounterState,
  action: CombatActionDefinition,
  actorId: string,
  targetCombatantId: string,
  content: CombatContentCatalog,
): CombatTargetHitChance | null {
  validateCombatAccuracyDefinition(action)
  if (airborneGroundMiss(state, action, targetCombatantId, content))
    return { targetCombatantId, hitChanceBasisPoints: 0 }
  action = airborneAttackAction(state, action, content)
  if (
    !action.nativeBasicAttackCommand &&
    action.accuracyMode !== 'per-target' &&
    action.accuracyRule === undefined
  )
    return null

  const actor = state.tactical.battle.combatants.find((unit) => unit.id === actorId)
  const target = state.tactical.battle.combatants.find((unit) => unit.id === targetCombatantId)
  if (!actor || !target) {
    throw new TypeError('Combat accuracy requires committed actor and target combatants.')
  }
  if (target.hp <= 0 || target.teamId === actor.teamId) return null

  if (action.nativeBasicAttackCommand && starlessStatus(state, targetCombatantId, 'anticipation'))
    return { targetCombatantId, hitChanceBasisPoints: 0 }

  if (hasConfiguredRevealed(state, targetCombatantId))
    return { targetCombatantId, hitChanceBasisPoints: 10000 }

  if (action.accuracyRule?.kind === 'fixed')
    return { targetCombatantId, hitChanceBasisPoints: action.accuracyRule.chanceBasisPoints }

  return {
    targetCombatantId,
    hitChanceBasisPoints: calculateHitChanceBasisPoints(
      { accuracy: committedRating(state, actorId, 'accuracy') },
      {
        evasion:
          committedRating(state, targetCombatantId, 'evasion') +
          terrainEvasionBonusBasisPoints(
            state,
            targetCombatantId,
            action.nativeBasicAttackCommand ? undefined : action.target.maximumElevationDifference,
          ),
      },
      (action.accuracyModifierBasisPoints ?? 0) +
        facingHitChanceModifierBasisPoints(state, actorId, targetCombatantId) +
        combatAccuracyStatusModifier(state, actorId, targetCombatantId, content),
    ),
  }
}

export function rollCombatSkillAccuracyForTarget(
  state: CombatEncounterState,
  action: CombatActionDefinition,
  actorId: string,
  targetCombatantId: string,
  content: CombatContentCatalog,
): {
  state: CombatEncounterState
  event: CombatSkillAccuracyResolvedEvent | null
} {
  const chance = forecastCombatSkillAccuracyForTarget(
    state,
    action,
    actorId,
    targetCombatantId,
    content,
  )
  if (!chance) return { state, event: null }

  const draw = advanceBattleRng(state.tactical.battle.rng)
  const rollBasisPoints = draw.value % BASIS_POINTS
  const event: CombatSkillAccuracyResolvedEvent = {
    event: 'combat_accuracy_resolved',
    actionId: action.id,
    sourceCombatantId: actorId,
    ...chance,
    rollBasisPoints,
    hit: rollBasisPoints < chance.hitChanceBasisPoints,
    accuracyRulesVersion: COMBAT_SKILL_ACCURACY_RULES_VERSION,
  }
  return {
    state: {
      ...state,
      tactical: {
        ...state.tactical,
        battle: { ...state.tactical.battle, rng: draw.state },
      },
    },
    event,
  }
}

/** Forecasts outcomes conditional on hits, never samples or exposes the next RNG draw. */
export function forecastCombatSkillAccuracy(
  state: CombatEncounterState,
  action: CombatActionDefinition,
  evaluation: CombatActionEvaluation,
  content: CombatContentCatalog,
): CombatActionEvaluation {
  validateCombatAccuracyDefinition(action)
  if (
    !evaluation.legal ||
    !evaluation.actorId ||
    (action.accuracyMode !== 'per-target' &&
      action.accuracyRule === undefined &&
      !action.nativeBasicAttackCommand &&
      !(state.airbornePolicyVersion === 1 && combatActionHasGroundDelivery(action)))
  )
    return evaluation
  const actorId = evaluation.actorId
  const actor = state.tactical.battle.combatants.find((unit) => unit.id === actorId)
  if (!actor) throw new TypeError('Combat accuracy requires the committed acting combatant.')
  const recipients = new Set<string>()
  for (const [ordinal, effect] of action.effects.entries()) {
    if (effect.type === 'create-terrain' || effect.recipient === 'actor') continue
    for (const id of combatEvaluatedEffectRecipientIds(state, action, evaluation, ordinal, content))
      recipients.add(id)
  }
  const hostileIds = [...recipients]
    .filter((id) => {
      const target = state.tactical.battle.combatants.find((unit) => unit.id === id)
      if (!target) throw new TypeError('Combat accuracy requires a committed recipient.')
      return (
        target.hp > 0 &&
        (target.teamId !== actor.teamId ||
          airborneGroundMiss(
            state,
            accuracyActionForRecipient(state, action, evaluation, id, content),
            id,
            content,
          ))
      )
    })
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0))
  const targetHitChances = hostileIds.flatMap((targetCombatantId) => {
    const chance = forecastCombatSkillAccuracyForTarget(
      state,
      accuracyActionForRecipient(state, action, evaluation, targetCombatantId, content),
      actorId,
      targetCombatantId,
      content,
    )
    return chance ? [chance] : []
  })
  return { ...evaluation, targetHitChances, projectionsAssumeHits: true }
}

/** Called only with server-owned state after ordinary legality. Results are never authored. */
export function rollCombatSkillAccuracy(
  state: CombatEncounterState,
  action: CombatActionDefinition,
  evaluation: CombatActionEvaluation | null,
  content: CombatContentCatalog,
): {
  state: CombatEncounterState
  events: readonly CombatSkillAccuracyResolvedEvent[]
  missedCombatantIds: ReadonlySet<string>
} {
  const missedCombatantIds = new Set<string>()
  const events: CombatSkillAccuracyResolvedEvent[] = []
  if (
    !evaluation?.legal ||
    !evaluation.actorId ||
    (action.accuracyMode !== 'per-target' &&
      action.accuracyRule === undefined &&
      !action.nativeBasicAttackCommand &&
      !(state.airbornePolicyVersion === 1 && combatActionHasGroundDelivery(action)))
  ) {
    return { state, events, missedCombatantIds }
  }
  const forecast = forecastCombatSkillAccuracy(state, action, evaluation, content)
  let rng = state.tactical.battle.rng
  for (const chance of forecast.targetHitChances ?? []) {
    const draw = advanceBattleRng(rng)
    rng = draw.state
    const rollBasisPoints = draw.value % BASIS_POINTS
    const hit = rollBasisPoints < chance.hitChanceBasisPoints
    if (!hit) missedCombatantIds.add(chance.targetCombatantId)
    events.push({
      event: 'combat_accuracy_resolved',
      actionId: action.id,
      sourceCombatantId: evaluation.actorId,
      ...chance,
      rollBasisPoints,
      hit,
      accuracyRulesVersion: COMBAT_SKILL_ACCURACY_RULES_VERSION,
    })
  }
  return {
    state:
      events.length === 0
        ? state
        : {
            ...state,
            tactical: { ...state.tactical, battle: { ...state.tactical.battle, rng } },
          },
    events,
    missedCombatantIds,
  }
}

function committedRating(
  state: CombatEncounterState,
  combatantId: string,
  field: 'accuracy' | 'evasion',
): number {
  const profiles = state.statBridge?.combatants
  if (!profiles || !Array.isArray(profiles))
    throw new TypeError('Combat accuracy requires committed stat profiles.')
  const matches = profiles.filter((row) => row.combatantId === combatantId)
  if (matches.length !== 1)
    throw new TypeError('Combat accuracy requires exactly one committed profile per recipient.')
  const value = effectiveCombatStatProfile(state, combatantId)?.[field]
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > (state.statBalancePolicyVersion === 1 && field === 'accuracy' ? 14_000 : BASIS_POINTS)
  ) {
    throw new RangeError(
      `Combat accuracy ${field} must be an integer between 0 and 10000 basis points.`,
    )
  }
  return value
}
