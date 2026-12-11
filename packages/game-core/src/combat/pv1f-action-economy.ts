import { starlessCooldown } from './starless-crown-state'
import { prepareSummonReversal } from './combat-reversal-summon'
import {
  calculatePv1fBasicAttackDamage,
  createPv1fBasicAttackDefinition,
} from './pv1f-basic-attack'
export {
  calculatePv1fBasicAttackDamage,
  createPv1fBasicAttackDefinition,
  PV1F_BASIC_ATTACK_BASE_DAMAGE,
  PV1F_BASIC_ATTACK_POWER_SCALING_BASIS_POINTS,
} from './pv1f-basic-attack'
import { frozenGroundSkillApCost } from './terrain-overlays'
import { capturedBasicSkillSource } from './combat-basic-actions'
export type { Pv1fPoisonMovementForecast } from './combat-walking'
import {
  combatWalkingModifiers,
  evaluatePreparedCombatWalking,
  executePreparedCombatWalking,
} from './combat-walking'
import {
  observeCombatNativeMutation,
  type CombatNativeExecutionHooks,
} from './combat-native-mutations'
import {
  prepareNativePv1fTurn,
  PV1F_ACTION_ECONOMY_MAXIMUM,
  PV1F_ACTION_ECONOMY_RESOURCE_KEY,
  PV1F_ACTION_ECONOMY_TURN_KEY,
} from './pv1f-turn-preparation'
export {
  PV1F_ACTION_ECONOMY_MAXIMUM,
  PV1F_ACTION_ECONOMY_RESOURCE_KEY,
  PV1F_ACTION_ECONOMY_TURN_KEY,
} from './pv1f-turn-preparation'
import { markPv1fTurnActivity, PV1F_TURN_ACTIVITY_RESOURCE_KEY } from './pv1f-turn-activity'
import { airborneAttackAction } from './combat-airborne'
import {
  capturedMatureSkillAbilitySource,
  canonicalCombatActionSourceKind,
} from './combat-action-source'
import {
  createCombatNativeAbilityRuntime,
  prepareCombatAbilityCommand,
  commitCombatAbilityCommand,
  type CombatAbilityCommandInput,
  type ManualCombatModifierSelection,
  type PreparedCombatAbilityCommand,
} from './combat-ability-command'
import {
  activateCombatAbility,
  combatAbilityBehavior,
  combatAbilityCommandContext,
} from './combat-behavior-runtime'
import { combatEffectTimingMode, combatEffectTimingRoundOffset } from './combat-effect-timing'
import { materializeVengeanceDamage } from './combat-vengeance'
import {
  calculateScaledRawDamage,
  currentSkillDamageScaling,
  summonSkillDamageScaling,
  standardSkillDamageScaling,
  legacySkillDamageScaling,
} from './damage-scaling'
import { normalizeCombatEffectState, type CombatSummonInstance } from './combat-effect-state'
import {
  advanceCombatSummonOwnerTurn,
  removeCombatSummon,
  removeDefeatedCombatSummons,
  spawnCombatSummon,
} from './combat-summons'
import { isMaterializedCombatEffect, type SummonAbilityDefinition } from './summon-content'
import { hasGameplayTag } from './gameplay-tags'
import { readBattleAuthorityCombatBuildSnapshot } from './battle-authority-build-snapshot'
import {
  forecastResonanceForSkill,
  resolveResonanceForPair,
  constrainResonanceForecastToTarget,
  resonanceTriggerRequiresHit,
} from './resonance'
import { revealedSkillApCost } from './covert-sensory-revealed'
import {
  combatSourceCommandVisibility,
  endCombatTurn,
  evaluateCombatAction,
  executeCombatAction,
  finishCombatNativeConsequences,
  type CombatActionDefinition,
  type CombatActionEvaluation,
  type CombatEncounterState,
  type CombatEffectDefinition,
  type CombatEffectOrigin,
  type CombatTargetSelection,
} from './actions'
import type { BattleCombatant, BattleFacing, BattleTemporaryResource } from './battle-state'
import {
  resolveMatureSkillForContext,
  resolveMatureSkillVersion,
  toMaterializedCombatActionDefinition,
  type MatureSkillCombatContext,
  type MatureSkillDefinition,
} from './mature-skills'
import {
  applySkillCooldown,
  readSkillCooldown,
  type SkillCooldownDefinition,
} from './skill-cooldowns'
import { selectCurrentFinalFacing, type GridPosition } from './board'
import {
  PV1F_BASIC_ATTACK_ID,
  PV1F_LAST_MATURE_SKILL_RESOURCE_PREFIX,
  PV1F_GUARD_ACTION_ID,
  PV1F_MP_RECOVER_ACTION_ID,
  PV1F_RECOVER_ACTION_ID,
  pv1fFlatActionCost,
} from './pv1f-skills'
import {
  executeStatDrivenAttack,
  getStatDrivenOffensivePower,
  getStatDrivenCombatProfile,
  reattachStatDrivenCombatBridge,
  validateStatDrivenCombatEncounterState,
  type StatDrivenCombatEncounterState,
} from './stat-driven-combat'

export {
  PV1F_BASIC_ATTACK_COST,
  PV1F_BASIC_ATTACK_ID,
  PV1F_GUARD_ACTION_ID,
  PV1F_GUARD_COST,
  PV1F_MOVEMENT_COST_PER_TERRAIN_POINT,
  PV1F_MP_RECOVER_ACTION_ID,
  PV1F_MP_RECOVER_COST,
  PV1F_RECOVER_ACTION_ID,
  PV1F_RECOVER_COST,
} from './pv1f-skills'

export const PV1F_RECOVER_PERCENT = 10 as const
export const PV1F_MP_RECOVER_PERCENT = 10 as const
export const PV1F_RECOVERY_COOLDOWN_OWNER_TURNS = 2 as const
export const PV1F_GUARD_COOLDOWN_OWNER_TURNS = 2 as const
export const PV1F_REPEAT_SKILL_EFFECTIVENESS_BASIS_POINTS = 5_000 as const
export { PV1F_LAST_MATURE_SKILL_RESOURCE_PREFIX } from './pv1f-skills'
export const PV1F_SUMMON_ABILITY_USED_TURN_KEY = 'pv1f.summon-ability-used-turn' as const

export const PV1F_RECOVERY_COOLDOWN: SkillCooldownDefinition = {
  key: 'basic.recovery',
  ownerTurns: PV1F_RECOVERY_COOLDOWN_OWNER_TURNS,
}

export const PV1F_GUARD_COOLDOWN: SkillCooldownDefinition = {
  key: PV1F_GUARD_ACTION_ID,
  ownerTurns: PV1F_GUARD_COOLDOWN_OWNER_TURNS,
}

export const PV1F_BASIC_ATTACK_DAMAGE_KEY = 'pv1f.basic-attack-damage' as const

import { PV1F_COMBAT_CONTENT, PV1F_GUARDED_STATUS } from './pv1f-combat-content'
export {
  PV1F_COMBAT_CONTENT,
  PV1F_GUARDED_STATUS,
  PV1F_LOWERED_GUARD_STATUS,
  PV1F_EXPOSED_STATUS,
  PV1F_COVERT_STATUS,
  PV1F_REVEALED_STATUS,
  PV1F_STATUS_MAXIMUM_STACKS,
} from './pv1f-combat-content'

export const PV1F_GUARD_ACTION: CombatActionDefinition = {
  id: PV1F_GUARD_ACTION_ID,
  version: 1,
  sourceType: 'basic-action',
  tags: ['basic', 'defensive', 'buff'],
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
  cost: { spendsAction: true, mp: 0 },
  requirements: [],
  effects: [{ type: 'apply-status', recipient: 'actor', statusId: 'guarded', stacks: 1 }],
}

// The legacy owner-start count converts to one completed turn under the timing policy.
// Current inherent Guard explicitly grants two; historical actions and queued payloads stay pinned.
const PV1F_TIMED_GUARD_ACTION: CombatActionDefinition = {
  ...PV1F_GUARD_ACTION,
  version: 2,
  effects: PV1F_GUARD_ACTION.effects.map((effect) => ({
    ...effect,
    durationTurns: PV1F_GUARDED_STATUS.durationOwnerTurnStarts,
  })),
}

export interface Pv1fTransition {
  state: StatDrivenCombatEncounterState
  events: readonly unknown[]
  hitDependentEffectsActivated?: boolean
}

export function createPv1fRecoverAction(maxHp: number): CombatActionDefinition {
  if (!Number.isSafeInteger(maxHp) || maxHp < 1) {
    throw new RangeError('Maximum HP must be a positive safe integer.')
  }
  const amount = Math.max(1, Math.round(maxHp * (PV1F_RECOVER_PERCENT / 100)))
  return {
    id: PV1F_RECOVER_ACTION_ID,
    version: 1,
    sourceType: 'basic-action',
    tags: ['basic', 'recovery', 'heal'],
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
    cost: { spendsAction: true, mp: 0 },
    requirements: [{ kind: 'actor-hp-at-most', basisPoints: 9_999 }],
    effects: [{ type: 'healing', recipient: 'actor', amount }],
  }
}

export function createPv1fMpRecoveryAction(maxMp: number): CombatActionDefinition {
  if (!Number.isSafeInteger(maxMp) || maxMp < 1) {
    throw new RangeError('Maximum MP must be a positive safe integer.')
  }
  const amount = Math.max(1, Math.round(maxMp * (PV1F_MP_RECOVER_PERCENT / 100)))
  return {
    id: PV1F_MP_RECOVER_ACTION_ID,
    version: 1,
    sourceType: 'basic-action',
    tags: ['basic', 'recovery', 'heal', 'mp'],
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
    cost: { spendsAction: true, mp: 0 },
    requirements: [],
    effects: [{ type: 'resource-change', recipient: 'actor', resource: 'mp', delta: amount }],
  }
}

export function createPv1fTemporaryResources(
  basicAttackDamage: number,
): readonly BattleTemporaryResource[] {
  if (!Number.isSafeInteger(basicAttackDamage) || basicAttackDamage < 1) {
    throw new RangeError('Basic Attack damage must be a positive safe integer.')
  }
  return [
    {
      key: PV1F_TURN_ACTIVITY_RESOURCE_KEY,
      current: 0,
      maximum: Number.MAX_SAFE_INTEGER,
    },
    {
      key: PV1F_ACTION_ECONOMY_RESOURCE_KEY,
      current: PV1F_ACTION_ECONOMY_MAXIMUM,
      maximum: PV1F_ACTION_ECONOMY_MAXIMUM,
    },
    {
      key: PV1F_ACTION_ECONOMY_TURN_KEY,
      current: 0,
      maximum: Number.MAX_SAFE_INTEGER,
    },
    {
      key: PV1F_BASIC_ATTACK_DAMAGE_KEY,
      current: basicAttackDamage,
      maximum: basicAttackDamage,
    },
  ].sort((left, right) => left.key.localeCompare(right.key))
}

export function readPv1fActionEconomy(
  state: StatDrivenCombatEncounterState,
  combatantId: string | null = state.tactical.battle.currentTurn?.combatantId ?? null,
): { current: number; maximum: number } | null {
  if (!combatantId) return null
  const combatant = state.tactical.battle.combatants.find(
    (candidate) => candidate.id === combatantId,
  )
  if (!combatant) return null
  const resource = combatant.temporaryResources.find(
    (candidate) => candidate.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY,
  )
  return resource ? { current: resource.current, maximum: resource.maximum } : null
}

export function readPv1fBasicAttackDamage(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
): number {
  const combatant = getCombatant(state, combatantId)
  return (
    combatant.temporaryResources.find((resource) => resource.key === PV1F_BASIC_ATTACK_DAMAGE_KEY)
      ?.current ?? 16
  )
}

function preparePv1fTurnEconomyTransition(state: StatDrivenCombatEncounterState): Pv1fTransition {
  const transition = prepareNativePv1fTurn(state)
  const issues = validateStatDrivenCombatEncounterState(transition.state)
  if (issues.length)
    throw new Error(`Invalid PV-1F combat state: ${issues[0]?.field}: ${issues[0]?.message}`)
  return transition
}

export function preparePv1fTurnEconomy(
  state: StatDrivenCombatEncounterState,
): StatDrivenCombatEncounterState {
  return preparePv1fTurnEconomyTransition(state).state
}

export function pv1fCooldownForAction(actionId: string): SkillCooldownDefinition | null {
  if (actionId === PV1F_GUARD_ACTION_ID) return PV1F_GUARD_COOLDOWN
  if (actionId === PV1F_RECOVER_ACTION_ID || actionId === PV1F_MP_RECOVER_ACTION_ID) {
    return PV1F_RECOVERY_COOLDOWN
  }
  return null
}

export function pv1fCooldownForMatureSkill(
  definition: MatureSkillDefinition,
  combatContext: MatureSkillCombatContext = 'pve',
): SkillCooldownDefinition | null {
  if (!definition.authoring.validationTags.includes('owner-rebalance-v5')) return null
  return resolveMatureSkillForContext(definition, combatContext).cooldown
}

export function readPv1fActionCooldown(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
  actionId: string,
) {
  const definition = pv1fCooldownForAction(actionId)
  if (!definition) return null
  return readSkillCooldown(getCombatant(state, combatantId), definition)
}

export function pv1fActionCost(actionId: string): number {
  const cost = pv1fFlatActionCost(actionId)
  if (cost !== null) return cost
  throw new Error(`No PV-1F Action Economy cost is registered for ${actionId}.`)
}

export function canAffordPv1fEconomy(state: StatDrivenCombatEncounterState, cost: number): boolean {
  const economy = readPv1fActionEconomy(preparePv1fTurnEconomy(state))
  return Boolean(economy && economy.current >= cost)
}

export function spendPv1fActionEconomy(
  state: StatDrivenCombatEncounterState,
  cost: number,
): StatDrivenCombatEncounterState {
  if (!Number.isSafeInteger(cost) || cost < 0 || cost > PV1F_ACTION_ECONOMY_MAXIMUM) {
    throw new RangeError('Action Economy cost must be a safe integer from 0 to 100.')
  }

  const prepared = preparePv1fTurnEconomy(state)
  const battle = prepared.tactical.battle
  const turn = battle.currentTurn
  if (battle.lifecycle !== 'active' || !turn)
    throw new Error('Action Economy requires an active turn.')
  const actor = getCombatant(prepared, turn.combatantId)
  const economy = actor.temporaryResources.find(
    (resource) => resource.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY,
  )
  if (!economy || economy.current < cost) {
    throw new Error('Not enough Action Economy remains for that command.')
  }

  const remaining = economy.current - cost
  return markPv1fTurnActivity(
    withCombatant(prepared, {
      ...actor,
      temporaryResources: replaceResources(actor.temporaryResources, [
        { ...economy, current: remaining },
      ]),
    }),
    actor.id,
  )
}

/** Successful commands count even if they miss, cost zero AP or later restore AP. */
export function hasPv1fTurnActivity(state: StatDrivenCombatEncounterState): boolean {
  const battle = state.tactical.battle
  if (battle.lifecycle !== 'active' || !battle.currentTurn) return false
  const resources = getCombatant(state, battle.currentTurn.combatantId).temporaryResources
  const activity = resources.find((resource) => resource.key === PV1F_TURN_ACTIVITY_RESOURCE_KEY)
  if (activity) return activity.current === battle.turnNumber
  // A resumed pre-marker turn still retains its authoritative AP spend.
  return (
    resources.some(
      (resource) =>
        resource.key === PV1F_ACTION_ECONOMY_TURN_KEY && resource.current === battle.turnNumber,
    ) &&
    resources.some(
      (resource) =>
        resource.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY &&
        resource.current < PV1F_ACTION_ECONOMY_MAXIMUM,
    )
  )
}

function spendPv1fActionEconomyForActor(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
  cost: number,
): StatDrivenCombatEncounterState {
  if (state.tactical.battle.lifecycle === 'active') {
    if (state.tactical.battle.currentTurn?.combatantId === combatantId) {
      return spendPv1fActionEconomy(state, cost)
    }
    const defeatedActor = getCombatant(state, combatantId)
    if (defeatedActor.hp > 0) {
      throw new Error('Action Economy can only be spent by the active combatant.')
    }
    if (!Number.isSafeInteger(cost) || cost < 0 || cost > PV1F_ACTION_ECONOMY_MAXIMUM) {
      throw new RangeError('Action Economy cost must be a safe integer from 0 to 100.')
    }
    const economy = defeatedActor.temporaryResources.find(
      (resource) => resource.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY,
    )
    if (!economy || economy.current < cost) {
      throw new Error('Not enough Action Economy remains for that command.')
    }
    return withCombatant(state, {
      ...defeatedActor,
      temporaryResources: replaceResources(defeatedActor.temporaryResources, [
        { ...economy, current: economy.current - cost },
      ]),
    })
  }

  if (state.tactical.battle.lifecycle !== 'completed') {
    throw new Error('Action Economy cannot be spent after that battle transition.')
  }
  if (!Number.isSafeInteger(cost) || cost < 0 || cost > PV1F_ACTION_ECONOMY_MAXIMUM) {
    throw new RangeError('Action Economy cost must be a safe integer from 0 to 100.')
  }

  const actor = getCombatant(state, combatantId)
  const economy = actor.temporaryResources.find(
    (resource) => resource.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY,
  )
  if (!economy || economy.current < cost) {
    throw new Error('Not enough Action Economy remains for that command.')
  }

  const resources = replaceResources(actor.temporaryResources, [
    { ...economy, current: economy.current - cost },
  ])
  return withCombatant(state, { ...actor, temporaryResources: resources })
}

export function evaluatePv1fAction(
  state: StatDrivenCombatEncounterState,
  actionId: string,
  target: CombatTargetSelection,
  options: Pick<Pv1fMatureSkillOptions, 'manualModifiers' | 'behaviorId' | 'movementPath'> = {},
): {
  prepared: StatDrivenCombatEncounterState
  action: CombatActionDefinition
  cost: number
  evaluation: CombatActionEvaluation
  command?: CombatAbilityCommandInput
  quote?: Pick<PreparedCombatAbilityCommand, 'costs' | 'participants'>
} {
  const prepared = preparePv1fTurnEconomy(state)
  const actorId = prepared.tactical.battle.currentTurn?.combatantId
  if (!actorId) throw new Error('PV-1F action evaluation requires an active turn.')
  const basic = capturedBasicSkillSource(prepared, actorId, actionId)
  if (basic) {
    const command: CombatAbilityCommandInput = {
      state: prepared,
      actorId,
      root: { kind: 'canonical', source: basic, behaviorId: options.behaviorId },
      selection: target,
      content: PV1F_COMBAT_CONTENT,
      context: combatAbilityCommandContext(prepared, basic),
      manualModifiers: options.manualModifiers,
      movementPath: options.movementPath,
    }
    const quote = prepareCombatAbilityCommand(command)
    return {
      prepared,
      action: quote.action,
      cost: quote.costs.find((cost) => cost.resource === 'ap')?.amount ?? 0,
      evaluation: quote.evaluation,
      quote: { costs: quote.costs, participants: quote.participants },
      command,
    }
  }
  if (options.movementPath !== undefined)
    throw new TypeError('Native non-Move actions cannot accept a movement path.')
  if (options.behaviorId !== undefined) throw new TypeError('native-root-behavior-unavailable')
  const action = resolvePv1fActionDefinition(prepared, actorId, actionId)
  const cost = pv1fActionCost(action.id)
  const baseEvaluation = evaluateCombatAction(prepared, action, target, PV1F_COMBAT_CONTENT)
  const cooldownDefinition = pv1fCooldownForAction(action.id)
  const cooldown = cooldownDefinition
    ? readSkillCooldown(getCombatant(prepared, actorId), cooldownDefinition)
    : null
  const evaluation =
    cooldown?.active === true
      ? {
          ...baseEvaluation,
          legal: false,
          issues: [
            ...baseEvaluation.issues,
            {
              code: 'cooldown-active' as const,
              message: `That action is cooling down (${cooldown.ticksRemaining} owner-turn tick${cooldown.ticksRemaining === 1 ? '' : 's'} remain).`,
            },
          ],
        }
      : baseEvaluation
  const command = nativePv1fAbilityCommand(
    prepared,
    actorId,
    cooldownDefinition ? { ...action, cooldown: cooldownDefinition } : action,
    target,
    cost,
    options.manualModifiers,
  )
  if (command) {
    const quote = prepareCombatAbilityCommand(command)
    return {
      prepared,
      action: quote.action,
      cost: quote.costs.find((row) => row.resource === 'ap')?.amount ?? 0,
      evaluation: quote.evaluation,
      quote: { costs: quote.costs, participants: quote.participants },
      command,
    }
  }
  return { prepared, action, cost, evaluation }
}

export function executePv1fAction(
  state: StatDrivenCombatEncounterState,
  actionId: string,
  target: CombatTargetSelection,
  options: Pick<Pv1fMatureSkillOptions, 'manualModifiers' | 'behaviorId' | 'movementPath'> = {},
): Pv1fTransition {
  const { prepared, action, cost, evaluation, command } = evaluatePv1fAction(
    state,
    actionId,
    target,
    options,
  )
  if (!evaluation.legal) {
    throw new Error(evaluation.issues[0]?.message ?? 'That action is not legal.')
  }
  if (!canAffordPv1fEconomy(prepared, cost)) {
    throw new Error('Not enough Action Economy remains for that action.')
  }

  const actorId = prepared.tactical.battle.currentTurn?.combatantId
  if (!actorId) throw new Error('PV-1F action execution requires an active turn.')
  const transition = command
    ? (() => {
        const resolved = commitCombatAbilityCommand(command)
        return {
          state: reattachStatDrivenCombatBridge(
            resolved.state,
            (resolved.state as Partial<StatDrivenCombatEncounterState>).statBridge ??
              prepared.statBridge,
          ),
          events: resolved.events,
        }
      })()
    : action.sourceType === 'basic-attack'
      ? executeStatDrivenAttack(prepared, action, target, PV1F_COMBAT_CONTENT)
      : (() => {
          const resolved = executeCombatAction(prepared, action, target, PV1F_COMBAT_CONTENT)
          return {
            state: reattachStatDrivenCombatBridge(resolved.state, prepared.statBridge),
            events: resolved.events,
          }
        })()
  const defeatedSummons = removeDefeatedCombatSummons(transition.state)
  let next = spendPv1fActionEconomyForActor(defeatedSummons.state, actorId, command ? 0 : cost)
  next = clearLastMatureSkill(next, actorId)
  const cooldownDefinition = pv1fCooldownForAction(action.id)
  const cooldownEvents: readonly unknown[] =
    cooldownDefinition && !command
      ? (() => {
          const started = applySkillCooldown(
            getCombatant(next, actorId),
            starlessCooldown(next, actorId, cooldownDefinition),
            {
              actionId: action.id,
              definitionVersion: action.version,
            },
          )
          next = withCombatant(next, started.combatant)
          return started.events
        })()
      : []
  const remaining = readPv1fActionEconomy(next, actorId)?.current ?? 0
  return {
    state: next,
    events: [
      ...transition.events,
      ...defeatedSummons.events,
      ...cooldownEvents,
      { event: 'action_economy_spent', combatantId: actorId, amount: cost, remaining },
    ],
  }
}

function summonAbilityDefinition(
  state: StatDrivenCombatEncounterState,
  ability: SummonAbilityDefinition,
): CombatActionDefinition {
  const actorId = state.tactical.battle.currentTurn?.combatantId
  if (!actorId) throw new Error('Summon ability requires an active turn.')

  const source = ability.tags.includes('mystic') ? 'mystic-power' : 'physical-power'
  const damageCount = ability.effects.filter((effect) => effect.type === 'damage').length
  const recoveryCount = ability.effects.filter(
    (effect) =>
      effect.type === 'healing' ||
      effect.type === 'barrier-change' ||
      (effect.type === 'resource-change' && effect.basis !== 'maximum-mp-percent'),
  ).length
  const damageScaling =
    state.statBridge.rulesVersion === 4 && damageCount > 0
      ? state.skillPacketPolicyVersion === 1
        ? standardSkillDamageScaling(source)
        : summonSkillDamageScaling(source, damageCount, ability.apCost)
      : null
  const recoveryScaling =
    state.statBridge.rulesVersion === 4 && recoveryCount > 0
      ? summonSkillDamageScaling(source, recoveryCount, ability.apCost)
      : null
  const offensivePower =
    recoveryScaling === null ? null : getStatDrivenOffensivePower(state, actorId, source)

  const effects = ability.effects.map((effect): CombatEffectDefinition => {
    if (effect.type === 'damage' && damageScaling && !effect.scaling) {
      return { ...effect, scaling: damageScaling }
    }
    if (!recoveryScaling || offensivePower === null) return effect

    if (effect.type === 'healing' || effect.type === 'barrier-change') {
      return {
        ...effect,
        amount: calculateScaledRecoveryMagnitude(
          effect.amount,
          recoveryScaling,
          offensivePower,
          effect.type === 'healing' ? (effect.ticks ?? 1) : 1,
        ),
      }
    }
    if (effect.type === 'resource-change' && effect.basis !== 'maximum-mp-percent') {
      const sign = effect.delta < 0 ? -1 : 1
      return {
        ...effect,
        delta:
          sign *
          calculateScaledRecoveryMagnitude(
            Math.abs(effect.delta),
            recoveryScaling,
            offensivePower,
            effect.ticks ?? 1,
          ),
      }
    }
    return effect
  })

  return {
    id: ability.id,
    version: 1,
    sourceType: 'discipline-skill',
    // Historical captures can omit family tags; keep the existing power binding authoritative.
    tags: ability.tags.some((tag) => tag === 'physical' || tag === 'mystic')
      ? ability.tags
      : [...ability.tags, source === 'mystic-power' ? 'mystic' : 'physical'],
    target: ability.target,
    cost: {
      spendsAction: true,
      mp: ability.mpCost,
      ...(ability.hpCost !== undefined ? { hp: ability.hpCost } : {}),
    },
    requirements: ability.requirements,
    ...(ability.cooldownOwnerTurns
      ? { cooldown: { key: ability.id, ownerTurns: ability.cooldownOwnerTurns } }
      : {}),
    effects,
    ...(ability.accuracyRule ? { accuracyRule: ability.accuracyRule } : {}),
    ...(ability.effectTimingModes ? { effectTimingModes: ability.effectTimingModes } : {}),
    ...(ability.groundArea ? { groundArea: ability.groundArea } : {}),
  }
}

function authoritativeSummon(
  state: StatDrivenCombatEncounterState,
  summon: CombatSummonInstance,
): CombatSummonInstance {
  const current = normalizeCombatEffectState(state.effectState).summons?.find(
    (candidate) => candidate.combatantId === summon.combatantId,
  )
  if (!current) throw new Error('That summon is no longer active.')
  if (state.tactical.battle.currentTurn?.combatantId !== current.combatantId) {
    throw new Error('Summon abilities can be used only during that summon’s turn.')
  }
  return current
}

function summonAbilityUsedThisTurn(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
): boolean {
  const turnNumber = state.tactical.battle.turnNumber
  const combatant = getCombatant(state, combatantId)
  return combatant.temporaryResources.some(
    (resource) =>
      resource.key === PV1F_SUMMON_ABILITY_USED_TURN_KEY && resource.current === turnNumber,
  )
}

export function evaluatePv1fSummonAbility(
  state: StatDrivenCombatEncounterState,
  summon: CombatSummonInstance,
  actionId: string,
  target: CombatTargetSelection,
): {
  prepared: StatDrivenCombatEncounterState
  action: CombatActionDefinition
  cost: number
  evaluation: CombatActionEvaluation
} {
  let prepared = preparePv1fTurnEconomy(state)
  const current = authoritativeSummon(prepared, summon)
  const ability = current.profile.abilities.find((candidate) => candidate.id === actionId)
  if (!ability) throw new Error('That summon does not have the requested authored ability.')

  const reversal = ability.effects.some((effect) => effect.type === 'reversal')
    ? prepareSummonReversal(prepared, current, ability, target, PV1F_COMBAT_CONTENT)
    : undefined
  if (reversal) prepared = reversal.prepared
  const action = reversal?.quote.action ?? summonAbilityDefinition(prepared, ability)
  const cost = reversal
    ? (reversal.quote.costs.find((row) => row.resource === 'ap')?.amount ?? 0)
    : ability.apCost > 0
      ? frozenGroundSkillApCost(prepared, current.combatantId, ability.apCost)
      : ability.apCost
  const baseEvaluation =
    reversal?.quote.evaluation ??
    evaluateCombatAction(prepared, action, target, PV1F_COMBAT_CONTENT)
  const evaluation = summonAbilityUsedThisTurn(prepared, current.combatantId)
    ? {
        ...baseEvaluation,
        legal: false,
        issues: [
          ...baseEvaluation.issues,
          {
            code: 'requirement-not-met' as const,
            message: 'A summon can use only one authored ability per turn.',
          },
        ],
      }
    : baseEvaluation

  return { prepared, action, cost, evaluation }
}

export function executePv1fSummonAbility(
  state: StatDrivenCombatEncounterState,
  summon: CombatSummonInstance,
  actionId: string,
  target: CombatTargetSelection,
): Pv1fTransition {
  const { prepared, action, cost, evaluation } = evaluatePv1fSummonAbility(
    state,
    summon,
    actionId,
    target,
  )
  if (!evaluation.legal) {
    throw new Error(evaluation.issues[0]?.message ?? 'That summon ability is not legal.')
  }
  if (!canAffordPv1fEconomy(prepared, cost)) {
    throw new Error('Not enough Action Economy remains for that summon ability.')
  }

  const actorId = prepared.tactical.battle.currentTurn?.combatantId
  if (!actorId) throw new Error('Summon ability execution requires an active turn.')

  const ability = summon.profile.abilities.find((ability) => ability.id === actionId)!
  const reversal = ability.effects.some((effect) => effect.type === 'reversal')
    ? prepareSummonReversal(
        prepared,
        authoritativeSummon(prepared, summon),
        ability,
        target,
        PV1F_COMBAT_CONTENT,
      )
    : undefined
  const executionState = reversal ? prepared : markPv1fTurnActivity(prepared, actorId)
  const resolved = reversal
    ? commitCombatAbilityCommand(reversal.command)
    : executeCombatAction(executionState, action, target, PV1F_COMBAT_CONTENT)
  let next = reattachStatDrivenCombatBridge(resolved.state, prepared.statBridge)
  if (!reversal) next = spendPv1fActionEconomyForActor(next, actorId, cost)
  const remaining = readPv1fActionEconomy(next, actorId)?.current ?? 0
  const defeatedSummons = removeDefeatedCombatSummons(next)
  next = defeatedSummons.state

  const turnNumber = prepared.tactical.battle.turnNumber
  if (next.tactical.battle.combatants.some((unit) => unit.id === actorId)) {
    next = clearLastMatureSkill(next, actorId)
    const actor = getCombatant(next, actorId)
    next = withCombatant(next, {
      ...actor,
      temporaryResources: replaceResources(actor.temporaryResources, [
        {
          key: PV1F_SUMMON_ABILITY_USED_TURN_KEY,
          current: turnNumber,
          maximum: Number.MAX_SAFE_INTEGER,
        },
      ]),
    })
  }

  return {
    state: next,
    events: [
      ...resolved.events.map((event) =>
        event.event === 'combat_action_used' &&
        summon.profile.abilities.find((ability) => ability.id === actionId)?.media.audio
          ? {
              ...event,
              audioMedia: summon.profile.abilities.find((ability) => ability.id === actionId)!.media
                .audio,
            }
          : event,
      ),
      ...defeatedSummons.events,
      {
        event: 'summon_ability_used',
        combatantId: actorId,
        actionId: abilityIdForEvent(action),
        turnNumber,
      },
      { event: 'action_economy_spent', combatantId: actorId, amount: cost, remaining },
    ],
  }
}

function abilityIdForEvent(action: CombatActionDefinition): string {
  return action.id
}

function nativePv1fAbilityCommand(
  state: StatDrivenCombatEncounterState,
  actorId: string,
  action: CombatActionDefinition,
  selection: CombatTargetSelection,
  apCost: number,
  manualModifiers?: readonly ManualCombatModifierSelection[],
  sourceDisciplineId?: string,
): CombatAbilityCommandInput | undefined {
  const requiresCapturedCommand = state.capturedAbilitySources?.some(
    (source) =>
      state.abilityRuntime?.activeSourceIds.includes(source.sourceInstanceId) &&
      source.definition.behaviors.some(
        (behavior) =>
          (behavior.activation === 'automatic' &&
            (behavior.mode === 'action' || source.ownerCombatantId === actorId)) ||
          (behavior.activation === 'ongoing' && behavior.mode === 'modifier'),
      ),
  )
  if (!manualModifiers?.length && !requiresCapturedCommand) return undefined
  if (action.sourceType === 'basic-attack')
    action = {
      ...action,
      nativeBasicAttackCommand: true,
      effects: action.effects.map((effect) =>
        effect.type === 'damage'
          ? { ...effect, defenseKind: action.tags.includes('mystic') ? 'ward' : 'armor' }
          : effect,
      ),
    }
  const sourceKind = canonicalCombatActionSourceKind(action.sourceType)
  return {
    state,
    actorId,
    selection,
    content: PV1F_COMBAT_CONTENT,
    manualModifiers,
    root: {
      kind: 'native',
      action,
      sourceDisciplineId,
      sourceInstanceId: JSON.stringify(['native', sourceKind, actorId, action.id, action.version]),
      costs: [
        { resource: 'ap', amount: apCost },
        ...(action.cost.mp ? [{ resource: 'mp' as const, amount: action.cost.mp }] : []),
        ...(action.cost.hp ? [{ resource: 'hp' as const, amount: action.cost.hp }] : []),
      ],
      classification: action.tags.includes('attack')
        ? 'attack'
        : action.effects.some((effect) => ['healing', 'percentage-recovery'].includes(effect.type))
          ? 'recovery'
          : 'utility',
      ...(action.tags.includes('attack')
        ? { attackFamily: action.tags.includes('mystic') ? 'mystic' : 'physical' }
        : {}),
    },
    context: combatAbilityCommandContext(state, {
      sourceKind,
      ownerCombatantId: actorId,
      abilityId: action.id,
      contentVersion: action.version,
    }),
  }
}

export interface Pv1fMatureSkillOptions {
  manualModifiers?: readonly ManualCombatModifierSelection[]
  behaviorId?: string
  movementPath?: readonly GridPosition[]
  apCostOverride?: number
  actionIdOverride?: string
  repeatHistoryKey?: string
  /** Internal per-authored-effect provenance for an explicitly merged Resonance. */
  effectOrigins?: readonly (CombatEffectOrigin | undefined)[]
  /** Internal merged Resonance effects require the command's existing hostile hit decision. */
  resonanceRequiresHit?: boolean
}

export function evaluatePv1fMatureSkill(
  state: StatDrivenCombatEncounterState,
  definition: MatureSkillDefinition,
  target: CombatTargetSelection,
  combatContext: MatureSkillCombatContext = 'pve',
  options: Pv1fMatureSkillOptions = {},
): {
  prepared: StatDrivenCombatEncounterState
  action: CombatActionDefinition
  cost: number
  evaluation: CombatActionEvaluation
  repeatPenaltyApplied: boolean
  command?: CombatAbilityCommandInput
  quote?: Pick<PreparedCombatAbilityCommand, 'costs' | 'participants'>
} {
  const prepared = preparePv1fTurnEconomy(state)
  const actorId = prepared.tactical.battle.currentTurn?.combatantId
  if (!actorId) throw new Error('Mature Skill evaluation requires an active turn.')
  const capturedSource = capturedMatureSkillAbilitySource(prepared, definition)
  if (capturedSource) {
    const behavior = combatAbilityBehavior(capturedSource, options.behaviorId)
    const command: CombatAbilityCommandInput = {
      state: prepared,
      actorId,
      root: { kind: 'canonical', source: capturedSource, behaviorId: behavior.id },
      manualModifiers: options.manualModifiers,
      movementPath: options.movementPath,
      selection: target,
      content: PV1F_COMBAT_CONTENT,
      context: combatAbilityCommandContext(prepared, capturedSource),
    }
    const result = prepareCombatAbilityCommand(command)
    return {
      prepared,
      action: result.action,
      cost: result.costs.find((cost) => cost.resource === 'ap')?.amount ?? 0,
      evaluation: result.evaluation,
      quote: { costs: result.costs, participants: result.participants },
      repeatPenaltyApplied: false,
      command,
    }
  }
  if (options.movementPath !== undefined)
    throw new TypeError('Native non-Move actions cannot accept a movement path.')
  if (options.behaviorId !== undefined) throw new TypeError('native-root-behavior-unavailable')
  const resolved = resolveMatureSkillForContext(definition, combatContext)
  const authoredCost = options.apCostOverride ?? resolved.apCost
  const resonance = committedResonanceForecast(prepared, definition, target)
  const materializedAuthoredAction = toMaterializedCombatActionDefinition(definition, combatContext)
  const authoredAction: CombatActionDefinition = {
    ...materializedAuthoredAction,
    effectOrigins: definition.effects.flatMap((effect, index) =>
      isMaterializedCombatEffect(effect)
        ? [
            options.effectOrigins?.[index] ?? {
              family: definition.tags.includes('essence')
                ? ('essence' as const)
                : ('skill' as const),
              contentId: definition.id,
              contentVersion: definition.contentVersion,
            },
          ]
        : [],
    ),
  }
  const powerScaledAuthoredEffects = applyCurrentMatureSkillPowerScaling(
    prepared,
    definition,
    authoredAction.effects,
    authoredCost,
  )
  const usesV5BalanceRules = definition.authoring.validationTags.includes('owner-rebalance-v5')
  const usageKey = options.repeatHistoryKey ?? definition.id
  const repeatPenaltyApplied =
    !usesV5BalanceRules && lastMatureSkillId(prepared, actorId) === usageKey
  const baseAction: CombatActionDefinition = {
    ...authoredAction,
    id: options.actionIdOverride ?? authoredAction.id,
    effects: powerScaledAuthoredEffects,
    effectTimingTags: authoredAction.effectTimingTags,
    effectOrigins: authoredAction.effects.flatMap((effect, index) =>
      isMaterializedCombatEffect(effect)
        ? [
            authoredAction.effectOrigins?.[index] ?? {
              family: definition.tags.includes('essence')
                ? ('essence' as const)
                : ('skill' as const),
              contentId: definition.id,
              contentVersion: definition.contentVersion,
            },
          ]
        : [],
    ),
  }
  if (resonance?.forecast.willActivate) {
    baseAction.effects = [
      ...baseAction.effects,
      ...resonance.forecast.bonusEffects.map((effect) =>
        state.skillPacketPolicyVersion === 1 &&
        effect.type === 'damage' &&
        !effect.scaling &&
        !('vengeance' in effect && effect.vengeance)
          ? {
              ...effect,
              scaling: standardSkillDamageScaling(
                definition.tags.includes('mystic') ? 'mystic-power' : 'physical-power',
              ),
            }
          : effect,
      ),
    ]
    if (baseAction.effectTimingTags)
      baseAction.effectTimingTags = [
        ...baseAction.effectTimingTags,
        ...resonance.forecast.bonusEffects.map(() => undefined),
      ]
    baseAction.effectOrigins = [
      ...(baseAction.effectOrigins ?? []),
      ...resonance.forecast.bonusEffects.map(() => ({
        family: 'resonance' as const,
        contentId: resonance.definition.id,
        contentVersion: resonance.definition.contentVersion,
      })),
    ]
  }
  baseAction.target = airborneAttackAction(prepared, baseAction, PV1F_COMBAT_CONTENT).target
  const vengeance = materializeVengeanceDamage(prepared, baseAction)
  const defendedEffects: readonly CombatEffectDefinition[] = vengeance.action.effects.map(
    (effect) =>
      effect.type === 'damage'
        ? { ...effect, defenseKind: definition.tags.includes('mystic') ? 'ward' : 'armor' }
        : effect,
  )
  const effectRows = defendedEffects.flatMap((effect, index) =>
    (repeatPenaltyApplied ? scaleRepeatedMatureSkillEffects([effect]) : [effect]).map(
      (resolvedEffect) => ({
        effect: resolvedEffect,
        origin: baseAction.effectOrigins?.[index],
        timingTag: baseAction.effectTimingTags?.[index],
      }),
    ),
  )
  const action: CombatActionDefinition = {
    ...baseAction,
    cooldown: pv1fCooldownForMatureSkill(definition, combatContext) ?? undefined,
    effects: effectRows.map((row) => row.effect),
    effectOrigins: effectRows.map((row) => row.origin),
    ...(baseAction.effectTimingTags
      ? { effectTimingTags: effectRows.map((row) => row.timingTag) }
      : {}),
  }
  let evaluation = evaluateCombatAction(prepared, action, target, PV1F_COMBAT_CONTENT)
  const retiredSummon =
    prepared.supportActionPolicyVersion === 1 &&
    definition.effects.some((effect) => effect.type === 'summon')
  if (retiredSummon)
    evaluation = {
      ...evaluation,
      legal: false,
      issues: [
        ...evaluation.issues,
        { code: 'source-disabled', message: 'Invocation is the only current Summon Skill.' },
      ],
    }
  // Summons are materialized outside legacy resolution. Forecast pinned scheduling without
  // spawning an entity or spending RNG.
  if (
    evaluation.legal &&
    definition.effects.some((effect) => effect.type === 'summon') &&
    definition.summonProfile &&
    combatEffectTimingMode(prepared.effectTimingPolicy, 'summon') !== 'instant'
  ) {
    const activationRound =
      prepared.tactical.battle.round +
      combatEffectTimingRoundOffset(combatEffectTimingMode(prepared.effectTimingPolicy, 'summon'))
    evaluation = {
      ...evaluation,
      projectedEffects: [
        ...evaluation.projectedEffects,
        {
          effectType: 'summon',
          statusId: 'summon',
          combatantId: actorId,
          before: 'none',
          after: 'pending',
          activationRound,
          remainingOwnerTurnEnds: definition.summonProfile.lifetimeTurns,
        },
      ],
    }
  }
  const evaluatedWithVengeance =
    evaluation.legal && vengeance.basis.length > 0
      ? {
          ...evaluation,
          vengeanceBasis: vengeance.basis.map((basis) => ({
            ...basis,
            rawDamage: repeatPenaltyApplied
              ? halfPositiveMagnitude(basis.rawDamage)
              : basis.rawDamage,
          })),
        }
      : evaluation
  const command = retiredSummon
    ? undefined
    : nativePv1fAbilityCommand(
        prepared,
        actorId,
        action,
        target,
        frozenGroundSkillApCost(
          prepared,
          actorId,
          revealedSkillApCost(prepared, actorId, authoredCost),
        ),
        options.manualModifiers,
        definition.sourceDisciplineId,
      )
  if (command) {
    const result = prepareCombatAbilityCommand(command)
    return {
      prepared,
      action: result.action,
      cost: result.costs.find((cost) => cost.resource === 'ap')?.amount ?? 0,
      evaluation: result.evaluation,
      quote: { costs: result.costs, participants: result.participants },
      repeatPenaltyApplied,
      command,
    }
  }
  return {
    prepared,
    action,
    cost: frozenGroundSkillApCost(
      prepared,
      actorId,
      revealedSkillApCost(prepared, actorId, authoredCost),
    ),
    evaluation: evaluatedWithVengeance,
    repeatPenaltyApplied,
  }
}

export function executePv1fMatureSkill(
  state: StatDrivenCombatEncounterState,
  definition: MatureSkillDefinition,
  target: CombatTargetSelection,
  combatContext: MatureSkillCombatContext = 'pve',
  options: Pv1fMatureSkillOptions = {},
): Pv1fTransition {
  const canonicalPrepared = preparePv1fTurnEconomy(state)
  const capturedSource = capturedMatureSkillAbilitySource(canonicalPrepared, definition)
  if (capturedSource) {
    const actorId = canonicalPrepared.tactical.battle.currentTurn!.combatantId
    const out = activateCombatAbility({
      state: canonicalPrepared,
      actorId,
      source: capturedSource,
      behaviorId: options.behaviorId,
      manualModifiers: options.manualModifiers,
      movementPath: options.movementPath,
      selection: target,
      content: PV1F_COMBAT_CONTENT,
      context: combatAbilityCommandContext(canonicalPrepared, capturedSource),
    })
    const bridged = reattachStatDrivenCombatBridge(
      out.state,
      (out.state as Partial<StatDrivenCombatEncounterState>).statBridge ??
        canonicalPrepared.statBridge,
    )
    return { state: spendPv1fActionEconomyForActor(bridged, actorId, 0), events: out.events }
  }
  const { prepared, action, cost, evaluation, repeatPenaltyApplied, command } =
    evaluatePv1fMatureSkill(state, definition, target, combatContext, options)
  if (!evaluation.legal) {
    throw new Error(evaluation.issues[0]?.message ?? 'That mature Skill is not legal.')
  }
  if (!canAffordPv1fEconomy(prepared, cost)) {
    throw new Error('Not enough Action Economy remains for that mature Skill.')
  }
  const actorId = prepared.tactical.battle.currentTurn?.combatantId
  if (!actorId) throw new Error('Mature Skill execution requires an active turn.')
  const resonance = committedResonanceForecast(prepared, definition, target)

  const executionState = prepared
  const resonanceRequiresHit =
    (resonance?.forecast.willActivate && resonanceTriggerRequiresHit(resonance.definition)) ||
    options.resonanceRequiresHit
  const nativeRootAction = command?.root.kind === 'native' ? command.root.action : action
  const hitDependentEffects = resonanceRequiresHit
    ? {
        effectOrdinals: (nativeRootAction.effectOrigins ?? []).flatMap((origin, index) =>
          origin?.family === 'resonance' ? [index] : [],
        ),
      }
    : undefined
  const resolved = command
    ? commitCombatAbilityCommand({ ...command, nativeHitDependentEffects: hitDependentEffects })
    : executeCombatAction(
        executionState,
        action,
        target,
        PV1F_COMBAT_CONTENT,
        undefined,
        hitDependentEffects,
      )
  const resonanceActivated =
    resonance?.forecast.willActivate &&
    (!resonanceRequiresHit || resolved.hitDependentEffectsActivated === true)
  const resolutionEvents = resolved.events
  const mediaResolutionEvents = resolutionEvents.map((event) =>
    (Object.hasOwn(definition.media, 'audioCueKey') || definition.media.audio) &&
    typeof event === 'object' &&
    event !== null &&
    'event' in event &&
    event.event === 'combat_action_used'
      ? {
          ...event,
          audioCueKey: definition.media.audioCueKey,
          ...(definition.media.audio ? { audioMedia: definition.media.audio } : {}),
        }
      : event,
  )
  let next = reattachStatDrivenCombatBridge(
    resolved.state,
    (resolved.state as Partial<StatDrivenCombatEncounterState>).statBridge ?? prepared.statBridge,
  )
  const summonEffect = definition.effects.find((effect) => effect.type === 'summon')
  const summonEvents: unknown[] = []
  const rootInterrupted = resolved.events.some(
    (event) =>
      event.event === 'combat_action_interrupted' &&
      event.actionId === definition.id &&
      event.actorId === actorId,
  )
  if (
    summonEffect &&
    !rootInterrupted &&
    next.tactical.battle.lifecycle === 'active' &&
    getCombatant(next, actorId).hp > 0
  ) {
    if (!definition.summonProfile) {
      throw new TypeError('Summon Skill execution requires a validated summon profile.')
    }
    if (target.kind !== 'tile') {
      throw new TypeError('Summon Skill execution requires an empty-tile target selection.')
    }
    const actorPlacement = next.tactical.placements.find(
      (placement) => placement.combatantId === actorId,
    )
    if (!actorPlacement) throw new Error('Summon Skill execution requires actor placement.')
    const input = {
      ownerCombatantId: actorId,
      sourceSkillId: definition.id,
      sourceSkillVersion: definition.contentVersion,
      profile: definition.summonProfile,
      position: target.position,
      facing: actorPlacement.facing,
    }
    if (combatEffectTimingMode(next.effectTimingPolicy, 'summon') !== 'instant') {
      next = {
        ...next,
        pendingSummons: [
          ...(next.pendingSummons ?? []),
          {
            input: JSON.parse(JSON.stringify(input)) as typeof input,
            activationRound:
              next.tactical.battle.round +
              combatEffectTimingRoundOffset(
                combatEffectTimingMode(next.effectTimingPolicy, 'summon'),
              ),
            sourceCommandVisibility: combatSourceCommandVisibility(prepared, actorId),
          },
        ],
      }
      summonEvents.push({
        event: 'effect_pending',
        actionId: definition.id,
        sourceCombatantId: actorId,
        targetCombatantId: actorId,
        effectTag: 'summon',
        remainingOwnerTurnEnds: input.profile.lifetimeTurns,
        activationRound:
          next.tactical.battle.round +
          combatEffectTimingRoundOffset(combatEffectTimingMode(next.effectTimingPolicy, 'summon')),
      })
    } else {
      const summoned = spawnCombatSummon(next, input)
      next = summoned.state
      summonEvents.push(...summoned.events)
    }
  }
  const defeatedSummons = removeDefeatedCombatSummons(next)
  next = defeatedSummons.state
  next = spendPv1fActionEconomyForActor(next, actorId, command ? 0 : cost)
  next = definition.authoring.validationTags.includes('owner-rebalance-v5')
    ? clearLastMatureSkill(next, actorId)
    : markLastMatureSkill(next, actorId, options.repeatHistoryKey ?? definition.id)

  if (
    resonance &&
    (resonanceActivated || resonance.forecast.willExpireArmedSetup || resonance.forecast.willArm)
  ) {
    const actor = getCombatant(next, actorId)
    const resources = actor.temporaryResources.filter(
      (resource) => !resource.key.startsWith(RESONANCE_ARMED_PREFIX),
    )
    if (resonance.forecast.willArm)
      resources.push({ key: `${RESONANCE_ARMED_PREFIX}${definition.id}`, current: 1, maximum: 1 })
    next = withCombatant(next, {
      ...actor,
      temporaryResources: resources.sort((a, b) => a.key.localeCompare(b.key)),
    })
  }
  const remaining = readPv1fActionEconomy(next, actorId)?.current ?? 0
  return {
    state: next,
    ...(resonanceRequiresHit
      ? { hitDependentEffectsActivated: resolved.hitDependentEffectsActivated }
      : {}),
    events: [
      ...mediaResolutionEvents,
      ...summonEvents,
      ...defeatedSummons.events,
      ...(resonanceActivated
        ? [
            {
              event: 'resonance_activated',
              ...(resonance.definition.media.audioCueKey === undefined
                ? {}
                : { audioCueKey: resonance.definition.media.audioCueKey }),
              ...(resonance.definition.media.audio
                ? { audioMedia: resonance.definition.media.audio }
                : {}),
              resonanceId: resonance.definition.id,
              contentVersion: resonance.definition.contentVersion,
              actorId,
              setupActionId: resonance.armedByActionId,
              triggerActionId: definition.id,
              payoffActionId: definition.id,
            },
          ]
        : []),
      ...(resonance?.forecast.willExpireArmedSetup
        ? [
            {
              event: 'resonance_expired',
              resonanceId: resonance.definition.id,
              contentVersion: resonance.definition.contentVersion,
              actorId,
              setupActionId: resonance.armedByActionId,
              interruptedByActionId: definition.id,
            },
          ]
        : []),
      ...(resonance?.forecast.willArm
        ? [
            {
              event: 'resonance_armed',
              resonanceId: resonance.definition.id,
              contentVersion: resonance.definition.contentVersion,
              actorId,
              setupActionId: definition.id,
            },
          ]
        : []),
      ...(repeatPenaltyApplied
        ? [
            {
              event: 'skill_repeat_penalty_applied',
              combatantId: actorId,
              actionId: definition.id,
              effectivenessBasisPoints: PV1F_REPEAT_SKILL_EFFECTIVENESS_BASIS_POINTS,
            },
          ]
        : []),
      { event: 'action_economy_spent', combatantId: actorId, amount: cost, remaining },
    ],
  }
}

/** Shared by authoritative movement and board highlights; does not spend resources. */
export function pv1fMovementModifiers(state: Parameters<typeof combatWalkingModifiers>[0]) {
  return combatWalkingModifiers(state, PV1F_COMBAT_CONTENT)
}
export function evaluatePv1fMovement(
  state: StatDrivenCombatEncounterState,
  path: readonly GridPosition[],
) {
  const prepared = preparePv1fTurnEconomy(state)
  const actorId = prepared.tactical.battle.currentTurn?.combatantId
  const source = actorId ? capturedBasicSkillSource(prepared, actorId, 'basic.move') : null
  const basic = source?.basic
  if (basic?.execution.kind === 'basic-move' && basic.execution.costBasis === 'flat')
    throw new TypeError(
      'Flat Basic Move requires the captured action facade and its original selection.',
    )
  const behavior = source?.definition.behaviors[0]
  const move = behavior?.effects[0]?.payload
  const walkingOptions = basic
    ? {
        apPerTraversalPoint: behavior!.costs.find((cost) => cost.resource === 'ap')!.amount,
        maximumTiles: move?.type === 'move' ? move.maximumTiles : undefined,
        maximumElevation: move?.type === 'move' ? move.maximumElevation : undefined,
        requiresLineOfSight: move?.type === 'move' ? move.requiresLineOfSight : undefined,
      }
    : {}
  const quote = evaluatePreparedCombatWalking(prepared, path, PV1F_COMBAT_CONTENT, walkingOptions)
  if (basic?.enabled === false) {
    quote.movement.legal = false
    quote.movement.issues = [
      ...quote.movement.issues,
      {
        code: 'status-restricted',
        stepIndex: null,
        message: 'Basic Move is disabled in its captured definition.',
      },
    ]
    quote.economyCost = 0
  }
  return { ...quote, walkingOptions }
}
export function executePv1fMovement(
  state: StatDrivenCombatEncounterState,
  path: readonly GridPosition[],
): Pv1fTransition {
  const { prepared, movement, economyCost, walkingOptions } = evaluatePv1fMovement(state, path)
  if (!movement.legal)
    throw new Error(movement.issues[0]?.message ?? 'That movement path is not legal.')
  if (!canAffordPv1fEconomy(prepared, economyCost))
    throw new Error('Not enough Action Economy remains for that movement path.')
  const actorId = prepared.tactical.battle.currentTurn?.combatantId
  if (!actorId) throw new Error('PV-1F movement requires an active turn.')
  const nativeHooks = createCombatNativeAbilityRuntime(prepared, PV1F_COMBAT_CONTENT)
  const walked = executePreparedCombatWalking(prepared, movement.path, PV1F_COMBAT_CONTENT, {
    ...walkingOptions,
    nativeHooks,
  })
  const beforePayment = walked.state
  const next = clearLastMatureSkill(
    spendPv1fActionEconomyForActor(
      walked.events.some((event) => event.event === 'combatant_moved')
        ? recordInvokedInterpose(walked.state, actorId, 1)
        : walked.state,
      actorId,
      walked.spentEconomy,
    ),
    actorId,
  )
  const remaining = readPv1fActionEconomy(next, actorId)?.current ?? 0
  const transition = {
    state: next,
    events: [
      ...walked.events,
      {
        event: 'action_economy_spent',
        combatantId: actorId,
        amount: walked.spentEconomy,
        remaining,
      },
    ],
  }
  if (!nativeHooks) return transition
  const paid = observeCombatNativeMutation(
    nativeHooks,
    beforePayment,
    { state: next, events: [] },
    { triggeringCombatantId: actorId, affectedCombatantIds: [actorId] },
  )
  const settled = nativeHooks.settleOutcomes!({ state: paid.state, events: [] })
  const completed = finishCombatNativeConsequences(settled.state)
  return {
    state: reattachStatDrivenCombatBridge(completed.state, next.statBridge),
    events: [...transition.events, ...settled.events, ...completed.events],
  }
}
/** Pure legality only: previews must not run turn-boundary reactions or draw RNG. */
export function validatePv1fFinalFacing(
  state: StatDrivenCombatEncounterState,
  facing: BattleFacing,
): void {
  const actorId = state.tactical.battle.currentTurn?.combatantId ?? null
  const defeated = actorId !== null && getCombatant(state, actorId).hp <= 0
  const prepared = defeated ? state : preparePv1fTurnEconomy(state)
  if (
    !defeated &&
    prepared.elementalDamagePolicyVersion !== undefined &&
    hasGameplayTag(prepared, actorId!, 'Frozen', PV1F_COMBAT_CONTENT) &&
    prepared.tactical.placements.find((row) => row.combatantId === actorId)!.facing !== facing
  )
    throw new Error('Chilled prevents changing final facing. End in the existing direction.')
  if (!defeated) selectCurrentFinalFacing(prepared.tactical, facing)
}

export function finishPv1fTurn(
  state: StatDrivenCombatEncounterState,
  facing: BattleFacing,
  outgoingDefeatedAtTurnEnd = false,
  nativeHooks?: CombatNativeExecutionHooks,
): Pv1fTransition {
  const outgoingCombatantId = state.tactical.battle.currentTurn?.combatantId ?? null
  const outgoingDefeated =
    outgoingCombatantId !== null && getCombatant(state, outgoingCombatantId).hp <= 0
  // Defeated active actors enter the existing turn-end cleanup without a fresh
  // economy preparation. endCombatTurn still validates the remaining state.
  const prepared = outgoingDefeated ? state : preparePv1fTurnEconomy(state)
  const outgoingWasSummon =
    outgoingCombatantId !== null &&
    (normalizeCombatEffectState(prepared.effectState).summons ?? []).some(
      (summon) => summon.combatantId === outgoingCombatantId,
    )
  validatePv1fFinalFacing(prepared, facing)
  const selected = outgoingDefeated
    ? { state: prepared.tactical, events: [] }
    : selectCurrentFinalFacing(prepared.tactical, facing)
  const encounter: CombatEncounterState = outgoingDefeated
    ? { ...prepared, tactical: selected.state }
    : reattachStatDrivenCombatBridge({ ...prepared, tactical: selected.state }, prepared.statBridge)
  const ended = endCombatTurn(
    encounter,
    PV1F_COMBAT_CONTENT,
    outgoingDefeatedAtTurnEnd || outgoingDefeated,
    nativeHooks ?? createCombatNativeAbilityRuntime(encounter, PV1F_COMBAT_CONTENT),
  )
  let bridged = reattachStatDrivenCombatBridge(
    ended.state,
    (ended.state as StatDrivenCombatEncounterState).statBridge ?? prepared.statBridge,
  )
  const summonTurnEvents: unknown[] = []
  if (outgoingWasSummon && outgoingCombatantId) {
    const transition =
      outgoingDefeated || outgoingDefeatedAtTurnEnd
        ? removeCombatSummon(bridged, outgoingCombatantId, 'defeated')
        : advanceCombatSummonOwnerTurn(bridged, outgoingCombatantId)
    bridged = transition.state
    summonTurnEvents.push(...transition.events)
  }
  const nextTurn = preparePv1fTurnEconomyTransition(bridged)
  return {
    state: nextTurn.state,
    events: [...selected.events, ...ended.events, ...summonTurnEvents, ...nextTurn.events],
  }
}

export function resolvePv1fActionDefinition(
  state: StatDrivenCombatEncounterState,
  actorId: string,
  actionId: string,
): CombatActionDefinition {
  const actor = getCombatant(state, actorId)
  if (actionId === PV1F_BASIC_ATTACK_ID) {
    const profile = getStatDrivenCombatProfile(state, actorId)
    const family = (profile.mysticPower ?? 0) > (profile.physicalPower ?? 0) ? 'mystic' : 'physical'
    const power = family === 'mystic' ? profile.mysticPower : profile.physicalPower
    const damage =
      power === undefined
        ? readPv1fBasicAttackDamage(state, actorId)
        : calculatePv1fBasicAttackDamage({ physicalPower: power })
    return createPv1fBasicAttackDefinition(damage, family)
  }
  if (actionId === PV1F_GUARD_ACTION_ID)
    return state.effectTimingPolicy ? PV1F_TIMED_GUARD_ACTION : PV1F_GUARD_ACTION
  if (actionId === PV1F_RECOVER_ACTION_ID) return createPv1fRecoverAction(actor.maxHp)
  if (actionId === PV1F_MP_RECOVER_ACTION_ID) return createPv1fMpRecoveryAction(actor.maxMp)
  throw new Error(`Unsupported PV-1F action ${actionId}.`)
}

function lastMatureSkillId(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
): string | null {
  const marker = getCombatant(state, combatantId).temporaryResources.find((resource) =>
    resource.key.startsWith(PV1F_LAST_MATURE_SKILL_RESOURCE_PREFIX),
  )
  return marker?.key.slice(PV1F_LAST_MATURE_SKILL_RESOURCE_PREFIX.length) ?? null
}

function clearLastMatureSkill(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
): StatDrivenCombatEncounterState {
  const combatant = getCombatant(state, combatantId)
  const temporaryResources = combatant.temporaryResources.filter(
    (resource) => !resource.key.startsWith(PV1F_LAST_MATURE_SKILL_RESOURCE_PREFIX),
  )
  if (temporaryResources.length === combatant.temporaryResources.length) return state
  return withCombatant(state, { ...combatant, temporaryResources })
}

function markLastMatureSkill(
  state: StatDrivenCombatEncounterState,
  combatantId: string,
  skillId: string,
): StatDrivenCombatEncounterState {
  const combatant = getCombatant(state, combatantId)
  const marker: BattleTemporaryResource = {
    key: `${PV1F_LAST_MATURE_SKILL_RESOURCE_PREFIX}${skillId}`,
    current: 1,
    maximum: 1,
  }
  const temporaryResources = [
    ...combatant.temporaryResources.filter(
      (resource) => !resource.key.startsWith(PV1F_LAST_MATURE_SKILL_RESOURCE_PREFIX),
    ),
    marker,
  ].sort((left, right) => left.key.localeCompare(right.key))
  return withCombatant(state, { ...combatant, temporaryResources })
}

function applyCurrentMatureSkillPowerScaling(
  state: StatDrivenCombatEncounterState,
  definition: MatureSkillDefinition,
  effects: readonly CombatEffectDefinition[],
  apCost: number,
): readonly CombatEffectDefinition[] {
  if (state.statBridge.rulesVersion !== 3 && state.statBridge.rulesVersion !== 4) return effects

  const unscaledDamageCount = effects.filter(
    (effect) =>
      effect.type === 'damage' &&
      !effect.scaling &&
      !('vengeance' in effect && effect.vengeance !== undefined),
  ).length
  const source = definition.tags.includes('mystic') ? 'mystic-power' : 'physical-power'
  const damageScaling =
    unscaledDamageCount === 0
      ? null
      : state.skillPacketPolicyVersion === 1
        ? standardSkillDamageScaling(source)
        : state.statBridge.rulesVersion === 3
          ? legacySkillDamageScaling(source, unscaledDamageCount)
          : currentSkillDamageScaling(source, unscaledDamageCount, apCost)

  const usesV5BalanceRules = definition.authoring.validationTags.includes('owner-rebalance-v5')
  const scalableRecoveryCount = usesV5BalanceRules
    ? effects.filter(
        (effect) =>
          effect.type === 'healing' ||
          effect.type === 'barrier-change' ||
          (effect.type === 'resource-change' && effect.basis !== 'maximum-mp-percent'),
      ).length
    : 0
  const recoveryScaling =
    state.statBridge.rulesVersion === 4 && scalableRecoveryCount > 0
      ? currentSkillDamageScaling(source, scalableRecoveryCount, apCost)
      : null
  const actorId = state.tactical.battle.currentTurn?.combatantId ?? null
  const offensivePower =
    recoveryScaling && actorId ? getStatDrivenOffensivePower(state, actorId, source) : null

  return effects.map((effect) => {
    if (
      effect.type === 'damage' &&
      damageScaling &&
      !effect.scaling &&
      !('vengeance' in effect && effect.vengeance !== undefined)
    ) {
      return { ...effect, scaling: damageScaling }
    }
    if (!recoveryScaling || offensivePower === null) return effect

    if (effect.type === 'healing' || effect.type === 'barrier-change') {
      return {
        ...effect,
        amount: calculateScaledRecoveryMagnitude(
          effect.amount,
          recoveryScaling,
          offensivePower,
          effect.type === 'healing' ? (effect.ticks ?? 1) : 1,
        ),
      }
    }
    if (effect.type === 'resource-change' && effect.basis !== 'maximum-mp-percent') {
      const sign = effect.delta < 0 ? -1 : 1
      return {
        ...effect,
        delta:
          sign *
          calculateScaledRecoveryMagnitude(
            Math.abs(effect.delta),
            recoveryScaling,
            offensivePower,
            effect.ticks ?? 1,
          ),
      }
    }
    return effect
  })
}

function calculateScaledRecoveryMagnitude(
  authoredPower: number,
  scaling: ReturnType<typeof currentSkillDamageScaling>,
  offensivePower: number,
  applications: number,
): number {
  const applicationCount = Math.max(1, applications)
  return calculateScaledRawDamage(
    authoredPower,
    {
      ...scaling,
      coefficientBasisPoints: Math.max(
        1,
        Math.floor(scaling.coefficientBasisPoints / applicationCount),
      ),
    },
    offensivePower,
  )
}

function scaleRepeatedMatureSkillEffects(
  effects: readonly CombatEffectDefinition[],
): readonly CombatEffectDefinition[] {
  const scaled: CombatEffectDefinition[] = []
  for (const effect of effects) {
    if (effect.type === 'damage') {
      scaled.push({
        ...effect,
        amount: halfPositiveMagnitude(effect.amount),
        ...(effect.scaling
          ? {
              scaling: {
                ...effect.scaling,
                coefficientBasisPoints: Math.floor(effect.scaling.coefficientBasisPoints / 2),
              },
            }
          : {}),
      })
      continue
    }
    if (effect.type === 'percentage-recovery') {
      scaled.push({ ...effect, percent: halfPositiveMagnitude(effect.percent) })
      continue
    }
    if (effect.type === 'healing' || effect.type === 'barrier-change') {
      scaled.push({ ...effect, amount: halfPositiveMagnitude(effect.amount) })
      continue
    }
    if (effect.type === 'resource-change') {
      scaled.push({ ...effect, delta: halfSignedMagnitude(effect.delta) })
      continue
    }
    if (effect.type === 'bleed') {
      if (effect.damageProfile) {
        scaled.push(effect)
        continue
      }
      scaled.push({ ...effect, damagePerTick: halfPositiveMagnitude(effect.damagePerTick) })
      continue
    }
    if (
      effect.type === 'remove-status' ||
      effect.type === 'return-to-turn-start' ||
      effect.type === 'create-terrain' ||
      effect.type === 'displace' ||
      effect.type === 'poison' ||
      effect.type === 'burn' ||
      effect.type === 'copy-statuses' ||
      effect.type === 'sensory' ||
      effect.type === 'endure' ||
      effect.type === 'reversal' ||
      effect.type === 'loot'
    ) {
      continue
    }
    if (effect.type === 'weak-point' || effect.type === 'spike' || effect.type === 'ruin') {
      scaled.push(effect)
      continue
    }
    const stacks = Math.floor(effect.stacks / 2)
    if (stacks > 0) scaled.push({ ...effect, stacks })
  }
  return scaled
}

function halfPositiveMagnitude(value: number): number {
  if (value <= 0) return 0
  return Math.max(1, Math.floor(value / 2))
}

function halfSignedMagnitude(value: number): number {
  if (value === 0) return 0
  const magnitude = Math.max(1, Math.floor(Math.abs(value) / 2))
  return value < 0 ? -magnitude : magnitude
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

function withCombatant(
  state: StatDrivenCombatEncounterState,
  combatant: BattleCombatant,
): StatDrivenCombatEncounterState {
  const next: StatDrivenCombatEncounterState = {
    ...state,
    tactical: {
      ...state.tactical,
      battle: {
        ...state.tactical.battle,
        combatants: state.tactical.battle.combatants.map((candidate) =>
          candidate.id === combatant.id ? combatant : candidate,
        ),
      },
    },
  }
  const issues = validateStatDrivenCombatEncounterState(next)
  if (issues.length > 0) {
    throw new Error(`Invalid PV-1F combat state: ${issues[0]?.field}: ${issues[0]?.message}`)
  }
  return next
}

const RESONANCE_ARMED_PREFIX = 'p35.resonance-armed:'
/** Resolve only the actor's immutable committed pair; neither UI selection nor a foreign actor can arm it. */
export function committedResonanceForecast(
  state: StatDrivenCombatEncounterState,
  skill: MatureSkillDefinition,
  selection?: CombatTargetSelection,
) {
  const actorId = state.tactical.battle.currentTurn?.combatantId
  if (!actorId) return null
  const build = readBattleAuthorityCombatBuildSnapshot(state, actorId)
  const reference = build?.extensions.resonance
  if (
    reference &&
    state.capturedAbilitySources?.some(
      (source) =>
        source.sourceKind === 'resonance' &&
        source.ownerCombatantId === actorId &&
        source.abilityId === reference.resonanceId &&
        source.contentVersion === reference.contentVersion,
    )
  )
    return null
  if (
    !build ||
    !reference ||
    !build.disciplineSkills.some(
      (slot) => slot.skillId === skill.id && slot.contentVersion === skill.contentVersion,
    )
  )
    return null
  const definition = resolveResonanceForPair(
    build.primary.disciplineId,
    build.secondary?.disciplineId ?? null,
    reference.contentVersion,
  )
  if (!definition || definition.id !== reference.resonanceId) return null
  const marker = getCombatant(state, actorId).temporaryResources.find(
    (resource) => resource.key.startsWith(RESONANCE_ARMED_PREFIX) && resource.current === 1,
  )
  const markerActionId = marker?.key.slice(RESONANCE_ARMED_PREFIX.length)
  const setupSlot = build.disciplineSkills.find((slot) => slot.skillId === markerActionId)
  const setupSkill = setupSlot
    ? resolveMatureSkillVersion(setupSlot.skillId, setupSlot.contentVersion)
    : null
  const armedByActionId =
    setupSkill &&
    forecastResonanceForSkill(
      definition,
      {
        resonanceId: definition.id,
        contentVersion: definition.contentVersion,
        armedByActionId: null,
      },
      setupSkill,
    ).willArm
      ? setupSkill.id
      : null
  const forecast = forecastResonanceForSkill(
    definition,
    { resonanceId: definition.id, contentVersion: definition.contentVersion, armedByActionId },
    skill,
  )
  return {
    definition,
    armedByActionId,
    forecast: selection
      ? constrainResonanceForecastToTarget(
          forecast,
          skill,
          selection,
          evaluateCombatAction(
            state,
            { ...toMaterializedCombatActionDefinition(skill, 'pve'), cooldown: undefined },
            selection,
            PV1F_COMBAT_CONTENT,
          ).affectedCombatantIds,
        )
      : forecast,
  }
}
import { recordInvokedInterpose } from './combat-invoked-effects'
