import {
  combatDirectionBetween,
  combatDirections,
  combatStep,
  combatTileDistance,
  hexSightBetween,
  type CombatDirection,
} from './combat-space'
import {
  finishInvokedEffects,
  invokedAbsoluteDemiseDue,
  invokedHorizonAllows,
  hasInvokedEffect,
  invokedTurnEndLoss,
  readInvokedResourceCeiling,
  settleInvokedLoss,
  steadyStateProtects,
  type AppliedInvokedEffect,
} from './combat-invoked-effects'
import { finishIncarnationOwnerTurn, type CombatIncarnationState } from './combat-incarnation'
import { invokedSovereignDamage } from './combat-invoked-sovereignty'
import {
  finishStarlessOwnerTurn,
  starlessStatBasisPoints,
  removeStarlessStatus,
  starlessBoundPartner,
  starlessCooldown,
  starlessStatus,
  type StarlessCombatState,
} from './starless-crown-state'
import { combatSealBlocksNativeAction } from './combat-seal'
import { effectiveCombatStatProfile, combatStatBonus } from './combat-stat-bonuses'
import { validateSummonPotencyState } from './combat-summon-potency'
import {
  prepareCombatRuinCommand,
  currentCombatRuinBonus,
  consumeCombatRuin,
  validateCombatRuinState,
  type CombatRuinState,
} from './combat-ruin'
import { attachCombatEffectProvenance, attachCrownStatusReceipts } from './combat-effect-provenance'
import { rollCombatCritical, combatEffectAllowsCritical } from './combat-critical'
import {
  normalizeCombatGroundContacts,
  combatGroundSourceAction,
  combatGroundContactEffectKey,
  claimCombatGroundContactEffect,
} from './combat-ground-contact'
import { combatGroundRequirementAllows } from './combat-ground-contact-requirements'
import { projectPublicCombatGroundAreas } from './combat-ground-visuals'
import { materializeCsrCommittedAction } from './covert-sensory-revealed'
import {
  CURRENT_EFFECT_PERCENT_MAXIMUM_BASIS_POINTS,
  CURRENT_EFFECT_PERCENT_MAXIMUM,
} from './combat-effect-percentages'
import { CURRENT_EFFECT_DURATION_MAXIMUM_TURNS } from './combat-effect-duration'
import { interceptCombatReversal } from './combat-reversal-interception'
import {
  beginCombatReversalOwnerTurn,
  endCombatReversalOwnerTurn,
  combatReversalAttackIssue,
  recordCombatReversalOffense,
  reconcileCombatReversalState,
  validateCombatReversalState,
  endCombatReversal,
  type CombatReversalState,
  type CombatReversalEvent,
  type CombatReversalPayload,
} from './combat-reversal'
import { combatAbilitySubject } from './combat-behavior-runtime'
import { evaluateAbilitySelectedRequirements } from './combat-requirements'
import {
  allocateSummonDamageCommand,
  capSummonDamage,
  captureSummonDotCommand,
} from './combat-summon-potency'
import { capturedBasicSkillSource, effectiveBasicSkillBehavior } from './combat-basic-actions'
import { nativeCombatTagPayload } from './combat-tag-registry'
import {
  createPv1fBasicAttackDefinition,
  calculatePv1fBasicAttackDamage,
} from './pv1f-basic-attack'
import {
  isAttackTag,
  validateAttackTagAction,
  captureAttackTagDamage,
  hasWeakPointCritical,
  applyAttackTagDamage,
  type CombatAttackTag,
  type CombatAttackTagCapture,
} from './combat-attack-tags'
import {
  applyCombatEndure,
  combatEndureBlocksAction,
  pruneCombatEndure,
  activeCombatEndure,
  validateCombatEndureEffect,
  validateCombatEndureState,
  type CombatEndureEffect,
  type CombatEndureProfile,
  type CombatEndureState,
} from './combat-endure'
import { combatRangeTarget } from './combat-range'
import {
  combatStatusTuning,
  withPairedCombatStatusDefaults,
  combatEffectStrength,
  type CombatEffectStrength,
  maximumCombatStatusPotencyBasisPoints,
  validateCombatStatusTuning,
  type CombatStatusTuning,
} from './combat-status-tuning'
import {
  resolvedCombatRemovalStatusIds,
  validateCombatRemovalSelection,
} from './combat-status-selection'
import {
  copyCombatRewindAnchors,
  validCombatRewindAnchors,
  type CombatRewindAnchors,
} from './combat-rewind'
import {
  withEffectDeliveryEligibility,
  accuracyActionForRecipient,
} from './combat-effect-delivery-eligibility'
import { effectUsesGroundDelivery } from './combat-effect-delivery'
import {
  combatEffectRecipientIds,
  combatDispelAdmitsInvisibleSelection,
  validateCombatEffectTarget,
  type CombatEffectTarget,
} from './combat-effect-recipients'
import { DRENCHED_INITIATIVE_APPLICATION_LIMIT } from './combat-drenched'
import {
  validateCombatNativeCommandFacts,
  observeCombatNativeMutation,
  type CombatNativeExecutionHooks,
  type CombatNativeMutationFacts,
} from './combat-native-mutations'
import { validateCombatAbilityState, pruneCombatAbilityActionHistory } from './combat-ability-state'
import {
  validateCombatItemConsumptionState,
  type CombatItemConsumptionState,
} from './combat-item-consumption'
import {
  committedCombatAttemptRecorded,
  type CommittedCombatExecution,
} from './combat-committed-execution'
import { combatEffectPresentationTags, isCleanseChilledEffect } from './gameplay-tags'
import type { CombatCommandDamageBonus } from './combat-ability-command'
import { validateCombatCommandDamageBonuses } from './damage-modifiers'
import {
  DEFAULT_SUPPRESS_BASIS_POINTS,
  mergeSuppressStatus,
  outgoingSuppressionBasisPoints,
  scaleSuppressedDirectDamage,
} from './combat-suppress'
import {
  airborneGroundMiss,
  airborneEffectGroundMiss,
  airborneAttackAction,
  airborneJump,
} from './combat-airborne'
import {
  percentageRecoveryAmount,
  validateCapturedPercentageRecovery,
  type CapturedPercentageRecovery,
} from './combat-percentage-recovery'
import {
  createCombatGroundArea,
  advanceCombatGroundAreas,
  resolveCombatGroundEntry,
  groundAreaAllowsCombatant,
  validateCombatGroundAreaDefinition,
  validateCombatGroundAreas,
  type CombatGroundAreaDefinition,
  type CombatGroundAreaInstance,
} from './combat-ground-areas'
import {
  parseBattlefieldElevationPolicy,
  type BattlefieldElevationPolicy,
} from './standard-battlefield'
import {
  validateCurrentAreaTargetRecipients,
  validateVersionedCombatTargetSpec,
} from './combat-targeting-shapes'
import {
  resolveCombatTargetFootprint,
  combatTargetCategories,
  combatTargetUnitCategoryAllowed,
  combatTargetAllowsHostileHit,
  filterCombatTargetSpatialFootprint,
  hasCombatTargetLineOfSight,
} from './combat-targeting-shapes'
import {
  DEFAULT_BURN_BACKLASH_BASIS_POINTS,
  allocatePercentageDotCommand,
  recordPercentageDotCommandDamage,
  isPercentageDotEffect,
  percentageDotCapturedBasis,
  validatePercentageDotCommandState,
  type PercentageDotCommand,
  type CapturedPercentageDotDamage,
} from './combat-percentage-dots'
import {
  claimCombatTurnTrigger,
  prepareCombatTurnTriggers,
  validateCombatTurnTriggers,
  type CombatTurnTriggerState,
} from './combat-turn-trigger-state'
import { collectCommittedHostileCommandDamage } from './combat-committed-damage'
import { currentPoisonTickDamage, currentBleedTickDamage } from './combat-dots'
import type { AttackPercentageDotProfile } from './combat-percentage-dots'
import { assertCurrentCombatStatusId, isRetiredCombatStatusId } from './retired-combat-statuses'
import { terrainAdjustedDefense } from './combat-stat-balance'
import { duelBalancedDirectDamage } from './combat-duel-balance'
import { rollCombatStatusResistance } from './combat-status-resistance'
import type {
  CombatStatusResistanceResolvedEvent,
  CombatResistedEffectOrdinals,
} from './combat-status-resistance'
import { applyCommittedAbsorbRecovery } from './combat-absorb-recovery'
import { combatStatusApplications } from './combat-status-applications'
import { healingDownAdjustedRecovery } from './combat-recovery-modifiers'
import {
  BLINDSIDE_FRONT_MULTIPLIER_BASIS_POINTS,
  DEFAULT_BLINDSIDE_MODIFIERS,
  BLINDSIDE_DEBUFF_STATUS_ID,
  isBlindsideStatusId,
  validateBlindsideModifiers,
  type BlindsideModifiers,
} from './combat-blindside'
import { applyCommittedReflect, applyPeriodicCounterReturns } from './combat-reflect'
import {
  captureCounterReturn,
  validateCombatCounterEffect,
  validateCombatCounterProfile,
  type CombatCounterProfile,
} from './combat-counter'
import { filterBlockedCovertApplication } from './covert-sensory-revealed'
import { validateSummonProfileDefinition } from './summon-content'
import {
  spawnCombatSummon,
  type SpawnCombatSummonInput,
  type CombatSummonEvent,
} from './combat-summons'
import type { StatDrivenCombatEncounterState } from './stat-driven-combat'
import {
  COMBAT_EFFECT_TIMING_TAGS,
  combatEffectTimingMode,
  combatEffectTimingRoundOffset,
  combatEffectTimingTag,
  combatActionEffectTimingTag,
  currentCombatEffectTimingTag,
  parseStoredCombatEffectTimingPolicy,
  pendingCombatStatusRows,
  type CombatEffectTimingPolicy,
} from './combat-effect-timing'
import {
  applyCombatStatusCopies,
  CombatStatusCopyEligibilityError,
  attachCombatStatusCopyProvenance,
  planCombatStatusCopies,
  validateCombatStatusCopyAction,
  type CombatStatusCopyEffect,
} from './combat-status-copy'
import {
  assertValidCombatAccuracyStatusState,
  collectCombatStatusIdentityIssues,
  compareCombatStatusInstances,
  validateCombatAccuracyStatusDefinition,
} from './combat-accuracy-status'
import {
  rollCombatSkillAccuracyForTarget,
  type CombatSkillAccuracyResolvedEvent,
} from './combat-skill-accuracy'
import {
  COMBAT_CRITICAL_DAMAGE_BASIS_POINTS,
  type CombatCriticalResolvedEvent,
} from './combat-critical'
import {
  absorbDirectDamageWithBarrier,
  absorbIndirectDamageWithBarrier,
  captureDamageOverkill,
  currentBarrierAmount,
  barrierGrantAmount,
  grantBarrier,
  advanceBarrierLifetimes,
  validateBarrierEffect,
  validateBarrierState,
} from './combat-barrier'
import {
  validateRecoveryEffect,
  validateOngoingRecoveryState,
  replaceRecoverySchedule,
  clearDefeatedRecovery,
} from './combat-recovery'
import {
  CURRENT_BURN_BACKLASH_DAMAGE,
  advanceCurrentBleedEndTurn,
  advanceCurrentBurnEndTurn,
  advanceCurrentPoisonEndTurn,
  advanceCurrentPoisonMovement,
  applyCurrentBleedState,
  applyCurrentBurnState,
  applyCurrentPoisonState,
  currentBleedStacks,
  currentBurnInstance,
  currentBurnInstances,
  currentPoisonEndTurnDamage,
  currentPoisonInstance,
  currentPoisonEndTurnInstances,
  hasCurrentBleed,
  hasCurrentBurn,
  hasCurrentPoison,
  removeCurrentBleedState,
  removeCurrentBurnState,
  removeCurrentPoisonState,
  validateCombatDotState,
  validateCurrentBleedEffect,
  validateCurrentBurnEffect,
  validateCurrentPoisonEffect,
} from './combat-dots'
import {
  isAnchoredCombatSummon,
  normalizeCombatEffectState,
  type CombatEffectState,
} from './combat-effect-state'
import {
  validateCombatEffectInstanceProvenance,
  createCombatActionProvenance,
  createCombatTriggerGuard,
  type CombatActionProvenance,
  type CombatEffectInstanceProvenance,
} from './combat-kernel-types'
import {
  hasGameplayTag,
  statusIdsForGameplayTag,
  validateGameplayTag,
  validateGameplayActionMetadata,
  type GameplayTag,
  type CombatElement,
} from './gameplay-tags'
import {
  terrainOverlayAt,
  setTerrainOverlay,
  expireTerrainOverlays,
  validateTerrainOverlays,
  type CombatTerrainOverlay,
  type CombatTerrainProjection,
  type CombatTerrainEvent,
} from './terrain-overlays'
import { mitigateDamageByDefense } from './damage-mitigation'
import { combatLevelDamageModifierBasisPoints } from './combat-level-scaling'
import type { SkillNarrationTemplate } from './battle-narration'
import {
  conditionalDamageMultiplier,
  conditionalDamageRatio,
  validateDamageModifiers,
  type CombatDamageModifier,
} from './damage-modifiers'
import type { CapturedCombatAbilitySource } from './combat-behavior-capture'
import type { CombatAbilityRuntimeState } from './combat-behavior-runtime'
import {
  applySkillCooldown,
  readSkillCooldown,
  validateSkillCooldownDefinition,
  type SkillCooldownDefinition,
  type SkillCooldownEvent,
} from './skill-cooldowns'
import {
  reorderBattleInitiative,
  selectDynamicRoundFirstActor,
  defeatCurrentCombatant,
  endTurn,
  spendAction,
  type BattleCombatant,
  type BattleState,
} from './battle-state'
import {
  canEnterElevation,
  combatFootprintLandingIssue,
  combatPlacementTiles,
  getMovementProfile,
  movementTraversalCostAt,
  getLivingOccupantId,
  classifyFacingRelation,
  createTacticalBattleState,
  validateTacticalBattleState,
  type CombatPlacement,
  type CombatTile,
  type GridPosition,
  type TacticalBattleEvent,
  type TacticalBattleState,
} from './board'

export const COMBAT_ENCOUNTER_SCHEMA_VERSION = 1 as const
export const COMBAT_BASIS_POINTS = 10_000 as const

export type CombatActionSourceType =
  'basic-attack' | 'basic-action' | 'discipline-skill' | 'scenario' | 'test'
export type CombatTargetKind = 'self' | 'unit' | 'ground-tile' | 'empty-tile'
export type CombatTargetTeamPolicy = 'self' | 'ally' | 'enemy' | 'any'
export type CombatFriendlyFirePolicy =
  'enemies-only' | 'allies-only' | 'all-units' | 'all-except-actor'
export type CombatEffectRecipient = 'actor' | 'primary-unit' | 'affected-units'

export type CombatTargetShape =
  | { kind: 'single' }
  | { kind: 'circle'; radius: number }
  | { kind: 'line'; length: number }
  | { kind: 'all' }

export interface CombatTargetSpec {
  /** Captured Discipline source only. */
  invokedDomainRestriction?: true
  /** Current explicit All packets honor friendly fire and facing-based caster displacement. */
  allTargetPolicyVersion?: 1
  /** Private materialized Reveal targeting; never accepted as authoring. */
  revealConcealedTargets?: true
  geometryVersion?: 2 | 3
  /** Geometry 3 categories are independent of legacy kind/team/friendly-fire fields. */
  categories?: readonly ('self' | 'ally' | 'enemy' | 'ground')[]
  maximumSelections?: number
  kind: CombatTargetKind
  teamPolicy: CombatTargetTeamPolicy
  shape: CombatTargetShape
  minimumRange: number
  maximumRange: number
  requiresLineOfSight: boolean
  maximumElevationDifference: number | null
  friendlyFire: CombatFriendlyFirePolicy
}

export interface CombatActionCost {
  spendsAction: boolean
  mp: number
  /** Nonlethal payment. Omission preserves historical no-HP-cost behavior. */
  hp?: number
}

export type CombatUseRequirement =
  | { kind: 'actor-status-present'; statusId: string }
  | { kind: 'actor-status-absent'; statusId: string }
  | { kind: 'target-status-present'; statusId: string }
  | { kind: 'actor-hp-at-most'; basisPoints: number }
  | { kind: 'actor-tag-present' | 'actor-tag-absent' | 'target-tag-present'; tag: GameplayTag }

export interface FacingDamageModifiers {
  front: number
  side: number
  rear: number
}

export type CombatEffectDefinition = (
  | CombatAttackTag
  | CombatReversalPayload
  | CombatStatusCopyEffect
  | { type: 'loot'; recipient: CombatEffectRecipient }
  | {
      type: 'damage'
      recipient: CombatEffectRecipient
      amount: number
      defenseKind?: 'armor' | 'ward'
      attackTagCapture?: CombatAttackTagCapture
      piercing?: boolean
      /** Trusted canonical Pierce marker; does not bypass Physical/Mystic Defense. */
      shattersBarrier?: true
      element?: CombatElement
      facingModifiersBasisPoints?: FacingDamageModifiers
    }
  | {
      type: 'create-terrain'
      recipient: 'affected-tiles'
      terrain: 'frozen'
      /** Explicit profiles surcharge Skills instead of historical walking. */
      skillApSurcharge?: number
    }
  | {
      type: 'displace'
      recipient: CombatEffectRecipient
      direction?: 'push' | 'pull'
      distance: number
    }
  | {
      type: 'poison'
      movementRefreshTiles?: number
      recipient: CombatEffectRecipient
      curseCopyable?: boolean
      damageProfile?: AttackPercentageDotProfile
    }
  | {
      type: 'burn'
      backlashBasisPoints?: number
      recipient: CombatEffectRecipient
      curseCopyable?: boolean
      damageProfile?: AttackPercentageDotProfile
    }
  | ({
      type: 'bleed'
      recipient: CombatEffectRecipient
      ticks: number
      curseCopyable?: boolean
    } & (
      | { damagePerTick: number; damageProfile?: never }
      | { damageProfile: AttackPercentageDotProfile; damagePerTick?: never }
    ))
  | {
      type: 'barrier-change'
      recipient: CombatEffectRecipient
      amount: number
      basis?: 'maximum-hp-percent'
      /** Omitted preserves historical until-spent protection. */
      durationTurns?: number
    }
  | CombatEndureEffect
  | {
      type: 'sensory'
      recipient: 'primary-unit' | 'affected-units'
      revealedDurationOwnerTurnStarts: number
      increasedDamageTakenBasisPoints?: number
    }
  | {
      type: 'percentage-recovery'
      recipient: CombatEffectRecipient
      resource: 'hp' | 'mp'
      percent: number
      ticks?: number
    }
  | { type: 'healing'; recipient: CombatEffectRecipient; amount: number; ticks?: number }
  | { type: 'return-to-turn-start'; recipient: CombatEffectRecipient; anchorMode?: 'cast-position' }
  | {
      type: 'remove-status'
      recipient: CombatEffectRecipient
      statusIds: readonly string[]
      /** Explicit named consumption/removal; absence retains historical Cleanse/Dispel rules. */
      removalMode?: 'specified' | 'all-debuffs'
      selectionKind?: 'buffs' | 'debuffs'
      /** Current Dispel-only unit admission; omitted captures retain concealment rejection. */
      invisibleTargetPolicyVersion?: 1
    }
  | {
      type: 'resource-change'
      recipient: CombatEffectRecipient
      resource: 'mp'
      /** Omitted retains historical flat MP changes. */
      basis?: 'maximum-mp-percent'
      delta: number
      ticks?: number
    }
  | {
      type: 'apply-status'
      recipient: CombatEffectRecipient
      statusId: string
      stacks: number
      /** Independent cast application; never selected as an Ice damage companion. */
      applicationOrigin?: 'frozen-ground'
      blindsideModifiersBasisPoints?: BlindsideModifiers
      counter?: CombatCounterProfile
    }
) & { readonly target?: CombatEffectTarget; readonly authoringLink?: string }

export interface CombatEffectOrigin {
  sourceInstanceId?: string
  behaviorId?: string
  effectId?: string
  family: 'skill' | 'essence' | 'resonance' | 'basic' | 'ascension' | 'severance'
  contentId: string
  contentVersion: number
}

export interface CombatActionDefinition {
  ruinCommandId?: number
  /** Private runtime normalization view. Never authored or projected. */
  groundContactPlan?: import('./combat-ground-contact').CombatGroundContactsPlan
  effectSourceOrdinals?: readonly number[]
  effectRequirementCaptures?: readonly (
    import('./combat-ground-contact-requirements').CombatGroundRequirementCapture | undefined
  )[]
  /** Trusted geometry3 delivery, derived from the actual selection; never authored. */
  groundTargetedRecipientIds?: readonly string[]
  /** Private trusted composed Basic adapter; never authored or projected. */
  nativeBasicAttackCommand?: true
  /** Trusted canonical adapter; activation is checked against each exact captured participant. */
  canonicalAbilityAction?: true
  /** Trusted canonical source/role eligibility; never authored. */
  rangeModifierEligible?: boolean
  /** Private equipment adapter, preserving authored targeting and accuracy. */
  equipmentBasicAttackCommand?: true
  commandDamageBonuses?: readonly CombatCommandDamageBonus[]
  groundArea?: CombatGroundAreaDefinition
  effectOrigins?: readonly (CombatEffectOrigin | undefined)[]
  effectTimingTags?: readonly (string | undefined)[]
  /** Trusted activation-time packet decisions; absent on historical actions. */
  effectTimingModes?: readonly ('instant' | 'next-round' | 'delayed' | undefined)[]
  effectEligibleRecipientIds?: readonly (readonly string[] | undefined)[]
  id: string
  version: number
  sourceType: CombatActionSourceType
  tags: readonly string[]
  target: CombatTargetSpec
  cost: CombatActionCost
  requirements: readonly CombatUseRequirement[]
  cooldown?: SkillCooldownDefinition
  narration?: SkillNarrationTemplate
  effects: readonly CombatEffectDefinition[]
}

export interface CombatAttackProfile {
  id: string
  version: number
  damage: number
  minimumRange: number
  maximumRange: number
  requiresLineOfSight: boolean
  maximumElevationDifference: number | null
  facingModifiersBasisPoints: FacingDamageModifiers
}

export interface CombatStatusDefinition {
  id: string
  version: number
  maximumStacks: number
  durationOwnerTurnStarts: number
  damageTakenMultiplierBasisPoints: number
  /** Additional bounded modifiers; omitted by immutable legacy status definitions. */
  damageModifiers?: readonly CombatDamageModifier[]
  gameplayTags?: readonly GameplayTag[]
  endOfTurn?: { type: 'damage' | 'healing'; amount: number }
  movement?: { blocked?: boolean; additionalApPerTile?: number }
}

export interface CombatContentCatalog {
  statuses: readonly CombatStatusDefinition[]
}

export interface CombatStatusInstance extends CombatStatusTuning {
  ruinApplicationId?: number
  /** Original resolved source clock; includes the historical owner-turn-start offset. */
  originalDurationTurns?: number
  /** Private source restriction for an instant benefit of a pending-Covert cast. */
  sourceCommandVisibility?: CombatSourceCommandVisibility
  /** Policy 1 preserves each application's authored magnitude and source under the shared lifetime. */
  applicationModifiers?: readonly (CombatStatusTuning & {
    ruinApplicationId?: number
    sourceCommandVisibility?: CombatSourceCommandVisibility
    privateSharedLifetime?: true
    provenance?: CombatEffectInstanceProvenance
    originalDurationTurns?: number
    stacks: number
    sourceCombatantId: string
    potencyBasisPoints?: number
    blindsideModifiersBasisPoints?: BlindsideModifiers
    counter?: CombatCounterProfile
  })[]
  durationScope?: 'battle' | 'instant' | 'until-spent' | 'until-removed' | 'rounds'

  skipCurrentOwnerTurnEnd?: boolean
  timingState?: 'pending' | 'active'
  activationRound?: number
  remainingOwnerTurnEnds?: number
  remainingRoundBoundaries?: number

  /** Only current accuracy Mark definitions use independent source/target identities. */
  sourceScopedMark?: true
  statusId: string
  statusVersion: number
  counter?: CombatCounterProfile
  endure?: CombatEndureProfile
  stacks: number
  remainingOwnerTurnStarts: number
  sourceCombatantId: string
  /** Optional per-application authored magnitude; 100 = 1 percentage point. */
  potencyBasisPoints?: number
  blindsideModifiersBasisPoints?: BlindsideModifiers
  provenance?: CombatEffectInstanceProvenance
}

export interface CombatantStatusState {
  combatantId: string
  statuses: readonly CombatStatusInstance[]
}

export interface CombatSourceCommandVisibility {
  kind: 'team-only'
  teamId: string
}

/** Pin the original cast privacy before its effects can reveal or expire Covert. */
export function combatSourceCommandVisibility(
  state: CombatEncounterState,
  actorId: string,
): CombatSourceCommandVisibility | undefined {
  if (
    !state.statusState
      .find((row) => row.combatantId === actorId)
      ?.statuses.some((status) => status.statusId === 'covert')
  )
    return undefined
  return { kind: 'team-only', teamId: getCombatant(state.tactical.battle, actorId).teamId }
}

interface CapturedElementalApplication {
  effect: CombatEffectDefinition
  timingTag?: string
  timingMode?: 'instant' | 'next-round' | 'delayed'
  effectOrigin?: CombatEffectOrigin
}

export interface PendingCombatEffect {
  /** Frozen per-packet Push/Pull origin; old global captures retain their original shape. */
  allDisplacement?: {
    position: GridPosition
    facing: CombatPlacement['facing']
    groundAnchor?: true
  }
  /** Private original-cast identity for Reversal in historical packet-policy encounters. */
  reversalAttackCommandId?: number
  /** Private authored Damage identity, scoped to the original queued cast. */
  reversalDamageOrdinal?: number
  /** Private nearest preceding authored Damage for each dependent recipient. */
  reversalBoundDamageOrdinalsByRecipient?: Readonly<Record<string, number>>
  summonDamageCommandId?: number
  attackFamily?: 'physical' | 'mystic'
  abilityCommandFacts?: Pick<
    CombatNativeMutationFacts,
    'actionFacts' | 'selectedCombatantId' | 'selectedCombatantIds' | 'rootActionId'
  >
  commandDamageBonuses?: readonly CombatCommandDamageBonus[]
  /** Effective canonical packet timing is pinned independently of historical global policy. */
  timingMode?: 'instant' | 'next-round' | 'delayed'
  elementalApplicationsByRecipient?: Readonly<Record<string, CapturedElementalApplication>>
  elementalApplication?: { effect: CombatEffectDefinition; timingTag?: string }
  elementalResistedRecipientIds?: readonly string[]
  /** Damage from Basic actions remains outside Skill-only Blindside amplification. */
  skillDamage?: boolean
  /** Current-policy activation group; reactions aggregate original damage once. */
  skillPacketCommandId?: number
  percentageDotCommandId?: number
  percentageDotDamageEffectOrdinal?: number
  statusDurationScope?: 'rounds'
  copyProvenance?: CombatActionProvenance
  copyEffectOrdinal?: number
  crownStatusSource?: { action: CombatActionProvenance; effectOrdinal: number }
  sourceCommandVisibility?: CombatSourceCommandVisibility
  copySource?: {
    combatantId: string
    statuses: readonly CombatStatusInstance[]
    effectState: CombatEffectState
  }

  groundTargeted?: true
  /** Mixed canonical casts retain Ground delivery separately for each pending recipient. */
  groundTargetedRecipientIds?: readonly string[]
  timingTag?: string
  effectOrigin?: CombatEffectOrigin
  criticalRecipientIds?: readonly string[]
  actorId: string
  actionId: string
  effect: CombatEffectDefinition
  recipientIds: readonly string[]
  affectedTiles: readonly GridPosition[]
  activationRound: number
  content: CombatContentCatalog
  percentageRecoveryByRecipient?: Readonly<Record<string, CapturedPercentageRecovery>>
  returnAnchors?: CombatRewindAnchors
  returnAnchor?: GridPosition
  turnOrigin?: CombatEncounterState['turnOrigin']
}

export interface CombatEncounterState {
  invokedEffects?: Readonly<Record<string, readonly AppliedInvokedEffect[]>>
  incarnations?: Readonly<Record<string, CombatIncarnationState>>
  starlessCrown?: StarlessCombatState
  starlessCrownPolicyVersion?: 1
  itemConsumptionState?: CombatItemConsumptionState
  /** Private per-cast Endure damage ledger; never projected to clients. */
  endureState?: CombatEndureState
  reversalState?: CombatReversalState
  /** Current Reversal persists until ending and returns its percentage without maximum-HP caps. */
  reversalPolicyVersion?: 1
  /** Current Summon potency captures an encounter-based shared outgoing budget at spawn. */
  summonPotencyPolicyVersion?: 1
  /** Current Pierce packets cannot critically hit; absence preserves captured critical rules. */
  pierceCriticalPolicyVersion?: 1
  /** Private Reversal cast sequence; absent historical captures remain unchanged. */
  nextReversalAttackCommandId?: number
  capturedAbilitySources?: readonly CapturedCombatAbilitySource[]
  abilityRuntime?: CombatAbilityRuntimeState
  /** Ranked admissions pin the equipment stat bands before ability startup. */
  arenaTemperingPolicyVersion?: 1
  /** Current element settlement; absent snapshots keep historical interactions. */
  elementalDamagePolicyVersion?: 1 | 2
  /** Current active Initiative changes affect only future eligible turns. */
  dynamicInitiativePolicyVersion?: 1
  /** New encounters: Frozen Ground movement surcharge affects only source enemies. */
  displacementPolicyVersion?: 1
  /** Chosen Ground origins and facing-based Self recoil; absence preserves saved movement. */
  displacementOriginPolicyVersion?: 1
  /** New encounters alone apply ordinary Range Up/Down maximum aim reach. */
  rangeModifierPolicyVersion?: 1
  frozenGroundPolicyVersion?: 1
  /** New encounters: Airborne evades Ground Skills and grants Target Elevation 3. */
  airbornePolicyVersion?: 1
  /** New encounters: active Airborne temporarily sets movement Jump to 3. */
  airborneJumpPolicyVersion?: 1
  /** New encounters: Healing Down reduces HP and MP recovery equally. */
  healingDownPolicyVersion?: 1
  /** New encounters preserve exact conditional percentages until final damage rounding. */
  conditionalDamageRoundingPolicyVersion?: 1
  /** New encounters: grant Blindside only for a damaging flank hit above 100%. */
  blindsideActivationPolicyVersion?: 1
  /** Current encounters scope authored cooldown groups to their source kind and ability. */
  abilityCooldownScopeVersion?: 1
  /** Current Reflect records attacker Barrier absorption before HP loss. */
  reflectBarrierPolicyVersion?: 1
  /** Absorbed positive damage also emits the ordinary damage trigger, once per packet. */
  barrierDamageEventPolicyVersion?: 1
  /** Authored Self/Anyone damage uses the existing actor defeat lifecycle. */
  selfDamagePolicyVersion?: 1
  /** Authored Once per action permits one use in the entire battle. */
  abilityUsageLimitPolicyVersion?: 1
  /** Newly applied unconfigured Reckless/Fortified capture equal tradeoff magnitudes. */
  pairedStatusPolicyVersion?: 1
  /** Current Support roster; historical absence retains Guard and class Summon commands. */
  supportActionPolicyVersion?: 1
  /** Current Pierce destroys Barrier before applying its HP damage; old captures retain absorption. */
  modularSkillPolicyVersion?: 1
  ruinPolicyVersion?: 1
  ruinState?: CombatRuinState
  groundContactPolicyVersion?: 1
  groundEffectPolicyVersion?: 1
  nextGroundAreaId?: number
  groundAreas?: readonly CombatGroundAreaInstance[]
  /** Generated once at battle creation; historical snapshots retain saved tiles. */
  battlefieldElevationPolicy?: BattlefieldElevationPolicy
  /** Independent repeated Skill applications; absent snapshots retain shared rolls. */
  skillPacketPolicyVersion?: 1
  nextSkillPacketCommandId?: number
  dotTriggerPolicyVersion?: 1 | 2
  turnTriggerState?: CombatTurnTriggerState
  percentageDotPolicyVersion?: 1
  nextPercentageDotCommandId?: number
  percentageDotCommands?: readonly PercentageDotCommand[]
  /** New direct-damage and positional accuracy balance; omitted snapshots keep old rules. */
  duelBalancePolicyVersion?: 1
  /** Omitted historical encounters retain delta Jump and no ordinary debuff resistance. */
  statBalancePolicyVersion?: 1
  /** New encounters accumulate repeated effects; omitted historical snapshots retain their rules. */
  effectStackingPolicyVersion?: 1
  pendingSummons?: readonly {
    input: SpawnCombatSummonInput
    activationRound: number
    sourceCommandVisibility?: CombatSourceCommandVisibility
  }[]
  effectTimingPolicy?: CombatEffectTimingPolicy
  pendingEffects?: readonly PendingCombatEffect[]

  schemaVersion: typeof COMBAT_ENCOUNTER_SCHEMA_VERSION
  tactical: TacticalBattleState
  statBridge?: {
    schemaVersion?: number
    rulesVersion?: number
    combatants: readonly {
      combatantId: string
      armor: number
      ward: number
      level?: number
      criticalChance?: number
      statusResistance?: number
    }[]
  }
  statusState: readonly CombatantStatusState[]
  effectState?: CombatEffectState
  terrainOverlays?: readonly CombatTerrainOverlay[]
  turnOrigin?: { combatantId: string; turnNumber: number; position: GridPosition }
}

export type CombatTargetSelection =
  | { kind: 'self' }
  | { kind: 'unit'; combatantId: string }
  | { kind: 'tile'; position: GridPosition }
  | { kind: 'direction'; direction: CombatDirection; ground?: true }
  | { kind: 'activate'; ground?: true }
  | { kind: 'selections'; selections: readonly CombatOrdinaryTargetSelection[] }

export type CombatOrdinaryTargetSelection =
  | { kind: 'self' }
  | { kind: 'unit'; combatantId: string }
  | { kind: 'tile'; position: GridPosition }

export type CombatActionIssueCode =
  | 'duplicate-target'
  | 'target-count-invalid'
  | 'insufficient-ap'
  | 'insufficient-hp'
  | 'activation-limit'
  | 'duplicate-command'
  | 'source-owner-mismatch'
  | 'source-disabled'
  | 'battle-not-active'
  | 'action-already-spent'
  | 'insufficient-mp'
  | 'cooldown-active'
  | 'invalid-target-kind'
  | 'target-not-found'
  | 'target-defeated'
  | 'target-invisible'
  | 'target-team-not-allowed'
  | 'target-tile-occupied'
  | 'target-out-of-range'
  | 'target-elevation-invalid'
  | 'line-of-sight-blocked'
  | 'shape-invalid'
  | 'requirement-not-met'
  | 'effect-target-missing'
  | 'self-damage-deferred'
  | 'endure-active'
  | 'skill-sealed'

export interface CombatActionIssue {
  code: CombatActionIssueCode
  message: string
}

export interface CombatEffectProjection {
  /** Current-policy ordinal links conditional debuff forecasts to their pinned origins. */
  effectOrdinal?: number
  /** Forecast metadata describes scheduled application, never a committed result. */
  activationRound?: number
  statusId?: string
  potencyBasisPoints?: number
  durationScope?: CombatStatusInstance['durationScope']
  remainingOwnerTurnEnds?: number
  remainingRoundBoundaries?: number
  effectType: CombatEffectDefinition['type'] | 'summon'
  combatantId: string
  before: number | string
  after: number | string
}

export interface CombatActionEvaluation {
  projectedGroundAreas?: readonly import('./combat-ground-visuals').PublicCombatGroundArea[]
  selectedCombatantIds?: readonly string[]
  legal: boolean
  actionId: string
  actorId: string | null
  primaryPosition: GridPosition | null
  primaryCombatantId: string | null
  affectedTiles: readonly GridPosition[]
  affectedCombatantIds: readonly string[]
  projectedEffects: readonly CombatEffectProjection[]
  projectedTerrain: readonly CombatTerrainProjection[]
  projectedEvents: readonly CombatResolutionEvent[]
  mpCost: number
  hpCost?: number
  spendsAction: boolean
  issues: readonly CombatActionIssue[]
}

export type CombatResolutionEvent = (
  | CombatReversalEvent
  | {
      event: 'stat_driven_attack_resolved'
      actorId: string
      targetId: string
      hitChanceBasisPoints: number
      rollBasisPoints: number
      hit: boolean
      defenseKind: 'armor' | 'ward'
      defenseRating: number
      rulesVersion: 1 | 2 | 3 | 4
    }
  | { event: 'ap_spent' | 'hp_spent'; combatantId: string; amount: number; remaining: number }
  | CombatStatusResistanceResolvedEvent
  | {
      event: 'persistent_effect_applied'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string
      statusId: 'poison' | 'burn' | 'bleed'
    }
  | {
      event: 'effect_pending'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string | null
      effectTag: string
      potencyBasisPoints?: number
      effectStrength?: CombatEffectStrength
      activationRound: number
      recoveryApplications?: number
      remainingOwnerTurnEnds?: number
      remainingRoundBoundaries?: number
      durationScope?: CombatStatusInstance['durationScope']
    }
  | CombatSkillAccuracyResolvedEvent
  | CombatCriticalResolvedEvent
  | CombatSummonEvent
  | TacticalBattleEvent
  | CombatTerrainEvent
  | {
      event: 'combatant_displaced'
      direction?: 'push' | 'pull'
      distance?: number
      actionId: string
      sourceCombatantId: string
      combatantId: string
      from: GridPosition
      to: GridPosition
    }
  | {
      event: 'displacement_failed'
      direction?: 'push' | 'pull'
      actionId: string
      sourceCombatantId: string
      combatantId: string
      reason: DisplacementFailureReason
      position: GridPosition
    }
  | SkillCooldownEvent
  | {
      event: 'combat_action_used'
      actionId: string
      actorId: string
      incarnationBehaviorId?: string
      incarnationContentVersion?: number
      incarnationArtworkId?: string
      incarnationSoundId?: string
    }
  | {
      event: 'combat_action_interrupted'
      actionId: string
      actorId: string
      reason: 'actor-unavailable' | 'battle-ended' | 'turn-changed' | 'selection-invalid'
    }
  | { event: 'mp_spent'; combatantId: string; amount: number; remaining: number }
  | {
      event: 'poison_duration_refreshed'
      targetCombatantId: string
      remainingOwnerTurnEnds: number
    }
  | {
      event: 'damage_applied'
      ruinBonusBasisPoints?: number | string
      actionId: string
      /** Periodic receipts retain both the canonical damage action and its original cast. */
      sourceActionId?: string
      statusId?: 'poison' | 'burn' | 'bleed'
      damageTrigger?: 'burn-backlash' | 'poison-movement' | 'scheduled-tick'
      /** Element of this resolved hit; omitted on untyped and historical receipts. */
      element?: CombatElement
      damageKind?: 'piercing'
      /** Current packet outcome; absence preserves historical target-level critical receipts. */
      critical?: boolean
      attackFamily?: 'physical' | 'mystic'
      /** Exact active Counter rate, captured before any later effects or expiry. */
      counterReturnBasisPoints?: string
      sourceCombatantId: string
      targetCombatantId: string
      amount: number
      /** Full post-mitigation finishing-hit damage, for log display only. */
      resolvedDamage?: number | string
      hpBefore: number
      hpAfter: number
    }
  | {
      event: 'barrier_changed'
      reason?: 'expired'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string
      amount: number
      before: number
      after: number
    }
  | {
      event: 'barrier_absorbed'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string
      amount: number
      before: number
      after: number
    }
  | {
      event: 'healing_applied'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string
      amount: number
      hpBefore: number
      hpAfter: number
    }
  | {
      event: 'resource_changed'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string
      resource: 'mp'
      delta: number
      before: number
      after: number
    }
  | {
      event: 'status_applied'
      expiryBoundary?: 'owner-turn-end' | 'round-end'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string
      statusId: string
      potencyBasisPoints?: number
      effectStrength?: CombatEffectStrength
      stacks: number
      remainingOwnerTurnStarts: number
      refreshed: boolean
      stacked: boolean
    }
  | {
      event: 'recovery_scheduled'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string
      resource: 'hp' | 'mp'
      amountPerTick: number
      remainingFutureTicks: number
    }
  | {
      event: 'status_expired'
      combatantId: string
      statusId: string
      sourceCombatantId?: string
      endureOutcome?: 'empty' | 'no-targets'
    }
  | {
      event: 'status_removed'
      removalReason?: 'ruin'
      actionId: string
      sourceCombatantId: string
      targetCombatantId: string
      statusId: string
    }
  | {
      event: 'combatant_rewound'
      actionId: string
      combatantId: string
      from: GridPosition
      to: GridPosition
    }
  | {
      event: 'combatant_rewind_blocked'
      actionId: string
      combatantId: string
      reason: 'rooted' | 'occupied' | 'impassable' | 'elevation' | 'defeated'
    }
  | { event: 'combatant_waited'; combatantId: string }
  | { event: 'battle_completed'; winningTeamId: string | null }
) & {
  /** Private participant attribution on atomic payment/cooldown receipts. */
  abilityParticipants?: readonly {
    sourceInstanceId: string
    abilityId: string
    contentVersion: number
    behaviorId?: string
    costs: readonly { resource: 'ap' | 'mp' | 'hp'; amount: number }[]
  }[]
  effectOrigin?: CombatEffectOrigin
  sourceCommandVisibility?: CombatSourceCommandVisibility
  effectActivationRound?: number
  groundAreaId?: string
  groundSourceActionId?: string
}

export type DisplacementFailureReason =
  | 'status-restricted'
  | 'out-of-bounds'
  | 'blocked-terrain'
  | 'occupied-tile'
  | 'elevation-step-too-high'
  | 'direction-undefined'
  | 'target-defeated'

export interface CombatResolutionTransition {
  state: CombatEncounterState
  events: readonly CombatResolutionEvent[]
}

export interface CombatEncounterIssue {
  field: string
  message: string
}

export const P2_3_GUARDED_STATUS: CombatStatusDefinition = {
  id: 'guarded',
  version: 1,
  maximumStacks: 3,
  durationOwnerTurnStarts: 1,
  damageTakenMultiplierBasisPoints: 8_000,
}

export const P2_3_COMBAT_CONTENT: CombatContentCatalog = {
  statuses: [P2_3_GUARDED_STATUS],
}

export const P2_3_GUARD_ACTION: CombatActionDefinition = {
  id: 'basic.guard',
  version: 1,
  sourceType: 'basic-action',
  tags: ['basic', 'defensive'],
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

export const P2_3_UNARMED_ATTACK_PROFILE: CombatAttackProfile = {
  id: 'unarmed.basic',
  version: 1,
  damage: 16,
  minimumRange: 1,
  maximumRange: 1,
  requiresLineOfSight: false,
  maximumElevationDifference: 1,
  facingModifiersBasisPoints: {
    front: 10_000,
    side: 11_000,
    rear: 12_500,
  },
}

export function createBasicAttackDefinition(profile: CombatAttackProfile): CombatActionDefinition {
  validateAttackProfile(profile)

  return {
    id: `basic.attack.${profile.id}`,
    version: profile.version,
    sourceType: 'basic-attack',
    tags: ['attack', 'basic'],
    target: {
      kind: 'unit',
      teamPolicy: 'enemy',
      shape: { kind: 'single' },
      minimumRange: profile.minimumRange,
      maximumRange: profile.maximumRange,
      requiresLineOfSight: profile.requiresLineOfSight,
      maximumElevationDifference: profile.maximumElevationDifference,
      friendlyFire: 'enemies-only',
    },
    cost: { spendsAction: true, mp: 0 },
    requirements: [],
    effects: [
      {
        type: 'damage',
        recipient: 'primary-unit',
        amount: profile.damage,
        facingModifiersBasisPoints: profile.facingModifiersBasisPoints,
      },
    ],
  }
}

export function createCombatEncounterState(
  tactical: TacticalBattleState,
  statusState: readonly CombatantStatusState[] = [],
): CombatEncounterState {
  const combatantIds = new Set(tactical.battle.combatants.map((combatant) => combatant.id))
  const suppliedRows = new Set<string>()

  for (const row of statusState) {
    if (!combatantIds.has(row.combatantId)) {
      throw new Error(`Unknown status-state combatant ${row.combatantId}.`)
    }
    if (suppliedRows.has(row.combatantId)) {
      throw new Error(`Duplicate status-state row for combatant ${row.combatantId}.`)
    }
    suppliedRows.add(row.combatantId)
  }

  const byCombatantId = new Map(statusState.map((row) => [row.combatantId, row.statuses]))
  const normalizedStatusState = tactical.battle.combatants
    .map((combatant) => ({
      combatantId: combatant.id,
      statuses: [...(byCombatantId.get(combatant.id) ?? [])]
        .map((status) => ({ ...status }))
        .sort(compareCombatStatusInstances),
    }))
    .sort((left, right) => compareStableString(left.combatantId, right.combatantId))

  const state: CombatEncounterState = {
    schemaVersion: COMBAT_ENCOUNTER_SCHEMA_VERSION,
    ...(tactical.battle.effectStackingPolicyVersion === 1
      ? { effectStackingPolicyVersion: 1 as const }
      : {}),
    tactical,
    statusState: normalizedStatusState,
  }

  assertValidCombatEncounterState(state)
  return state
}

export function synchronizeCombatInitiative<T extends CombatEncounterState>(state: T): T {
  if (state.dynamicInitiativePolicyVersion !== 1 || state.tactical.battle.lifecycle !== 'active')
    return state
  const battle = state.tactical.battle
  const activeInitiativeModifiers = battle.combatants.flatMap((unit) => {
    const wet =
      state.statusState
        .find((row) => row.combatantId === unit.id)
        ?.statuses.filter(
          (status) => status.statusId === 'wet' && status.timingState !== 'pending',
        ) ?? []
    const tempo =
      battle.roundInitiativeModifiers?.find((row) => row.combatantId === unit.id)?.amount ?? 0
    const initiative = combatStatBonus(state, unit.id, 'initiative')
    const statBasisPoints = starlessStatBasisPoints(state, unit.id)
    const bonus =
      initiative -
      Math.ceil(((unit.initiative + tempo + initiative) * (10000 - statBasisPoints)) / 10000)
    if (!wet.length) return bonus ? [{ combatantId: unit.id, amount: bonus }] : []
    if (
      state.elementalDamagePolicyVersion !== 2 &&
      !wet
        .flatMap(combatStatusApplications)
        .some((application) => application.initiativeReductionBasisPoints !== undefined)
    )
      return [
        {
          combatantId: unit.id,
          amount:
            bonus -
            Math.ceil((unit.initiative + tempo + bonus) / DRENCHED_INITIATIVE_APPLICATION_LIMIT),
        },
      ]
    // Clamp the count before arithmetic; recorded applications may exceed ten or have multiplicity.
    const applications = wet
      .flatMap(combatStatusApplications)
      .reduce(
        (total, application) =>
          Math.min(
            10000,
            total +
              Math.min(
                10000,
                application.stacks * (application.initiativeReductionBasisPoints ?? 1000),
              ),
          ),
        0,
      )
    const effective = BigInt(unit.initiative) + BigInt(tempo) + BigInt(bonus)
    const denominator = 10000n
    const reduction =
      effective > 0n ? (effective * BigInt(applications) + denominator - 1n) / denominator : 0n
    return [{ combatantId: unit.id, amount: bonus - Number(reduction) }]
  })

  return {
    ...state,
    tactical: {
      ...state.tactical,
      battle: reorderBattleInitiative({
        ...battle,
        dynamicInitiativePolicyVersion: 1,
        actedCombatantIds:
          battle.actedCombatantIds ??
          battle.initiativeOrder.slice(0, battle.currentTurn?.initiativeIndex ?? 0),
        activeInitiativeModifiers,
      }),
    },
  }
}

export function elementalActionIntent<T extends CombatActionDefinition>(
  state: CombatEncounterState,
  action: T,
  selection: CombatTargetSelection,
  executionActorId?: string,
): T {
  if (action.groundContactPlan) return action
  if (
    selection.kind === 'direction' &&
    !combatDirections(state.tactical.topology).includes(selection.direction)
  )
    return action
  if (action.target.geometryVersion === 3) {
    const actorId = executionActorId ?? state.tactical.battle.currentTurn?.combatantId
    const actor = state.tactical.battle.combatants.find((unit) => unit.id === actorId)
    const choices = selection.kind === 'selections' ? selection.selections : [selection]
    const directIds = new Set(
      choices.flatMap((choice) =>
        choice.kind === 'unit'
          ? [choice.combatantId]
          : choice.kind === 'self' && actorId
            ? [actorId]
            : [],
      ),
    )
    let groundTiles = choices.flatMap((choice) => (choice.kind === 'tile' ? [choice.position] : []))
    const area = selection.kind === 'direction' || selection.kind === 'activate'
    const forcedGround = area && selection.ground === true
    if (
      area &&
      actorId &&
      (forcedGround || combatTargetCategories(action.target).includes('ground'))
    ) {
      const origin = state.tactical.placements.find((p) => p.combatantId === actorId)?.position
      if (origin)
        groundTiles = [
          ...resolveCombatTargetFootprint(state.tactical, origin, action.target, selection),
        ]
      // Unit categories take priority over overlapping Ground admission unless Ground was chosen explicitly.
      if (!forcedGround && actor)
        for (const unit of state.tactical.battle.combatants)
          if (combatTargetUnitCategoryAllowed(action.target, actor, unit)) directIds.add(unit.id)
    }
    return {
      ...action,
      groundTargetedRecipientIds: state.tactical.placements
        .filter(
          (p) =>
            !directIds.has(p.combatantId) &&
            groundTiles.some((tile) => samePosition(tile, p.position)),
        )
        .map((p) => p.combatantId)
        .sort(compareStableString),
    }
  }
  const areaGround =
    (selection.kind === 'direction' || selection.kind === 'activate') &&
    selection.ground !== undefined
  const capable =
    state.elementalDamagePolicyVersion !== undefined &&
    (action.target.kind === 'unit' || action.target.kind === 'ground-tile') &&
    action.target.teamPolicy === 'enemy' &&
    action.effects.some((effect) => effect.type === 'damage' && effect.element === 'fire')
  if (
    areaGround &&
    (!capable ||
      selection.ground !== true ||
      action.target.geometryVersion !== 2 ||
      action.target.shape.kind === 'single')
  )
    throw new TypeError('Ground intent requires a current Fire area Skill.')
  if (
    capable &&
    state.elementalDamagePolicyVersion === 2 &&
    action.target.kind === 'ground-tile' &&
    (selection.kind === 'unit' ||
      ((selection.kind === 'direction' || selection.kind === 'activate') &&
        selection.ground === undefined))
  ) {
    // Enemy casts retain the authored footprint and payload; persistence belongs to Ground intent.
    return { ...action, target: { ...action.target, kind: 'unit' }, groundArea: undefined } as T
  }
  if (!capable || (selection.kind !== 'tile' && !areaGround)) return action
  return {
    ...action,
    target: { ...action.target, kind: 'ground-tile', friendlyFire: 'enemies-only' },
    effects: action.effects.map((effect) =>
      effect.recipient === 'primary-unit' ? { ...effect, recipient: 'affected-units' } : effect,
    ),
  } as T
}
function elementalStatusId(effect: CombatEffectDefinition): string | null {
  return effect.type !== 'damage'
    ? null
    : effect.element === 'ice'
      ? 'frozen'
      : effect.element === 'water'
        ? 'wet'
        : effect.element === 'storm'
          ? 'conductive'
          : null
}

export function evaluateCombatAction(
  state: CombatEncounterState,
  action: CombatActionDefinition,
  selection: CombatTargetSelection,
  content: CombatContentCatalog,
  executionActorId?: string,
  returnAnchor?: GridPosition,
  returnAnchors?: CombatRewindAnchors,
): CombatActionEvaluation {
  ;({ state, action } = prepareCombatRuinCommand(state, action, content))
  action = captureAttackTagDamage(state, action, content, false, executionActorId)
  assertValidCombatEncounterState(state)
  validateCombatContentCatalog(content)
  assertValidCombatAccuracyStatusState(state, content)
  action = normalizeCombatGroundContacts(state, action)
  validateCombatActionDefinition(action, content)

  const issues: CombatActionIssue[] = []
  if (state.supportActionPolicyVersion === 1 && action.id === 'basic.guard')
    issues.push({
      code: 'source-disabled',
      message: 'Guard is retired from current Support Skills.',
    })
  const battle = state.tactical.battle
  const turn = battle.currentTurn
  const actorId =
    battle.lifecycle === 'active' && turn ? (executionActorId ?? turn.combatantId) : null

  if (!actorId || !turn) {
    issues.push({ code: 'battle-not-active', message: 'Combat action requires an active turn.' })
    return emptyEvaluation(action, actorId, issues)
  }

  if (action.cost.spendsAction && turn.actionState !== 'ready') {
    issues.push({
      code: 'action-already-spent',
      message: 'The actor has already spent its Action this turn.',
    })
  }

  if (combatSealBlocksNativeAction(state, actorId, action))
    issues.push({
      code: 'skill-sealed',
      message: 'Seal prevents activating this discipline skill category.',
    })
  const actor = getCombatant(battle, actorId)
  if (!executionActorId && combatEndureBlocksAction(state, actorId, action, content))
    issues.push({
      code: 'endure-active',
      message: 'Endure prevents using damage-dealing actions while active.',
    })
  if (action.effects.some((effect) => effect.type === 'reversal'))
    issues.push({
      code: 'requirement-not-met',
      message: 'Reversal requires paid captured Controlled preparation.',
    })
  const reversalIssue = combatReversalAttackIssue(state, actorId, action)
  if (reversalIssue) issues.push({ code: 'requirement-not-met', message: reversalIssue })
  if (action.cooldown) {
    const cooldown = readSkillCooldown(actor, action.cooldown)
    if (cooldown.active) {
      issues.push({
        code: 'cooldown-active',
        message: `That Skill is cooling down (${cooldown.ticksRemaining} owner-turn tick${cooldown.ticksRemaining === 1 ? '' : 's'} remain).`,
      })
    }
  }
  if ((action.cost.hp ?? 0) > Math.max(0, actor.hp - 1)) {
    issues.push({
      code: 'insufficient-hp',
      message: 'HP payment must leave the actor with at least 1 HP.',
    })
  }
  if (actor.mp < action.cost.mp) {
    issues.push({ code: 'insufficient-mp', message: 'The actor does not have enough MP.' })
  }

  action = elementalActionIntent(
    state,
    airborneAttackAction(state, action, content, actorId),
    selection,
    actorId,
  )
  action = { ...action, target: combatRangeTarget(state, actorId, action) }
  // Pure captured returns have already admitted their initial aim. Later release follows
  // those identities, even after they leave range or become hidden; landing legality stays live.
  const capturedReturns =
    returnAnchors && action.effects.every((effect) => effect.type === 'return-to-turn-start')
  const targeting = capturedReturns
    ? {
        primaryCombatantId:
          selection.kind === 'unit'
            ? selection.combatantId
            : selection.kind === 'self'
              ? actorId
              : null,
        primaryPosition:
          selection.kind === 'unit'
            ? getPlacement(state.tactical, selection.combatantId).position
            : getPlacement(state.tactical, actorId).position,
        selectedCombatantIds:
          selection.kind === 'unit'
            ? [selection.combatantId]
            : selection.kind === 'self'
              ? [actorId]
              : [],
        affectedCombatantIds: Object.keys(returnAnchors).filter(
          (id) => getCombatant(state.tactical.battle, id).hp > 0,
        ),
        affectedTiles: Object.keys(returnAnchors).map(
          (id) => getPlacement(state.tactical, id).position,
        ),
        issues: [],
      }
    : resolveCombatTargeting(
        state,
        actorId,
        // Current Copy/Dispel admit their own concealed recipients without granting Reveal to other packets.
        action.effects.some(
          (effect) =>
            effect.type === 'copy-statuses' &&
            effect.mode === 'amplify' &&
            effect.invisibleDonorPolicyVersion === 1,
        ) || combatDispelAdmitsInvisibleSelection(state, actorId, action, selection, content)
          ? { ...action.target, revealConcealedTargets: true }
          : action.target,
        selection,
        content,
      )
  issues.push(...targeting.issues)
  const target = { position: targeting.primaryPosition, combatantId: targeting.primaryCombatantId }
  if (
    action.effects.some(
      (effect, ordinal) =>
        (action.effectTimingModes?.[ordinal] ??
          combatEffectTimingMode(
            state.effectTimingPolicy,
            combatActionEffectTimingTag(state, effect, action.effectTimingTags?.[ordinal]),
          )) === 'controlled',
    )
  )
    issues.push({
      code: 'requirement-not-met',
      message:
        'Controlled timing requires a captured Manual action and its prime/release authority.',
    })
  collectRequirementIssues(state, actorId, target.combatantId, action.requirements, content, issues)
  collectActorEffectCapabilityIssues(
    state,
    actorId,
    action.effects.filter(
      (effect, ordinal) =>
        effect.recipient !== 'actor' ||
        action.effectEligibleRecipientIds?.[ordinal] === undefined ||
        action.effectEligibleRecipientIds[ordinal]!.includes(actorId),
    ),
    content,
    issues,
    returnAnchor,
    returnAnchors,
  )
  const affectedTiles = issues.length === 0 ? targeting.affectedTiles : []
  const affectedCombatantIds = issues.length === 0 ? targeting.affectedCombatantIds : []

  if (
    issues.length === 0 &&
    action.effects.some((effect) => effect.target !== undefined) &&
    (action.target.shape.kind !== 'single' ||
      action.effects.some((effect) => effect.target === 'all')) &&
    !action.groundContactPlan?.fields.length &&
    !action.effects.some(
      (effect, ordinal) =>
        effect.recipient === 'affected-tiles' ||
        combatEffectRecipientIds(
          state,
          actorId,
          target.combatantId,
          affectedCombatantIds,
          affectedTiles,
          effect,
          action.target,
          content,
        ).some(
          (id) =>
            action.effectEligibleRecipientIds?.[ordinal] === undefined ||
            action.effectEligibleRecipientIds[ordinal]!.includes(id),
        ),
    )
  ) {
    issues.push({
      code: 'effect-target-missing',
      message: 'No effect has an eligible recipient in the shared aim.',
    })
  }

  if (issues.length === 0) {
    collectSelfDamageIssues(
      action.effects,
      actorId,
      target.combatantId,
      affectedCombatantIds,
      issues,
      state,
      affectedTiles,
      action.target,
      content,
    )
  }

  if (issues.length === 0) {
    collectEffectRecipientIssues(
      action.effects,
      target.combatantId,
      affectedCombatantIds,
      issues,
      (state.groundEffectPolicyVersion === 1 && action.groundArea !== undefined) ||
        (state.modularSkillPolicyVersion === 1 &&
          (action.target.kind === 'ground-tile' || action.target.kind === 'empty-tile')) ||
        ((action.target.kind === 'ground-tile' || action.target.kind === 'empty-tile') &&
          action.effects.some(
            (effect) =>
              effect.type === 'create-terrain' ||
              ((action.target.geometryVersion !== 2 ||
                (state.elementalDamagePolicyVersion !== undefined &&
                  effect.type === 'damage' &&
                  effect.element === 'fire')) &&
                effect.type === 'damage' &&
                effect.element !== undefined),
          )),
    )
  }

  const copyOrdinal = action.effects.findIndex((effect) => effect.type === 'copy-statuses')
  const copyEffect = action.effects[copyOrdinal]
  if (issues.length === 0 && copyEffect?.type === 'copy-statuses' && target.combatantId) {
    if (
      target.combatantId === actorId ||
      (() => {
        if (copyOrdinal !== 0) return false
        const plan = planCombatStatusCopies(state, actorId, target.combatantId, copyEffect, content)
        const empty =
          plan.copies.length === 0 && !plan.poison && !plan.burn && plan.bleed.length === 0
        return empty && copyEffect.allowNoEligibleEffects !== true
      })()
    ) {
      issues.push({
        code: 'requirement-not-met',
        message: 'Status copying requires eligible active statuses on a different combatant.',
      })
    }
  }

  let projectedGroundAreas:
    readonly import('./combat-ground-visuals').PublicCombatGroundArea[] | undefined
  let projectedEffects: CombatEffectProjection[] = []
  let projectedTerrain: CombatTerrainProjection[] = []
  let projectedEvents: readonly CombatResolutionEvent[] = []
  if (issues.length === 0) {
    const projectionState =
      action.cost.mp > 0 || (action.cost.hp ?? 0) > 0
        ? withUpdatedCombatant(state, actorId, {
            ...actor,
            mp: actor.mp - action.cost.mp,
            hp: actor.hp - (action.cost.hp ?? 0),
          })
        : state
    try {
      const projection = resolveActionEffects(
        projectionState,
        actorId,
        target.combatantId,
        affectedCombatantIds,
        affectedTiles,
        action,
        content,
        undefined,
        undefined,
        false,
        undefined,
        undefined,
        {
          preview: true,
          returnAnchor,
          returnAnchors,
          displacementOrigin: selection.kind === 'tile' ? selection.position : undefined,
        },
      )
      projectedEffects = projection.projections
      projectedEvents = projection.events
      projectedTerrain = projection.terrain
      if (action.groundContactPlan) {
        let fieldState = projection.state
        const previousIds = new Set(fieldState.groundAreas?.map((area) => area.id) ?? [])
        for (const field of action.groundContactPlan.fields)
          fieldState = createCombatGroundArea(
            fieldState,
            actorId,
            field.action,
            affectedTiles,
            content,
            {
              displacementOrigin:
                selection.kind === 'tile'
                  ? selection.position
                  : getPlacement(state.tactical, actorId).position,
            },
          )
        projectedGroundAreas = projectPublicCombatGroundAreas(
          (fieldState.groundAreas ?? []).filter((area) => !previousIds.has(area.id)),
          state.tactical.battle.round,
          'active',
        )
        for (const unit of [...fieldState.tactical.battle.combatants]) {
          if (unit.hp <= 0 || fieldState.tactical.battle.lifecycle !== 'active') continue
          const contact = resolveGroundAtPosition(
            fieldState,
            unit.id,
            content,
            true,
            true,
            undefined,
            (projections) => {
              projectedEffects.push(...projections)
            },
          )
          fieldState = contact.state
          projectedEvents = [...projectedEvents, ...contact.events]
        }
      }
    } catch (error) {
      if (!(error instanceof CombatStatusCopyEligibilityError)) throw error
      issues.push({
        code: 'requirement-not-met',
        message: 'Status copying requires eligible active statuses on a different combatant.',
      })
    }
  }

  return {
    legal: issues.length === 0,
    actionId: action.id,
    actorId,
    primaryPosition: target.position ? { ...target.position } : null,
    primaryCombatantId: target.combatantId,
    selectedCombatantIds: targeting.selectedCombatantIds,
    affectedTiles,
    affectedCombatantIds,
    ...(projectedGroundAreas ? { projectedGroundAreas } : {}),
    projectedEffects,
    projectedTerrain,
    projectedEvents,
    mpCost: action.cost.mp,
    ...(action.cost.hp !== undefined ? { hpCost: action.cost.hp } : {}),
    spendsAction: action.cost.spendsAction,
    issues,
  }
}

export function shouldApplyCurrentBurnBacklash(
  state: CombatEncounterState,
  actorId: string,
  action: CombatActionDefinition,
): boolean {
  return (
    hasCurrentBurn(state, actorId) &&
    (action.sourceType === 'basic-attack' ||
      action.effects.some((effect) => effect.type === 'damage' && effect.amount > 0))
  )
}

export function currentBurnBacklashApplicationCount(
  state: CombatEncounterState,
  actorId: string,
): number {
  return state.effectStackingPolicyVersion === 1 ? currentBurnInstances(state, actorId).length : 1
}

export function applyCurrentBurnBacklash(
  state: CombatEncounterState,
  actorId: string,
  burnCount = currentBurnBacklashApplicationCount(state, actorId),
  percentageBasis?: { hostileDamage: number; basisPoints: number },
  content?: CombatContentCatalog,
): CombatResolutionTransition {
  assertNonNegativeSafeInteger(burnCount, 'Burn backlash application count')
  const actor = getCombatant(state.tactical.battle, actorId)
  if (actor.hp <= 0) return { state, events: [] }
  if (burnCount === 0) return { state, events: [] }
  let backlash = BigInt(CURRENT_BURN_BACKLASH_DAMAGE) * BigInt(burnCount)
  if (state.dotTriggerPolicyVersion !== undefined) {
    if (!percentageBasis || percentageBasis.hostileDamage <= 0) return { state, events: [] }
    assertNonNegativeSafeInteger(percentageBasis.hostileDamage, 'Burn backlash damage basis')
    assertNonNegativeSafeInteger(percentageBasis.basisPoints, 'Burn backlash percentage')
    if (percentageBasis.basisPoints > CURRENT_EFFECT_PERCENT_MAXIMUM_BASIS_POINTS)
      throw new RangeError(`Burn backlash percentage exceeds ${CURRENT_EFFECT_PERCENT_MAXIMUM}%.`)
    const claim = claimCombatTurnTrigger(state, actorId, 'burn.backlash')
    state = claim.state
    if (!claim.allowed) return { state, events: [] }
    backlash =
      (BigInt(percentageBasis.hostileDamage) * BigInt(percentageBasis.basisPoints)) / 10000n
    if (backlash === 0n) return { state, events: [] }
  }
  const backlashActionId =
    state.dotTriggerPolicyVersion !== undefined
      ? 'status.burn.backlash.current.v2'
      : 'status.burn.backlash.current.v1'
  const barrier = absorbIndirectDamageWithBarrier(
    state,
    actorId,
    actorId,
    backlashActionId,
    backlash,
  )
  const invocation = settleInvokedLoss(
    barrier.state,
    actor,
    'hp',
    actor.hp - barrier.remainingDamage,
    actorId,
  )
  state = invocation.state
  const hpAfter = invocation.unit.hp
  const damageEvent: CombatResolutionEvent = {
    event: 'damage_applied',
    actionId: backlashActionId,
    sourceCombatantId: actorId,
    targetCombatantId: actorId,
    amount: invocation.lossAmount,
    ...captureDamageOverkill(barrier.damageBeforeHpLimit, invocation.lossAmount),
    hpBefore: actor.hp,
    hpAfter,
    ...(state.dotTriggerPolicyVersion !== undefined
      ? { damageTrigger: 'burn-backlash' as const }
      : {}),
  }
  const defeated =
    hpAfter === 0 ? defeatCurrentCombatant(battleForEffectStacking(state), actorId) : null
  const after = defeated
    ? withBattle(state, defeated.state)
    : withUpdatedCombatant(state, actorId, invocation.unit)
  const shared = content
    ? settleIndirectSoulBindingDamage(after, barrier, actorId, backlashActionId, content)
    : { state: after, events: [] }
  return {
    state: shared.state,
    events: [
      ...barrier.events,
      damageEvent,
      ...invocation.events,
      ...(defeated?.events ?? []),
      ...shared.events,
    ],
  }
}

export function executeCombatAction(
  state: CombatEncounterState,
  action: CombatActionDefinition,
  selection: CombatTargetSelection,
  content: CombatContentCatalog,
  resolveCommittedReactions?: (
    transition: CombatResolutionTransition,
    settledEffectOrdinals: ReadonlySet<number>,
    copySourceStates: ReadonlyMap<number, CombatEncounterState>,
  ) => CombatResolutionTransition,
  missedCombatantIds?: ReadonlySet<string>,
  criticalEffectOrdinalsByTarget?: ReadonlyMap<string, ReadonlySet<number>>,
  resistedEffectOrdinalsByTarget?: CombatResistedEffectOrdinals,
  missedEffectOrdinalsByTarget?: CombatResistedEffectOrdinals,
  executionActorId?: string,
  committedExecution?: CommittedCombatExecution,
  nativeHooks?: CombatNativeExecutionHooks,
  returnAnchor?: GridPosition,
  returnAnchors?: CombatRewindAnchors,
  reversalReactionGuard?: Pick<CombatNativeExecutionHooks, 'getGuard' | 'setGuard'>,
): CombatResolutionTransition {
  ;({ state, action } = prepareCombatRuinCommand(state, action, content))
  action = captureAttackTagDamage(state, action, content, false, executionActorId)
  action = normalizeCombatGroundContacts(state, action)
  const evaluation = evaluateCombatAction(
    state,
    action,
    selection,
    content,
    executionActorId,
    returnAnchor,
    returnAnchors,
  )
  if (!evaluation.legal || !evaluation.actorId) {
    const issue = evaluation.issues[0]
    throw new Error(
      issue
        ? `Illegal combat action: ${issue.code}: ${issue.message}`
        : 'Illegal combat action without a validation reason.',
    )
  }

  action = elementalActionIntent(state, action, selection, evaluation.actorId)
  const actorId = evaluation.actorId
  action = { ...action, target: combatRangeTarget(state, actorId, action) }
  let nextState = state
  let events: CombatResolutionEvent[] = []

  if (action.cost.spendsAction) {
    const spent = spendAction(nextState.tactical.battle)
    nextState = withBattle(nextState, spent.state)
    events.push(...spent.events)
  }

  if ((action.cost.hp ?? 0) > 0) {
    const actor = getCombatant(nextState.tactical.battle, actorId)
    const amount = action.cost.hp!
    nextState = withUpdatedCombatant(nextState, actorId, { ...actor, hp: actor.hp - amount })
    events.push({ event: 'hp_spent', combatantId: actorId, amount, remaining: actor.hp - amount })
  }

  if (action.cost.mp > 0) {
    const actor = getCombatant(nextState.tactical.battle, actorId)
    nextState = withUpdatedCombatant(nextState, actorId, {
      ...actor,
      mp: actor.mp - action.cost.mp,
    })
    events.push({
      event: 'mp_spent',
      combatantId: actorId,
      amount: action.cost.mp,
      remaining: actor.mp - action.cost.mp,
    })
  }

  if (
    !committedExecution ||
    !committedCombatAttemptRecorded(committedExecution, state, actorId, action.id)
  )
    events.push({ event: 'combat_action_used', actionId: action.id, actorId })

  const settledEffectOrdinals = new Set<number>()
  const copySourceStates = new Map<number, CombatEncounterState>()
  const applied = resolveActionEffects(
    nextState,
    actorId,
    evaluation.primaryCombatantId,
    evaluation.affectedCombatantIds,
    evaluation.affectedTiles,
    action,
    content,
    missedCombatantIds,
    criticalEffectOrdinalsByTarget,
    false,
    resistedEffectOrdinalsByTarget,
    undefined,
    {
      displacementOrigin: selection.kind === 'tile' ? selection.position : undefined,
      missedEffectOrdinalsByTarget,
      nativeHooks,
      reversalReactionGuard,
      settledEffectOrdinals,
      copySourceStates,
      returnAnchor,
      returnAnchors,
    },
  )
  nextState = applied.state
  events.push(...applied.events)

  if (action.groundContactPlan) {
    for (const field of action.groundContactPlan.fields) {
      nextState = createCombatGroundArea(
        nextState,
        actorId,
        field.action,
        evaluation.affectedTiles,
        content,
        {
          displacementOrigin:
            selection.kind === 'tile'
              ? selection.position
              : getPlacement(state.tactical, actorId).position,
          sourceCommandVisibility: combatSourceCommandVisibility(state, actorId),
          abilityCommandFacts: nativeHooks?.commandFacts?.(action.id),
        },
      )
    }
    for (const unit of [...nextState.tactical.battle.combatants]) {
      if (unit.hp <= 0 || nextState.tactical.battle.lifecycle !== 'active') continue
      const contact = resolveGroundAtPosition(nextState, unit.id, content, false, true, nativeHooks)
      nextState = contact.state
      events.push(...contact.events)
    }
  } else {
    nextState = createCombatGroundArea(
      nextState,
      actorId,
      action,
      evaluation.affectedTiles,
      content,
      {
        displacementOrigin:
          selection.kind === 'tile'
            ? selection.position
            : getPlacement(state.tactical, actorId).position,
        sourceCommandVisibility: combatSourceCommandVisibility(state, actorId),
        abilityCommandFacts: nativeHooks?.commandFacts?.(action.id),
      },
    )
    const createdArea = nextState.groundAreas?.at(-1)
    if (
      createdArea &&
      createdArea.id !== state.groundAreas?.at(-1)?.id &&
      createdArea.activationRound <= nextState.tactical.battle.round
    ) {
      for (const id of evaluation.affectedCombatantIds) {
        const recipient = nextState.tactical.battle.combatants.find((unit) => unit.id === id)
        if (
          recipient &&
          !missedCombatantIds?.has(id) &&
          groundAreaAllowsCombatant(createdArea, recipient)
        )
          nextState = claimCombatTurnTrigger(nextState, id, `ground.entry.${createdArea.id}`).state
      }
    }
  }
  if (action.cooldown) {
    const cooldown = applySkillCooldown(
      getCombatant(nextState.tactical.battle, actorId),
      starlessCooldown(nextState, actorId, action.cooldown),
      { actionId: action.id, definitionVersion: action.version },
    )
    nextState = withUpdatedCombatant(nextState, actorId, cooldown.combatant)
    events.push(...cooldown.events)
  }

  const backlash = resolveCommittedCombatActionBacklash(
    state,
    nextState,
    actorId,
    action,
    applied.events,
    content,
    nativeHooks,
  )
  nextState = backlash.state
  events.push(...backlash.events)

  // Engine-owned reaction seam: committed effects first, terminal verdict last.
  // Omitted by historical four-argument callers; never populated by authored scripts.
  if (resolveCommittedReactions) {
    const reacted = resolveCommittedReactions(
      { state: nextState, events },
      settledEffectOrdinals,
      copySourceStates,
    )
    nextState = reacted.state
    events = [...reacted.events]
  }

  const completion = completeBattleIfResolved(nextState)
  nextState = completion.state
  events.push(...completion.events)

  nextState = synchronizeCombatInitiative(nextState)
  assertValidCombatEncounterState(nextState)
  return { state: nextState, events }
}

function resolveCommittedCombatActionBacklash(
  before: CombatEncounterState,
  state: CombatEncounterState,
  actorId: string,
  action: CombatActionDefinition,
  receipts: readonly CombatResolutionEvent[],
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  let nextState = state
  const events: CombatResolutionEvent[] = []
  if (shouldApplyCurrentBurnBacklash(before, actorId, action)) {
    const damageByTarget = collectCommittedHostileCommandDamage(before, receipts, {
      sourceCombatantId: actorId,
      actionId: action.id,
    })
    const hostileDamage = [...damageByTarget.values()].reduce((total, amount) => {
      const sum = total + amount
      if (!Number.isSafeInteger(sum)) throw new RangeError('Burn backlash damage basis overflow.')
      return sum
    }, 0)
    const backlash = observeCombatNativeMutation(
      nativeHooks,
      nextState,
      applyCurrentBurnBacklash(
        nextState,
        actorId,
        currentBurnBacklashApplicationCount(before, actorId),
        {
          hostileDamage,
          basisPoints:
            currentBurnInstance(before, actorId)?.backlashBasisPoints ??
            DEFAULT_BURN_BACKLASH_BASIS_POINTS,
        },
        content,
      ),
      { actionId: action.id, triggeringCombatantId: actorId, affectedCombatantIds: [actorId] },
    )
    nextState = backlash.state
    events.push(...backlash.events)
  }

  return { state: nextState, events }
}

/** Engine-issued interruption entry; no target, ground, payment, hit or new action-use. */
export function executeCommittedCombatActorEffects(
  state: CombatEncounterState,
  actorId: string,
  action: CombatActionDefinition,
  content: CombatContentCatalog,
  committedExecution: CommittedCombatExecution,
  resolveCommittedReactions: (
    transition: CombatResolutionTransition,
    settledEffectOrdinals: ReadonlySet<number>,
  ) => CombatResolutionTransition,
  nativeHooks?: CombatNativeExecutionHooks,
  returnAnchor?: GridPosition,
  returnAnchors?: CombatRewindAnchors,
): CombatResolutionTransition {
  committedCombatAttemptRecorded(committedExecution, state, actorId, action.id)
  const settledEffectOrdinals = new Set<number>()
  const applied = resolveActionEffects(
    state,
    actorId,
    null,
    [],
    [],
    action,
    content,
    undefined,
    undefined,
    false,
    undefined,
    undefined,
    { actorOnly: true, settledEffectOrdinals, nativeHooks, returnAnchor, returnAnchors },
  )
  const backlash = resolveCommittedCombatActionBacklash(
    state,
    applied.state,
    actorId,
    action,
    applied.events,
    content,
    nativeHooks,
  )
  const reacted = resolveCommittedReactions(
    { state: backlash.state, events: [...applied.events, ...backlash.events] },
    settledEffectOrdinals,
  )
  const completion = completeBattleIfResolved(reacted.state)
  const next = synchronizeCombatInitiative(completion.state)
  assertValidCombatEncounterState(next)
  return { state: next, events: [...reacted.events, ...completion.events] }
}

export function waitCurrentTurn(
  state: CombatEncounterState,
  content: CombatContentCatalog,
): CombatResolutionTransition {
  assertValidCombatEncounterState(state)
  validateCombatContentCatalog(content)
  assertValidCombatAccuracyStatusState(state, content)

  const turn = state.tactical.battle.currentTurn
  if (state.tactical.battle.lifecycle !== 'active' || !turn) {
    throw new Error('Wait requires an active combat turn.')
  }

  const actorId = turn.combatantId
  const ended = endCombatTurn(state, content)
  return {
    state: ended.state,
    events: [{ event: 'combatant_waited', combatantId: actorId }, ...ended.events],
  }
}

/** Encounter upkeep for a reaction knockout; the defeated actor receives no extra periodic tick. */
export function defeatCombatActionActor(
  state: CombatEncounterState,
  actorId: string,
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
  damageReceipt?: Extract<CombatResolutionEvent, { event: 'damage_applied' }>,
): CombatResolutionTransition {
  let defeated = defeatCurrentCombatant(battleForEffectStacking(state), actorId, [])
  const observedDefeat =
    damageReceipt && nativeHooks
      ? observeCombatNativeMutation(
          nativeHooks,
          state,
          { state: withBattle(state, defeated.state), events: [damageReceipt] },
          {
            actionId: damageReceipt.actionId,
            triggeringCombatantId: damageReceipt.sourceCombatantId,
            affectedCombatantIds: [actorId],
          },
        ).state
      : null
  const summonBoundary = preparePendingSummonsForRound(state, defeated.state.round)
  if (summonBoundary.state !== state)
    defeated = defeatCurrentCombatant(battleForEffectStacking(summonBoundary.state), actorId, [])
  const nativeDefeated = withBattle(summonBoundary.state, defeated.state)
  const boundary = applyCombatRoundBoundary(
    observedDefeat
      ? { ...nativeDefeated, abilityRuntime: observedDefeat.abilityRuntime }
      : nativeDefeated,
    state.tactical.battle.round,
    nativeHooks,
    content,
  )
  const events: CombatResolutionEvent[] = [
    ...defeated.events,
    ...summonBoundary.events,
    ...boundary.events,
  ]
  const settled = settleDynamicRoundSelection(boundary.state, state, events)
  const successorId = settled.tactical.battle.currentTurn?.combatantId
  const successor = successorId
    ? expireOwnerTurnStartStatuses(settled, successorId, content, nativeHooks)
    : { state: settled, events: [] }
  let next = successor.state
  const successorEvents = [...events, ...successor.events]
  if (successorId && next.tactical.battle.lifecycle === 'active') {
    if (next.dotTriggerPolicyVersion !== undefined || next.turnTriggerState || next.abilityRuntime)
      next = prepareCombatTurnTriggers(next)
    const turnBeforeGround = next.tactical.battle.turnNumber
    if (next.groundContactPolicyVersion === 1) {
      const contact = resolveGroundAtPosition(next, successorId, content, false, false, nativeHooks)
      next = contact.state
      successorEvents.push(...contact.events)
    }
    const groundPreparedSuccessor = next.tactical.battle.turnNumber !== turnBeforeGround
    const prepared = groundPreparedSuccessor ? undefined : nativeHooks?.prepareIncoming?.(next)
    if (prepared) {
      next = observeCombatNativeMutation(nativeHooks, next, prepared, {
        affectedCombatantIds: [successorId],
      }).state
      successorEvents.push(...prepared.events)
    }
    for (const event of events.filter(
      (event) =>
        !groundPreparedSuccessor &&
        (event.event === 'round_started' || event.event === 'turn_started'),
    ))
      next = observeCombatNativeMutation(
        nativeHooks,
        next,
        { state: next, events: [event] },
        { triggeringCombatantId: successorId, affectedCombatantIds: [successorId] },
      ).state
  }
  return { state: synchronizeCombatInitiative(next), events: successorEvents }
}

function battleForEffectStacking(state: CombatEncounterState): BattleState {
  return state.effectStackingPolicyVersion === 1
    ? { ...state.tactical.battle, effectStackingPolicyVersion: 1 }
    : state.tactical.battle
}

/** Environmental Fire survives a missed/empty unit payload until its captured activation. */
function hasCurrentFireTileEffect(
  state: CombatEncounterState,
  effect: CombatEffectDefinition,
  tiles: readonly GridPosition[],
): boolean {
  return (
    state.elementalDamagePolicyVersion !== undefined &&
    effect.type === 'damage' &&
    effect.element === 'fire' &&
    tiles.length > 0
  )
}

function applyCombatRoundBoundary(
  state: CombatEncounterState,
  previousRound: number,
  nativeHooks?: CombatNativeExecutionHooks,
  content?: CombatContentCatalog,
): CombatResolutionTransition {
  if (state.tactical.battle.round === previousRound) return { state, events: [] }
  let nextState = state
  const events: CombatResolutionEvent[] = []
  // Delayed statuses cover complete global rounds, independent of initiative.
  nextState = {
    ...nextState,
    statusState: nextState.statusState.map((row) => ({
      ...row,
      statuses: row.statuses.flatMap((status) => {
        if (status.durationScope !== 'rounds' || status.remainingRoundBoundaries === undefined)
          return [status]
        const remaining = status.remainingRoundBoundaries - 1
        if (remaining > 0)
          return [
            {
              ...status,
              remainingRoundBoundaries: remaining,
              remainingOwnerTurnEnds: remaining,
              remainingOwnerTurnStarts: remaining,
            },
          ]
        events.push({
          event: 'status_expired',
          combatantId: row.combatantId,
          statusId: status.statusId,
          ...(status.sourceScopedMark ? { sourceCombatantId: status.sourceCombatantId } : {}),
        })
        return []
      }),
    })),
  }
  nextState = applyObservedStatusBoundary(state, nextState.statusState, events, nativeHooks)
  if (content) {
    const released = releaseExpiredCombatEndure(
      state,
      { state: nextState, events },
      content,
      nativeHooks,
    )
    nextState = released.state
    events.splice(0, events.length, ...released.events)
  }
  const barriers = advanceBarrierLifetimes(nextState, { kind: 'round' })
  nextState = observeCombatNativeMutation(nativeHooks, nextState, barriers, {
    affectedCombatantIds: barriers.events.map((event) => event.targetCombatantId),
    prepaid: true,
  }).state
  events.push(...barriers.events)
  const expiredTerrain = expireTerrainOverlays(nextState)
  nextState = expiredTerrain.state
  events.push(...expiredTerrain.events)
  const originalPending = nextState.pendingEffects ?? []
  const ready = originalPending.filter(
    (effect) =>
      !isPercentageDotEffect(effect.effect) &&
      effect.activationRound <= nextState.tactical.battle.round,
  )
  if (nextState.pendingEffects)
    nextState = pruneCombatAbilityActionHistory({
      ...nextState,
      pendingEffects: nextState.pendingEffects.filter(
        (effect) =>
          isPercentageDotEffect(effect.effect) ||
          effect.percentageDotCommandId !== undefined ||
          effect.activationRound > nextState.tactical.battle.round,
      ),
    })
  const activationGroups: PendingCombatEffect[][] = []
  const packetGroups = new Map<string, PendingCombatEffect[]>()
  for (const pending of ready) {
    if (pending.skillPacketCommandId === undefined) {
      activationGroups.push([pending])
      continue
    }
    const key = `${pending.skillPacketCommandId}:${pending.activationRound}`
    const group = packetGroups.get(key)
    if (group) group.push(pending)
    else {
      const rows = [pending]
      packetGroups.set(key, rows)
      activationGroups.push(rows)
    }
  }
  // Only an actual Reversal defeat interrupts a captured attack. A dead source by
  // itself retains the historical rules for its unrelated already committed casts.
  const reversalStoppedCommands = new Set<string>()
  const reversalInterceptedDamage = new Map<string, Map<string, number>>()
  const pendingCommandKey = (pending: PendingCombatEffect) =>
    pending.skillPacketCommandId === undefined
      ? pending.reversalAttackCommandId === undefined
        ? undefined
        : JSON.stringify(['reversal', pending.reversalAttackCommandId, pending.actorId])
      : JSON.stringify(['packet', pending.skillPacketCommandId, pending.actorId])
  for (const activationGroup of activationGroups) {
    const activationHooks: CombatNativeExecutionHooks | undefined = nativeHooks
      ? {
          ...nativeHooks,
          observeMutation: (before, transition, facts) => {
            const pending = activationGroup.find((pending) => pending.actionId === facts.actionId)
            return nativeHooks.observeMutation(before, transition, {
              ...facts,
              rootActionId: activationGroup[0]?.abilityCommandFacts?.rootActionId,
              ...pending?.abilityCommandFacts,
              prepaid: true,
            })
          },
        }
      : undefined
    const aggregateEvents: CombatResolutionEvent[] = []
    const elementalApplications: ElementalApplications = new Map()
    for (const pending of activationGroup) {
      const pendingKey = pendingCommandKey(pending)
      if (pendingKey && reversalStoppedCommands.has(pendingKey)) continue
      const interceptedDamage = pendingKey
        ? (reversalInterceptedDamage.get(pendingKey) ?? new Map<string, number>())
        : new Map<string, number>()
      if (pendingKey) reversalInterceptedDamage.set(pendingKey, interceptedDamage)
      const reversalInterruptedHit = new Map(
        Object.entries(pending.reversalBoundDamageOrdinalsByRecipient ?? {}).map(([id, damage]) => [
          id,
          interceptedDamage.get(id) === damage,
        ]),
      )
      const pendingHooks: CombatNativeExecutionHooks | undefined = activationHooks
        ? {
            ...activationHooks,
            observeMutation: (before, transition, facts) =>
              activationHooks.observeMutation(before, transition, {
                ...facts,
                ...(facts.actionId === pending.actionId ? pending.abilityCommandFacts : {}),
                prepaid: true,
              }),
          }
        : undefined
      const action: CombatActionDefinition = {
        id: pending.actionId,
        version: 1,
        sourceType: 'test',
        tags: pending.attackFamily ? [pending.attackFamily] : [],
        cost: { spendsAction: false, mp: 0 },
        requirements: [],
        ...(pending.groundTargetedRecipientIds !== undefined
          ? { groundTargetedRecipientIds: pending.groundTargetedRecipientIds }
          : {}),
        target: {
          kind: pending.groundTargeted ? 'ground-tile' : 'unit',
          teamPolicy: 'any',
          shape: { kind: 'single' },
          minimumRange: 0,
          maximumRange: 0,
          requiresLineOfSight: false,
          maximumElevationDifference: null,
          friendlyFire: 'all-units',
        },
        effectOrigins: [pending.effectOrigin],
        ...(pending.commandDamageBonuses
          ? { commandDamageBonuses: pending.commandDamageBonuses }
          : {}),
        effectTimingTags: [pending.timingTag, pending.elementalApplication?.timingTag],
        effects: [
          pending.effect,
          ...(pending.elementalApplication ? [pending.elementalApplication.effect] : []),
        ],
      }
      const evaded = new Set<string>()
      for (const id of pending.recipientIds) {
        if (
          (nextState.elementalDamagePolicyVersion === 2 &&
            pending.effect.recipient === 'actor' &&
            isCleanseChilledEffect(pending.effect)) ||
          !airborneGroundMiss(nextState, action, id, pending.content)
        )
          continue
        evaded.add(id)
        const miss = rollCombatSkillAccuracyForTarget(
          nextState,
          action,
          pending.actorId,
          id,
          pending.content,
        )
        nextState = miss.state
        if (miss.event)
          events.push({
            ...miss.event,
            effectActivationRound: nextState.tactical.battle.round,
            ...(pending.sourceCommandVisibility
              ? { sourceCommandVisibility: pending.sourceCommandVisibility }
              : {}),
          })
      }
      const recipients = pending.recipientIds.filter(
        (id) => !evaded.has(id) && getCombatant(nextState.tactical.battle, id).hp > 0,
      )
      if (
        pending.effect.type !== 'create-terrain' &&
        ((!recipients.length &&
          !hasCurrentFireTileEffect(nextState, pending.effect, pending.affectedTiles)) ||
          (pending.percentageDotCommandId !== undefined &&
            getCombatant(nextState.tactical.battle, pending.actorId).hp <= 0))
      ) {
        if (pending.percentageDotCommandId !== undefined) {
          nextState = recordPercentageDotCommandDamage(
            nextState,
            pending.percentageDotCommandId,
            [],
            [pending.percentageDotDamageEffectOrdinal!],
          )
          nextState = pruneCombatAbilityActionHistory({
            ...nextState,
            pendingEffects: nextState.pendingEffects?.filter((row) => row !== pending),
          })
        }
        continue
      }
      if (pending.effect.type === 'return-to-turn-start' && !pending.returnAnchors) {
        const destination = pending.returnAnchor ?? pending.turnOrigin?.position
        const tile =
          destination && nextState.tactical.tiles.find((t) => samePosition(t.position, destination))
        const occupant = destination ? getLivingOccupantId(nextState.tactical, destination) : null
        const reason = !tile
          ? ('impassable' as const)
          : isAnchoredCombatSummon(nextState, pending.actorId) ||
              getStatusRow(nextState, pending.actorId).statuses.some(
                (status) =>
                  getStatusDefinition(pending.content, status.statusId, status.statusVersion)
                    .movement?.blocked,
              )
            ? ('rooted' as const)
            : occupant !== null && occupant !== pending.actorId
              ? ('occupied' as const)
              : movementTraversalCostAt(nextState.tactical, pending.actorId, destination!) === null
                ? ('impassable' as const)
                : !canRewindIntoTile(nextState, pending.actorId, destination!, pending.content)
                  ? ('elevation' as const)
                  : null
        if (reason) {
          if (pending.effect.anchorMode === 'cast-position')
            events.push({
              event: 'combatant_rewind_blocked',
              actionId: pending.actionId,
              combatantId: pending.actorId,
              reason,
              ...(pending.sourceCommandVisibility
                ? { sourceCommandVisibility: pending.sourceCommandVisibility }
                : {}),
            })
          continue
        }
      }
      const policy = nextState.effectTimingPolicy
      const sourceBefore = pending.copySource
        ? captureStatusCopySource(nextState, pending.copySource.combatantId)
        : null
      const resolutionState = pending.copySource
        ? withStatusCopySource(nextState, pending.copySource)
        : nextState
      const applied = resolveActionEffects(
        { ...resolutionState, ...(pending.turnOrigin ? { turnOrigin: pending.turnOrigin } : {}) },
        pending.actorId,
        recipients[0] ?? null,
        recipients,
        pending.affectedTiles,
        action,
        pending.content,
        undefined,
        new Map((pending.criticalRecipientIds ?? []).map((id) => [id, new Set([0])])),
        true,
        new Map((pending.elementalResistedRecipientIds ?? []).map((id) => [id, new Set([0])])),
        pending.percentageDotCommandId !== undefined
          ? {
              commandId: pending.percentageDotCommandId,
              damageEffectOrdinal: pending.percentageDotDamageEffectOrdinal!,
            }
          : undefined,
        {
          nativeHooks: pendingHooks,
          reversalInterruptedHit,
          summonDamageCommandId: pending.summonDamageCommandId,
          elementalApplications,
          capturedElementalApplications: pending.elementalApplicationsByRecipient,
          skillDamage: pending.skillDamage,
          returnAnchor: pending.returnAnchor,
          returnAnchors: pending.returnAnchors,
          statusDurationScope: pending.statusDurationScope,
          ...(pending.copyEffectOrdinal !== undefined && !pending.copySource
            ? { deferredStatusCopy: true as const }
            : {}),
          sourceCommandVisibility: pending.sourceCommandVisibility,
          percentageRecoveryByRecipient: pending.percentageRecoveryByRecipient,
          allDisplacement: pending.allDisplacement,
        },
      )
      const interceptedRecipients = new Set(
        applied.events.flatMap((event) =>
          event.event === 'reversal_triggered' &&
          event.attackerCombatantId === pending.actorId &&
          event.incomingActionId === pending.actionId
            ? [event.combatantId]
            : [],
        ),
      )
      if (pending.reversalDamageOrdinal !== undefined)
        for (const id of interceptedRecipients)
          interceptedDamage.set(id, pending.reversalDamageOrdinal)
      if (pendingKey && interceptedRecipients.size && applied.state.pendingEffects?.length) {
        // Remove only still-pending add-ons owned by this exact authored Damage.
        const suppressed = new Map<CombatEffectDefinition, Set<string>>()
        for (const row of originalPending) {
          if (pendingCommandKey(row) !== pendingKey) continue
          const ids = row.recipientIds.filter(
            (id) =>
              id !== row.actorId &&
              interceptedRecipients.has(id) &&
              pending.reversalDamageOrdinal !== undefined &&
              row.reversalBoundDamageOrdinalsByRecipient?.[id] === pending.reversalDamageOrdinal,
          )
          if (ids.length) suppressed.set(row.effect, new Set(ids))
        }
        applied.state = pruneCombatAbilityActionHistory({
          ...applied.state,
          pendingEffects: applied.state.pendingEffects.flatMap((row) => {
            const excluded = suppressed.get(row.effect)
            if (!excluded) return [row]
            const recipientIds = row.recipientIds.filter((id) => !excluded.has(id))
            if (!recipientIds.length) return []
            return [
              {
                ...row,
                recipientIds,
                ...(row.reversalBoundDamageOrdinalsByRecipient === undefined
                  ? {}
                  : {
                      reversalBoundDamageOrdinalsByRecipient: Object.fromEntries(
                        Object.entries(row.reversalBoundDamageOrdinalsByRecipient).filter(([id]) =>
                          recipientIds.includes(id),
                        ),
                      ),
                    }),
                ...(row.groundTargetedRecipientIds === undefined
                  ? {}
                  : {
                      groundTargetedRecipientIds: row.groundTargetedRecipientIds.filter((id) =>
                        recipientIds.includes(id),
                      ),
                    }),
                ...(row.criticalRecipientIds === undefined
                  ? {}
                  : {
                      criticalRecipientIds: row.criticalRecipientIds.filter((id) =>
                        recipientIds.includes(id),
                      ),
                    }),
                ...(row.elementalResistedRecipientIds === undefined
                  ? {}
                  : {
                      elementalResistedRecipientIds: row.elementalResistedRecipientIds.filter(
                        (id) => recipientIds.includes(id),
                      ),
                    }),
                ...(row.elementalApplicationsByRecipient === undefined
                  ? {}
                  : {
                      elementalApplicationsByRecipient: Object.fromEntries(
                        Object.entries(row.elementalApplicationsByRecipient).filter(([id]) =>
                          recipientIds.includes(id),
                        ),
                      ),
                    }),
                ...(row.percentageRecoveryByRecipient === undefined
                  ? {}
                  : {
                      percentageRecoveryByRecipient: Object.fromEntries(
                        Object.entries(row.percentageRecoveryByRecipient).filter(([id]) =>
                          recipientIds.includes(id),
                        ),
                      ),
                    }),
              },
            ]
          }),
        })
      }
      if (
        pendingKey &&
        getCombatant(resolutionState.tactical.battle, pending.actorId).hp > 0 &&
        getCombatant(applied.state.tactical.battle, pending.actorId).hp <= 0 &&
        applied.events.some(
          (event) =>
            event.event === 'reversal_triggered' &&
            event.attackerCombatantId === pending.actorId &&
            event.returnedDamage > 0,
        )
      ) {
        reversalStoppedCommands.add(pendingKey)
        // Future activation rounds of this same attack must not resume after the
        // source's defeat. Preserve other casts even when their Skill ID matches.
        applied.state = pruneCombatAbilityActionHistory({
          ...applied.state,
          pendingEffects: applied.state.pendingEffects?.filter(
            (row) => pendingCommandKey(row) !== pendingKey,
          ),
        })
      }
      const filtered = filterBlockedCovertApplication({
        before: resolutionState,
        after: applied.state,
        events: applied.events,
      })
      const copied =
        pending.copyProvenance && pending.effect.type === 'copy-statuses' && recipients[0]
          ? attachCombatStatusCopyProvenance(
              resolutionState,
              filtered.state,
              pending.actorId,
              recipients[0],
              pending.effect,
              pending.content,
              {
                provenance: pending.copyProvenance,
                triggerGuard: createCombatTriggerGuard({
                  triggerChainId: pending.copyProvenance.triggerChainId,
                }),
              },
              pending.copyEffectOrdinal ?? 0,
            )
          : filtered.state
      const lineaged =
        pending.crownStatusSource && pending.effect.type === 'apply-status'
          ? attachCrownStatusReceipts(copied, filtered.events as CombatResolutionEvent[], {
              ...pending.crownStatusSource,
              actionId: pending.actionId,
              statusId: pending.effect.statusId,
              plannedRecipients: recipients,
            })
          : copied
      const command = { sourceCombatantId: pending.actorId, actionId: pending.actionId }
      const directState =
        pending.percentageDotCommandId !== undefined
          ? pruneCombatAbilityActionHistory({
              ...lineaged,
              pendingEffects: lineaged.pendingEffects?.filter((row) => row !== pending),
            })
          : lineaged
      const resolved =
        pending.skillPacketCommandId !== undefined
          ? { state: directState, events: filtered.events as CombatResolutionEvent[] }
          : (() => {
              const recovered = applyCommittedAbsorbRecovery(
                directState,
                filtered.events as CombatResolutionEvent[],
                pending.content,
                command,
                pendingHooks,
              )
              const reflected = applyCommittedReflect(
                recovered.state,
                filtered.events as CombatResolutionEvent[],
                pending.content,
                command,
                nativeHooks?.getGuard(),
                true,
                pendingHooks,
              )
              if (reflected.triggerGuard) nativeHooks?.setGuard(reflected.triggerGuard)
              return { state: reflected.state, events: [...recovered.events, ...reflected.events] }
            })()
      aggregateEvents.push(...(filtered.events as CombatResolutionEvent[]))
      nextState = {
        ...(sourceBefore ? withStatusCopySource(resolved.state, sourceBefore) : resolved.state),
        effectTimingPolicy: policy,
        turnOrigin: nextState.turnOrigin,
      }
      const appliedStatuses = resolved.events.filter((event) => event.event === 'status_applied')
      nextState = {
        ...nextState,
        statusState: nextState.statusState.map((row) => ({
          ...row,
          statuses: row.statuses.map((status) =>
            status.statusId !== 'suppress' &&
            status.remainingOwnerTurnEnds !== undefined &&
            pending.statusDurationScope === 'rounds' &&
            (!status.durationScope || status.durationScope === 'rounds') &&
            appliedStatuses.some(
              (event) =>
                event.targetCombatantId === row.combatantId &&
                event.statusId === status.statusId &&
                (!status.sourceScopedMark || event.sourceCombatantId === status.sourceCombatantId),
            )
              ? {
                  ...status,
                  durationScope: 'rounds' as const,
                  remainingRoundBoundaries: status.remainingOwnerTurnEnds,
                }
              : status,
          ),
        })),
      }
      events.push(
        ...resolved.events.map((event) => ({
          ...event,
          ...(event.event === 'status_applied' &&
          event.statusId !== 'suppress' &&
          pending.statusDurationScope === 'rounds'
            ? { expiryBoundary: 'round-end' as const }
            : {}),
          effectActivationRound: state.tactical.battle.round,
          ...(pending.sourceCommandVisibility
            ? { sourceCommandVisibility: pending.sourceCommandVisibility }
            : {}),
        })),
      )
    }
    const elementalSettled = settleElementalApplications(nextState, elementalApplications, {
      nativeHooks: activationHooks,
    })
    nextState = elementalSettled.state
    events.push(...elementalSettled.events)
    aggregateEvents.push(...elementalSettled.events)
    const first = activationGroup[0]!
    if (first.skillPacketCommandId !== undefined) {
      const settledCommand = settlePercentageDotApplications(
        nextState,
        first.skillPacketCommandId,
        activationHooks,
      )
      nextState = settledCommand.state
      events.push(...settledCommand.events)
      const command = { sourceCombatantId: first.actorId, actionId: first.actionId }
      const recovered = applyCommittedAbsorbRecovery(
        nextState,
        aggregateEvents,
        first.content,
        command,
        activationHooks,
      )
      const reflected = applyCommittedReflect(
        recovered.state,
        aggregateEvents,
        first.content,
        command,
        nativeHooks?.getGuard() ??
          createCombatTriggerGuard({
            triggerChainId: JSON.stringify([
              'pending-packet',
              nextState.tactical.battle.battleId,
              first.skillPacketCommandId,
              first.activationRound,
            ]),
          }),
        true,
        activationHooks,
      )
      nativeHooks?.setGuard(reflected.triggerGuard)
      nextState = reflected.state
      events.push(
        ...[...recovered.events.slice(aggregateEvents.length), ...reflected.events].map(
          (event) => ({
            ...event,
            effectActivationRound: state.tactical.battle.round,
            ...(first.sourceCommandVisibility
              ? { sourceCommandVisibility: first.sourceCommandVisibility }
              : {}),
          }),
        ),
      )
    }
    if (nativeHooks?.settleOutcomes) {
      const children = nativeHooks.settleOutcomes({ state: nextState, events: [] })
      nextState = children.state
      events.push(...children.events)
    }
  }
  const settled = settlePercentageDotApplications(nextState, undefined, nativeHooks)
  nextState = settled.state
  events.push(...settled.events)
  if (content && nextState.groundContactPolicyVersion === 1) {
    const newlyActive = (nextState.groundAreas ?? []).some(
      (area) =>
        area.contactPolicyVersion === 1 &&
        area.activationRound > previousRound &&
        area.activationRound <= nextState.tactical.battle.round,
    )
    if (newlyActive)
      for (const unit of [...nextState.tactical.battle.combatants]) {
        if (unit.hp <= 0 || nextState.tactical.battle.lifecycle !== 'active') continue
        const contact = resolveGroundAtPosition(
          nextState,
          unit.id,
          content,
          false,
          false,
          nativeHooks,
        )
        nextState = contact.state
        events.push(...contact.events)
      }
  }
  return { state: nextState, events }
}

/** Round activation and expiry settle before choosing the next round's first actor. */
function settleDynamicRoundSelection(
  nextState: CombatEncounterState,
  previous: CombatEncounterState,
  events: CombatResolutionEvent[],
): CombatEncounterState {
  if (
    previous.dynamicInitiativePolicyVersion !== 1 ||
    nextState.tactical.battle.round <= previous.tactical.battle.round
  )
    return nextState
  nextState = synchronizeCombatInitiative(nextState)
  nextState = withBattle(
    nextState,
    selectDynamicRoundFirstActor(
      nextState.tactical.battle,
      previous.tactical.battle.turnNumber + 1,
    ),
  )
  const first = nextState.tactical.battle.currentTurn
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index]!
    if (event.event === 'turn_started') events.splice(index, 1)
    else if (
      event.event === 'turn_ended' &&
      event.turnNumber !== previous.tactical.battle.turnNumber
    )
      events.splice(index, 1)
  }
  if (first)
    events.push({
      event: 'turn_started',
      round: nextState.tactical.battle.round,
      turnNumber: nextState.tactical.battle.turnNumber,
      combatantId: first.combatantId,
    })
  return nextState
}

export function endCombatTurn(
  state: CombatEncounterState,
  content: CombatContentCatalog,
  outgoingDefeatedAtTurnEnd = false,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  assertValidCombatEncounterStateForTurnEnd(state, outgoingDefeatedAtTurnEnd)
  validateCombatContentCatalog(content)
  assertValidCombatAccuracyStatusState(state, content)

  if (state.tactical.battle.lifecycle !== 'active') {
    throw new Error('End Turn requires an active battle.')
  }

  if (state.dotTriggerPolicyVersion !== undefined || state.turnTriggerState || state.abilityRuntime)
    state = prepareCombatTurnTriggers(state)
  state = synchronizeCombatInitiative(state)
  const outgoingId = state.tactical.battle.currentTurn!.combatantId
  const outgoing = getCombatant(state.tactical.battle, outgoingId)
  let outgoingBarrier =
    state.modularSkillPolicyVersion === 1 ? currentBarrierAmount(state, outgoingId) : 0
  const linked = starlessBoundPartner(state, outgoingId) !== null
  const guarded = !!state.invokedEffects?.[outgoingId]?.length
  let forecastState = state
  let forecastUnit = outgoing
  const hpAfterTickDamage = (hp: number, damage: number, sourceId?: string) => {
    if (hp <= 0) return 0
    if (sourceId) damage = invokedSovereignDamage(forecastState, sourceId, damage)
    if (linked) damage -= Math.floor(damage / 2)
    const absorbed = Math.min(outgoingBarrier, damage)
    outgoingBarrier -= absorbed
    if (guarded) {
      const tick = settleInvokedLoss(
        forecastState,
        { ...forecastUnit, hp },
        'hp',
        hp - (damage - absorbed),
        sourceId ?? outgoingId,
      )
      forecastState = tick.state
      forecastUnit = tick.unit
      return tick.unit.hp
    }
    return Math.max(0, hp - (damage - absorbed))
  }
  // Predict the existing deterministic ticks for selection only. They are committed below.
  // A last actor moved to first by tempo must not receive a turn after a lethal tick.
  const legacyOutgoingHpAfterTicks = getStatusRow(state, outgoingId).statuses.reduce(
    (hp, status) => {
      const periodic = getStatusDefinition(content, status.statusId, status.statusVersion).endOfTurn
      if (!periodic || hp <= 0) return hp
      const amount = periodic.amount * status.stacks
      return periodic.type === 'damage'
        ? hpAfterTickDamage(hp, amount, status.sourceCombatantId)
        : Math.min(outgoing.maxHp, hp + incomingHealingAmount(state, outgoingId, amount, content))
    },
    outgoing.hp,
  )
  const bleedEndTurn = advanceCurrentBleedEndTurn(state, outgoingId)
  const burnEndTurn = advanceCurrentBurnEndTurn(state, outgoingId)
  const outgoingHpAfterTicks =
    guarded || !!state.invokedEffects
      ? [
          ...currentPoisonEndTurnInstances(state, outgoingId).map((row) => ({
            source: row.sourceCombatantId,
            amount: currentPoisonTickDamage(row),
          })),
          ...bleedEndTurn.stacks.map((row) => ({
            source: row.sourceCombatantId,
            amount: currentBleedTickDamage(row),
          })),
          ...burnEndTurn.ticks.map(({ instance, damage }) => ({
            source: instance.sourceCombatantId,
            amount: damage,
          })),
        ].reduce(
          (hp, row) => hpAfterTickDamage(hp, row.amount, row.source),
          legacyOutgoingHpAfterTicks,
        )
      : linked
        ? [
            ...currentPoisonEndTurnInstances(state, outgoingId).map(currentPoisonTickDamage),
            ...bleedEndTurn.stacks.map(currentBleedTickDamage),
            ...burnEndTurn.ticks.map((tick) => tick.damage),
          ].reduce((hp, amount) => hpAfterTickDamage(hp, amount), legacyOutgoingHpAfterTicks)
        : hpAfterTickDamage(
            legacyOutgoingHpAfterTicks,
            currentPoisonEndTurnDamage(state, outgoingId) +
              bleedEndTurn.stacks.reduce((sum, row) => sum + currentBleedTickDamage(row), 0) +
              burnEndTurn.damage,
          )
  const demise = invokedAbsoluteDemiseDue(state, outgoingId, state.tactical.battle.turnNumber)
  const invokedLoss = invokedTurnEndLoss(state, outgoing, 'hp', state.tactical.battle.turnNumber)
  const hpAfterInvokedLoss = invokedLoss.reduce((hp, effect) => {
    if (hp <= 0) return 0
    const tick = settleInvokedLoss(
      forecastState,
      { ...forecastUnit, hp },
      'hp',
      hp - effect.amount,
      effect.sourceId,
    )
    forecastState = tick.state
    forecastUnit = tick.unit
    return tick.unit.hp
  }, outgoingHpAfterTicks)
  const wouldLeaveCurrent = demise || hpAfterInvokedLoss === 0
  let ended = endTurn(
    battleForEffectStacking(state),
    [],
    outgoingDefeatedAtTurnEnd || wouldLeaveCurrent,
  )
  const summonBoundary = preparePendingSummonsForRound(state, ended.state.round)
  if (summonBoundary.state !== state)
    ended = endTurn(
      battleForEffectStacking(summonBoundary.state),
      [],
      outgoingDefeatedAtTurnEnd || wouldLeaveCurrent,
    )
  let nextState = withBattle(summonBoundary.state, ended.state)
  const events: CombatResolutionEvent[] = [...ended.events, ...summonBoundary.events]
  // Resolve the outgoing unit's periodic effects after advancing initiative. This permits
  // lethal ticks without ever persisting a defeated combatant as the current actor.
  const periodic = resolveEndOfTurnStatuses(nextState, outgoingId, content, nativeHooks)
  nextState = periodic.state
  events.push(...periodic.events)
  const currentDots = resolveCurrentEndOfTurnDots(nextState, outgoingId, content, nativeHooks)
  nextState = currentDots.state
  events.push(...currentDots.events)
  const recovery = resolveEndOfTurnRecovery(nextState, outgoingId, content, nativeHooks)
  nextState = recovery.state
  events.push(...recovery.events)
  const manifestation = resolveInvokedTurnEnd(
    nextState,
    outgoingId,
    state.tactical.battle.turnNumber,
  )
  nextState = manifestation.state
  events.push(...manifestation.events)
  const reversalExpiry = endCombatReversalOwnerTurn(
    nextState,
    outgoingId,
    state.tactical.battle.turnNumber,
  )
  nextState = reversalExpiry.state
  events.push(...reversalExpiry.events)
  const roundBeforeOwnerExpiry = nextState.tactical.battle.round
  const ownerExpiry = expireOwnerTurnEndStatuses(nextState, outgoingId, content, nativeHooks)
  nextState = finishStarlessOwnerTurn(ownerExpiry.state, outgoingId, state.tactical.battle.round)
  events.push(...ownerExpiry.events)
  nextState = finishIncarnationOwnerTurn(nextState, outgoing, state.tactical.battle.turnNumber)
  const expirySettledNewRound = nextState.tactical.battle.round !== roundBeforeOwnerExpiry
  const barriers = advanceBarrierLifetimes(nextState, {
    kind: 'owner-turn',
    combatantId: outgoingId,
  })
  nextState = observeCombatNativeMutation(nativeHooks, nextState, barriers, {
    affectedCombatantIds: [outgoingId],
    prepaid: true,
  }).state
  events.push(...barriers.events)
  const outgoingReceipt = ended.events.find((event) => event.event === 'turn_ended')
  if (outgoingReceipt)
    nextState = observeCombatNativeMutation(
      nativeHooks,
      nextState,
      { state: nextState, events: [outgoingReceipt] },
      { triggeringCombatantId: outgoingId, affectedCombatantIds: [outgoingId] },
    ).state
  const boundary = applyCombatRoundBoundary(
    nextState,
    expirySettledNewRound ? nextState.tactical.battle.round : state.tactical.battle.round,
    nativeHooks,
    content,
  )
  nextState = boundary.state
  events.push(...boundary.events)
  nextState = settleDynamicRoundSelection(nextState, state, events)
  // Rates were captured at each tick. Settle after boundary upkeep so a Counter knockout
  // can prepare its successor once through the existing defeat transition.
  const expiryPreparedSuccessor =
    events.some(
      (event) => event.event === 'damage_applied' && event.actionId === 'status.endure.release',
    ) && nextState.tactical.battle.turnNumber !== ended.state.turnNumber
  const turnBeforeCounter = nextState.tactical.battle.turnNumber
  const returned = applyPeriodicCounterReturns(
    nextState,
    [...periodic.events, ...currentDots.events],
    content,
    nativeHooks,
  )
  nextState = returned.state
  events.push(...returned.events)
  const counterPreparedSuccessor = nextState.tactical.battle.turnNumber !== turnBeforeCounter
  if (nativeHooks?.settleOutcomes) {
    const settled = nativeHooks.settleOutcomes({ state: nextState, events: [] })
    nextState = settled.state
    events.push(...settled.events)
  }
  const completed = completeBattleIfResolved(nextState)
  nextState = completed.state
  events.push(...completed.events)
  const roundReceipt = events.find((event) => event.event === 'round_started')
  if (roundReceipt && nextState.tactical.battle.lifecycle === 'active')
    nextState = observeCombatNativeMutation(
      nativeHooks,
      nextState,
      { state: nextState, events: [roundReceipt] },
      { affectedCombatantIds: [] },
    ).state
  const nextActorId = nextState.tactical.battle.currentTurn?.combatantId
  let groundPreparedSuccessor =
    nextState.tactical.battle.turnNumber !== ended.state.turnNumber &&
    events.some((event) => event.event === 'damage_applied' && event.groundAreaId !== undefined)

  if (
    nextActorId &&
    !counterPreparedSuccessor &&
    !expiryPreparedSuccessor &&
    !groundPreparedSuccessor
  ) {
    if (
      nextState.dotTriggerPolicyVersion !== undefined ||
      nextState.turnTriggerState ||
      nextState.abilityRuntime
    )
      nextState = prepareCombatTurnTriggers(nextState)
    const expiration = expireOwnerTurnStartStatuses(nextState, nextActorId, content, nativeHooks)
    nextState = expiration.state
    events.push(...expiration.events)
    const turnBeforeGround = nextState.tactical.battle.turnNumber
    if (
      nextState.groundContactPolicyVersion === 1 &&
      nextState.tactical.battle.lifecycle === 'active'
    ) {
      const contact = resolveGroundAtPosition(
        nextState,
        nextActorId,
        content,
        false,
        false,
        nativeHooks,
      )
      nextState = contact.state
      events.push(...contact.events)
    }
    groundPreparedSuccessor ||= nextState.tactical.battle.turnNumber !== turnBeforeGround
    const prepared = groundPreparedSuccessor ? undefined : nativeHooks?.prepareIncoming?.(nextState)
    if (prepared) {
      nextState = observeCombatNativeMutation(nativeHooks, nextState, prepared, {
        affectedCombatantIds: [nextActorId],
      }).state
      events.push(...prepared.events)
    }
  }
  // Boundary receipts are captured at their prepared native boundary, after prepaid effects.
  if (nativeHooks) {
    if (
      nextState.tactical.battle.lifecycle === 'active' &&
      nextActorId &&
      !counterPreparedSuccessor &&
      !expiryPreparedSuccessor &&
      !groundPreparedSuccessor
    ) {
      const event = events.find((event) => event.event === 'turn_started')
      if (event)
        nextState = observeCombatNativeMutation(
          nativeHooks,
          nextState,
          { state: nextState, events: [event] },
          { triggeringCombatantId: nextActorId, affectedCombatantIds: [nextActorId] },
        ).state
    }
    if (nativeHooks.settleOutcomes) {
      const settled = nativeHooks.settleOutcomes({ state: nextState, events: [] })
      nextState = settled.state
      events.push(...settled.events)
    }
  }

  nextState = synchronizeCombatInitiative(nextState)
  return { state: nextState, events }
}

export function resolveTargetShapeTiles(
  tactical: Pick<TacticalBattleState, 'width' | 'height' | 'tiles' | 'topology'>,
  origin: GridPosition,
  selected: GridPosition,
  shape: CombatTargetShape,
): readonly GridPosition[] {
  assertGridPosition(origin, 'origin')
  assertGridPosition(selected, 'selected')

  if (shape.kind === 'single') {
    return isWithinBoard(tactical, selected) ? [{ ...selected }] : []
  }

  if (shape.kind === 'circle') {
    assertNonNegativeSafeInteger(shape.radius, 'circle radius')
    if (tactical.topology === 'hex-odd-q')
      return tactical.tiles
        .filter(
          (tile) => combatTileDistance(tile.position, selected, tactical.topology) <= shape.radius,
        )
        .map((tile) => ({ ...tile.position }))
    const radiusSquared = BigInt(shape.radius) * BigInt(shape.radius)

    return tactical.tiles
      .filter((tile) => {
        const dx = BigInt(tile.position.x - selected.x)
        const dy = BigInt(tile.position.y - selected.y)
        return dx * dx + dy * dy <= radiusSquared
      })
      .map((tile) => ({ ...tile.position }))
  }

  if (shape.kind === 'all') throw new TypeError('All requires geometry version 2.')
  assertPositiveSafeInteger(shape.length, 'line length')
  const direction = combatDirectionBetween(origin, selected, tactical.topology)
  if (!direction) return []
  const distance = combatTileDistance(origin, selected, tactical.topology)
  if (!Number.isSafeInteger(distance) || distance > shape.length) return []

  const tiles: GridPosition[] = []
  for (let step = 1; step <= distance; step += 1) {
    const position = combatStep(origin, direction, step, tactical.topology)!
    if (!isWithinBoard(tactical, position)) return []
    tiles.push(position)
  }
  return tiles
}

export function validateCombatEncounterState(
  state: CombatEncounterState,
): readonly CombatEncounterIssue[] {
  const issues: CombatEncounterIssue[] = [
    ...validateCombatAbilityState(state),
    ...validateCombatItemConsumptionState(state),
    ...validateCombatEndureState(state),
    ...validateCombatReversalState(state),
    ...validateTerrainOverlays(state),
    ...validateOngoingRecoveryState(state),
    ...validateBarrierState(state),
    ...validateCombatDotState(state),
    ...validateCombatTurnTriggers(state),
    ...validateCombatGroundAreas(state),
    ...validateSummonPotencyState(state),
    ...validateCombatRuinState(state),
  ]
  for (const summon of normalizeCombatEffectState(state.effectState).summons ?? []) {
    if (summon?.profile?.neverMoves !== undefined && typeof summon.profile.neverMoves !== 'boolean')
      issues.push({
        field: 'effectState.summons',
        message: 'Captured summon neverMoves must be boolean.',
      })
  }
  if (
    state.tactical.battle.effectStackingPolicyVersion === 1 &&
    state.effectStackingPolicyVersion !== 1
  )
    issues.push({
      field: 'effectStackingPolicyVersion',
      message: 'Round initiative policy must match its encounter.',
    })
  if (
    state.duelBalancePolicyVersion !== undefined &&
    (state.duelBalancePolicyVersion !== 1 || state.statBalancePolicyVersion !== 1)
  )
    issues.push({
      field: 'duelBalancePolicyVersion',
      message: 'Invalid pinned duel balance policy.',
    })
  if (
    state.skillPacketPolicyVersion !== undefined &&
    (state.skillPacketPolicyVersion !== 1 ||
      state.statBridge?.rulesVersion !== 4 ||
      state.statBridge?.schemaVersion !== 4)
  )
    issues.push({
      field: 'skillPacketPolicyVersion',
      message: 'Skill packet policy requires version 1 and bridge schema/rules version 4.',
    })
  for (const policy of ['elementalDamagePolicyVersion', 'dynamicInitiativePolicyVersion'] as const)
    if (
      state[policy] !== undefined &&
      state[policy] !== 1 &&
      !(policy === 'elementalDamagePolicyVersion' && state[policy] === 2)
    )
      issues.push({ field: policy, message: 'Unsupported combat policy.' })
  if (state.statBalancePolicyVersion !== undefined && state.statBalancePolicyVersion !== 1)
    issues.push({
      field: 'statBalancePolicyVersion',
      message: 'Invalid pinned stat balance policy.',
    })
  if (state.statBalancePolicyVersion === 1 && state.statBridge?.rulesVersion !== 4)
    issues.push({
      field: 'statBridge',
      message: 'Current stat balance requires bridge rules version 4.',
    })
  for (const unit of state.tactical.battle.combatants) {
    const profile = state.statBridge?.combatants.find((row) => row.combatantId === unit.id)
    const resistance = profile?.statusResistance
    if (
      (state.statBalancePolicyVersion === 1 && resistance === undefined) ||
      (resistance !== undefined &&
        (!Number.isSafeInteger(resistance) || resistance < 0 || resistance > 1500))
    )
      issues.push({
        field: `statBridge.${unit.id}.statusResistance`,
        message: 'Invalid pinned Status Resistance.',
      })
  }
  for (const field of [
    'arenaTemperingPolicyVersion',
    'frozenGroundPolicyVersion',
    'airbornePolicyVersion',
    'airborneJumpPolicyVersion',
    'displacementPolicyVersion',
    'displacementOriginPolicyVersion',
    'rangeModifierPolicyVersion',
    'healingDownPolicyVersion',
    'conditionalDamageRoundingPolicyVersion',
    'pierceCriticalPolicyVersion',
    'summonPotencyPolicyVersion',
    'blindsideActivationPolicyVersion',
    'modularSkillPolicyVersion',
    'abilityCooldownScopeVersion',
    'reflectBarrierPolicyVersion',
    'barrierDamageEventPolicyVersion',
    'selfDamagePolicyVersion',
    'abilityUsageLimitPolicyVersion',
    'pairedStatusPolicyVersion',
    'supportActionPolicyVersion',
  ] as const) {
    if (state[field] !== undefined && state[field] !== 1)
      issues.push({ field, message: 'Unsupported pinned combat interaction policy.' })
  }
  if (state.effectStackingPolicyVersion !== undefined && state.effectStackingPolicyVersion !== 1)
    issues.push({
      field: 'effectStackingPolicyVersion',
      message: 'Invalid pinned effect stacking policy.',
    })
  try {
    if (state.effectTimingPolicy !== undefined)
      parseStoredCombatEffectTimingPolicy(state.effectTimingPolicy)
  } catch {
    issues.push({ field: 'effectTimingPolicy', message: 'Invalid pinned effect timing policy.' })
  }
  try {
    if (state.battlefieldElevationPolicy !== undefined)
      parseBattlefieldElevationPolicy(state.battlefieldElevationPolicy)
  } catch {
    issues.push({
      field: 'battlefieldElevationPolicy',
      message: 'Invalid pinned elevation policy.',
    })
  }
  if (
    state.nextSkillPacketCommandId !== undefined &&
    ((state.skillPacketPolicyVersion !== 1 && state.elementalDamagePolicyVersion === undefined) ||
      !Number.isSafeInteger(state.nextSkillPacketCommandId) ||
      state.nextSkillPacketCommandId < 2)
  )
    issues.push({ field: 'nextSkillPacketCommandId', message: 'Invalid pending packet sequence.' })
  if (
    state.nextReversalAttackCommandId !== undefined &&
    (!Number.isSafeInteger(state.nextReversalAttackCommandId) ||
      state.nextReversalAttackCommandId < 2)
  )
    issues.push({
      field: 'nextReversalAttackCommandId',
      message: 'Invalid Reversal attack sequence.',
    })
  issues.push(...validatePercentageDotCommandState(state))
  if (state.pendingEffects !== undefined) {
    if (
      !Array.isArray(state.pendingEffects) ||
      (state.pendingEffects.length > 0 &&
        !state.effectTimingPolicy &&
        !state.pendingEffects.every(
          (row) =>
            row.percentageDotCommandId !== undefined ||
            (state.starlessCrownPolicyVersion === 1 && row.timingMode === 'delayed') ||
            (row.timingMode !== undefined &&
              row.effectOrigin?.sourceInstanceId &&
              row.effectOrigin.behaviorId &&
              row.effectOrigin.effectId),
        ))
    )
      issues.push({
        field: 'pendingEffects',
        message: 'Pending effects require an array and pinned policy.',
      })
    else
      for (const pending of state.pendingEffects) {
        try {
          validateCombatNativeCommandFacts(pending.abilityCommandFacts)
          if (pending.allDisplacement !== undefined) {
            const capture = pending.allDisplacement
            if (
              pending.effect.type !== 'displace' ||
              (state.displacementOriginPolicyVersion !== 1 && pending.effect.target !== 'all') ||
              !capture ||
              Object.keys(capture).some(
                (key) => !['position', 'facing', 'groundAnchor'].includes(key),
              ) ||
              (capture.groundAnchor !== undefined &&
                (capture.groundAnchor !== true || state.displacementOriginPolicyVersion !== 1)) ||
              !['north', 'east', 'south', 'west'].includes(capture.facing) ||
              !capture.position ||
              Object.keys(capture.position).some((key) => !['x', 'y'].includes(key)) ||
              !Number.isSafeInteger(capture.position.x) ||
              !Number.isSafeInteger(capture.position.y) ||
              !state.tactical.tiles.some((tile) => samePosition(tile.position, capture.position))
            )
              throw new TypeError('Invalid captured All displacement origin.')
          }
          if (
            pending.timingMode !== undefined &&
            !['instant', 'next-round', 'delayed'].includes(pending.timingMode)
          )
            throw new TypeError('Invalid pinned packet timing.')
          if (
            !pending ||
            !Number.isSafeInteger(pending.activationRound) ||
            pending.activationRound < 1 ||
            !state.tactical.battle.combatants.some((unit) => unit.id === pending.actorId) ||
            !Array.isArray(pending.recipientIds) ||
            pending.recipientIds.some(
              (id: string) => !state.tactical.battle.combatants.some((unit) => unit.id === id),
            ) ||
            !Array.isArray(pending.affectedTiles) ||
            (pending.groundTargeted !== undefined &&
              (pending.groundTargeted !== true || state.airbornePolicyVersion !== 1)) ||
            (pending.groundTargetedRecipientIds !== undefined &&
              (state.airbornePolicyVersion !== 1 ||
                pending.groundTargeted !== undefined ||
                !Array.isArray(pending.groundTargetedRecipientIds) ||
                new Set(pending.groundTargetedRecipientIds).size !==
                  pending.groundTargetedRecipientIds.length ||
                pending.groundTargetedRecipientIds.some(
                  (id: string) => !pending.recipientIds.includes(id),
                )))
          )
            throw new Error('Invalid pending identity.')
          if (
            pending.reversalAttackCommandId !== undefined &&
            (!Number.isSafeInteger(pending.reversalAttackCommandId) ||
              pending.reversalAttackCommandId < 1 ||
              !state.nextReversalAttackCommandId ||
              pending.reversalAttackCommandId >= state.nextReversalAttackCommandId ||
              pending.skillPacketCommandId !== undefined ||
              state.pendingEffects.some(
                (other) =>
                  other.reversalAttackCommandId === pending.reversalAttackCommandId &&
                  (other.actorId !== pending.actorId || other.actionId !== pending.actionId),
              ))
          )
            throw new TypeError('Invalid private Reversal attack command.')
          if (state.skillPacketPolicyVersion === 1 && pending.skillPacketCommandId === undefined)
            throw new TypeError('Current pending effects require their packet command identity.')
          if (
            pending.skillPacketCommandId !== undefined &&
            ((state.skillPacketPolicyVersion !== 1 &&
              state.elementalDamagePolicyVersion === undefined) ||
              !Number.isSafeInteger(pending.skillPacketCommandId) ||
              pending.skillPacketCommandId < 1 ||
              !state.nextSkillPacketCommandId ||
              pending.skillPacketCommandId >= state.nextSkillPacketCommandId ||
              state.pendingEffects.some(
                (other) =>
                  other.skillPacketCommandId === pending.skillPacketCommandId &&
                  (other.actorId !== pending.actorId || other.actionId !== pending.actionId),
              ))
          )
            throw new TypeError('Invalid pending packet command.')
          if (
            pending.reversalDamageOrdinal !== undefined &&
            (pending.effect.type !== 'damage' ||
              !Number.isSafeInteger(pending.reversalDamageOrdinal) ||
              pending.reversalDamageOrdinal < 0 ||
              (pending.reversalAttackCommandId === undefined &&
                pending.skillPacketCommandId === undefined))
          )
            throw new TypeError('Invalid private Reversal Damage ordinal.')
          const reversalBindings = pending.reversalBoundDamageOrdinalsByRecipient
          if (
            reversalBindings !== undefined &&
            (pending.reversalDamageOrdinal !== undefined ||
              !isReversalDependentEffect(pending.effect, pending.content) ||
              (pending.reversalAttackCommandId === undefined &&
                pending.skillPacketCommandId === undefined) ||
              !reversalBindings ||
              typeof reversalBindings !== 'object' ||
              Array.isArray(reversalBindings) ||
              ![Object.prototype, null].includes(Object.getPrototypeOf(reversalBindings)) ||
              Object.entries(reversalBindings).some(
                ([id, ordinal]) =>
                  !pending.recipientIds.includes(id) ||
                  typeof ordinal !== 'number' ||
                  !Number.isSafeInteger(ordinal) ||
                  ordinal < 0,
              ))
          )
            throw new TypeError('Invalid private Reversal Damage binding.')
          if (
            pending.attackFamily !== undefined &&
            !['physical', 'mystic'].includes(pending.attackFamily)
          )
            throw new TypeError('Invalid pinned damage family.')
          if (pending.skillDamage !== undefined && typeof pending.skillDamage !== 'boolean')
            throw new TypeError('Invalid pinned Skill damage eligibility.')
          if (pending.statusDurationScope !== undefined && pending.statusDurationScope !== 'rounds')
            throw new TypeError('Invalid pinned status duration scope.')
          validateSourceCommandVisibility(state, pending.sourceCommandVisibility, pending.actorId)
          if (
            pending.criticalRecipientIds !== undefined &&
            (!Array.isArray(pending.criticalRecipientIds) ||
              pending.criticalRecipientIds.some((id: string) => !pending.recipientIds.includes(id)))
          )
            throw new TypeError('Invalid pinned critical recipients.')
          if (
            pending.criticalRecipientIds?.length &&
            !combatEffectAllowsCritical(state, pending.effect)
          )
            throw new TypeError('Current Pierce cannot retain pinned critical recipients.')
          if (pending.copySource) {
            if (
              pending.effect.type !== 'copy-statuses' ||
              !state.tactical.battle.combatants.some(
                (unit) => unit.id === pending.copySource!.combatantId,
              ) ||
              !Array.isArray(pending.copySource.statuses)
            )
              throw new TypeError('Invalid pinned copy source.')
            const snapshot = withStatusCopySource(
              {
                ...state,
                pendingEffects: undefined,
                pendingSummons: undefined,
              },
              pending.copySource,
            )
            if (validateCombatEncounterState(snapshot).length)
              throw new TypeError('Invalid pinned copy source state.')
          }
          if (
            pending.copyEffectOrdinal !== undefined &&
            (pending.effect.type !== 'copy-statuses' ||
              !Number.isSafeInteger(pending.copyEffectOrdinal) ||
              pending.copyEffectOrdinal < 0)
          )
            throw new TypeError('Invalid pending Copy ordinal.')
          if (pending.copyProvenance !== undefined) {
            if (
              pending.effect.type !== 'copy-statuses' ||
              pending.copyProvenance.sourceCombatantId !== pending.actorId ||
              pending.copyProvenance.actionDefinitionId !== pending.actionId
            )
              throw new TypeError('Invalid pending Copy provenance.')
            createCombatActionProvenance(pending.copyProvenance)
          }
          if (pending.crownStatusSource !== undefined) {
            const { action, effectOrdinal } = pending.crownStatusSource
            if (
              pending.effect.type !== 'apply-status' ||
              action.sourceKind !== 'starless-crown' ||
              action.actionDefinitionId !== 'starless-crown.vorathiel' ||
              action.sourceCombatantId !== pending.actorId ||
              !Number.isSafeInteger(effectOrdinal) ||
              effectOrdinal < 0
            )
              throw new TypeError('Invalid pending Crown status source.')
            createCombatActionProvenance(action)
          }
          if (
            pending.elementalResistedRecipientIds !== undefined &&
            (state.elementalDamagePolicyVersion === undefined ||
              !elementalStatusId(pending.effect) ||
              !Array.isArray(pending.elementalResistedRecipientIds) ||
              new Set(pending.elementalResistedRecipientIds).size !==
                pending.elementalResistedRecipientIds.length ||
              pending.elementalResistedRecipientIds.some(
                (id: string) => !pending.recipientIds.includes(id),
              ))
          )
            throw new TypeError('Invalid captured elemental resistance recipients.')
          if (pending.elementalApplicationsByRecipient !== undefined) {
            const applications: Readonly<Record<string, CapturedElementalApplication>> =
              pending.elementalApplicationsByRecipient
            if (
              state.elementalDamagePolicyVersion === undefined ||
              !elementalStatusId(pending.effect) ||
              !applications ||
              typeof applications !== 'object' ||
              Array.isArray(applications)
            )
              throw new TypeError('Invalid captured elemental recipient definitions.')
            for (const [id, application] of Object.entries(applications)) {
              if (
                !pending.recipientIds.includes(id) ||
                application?.effect?.type !== 'apply-status' ||
                application.effect.statusId !== elementalStatusId(pending.effect)
              )
                throw new TypeError('Invalid captured elemental recipient definition.')
              validateCombatActionDefinition(
                {
                  ...P2_3_GUARD_ACTION,
                  effects: [application.effect],
                  effectTimingTags: [application.timingTag],
                  effectOrigins: [application.effectOrigin],
                },
                pending.content,
              )
            }
          }
          if (pending.elementalApplication !== undefined) {
            const application = pending.elementalApplication
            if (
              state.elementalDamagePolicyVersion === undefined ||
              application.effect?.type !== 'apply-status' ||
              application.effect.statusId !== elementalStatusId(pending.effect) ||
              application.effect.recipient !== pending.effect.recipient
            )
              throw new TypeError('Invalid captured elemental status definition.')
            validateCombatActionDefinition(
              {
                ...P2_3_GUARD_ACTION,
                effects: [application.effect],
                effectTimingTags: [application.timingTag],
              },
              pending.content,
            )
          }
          validateCombatContentCatalog(pending.content)
          if (
            !pending.effect ||
            ![
              'damage',
              'healing',
              'percentage-recovery',
              'resource-change',
              'apply-status',
              'remove-status',
              'displace',
              'create-terrain',
              'poison',
              'burn',
              'bleed',
              'barrier-change',
              'return-to-turn-start',
              'copy-statuses',
              'endure',
            ].includes(pending.effect.type)
          )
            throw new Error('Invalid pending effect.')
          validateCombatActionDefinition(
            {
              ...P2_3_GUARD_ACTION,
              id: pending.actionId,
              target: {
                ...P2_3_GUARD_ACTION.target,
                kind:
                  pending.effect.type === 'create-terrain'
                    ? 'ground-tile'
                    : pending.effect.type === 'return-to-turn-start' &&
                        pending.effect.target === undefined
                      ? 'self'
                      : 'unit',
              },
              effects: [
                pending.effect.type === 'copy-statuses'
                  ? { ...pending.effect, allowNoEligibleEffects: false }
                  : pending.effect,
              ],
              effectOrigins: [pending.effectOrigin],
              ...(pending.commandDamageBonuses
                ? { commandDamageBonuses: pending.commandDamageBonuses }
                : {}),
              effectTimingTags: [pending.timingTag],
            },
            pending.content,
          )
          if (
            pending.effect.type === 'percentage-recovery' ||
            (pending.effect.type === 'resource-change' &&
              pending.effect.basis === 'maximum-mp-percent')
          ) {
            if (
              !pending.percentageRecoveryByRecipient ||
              Object.keys(pending.percentageRecoveryByRecipient).length !==
                pending.recipientIds.length
            )
              throw new TypeError('Pending recovery requires captured recipients.')
            for (const id of pending.recipientIds) {
              const captured = pending.percentageRecoveryByRecipient[id]!
              validateCapturedPercentageRecovery(captured)
              if (
                captured.resource !== pending.effect.resource ||
                captured.percent !==
                  (pending.effect.type === 'percentage-recovery'
                    ? pending.effect.percent
                    : Math.abs(pending.effect.delta))
              )
                throw new TypeError('Pending recovery does not match its definition.')
            }
          } else if (pending.percentageRecoveryByRecipient !== undefined)
            throw new TypeError('Unexpected captured recovery.')
          if (
            pending.effect.type === 'return-to-turn-start' &&
            pending.effect.anchorMode === 'cast-position' &&
            pending.returnAnchor === undefined &&
            pending.returnAnchors === undefined
          )
            throw new TypeError('Cast-position Rewind requires its captured anchor.')
          if (
            pending.returnAnchors !== undefined &&
            (pending.effect.type !== 'return-to-turn-start' ||
              pending.effect.target === undefined ||
              pending.effect.anchorMode !== 'cast-position' ||
              pending.returnAnchor !== undefined ||
              !validCombatRewindAnchors(state, pending.returnAnchors, pending.recipientIds))
          )
            throw new TypeError('Invalid captured recipient Rewind positions.')
          if (pending.returnAnchor !== undefined) {
            if (
              pending.effect.type !== 'return-to-turn-start' ||
              pending.effect.anchorMode !== 'cast-position' ||
              pending.effect.recipient !== 'actor'
            )
              throw new TypeError('Unexpected Rewind anchor.')
            assertGridPosition(pending.returnAnchor, 'Rewind anchor')
            getTile(state.tactical, pending.returnAnchor)
          }
          for (const tile of pending.affectedTiles) assertGridPosition(tile, 'pending tile')
        } catch {
          issues.push({ field: 'pendingEffects', message: 'Invalid pinned delayed effect.' })
        }
      }
  }
  if (state.pendingSummons !== undefined) {
    if (!Array.isArray(state.pendingSummons) || !state.effectTimingPolicy)
      issues.push({
        field: 'pendingSummons',
        message: 'Queued summons require an array and pinned policy.',
      })
    else
      for (const pending of state.pendingSummons) {
        try {
          const input = pending.input
          validateSourceCommandVisibility(
            state,
            pending.sourceCommandVisibility,
            input?.ownerCombatantId,
          )
          if (
            !Number.isSafeInteger(pending.activationRound) ||
            pending.activationRound < 1 ||
            !input ||
            !state.tactical.battle.combatants.some((unit) => unit.id === input.ownerCombatantId) ||
            typeof input.sourceSkillId !== 'string' ||
            !input.sourceSkillId.trim() ||
            !Number.isSafeInteger(input.sourceSkillVersion) ||
            input.sourceSkillVersion < 1 ||
            validateSummonProfileDefinition(input.profile).length ||
            !['north', 'east', 'south', 'west'].includes(input.facing) ||
            !isWithinBoard(state.tactical, input.position)
          )
            throw new Error('Invalid pending summon.')
        } catch {
          issues.push({
            field: 'pendingSummons',
            message: 'Queued summon identity and pinned profile must be valid.',
          })
        }
      }
  }
  collectPersistentProvenanceIssues(state, issues)

  if (state.schemaVersion !== COMBAT_ENCOUNTER_SCHEMA_VERSION) {
    issues.push({ field: 'schemaVersion', message: 'Unsupported combat-encounter schema version.' })
  }

  for (const issue of validateTacticalBattleState(state.tactical)) {
    issues.push({ field: `tactical.${issue.field}`, message: issue.message })
  }

  const expectedCombatantIds = [...state.tactical.battle.combatants]
    .map((combatant) => combatant.id)
    .sort(compareStableString)
  if (state.turnOrigin) {
    const origin = state.turnOrigin
    if (
      !expectedCombatantIds.includes(origin.combatantId) ||
      !Number.isSafeInteger(origin.turnNumber) ||
      origin.turnNumber < 1 ||
      origin.turnNumber > state.tactical.battle.turnNumber ||
      !Number.isSafeInteger(origin.position.x) ||
      !Number.isSafeInteger(origin.position.y) ||
      !isWithinBoard(state.tactical, origin.position)
    ) {
      issues.push({
        field: 'turnOrigin',
        message: 'Turn origin must reference a valid combatant, committed turn and board position.',
      })
    }
  }
  const actualCombatantIds = state.statusState.map((row) => row.combatantId)
  if (!arraysEqual(actualCombatantIds, expectedCombatantIds)) {
    issues.push({
      field: 'statusState',
      message: 'Status rows must cover every combatant exactly once in stable ID order.',
    })
  }

  const rowIds = new Set<string>()
  for (const [rowIndex, row] of state.statusState.entries()) {
    const prefix = `statusState.${rowIndex}`
    collectIdentityIssue(issues, row.combatantId, `${prefix}.combatantId`)
    if (rowIds.has(row.combatantId)) {
      issues.push({
        field: `${prefix}.combatantId`,
        message: 'Status row combatant IDs must be unique.',
      })
    }
    rowIds.add(row.combatantId)

    issues.push(
      ...collectCombatStatusIdentityIssues(
        row.statuses,
        `${prefix}.statuses`,
        state.effectStackingPolicyVersion === 1,
      ),
    )
    for (const [statusIndex, status] of row.statuses.entries()) {
      const statusPrefix = `${prefix}.statuses.${statusIndex}`
      for (const [index, application] of [
        status,
        ...(Array.isArray(status.applicationModifiers) ? status.applicationModifiers : []),
      ].entries()) {
        try {
          if (
            application.originalDurationTurns !== undefined &&
            (!Number.isSafeInteger(application.originalDurationTurns) ||
              application.originalDurationTurns < 1 ||
              application.originalDurationTurns >
                CURRENT_EFFECT_DURATION_MAXIMUM_TURNS +
                  (status.remainingOwnerTurnEnds === undefined ? 1 : 0))
          )
            throw new TypeError('Invalid captured original status duration.')
          validateCombatStatusTuning(application, status.statusId)
        } catch {
          issues.push({
            field: `${statusPrefix}.tuning.${index}`,
            message: 'Invalid recorded status tuning.',
          })
        }
        if (application?.blindsideModifiersBasisPoints === undefined) continue
        try {
          if (!isBlindsideStatusId(status.statusId))
            throw new TypeError('Blindside metadata requires Blindside.')
          validateBlindsideModifiers(application.blindsideModifiersBasisPoints)
        } catch {
          issues.push({
            field: `${statusPrefix}.blindsideModifiersBasisPoints.${index}`,
            message: 'Invalid recorded Blindside percentages.',
          })
        }
      }
      if (
        status.statusId === 'suppress' &&
        (status.stacks !== 1 ||
          status.potencyBasisPoints === undefined ||
          status.sourceScopedMark !== undefined ||
          status.blindsideModifiersBasisPoints !== undefined ||
          status.applicationModifiers !== undefined ||
          status.remainingOwnerTurnStarts >
            CURRENT_EFFECT_DURATION_MAXIMUM_TURNS +
              (status.remainingOwnerTurnEnds === undefined ? 1 : 0) ||
          (status.remainingOwnerTurnEnds ?? 1) > CURRENT_EFFECT_DURATION_MAXIMUM_TURNS ||
          (status.remainingRoundBoundaries !== undefined &&
            (!Number.isSafeInteger(status.remainingRoundBoundaries) ||
              status.remainingRoundBoundaries < 1 ||
              status.remainingRoundBoundaries > CURRENT_EFFECT_DURATION_MAXIMUM_TURNS)) ||
          (status.durationScope === 'rounds' && status.remainingRoundBoundaries === undefined) ||
          (status.durationScope !== undefined && status.durationScope !== 'rounds'))
      )
        issues.push({
          field: statusPrefix,
          message: `Suppress must retain one percentage application and a 1 to ${CURRENT_EFFECT_DURATION_MAXIMUM_TURNS} turn lifetime.`,
        })
      collectIdentityIssue(issues, status.statusId, `${statusPrefix}.statusId`)
      if (isRetiredCombatStatusId(status.statusId))
        issues.push({
          field: `${statusPrefix}.statusId`,
          message: 'Retired combat status is unsupported.',
        })
      collectIdentityIssue(issues, status.sourceCombatantId, `${statusPrefix}.sourceCombatantId`)
      collectPositiveIntegerIssue(issues, status.statusVersion, `${statusPrefix}.statusVersion`)
      try {
        if (status.statusId === 'counter') {
          validateCombatCounterProfile(status.counter)
          for (const application of status.applicationModifiers ?? [])
            validateCombatCounterProfile(application.counter)
        } else if (status.counter !== undefined) throw new TypeError('Unexpected Counter profile.')
      } catch {
        issues.push({ field: `${statusPrefix}.counter`, message: 'Invalid Counter profile.' })
      }
      collectPositiveIntegerIssue(issues, status.stacks, `${statusPrefix}.stacks`)
      if (status.applicationModifiers !== undefined) {
        const applications = status.applicationModifiers
        if (
          !Number.isSafeInteger(status.stacks) ||
          state.effectStackingPolicyVersion !== 1 ||
          !Array.isArray(applications) ||
          applications.length === 0 ||
          applications.some(
            (application) =>
              !application ||
              !Number.isSafeInteger(application.stacks) ||
              application.stacks < 1 ||
              !expectedCombatantIds.includes(application.sourceCombatantId) ||
              (status.sourceScopedMark === true &&
                application.sourceCombatantId !== status.sourceCombatantId) ||
              (application.potencyBasisPoints !== undefined &&
                (!Number.isSafeInteger(application.potencyBasisPoints) ||
                  application.potencyBasisPoints < 100 ||
                  application.potencyBasisPoints >
                    maximumCombatStatusPotencyBasisPoints(status.statusId))),
          ) ||
          applications.reduce((sum, application) => sum + BigInt(application.stacks), 0n) !==
            BigInt(status.stacks)
        )
          issues.push({
            field: `${statusPrefix}.applicationModifiers`,
            message:
              'Status applications must preserve valid sources, magnitudes and the recorded application count.',
          })
      }

      collectPositiveIntegerIssue(
        issues,
        status.remainingOwnerTurnStarts,
        `${statusPrefix}.remainingOwnerTurnStarts`,
      )
      if (
        status.remainingOwnerTurnEnds !== undefined &&
        (!Number.isSafeInteger(status.remainingOwnerTurnEnds) || status.remainingOwnerTurnEnds < 1)
      )
        issues.push({
          field: `${statusPrefix}.remainingOwnerTurnEnds`,
          message: 'Affected-turn lifetime must be positive.',
        })
      if (
        status.potencyBasisPoints !== undefined &&
        (!Number.isSafeInteger(status.potencyBasisPoints) ||
          status.potencyBasisPoints < 100 ||
          status.potencyBasisPoints > maximumCombatStatusPotencyBasisPoints(status.statusId))
      ) {
        issues.push({
          field: `${statusPrefix}.potencyBasisPoints`,
          message: `Status potency must be from 1 to ${maximumCombatStatusPotencyBasisPoints(status.statusId) / 100} percentage points.`,
        })
      }
      if (!expectedCombatantIds.includes(status.sourceCombatantId)) {
        issues.push({
          field: `${statusPrefix}.sourceCombatantId`,
          message: 'Status source must reference a combatant in this encounter.',
        })
      }
    }
  }

  return issues
}

function collectPersistentProvenanceIssues(
  state: CombatEncounterState,
  issues: CombatEncounterIssue[],
): void {
  const collectVisibility = (
    entry: {
      sourceCombatantId: string
      sourceCommandVisibility?: unknown
      privateSharedLifetime?: unknown
    },
    field: string,
  ) => {
    try {
      if (
        entry.privateSharedLifetime !== undefined &&
        (entry.privateSharedLifetime !== true || entry.sourceCommandVisibility === undefined)
      )
        throw new TypeError('Invalid private shared lifetime.')
      validateSourceCommandVisibility(
        state,
        entry.sourceCommandVisibility as CombatSourceCommandVisibility | undefined,
        entry.sourceCombatantId,
      )
    } catch {
      issues.push({
        field,
        message: 'Active source command visibility must match its source team.',
      })
    }
  }
  const collect = (value: unknown, field: string) => {
    if (value === undefined) return
    for (const message of validateCombatEffectInstanceProvenance(value)) {
      issues.push({ field, message })
    }
  }

  for (const [rowIndex, row] of state.statusState.entries()) {
    for (const [statusIndex, status] of row.statuses.entries()) {
      collect(status.provenance, `statusState.${rowIndex}.statuses.${statusIndex}.provenance`)
      collectVisibility(
        status,
        `statusState.${rowIndex}.statuses.${statusIndex}.sourceCommandVisibility`,
      )
      ;(Array.isArray(status.applicationModifiers) ? status.applicationModifiers : []).forEach(
        (application, index) =>
          collectVisibility(
            application,
            `statusState.${rowIndex}.statuses.${statusIndex}.applicationModifiers.${index}.sourceCommandVisibility`,
          ),
      )
    }
  }

  const effectState = state.effectState as unknown as Record<string, unknown> | undefined
  if (!effectState || typeof effectState !== 'object' || Array.isArray(effectState)) return

  const collections: readonly (readonly [string, unknown])[] = [
    ['ongoingRecovery', effectState.ongoingRecovery],
    ['poison', effectState.poison],
    ['bleed', effectState.bleed],
    ['burn', effectState.burn],
    ['barriers', effectState.barriers],
  ]
  for (const [name, rows] of collections) {
    if (!Array.isArray(rows)) continue
    rows.forEach((row, index) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) return
      collect(
        (row as { provenance?: unknown }).provenance,
        `effectState.${name}.${index}.provenance`,
      )
      collectVisibility(
        row as { sourceCombatantId: string; sourceCommandVisibility?: unknown },
        `effectState.${name}.${index}.sourceCommandVisibility`,
      )
    })
  }
}

/** The authority for command coverage; area activation never invents a primary unit. */
export function resolveCombatTargeting(
  state: CombatEncounterState,
  actorId: string,
  spec: CombatTargetSpec,
  selection: CombatTargetSelection,
  content: CombatContentCatalog,
): {
  selectedCombatantIds?: readonly string[]
  primaryCombatantId: string | null
  primaryPosition: GridPosition | null
  affectedTiles: readonly GridPosition[]
  affectedCombatantIds: readonly string[]
  issues: readonly CombatActionIssue[]
} {
  const issues: CombatActionIssue[] = []
  const actorPlacement = getPlacement(state.tactical, actorId)
  const origin = actorPlacement.position
  const origins = combatPlacementTiles(actorPlacement)
  if (hasInvokedEffect(state, actorId, 'invoked-ignore-line-of-sight'))
    spec = { ...spec, requiresLineOfSight: false }
  const area =
    (spec.geometryVersion === 2 || spec.geometryVersion === 3) && spec.shape.kind !== 'single'
  if (
    spec.shape.kind === 'single' &&
    (spec.geometryVersion === 3 ||
      (spec.maximumSelections ?? 1) > 1 ||
      selection.kind === 'selections')
  ) {
    const selections = selection.kind === 'selections' ? selection.selections : [selection]
    const maximum = spec.maximumSelections ?? 1
    if (selections.length < 1 || selections.length > maximum || maximum > 3)
      issues.push({
        code: 'target-count-invalid',
        message: 'Choose one through the authored number of distinct targets.',
      })
    const identities = new Set<string>()
    const selectedIds: string[] = [],
      affectedIds = new Set<string>(),
      tiles: GridPosition[] = []
    const actor = getCombatant(state.tactical.battle, actorId)
    for (const selected of selections) {
      const identity =
        selected.kind === 'self'
          ? `unit:${actorId}`
          : selected.kind === 'unit'
            ? `unit:${selected.combatantId}`
            : selected.kind === 'tile'
              ? `tile:${selected.position.x}:${selected.position.y}`
              : selected.kind
      if (identities.has(identity))
        issues.push({ code: 'duplicate-target', message: 'Selections must be distinct.' })
      identities.add(identity)
      let effective = spec
      if (spec.geometryVersion === 3) {
        if (selected.kind === 'tile') {
          if (!combatTargetCategories(spec).includes('ground'))
            issues.push({
              code: 'invalid-target-kind',
              message: 'This action does not target Ground.',
            })
          effective = { ...spec, kind: spec.kind === 'empty-tile' ? 'empty-tile' : 'ground-tile' }
        } else if (selected.kind === 'unit' || selected.kind === 'self') {
          const id = selected.kind === 'self' ? actorId : selected.combatantId
          const unit = state.tactical.battle.combatants.find((row) => row.id === id)
          if (unit && !combatTargetUnitCategoryAllowed(spec, actor, unit))
            issues.push({
              code: 'target-team-not-allowed',
              message: 'The selected unit is outside authored target categories.',
            })
          effective = { ...spec, kind: 'unit', teamPolicy: 'any' }
        }
      }
      const primary = resolvePrimaryTarget(
        state,
        actorId,
        effective,
        selected.kind === 'self' && effective.kind === 'unit'
          ? { kind: 'unit', combatantId: actorId }
          : selected,
        content,
        issues,
      )
      if (!primary.position) continue
      collectSpatialTargetIssues(
        state,
        actorId,
        spec,
        primary.position,
        issues,
        primary.combatantId,
      )
      tiles.push(primary.position)
      if (selected.kind !== 'tile' && primary.combatantId) selectedIds.push(primary.combatantId)
      if (spec.geometryVersion === 3) {
        if (primary.combatantId) {
          const unit = getCombatant(state.tactical.battle, primary.combatantId)
          // Ground may affect occupants, but never admits the actor through Ally.
          if (
            unit.hp > 0 &&
            (selected.kind !== 'tile' ||
              unit.id !== actorId ||
              combatTargetCategories(spec).includes('self')) &&
            (selected.kind === 'tile'
              ? isFriendlyFireAllowed(actor, unit, spec.friendlyFire)
              : combatTargetUnitCategoryAllowed(spec, actor, unit))
          ) {
            affectedIds.add(unit.id)
            // Ground remains a tile selection. Its living permitted occupant is
            // the selected subject for modular Requirements, not an invented unit.
            if (selected.kind === 'tile' && state.modularSkillPolicyVersion === 1)
              selectedIds.push(unit.id)
          }
        }
      } else
        for (const id of resolveAffectedCombatants(state, actorId, primary.combatantId, spec, [
          primary.position,
        ]))
          affectedIds.add(id)
    }
    const distinctTiles = tiles.filter(
      (tile, index) => tiles.findIndex((row) => positionsEqual(row, tile)) === index,
    )
    const singleId = selections.length === 1 && selectedIds.length === 1 ? selectedIds[0]! : null
    return {
      primaryCombatantId: singleId,
      primaryPosition: selections.length === 1 ? (tiles[0] ?? null) : null,
      selectedCombatantIds: selectedIds,
      affectedTiles: issues.length ? [] : distinctTiles,
      affectedCombatantIds: issues.length ? [] : [...affectedIds].sort(compareStableString),
      issues,
    }
  }
  let primary = { position: null as GridPosition | null, combatantId: null as string | null }
  let affectedTiles: readonly GridPosition[] = []
  if (area) {
    try {
      affectedTiles = origins
        .flatMap((from) =>
          filterCombatTargetSpatialFootprint(
            state.tactical,
            from,
            spec,
            resolveCombatTargetFootprint(state.tactical, from, spec, selection),
            state.terrainOverlays,
          ),
        )
        .filter((tile, index, all) => all.findIndex((row) => positionsEqual(row, tile)) === index)
    } catch {
      issues.push({
        code: 'invalid-target-kind',
        message: state.tactical.topology
          ? 'Choose a hex Line direction or activate Circle/All.'
          : 'Choose a cardinal Line direction or activate Circle/All.',
      })
    }
  } else {
    primary = resolvePrimaryTarget(state, actorId, spec, selection, content, issues)
    if (primary.position)
      collectSpatialTargetIssues(
        state,
        actorId,
        spec,
        primary.position,
        issues,
        primary.combatantId,
      )
    if (primary.position && issues.length === 0)
      affectedTiles = resolveCombatTargetFootprint(state.tactical, origin, spec, selection)
  }
  if (!issues.length && !affectedTiles.length)
    issues.push({
      code: 'shape-invalid',
      message: 'The target shape resolves to no legal board tiles.',
    })
  if (
    spec.geometryVersion === 3 &&
    area &&
    combatTargetCategories(spec).includes('self') &&
    !affectedTiles.some((position) => positionsEqual(position, origin))
  )
    affectedTiles = [...affectedTiles, origin]
  return {
    primaryCombatantId: primary.combatantId,
    primaryPosition: primary.position,
    affectedTiles,
    affectedCombatantIds: issues.length
      ? []
      : resolveAffectedCombatants(state, actorId, primary.combatantId, spec, affectedTiles),
    selectedCombatantIds: primary.combatantId ? [primary.combatantId] : [],
    issues,
  }
}

function resolvePrimaryTarget(
  state: CombatEncounterState,
  actorId: string,
  spec: CombatTargetSpec,
  selection: CombatTargetSelection,
  content: CombatContentCatalog,
  issues: CombatActionIssue[],
): { position: GridPosition | null; combatantId: string | null } {
  const actorPlacement = getPlacement(state.tactical, actorId)

  if (spec.kind === 'self') {
    if (selection.kind !== 'self') {
      issues.push({ code: 'invalid-target-kind', message: 'This action targets only the actor.' })
    }
    return { position: { ...actorPlacement.position }, combatantId: actorId }
  }

  if (spec.kind === 'unit') {
    if (selection.kind !== 'unit') {
      issues.push({ code: 'invalid-target-kind', message: 'This action requires a unit target.' })
      return { position: null, combatantId: null }
    }

    const target = state.tactical.battle.combatants.find(
      (combatant) => combatant.id === selection.combatantId,
    )
    if (!target) {
      issues.push({ code: 'target-not-found', message: 'The selected combatant does not exist.' })
      return { position: null, combatantId: null }
    }
    if (target.hp <= 0) {
      issues.push({
        code: 'target-defeated',
        message: 'The selected combatant is already defeated.',
      })
    }

    const actor = getCombatant(state.tactical.battle, actorId)
    if (
      !spec.revealConcealedTargets &&
      actor.teamId !== target.teamId &&
      hasGameplayTag(state, target.id, 'Invisible', content)
    ) {
      issues.push({
        code: 'target-invisible',
        message: 'Invisible prevents hostile direct unit targeting; ground effects can still hit.',
      })
    }
    if (!isTeamPolicyAllowed(actor, target, spec.teamPolicy)) {
      issues.push({
        code: 'target-team-not-allowed',
        message: 'The selected combatant does not satisfy the action team policy.',
      })
    }
    if (spec.invokedDomainRestriction && !invokedHorizonAllows(state, actorId, target.id))
      issues.push({
        code: 'target-team-not-allowed',
        message:
          'The horizon boundary prevents this Discipline Skill from reaching the selected unit.',
      })

    return {
      position: { ...getPlacement(state.tactical, target.id).position },
      combatantId: target.id,
    }
  }

  if (selection.kind !== 'tile') {
    issues.push({ code: 'invalid-target-kind', message: 'This action requires a tile target.' })
    return { position: null, combatantId: null }
  }

  if (!isWithinBoard(state.tactical, selection.position)) {
    issues.push({ code: 'target-not-found', message: 'The selected tile is outside the board.' })
    return { position: null, combatantId: null }
  }

  const occupant = getOccupantId(state.tactical, selection.position)
  if (spec.kind === 'empty-tile' && occupant !== null) {
    issues.push({
      code: 'target-tile-occupied',
      message: 'This action requires an empty target tile.',
    })
  }

  return { position: { ...selection.position }, combatantId: occupant }
}

function collectSpatialTargetIssues(
  state: CombatEncounterState,
  actorId: string,
  spec: CombatTargetSpec,
  targetPosition: GridPosition,
  issues: CombatActionIssue[],
  targetId: string | null = null,
): void {
  const actorPlacement = getPlacement(state.tactical, actorId)
  const actorPosition = actorPlacement.position
  const targetPlacement =
    targetId && spec.kind === 'unit' ? getPlacement(state.tactical, targetId) : null
  if (actorPlacement.footprint || targetPlacement?.footprint) {
    const targets = targetPlacement ? combatPlacementTiles(targetPlacement) : [targetPosition]
    const combinations = combatPlacementTiles(actorPlacement).flatMap((from) =>
      targets.map((to) => ({ from, to })),
    )
    const inRange = combinations.filter(({ from, to }) => {
      const distance = combatTileDistance(from, to, state.tactical.topology)
      return distance >= spec.minimumRange && distance <= spec.maximumRange
    })
    const validElevation = inRange.filter(
      ({ from, to }) =>
        spec.maximumElevationDifference === null ||
        Math.abs(getTile(state.tactical, from).elevation - getTile(state.tactical, to).elevation) <=
          spec.maximumElevationDifference,
    )
    if (!inRange.length)
      issues.push({
        code: 'target-out-of-range',
        message: 'The selected target is outside the action range.',
      })
    else if (!validElevation.length)
      issues.push({
        code: 'target-elevation-invalid',
        message: 'The elevation difference exceeds the action target limit.',
      })
    else if (
      spec.requiresLineOfSight &&
      !validElevation.some(({ from, to }) => hasBaselineLineOfSight(state, from, to))
    )
      issues.push({
        code: 'line-of-sight-blocked',
        message: 'Blocking terrain interrupts line of sight to the selected target.',
      })
    return
  }
  const distance = combatTileDistance(actorPosition, targetPosition, state.tactical.topology)
  if (!Number.isSafeInteger(distance))
    throw new RangeError('Combat target distance exceeds the safe integer range.')
  if (distance < spec.minimumRange || distance > spec.maximumRange) {
    issues.push({
      code: 'target-out-of-range',
      message: 'The selected target is outside the action range.',
    })
  }

  if (spec.maximumElevationDifference !== null) {
    const actorTile = getTile(state.tactical, actorPosition)
    const targetTile = getTile(state.tactical, targetPosition)
    if (Math.abs(actorTile.elevation - targetTile.elevation) > spec.maximumElevationDifference) {
      issues.push({
        code: 'target-elevation-invalid',
        message: 'The elevation difference exceeds the action target limit.',
      })
    }
  }

  if (spec.requiresLineOfSight && !hasBaselineLineOfSight(state, actorPosition, targetPosition)) {
    issues.push({
      code: 'line-of-sight-blocked',
      message: 'Blocking terrain interrupts line of sight to the selected target.',
    })
  }
}

function collectRequirementIssues(
  state: CombatEncounterState,
  actorId: string,
  targetId: string | null,
  requirements: readonly CombatUseRequirement[],
  content: CombatContentCatalog,
  issues: CombatActionIssue[],
): void {
  const actor = getCombatant(state.tactical.battle, actorId)

  for (const requirement of requirements) {
    if ('tag' in requirement) {
      const ownerId = requirement.kind === 'target-tag-present' ? targetId : actorId
      const present = !!ownerId && hasGameplayTag(state, ownerId, requirement.tag, content)
      if (requirement.kind === 'actor-tag-absent' ? present : !present)
        issues.push({
          code: 'requirement-not-met',
          message: `${requirement.kind === 'target-tag-present' ? 'Target' : 'Actor'} ${requirement.kind === 'actor-tag-absent' ? 'must not have' : 'requires'} ${requirement.tag === 'Frozen' ? 'Chilled' : requirement.tag}.`,
        })
      continue
    }
    if (requirement.kind === 'actor-status-present') {
      if (!hasStatus(state, actorId, requirement.statusId)) {
        issues.push({
          code: 'requirement-not-met',
          message: `Actor requires status ${requirement.statusId}.`,
        })
      }
      continue
    }

    if (requirement.kind === 'actor-status-absent') {
      if (hasStatus(state, actorId, requirement.statusId)) {
        issues.push({
          code: 'requirement-not-met',
          message: `Actor must not already have status ${requirement.statusId}.`,
        })
      }
      continue
    }

    if (requirement.kind === 'target-status-present') {
      if (!targetId || !hasStatus(state, targetId, requirement.statusId)) {
        issues.push({
          code: 'requirement-not-met',
          message: `Target requires status ${requirement.statusId}.`,
        })
      }
      continue
    }

    const hpBasisPoints = scaleRatioToBasisPoints(actor.hp, actor.maxHp)
    if (hpBasisPoints > requirement.basisPoints) {
      issues.push({
        code: 'requirement-not-met',
        message: 'Actor HP is above the action requirement threshold.',
      })
    }
  }
}

function resolveAffectedCombatants(
  state: CombatEncounterState,
  actorId: string,
  primaryCombatantId: string | null,
  spec: CombatTargetSpec,
  affectedTiles: readonly GridPosition[],
): string[] {
  const actor = getCombatant(state.tactical.battle, actorId)

  if (spec.shape.kind === 'single') {
    if (!primaryCombatantId) return []
    const target = getCombatant(state.tactical.battle, primaryCombatantId)
    return target.hp > 0 &&
      isFriendlyFireAllowed(actor, target, spec.friendlyFire) &&
      (spec.geometryVersion !== 2 ||
        spec.kind !== 'unit' ||
        isTeamPolicyAllowed(actor, target, spec.teamPolicy))
      ? [primaryCombatantId]
      : []
  }

  return state.tactical.placements
    .filter((placement) =>
      combatPlacementTiles(placement).some((tile) =>
        affectedTiles.some((position) => positionsEqual(position, tile)),
      ),
    )
    .filter((placement) => {
      const target = getCombatant(state.tactical.battle, placement.combatantId)
      return (
        target.hp > 0 &&
        (spec.geometryVersion !== 3 ||
          combatTargetUnitCategoryAllowed(spec, actor, target) ||
          (combatTargetCategories(spec).includes('ground') &&
            target.id !== actor.id &&
            isFriendlyFireAllowed(actor, target, spec.friendlyFire))) &&
        (spec.geometryVersion === 3 ||
          (isFriendlyFireAllowed(actor, target, spec.friendlyFire) &&
            (spec.geometryVersion !== 2 ||
              spec.kind !== 'unit' ||
              isTeamPolicyAllowed(actor, target, spec.teamPolicy))))
      )
    })
    .map((placement) => placement.combatantId)
    .sort(compareStableString)
}

function collectActorEffectCapabilityIssues(
  state: CombatEncounterState,
  actorId: string,
  effects: readonly CombatEffectDefinition[],
  content: CombatContentCatalog,
  issues: CombatActionIssue[],
  returnAnchor?: GridPosition,
  returnAnchors?: CombatRewindAnchors,
): void {
  returnAnchor ??= returnAnchors?.[actorId]
  const battle = state.tactical.battle
  if (
    returnAnchor &&
    effects.some((effect) => effect.type === 'return-to-turn-start' && effect.recipient === 'actor')
  ) {
    const reason = rewindLandingBlockReason(state, actorId, returnAnchor, content)
    if (reason)
      issues.push({
        code: 'requirement-not-met',
        message: `The captured Rewind tile is ${reason}.`,
      })
  }
  if (
    !returnAnchor &&
    effects.some(
      (effect) =>
        effect.type === 'return-to-turn-start' &&
        effect.recipient === 'actor' &&
        effect.anchorMode !== 'cast-position',
    )
  ) {
    const origin = state.turnOrigin
    const placement = getPlacement(state.tactical, actorId)
    const tile =
      origin && state.tactical.tiles.find((tile) => samePosition(tile.position, origin.position))
    if (
      !origin ||
      origin.combatantId !== actorId ||
      origin.turnNumber !== battle.turnNumber ||
      samePosition(origin.position, placement.position) ||
      !tile ||
      state.tactical.terrains.find((terrain) => terrain.id === tile.terrainId)?.traversalCost ==
        null ||
      getLivingOccupantId(state.tactical, origin.position) !== null ||
      !canRewindIntoTile(state, actorId, origin.position, content)
    ) {
      issues.push({
        code: 'requirement-not-met',
        message:
          'Rewind Step requires a vacant, passable tile where you started this turn, after moving away.',
      })
    }
    if (
      isAnchoredCombatSummon(state, actorId) ||
      getStatusRow(state, actorId).statuses.some(
        (status) =>
          getStatusDefinition(content, status.statusId, status.statusVersion).movement?.blocked,
      )
    )
      issues.push({
        code: 'requirement-not-met',
        message: isAnchoredCombatSummon(state, actorId)
          ? 'This summon always remains on its summoned tile.'
          : 'Root prevents Rewind Step.',
      })
  }

  if (
    !returnAnchor &&
    effects.some(
      (effect) =>
        effect.type === 'return-to-turn-start' &&
        effect.recipient === 'actor' &&
        effect.anchorMode === 'cast-position',
    ) &&
    (isAnchoredCombatSummon(state, actorId) ||
      getStatusRow(state, actorId).statuses.some(
        (status) =>
          getStatusDefinition(content, status.statusId, status.statusVersion).movement?.blocked,
      ))
  )
    issues.push({
      code: 'requirement-not-met',
      message: isAnchoredCombatSummon(state, actorId)
        ? 'This summon always remains on its summoned tile.'
        : 'Root prevents Rewind Step.',
    })
}

function collectSelfDamageIssues(
  effects: readonly CombatEffectDefinition[],
  actorId: string,
  primaryCombatantId: string | null,
  affectedCombatantIds: readonly string[],
  issues: CombatActionIssue[],
  state?: CombatEncounterState,
  tiles: readonly GridPosition[] = [],
  target?: CombatTargetSpec,
  content?: CombatContentCatalog,
): void {
  if (state?.selfDamagePolicyVersion === 1) return
  for (const effect of effects) {
    if (effect.type !== 'damage' || effect.target === 'all') continue
    const recipients =
      state && target
        ? combatEffectRecipientIds(
            state,
            actorId,
            primaryCombatantId,
            affectedCombatantIds,
            tiles,
            effect,
            target,
            content,
          )
        : resolveEffectRecipients(
            actorId,
            primaryCombatantId,
            affectedCombatantIds,
            effect.recipient,
          )
    if (recipients.includes(actorId)) {
      issues.push({
        code: 'self-damage-deferred',
        message: 'P2.3 self-damage is deferred until the self-defeat lifecycle is defined.',
      })
      return
    }
  }
}

function collectEffectRecipientIssues(
  effects: readonly CombatEffectDefinition[],
  primaryCombatantId: string | null,
  affectedCombatantIds: readonly string[],
  issues: CombatActionIssue[],
  allowsEmptyArea: boolean,
): void {
  for (const effect of effects) {
    if (effect.target !== undefined && effect.recipient !== 'primary-unit') continue
    if (effect.recipient === 'primary-unit' && !primaryCombatantId) {
      issues.push({
        code: 'effect-target-missing',
        message: 'An effect requires a primary unit target that is not available.',
      })
    }
    if (
      effect.recipient === 'affected-units' &&
      affectedCombatantIds.length === 0 &&
      !allowsEmptyArea
    ) {
      issues.push({
        code: 'effect-target-missing',
        message: 'An area effect resolves to no affected combatants.',
      })
    }
  }
}

type ElementalApplications = Map<
  string,
  {
    recipientId: string
    actorId: string
    effect: Extract<CombatEffectDefinition, { type: 'damage' }> & {
      durationTurns?: number
      potencyBasisPoints?: number
    }
    ordinal: number
    action: CombatActionDefinition
    content: CombatContentCatalog
    explicitApplication?: CapturedElementalApplication
  }
>

function isReversalDependentEffect(
  effect: CombatEffectDefinition,
  content: CombatContentCatalog,
): boolean {
  return (
    ['poison', 'burn', 'bleed', 'displace'].includes(effect.type) ||
    (effect.type === 'resource-change' && effect.delta < 0) ||
    (effect.type === 'apply-status' &&
      effect.statusId !== 'revealed' &&
      content.statuses.some(
        (status) => status.id === effect.statusId && status.polarity === 'negative',
      ))
  )
}

interface CombatEffectResolutionOptions {
  displacementOrigin?: GridPosition
  allDisplacement?: PendingCombatEffect['allDisplacement']
  reversalReactionGuard?: Pick<CombatNativeExecutionHooks, 'getGuard' | 'setGuard'>
  reversalInterruptedHit?: Map<string, boolean>
  summonDamageCommandId?: number
  attackFamily?: 'physical' | 'mystic'
  commandDamageBonuses?: readonly CombatCommandDamageBonus[]
  elementalApplications?: ElementalApplications
  capturedElementalApplications?: Readonly<Record<string, CapturedElementalApplication>>
  missedEffectOrdinalsByTarget?: CombatResistedEffectOrdinals
  skillDamage?: boolean
  groundArea?: CombatGroundAreaInstance
  preview?: boolean
  percentageRecoveryByRecipient?: Readonly<Record<string, CapturedPercentageRecovery>>
  returnAnchors?: CombatRewindAnchors
  returnAnchor?: GridPosition
  statusDurationScope?: 'rounds'
  sourceCommandVisibility?: CombatSourceCommandVisibility
  /** Native committed actor settlement retains every original ordinal. */
  actorOnly?: true
  nativeHooks?: CombatNativeExecutionHooks
  settledEffectOrdinals?: Set<number>
  copySourceStates?: Map<number, CombatEncounterState>
  deferredStatusCopy?: true
  allowEmptyCopyPreview?: true
}

/** Resolve authored tuning against the cast's identities before pending selectors are narrowed. */
function captureElementalApplication(
  state: CombatEncounterState,
  content: CombatContentCatalog,
  affectedTiles: readonly GridPosition[],
  action: CombatActionDefinition,
  actorId: string,
  primaryCombatantId: string | null,
  affectedCombatantIds: readonly string[],
  recipientId: string,
  statusId: string,
  damageOrdinal?: number,
): CapturedElementalApplication | undefined {
  const ordinal = action.effects.findIndex(
    (effect, ordinal) =>
      effect.type === 'apply-status' &&
      effect.applicationOrigin !== 'frozen-ground' &&
      effect.statusId === statusId &&
      (action.effectEligibleRecipientIds?.[ordinal] === undefined ||
        action.effectEligibleRecipientIds[ordinal]!.includes(recipientId)) &&
      (damageOrdinal === undefined ||
        !action.effectOrigins?.[damageOrdinal]?.sourceInstanceId ||
        (action.effectOrigins?.[ordinal]?.sourceInstanceId ===
          action.effectOrigins[damageOrdinal]?.sourceInstanceId &&
          action.effectOrigins?.[ordinal]?.behaviorId ===
            action.effectOrigins[damageOrdinal]?.behaviorId)) &&
      combatEffectRecipientIds(
        state,
        actorId,
        primaryCombatantId,
        affectedCombatantIds,
        affectedTiles,
        effect,
        action.target,
        content,
      ).includes(recipientId),
  )
  if (ordinal < 0) return undefined
  return {
    effect: action.effects[ordinal]!,
    timingTag: action.effectTimingTags?.[ordinal],
    timingMode: action.effectTimingModes?.[ordinal],
    effectOrigin: action.effectOrigins?.[ordinal],
  }
}

/** Preview and commit run this exact immutable sequence, including consumptions and failed pushes. */
function settleElementalApplications(
  state: CombatEncounterState,
  elementalApplications: ElementalApplications,
  options: CombatEffectResolutionOptions = {},
) {
  let nextState = state
  const events: CombatResolutionEvent[] = []
  const projections: CombatEffectProjection[] = []
  for (const {
    recipientId,
    actorId,
    effect,
    ordinal,
    action,
    content,
    explicitApplication,
  } of elementalApplications.values()) {
    if (getCombatant(nextState.tactical.battle, recipientId).hp <= 0) continue
    const statusId = elementalStatusId(effect)!
    const explicit = explicitApplication?.effect
    const tuning = (
      state.elementalDamagePolicyVersion === 2
        ? (explicit ?? {})
        : { ...(explicit ?? {}), ...effect }
    ) as CombatEffectDefinition &
      CombatStatusTuning & {
        durationTurns?: number
        potencyBasisPoints?: number
      }
    const application = {
      ...combatStatusTuning(tuning),
      type: 'apply-status' as const,
      recipient: 'primary-unit' as const,
      statusId,
      stacks: 1,
      durationTurns:
        state.elementalDamagePolicyVersion !== 2 && effect.durationTurns && effect.durationTurns > 0
          ? effect.durationTurns
          : explicit && 'durationTurns' in explicit && explicit.durationTurns
            ? explicit.durationTurns
            : 2,
      ...(['wet', 'conductive'].includes(statusId)
        ? { potencyBasisPoints: tuning.potencyBasisPoints ?? 2000 }
        : {}),
    }
    const modes = nextState.effectTimingPolicy?.modes ?? {}
    const timingTag = explicitApplication?.timingTag ?? statusId
    const instant = explicitApplication?.timingMode
      ? explicitApplication.timingMode === 'instant'
      : !nextState.effectTimingPolicy ||
        modes[timingTag] === undefined ||
        modes[timingTag] === 'instant'
    const applied = resolveActionEffects(
      nextState,
      actorId,
      recipientId,
      [recipientId],
      [],
      {
        ...action,
        effects: [application],
        effectOrigins: [explicitApplication?.effectOrigin ?? action.effectOrigins?.[ordinal]],
        effectTimingTags: [timingTag],
        effectTimingModes: [explicitApplication?.timingMode],
        effectEligibleRecipientIds: undefined,
        groundArea: undefined,
      },
      content,
      undefined,
      undefined,
      instant,
      undefined,
      undefined,
      {
        skillDamage: options.skillDamage,
        preview: options.preview,
        nativeHooks: options.nativeHooks,
        groundArea: options.groundArea,
      },
    )
    nextState = applied.state
    events.push(...applied.events)
    projections.push(
      ...applied.projections.map((projection) => ({ ...projection, effectOrdinal: ordinal })),
    )
  }
  return { state: nextState, events, projections }
}

function resolveCombatActionActorAttempt(
  state: CombatEncounterState,
  actorId: string,
  action: CombatActionDefinition,
  content: CombatContentCatalog,
  resolvingPending: boolean,
  options: CombatEffectResolutionOptions,
): CombatResolutionTransition {
  let nextState = state
  const events: CombatResolutionEvent[] = []
  if (
    state.elementalDamagePolicyVersion === 1 &&
    !resolvingPending &&
    !options.groundArea &&
    action.effects.some((effect) => effect.type === 'damage' && effect.element === 'fire')
  ) {
    const cleansed = observeCombatNativeMutation(
      options.preview ? undefined : options.nativeHooks,
      nextState,
      removeGameplayTags(nextState, actorId, actorId, action.id, ['Frozen'], content),
      { actionId: action.id, triggeringCombatantId: actorId, affectedCombatantIds: [actorId] },
    )
    nextState = cleansed.state
    events.push(...cleansed.events)
  }
  if (
    !options.groundArea &&
    action.effects.some((effect) => effect.type === 'damage' && effect.amount > 0)
  ) {
    const revealed = observeCombatNativeMutation(
      options.preview ? undefined : options.nativeHooks,
      nextState,
      removeGameplayTags(nextState, actorId, actorId, action.id, ['Invisible'], content),
      { actionId: action.id, triggeringCombatantId: actorId, affectedCombatantIds: [actorId] },
    )
    nextState = revealed.state
    events.push(...revealed.events)
  }
  return { state: nextState, events }
}

/** Private probability planning for Copy packets after earlier authored effects. */
export function forecastCombatStatusCopySources(
  state: CombatEncounterState,
  action: CombatActionDefinition,
  evaluation: CombatActionEvaluation,
  content: CombatContentCatalog,
  missedEffectOrdinalsByTarget?: CombatResistedEffectOrdinals,
): ReadonlyMap<number, CombatEncounterState> {
  const sources = new Map<number, CombatEncounterState>()
  if (!evaluation.actorId) return sources
  resolveActionEffects(
    state,
    evaluation.actorId,
    evaluation.primaryCombatantId,
    evaluation.affectedCombatantIds,
    evaluation.affectedTiles,
    action,
    content,
    undefined,
    undefined,
    false,
    undefined,
    undefined,
    {
      preview: true,
      allowEmptyCopyPreview: true,
      copySourceStates: sources,
      missedEffectOrdinalsByTarget,
    },
  )
  return sources
}

function resolveActionEffects(
  state: CombatEncounterState,
  actorId: string,
  primaryCombatantId: string | null,
  affectedCombatantIds: readonly string[],
  affectedTiles: readonly GridPosition[],
  action: CombatActionDefinition,
  content: CombatContentCatalog,
  missedCombatantIds?: ReadonlySet<string>,
  criticalEffectOrdinalsByTarget?: ReadonlyMap<string, ReadonlySet<number>>,
  resolvingPending = false,
  resistedEffectOrdinalsByTarget?: CombatResistedEffectOrdinals,
  percentageCommand?: { commandId: number; damageEffectOrdinal: number },
  options: CombatEffectResolutionOptions = {},
): CombatResolutionTransition & {
  projections: CombatEffectProjection[]
  terrain: CombatTerrainProjection[]
} {
  action = captureAttackTagDamage(state, action, content, Boolean(options.groundArea), actorId)
  options = {
    ...options,
    commandDamageBonuses: action.commandDamageBonuses,
    attackFamily: action.tags.includes('mystic')
      ? 'mystic'
      : action.tags.includes('physical')
        ? 'physical'
        : options.attackFamily,
    skillDamage:
      options.skillDamage ?? !['basic-attack', 'basic-action'].includes(action.sourceType),
  }
  const recipientsFor = (effect: CombatEffectDefinition) =>
    combatEffectRecipientIds(
      state,
      actorId,
      primaryCombatantId,
      affectedCombatantIds,
      affectedTiles,
      effect,
      action.target,
      content,
      resolvingPending,
    ).filter(
      (id) =>
        effect.type !== 'return-to-turn-start' ||
        effect.target === undefined ||
        !options.returnAnchors ||
        Object.hasOwn(options.returnAnchors, id),
    )
  const allocated =
    options.summonDamageCommandId === undefined &&
    action.effects.some((effect) => ['damage', 'poison', 'bleed', 'burn'].includes(effect.type))
      ? allocateSummonDamageCommand(state, actorId, content)
      : { state, commandId: options.summonDamageCommandId }
  options.summonDamageCommandId = allocated.commandId
  let nextState = allocated.state
  const events: CombatResolutionEvent[] = []
  const projections: CombatEffectProjection[] = []
  const terrain: CombatTerrainProjection[] = []
  const stormRecipients = new Set<string>()
  const interceptedHit = options.reversalInterruptedHit ?? new Map<string, boolean>()
  const precedingDamageOrdinalByRecipient = new Map<string, number>()
  let reversalDefeatedActor = false
  const elementalApplications: ElementalApplications = options.elementalApplications ?? new Map()
  const attempt = resolveCombatActionActorAttempt(
    nextState,
    actorId,
    combatGroundSourceAction(action),
    content,
    resolvingPending,
    options,
  )
  nextState = options.preview
    ? attempt.state
    : recordCombatReversalOffense(attempt.state, actorId, combatGroundSourceAction(action))
  events.push(...attempt.events)
  const groundPercentageEffects: { effect: CombatEffectDefinition; ordinal: number }[] = []
  let skillPacketCommandId: number | undefined
  let reversalAttackCommandId: number | undefined
  let commandId = percentageCommand?.commandId
  if (
    !options.groundArea &&
    !resolvingPending &&
    action.effects.some(
      (effect) =>
        isPercentageDotEffect(effect) && (!options.actorOnly || effect.recipient === 'actor'),
    )
  ) {
    const allocated = allocatePercentageDotCommand(nextState, action)
    nextState = allocated.state
    commandId = allocated.commandId
  }
  const originalDamageEvents: CombatResolutionEvent[] = []
  const resolvedDamageOrdinals: number[] = []
  // Caster/ally HP recovery attached to a hostile attack is a payoff of a hit,
  // not an independent cast benefit. Use the original recipients and exact packet
  // miss/eligibility masks: a killing or Barrier-absorbed hit still qualifies.
  const independentlyHostile = action.effects.some(
    (effect) =>
      effect.type === 'damage' &&
      effect.target !== undefined &&
      recipientsFor(effect).some((id) => {
        const unit = state.tactical.battle.combatants.find((candidate) => candidate.id === id)
        return (
          unit && unit.hp > 0 && unit.teamId !== getCombatant(state.tactical.battle, actorId).teamId
        )
      }),
  )
  const emptyGroundCast =
    !independentlyHostile &&
    state.modularSkillPolicyVersion === 1 &&
    (action.target.kind === 'ground-tile' || action.target.kind === 'empty-tile') &&
    !affectedCombatantIds.some((id) => {
      const unit = state.tactical.battle.combatants.find((candidate) => candidate.id === id)
      return (
        unit && unit.hp > 0 && unit.teamId !== getCombatant(state.tactical.battle, actorId).teamId
      )
    })
  const secondaryHealingNeedsHit =
    !resolvingPending &&
    !emptyGroundCast &&
    (combatTargetAllowsHostileHit(action.target) || independentlyHostile) &&
    action.effects.some(
      (effect) =>
        effect.type === 'healing' ||
        (effect.type === 'percentage-recovery' && effect.resource === 'hp'),
    ) &&
    action.effects.some((effect) => effect.type === 'damage' && effect.recipient !== 'actor')
  const secondaryHealingHasHit =
    !secondaryHealingNeedsHit ||
    action.effects.some(
      (effect, ordinal) =>
        effect.type === 'damage' &&
        effect.recipient !== 'actor' &&
        recipientsFor(effect).some((id) => {
          const target = state.tactical.battle.combatants.find((unit) => unit.id === id)
          return (
            target &&
            target.hp > 0 &&
            target.teamId !== getCombatant(state.tactical.battle, actorId).teamId &&
            !missedCombatantIds?.has(id) &&
            !options.missedEffectOrdinalsByTarget?.get(id)?.has(ordinal) &&
            (action.effectEligibleRecipientIds?.[ordinal] === undefined ||
              action.effectEligibleRecipientIds[ordinal]!.includes(id)) &&
            !airborneEffectGroundMiss(state, action, effect, id, content)
          )
        }),
    )
  function hasQualifyingBlindsideHit(
    effect: Extract<CombatEffectDefinition, { type: 'apply-status' }>,
    recipientId?: string,
  ): boolean {
    return action.effects.some(
      (hit, hitOrdinal) =>
        hit.type === 'damage' &&
        hit.amount > 0 &&
        recipientsFor(hit).some((targetId) => {
          if (
            (recipientId !== undefined && targetId !== recipientId) ||
            (action.effectEligibleRecipientIds?.[hitOrdinal] !== undefined &&
              !action.effectEligibleRecipientIds[hitOrdinal]!.includes(targetId)) ||
            targetId === actorId ||
            missedCombatantIds?.has(targetId) ||
            resistedEffectOrdinalsByTarget?.get(targetId)?.has(hitOrdinal) ||
            airborneEffectGroundMiss(nextState, action, hit, targetId, content)
          )
            return false
          const actor = getCombatant(nextState.tactical.battle, actorId)
          const target = getCombatant(nextState.tactical.battle, targetId)
          if (target.hp <= 0 || actor.teamId === target.teamId) return false
          const source = getPlacement(nextState.tactical, actorId)
          const placement = getPlacement(nextState.tactical, targetId)
          const relation = classifyFacingRelation(
            placement.position,
            placement.facing,
            source.position,
            nextState.tactical.topology,
          )
          return (
            relation !== 'front' &&
            (effect.blindsideModifiersBasisPoints ?? DEFAULT_BLINDSIDE_MODIFIERS)[relation] > 10000
          )
        }),
    )
  }
  for (const [effectOrdinal, authoredEffect] of action.effects.entries()) {
    const effect = withPairedCombatStatusDefaults(
      authoredEffect,
      state.pairedStatusPolicyVersion === 1,
      state.pairedStatusPolicyVersion === 1 &&
        authoredEffect.type === 'apply-status' &&
        ['reckless', 'fortified'].includes(authoredEffect.statusId)
        ? content.statuses.find((status) => status.id === authoredEffect.statusId)
        : undefined,
    )
    if (reversalDefeatedActor) break
    if (options.groundArea?.contactPolicyVersion === 1 && primaryCombatantId) {
      const livePosition = nextState.tactical.placements.find(
        (row) => row.combatantId === primaryCombatantId,
      )?.position
      if (
        !livePosition ||
        !options.groundArea.tiles.some((tile) => samePosition(tile, livePosition))
      )
        break
    }
    if (isAttackTag(effect)) continue
    const allDisplacement =
      options.allDisplacement ??
      (effect.type === 'displace' && state.displacementOriginPolicyVersion === 1
        ? {
            position: {
              ...(options.displacementOrigin ??
                options.groundArea?.displacementOrigin ??
                options.groundArea?.caster.placement.position ??
                getPlacement(state.tactical, actorId).position),
            },
            facing:
              options.groundArea?.caster.placement.facing ??
              getPlacement(state.tactical, actorId).facing,
            ...(options.displacementOrigin || options.groundArea?.displacementOrigin
              ? { groundAnchor: true as const }
              : {}),
          }
        : effect.type === 'displace' &&
            effect.target === 'all' &&
            action.target.allTargetPolicyVersion === 1
          ? {
              position: { ...getPlacement(nextState.tactical, actorId).position },
              facing: getPlacement(nextState.tactical, actorId).facing,
            }
          : undefined)
    const effectTiles =
      !resolvingPending && effect.target === 'all'
        ? state.tactical.tiles.map((tile) => tile.position)
        : !resolvingPending && effect.target === 'self'
          ? [getPlacement(state.tactical, actorId).position]
          : affectedTiles
    if (
      !secondaryHealingHasHit &&
      (effect.type === 'healing' ||
        (effect.type === 'percentage-recovery' && effect.resource === 'hp'))
    )
      continue
    if (options.actorOnly) {
      if (getCombatant(nextState.tactical.battle, actorId).hp <= 0) break
      if (
        effect.recipient !== 'actor' ||
        (effect.type === 'apply-status' && effect.statusId === 'blindside')
      )
        continue
      const capabilityIssues: CombatActionIssue[] = []
      collectActorEffectCapabilityIssues(
        nextState,
        actorId,
        [effect],
        content,
        capabilityIssues,
        options.returnAnchor,
      )
      collectSelfDamageIssues([effect], actorId, null, [], capabilityIssues, nextState)
      if (capabilityIssues.length) continue
    }
    const firstEvent = events.length
    const firstProjection = projections.length
    try {
      if (
        state.displacementPolicyVersion === 1 &&
        effect.type === 'apply-status' &&
        effect.statusId === 'displaced'
      )
        continue
      if (options.groundArea && isPercentageDotEffect(effect)) {
        groundPercentageEffects.push({ effect, ordinal: effectOrdinal })
        continue
      }
      if (
        !resolvingPending &&
        state.blindsideActivationPolicyVersion === 1 &&
        effect.type === 'apply-status' &&
        effect.statusId === 'blindside' &&
        effect.recipient === 'actor' &&
        !hasQualifyingBlindsideHit(effect)
      )
        continue
      // Only overlapping identities defer to positive damage settlement; unrelated authored
      // recipients retain their own application and timing.
      const effectRecipientIds = (
        effect.recipient === 'affected-tiles' ? [] : recipientsFor(effect)
      ).filter(
        (recipientId) =>
          (action.effectEligibleRecipientIds?.[effectOrdinal] === undefined ||
            action.effectEligibleRecipientIds[effectOrdinal]!.includes(recipientId)) &&
          !(
            !resolvingPending &&
            state.blindsideActivationPolicyVersion === 1 &&
            effect.type === 'apply-status' &&
            effect.statusId === BLINDSIDE_DEBUFF_STATUS_ID &&
            !hasQualifyingBlindsideHit(effect, recipientId)
          ) &&
          !(
            state.elementalDamagePolicyVersion !== undefined &&
            effect.type === 'apply-status' &&
            effect.applicationOrigin !== 'frozen-ground' &&
            action.effects.some(
              (hit) =>
                hit.type === 'damage' &&
                elementalStatusId(hit) === effect.statusId &&
                recipientsFor(hit).includes(recipientId),
            )
          ),
      )
      // A new authored Damage owns the following add-ons, even when it is queued.
      if (effect.type === 'damage')
        for (const recipientId of effectRecipientIds) {
          interceptedHit.set(recipientId, false)
          precedingDamageOrdinalByRecipient.set(recipientId, effectOrdinal)
        }
      const dependent = isReversalDependentEffect(effect, content)
      if (effect.type === 'apply-status' && !effectRecipientIds.length) continue
      if (effect.type === 'sensory') {
        throw new TypeError('Sensory must be materialized before legacy effect resolution.')
      }
      if (effect.type === 'copy-statuses' && effectRecipientIds.length) {
        const copyRecipients = effectRecipientIds.filter(
          (id) =>
            !missedCombatantIds?.has(id) &&
            !options.missedEffectOrdinalsByTarget?.get(id)?.has(effectOrdinal) &&
            !resistedEffectOrdinalsByTarget?.get(id)?.has(effectOrdinal) &&
            !airborneEffectGroundMiss(nextState, action, effect, id, content),
        )
        if (copyRecipients.length) {
          const mode =
            action.effectTimingModes?.[effectOrdinal] ??
            combatEffectTimingMode(
              state.effectTimingPolicy,
              combatActionEffectTimingTag(state, effect, action.effectTimingTags?.[effectOrdinal]),
            )
          const deferred = !resolvingPending && effectOrdinal > 0 && mode !== 'instant'
          // Newly valid nonfirst Copy follows this command's already queued prefix.
          // The real queue resolves those rows in order, using live donor state at activation.
          let source = nextState
          if (deferred) {
            const activationRound =
              state.tactical.battle.round + combatEffectTimingRoundOffset(mode)
            const prefix = (nextState.pendingEffects ?? [])
              .slice(state.pendingEffects?.length ?? 0)
              .filter(
                (pending) =>
                  pending.actorId === actorId &&
                  pending.actionId === action.id &&
                  pending.activationRound <= activationRound,
              )
              // Stable sort retains authored order within each activation round.
              .sort((left, right) => left.activationRound - right.activationRound)
            for (const pending of prefix) {
              if (pending.effect.type === 'copy-statuses') continue
              source = resolveActionEffects(
                source,
                actorId,
                pending.recipientIds[0] ?? null,
                pending.recipientIds,
                pending.affectedTiles,
                {
                  ...action,
                  groundArea: undefined,
                  effects: [pending.effect],
                  effectEligibleRecipientIds: undefined,
                  effectTimingModes: undefined,
                  effectTimingTags: [pending.timingTag],
                  effectOrigins: [pending.effectOrigin],
                },
                pending.content,
                undefined,
                undefined,
                true,
                undefined,
                undefined,
                {
                  preview: true,
                  statusDurationScope: pending.statusDurationScope,
                  sourceCommandVisibility: pending.sourceCommandVisibility,
                  allDisplacement: pending.allDisplacement,
                },
              ).state
            }
          }
          const plan = planCombatStatusCopies(
            source,
            actorId,
            copyRecipients[0]!,
            effect,
            content,
            options.statusDurationScope,
          )
          const empty =
            !plan.copies.length && !plan.poisons.length && !plan.burns.length && !plan.bleed.length
          if (empty && options.allowEmptyCopyPreview) continue
          if (empty && effect.allowNoEligibleEffects !== true) {
            if (
              !options.preview &&
              ((effectOrdinal > 0 && !resolvingPending) || options.deferredStatusCopy)
            )
              continue
            throw new CombatStatusCopyEligibilityError(
              'Status copying requires eligible active statuses.',
            )
          }
          if (!empty) options.copySourceStates?.set(effectOrdinal, source)
        }
      }

      if (
        !resolvingPending &&
        (isPercentageDotEffect(effect) ||
          (action.effectTimingModes?.[effectOrdinal] ??
            combatEffectTimingMode(
              state.effectTimingPolicy,
              combatActionEffectTimingTag(state, effect, action.effectTimingTags?.[effectOrdinal]),
            )) !== 'instant')
      ) {
        const recipientIds = (
          effect.recipient === 'affected-tiles' ? [] : effectRecipientIds
        ).filter(
          (id) =>
            !(dependent && id !== actorId && interceptedHit.get(id)) &&
            !missedCombatantIds?.has(id) &&
            !(
              airborneEffectGroundMiss(nextState, action, effect, id, content) &&
              !(
                state.elementalDamagePolicyVersion === 2 &&
                effect.recipient === 'actor' &&
                isCleanseChilledEffect(effect)
              )
            ) &&
            !options.missedEffectOrdinalsByTarget?.get(id)?.has(effectOrdinal) &&
            !(
              resistedEffectOrdinalsByTarget?.get(id)?.has(effectOrdinal) &&
              (effect.type !== 'damage' || state.elementalDamagePolicyVersion === undefined)
            ),
        )
        if (
          !recipientIds.length &&
          effect.type !== 'create-terrain' &&
          !hasCurrentFireTileEffect(state, effect, effectTiles)
        )
          continue
        if (
          (nextState.skillPacketPolicyVersion === 1 ||
            nextState.elementalDamagePolicyVersion !== undefined) &&
          skillPacketCommandId === undefined
        ) {
          skillPacketCommandId = nextState.nextSkillPacketCommandId ?? 1
          if (
            !Number.isSafeInteger(skillPacketCommandId) ||
            skillPacketCommandId >= Number.MAX_SAFE_INTEGER
          )
            throw new RangeError('Packet command sequence overflow.')
          nextState = { ...nextState, nextSkillPacketCommandId: skillPacketCommandId + 1 }
        }

        if (skillPacketCommandId === undefined && reversalAttackCommandId === undefined) {
          reversalAttackCommandId = nextState.nextReversalAttackCommandId ?? 1
          if (
            !Number.isSafeInteger(reversalAttackCommandId) ||
            reversalAttackCommandId >= Number.MAX_SAFE_INTEGER
          )
            throw new RangeError('Reversal attack sequence overflow.')
          nextState = {
            ...nextState,
            nextReversalAttackCommandId: reversalAttackCommandId + 1,
          }
        }
        nextState = {
          ...nextState,
          pendingEffects: [
            ...(nextState.pendingEffects ?? []),
            {
              actorId,
              ...(effect.type === 'damage'
                ? { reversalDamageOrdinal: effectOrdinal }
                : dependent
                  ? {
                      reversalBoundDamageOrdinalsByRecipient: Object.fromEntries(
                        recipientIds.flatMap((id) => {
                          const damageOrdinal = precedingDamageOrdinalByRecipient.get(id)
                          return damageOrdinal === undefined ? [] : [[id, damageOrdinal]]
                        }),
                      ),
                    }
                  : {}),
              ...(reversalAttackCommandId === undefined ? {} : { reversalAttackCommandId }),
              ...(options.summonDamageCommandId === undefined
                ? {}
                : { summonDamageCommandId: options.summonDamageCommandId }),
              ...(options.attackFamily ? { attackFamily: options.attackFamily } : {}),
              ...(options.nativeHooks?.commandFacts?.(action.id)
                ? {
                    abilityCommandFacts: JSON.parse(
                      JSON.stringify(options.nativeHooks.commandFacts(action.id)),
                    ),
                  }
                : {}),
              ...(effect.type === 'damage' && options.skillDamage === false
                ? { skillDamage: false }
                : {}),
              ...(state.airbornePolicyVersion === 1 &&
              action.groundTargetedRecipientIds === undefined &&
              action.target.kind === 'ground-tile' &&
              effect.target === undefined
                ? { groundTargeted: true as const }
                : state.airbornePolicyVersion === 1 &&
                    recipientIds.some((id) => effectUsesGroundDelivery(action, effect, id))
                  ? {
                      groundTargetedRecipientIds: recipientIds.filter((id) =>
                        effectUsesGroundDelivery(action, effect, id),
                      ),
                    }
                  : {}),
              ...(skillPacketCommandId !== undefined ? { skillPacketCommandId } : {}),
              ...(commandId !== undefined &&
              (isPercentageDotEffect(effect) || effect.type === 'damage')
                ? {
                    percentageDotCommandId: commandId,
                    ...(effect.type === 'damage'
                      ? { percentageDotDamageEffectOrdinal: effectOrdinal }
                      : {}),
                  }
                : {}),
              ...(['apply-status', 'copy-statuses', 'endure'].includes(effect.type) ||
              (effect.type === 'barrier-change' && effect.durationTurns !== undefined)
                ? { statusDurationScope: 'rounds' as const }
                : {}),
              sourceCommandVisibility: combatSourceCommandVisibility(state, actorId),
              criticalRecipientIds: recipientIds.filter((id) =>
                criticalEffectOrdinalsByTarget?.get(id)?.has(effectOrdinal),
              ),
              ...(action.commandDamageBonuses && effect.type === 'damage'
                ? {
                    commandDamageBonuses: action.commandDamageBonuses.map((bonus) => ({
                      ...bonus,
                    })),
                  }
                : {}),
              actionId: action.id,
              ...(allDisplacement ? { allDisplacement } : {}),
              ...(action.effectTimingModes?.[effectOrdinal]
                ? { timingMode: action.effectTimingModes[effectOrdinal] }
                : {}),
              ...(state.displacementPolicyVersion === 1 && effect.type === 'displace'
                ? { timingTag: currentCombatEffectTimingTag(effect) }
                : action.effectTimingTags?.[effectOrdinal]
                  ? { timingTag: action.effectTimingTags[effectOrdinal] }
                  : {}),
              ...(action.effectOrigins?.[effectOrdinal]
                ? { effectOrigin: { ...action.effectOrigins[effectOrdinal] } }
                : {}),
              ...(effect.type === 'copy-statuses'
                ? effectOrdinal > 0
                  ? { copyEffectOrdinal: effectOrdinal }
                  : {
                      copySource: captureStatusCopySource(
                        nextState,
                        effect.mode === 'amplify' ? recipientIds[0]! : actorId,
                      ),
                    }
                : {}),
              ...(effect.type === 'percentage-recovery' ||
              (effect.type === 'resource-change' && effect.basis === 'maximum-mp-percent')
                ? {
                    percentageRecoveryByRecipient: Object.fromEntries(
                      recipientIds.map((id) => [
                        id,
                        capturePercentageRecovery(state, id, effect, content),
                      ]),
                    ),
                  }
                : {}),
              ...(state.elementalDamagePolicyVersion !== undefined && elementalStatusId(effect)
                ? {
                    elementalResistedRecipientIds: recipientIds.filter((id) =>
                      resistedEffectOrdinalsByTarget?.get(id)?.has(effectOrdinal),
                    ),
                    elementalApplicationsByRecipient: Object.fromEntries(
                      recipientIds.flatMap((id) => {
                        const application = captureElementalApplication(
                          state,
                          content,
                          affectedTiles,
                          action,
                          actorId,
                          primaryCombatantId,
                          affectedCombatantIds,
                          id,
                          elementalStatusId(effect)!,
                          effectOrdinal,
                        )
                        return application ? [[id, JSON.parse(JSON.stringify(application))]] : []
                      }),
                    ),
                  }
                : {}),
              effect: JSON.parse(JSON.stringify(effect)) as CombatEffectDefinition,
              recipientIds,
              affectedTiles: effectTiles.map((tile) => ({ ...tile })),
              activationRound:
                state.tactical.battle.round +
                Math.max(
                  combatEffectTimingRoundOffset(
                    action.effectTimingModes?.[effectOrdinal] ??
                      combatEffectTimingMode(
                        state.effectTimingPolicy,
                        combatActionEffectTimingTag(
                          state,
                          effect,
                          action.effectTimingTags?.[effectOrdinal],
                        ),
                      ),
                  ),
                  isPercentageDotEffect(effect)
                    ? Math.max(
                        0,
                        ...action.effects.map((damage, ordinal) =>
                          damage.type === 'damage'
                            ? combatEffectTimingRoundOffset(
                                action.effectTimingModes?.[ordinal] ??
                                  combatEffectTimingMode(
                                    state.effectTimingPolicy,
                                    action.effectTimingTags?.[ordinal] ?? 'damage',
                                  ),
                              )
                            : 0,
                        ),
                      )
                    : 0,
                ),
              ...(effect.type === 'return-to-turn-start' && effect.anchorMode === 'cast-position'
                ? effect.target !== undefined
                  ? {
                      returnAnchors: copyCombatRewindAnchors(
                        Object.fromEntries(
                          recipientIds.map((id) => [
                            id,
                            options.returnAnchors?.[id] ??
                              (id === actorId && options.returnAnchor
                                ? options.returnAnchor
                                : getPlacement(state.tactical, id).position),
                          ]),
                        ),
                      ),
                    }
                  : {
                      returnAnchor: {
                        ...(options.returnAnchors?.[actorId] ??
                          options.returnAnchor ??
                          getPlacement(state.tactical, actorId).position),
                      },
                    }
                : {}),
              content: JSON.parse(JSON.stringify(content)) as CombatContentCatalog,
              ...(state.turnOrigin
                ? {
                    turnOrigin: { ...state.turnOrigin, position: { ...state.turnOrigin.position } },
                  }
                : {}),
            },
          ],
        }
        if (commandId !== undefined && effect.type === 'damage') {
          nextState = {
            ...nextState,
            percentageDotCommands: nextState.percentageDotCommands!.map((row) =>
              row.id === commandId
                ? {
                    ...row,
                    outstandingDamageEffectOrdinals: [
                      ...row.outstandingDamageEffectOrdinals,
                      effectOrdinal,
                    ],
                  }
                : row,
            ),
          }
        }
        if (effect.type === 'create-terrain') {
          for (const position of effectTiles) {
            const projected = setTerrainOverlay(
              nextState,
              position,
              'frozen',
              actorId,
              action.id,
              effect.skillApSurcharge,
            )
            for (const event of projected.events)
              if (event.event === 'terrain_overlay_changed')
                terrain.push({
                  ...(event.skillApSurcharge === undefined
                    ? {}
                    : { skillApSurcharge: event.skillApSurcharge }),
                  position: event.position,
                  before: event.before,
                  after: event.after,
                  remainingRoundBoundaries: event.remainingRoundBoundaries,
                  ...(event.frozenGroundPolicyVersion === 1
                    ? { frozenGroundPolicyVersion: 1 as const }
                    : {}),
                  activationRound: nextState.pendingEffects!.at(-1)!.activationRound,
                })
          }
        }
        // Percentage DoTs stage even instant applications until original command damage is
        // known. This scheduled ordinal remains authoritative for the settled provenance.
        if (isPercentageDotEffect(effect)) options.settledEffectOrdinals?.add(effectOrdinal)
        const latestPending = nextState.pendingEffects![nextState.pendingEffects!.length - 1]!
        const pendingRows = pendingCombatStatusRows({
          tactical: nextState.tactical,
          pendingEffects: [latestPending],
        })
        if (
          effect.type !== 'create-terrain' &&
          latestPending.activationRound > state.tactical.battle.round
        )
          for (const { combatantId, status } of pendingCombatStatusRows({
            tactical: nextState.tactical,
            pendingEffects: [latestPending],
          }))
            projections.push({
              effectType: effect.type,
              combatantId,
              before: 'none',
              after: 'pending',
              activationRound: status.activationRound,
              statusId: status.statusId,
              ...(status.statusId === 'suppress'
                ? { potencyBasisPoints: status.potencyBasisPoints ?? DEFAULT_SUPPRESS_BASIS_POINTS }
                : {}),
              ...(status.durationScope ? { durationScope: status.durationScope } : {}),
              ...(status.remainingOwnerTurnEnds === undefined
                ? {}
                : { remainingOwnerTurnEnds: status.remainingOwnerTurnEnds }),
              ...(status.remainingRoundBoundaries === undefined
                ? {}
                : { remainingRoundBoundaries: status.remainingRoundBoundaries }),
            })
        for (const targetCombatantId of latestPending.activationRound > state.tactical.battle.round
          ? recipientIds.length
            ? recipientIds
            : [null]
          : []) {
          const timing = pendingRows.find((row) => row.combatantId === targetCombatantId)?.status
          const strength = timing
            ? combatEffectStrength(timing.statusId, {
                ...timing,
                ...(timing.statusId === 'counter' && state.reflectBarrierPolicyVersion === 1
                  ? { reflectBarrierPolicyVersion: 1 }
                  : {}),
                ...(timing.recovery
                  ? {
                      recoveryAmountPerApplication:
                        timing.recovery.basis === 'flat'
                          ? timing.recovery.amountPerApplication
                          : timing.recovery.capture?.amountPerApplication,
                    }
                  : {}),
                ...(timing.endure
                  ? { endureReleaseBasisPoints: timing.endure.releaseBasisPoints }
                  : {}),
              })
            : undefined
          events.push({
            event: 'effect_pending',
            actionId: action.id,
            sourceCombatantId: actorId,
            targetCombatantId,
            effectTag: combatEffectTimingTag(effect),
            ...(strength ? { effectStrength: strength } : {}),
            ...(effect.type === 'apply-status' && effect.statusId === 'suppress'
              ? {
                  potencyBasisPoints:
                    (effect as typeof effect & { potencyBasisPoints?: number })
                      .potencyBasisPoints ?? DEFAULT_SUPPRESS_BASIS_POINTS,
                }
              : {}),
            activationRound: latestPending.activationRound,
            ...(timing?.remainingOwnerTurnEnds === undefined
              ? {}
              : { remainingOwnerTurnEnds: timing.remainingOwnerTurnEnds }),
            ...(timing?.remainingRoundBoundaries === undefined
              ? {}
              : { remainingRoundBoundaries: timing.remainingRoundBoundaries }),
            ...(timing?.recoveryApplications
              ? { recoveryApplications: timing.recoveryApplications }
              : {}),
            ...(timing?.durationScope ? { durationScope: timing.durationScope } : {}),
          })
        }
        continue
      }
      if (
        effect.type === 'create-terrain' ||
        (effect.type === 'damage' && effect.element === 'fire')
      ) {
        for (const position of effectTiles) {
          const iceAreas =
            state.elementalDamagePolicyVersion !== undefined
              ? (nextState.groundAreas ?? []).filter(
                  (area) =>
                    area.contactPolicyVersion !== 1 &&
                    area.activationRound <= nextState.tactical.battle.round &&
                    area.expiresAtRound > nextState.tactical.battle.round &&
                    area.visualPresetId === 'frost' &&
                    area.entryEffects.some(
                      (entry) => entry.type === 'apply-status' && entry.statusId === 'frozen',
                    ) &&
                    area.tiles.some((tile) => samePosition(tile, position)) &&
                    !area.steamTiles?.some((tile) => samePosition(tile, position)),
                )
              : []
          if (
            effect.type !== 'create-terrain' &&
            terrainOverlayAt(nextState, position)?.kind !== 'frozen' &&
            !iceAreas.length
          )
            continue
          const priorOverlay = terrainOverlayAt(nextState, position)
          const changed = setTerrainOverlay(
            nextState,
            position,
            effect.type === 'create-terrain' ? 'frozen' : 'steam',
            actorId,
            action.id,
            effect.type === 'create-terrain' ? effect.skillApSurcharge : undefined,
          )
          nextState = changed.state
          if (effect.type === 'damage' && iceAreas.length) {
            const ids = new Set(iceAreas.map((area) => area.id))
            const remaining = Math.max(
              ...iceAreas.map((area) => area.expiresAtRound - nextState.tactical.battle.round),
              priorOverlay?.remainingRoundBoundaries ?? 0,
            )
            nextState = {
              ...nextState,
              terrainOverlays: nextState.terrainOverlays!.map((overlay) =>
                samePosition(overlay.position, position)
                  ? { ...overlay, remainingRoundBoundaries: remaining }
                  : overlay,
              ),
              groundAreas: nextState.groundAreas!.map((area) =>
                ids.has(area.id)
                  ? { ...area, steamTiles: [...(area.steamTiles ?? []), { ...position }] }
                  : area,
              ),
            }
            for (const event of changed.events)
              if (event.event === 'terrain_overlay_changed')
                event.remainingRoundBoundaries = remaining
          }
          events.push(...changed.events)
          for (const event of changed.events)
            if (event.event === 'terrain_overlay_changed') {
              terrain.push({
                ...(event.skillApSurcharge === undefined
                  ? {}
                  : { skillApSurcharge: event.skillApSurcharge }),
                position: event.position,
                before: event.before,
                after: event.after,
                remainingRoundBoundaries: event.remainingRoundBoundaries,
                ...(event.frozenGroundPolicyVersion === 1
                  ? { frozenGroundPolicyVersion: 1 as const }
                  : {}),
              })
            }
        }
        if (effect.type === 'create-terrain') continue
      }
      for (const recipientId of effectRecipientIds) {
        if (reversalDefeatedActor) break
        if (dependent && recipientId !== actorId && interceptedHit.get(recipientId)) continue
        // Engine-owned target roll gates every unit effect, not just damage packets.
        if (
          missedCombatantIds?.has(recipientId) ||
          (airborneEffectGroundMiss(nextState, action, effect, recipientId, content) &&
            !(
              state.elementalDamagePolicyVersion === 2 &&
              effect.recipient === 'actor' &&
              isCleanseChilledEffect(effect)
            )) ||
          options.missedEffectOrdinalsByTarget?.get(recipientId)?.has(effectOrdinal) ||
          (resistedEffectOrdinalsByTarget?.get(recipientId)?.has(effectOrdinal) &&
            (effect.type !== 'damage' || state.elementalDamagePolicyVersion === undefined))
        )
          continue
        if (effect.type === 'copy-statuses') {
          const copied = observeCombatNativeMutation(
            options.preview ? undefined : options.nativeHooks,
            nextState,
            applyCombatStatusCopies(
              nextState,
              actorId,
              recipientId,
              action.id,
              effect,
              content,
              options.statusDurationScope,
            ),
            {
              actionId: action.id,
              triggeringCombatantId: actorId,
              selectedCombatantId: primaryCombatantId ?? undefined,
              affectedCombatantIds: [recipientId],
              ...(resolvingPending ? { prepaid: true as const } : {}),
            },
          )
          nextState = copied.state
          events.push(...copied.events)
          projections.push(...copied.projections)
          continue
        }
        const before = nextState
        const applied = applyEffect(
          nextState,
          actorId,
          recipientId,
          action.id,
          effect,
          content,
          stormRecipients,
          criticalEffectOrdinalsByTarget?.get(recipientId)?.has(effectOrdinal) === true,
          resolvingPending,
          undefined,
          { ...options, allDisplacement },
        )
        nextState = applied.state
        if (
          effect.type === 'damage' &&
          applied.events.some(
            (event) => event.event === 'reversal_triggered' && event.combatantId === recipientId,
          )
        )
          interceptedHit.set(recipientId, true)
        if (
          applied.events.some((event) => event.event === 'reversal_triggered') &&
          getCombatant(nextState.tactical.battle, actorId).hp <= 0
        )
          reversalDefeatedActor = true
        const positiveHostileDamage =
          effect.type === 'damage' &&
          getCombatant(before.tactical.battle, recipientId).teamId !==
            getCombatant(before.tactical.battle, actorId).teamId &&
          getCombatant(nextState.tactical.battle, recipientId).hp <
            getCombatant(before.tactical.battle, recipientId).hp
        if (
          state.elementalDamagePolicyVersion !== undefined &&
          positiveHostileDamage &&
          effect.type === 'damage'
        ) {
          if (effect.element === 'fire' && state.elementalDamagePolicyVersion === 1) {
            for (const statusId of ['wet', 'frozen'])
              elementalApplications.delete(JSON.stringify([recipientId, statusId]))
          }
          const statusId = elementalStatusId(effect)
          const explicitApplication = statusId
            ? options.capturedElementalApplications !== undefined
              ? options.capturedElementalApplications[recipientId]
              : captureElementalApplication(
                  state,
                  content,
                  affectedTiles,
                  action,
                  actorId,
                  primaryCombatantId,
                  affectedCombatantIds,
                  recipientId,
                  statusId,
                  effectOrdinal,
                )
            : undefined
          if (
            statusId &&
            (state.elementalDamagePolicyVersion === 1 || explicitApplication !== undefined) &&
            !resistedEffectOrdinalsByTarget?.get(recipientId)?.has(effectOrdinal) &&
            getCombatant(nextState.tactical.battle, recipientId).hp > 0
          )
            elementalApplications.set(JSON.stringify([recipientId, statusId]), {
              recipientId,
              actorId,
              effect,
              ordinal: effectOrdinal,
              action,
              content,
              explicitApplication,
            })
        }
        if (
          (!resolvingPending || options.groundArea) &&
          state.effectTimingPolicy &&
          state.tactical.battle.currentTurn?.combatantId === recipientId &&
          ['poison', 'burn', 'bleed'].includes(effect.type)
        ) {
          const effectState = normalizeCombatEffectState(nextState.effectState)
          const earlierDots = new Set([
            ...normalizeCombatEffectState(before.effectState).poison,
            ...normalizeCombatEffectState(before.effectState).burn,
            ...normalizeCombatEffectState(before.effectState).bleed,
          ])
          const mark = (row: {
            targetCombatantId: string
            sourceCombatantId: string
            sourceActionId: string
          }) =>
            row.targetCombatantId === recipientId &&
            row.sourceCombatantId === actorId &&
            row.sourceActionId === action.id &&
            !earlierDots.has(row as never)
              ? { ...row, skipCurrentOwnerTurnEnd: true }
              : row
          nextState = {
            ...nextState,
            effectState: {
              ...effectState,
              poison: effectState.poison.map((row) => mark(row) as typeof row),
              burn: effectState.burn.map((row) => mark(row) as typeof row),
              bleed: effectState.bleed.map((row) => mark(row) as typeof row),
            },
          }
        }
        events.push(...applied.events)
        let beforeValue: number | string
        let afterValue: number | string
        if (
          effect.type === 'damage' ||
          effect.type === 'healing' ||
          effect.type === 'resource-change' ||
          effect.type === 'percentage-recovery'
        ) {
          const resource =
            effect.type === 'percentage-recovery'
              ? effect.resource
              : effect.type === 'resource-change'
                ? 'mp'
                : 'hp'
          beforeValue = getCombatant(before.tactical.battle, recipientId)[resource]
          afterValue = getCombatant(nextState.tactical.battle, recipientId)[resource]
        } else if (effect.type === 'reversal') {
          beforeValue = 'none'
          afterValue = 'armed'
        } else if (effect.type === 'barrier-change') {
          beforeValue = currentBarrierAmount(before, recipientId)
          afterValue = currentBarrierAmount(nextState, recipientId)
        } else if (effect.type === 'return-to-turn-start' || effect.type === 'displace') {
          const from = getPlacement(before.tactical, recipientId).position
          const to = getPlacement(nextState.tactical, recipientId).position
          beforeValue = `${from.x},${from.y}`
          afterValue = `${to.x},${to.y}`
        } else if (effect.type === 'poison') {
          beforeValue =
            before.effectState?.poison.some(
              (instance) => instance.targetCombatantId === recipientId,
            ) === true
              ? 'active'
              : 'none'
          afterValue =
            nextState.effectState?.poison.some(
              (instance) => instance.targetCombatantId === recipientId,
            ) === true
              ? 'active'
              : 'none'
        } else if (effect.type === 'bleed') {
          beforeValue = `x${currentBleedStacks(before, recipientId).length}`
          afterValue = `x${currentBleedStacks(nextState, recipientId).length}`
        } else if (effect.type === 'burn') {
          beforeValue = currentBurnInstance(before, recipientId)?.stage ?? 'none'
          afterValue = currentBurnInstance(nextState, recipientId)?.stage ?? 'none'
        } else if (effect.type === 'remove-status') {
          const statusIds =
            combatEffectPresentationTags(effect).includes('Cleanse') ||
            (state.elementalDamagePolicyVersion !== 2 && isCleanseChilledEffect(effect))
              ? [...new Set([...resolvedCombatRemovalStatusIds(effect, content), 'suppress'])]
              : resolvedCombatRemovalStatusIds(effect, content)
          const removedStatusIds = getStatusRow(before, recipientId)
            .statuses.filter((status) => statusIds.includes(status.statusId))
            .map((status) => status.statusId)
          if (
            resolvedCombatRemovalStatusIds(effect, content).includes('poison') &&
            hasCurrentPoison(before, recipientId)
          ) {
            removedStatusIds.push('poison')
          }
          if (
            resolvedCombatRemovalStatusIds(effect, content).includes('bleed') &&
            hasCurrentBleed(before, recipientId)
          ) {
            removedStatusIds.push('bleed')
          }
          if (
            resolvedCombatRemovalStatusIds(effect, content).includes('burn') &&
            hasCurrentBurn(before, recipientId)
          ) {
            removedStatusIds.push('burn')
          }
          beforeValue = [...new Set(removedStatusIds)].sort(compareStableString).join(',') || 'none'
          afterValue = 'none'
        } else if (effect.type === 'loot') {
          beforeValue = 'none'
          afterValue = 'none'
        } else {
          const statusId = effect.type === 'endure' ? 'endure' : effect.statusId
          const oldStatus = getStatus(before, recipientId, statusId, actorId)
          const newStatus = getStatus(nextState, recipientId, statusId, actorId)
          const summary = (status: CombatStatusInstance | null) =>
            !status
              ? 'none'
              : status.statusId === 'suppress'
                ? `suppress:1:${status.potencyBasisPoints ?? DEFAULT_SUPPRESS_BASIS_POINTS}:${status.remainingRoundBoundaries ?? status.remainingOwnerTurnEnds ?? status.remainingOwnerTurnStarts}`
                : `${status.statusId}:${status.stacks}`
          beforeValue = summary(oldStatus)
          afterValue = summary(newStatus)
        }
        projections.push({
          effectType: effect.type,
          combatantId: recipientId,
          ...(effect.type === 'apply-status' && effect.statusId === 'suppress'
            ? {
                statusId: 'suppress',
                potencyBasisPoints: getStatus(nextState, recipientId, 'suppress')
                  ?.potencyBasisPoints,
                durationScope: getStatus(nextState, recipientId, 'suppress')?.durationScope,
                remainingOwnerTurnEnds: getStatus(nextState, recipientId, 'suppress')
                  ?.remainingOwnerTurnEnds,
                remainingRoundBoundaries: getStatus(nextState, recipientId, 'suppress')
                  ?.remainingRoundBoundaries,
              }
            : {}),
          before: beforeValue,
          after: afterValue,
        })
      }
    } finally {
      if (events.length > firstEvent || projections.length > firstProjection)
        options.settledEffectOrdinals?.add(effectOrdinal)
      if (commandId !== undefined && effect.type === 'damage') {
        originalDamageEvents.push(
          ...events.slice(firstEvent).filter((event) => event.event === 'damage_applied'),
        )
        if (
          resolvingPending ||
          !nextState.pendingEffects?.some(
            (row) =>
              row.percentageDotCommandId === commandId &&
              row.percentageDotDamageEffectOrdinal === effectOrdinal,
          )
        )
          resolvedDamageOrdinals.push(percentageCommand?.damageEffectOrdinal ?? effectOrdinal)
      }
      if ((!resolvingPending || options.groundArea) && nextState.effectTimingPolicy) {
        const activeId = state.tactical.battle.currentTurn?.combatantId
        const appliedStatusIds = events
          .slice(firstEvent)
          .flatMap((event) =>
            event.event === 'status_applied' && event.targetCombatantId === activeId
              ? [event.statusId]
              : [],
          )
        if (appliedStatusIds.length)
          nextState = {
            ...nextState,
            statusState: nextState.statusState.map((row) =>
              row.combatantId === activeId
                ? {
                    ...row,
                    statuses: row.statuses.map((status) =>
                      status.statusId !== 'blindside' &&
                      status.statusId !== 'suppress' &&
                      appliedStatusIds.includes(status.statusId) &&
                      status.remainingOwnerTurnEnds !== undefined
                        ? { ...status, skipCurrentOwnerTurnEnd: true }
                        : status,
                    ),
                  }
                : row,
            ),
          }
      }
      if (state.statBalancePolicyVersion === 1)
        for (let index = firstProjection; index < projections.length; index++)
          projections[index] = { ...projections[index]!, effectOrdinal }
      const origin = action.effectOrigins?.[effectOrdinal]
      if (origin)
        for (let index = firstEvent; index < events.length; index += 1)
          events[index] = { ...events[index]!, effectOrigin: { ...origin } }
    }
  }
  if (!options.elementalApplications) {
    const settled = settleElementalApplications(nextState, elementalApplications, options)
    nextState = settled.state
    events.push(...settled.events)
    projections.push(...settled.projections)
  }
  if (options.groundArea && groundPercentageEffects.length) {
    const damage = collectCommittedHostileCommandDamage(state, events, {
      sourceCombatantId: actorId,
      actionId: action.id,
    })
    for (const { effect, ordinal } of groundPercentageEffects) {
      if (!isPercentageDotEffect(effect)) continue
      for (const recipientId of affectedCombatantIds) {
        const basis = percentageDotCapturedBasis(
          effect.damageProfile,
          recipientId,
          Object.fromEntries(damage),
        )
        if (
          basis <= 0 ||
          getCombatant(nextState.tactical.battle, recipientId).hp <= 0 ||
          resistedEffectOrdinalsByTarget?.get(recipientId)?.has(ordinal) ||
          (action.effectEligibleRecipientIds?.[ordinal] !== undefined &&
            !action.effectEligibleRecipientIds[ordinal]!.includes(recipientId))
        )
          continue
        const applied = applyEffect(
          nextState,
          actorId,
          recipientId,
          action.id,
          effect,
          content,
          stormRecipients,
          false,
          true,
          { capturedDamage: basis, profile: effect.damageProfile },
          options,
        )
        nextState = applied.state
        if (
          state.effectTimingPolicy &&
          state.tactical.battle.currentTurn?.combatantId === recipientId
        ) {
          const effects = normalizeCombatEffectState(nextState.effectState)
          const mark = <T extends { targetCombatantId: string; sourceActionId: string }>(row: T) =>
            row.targetCombatantId === recipientId && row.sourceActionId === action.id
              ? { ...row, skipCurrentOwnerTurnEnd: true }
              : row
          nextState = {
            ...nextState,
            effectState: {
              ...effects,
              burn: effects.burn.map(mark),
              poison: effects.poison.map(mark),
              bleed: effects.bleed.map(mark),
            },
          }
        }
        events.push(...applied.events, {
          event: 'persistent_effect_applied',
          actionId: action.id,
          sourceCombatantId: actorId,
          targetCombatantId: recipientId,
          statusId: effect.type,
          ...(action.effectOrigins?.[ordinal]
            ? { effectOrigin: action.effectOrigins[ordinal] }
            : {}),
        })
        projections.push({
          effectType: effect.type,
          combatantId: recipientId,
          before: 'none',
          after: 'active',
          effectOrdinal: ordinal,
        })
      }
    }
  }
  if (commandId !== undefined) {
    nextState = recordPercentageDotCommandDamage(
      nextState,
      commandId,
      originalDamageEvents,
      resolvedDamageOrdinals,
    )
    if (!resolvingPending) {
      const settled = settlePercentageDotApplications(nextState, undefined, options.nativeHooks)
      nextState = settled.state
      events.push(...settled.events)
      projections.push(...settled.projections)
    }
  }
  return { state: nextState, events, projections, terrain }
}

function settlePercentageDotApplications(
  state: CombatEncounterState,
  skillPacketCommandId?: number,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition & { projections: CombatEffectProjection[] } {
  if (state.percentageDotPolicyVersion !== 1) return { state, events: [], projections: [] }
  let nextState = state
  const events: CombatResolutionEvent[] = []
  const projections: CombatEffectProjection[] = []
  const commands = new Map((state.percentageDotCommands ?? []).map((row) => [row.id, row]))
  const living = new Set(
    state.tactical.battle.combatants.filter((row) => row.hp > 0).map((row) => row.id),
  )
  const pending = state.pendingEffects ?? []
  const latest = new Map<string, { id: number; index: number }>()
  for (const [index, entry] of pending.entries()) {
    if (skillPacketCommandId !== undefined && entry.skillPacketCommandId !== skillPacketCommandId)
      continue
    if (
      !isPercentageDotEffect(entry.effect) ||
      entry.effect.type === 'bleed' ||
      (state.dotTriggerPolicyVersion === 2 && entry.effect.type === 'poison')
    )
      continue
    const command = commands.get(entry.percentageDotCommandId!)
    if (!command || command.outstandingDamageEffectOrdinals.length || !living.has(entry.actorId))
      continue
    for (const recipient of entry.recipientIds) {
      if (
        !living.has(recipient) ||
        percentageDotCapturedBasis(
          entry.effect.damageProfile,
          recipient,
          command.damageByRecipient,
        ) <= 0
      )
        continue
      const key = JSON.stringify([entry.effect.type, recipient])
      const previous = latest.get(key)
      if (
        !previous ||
        previous.id < command.id ||
        (previous.id === command.id && previous.index < index)
      )
        latest.set(key, { id: command.id, index })
    }
  }
  const retained: PendingCombatEffect[] = []
  for (const [index, entry] of pending.entries()) {
    if (
      (skillPacketCommandId !== undefined && entry.skillPacketCommandId !== skillPacketCommandId) ||
      !isPercentageDotEffect(entry.effect)
    ) {
      retained.push(entry)
      continue
    }
    const command = commands.get(entry.percentageDotCommandId!)
    if (!command) throw new TypeError('Percentage applications require a committed command.')
    const recipients = entry.recipientIds.filter((recipient) => {
      if (!living.has(recipient) || !living.has(entry.actorId)) return false
      const newest = latest.get(JSON.stringify([entry.effect.type, recipient]))
      return (
        !newest || command.id > newest.id || (command.id === newest.id && index === newest.index)
      )
    })
    if (!recipients.length) continue
    if (command.outstandingDamageEffectOrdinals.length) {
      retained.push({
        ...entry,
        recipientIds: recipients,
        ...(entry.groundTargetedRecipientIds !== undefined
          ? {
              groundTargetedRecipientIds: entry.groundTargetedRecipientIds.filter((id) =>
                recipients.includes(id),
              ),
            }
          : {}),
      })
      continue
    }
    const damageProfile = entry.effect.damageProfile
    const eligible = recipients.filter(
      (recipient) =>
        percentageDotCapturedBasis(damageProfile, recipient, command.damageByRecipient) > 0,
    )
    if (entry.activationRound > state.tactical.battle.round) {
      if (eligible.length)
        retained.push({
          ...entry,
          recipientIds: eligible,
          ...(entry.groundTargetedRecipientIds !== undefined
            ? {
                groundTargetedRecipientIds: entry.groundTargetedRecipientIds.filter((id) =>
                  eligible.includes(id),
                ),
              }
            : {}),
        })
      continue
    }
    for (const recipientId of eligible) {
      if (
        (entry.groundTargeted || entry.groundTargetedRecipientIds?.includes(recipientId)) &&
        airborneGroundMiss(
          nextState,
          { target: { kind: 'ground-tile' } as CombatTargetSpec },
          recipientId,
          entry.content,
        )
      ) {
        const action: CombatActionDefinition = {
          id: entry.actionId,
          version: 1,
          sourceType: 'test',
          tags: [],
          cost: { spendsAction: false, mp: 0 },
          requirements: [],
          target: {
            kind: 'ground-tile',
            teamPolicy: 'any',
            shape: { kind: 'single' },
            minimumRange: 0,
            maximumRange: 0,
            requiresLineOfSight: false,
            maximumElevationDifference: null,
            friendlyFire: 'all-units',
          },
          effects: [entry.effect],
          effectOrigins: [entry.effectOrigin],
        }
        const miss = rollCombatSkillAccuracyForTarget(
          nextState,
          action,
          entry.actorId,
          recipientId,
          entry.content,
        )
        nextState = miss.state
        if (miss.event)
          events.push({
            ...miss.event,
            effectActivationRound: nextState.tactical.battle.round,
            ...(entry.sourceCommandVisibility
              ? { sourceCommandVisibility: entry.sourceCommandVisibility }
              : {}),
          })
        continue
      }
      const captured = {
        capturedDamage: percentageDotCapturedBasis(
          entry.effect.damageProfile,
          recipientId,
          command.damageByRecipient,
        ),
        profile: { ...entry.effect.damageProfile },
      }
      const applied = applyEffect(
        nextState,
        entry.actorId,
        recipientId,
        entry.actionId,
        entry.effect,
        entry.content,
        new Set(),
        false,
        true,
        captured,
        {
          summonDamageCommandId: entry.summonDamageCommandId,
          nativeHooks: nativeHooks
            ? {
                ...nativeHooks,
                observeMutation: (before, transition, facts) =>
                  nativeHooks.observeMutation(before, transition, {
                    ...facts,
                    ...entry.abilityCommandFacts,
                    prepaid: true,
                  }),
              }
            : undefined,
        },
      )
      nextState = applied.state
      events.push(...applied.events, {
        event: 'persistent_effect_applied',
        actionId: entry.actionId,
        sourceCombatantId: entry.actorId,
        targetCombatantId: recipientId,
        statusId: entry.effect.type,
        ...(entry.effectOrigin ? { effectOrigin: { ...entry.effectOrigin } } : {}),
        ...(entry.sourceCommandVisibility
          ? { sourceCommandVisibility: entry.sourceCommandVisibility }
          : {}),
        ...(entry.activationRound > (command.createdRound ?? entry.activationRound)
          ? { effectActivationRound: state.tactical.battle.round }
          : {}),
      })
      projections.push({
        effectType: entry.effect.type,
        combatantId: recipientId,
        before: 'none',
        after: 'active',
      })
    }
  }
  const needed = new Set(
    retained.flatMap((entry) =>
      entry.percentageDotCommandId === undefined ? [] : [entry.percentageDotCommandId],
    ),
  )
  return {
    state: pruneCombatAbilityActionHistory({
      ...nextState,
      pendingEffects: retained,
      percentageDotCommands: nextState.percentageDotCommands?.filter((row) => needed.has(row.id)),
    }),
    events,
    projections,
  }
}

/** Also used by the stat-driven miss path: a damaging command reveals its holder even on a miss. */
export function removeGameplayTags(
  state: CombatEncounterState,
  actorId: string,
  recipientId: string,
  actionId: string,
  tags: readonly GameplayTag[],
  content: CombatContentCatalog,
): CombatResolutionTransition {
  const ids = [
    ...new Set(tags.flatMap((tag) => statusIdsForGameplayTag(state, recipientId, tag, content))),
  ]
  return {
    state: removeStatuses(state, recipientId, ids),
    events: ids.map((statusId) => ({
      event: 'status_removed',
      actionId,
      sourceCombatantId: actorId,
      targetCombatantId: recipientId,
      statusId,
    })),
  }
}

function applyEffect(
  state: CombatEncounterState,
  actorId: string,
  recipientId: string,
  actionId: string,
  effect: Exclude<CombatEffectDefinition, { type: 'create-terrain' | 'copy-statuses' | 'sensory' }>,
  content: CombatContentCatalog,
  stormRecipients: Set<string>,
  critical: boolean,
  resolvingPending = false,
  percentageDamage?: CapturedPercentageDotDamage,
  options: CombatEffectResolutionOptions = {},
): CombatResolutionTransition {
  if (
    ['apply-status', 'poison', 'burn', 'bleed'].includes(effect.type) &&
    starlessStatus(state, recipientId, 'karmic-reversal') &&
    getCombatant(state.tactical.battle, actorId).hp > 0 &&
    getCombatant(state.tactical.battle, actorId).teamId !==
      getCombatant(state.tactical.battle, recipientId).teamId &&
    (effect.type !== 'apply-status' ||
      content.statuses.some(
        (status) => status.id === effect.statusId && status.polarity === 'negative',
      ))
  ) {
    state = removeStarlessStatus(state, recipientId, 'karmic-reversal')
    ;[actorId, recipientId] = [recipientId, actorId]
  }
  const { nativeMutationCaptured, ...native } = applyEffectNative(
    state,
    actorId,
    recipientId,
    actionId,
    effect,
    content,
    stormRecipients,
    critical,
    resolvingPending,
    percentageDamage,
    options,
  )
  const transition: CombatResolutionTransition = {
    ...native,
    state:
      effect.type === 'poison' || effect.type === 'burn' || effect.type === 'bleed'
        ? captureSummonDotCommand(
            state,
            native.state,
            effect.type,
            actorId,
            actionId,
            options.summonDamageCommandId,
          )
        : native.state,
    events: [
      ...native.events,
      ...(['poison', 'burn', 'bleed'].includes(effect.type)
        ? [
            {
              event: 'persistent_effect_applied' as const,
              actionId,
              sourceCombatantId: actorId,
              targetCombatantId: recipientId,
              statusId: effect.type as 'poison' | 'burn' | 'bleed',
            },
          ]
        : []),
    ],
  }
  const observed = nativeMutationCaptured
    ? transition
    : observeCombatNativeMutation(
        options.preview ? undefined : options.nativeHooks,
        state,
        transition,
        {
          actionId,
          triggeringCombatantId: actorId,
          affectedCombatantIds: [recipientId],
          ...(resolvingPending ? { prepaid: true as const } : {}),
        },
      )
  return percentageDamage ? { ...observed, events: native.events } : observed
}

function applyEffectNative(
  state: CombatEncounterState,
  actorId: string,
  recipientId: string,
  actionId: string,
  effect: Exclude<CombatEffectDefinition, { type: 'create-terrain' | 'copy-statuses' | 'sensory' }>,
  content: CombatContentCatalog,
  stormRecipients: Set<string>,
  critical: boolean,
  resolvingPending = false,
  percentageDamage?: CapturedPercentageDotDamage,
  options: CombatEffectResolutionOptions = {},
): CombatResolutionTransition & { nativeMutationCaptured?: true } {
  if (effect.type === 'loot') return { state, events: [] }
  if (effect.type === 'endure')
    return applyCombatEndure(
      state,
      actorId,
      actionId,
      effect,
      content,
      options.statusDurationScope === 'rounds',
    )
  if (effect.type === 'reversal')
    throw new TypeError('Reversal requires its captured paid preparation resolver.')
  if (effect.type === 'displace')
    return {
      ...applyDisplacement(
        state,
        actorId,
        recipientId,
        actionId,
        effect,
        content,
        options.preview,
        options.preview ? undefined : options.nativeHooks,
        options.allDisplacement?.position ?? options.groundArea?.caster.placement.position,
        options.allDisplacement?.facing,
        options.allDisplacement?.groundAnchor,
      ),
      ...(options.nativeHooks && !options.preview ? { nativeMutationCaptured: true as const } : {}),
    }
  if (effect.type === 'poison') {
    const tuning = effect as typeof effect & { power?: number; durationTurns?: number }
    return {
      state: applyCurrentPoisonState(
        state,
        actorId,
        recipientId,
        actionId,
        effect.curseCopyable,
        tuning.power,
        tuning.durationTurns,
        percentageDamage,
        effect.movementRefreshTiles,
      ),
      events: [],
    }
  }
  if (effect.type === 'bleed') {
    if (effect.damageProfile && !percentageDamage)
      throw new TypeError('Percentage Bleed requires captured command damage.')
    return {
      state: applyCurrentBleedState(
        state,
        actorId,
        recipientId,
        actionId,
        effect.damagePerTick ?? 0,
        effect.ticks,
        effect.curseCopyable,
        percentageDamage,
      ),
      events: [],
    }
  }
  if (effect.type === 'burn') {
    const tuning = effect as typeof effect & { power?: number; durationTurns?: number }
    return {
      state: applyCurrentBurnState(
        state,
        actorId,
        recipientId,
        actionId,
        effect.curseCopyable,
        tuning.power,
        tuning.durationTurns,
        percentageDamage,
        effect.backlashBasisPoints,
      ),
      events: [],
    }
  }
  if (effect.type === 'barrier-change') {
    const changed = grantBarrier(
      state,
      actorId,
      recipientId,
      actionId,
      barrierGrantAmount(state, recipientId, effect),
      effect.durationTurns === undefined
        ? undefined
        : {
            durationTurns: effect.durationTurns,
            scope: options.statusDurationScope ?? 'owner-turns',
            sourceCommandVisibility: resolvingPending
              ? options.sourceCommandVisibility
              : combatSourceCommandVisibility(state, actorId),
          },
    )
    return {
      state: changed.state,
      events: [
        {
          event: 'barrier_changed',
          actionId,
          sourceCombatantId: actorId,
          targetCombatantId: recipientId,
          amount: changed.applied,
          before: changed.before,
          after: changed.after,
        },
      ],
    }
  }
  if (effect.type === 'return-to-turn-start') {
    const from = getPlacement(state.tactical, recipientId).position
    const to =
      options.returnAnchors?.[recipientId] ??
      options.returnAnchor ??
      (effect.anchorMode === 'cast-position' ? from : state.turnOrigin!.position)
    if (
      options.returnAnchor ||
      options.returnAnchors ||
      isAnchoredCombatSummon(state, recipientId)
    ) {
      const reason = rewindLandingBlockReason(state, recipientId, to, content)
      if (reason)
        return {
          state,
          events: [
            { event: 'combatant_rewind_blocked', actionId, combatantId: recipientId, reason },
          ],
        }
    }
    const receipt: CombatResolutionEvent = {
      event: 'combatant_rewound',
      actionId,
      combatantId: recipientId,
      from: { ...from },
      to: { ...to },
    }
    const moved = observeCombatNativeMutation(
      options.preview ? undefined : options.nativeHooks,
      state,
      { state: rewindToTurnOrigin(state, recipientId, to), events: [receipt] },
      { actionId, triggeringCombatantId: actorId, affectedCombatantIds: [recipientId] },
    )
    const landed = resolveGroundAtPosition(
      moved.state,
      recipientId,
      content,
      options.preview,
      Boolean(options.nativeHooks),
      options.preview ? undefined : options.nativeHooks,
    )
    return {
      state: landed.state,
      events: [receipt, ...landed.events],
      ...(options.nativeHooks && !options.preview ? { nativeMutationCaptured: true as const } : {}),
    }
  }

  if (effect.type === 'damage') {
    const target = getCombatant(state.tactical.battle, recipientId)
    const elementHostile =
      state.elementalDamagePolicyVersion === undefined ||
      (target.hp > 0 && target.teamId !== getCombatant(state.tactical.battle, actorId).teamId)
    const stormBonus =
      elementHostile &&
      effect.element === 'storm' &&
      (state.elementalDamagePolicyVersion !== undefined || !stormRecipients.has(recipientId)) &&
      (hasGameplayTag(state, recipientId, 'Wet', content) ||
        hasGameplayTag(state, recipientId, 'Conductive', content))
    const criticalAllowed = combatEffectAllowsCritical(state, effect)
    const forcedGroundCritical = Boolean(
      criticalAllowed &&
      options.groundArea &&
      !options.preview &&
      target.teamId !== options.groundArea.sourceTeamId &&
      hasWeakPointCritical(effect, recipientId),
    )
    if (forcedGroundCritical) critical = true
    if (!criticalAllowed) critical = false
    const uncappedAmount = resolveDamageAmount(
      state,
      actorId,
      recipientId,
      effect,
      content,
      stormBonus ? stormDamageMultiplier(state, recipientId, content) : 10_000,
      critical,
      options.groundArea,
      options.skillDamage,
      options.commandDamageBonuses,
      options.preview,
    )
    const capped = capSummonDamage(
      state,
      actorId,
      recipientId,
      invokedSovereignDamage(state, actorId, uncappedAmount),
      content,
      options.summonDamageCommandId,
    )
    state = capped.state
    const partner = starlessBoundPartner(state, recipientId)
    const shared = partner ? Math.floor(Number(capped.amount) / 2) : 0
    const amount = Number(capped.amount) - shared
    if (state.elementalDamagePolicyVersion === undefined && stormBonus && amount > 0)
      stormRecipients.add(recipientId)
    const hooks = options.preview ? undefined : options.nativeHooks
    const facts = {
      actionId,
      triggeringCombatantId: actorId,
      affectedCombatantIds: [recipientId],
      ...(resolvingPending ? { prepaid: true as const } : {}),
    }
    const shatter =
      state.modularSkillPolicyVersion === 1 &&
      (effect.piercing === true || effect.shattersBarrier === true) &&
      amount > 0
    let barrier = absorbDirectDamageWithBarrier(state, recipientId, amount, { shatter })
    const reversal = interceptCombatReversal(state, {
      actorId,
      recipientId,
      actionId,
      family: options.attackFamily,
      wouldHpDamage: Math.min(target.hp, barrier.remainingDamage),
      content,
      nativeHooks: options.preview ? undefined : options.nativeHooks,
      reactionGuard: options.preview ? undefined : options.reversalReactionGuard,
    })
    if (reversal) return { ...reversal, nativeMutationCaptured: true as const }
    const ruinBonus =
      amount > 0 && target.teamId !== getCombatant(state.tactical.battle, actorId).teamId
        ? currentCombatRuinBonus(state, effect, recipientId, content)
        : 0n
    const ruinRemovalEvents: CombatResolutionEvent[] = []
    if (ruinBonus > 0n) {
      const consumed = consumeCombatRuin(state, effect, recipientId, content, actionId, actorId)
      state = observeCombatNativeMutation(hooks, state, consumed, facts).state
      ruinRemovalEvents.push(...consumed.events)
      barrier = absorbDirectDamageWithBarrier(state, recipientId, amount, { shatter })
    }

    const barrierEvents: CombatResolutionEvent[] =
      shatter && barrier.before > 0
        ? [
            {
              event: 'barrier_changed',
              actionId,
              sourceCombatantId: actorId,
              targetCombatantId: recipientId,
              amount: -barrier.before,
              before: barrier.before,
              after: 0,
            },
          ]
        : barrier.absorbed > 0
          ? [
              {
                event: 'barrier_absorbed',
                actionId,
                sourceCombatantId: actorId,
                targetCombatantId: recipientId,
                amount: barrier.absorbed,
                before: barrier.before,
                after: barrier.after,
              },
            ]
          : []
    let barrierState = observeCombatNativeMutation(
      hooks,
      state,
      { state: barrier.state, events: barrierEvents },
      facts,
    ).state
    const invocation = settleInvokedLoss(
      barrierState,
      target,
      'hp',
      target.hp - barrier.remainingDamage,
      actorId,
    )
    barrierState = invocation.state
    const hpAfter = invocation.unit.hp
    const family =
      options.attackFamily ??
      (effect.defenseKind ? (effect.defenseKind === 'ward' ? 'mystic' : 'physical') : undefined)
    const damageReceipt: Extract<CombatResolutionEvent, { event: 'damage_applied' }> = {
      event: 'damage_applied',
      ...(ruinBonus > 0n
        ? {
            ruinBonusBasisPoints:
              ruinBonus <= BigInt(Number.MAX_SAFE_INTEGER)
                ? Number(ruinBonus)
                : ruinBonus.toString(),
          }
        : {}),
      actionId,
      ...(effect.element ? { element: effect.element } : {}),
      ...captureCounterReturn(state, recipientId, family),
      ...((options.attackFamily ?? effect.defenseKind)
        ? {
            attackFamily:
              options.attackFamily ??
              (effect.defenseKind === 'ward' ? ('mystic' as const) : ('physical' as const)),
          }
        : {}),
      ...(effect.shattersBarrier === true || effect.piercing === true
        ? { damageKind: 'piercing' as const }
        : {}),
      ...(state.pierceCriticalPolicyVersion === 1 ? { critical } : {}),
      sourceCombatantId: actorId,
      targetCombatantId: recipientId,
      amount: invocation.lossAmount,
      ...captureDamageOverkill(barrier.remainingDamage, invocation.lossAmount),
      hpBefore: target.hp,
      hpAfter,
    }
    const defeatedCurrent =
      (resolvingPending ||
        actorId !== recipientId ||
        effect.target === 'all' ||
        state.selfDamagePolicyVersion === 1) &&
      hpAfter === 0 &&
      barrierState.tactical.battle.currentTurn?.combatantId === recipientId
        ? defeatCombatActionActor(barrierState, recipientId, content, hooks, damageReceipt)
        : null
    const updated =
      defeatedCurrent?.state ??
      observeCombatNativeMutation(
        hooks,
        barrierState,
        {
          state: withUpdatedCombatant(barrierState, recipientId, invocation.unit),
          events: [damageReceipt],
        },
        { ...facts, barrierAbsorbedDamage: barrier.absorbed },
      ).state
    const removed =
      hpAfter < target.hp
        ? observeCombatNativeMutation(
            hooks,
            updated,
            removeGameplayTags(
              updated,
              actorId,
              recipientId,
              actionId,
              [
                'Invisible',
                ...(effect.element === 'fire' &&
                elementHostile &&
                state.elementalDamagePolicyVersion !== 2
                  ? (['Wet', 'Frozen'] as const)
                  : []),
                ...(stormBonus ? (['Conductive'] as const) : []),
              ],
              content,
            ),
            facts,
          )
        : { state: updated, events: [] }
    const sharing =
      partner && shared > 0 && removed.state.tactical.battle.lifecycle === 'active'
        ? applySoulBindingDamage(
            removed.state,
            actorId,
            partner.id,
            actionId,
            shared,
            content,
            hooks,
          )
        : { state: removed.state, events: [] }
    return {
      state: sharing.state,
      events: [
        ...(forcedGroundCritical
          ? [
              {
                event: 'combat_critical_resolved' as const,
                actionId,
                sourceCombatantId: actorId,
                targetCombatantId: recipientId,
                criticalChanceBasisPoints: 10000,
                rollBasisPoints: null,
                critical: true,
                criticalRulesVersion: 1 as const,
              },
            ]
          : []),
        ...ruinRemovalEvents,
        ...barrierEvents,
        damageReceipt,
        ...invocation.events,
        ...removed.events,
        ...(defeatedCurrent?.events ?? []),
        ...sharing.events,
      ],
      nativeMutationCaptured: true,
    }
  }

  if (effect.type === 'percentage-recovery') {
    const captured =
      options.percentageRecoveryByRecipient?.[recipientId] ??
      capturePercentageRecovery(state, recipientId, effect, content)
    const immediate = applyImmediateRecovery(
      state,
      actorId,
      recipientId,
      actionId,
      effect.resource === 'hp'
        ? { type: 'healing', recipient: effect.recipient, amount: captured.amountPerApplication }
        : {
            type: 'resource-change',
            recipient: effect.recipient,
            resource: 'mp',
            delta: captured.amountPerApplication,
          },
      content,
      true,
    )
    return scheduleAfterRecovery(
      immediate,
      actorId,
      recipientId,
      actionId,
      effect.resource,
      captured.amountPerApplication,
      effect.ticks ?? 1,
      captured,
    )
  }

  if (effect.type === 'healing' || effect.type === 'resource-change') {
    const capturedDrain =
      effect.type === 'resource-change' && effect.basis === 'maximum-mp-percent'
        ? options.percentageRecoveryByRecipient?.[recipientId]
        : undefined
    const resolvedEffect =
      capturedDrain && effect.type === 'resource-change'
        ? { ...effect, basis: undefined, delta: -capturedDrain.amountPerApplication }
        : effect
    const immediate = applyImmediateRecovery(
      state,
      actorId,
      recipientId,
      actionId,
      resolvedEffect,
      content,
    )
    if (effect.type === 'resource-change' && effect.delta < 0) return immediate
    return scheduleAfterRecovery(
      immediate,
      actorId,
      recipientId,
      actionId,
      effect.type === 'healing' ? 'hp' : 'mp',
      effect.type === 'healing' ? effect.amount : effect.delta,
      effect.ticks ?? 1,
    )
  }

  if (effect.type === 'remove-status') {
    const statusIds =
      combatEffectPresentationTags(effect).includes('Cleanse') ||
      (state.elementalDamagePolicyVersion !== 2 && isCleanseChilledEffect(effect))
        ? [...new Set([...resolvedCombatRemovalStatusIds(effect, content), 'suppress'])]
        : resolvedCombatRemovalStatusIds(effect, content)
    const removedStatusIds: string[] = []
    const withOrdinaryRemoval = (status: CombatStatusInstance): CombatStatusInstance[] => {
      if (!statusIds.includes(status.statusId)) return [status]
      if (!status.applicationModifiers) {
        if (steadyStateProtects(state, recipientId, status.provenance)) return [status]
        removedStatusIds.push(status.statusId)
        return []
      }
      const protectedApplications = status.applicationModifiers.filter((row) =>
        steadyStateProtects(state, recipientId, row.provenance),
      )
      if (protectedApplications.length === status.applicationModifiers.length) return [status]
      removedStatusIds.push(status.statusId)
      if (!protectedApplications.length) return []
      const last = protectedApplications.at(-1)!
      return [
        {
          ...status,
          ...last,
          stacks: protectedApplications.reduce((sum, row) => sum + row.stacks, 0),
          applicationModifiers: protectedApplications,
        },
      ]
    }
    const removesCurrentPoison =
      resolvedCombatRemovalStatusIds(effect, content).includes('poison') &&
      hasCurrentPoison(state, recipientId)
    const removesCurrentBleed =
      resolvedCombatRemovalStatusIds(effect, content).includes('bleed') &&
      hasCurrentBleed(state, recipientId)
    const removesCurrentBurn =
      resolvedCombatRemovalStatusIds(effect, content).includes('burn') &&
      hasCurrentBurn(state, recipientId)
    let nextState: CombatEncounterState = {
      ...state,
      statusState: state.statusState.map((row) =>
        row.combatantId === recipientId
          ? { ...row, statuses: row.statuses.flatMap(withOrdinaryRemoval) }
          : row,
      ),
    }
    const dots = nextState.effectState
    if (hasInvokedEffect(state, recipientId, 'invoked-steady-state') && dots) {
      const retain = (dot: {
        targetCombatantId: string
        provenance?: CombatEffectInstanceProvenance
      }) =>
        dot.targetCombatantId !== recipientId ||
        steadyStateProtects(state, recipientId, dot.provenance)
      const poison = removesCurrentPoison ? dots.poison?.filter(retain) : dots.poison
      const bleed = removesCurrentBleed ? dots.bleed?.filter(retain) : dots.bleed
      const burn = removesCurrentBurn ? dots.burn?.filter(retain) : dots.burn
      if (poison?.length !== dots.poison?.length) removedStatusIds.push('poison')
      if (bleed?.length !== dots.bleed?.length) removedStatusIds.push('bleed')
      if (burn?.length !== dots.burn?.length) removedStatusIds.push('burn')
      nextState = {
        ...nextState,
        effectState: {
          ...dots,
          poison,
          bleed,
          burn,
        },
      }
    } else {
      if (removesCurrentPoison) {
        removedStatusIds.push('poison')
        nextState = removeCurrentPoisonState(nextState, recipientId)
      }
      if (removesCurrentBleed) {
        removedStatusIds.push('bleed')
        nextState = removeCurrentBleedState(nextState, recipientId)
      }
      if (removesCurrentBurn) {
        removedStatusIds.push('burn')
        nextState = removeCurrentBurnState(nextState, recipientId)
      }
    }

    return {
      state: nextState,
      events: [...new Set(removedStatusIds)].sort(compareStableString).map((statusId) => ({
        event: 'status_removed' as const,
        actionId,
        sourceCombatantId: actorId,
        targetCombatantId: recipientId,
        statusId,
      })),
    }
  }

  if (isAttackTag(effect)) return { state, events: [] }

  const reversalDisarm =
    effect.statusId === 'revealed'
      ? endCombatReversal(state, recipientId, 'revealed')
      : { state, events: [] }
  state = reversalDisarm.state
  const existingStatus = getStatus(state, recipientId, effect.statusId, actorId)
  const tuning = effect as typeof effect & {
    durationTurns?: number
    potencyBasisPoints?: number
  }
  const nextState = applyStatusState(
    state,
    actorId,
    recipientId,
    effect.statusId,
    effect.stacks,
    content,
    tuning.durationTurns,
    tuning.potencyBasisPoints,
    effect.blindsideModifiersBasisPoints,
    options.statusDurationScope,
    combatStatusTuning(effect as typeof effect & CombatStatusTuning),
    effect.counter,
  )
  const status = getStatus(nextState, recipientId, effect.statusId, actorId)
  if (!status) {
    throw new Error(`Status ${effect.statusId} was not applied.`)
  }
  // Report this incoming application's values, not a previous stacked application's rate.
  const strength = combatEffectStrength(
    status.statusId,
    status.statusId === 'suppress'
      ? status
      : {
          ...tuning,
          ...(status.statusId === 'counter' && state.reflectBarrierPolicyVersion === 1
            ? { reflectBarrierPolicyVersion: 1 }
            : {}),
          blindsideModifiersBasisPoints: status.blindsideModifiersBasisPoints,
        },
  )

  return {
    state: nextState,
    events: [
      ...reversalDisarm.events,
      {
        event: 'status_applied',
        actionId,
        sourceCombatantId: actorId,
        targetCombatantId: recipientId,
        statusId: status.statusId,
        ...(strength ? { effectStrength: strength } : {}),
        ...(status.statusId === 'suppress'
          ? { potencyBasisPoints: status.potencyBasisPoints }
          : {}),
        stacks: status.stacks,
        remainingOwnerTurnStarts: status.remainingOwnerTurnStarts,
        ...(status.durationScope === 'rounds'
          ? { expiryBoundary: 'round-end' as const }
          : status.remainingOwnerTurnEnds !== undefined
            ? { expiryBoundary: 'owner-turn-end' as const }
            : {}),
        refreshed: existingStatus !== null,
        stacked: existingStatus !== null && status.stacks > existingStatus.stacks,
      },
    ],
  }
}

export function settleIndirectSoulBindingDamage(
  state: CombatEncounterState,
  barrier: ReturnType<typeof absorbIndirectDamageWithBarrier> | null,
  actorId: string,
  actionId: string,
  content: CombatContentCatalog,
  hooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  const share = barrier?.sharedDamage
  return share
    ? applySoulBindingDamage(state, actorId, share.targetId, actionId, share.amount, content, hooks)
    : { state, events: [] }
}

function applySoulBindingDamage(
  state: CombatEncounterState,
  actorId: string,
  targetId: string,
  actionId: string,
  amount: number,
  content: CombatContentCatalog,
  hooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  const target = getCombatant(state.tactical.battle, targetId)
  if (target.hp <= 0) return { state, events: [] }
  const barrier = absorbDirectDamageWithBarrier(state, targetId, amount)
  const invocation = settleInvokedLoss(
    barrier.state,
    target,
    'hp',
    target.hp - barrier.remainingDamage,
    actorId,
  )
  const hpAfter = invocation.unit.hp
  const damage = {
    event: 'damage_applied' as const,
    actionId,
    sourceCombatantId: actorId,
    targetCombatantId: targetId,
    amount: invocation.lossAmount,
    hpBefore: target.hp,
    hpAfter,
  }
  const events: CombatResolutionEvent[] =
    barrier.absorbed > 0
      ? [
          {
            event: 'barrier_absorbed',
            actionId,
            sourceCombatantId: actorId,
            targetCombatantId: targetId,
            amount: barrier.absorbed,
            before: barrier.before,
            after: barrier.after,
          },
          damage,
        ]
      : [damage]
  if (hpAfter === 0 && state.tactical.battle.currentTurn?.combatantId === targetId) {
    const defeated = defeatCombatActionActor(invocation.state, targetId, content, hooks, damage)
    return { state: defeated.state, events: [...events, ...defeated.events] }
  }
  return observeCombatNativeMutation(
    hooks,
    state,
    {
      state: withUpdatedCombatant(invocation.state, targetId, invocation.unit),
      events: [...events, ...invocation.events],
    },
    {
      actionId,
      triggeringCombatantId: actorId,
      affectedCombatantIds: [targetId],
      barrierAbsorbedDamage: barrier.absorbed,
    },
  )
}

/** The versioned tile-entry gate also runs at delayed activation against live placement. */
function rewindLandingBlockReason(
  state: CombatEncounterState,
  actorId: string,
  destination: GridPosition,
  content: CombatContentCatalog,
): 'rooted' | 'occupied' | 'impassable' | 'elevation' | null {
  const tile = state.tactical.tiles.find((tile) => samePosition(tile.position, destination))
  if (!tile) return 'impassable'
  if (
    isAnchoredCombatSummon(state, actorId) ||
    getStatusRow(state, actorId).statuses.some(
      (status) =>
        getStatusDefinition(content, status.statusId, status.statusVersion).movement?.blocked,
    )
  )
    return 'rooted'
  const issue = combatFootprintLandingIssue(state.tactical, {
    ...getPlacement(state.tactical, actorId),
    position: destination,
  })
  if (issue) return issue === 'occupied-tile' ? 'occupied' : 'impassable'
  return canRewindIntoTile(state, actorId, destination, content) ? null : 'elevation'
}

function canRewindIntoTile(
  state: CombatEncounterState,
  actorId: string,
  destination: GridPosition,
  content: CombatContentCatalog,
): boolean {
  if (state.statBalancePolicyVersion !== 1) return true
  const placement = getPlacement(state.tactical, actorId)
  const tile = state.tactical.tiles.find((entry) => samePosition(entry.position, destination))
  return Boolean(
    tile &&
    movementTraversalCostAt(state.tactical, actorId, destination) !== null &&
    canEnterElevation(
      getTile(state.tactical, placement.position).elevation,
      tile.elevation,
      airborneJump(
        state,
        actorId,
        getMovementProfile(state.tactical, placement.movementProfileId).maxElevationStep,
        content,
      ),
      state.statBalancePolicyVersion,
      state.airborneJumpPolicyVersion,
    ),
  )
}

function rewindToTurnOrigin(
  state: CombatEncounterState,
  actorId: string,
  destination: GridPosition,
): CombatEncounterState {
  return {
    ...state,
    tactical: {
      ...state.tactical,
      placements: state.tactical.placements.map((unit) =>
        unit.combatantId === actorId ? { ...unit, position: { ...destination } } : unit,
      ),
    },
  }
}

function stormDamageMultiplier(
  state: CombatEncounterState,
  recipientId: string,
  content: CombatContentCatalog,
): number {
  if (state.elementalDamagePolicyVersion !== undefined) {
    let bonus = 0
    for (const tag of ['Wet', 'Conductive'] as const) {
      const applications = getStatusRow(state, recipientId)
        .statuses.filter(
          (status) =>
            status.timingState !== 'pending' &&
            statusIdsForGameplayTag(state, recipientId, tag, content).includes(status.statusId),
        )
        .flatMap(combatStatusApplications)
      bonus += applications.reduce(
        (maximum, application) => Math.max(maximum, application.potencyBasisPoints ?? 2000),
        0,
      )
    }
    return 10000 + bonus
  }
  if (state.effectStackingPolicyVersion !== 1) return 12_000
  const applications = getStatusRow(state, recipientId).statuses.reduce((sum, status) => {
    const tags =
      getStatusDefinition(content, status.statusId, status.statusVersion).gameplayTags ?? []
    return tags.includes('Wet') || tags.includes('Conductive') ? sum + BigInt(status.stacks) : sum
  }, 0n)
  const multiplier = 10_000n + applications * 2_000n
  if (multiplier > BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError('Storm effect multiplier exceeds the safe integer range.')
  return Number(multiplier)
}

/** Pure hypothetical hit: no legality, critical rolls, costs, effects, reactions or RNG. */
export function normalBasicAttackDamageAgainst(
  state: CombatEncounterState,
  actorId: string,
  recipientId: string,
  content: CombatContentCatalog,
): number {
  const profile = effectiveCombatStatProfile(state, actorId)
  if (!profile) throw new TypeError('Summon damage reference requires its summoner stat profile.')
  const source = capturedBasicSkillSource(state, actorId, 'unarmed.basic')
  const captured = source?.definition.behaviors.find(
    (row) => row.activation === 'manual' && row.mode === 'action',
  )
  const family: 'mystic' | 'physical' =
    (profile.mysticPower ?? 0) > (profile.physicalPower ?? 0) ? 'mystic' : 'physical'
  const fallback = createPv1fBasicAttackDefinition(
    calculatePv1fBasicAttackDamage({
      physicalPower: Math.max(profile.physicalPower ?? 0, profile.mysticPower ?? 0),
    }),
    family,
  )
  const selected = combatAbilitySubject(state, recipientId)
  const requirements = {
    owner: combatAbilitySubject(state, actorId),
    selected,
    affected: selected,
    event: {
      type: 'combat_action_used',
      phase: 'before' as const,
      action: {
        classification: 'attack' as const,
        attackFamily: family,
        tags: source?.tags ?? fallback.tags,
      },
    },
  }
  const effects =
    source && captured
      ? effectiveBasicSkillBehavior(state, source, captured).effects.flatMap((row) =>
          (row.payload.type === 'damage' ||
            row.payload.type === 'pierce' ||
            isAttackTag(row.payload)) &&
          evaluateAbilitySelectedRequirements(row.requirements ?? null, requirements, [selected])
            ? [nativeCombatTagPayload(row.payload)]
            : [],
        )
      : fallback.effects.map((effect) =>
          effect.type === 'damage'
            ? {
                ...effect,
                defenseKind: family === 'mystic' ? ('ward' as const) : ('armor' as const),
              }
            : effect,
        )
  if (!effects.some((effect) => effect.type === 'damage' && !effect.vengeance)) return 0
  const annotated = captureAttackTagDamage(state, { effects }, content, false, actorId)
  return annotated.effects.reduce((total, effect) => {
    if (effect.type !== 'damage' || (effect.recipient === 'actor' && actorId !== recipientId))
      return total
    const stormBonus =
      effect.element === 'storm' &&
      (hasGameplayTag(state, recipientId, 'Wet', content) ||
        hasGameplayTag(state, recipientId, 'Conductive', content))
    return (
      total +
      resolveDamageAmount(
        state,
        actorId,
        recipientId,
        effect,
        content,
        stormBonus ? stormDamageMultiplier(state, recipientId, content) : 10000,
        false,
        undefined,
        false,
      )
    )
  }, 0)
}

function resolveDamageAmount(
  state: CombatEncounterState,
  actorId: string,
  recipientId: string,
  effect: Extract<CombatEffectDefinition, { type: 'damage' }>,
  content: CombatContentCatalog,
  elementalMultiplier = 10_000,
  critical = false,
  groundArea?: CombatGroundAreaInstance,
  skillDamage = true,
  commandDamageBonuses?: readonly CombatCommandDamageBonus[],
  preview = false,
): number {
  const outgoingState = groundArea ? withGroundCasterForDamage(state, groundArea) : state
  let amount = effect.amount
  if (effect.defenseKind && amount > 0 && effect.piercing !== true) {
    const defense = effectiveCombatStatProfile(state, recipientId)?.[effect.defenseKind]
    if (defense === undefined)
      throw new TypeError('Stat-driven Skill damage requires recipient defenses.')
    amount = mitigateDamageByDefense(amount, terrainAdjustedDefense(state, recipientId, defense))
  }

  if (
    getCombatant(outgoingState.tactical.battle, actorId).teamId !==
    getCombatant(state.tactical.battle, recipientId).teamId
  ) {
    amount = duelBalancedDirectDamage(state, amount)
  }

  if (critical && amount > 0) {
    amount = scaleByBasisPoints(amount, COMBAT_CRITICAL_DAMAGE_BASIS_POINTS)
  }

  if (
    (state.statBridge?.rulesVersion === 3 || state.statBridge?.rulesVersion === 4) &&
    actorId !== recipientId &&
    amount > 0
  ) {
    const attacker = effectiveCombatStatProfile(outgoingState, actorId)
    const defender = effectiveCombatStatProfile(state, recipientId)
    if (attacker?.level === undefined || defender?.level === undefined) {
      throw new TypeError('Combat rules v3 damage requires attacker and defender Levels.')
    }
    amount = scaleByBasisPoints(
      amount,
      combatLevelDamageModifierBasisPoints(attacker.level, defender.level),
    )
  }

  if (effect.facingModifiersBasisPoints && actorId !== recipientId) {
    const actorPlacement = getPlacement(outgoingState.tactical, actorId)
    const targetPlacement = getPlacement(state.tactical, recipientId)
    const relation = classifyFacingRelation(
      targetPlacement.position,
      targetPlacement.facing,
      actorPlacement.position,
      state.tactical.topology,
    )
    amount = scaleByBasisPoints(amount, effect.facingModifiersBasisPoints[relation])
  }

  const blindsideStatuses = [
    ...getStatusRow(state, actorId).statuses.filter((status) => status.statusId === 'blindside'),
    ...getStatusRow(state, recipientId).statuses.filter(
      (status) => status.statusId === BLINDSIDE_DEBUFF_STATUS_ID,
    ),
  ]
  if (skillDamage && actorId !== recipientId && amount > 0 && blindsideStatuses.length > 0) {
    const source = getPlacement(state.tactical, actorId)
    const target = getPlacement(state.tactical, recipientId)
    const relation = classifyFacingRelation(
      target.position,
      target.facing,
      source.position,
      state.tactical.topology,
    )
    const statuses = blindsideStatuses
    for (const status of state.effectStackingPolicyVersion === 1
      ? statuses
      : statuses.slice(0, 1)) {
      const applications =
        state.effectStackingPolicyVersion === 1
          ? combatStatusApplications(status)
          : [{ ...status, stacks: 1 }]
      for (const application of applications) {
        const modifiers = application.blindsideModifiersBasisPoints ?? DEFAULT_BLINDSIDE_MODIFIERS
        const multiplier =
          relation === 'front' ? BLINDSIDE_FRONT_MULTIPLIER_BASIS_POINTS : modifiers[relation]
        for (
          let count = 0;
          count < application.stacks &&
          multiplier !== BLINDSIDE_FRONT_MULTIPLIER_BASIS_POINTS &&
          amount > 0;
          count += 1
        )
          amount = scaleByBasisPoints(amount, multiplier)
      }
    }
  }

  for (const status of getStatusRow(state, recipientId).statuses) {
    if (status.timingState === 'pending') continue
    const definition = getStatusDefinition(content, status.statusId, status.statusVersion)
    for (const application of state.effectStackingPolicyVersion === 1
      ? combatStatusApplications(status)
      : [status]) {
      const authoredPotency = application.potencyBasisPoints
      const damageTakenMultiplier =
        application.damageTakenMultiplierBasisPoints ??
        (authoredPotency === undefined
          ? definition.damageTakenMultiplierBasisPoints
          : definition.damageTakenMultiplierBasisPoints < 10_000
            ? Math.max(0, 10_000 - authoredPotency)
            : definition.damageTakenMultiplierBasisPoints > 10_000
              ? 10_000 + authoredPotency
              : 10_000)
      if (
        damageTakenMultiplier === 10_000 ||
        (effect.piercing === true && damageTakenMultiplier < 10_000)
      )
        continue
      for (let stack = 0; stack < application.stacks && amount > 0; stack += 1) {
        const nextAmount = scaleByBasisPoints(amount, damageTakenMultiplier)
        if (nextAmount === amount) break
        amount = nextAmount
      }
    }
  }

  const calculateMultiplier =
    state.conditionalDamageRoundingPolicyVersion === 1
      ? conditionalDamageRatio
      : conditionalDamageMultiplier
  const multiplier = calculateMultiplier(
    state,
    actorId,
    recipientId,
    content,
    elementalMultiplier,
    {
      packetElement: effect.element,
      packetPiercing: effect.shattersBarrier === true || effect.piercing === true,
      ignoreIncomingMitigation: effect.piercing === true,
      outgoingState,
      commandDamageBonuses,
    },
  )
  // Round once at the existing final modifier boundary. Periodic ticks never enter this path.
  const settled = scaleSuppressedDirectDamage(
    amount,
    multiplier,
    outgoingSuppressionBasisPoints(outgoingState, actorId),
  )
  const hostile =
    getCombatant(outgoingState.tactical.battle, actorId).teamId !==
    getCombatant(state.tactical.battle, recipientId).teamId
  return (preview && effect.attackTagCapture?.ruinPolicyVersion !== 1) || !hostile
    ? settled
    : applyAttackTagDamage(
        settled,
        effect,
        recipientId,
        critical,
        currentCombatRuinBonus(state, effect, recipientId, content),
      )
}

function applyStatusState(
  state: CombatEncounterState,
  sourceCombatantId: string,
  recipientId: string,
  statusId: string,
  stacks: number,
  content: CombatContentCatalog,
  durationTurns?: number,
  potencyBasisPoints?: number,
  blindsideModifiersBasisPoints?: BlindsideModifiers,
  statusDurationScope?: 'rounds',
  tuning: CombatStatusTuning = {},
  counter?: CombatCounterProfile,
): CombatEncounterState {
  validateCombatStatusTuning(tuning, statusId)
  if (statusId === 'counter') validateCombatCounterProfile(counter)
  assertPositiveSafeInteger(stacks, 'status stacks')
  if (
    durationTurns !== undefined &&
    (!Number.isSafeInteger(durationTurns) ||
      durationTurns < 1 ||
      durationTurns > CURRENT_EFFECT_DURATION_MAXIMUM_TURNS)
  ) {
    throw new RangeError(
      `Persistent status duration must be an integer from 1 to ${CURRENT_EFFECT_DURATION_MAXIMUM_TURNS} turns.`,
    )
  }
  if (
    potencyBasisPoints !== undefined &&
    (!Number.isSafeInteger(potencyBasisPoints) ||
      potencyBasisPoints < 100 ||
      potencyBasisPoints > maximumCombatStatusPotencyBasisPoints(statusId))
  ) {
    throw new RangeError(
      `Status potency must be from 1 to ${maximumCombatStatusPotencyBasisPoints(statusId) / 100} percentage points.`,
    )
  }
  const definition = getStatusDefinitionById(content, statusId)
  const blindsideModifiers = isBlindsideStatusId(statusId)
    ? { ...(blindsideModifiersBasisPoints ?? DEFAULT_BLINDSIDE_MODIFIERS) }
    : undefined
  if (blindsideModifiers) validateBlindsideModifiers(blindsideModifiers)
  if (statusId === 'suppress') {
    durationTurns ??= 2
    potencyBasisPoints ??= DEFAULT_SUPPRESS_BASIS_POINTS
  }
  const remainingOwnerTurnStarts =
    durationTurns === undefined ? definition.durationOwnerTurnStarts : durationTurns + 1
  const usesOwnerTurnEndClock = Boolean(
    state.effectTimingPolicy ||
    statusId === 'counter' ||
    isBlindsideStatusId(statusId) ||
    (state.elementalDamagePolicyVersion !== undefined &&
      ['frozen', 'wet', 'conductive'].includes(statusId)),
  )
  const originalDurationTurns = usesOwnerTurnEndClock
    ? (durationTurns ??
      Math.max(1, definition.durationOwnerTurnStarts - (definition.endOfTurn ? 0 : 1)))
    : remainingOwnerTurnStarts
  const existing = getStatus(state, recipientId, statusId, sourceCombatantId)
  const nextStacks =
    statusId === 'suppress'
      ? 1
      : existing
        ? state.effectStackingPolicyVersion === 1
          ? addEffectApplications(existing.stacks, stacks)
          : addClampedSafeInteger(existing.stacks, stacks, 1, definition.maximumStacks)
        : state.effectStackingPolicyVersion === 1
          ? stacks
          : Math.min(definition.maximumStacks, stacks)
  let nextStatus: CombatStatusInstance = existing
    ? {
        ...existing,
        stacks: nextStacks,
        ...combatStatusTuning(tuning),
        originalDurationTurns,
        remainingOwnerTurnStarts,
        sourceCombatantId,
        ...(potencyBasisPoints !== undefined ? { potencyBasisPoints } : {}),
        ...(blindsideModifiers ? { blindsideModifiersBasisPoints: blindsideModifiers } : {}),
      }
    : {
        ...(definition.markAccuracyBonusBasisPoints !== undefined
          ? { sourceScopedMark: true as const }
          : {}),
        statusId: definition.id,
        statusVersion: definition.version,
        stacks: nextStacks,
        ...combatStatusTuning(tuning),
        originalDurationTurns,
        remainingOwnerTurnStarts,
        sourceCombatantId,
        ...(potencyBasisPoints !== undefined ? { potencyBasisPoints } : {}),
        ...(blindsideModifiers ? { blindsideModifiersBasisPoints: blindsideModifiers } : {}),
      }

  if (counter) nextStatus.counter = { ...counter }

  if (existing && existing.sourceCombatantId !== sourceCombatantId)
    delete nextStatus.sourceCommandVisibility

  if (state.effectStackingPolicyVersion === 1 && statusId !== 'suppress') {
    nextStatus.applicationModifiers = [
      ...(existing ? combatStatusApplications(existing) : []),
      {
        stacks,
        sourceCombatantId,
        originalDurationTurns,
        ...combatStatusTuning(tuning),
        ...(counter ? { counter: { ...counter } } : {}),
        ...(potencyBasisPoints === undefined ? {} : { potencyBasisPoints }),
        ...(blindsideModifiers ? { blindsideModifiersBasisPoints: blindsideModifiers } : {}),
      },
    ]
  }

  if (usesOwnerTurnEndClock) {
    if (nextStatus.durationScope === 'rounds') {
      delete nextStatus.durationScope
      delete nextStatus.remainingRoundBoundaries
    }
    nextStatus.timingState = 'active'
    nextStatus.remainingOwnerTurnEnds =
      durationTurns ??
      Math.max(1, definition.durationOwnerTurnStarts - (definition.endOfTurn ? 0 : 1))
    nextStatus.remainingOwnerTurnStarts = nextStatus.remainingOwnerTurnEnds
  }
  if (statusId === 'suppress') {
    delete nextStatus.ruinApplicationId
    if (statusDurationScope === 'rounds') {
      nextStatus.durationScope = 'rounds'
      nextStatus.remainingRoundBoundaries = nextStatus.remainingOwnerTurnEnds ?? durationTurns!
    }
    if (state.effectTimingPolicy && statusDurationScope !== 'rounds') {
      delete nextStatus.skipCurrentOwnerTurnEnd
      if (state.tactical.battle.currentTurn?.combatantId === recipientId)
        nextStatus.skipCurrentOwnerTurnEnd = true
    }
    nextStatus = mergeSuppressStatus(existing ?? undefined, nextStatus, state, recipientId)
  }
  const statusState = state.statusState.map((candidate) =>
    candidate.combatantId === recipientId
      ? {
          ...candidate,
          statuses: [
            ...candidate.statuses.filter((status) => status !== existing),
            nextStatus,
          ].sort(compareCombatStatusInstances),
        }
      : candidate,
  )
  const nextState = synchronizeCombatInitiative({ ...state, statusState })
  assertValidCombatEncounterState(nextState)
  return nextState
}

/** Boundary countdown/removal mutates each native status independently before queued dispatch. */
function applyObservedStatusBoundary(
  state: CombatEncounterState,
  statusState: CombatEncounterState['statusState'],
  events: readonly CombatResolutionEvent[],
  nativeHooks?: CombatNativeExecutionHooks,
): CombatEncounterState {
  if (!nativeHooks) return pruneCombatEndure({ ...state, statusState })
  let next = state
  for (const row of state.statusState) {
    const after = statusState.find((candidate) => candidate.combatantId === row.combatantId)!
    for (const status of row.statuses) {
      const replacement = after.statuses.find(
        (candidate) =>
          candidate.statusId === status.statusId &&
          candidate.sourceCombatantId === status.sourceCombatantId,
      )
      if (replacement === status) continue
      const changed = {
        ...next,
        statusState: next.statusState.map((current) =>
          current.combatantId !== row.combatantId
            ? current
            : {
                ...current,
                statuses: current.statuses.flatMap((candidate) =>
                  candidate === status ? (replacement ? [replacement] : []) : [candidate],
                ),
              },
        ),
      }
      const receipts = replacement
        ? []
        : events.filter(
            (event) =>
              event.event === 'status_expired' &&
              event.combatantId === row.combatantId &&
              event.statusId === status.statusId &&
              (!event.sourceCombatantId || event.sourceCombatantId === status.sourceCombatantId),
          )
      next = observeCombatNativeMutation(
        nativeHooks,
        next,
        { state: changed, events: receipts },
        {
          triggeringCombatantId: status.sourceCombatantId,
          affectedCombatantIds: [row.combatantId],
          prepaid: true,
        },
      ).state
    }
  }
  return next
}

function expireOwnerTurnStartStatuses(
  state: CombatEncounterState,
  combatantId: string,
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  const reversal = beginCombatReversalOwnerTurn(state, combatantId)
  state = reversal.state
  const row = getStatusRow(state, combatantId)
  const kept: CombatStatusInstance[] = []
  const events: CombatResolutionEvent[] = [...reversal.events]

  for (const status of row.statuses) {
    const definition = getStatusDefinition(content, status.statusId, status.statusVersion)
    if (status.remainingOwnerTurnEnds !== undefined || definition.endOfTurn) {
      kept.push(status)
      continue
    }
    const remaining = status.remainingOwnerTurnStarts - 1
    if (remaining <= 0) {
      events.push({
        event: 'status_expired',
        combatantId,
        statusId: status.statusId,
        ...(status.sourceScopedMark === true
          ? { sourceCombatantId: status.sourceCombatantId }
          : {}),
      })
    } else {
      kept.push({ ...status, remainingOwnerTurnStarts: remaining })
    }
  }

  const statusState = state.statusState.map((candidate) =>
    candidate.combatantId === combatantId ? { ...candidate, statuses: kept } : candidate,
  )
  const nextState = synchronizeCombatInitiative(
    applyObservedStatusBoundary(state, statusState, events, nativeHooks),
  )
  const released = releaseExpiredCombatEndure(
    state,
    { state: nextState, events },
    content,
    nativeHooks,
  )
  assertValidCombatEncounterState(released.state)
  return released
}

function removeStatuses(
  state: CombatEncounterState,
  recipientId: string,
  statusIds: readonly string[],
): CombatEncounterState {
  return {
    ...state,
    statusState: state.statusState.map((row) =>
      row.combatantId === recipientId
        ? {
            ...row,
            statuses: row.statuses.filter((status) => !statusIds.includes(status.statusId)),
          }
        : row,
    ),
  }
}

function resolveEndOfTurnStatuses(
  state: CombatEncounterState,
  combatantId: string,
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  let nextState = state
  const events: CombatResolutionEvent[] = []
  for (const status of getStatusRow(state, combatantId).statuses) {
    const definition = getStatusDefinition(content, status.statusId, status.statusVersion)
    if (!definition.endOfTurn) continue
    // Periodic values are fixed, do not roll accuracy, and do not trigger ordinary on-hit modifiers.
    const target = getCombatant(nextState.tactical.battle, combatantId)
    if (target.hp > 0) {
      const amount = definition.endOfTurn.amount * status.stacks
      const barrier =
        definition.endOfTurn.type === 'damage'
          ? absorbIndirectDamageWithBarrier(
              nextState,
              status.sourceCombatantId,
              combatantId,
              `status.${status.statusId}`,
              amount,
              { content },
            )
          : null
      const invoked = barrier
        ? settleInvokedLoss(
            barrier.state,
            target,
            'hp',
            target.hp - barrier.remainingDamage,
            status.sourceCombatantId,
          )
        : null
      const hpAfter =
        definition.endOfTurn.type === 'damage'
          ? invoked!.unit.hp
          : Math.max(
              target.hp,
              Math.min(
                readInvokedResourceCeiling(nextState, target, 'hp'),
                target.hp + incomingHealingAmount(nextState, combatantId, amount, content),
              ),
            )
      const beforeTick = nextState
      if (barrier) {
        nextState = invoked!.state
        events.push(...barrier.events)
      }
      nextState = withUpdatedCombatant(
        nextState,
        combatantId,
        invoked?.unit ?? { ...target, hp: hpAfter },
      )
      events.push({
        event: definition.endOfTurn.type === 'damage' ? 'damage_applied' : 'healing_applied',
        actionId: `status.${status.statusId}`,
        ...(definition.endOfTurn.type === 'damage'
          ? captureCounterReturn(beforeTick, combatantId)
          : {}),
        sourceCombatantId: status.sourceCombatantId,
        targetCombatantId: combatantId,
        amount: invoked?.lossAmount ?? Math.abs(target.hp - hpAfter),
        ...(barrier ? captureDamageOverkill(barrier.damageBeforeHpLimit, invoked!.lossAmount) : {}),
        hpBefore: target.hp,
        hpAfter,
      })
      nextState = observeCombatNativeMutation(
        nativeHooks,
        beforeTick,
        { state: nextState, events: [...(barrier?.events ?? []), events[events.length - 1]!] },
        {
          triggeringCombatantId: status.sourceCombatantId,
          affectedCombatantIds: [combatantId],
          prepaid: true,
        },
      ).state
      const shared = settleIndirectSoulBindingDamage(
        nextState,
        barrier,
        status.sourceCombatantId,
        `status.${status.statusId}`,
        content,
        nativeHooks,
      )
      nextState = shared.state
      events.push(...(invoked?.events ?? []), ...shared.events)
    }
    if (definition.endOfTurn.type === 'damage' && target.hp > 0) {
      const revealed = removeGameplayTags(
        nextState,
        status.sourceCombatantId,
        combatantId,
        `status.${status.statusId}`,
        ['Invisible'],
        content,
      )
      nextState = observeCombatNativeMutation(nativeHooks, nextState, revealed, {
        triggeringCombatantId: status.sourceCombatantId,
        affectedCombatantIds: [combatantId],
        prepaid: true,
      }).state
      events.push(...revealed.events)
    }
    if (status.remainingOwnerTurnEnds !== undefined) continue
    const remaining = status.remainingOwnerTurnStarts - 1
    if (remaining === 0) {
      const expired = {
        state: removeStatuses(nextState, combatantId, [status.statusId]),
        events: [{ event: 'status_expired' as const, combatantId, statusId: status.statusId }],
      }
      nextState = observeCombatNativeMutation(nativeHooks, nextState, expired, {
        affectedCombatantIds: [combatantId],
        prepaid: true,
      }).state
      events.push(...expired.events)
    } else {
      nextState = {
        ...nextState,
        statusState: nextState.statusState.map((row) =>
          row.combatantId === combatantId
            ? {
                ...row,
                statuses: row.statuses.map((current) =>
                  current.statusId === status.statusId
                    ? { ...current, remainingOwnerTurnStarts: remaining }
                    : current,
                ),
              }
            : row,
        ),
      }
    }
  }
  return { state: nextState, events }
}

function resolveCurrentEndOfTurnDots(
  state: CombatEncounterState,
  combatantId: string,
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  let nextState = state
  const events: CombatResolutionEvent[] = []
  const commands = new Map<string, number | undefined>()
  const tick = (
    statusId: 'poison' | 'bleed' | 'burn',
    sourceCombatantId: string,
    sourceActionId: string,
    amount: number,
    originalCommandId?: number,
  ) => {
    const target = getCombatant(nextState.tactical.battle, combatantId)
    if (target.hp <= 0) return
    const actionId = statusId === 'bleed' ? sourceActionId : `status.${statusId}.current.v1`
    const key = JSON.stringify([sourceCombatantId, sourceActionId, originalCommandId ?? null])
    if (!commands.has(key)) {
      const allocated = allocateSummonDamageCommand(nextState, sourceCombatantId, content)
      nextState = allocated.state
      commands.set(key, allocated.commandId)
    }
    const beforeTick = nextState
    const barrier = absorbIndirectDamageWithBarrier(
      nextState,
      sourceCombatantId,
      combatantId,
      actionId,
      amount,
      { content, commandId: commands.get(key) },
    )
    const invoked = settleInvokedLoss(
      barrier.state,
      target,
      'hp',
      target.hp - barrier.remainingDamage,
      sourceCombatantId,
    )
    nextState = invoked.state
    const hpAfter = invoked.unit.hp
    events.push(...barrier.events)
    nextState = withUpdatedCombatant(nextState, combatantId, invoked.unit)
    events.push({
      event: 'damage_applied',
      actionId,
      ...captureCounterReturn(beforeTick, combatantId),
      sourceCombatantId,
      targetCombatantId: combatantId,
      amount: invoked.lossAmount,
      ...captureDamageOverkill(barrier.damageBeforeHpLimit, invoked.lossAmount),
      hpBefore: target.hp,
      hpAfter,
      ...(state.effectTimingPolicy || state.effectStackingPolicyVersion === 1
        ? { statusId, sourceActionId }
        : {}),
      ...(state.dotTriggerPolicyVersion !== undefined
        ? { damageTrigger: 'scheduled-tick' as const }
        : {}),
    })
    nextState = observeCombatNativeMutation(
      nativeHooks,
      beforeTick,
      { state: nextState, events: [...barrier.events, events[events.length - 1]!] },
      {
        triggeringCombatantId: sourceCombatantId,
        affectedCombatantIds: [combatantId],
        prepaid: true,
      },
    ).state
    events.push(...invoked.events)
    const shared = settleIndirectSoulBindingDamage(
      nextState,
      barrier,
      sourceCombatantId,
      actionId,
      content,
      nativeHooks,
    )
    nextState = shared.state
    events.push(...shared.events)
    if (hpAfter < target.hp) {
      const revealed = removeGameplayTags(
        nextState,
        sourceCombatantId,
        combatantId,
        actionId,
        ['Invisible'],
        content,
      )
      nextState = observeCombatNativeMutation(nativeHooks, nextState, revealed, {
        triggeringCombatantId: sourceCombatantId,
        affectedCombatantIds: [combatantId],
        prepaid: true,
      }).state
      events.push(...revealed.events)
    }
  }
  const poisonTicks = currentPoisonEndTurnInstances(nextState, combatantId)
  nextState = observeCombatNativeMutation(
    nativeHooks,
    nextState,
    { state: advanceCurrentPoisonEndTurn(nextState, combatantId), events: [] },
    { affectedCombatantIds: [combatantId], prepaid: true },
  ).state
  for (const instance of poisonTicks)
    tick(
      'poison',
      instance.sourceCombatantId,
      instance.sourceActionId,
      currentPoisonTickDamage(instance),
      instance.summonDamageCommandId,
    )
  if (getCombatant(nextState.tactical.battle, combatantId).hp <= 0)
    return { state: nextState, events }
  const bleedTurn = advanceCurrentBleedEndTurn(nextState, combatantId)
  nextState = observeCombatNativeMutation(
    nativeHooks,
    nextState,
    { state: bleedTurn.state, events: [] },
    { affectedCombatantIds: [combatantId], prepaid: true },
  ).state
  for (const instance of bleedTurn.stacks)
    tick(
      'bleed',
      instance.sourceCombatantId,
      instance.sourceActionId,
      currentBleedTickDamage(instance),
      instance.summonDamageCommandId,
    )
  if (getCombatant(nextState.tactical.battle, combatantId).hp <= 0)
    return { state: nextState, events }
  const burnTurn = advanceCurrentBurnEndTurn(nextState, combatantId)
  nextState = observeCombatNativeMutation(
    nativeHooks,
    nextState,
    { state: burnTurn.state, events: [] },
    { affectedCombatantIds: [combatantId], prepaid: true },
  ).state
  for (const { instance, damage } of burnTurn.ticks)
    tick(
      'burn',
      instance.sourceCombatantId,
      instance.sourceActionId,
      damage,
      instance.summonDamageCommandId,
    )
  return { state: nextState, events }
}

function resolveInvokedTurnEnd(
  state: CombatEncounterState,
  id: string,
  turnNumber: number,
): CombatResolutionTransition {
  const events: CombatResolutionEvent[] = []
  let unit = getCombatant(state.tactical.battle, id)
  const demise = invokedAbsoluteDemiseDue(state, id, turnNumber)
  for (const resource of ['hp', 'mp'] as const) {
    const loss =
      demise && resource === 'hp'
        ? [{ sourceId: id, actionId: 'incarnation.forsaken-boundary', amount: unit.hp }]
        : invokedTurnEndLoss(state, unit, resource, turnNumber)
    for (const row of loss) {
      if (!row.amount || unit.hp <= 0) break
      const before = unit[resource]
      const applied = settleInvokedLoss(
        state,
        unit,
        resource,
        before - row.amount,
        row.sourceId,
        demise,
      )
      state = withUpdatedCombatant(applied.state, id, applied.unit)
      unit = applied.unit
      events.push(
        resource === 'hp'
          ? {
              event: 'damage_applied',
              actionId: row.actionId,
              sourceCombatantId: row.sourceId,
              targetCombatantId: id,
              hpBefore: before,
              hpAfter: unit.hp,
              amount: Math.max(0, before - unit.hp),
            }
          : {
              event: 'resource_changed',
              actionId: row.actionId,
              sourceCombatantId: row.sourceId,
              targetCombatantId: id,
              resource: 'mp',
              before,
              after: unit.mp,
              delta: unit.mp - before,
            },
        ...applied.events,
      )
    }
  }
  return { state: finishInvokedEffects(state, id, turnNumber), events }
}

/** Internal whole-command consequence seam, shared with native movement. */
export function finishCombatNativeConsequences(
  state: CombatEncounterState,
): CombatResolutionTransition {
  const completed = completeBattleIfResolved(state)
  return { state: synchronizeCombatInitiative(completed.state), events: completed.events }
}
function completeBattleIfResolved(state: CombatEncounterState): CombatResolutionTransition {
  const reversal = reconcileCombatReversalState(state)
  state = reversal.state
  if (state.tactical.battle.lifecycle !== 'active') {
    return reversal
  }

  const activeTeams = new Set(
    state.tactical.battle.combatants
      .filter((combatant) => combatant.hp > 0)
      .map((combatant) => combatant.teamId),
  )
  if (activeTeams.size > 1) {
    return reversal
  }

  const winningTeamId = [...activeTeams][0] ?? null
  const battle: BattleState = reorderBattleInitiative({
    ...state.tactical.battle,
    lifecycle: 'completed',
    currentTurn: null,
  })
  const nextState = withBattle(
    state.percentageDotPolicyVersion === 1
      ? pruneCombatAbilityActionHistory({ ...state, pendingEffects: [], percentageDotCommands: [] })
      : state,
    battle,
  )
  const terminalReversal = reconcileCombatReversalState(nextState)
  return {
    state: terminalReversal.state,
    events: [
      ...reversal.events,
      ...terminalReversal.events,
      { event: 'battle_completed', winningTeamId },
    ],
  }
}

function withBattle(state: CombatEncounterState, battle: BattleState): CombatEncounterState {
  const tactical = createTacticalBattleState({ ...state.tactical, battle })
  const defeated = new Set(battle.combatants.filter((unit) => unit.hp <= 0).map((unit) => unit.id))
  const statusState = state.statusState.map((row) =>
    defeated.has(row.combatantId) &&
    row.statuses.some((status) => isBlindsideStatusId(status.statusId))
      ? { ...row, statuses: row.statuses.filter((status) => !isBlindsideStatusId(status.statusId)) }
      : row,
  )
  let nextState = advanceCombatGroundAreas(
    clearDefeatedRecovery({ ...state, statusState, tactical }),
  )
  if (nextState.percentageDotPolicyVersion === 1 && nextState.effectState) {
    const alive = new Set(
      battle.lifecycle === 'active'
        ? battle.combatants.filter((row) => row.hp > 0).map((row) => row.id)
        : [],
    )
    const effects = normalizeCombatEffectState(nextState.effectState)
    nextState = {
      ...nextState,
      effectState: {
        ...effects,
        poison: effects.poison.filter((row) => alive.has(row.targetCombatantId)),
        burn: effects.burn.filter((row) => alive.has(row.targetCombatantId)),
        bleed: effects.bleed.filter((row) => alive.has(row.targetCombatantId)),
      },
    }
  }
  nextState = pruneCombatEndure(nextState)
  assertValidCombatEncounterState(nextState)
  return nextState
}

function withUpdatedCombatant(
  state: CombatEncounterState,
  combatantId: string,
  combatant: BattleCombatant,
): CombatEncounterState {
  const battle: BattleState = {
    ...state.tactical.battle,
    combatants: state.tactical.battle.combatants.map((candidate) =>
      candidate.id === combatantId ? combatant : candidate,
    ),
  }

  if (
    battle.lifecycle === 'active' &&
    battle.currentTurn?.combatantId === combatantId &&
    combatant.hp <= 0
  ) {
    throw new Error('P2.3 does not permit the current actor to defeat itself during its Action.')
  }

  return withBattle(state, battle)
}

function resolveEffectRecipients(
  actorId: string,
  primaryCombatantId: string | null,
  affectedCombatantIds: readonly string[],
  recipient: CombatEffectRecipient,
): string[] {
  if (recipient === 'actor') return [actorId]
  if (recipient === 'primary-unit') return primaryCombatantId ? [primaryCombatantId] : []
  return [...affectedCombatantIds]
}

function hasStatus(state: CombatEncounterState, combatantId: string, statusId: string): boolean {
  return getStatus(state, combatantId, statusId) !== null
}

function getStatus(
  state: CombatEncounterState,
  combatantId: string,
  statusId: string,
  sourceCombatantId?: string,
): CombatStatusInstance | null {
  return (
    getStatusRow(state, combatantId).statuses.find(
      (status) =>
        status.statusId === statusId &&
        (status.sourceScopedMark !== true ||
          sourceCombatantId === undefined ||
          status.sourceCombatantId === sourceCombatantId),
    ) ?? null
  )
}

function getStatusRow(state: CombatEncounterState, combatantId: string): CombatantStatusState {
  const row = state.statusState.find((candidate) => candidate.combatantId === combatantId)
  if (!row) throw new Error(`Missing status state for combatant ${combatantId}.`)
  return row
}

function getStatusDefinitionById(
  content: CombatContentCatalog,
  statusId: string,
): CombatStatusDefinition {
  const definition = content.statuses.find((status) => status.id === statusId)
  if (!definition) throw new Error(`Unknown combat status definition ${statusId}.`)
  return definition
}

function getStatusDefinition(
  content: CombatContentCatalog,
  statusId: string,
  version: number,
): CombatStatusDefinition {
  const definition = getStatusDefinitionById(content, statusId)
  if (definition.version !== version) {
    throw new Error(`Combat status ${statusId} version does not match the pinned status instance.`)
  }
  return definition
}

function getCombatant(battle: BattleState, combatantId: string): BattleCombatant {
  const combatant = battle.combatants.find((candidate) => candidate.id === combatantId)
  if (!combatant) throw new Error(`Unknown combatant ${combatantId}.`)
  return combatant
}

function getPlacement(tactical: TacticalBattleState, combatantId: string): CombatPlacement {
  const placement = tactical.placements.find((candidate) => candidate.combatantId === combatantId)
  if (!placement) throw new Error(`Missing tactical placement for combatant ${combatantId}.`)
  return placement
}

function getTile(tactical: TacticalBattleState, position: GridPosition): CombatTile {
  const tile = tactical.tiles.find((candidate) => positionsEqual(candidate.position, position))
  if (!tile) throw new Error(`No tactical tile exists at ${position.x},${position.y}.`)
  return tile
}

function getOccupantId(tactical: TacticalBattleState, position: GridPosition): string | null {
  return getLivingOccupantId(tactical, position)
}

function isTeamPolicyAllowed(
  actor: BattleCombatant,
  target: BattleCombatant,
  policy: CombatTargetTeamPolicy,
): boolean {
  if (policy === 'any') return true
  if (policy === 'self') return actor.id === target.id
  if (policy === 'ally') return actor.teamId === target.teamId
  return actor.teamId !== target.teamId
}

function isFriendlyFireAllowed(
  actor: BattleCombatant,
  target: BattleCombatant,
  policy: CombatFriendlyFirePolicy,
): boolean {
  if (policy === 'all-units') return true
  if (policy === 'all-except-actor') return actor.id !== target.id
  if (policy === 'allies-only') return actor.teamId === target.teamId
  return actor.teamId !== target.teamId
}

function hasBaselineLineOfSight(
  state: CombatEncounterState,
  origin: GridPosition,
  target: GridPosition,
): boolean {
  return hasCombatTargetLineOfSight(state.tactical, origin, target, state.terrainOverlays)
}

function validateCombatActionDefinition(
  action: CombatActionDefinition,
  content?: CombatContentCatalog,
): void {
  validateAttackTagAction(action)
  for (const effect of action.effects) validateCombatEffectTarget(effect, action.target)
  validateCombatGroundAreaDefinition(action)
  validateVersionedCombatTargetSpec(action.target)
  validateCurrentAreaTargetRecipients(action)
  validateCombatStatusCopyAction(action, content)
  validateGameplayActionMetadata(action)
  validateCombatCommandDamageBonuses(action.commandDamageBonuses)
  collectRequiredIdentity(action.id, 'action id')
  assertPositiveSafeInteger(action.version, 'action version')
  if (action.cooldown) {
    const cooldownIssues = validateSkillCooldownDefinition(action.cooldown)
    if (cooldownIssues.length > 0) {
      throw new TypeError(`Invalid action cooldown definition: ${cooldownIssues.join(', ')}.`)
    }
  }
  assertKnownString(
    action.sourceType,
    ['basic-attack', 'basic-action', 'discipline-skill', 'scenario', 'test'],
    'action source type',
  )
  assertKnownString(
    action.target.kind,
    ['self', 'unit', 'ground-tile', 'empty-tile'],
    'target kind',
  )
  assertKnownString(
    action.target.teamPolicy,
    ['self', 'ally', 'enemy', 'any'],
    'target team policy',
  )
  assertKnownString(
    action.target.friendlyFire,
    ['enemies-only', 'allies-only', 'all-units', 'all-except-actor'],
    'friendly-fire policy',
  )
  assertKnownString(
    action.target.shape.kind,
    ['single', 'circle', 'line', 'all'],
    'target shape kind',
  )
  if (
    action.target.geometryVersion !== undefined &&
    action.target.geometryVersion !== 2 &&
    action.target.geometryVersion !== 3
  )
    throw new TypeError('Invalid geometry version.')
  if (
    action.target.shape.kind === 'all' &&
    action.target.geometryVersion !== 2 &&
    action.target.geometryVersion !== 3
  )
    throw new TypeError('All requires geometry version 2.')
  assertBoolean(action.target.requiresLineOfSight, 'requiresLineOfSight')
  assertBoolean(action.cost.spendsAction, 'spendsAction')
  assertNonNegativeSafeInteger(action.target.minimumRange, 'minimum range')
  assertNonNegativeSafeInteger(action.target.maximumRange, 'maximum range')
  if (action.target.minimumRange > action.target.maximumRange) {
    throw new RangeError('Action minimum range cannot exceed maximum range.')
  }
  if (action.target.maximumElevationDifference !== null) {
    assertNonNegativeSafeInteger(
      action.target.maximumElevationDifference,
      'maximum elevation difference',
    )
  }
  if (action.target.shape.kind === 'circle') {
    assertNonNegativeSafeInteger(action.target.shape.radius, 'circle radius')
  }
  if (action.target.shape.kind === 'line') {
    assertPositiveSafeInteger(action.target.shape.length, 'line length')
  }
  assertNonNegativeSafeInteger(action.cost.mp, 'MP cost')
  if (action.cost.hp !== undefined) assertNonNegativeSafeInteger(action.cost.hp, 'HP cost')

  if (action.effectTimingTags !== undefined) {
    if (
      !Array.isArray(action.effectTimingTags) ||
      action.effectTimingTags.length !== action.effects.length ||
      action.effectTimingTags.some(
        (tag) => tag !== undefined && !COMBAT_EFFECT_TIMING_TAGS.includes(tag),
      )
    )
      throw new TypeError('Internal effect timing tags must align with registered effects.')
  }
  if (
    action.effectTimingModes !== undefined &&
    (!Array.isArray(action.effectTimingModes) ||
      action.effectTimingModes.length !== action.effects.length ||
      action.effectTimingModes.some(
        (mode) => mode !== undefined && !['instant', 'next-round', 'delayed'].includes(mode),
      ))
  )
    throw new TypeError('Internal packet timing must align with registered effects.')
  if (
    action.effectEligibleRecipientIds !== undefined &&
    (!Array.isArray(action.effectEligibleRecipientIds) ||
      action.effectEligibleRecipientIds.length !== action.effects.length ||
      action.effectEligibleRecipientIds.some(
        (ids) =>
          ids !== undefined &&
          (!Array.isArray(ids) ||
            new Set(ids).size !== ids.length ||
            ids.some((id) => typeof id !== 'string' || !id.trim())),
      ))
  )
    throw new TypeError('Internal packet eligibility must align with registered effects.')
  if (action.effectOrigins !== undefined) {
    if (
      !Array.isArray(action.effectOrigins) ||
      action.effectOrigins.length !== action.effects.length
    )
      throw new TypeError('Effect origins must align with the effect list.')
    for (const origin of action.effectOrigins) {
      if (!origin) continue
      for (const key of ['sourceInstanceId', 'behaviorId', 'effectId'] as const)
        if (origin[key] !== undefined && (typeof origin[key] !== 'string' || !origin[key]!.trim()))
          throw new TypeError('Invalid captured packet identity.')
      if (
        !['skill', 'essence', 'resonance', 'basic', 'ascension', 'severance'].includes(
          origin.family,
        ) ||
        typeof origin.contentId !== 'string' ||
        !origin.contentId.trim() ||
        origin.contentId !== origin.contentId.trim() ||
        !Number.isSafeInteger(origin.contentVersion) ||
        origin.contentVersion < 1
      )
        throw new TypeError('Invalid pinned effect origin.')
    }
  }
  const tagSet = new Set<string>()
  for (const tag of action.tags) {
    collectRequiredIdentity(tag, 'action tag')
    if (tagSet.has(tag)) throw new Error(`Duplicate action tag ${tag}.`)
    tagSet.add(tag)
  }

  for (const requirement of action.requirements) {
    assertKnownString(
      requirement.kind,
      [
        'actor-status-present',
        'actor-status-absent',
        'target-status-present',
        'actor-hp-at-most',
        'actor-tag-present',
        'actor-tag-absent',
        'target-tag-present',
      ],
      'requirement kind',
    )
    if ('statusId' in requirement) {
      collectRequiredIdentity(requirement.statusId, 'requirement status ID')
      assertCurrentCombatStatusId(requirement.statusId)
    }
    if (requirement.kind === 'actor-hp-at-most') {
      assertBasisPoints(requirement.basisPoints, 'actor HP threshold')
    }
  }

  for (const effect of action.effects) {
    validateRecoveryEffect(effect)
    validateBarrierEffect(effect)
    assertKnownString(
      effect.type,
      [
        'weak-point',
        'spike',
        'ruin',
        'damage',
        'healing',
        'percentage-recovery',
        'resource-change',
        'apply-status',
        'remove-status',
        'return-to-turn-start',
        'create-terrain',
        'displace',
        'poison',
        'bleed',
        'burn',
        'barrier-change',
        'copy-statuses',
        'loot',
        'endure',
      ],
      'effect type',
    )
    if (effect.type === 'create-terrain') {
      continue
    }
    if (effect.type === 'displace') {
      if (content) getStatusDefinitionById(content, 'displaced')
    }
    assertKnownString(
      effect.recipient,
      ['actor', 'primary-unit', 'affected-units'],
      'effect recipient',
    )
    if (effect.type === 'damage' || effect.type === 'healing') {
      assertNonNegativeSafeInteger(effect.amount, `${effect.type} amount`)
    }
    if (effect.type === 'poison') validateCurrentPoisonEffect(effect)
    if (effect.type === 'burn') validateCurrentBurnEffect(effect)
    if (effect.type === 'bleed') validateCurrentBleedEffect(effect)
    validateCombatCounterEffect(effect)
    validateCombatEndureEffect(effect)
    if (effect.type === 'damage' && effect.defenseKind !== undefined)
      assertKnownString(effect.defenseKind, ['armor', 'ward'], 'damage defense kind')
    if (effect.type === 'damage' && effect.facingModifiersBasisPoints) {
      // Historical Perfect Opening v1 authors 220%; Skill facing is separate from basic/conditional caps.
      assertBasisPoints(
        effect.facingModifiersBasisPoints.front,
        'front damage modifier',
        CURRENT_EFFECT_PERCENT_MAXIMUM_BASIS_POINTS,
      )
      assertBasisPoints(
        effect.facingModifiersBasisPoints.side,
        'side damage modifier',
        CURRENT_EFFECT_PERCENT_MAXIMUM_BASIS_POINTS,
      )
      assertBasisPoints(
        effect.facingModifiersBasisPoints.rear,
        'rear damage modifier',
        CURRENT_EFFECT_PERCENT_MAXIMUM_BASIS_POINTS,
      )
    }
    if (effect.type === 'resource-change') {
      assertKnownString(effect.resource, ['mp'], 'effect resource')
      if (!Number.isSafeInteger(effect.delta)) {
        throw new RangeError('Resource delta must be a safe integer.')
      }
    }
    if (effect.type === 'remove-status') {
      validateCombatRemovalSelection(effect)
      if (
        effect.removalMode !== undefined &&
        !['specified', 'all-debuffs'].includes(effect.removalMode)
      )
        throw new TypeError('Unsupported status removal mode.')
      if (
        !Array.isArray(effect.statusIds) ||
        effect.statusIds.length < 1 ||
        effect.statusIds.length > 32 ||
        new Set(effect.statusIds).size !== effect.statusIds.length
      )
        throw new TypeError('Status removal requires one to thirty-two distinct IDs.')
      for (const id of effect.statusIds) {
        collectRequiredIdentity(id, 'removed status ID')
        assertCurrentCombatStatusId(id)
        if (content) getStatusDefinitionById(content, id)
      }
    }
    if (
      effect.type === 'return-to-turn-start' &&
      effect.anchorMode !== undefined &&
      effect.anchorMode !== 'cast-position'
    )
      throw new TypeError('Unknown Rewind anchor mode.')
    if (
      effect.type === 'return-to-turn-start' &&
      !(
        effect.target !== undefined &&
        effect.anchorMode === 'cast-position' &&
        effect.recipient !== 'actor'
      ) &&
      (effect.recipient !== 'actor' || (effect.target !== 'self' && action.target.kind !== 'self'))
    )
      throw new TypeError('Rewind is a self-only effect.')
    if (effect.type === 'apply-status') {
      collectRequiredIdentity(effect.statusId, 'effect status ID')
      assertCurrentCombatStatusId(effect.statusId)
      assertPositiveSafeInteger(effect.stacks, 'effect status stacks')
      if (content) getStatusDefinitionById(content, effect.statusId)
    }
  }
}

function validateAttackProfile(profile: CombatAttackProfile): void {
  collectRequiredIdentity(profile.id, 'attack profile id')
  assertPositiveSafeInteger(profile.version, 'attack profile version')
  assertNonNegativeSafeInteger(profile.damage, 'attack profile damage')
  assertNonNegativeSafeInteger(profile.minimumRange, 'attack profile minimum range')
  assertNonNegativeSafeInteger(profile.maximumRange, 'attack profile maximum range')
  if (profile.minimumRange > profile.maximumRange) {
    throw new RangeError('Attack profile minimum range cannot exceed maximum range.')
  }
  if (profile.maximumElevationDifference !== null) {
    assertNonNegativeSafeInteger(
      profile.maximumElevationDifference,
      'attack profile maximum elevation difference',
    )
  }
  assertBasisPoints(profile.facingModifiersBasisPoints.front, 'front damage modifier', 20_000)
  assertBasisPoints(profile.facingModifiersBasisPoints.side, 'side damage modifier', 20_000)
  assertBasisPoints(profile.facingModifiersBasisPoints.rear, 'rear damage modifier', 20_000)
}

function validateCombatContentCatalog(content: CombatContentCatalog): void {
  const ids = new Set<string>()
  for (const status of content.statuses) {
    validateCombatAccuracyStatusDefinition(status)
    collectRequiredIdentity(status.id, 'status id')
    assertCurrentCombatStatusId(status.id)
    assertPositiveSafeInteger(status.version, 'status version')
    assertPositiveSafeInteger(status.maximumStacks, 'status maximum stacks')
    assertPositiveSafeInteger(status.durationOwnerTurnStarts, 'status duration')
    assertBasisPoints(
      status.damageTakenMultiplierBasisPoints,
      'damage taken multiplier',
      CURRENT_EFFECT_PERCENT_MAXIMUM_BASIS_POINTS,
    )
    validateDamageModifiers(status.damageModifiers)
    if (status.gameplayTags !== undefined) {
      if (
        !Array.isArray(status.gameplayTags) ||
        status.gameplayTags.length > 16 ||
        new Set(status.gameplayTags).size !== status.gameplayTags.length
      )
        throw new TypeError('Invalid gameplay tags.')
      for (const tag of status.gameplayTags) validateGameplayTag(tag)
    }
    if (status.damageModifiers?.length && status.maximumStacks !== 1)
      throw new TypeError('Conditional damage statuses must be single-stack.')
    if (status.endOfTurn) {
      assertKnownString(status.endOfTurn.type, ['damage', 'healing'], 'periodic effect')
      assertPositiveSafeInteger(status.endOfTurn.amount, 'periodic amount')
      if (status.endOfTurn.amount > 100 || status.maximumStacks > 3)
        throw new RangeError('Periodic status exceeds its bounded magnitude.')
    }
    if (status.movement) {
      if (status.movement.blocked !== undefined && typeof status.movement.blocked !== 'boolean')
        throw new TypeError('Invalid movement restriction.')
      const ap = status.movement.additionalApPerTile ?? 0
      if (!Number.isSafeInteger(ap) || ap < -10 || ap > 20)
        throw new RangeError('Movement AP modifier must be between -10 and 20 AP per tile.')
    }
    if (ids.has(status.id)) throw new Error(`Duplicate combat status definition ${status.id}.`)
    ids.add(status.id)
  }
}

function emptyEvaluation(
  action: CombatActionDefinition,
  actorId: string | null,
  issues: readonly CombatActionIssue[],
): CombatActionEvaluation {
  return {
    legal: false,
    actionId: action.id,
    actorId,
    primaryPosition: null,
    primaryCombatantId: null,
    affectedTiles: [],
    affectedCombatantIds: [],
    projectedEffects: [],
    projectedTerrain: [],
    projectedEvents: [],
    mpCost: action.cost.mp,
    ...(action.cost.hp !== undefined ? { hpCost: action.cost.hp } : {}),
    spendsAction: action.cost.spendsAction,
    issues,
  }
}

function scaleByBasisPoints(value: number, basisPoints: number): number {
  assertNonNegativeSafeInteger(value, 'combat value')
  assertNonNegativeSafeInteger(basisPoints, 'combat basis points')
  const scaled = (BigInt(value) * BigInt(basisPoints)) / BigInt(COMBAT_BASIS_POINTS)
  if (scaled > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('Scaled combat value exceeds the safe integer range.')
  }
  return Number(scaled)
}

function scaleRatioToBasisPoints(current: number, maximum: number): number {
  assertNonNegativeSafeInteger(current, 'ratio current')
  assertPositiveSafeInteger(maximum, 'ratio maximum')
  if (current > maximum) {
    throw new RangeError('Ratio current cannot exceed its maximum.')
  }
  const scaled = (BigInt(current) * BigInt(COMBAT_BASIS_POINTS)) / BigInt(maximum)
  return Number(scaled)
}

function addClampedSafeInteger(
  current: number,
  delta: number,
  minimum: number,
  maximum: number,
): number {
  if (
    !Number.isSafeInteger(current) ||
    !Number.isSafeInteger(delta) ||
    !Number.isSafeInteger(minimum) ||
    !Number.isSafeInteger(maximum) ||
    minimum > maximum
  ) {
    throw new RangeError('Combat resource arithmetic requires safe integer bounds and values.')
  }

  const candidate = BigInt(current) + BigInt(delta)
  const lower = BigInt(minimum)
  const upper = BigInt(maximum)
  if (candidate < lower) return minimum
  if (candidate > upper) return maximum
  return Number(candidate)
}

function addEffectApplications(current: number, added: number): number {
  const total = BigInt(current) + BigInt(added)
  if (total > BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError('Effect application count exceeds the safe integer range.')
  return Number(total)
}

function positionsEqual(left: GridPosition, right: GridPosition): boolean {
  return left.x === right.x && left.y === right.y
}

function isWithinBoard(
  tactical: Pick<TacticalBattleState, 'width' | 'height'>,
  position: GridPosition,
): boolean {
  return (
    position.x >= 0 &&
    position.y >= 0 &&
    position.x < tactical.width &&
    position.y < tactical.height
  )
}

function assertValidCombatEncounterState(state: CombatEncounterState): void {
  const issues = validateCombatEncounterState(state)
  if (issues.length > 0) {
    throw new Error(`Invalid combat encounter state: ${issues[0].field}: ${issues[0].message}`)
  }
}

function assertValidCombatEncounterStateForTurnEnd(
  state: CombatEncounterState,
  outgoingDefeatedAtTurnEnd: boolean,
): void {
  if (!outgoingDefeatedAtTurnEnd) {
    assertValidCombatEncounterState(state)
    return
  }

  const currentId = state.tactical.battle.currentTurn?.combatantId ?? null
  const current = currentId
    ? (state.tactical.battle.combatants.find((combatant) => combatant.id === currentId) ?? null)
    : null
  const allowDefeatedCurrent = current !== null && current.hp <= 0
  const issues = validateCombatEncounterState(state).filter(
    (issue) =>
      !(
        allowDefeatedCurrent &&
        issue.field === 'tactical.battle.currentTurn.combatantId' &&
        issue.message === 'A defeated combatant cannot own the current turn.'
      ),
  )
  if (issues.length > 0) {
    throw new Error(`Invalid combat encounter state: ${issues[0]!.field}: ${issues[0]!.message}`)
  }
}

function assertGridPosition(position: GridPosition, field: string): void {
  if (!Number.isSafeInteger(position.x) || !Number.isSafeInteger(position.y)) {
    throw new RangeError(`${field} must contain safe integer coordinates.`)
  }
}

function collectIdentityIssue(issues: CombatEncounterIssue[], value: string, field: string): void {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) {
    issues.push({ field, message: 'Identity must be a non-empty trimmed string.' })
  }
}

function collectPositiveIntegerIssue(
  issues: CombatEncounterIssue[],
  value: number,
  field: string,
): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    issues.push({ field, message: 'Value must be a positive safe integer.' })
  }
}

function collectRequiredIdentity(value: string, field: string): void {
  if (typeof value !== 'string' || value.length === 0 || value.trim() !== value) {
    throw new TypeError(`${field} must be a non-empty trimmed string.`)
  }
}

function assertKnownString(value: unknown, allowed: readonly string[], field: string): void {
  if (typeof value !== 'string' || !allowed.includes(value)) {
    throw new TypeError(`${field} is not supported.`)
  }
}

function assertBoolean(value: unknown, field: string): void {
  if (typeof value !== 'boolean') {
    throw new TypeError(`${field} must be a boolean.`)
  }
}

function assertPositiveSafeInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new RangeError(`${field} must be a positive safe integer.`)
  }
}

function assertNonNegativeSafeInteger(value: number, field: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${field} must be a non-negative safe integer.`)
  }
}

function assertBasisPoints(
  value: number,
  field: string,
  maximum: number = COMBAT_BASIS_POINTS,
): void {
  if (!Number.isSafeInteger(value) || value < 0 || value > maximum) {
    throw new RangeError(`${field} must be an integer between 0 and ${maximum}.`)
  }
}

function arraysEqual<T>(left: readonly T[], right: readonly T[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index])
}

function compareStableString(left: string, right: string): number {
  if (left < right) return -1
  if (left > right) return 1
  return 0
}

function samePosition(a: GridPosition, b: GridPosition): boolean {
  return a.x === b.x && a.y === b.y
}

function incomingHealingAmount(
  state: CombatEncounterState,
  recipientId: string,
  amount: number,
  content: CombatContentCatalog,
): number {
  assertNonNegativeSafeInteger(amount, 'combat recovery')
  return Number(healingDownAdjustedRecovery(state, recipientId, BigInt(amount), content))
}

function applyDisplacement(
  state: CombatEncounterState,
  actorId: string,
  recipientId: string,
  actionId: string,
  effect: Extract<CombatEffectDefinition, { type: 'displace' }>,
  content: CombatContentCatalog,
  preview = false,
  nativeHooks?: CombatNativeExecutionHooks,
  capturedSourcePosition?: GridPosition,
  allFacing?: CombatPlacement['facing'],
  groundAnchor = false,
): CombatResolutionTransition {
  const source = capturedSourcePosition ?? getPlacement(state.tactical, actorId).position
  const placement = getPlacement(state.tactical, recipientId)
  const from = { ...placement.position }
  const dx = from.x - source.x
  const dy = from.y - source.y
  const profile = state.tactical.movementProfiles.find(
    (row) => row.id === placement.movementProfileId,
  )!

  let initialFailure: DisplacementFailureReason | null = null
  if (getCombatant(state.tactical.battle, recipientId).hp <= 0) initialFailure = 'target-defeated'
  else if (
    isAnchoredCombatSummon(state, recipientId) ||
    getStatusRow(state, recipientId).statuses.some(
      (status) =>
        getStatusDefinition(content, status.statusId, status.statusVersion).movement?.blocked,
    )
  )
    initialFailure = 'status-restricted'
  else if (!dx && !dy && !(recipientId === actorId && allFacing))
    initialFailure = 'direction-undefined'

  if (initialFailure) {
    return {
      state,
      events: [
        {
          event: 'displacement_failed',
          ...(effect.direction ? { direction: effect.direction } : {}),
          actionId,
          sourceCombatantId: actorId,
          combatantId: recipientId,
          reason: initialFailure,
          position: { ...from },
        },
      ],
    }
  }

  const directionMultiplier = effect.direction === 'pull' ? -1 : 1

  let nextState = state
  let current = { ...from }
  let stopReason: DisplacementFailureReason | null = null
  let movedTiles = 0
  const movementEffectEvents: CombatResolutionEvent[] = []
  const selfVector =
    recipientId === actorId &&
    allFacing &&
    (state.displacementOriginPolicyVersion !== 1 || !groundAnchor || (!dx && !dy))
      ? {
          north: { x: 0, y: -1 },
          east: { x: 1, y: 0 },
          south: { x: 0, y: 1 },
          west: { x: -1, y: 0 },
        }[allFacing]
      : undefined

  const selfMultiplier = selfVector && state.displacementOriginPolicyVersion === 1 ? -1 : 1

  for (let index = 0; index < effect.distance; index += 1) {
    if (groundAnchor && effect.direction === 'pull' && samePosition(current, source)) break
    // Pull follows the caster at each step, rather than overshooting along its original axis.
    // Push keeps the same result as the legacy rule; ties always resolve horizontally.
    const dx = current.x - source.x
    const dy = current.y - source.y
    const horizontal = Math.abs(dx) >= Math.abs(dy)
    const topology = state.tactical.topology
    const previousHex =
      topology && !selfVector ? (hexSightBetween(source, current).at(-1) ?? source) : undefined
    const outward = previousHex && combatDirectionBetween(previousHex, current, topology)
    const to =
      topology && selfVector && allFacing
        ? combatStep(current, allFacing, directionMultiplier * selfMultiplier, topology)!
        : topology && outward
          ? effect.direction === 'pull'
            ? previousHex!
            : combatStep(current, outward, 1, topology)!
          : {
              x:
                current.x +
                (selfVector ? selfVector.x * selfMultiplier : horizontal ? Math.sign(dx) : 0) *
                  directionMultiplier,
              y:
                current.y +
                (selfVector ? selfVector.y * selfMultiplier : horizontal ? 0 : Math.sign(dy)) *
                  directionMultiplier,
            }
    if (!groundAnchor && !selfVector && effect.direction === 'pull' && samePosition(to, source))
      stopReason = 'occupied-tile'
    else
      stopReason = combatFootprintLandingIssue(nextState.tactical, { ...placement, position: to })
    if (
      !stopReason &&
      !canEnterElevation(
        getTile(nextState.tactical, current).elevation,
        getTile(nextState.tactical, to).elevation,
        airborneJump(nextState, recipientId, profile.maxElevationStep, content),
        nextState.statBalancePolicyVersion,
        nextState.airborneJumpPolicyVersion,
      )
    )
      stopReason = 'elevation-step-too-high'

    if (stopReason) break

    const beforeStep = nextState
    nextState = {
      ...nextState,
      tactical: {
        ...nextState.tactical,
        placements: nextState.tactical.placements.map((unit) =>
          unit.combatantId === recipientId ? { ...unit, position: to } : unit,
        ),
      },
    }
    nextState = observeCombatNativeMutation(
      nativeHooks,
      beforeStep,
      { state: nextState, events: [] },
      { actionId, triggeringCombatantId: actorId, affectedCombatantIds: [recipientId] },
    ).state
    current = to
    movedTiles += 1

    const movementEffects = resolveCombatMovementStepEffects(nextState, recipientId, content, {
      preview,
      deferCompletion: true,
      nativeHooks,
    })
    nextState = movementEffects.state
    movementEffectEvents.push(...movementEffects.events)
    if (getCombatant(nextState.tactical.battle, recipientId).hp <= 0) {
      stopReason = 'target-defeated'
      break
    }
    if (
      isAnchoredCombatSummon(nextState, recipientId) ||
      getStatusRow(nextState, recipientId).statuses.some(
        (status) =>
          getStatusDefinition(content, status.statusId, status.statusVersion).movement?.blocked,
      )
    ) {
      stopReason = 'status-restricted'
      break
    }
  }

  if (movedTiles === 0) {
    return {
      state,
      events: [
        {
          event: 'displacement_failed',
          ...(effect.direction ? { direction: effect.direction } : {}),
          actionId,
          sourceCombatantId: actorId,
          combatantId: recipientId,
          reason: stopReason ?? 'direction-undefined',
          position: { ...from },
        },
      ],
    }
  }

  const marked =
    state.displacementPolicyVersion === 1
      ? { state: nextState, events: [] }
      : applyEffect(
          nextState,
          actorId,
          recipientId,
          actionId,
          { type: 'apply-status', recipient: 'primary-unit', statusId: 'displaced', stacks: 1 },
          content,
          new Set(),
          false,
          false,
          undefined,
          { nativeHooks, preview },
        )
  const receipt: CombatResolutionEvent = {
    event: 'combatant_displaced',
    ...(effect.direction ? { direction: effect.direction, distance: movedTiles } : {}),
    actionId,
    sourceCombatantId: actorId,
    combatantId: recipientId,
    from,
    to: { ...current },
  }
  const observed = observeCombatNativeMutation(
    nativeHooks,
    marked.state,
    { state: marked.state, events: [receipt] },
    { actionId, triggeringCombatantId: actorId, affectedCombatantIds: [recipientId] },
  )
  return {
    state: observed.state,
    events: [
      {
        event: 'combatant_displaced',
        ...(effect.direction ? { direction: effect.direction, distance: movedTiles } : {}),
        actionId,
        sourceCombatantId: actorId,
        combatantId: recipientId,
        from,
        to: { ...current },
      },
      ...movementEffectEvents,
      ...marked.events,
    ],
  }
}

export function resolveCombatMovementStepEffects(
  state: CombatEncounterState,
  combatantId: string,
  content: CombatContentCatalog,
  options: {
    preview?: boolean
    deferCompletion?: boolean
    nativeHooks?: CombatNativeExecutionHooks
    skipGround?: boolean
  } = {},
): CombatResolutionTransition {
  const poison = resolvePoisonMovementStep(
    state,
    combatantId,
    content,
    options.preview ? undefined : options.nativeHooks,
  )
  if (options.skipGround) return poison
  const ground = resolveGroundAtPosition(
    poison.state,
    combatantId,
    content,
    options.preview,
    options.deferCompletion,
    options.preview ? undefined : options.nativeHooks,
  )
  return { state: ground.state, events: [...poison.events, ...ground.events] }
}
function resolveGroundAtPosition(
  state: CombatEncounterState,
  combatantId: string,
  content: CombatContentCatalog,
  preview = false,
  deferCompletion = false,
  nativeHooks?: CombatNativeExecutionHooks,
  onProjection?: (projections: readonly CombatEffectProjection[]) => void,
): CombatResolutionTransition {
  const position = getPlacement(state.tactical, combatantId).position
  return resolveCombatGroundEntry(state, combatantId, position, (current, area, recipientId) => {
    const originalCurrent = current
    const absentCaster = !current.tactical.battle.combatants.some(
      (unit) => unit.id === area.sourceCombatantId,
    )
    current = absentCaster
      ? {
          ...current,
          tactical: {
            ...current.tactical,
            battle: {
              ...current.tactical.battle,
              combatants: [
                ...current.tactical.battle.combatants,
                { ...area.caster.combatant, hp: 0 },
              ],
              deferredInitiativeCombatantIds: [
                ...(current.tactical.battle.deferredInitiativeCombatantIds ?? []),
                area.sourceCombatantId,
              ],
            },
            placements: [...current.tactical.placements, area.caster.placement],
          },
          statusState: [
            ...current.statusState,
            { combatantId: area.sourceCombatantId, statuses: area.caster.statuses },
          ],
          ...(current.statBridge && area.caster.statProfile
            ? {
                statBridge: {
                  ...current.statBridge,
                  combatants: [...current.statBridge.combatants, area.caster.statProfile],
                },
              }
            : {}),
        }
      : current
    const groundHooks: CombatNativeExecutionHooks | undefined = nativeHooks
      ? {
          ...nativeHooks,
          observeMutation: (before, transition, facts) =>
            nativeHooks.observeMutation(before, transition, {
              ...facts,
              ...area.abilityCommandFacts,
              selectedCombatantId: recipientId,
              prepaid: true,
            }),
        }
      : undefined
    let action: CombatActionDefinition = {
      id:
        area.contactPolicyVersion === 1
          ? `ground.pulse.${area.id}.${recipientId}.${current.turnTriggerState?.combatants.find((row) => row.combatantId === recipientId)?.cycle ?? 0}`
          : `ground.pulse.${area.id}`,
      effectSourceOrdinals: area.entryEffectSourceOrdinals,
      version: area.sourceActionVersion,
      sourceType: 'discipline-skill',
      tags: area.sourceTags ?? ['attack'],
      ...area.accuracy,
      target: area.target,
      cost: { spendsAction: false, mp: 0 },
      requirements: [],
      effects: area.entryEffects,
      ...(area.commandDamageBonuses ? { commandDamageBonuses: area.commandDamageBonuses } : {}),
      ...(area.entryEffectTimingModes
        ? { effectTimingModes: area.entryEffectTimingModes.map((mode) => mode ?? undefined) }
        : {}),
      ...(area.entryEffectEligibleRecipientIds
        ? {
            effectEligibleRecipientIds: area.entryEffectEligibleRecipientIds.map(
              (ids) => ids ?? undefined,
            ),
          }
        : {}),
      ...(area.entryEffectOrigins
        ? { effectOrigins: area.entryEffectOrigins.map((origin) => origin ?? undefined) }
        : {}),
    }
    let hasEligibleDisplacement = false
    if (area.contactPolicyVersion === 1) {
      let afterDisplacement = false
      const eligible = action.effects.map((effect, ordinal) => {
        if (afterDisplacement) return []
        const mask = area.entryEffectEligibleRecipientIds?.[ordinal]
        const capture = area.entryEffectRequirementCaptures?.[ordinal]
        const entrant = current.tactical.battle.combatants.find((unit) => unit.id === recipientId)!
        const scopedGround =
          area.targetTeams !== undefined &&
          (effect.target === undefined ||
            effect.target === 'ground' ||
            effect.target === 'empty-tile')
        if (
          (!scopedGround &&
            effect.target === undefined &&
            !groundAreaAllowsCombatant(area, entrant)) ||
          (!scopedGround && effect.type === 'damage' && recipientId === area.sourceCombatantId)
        )
          return []
        if (
          (!capture && mask && !mask.includes(recipientId)) ||
          !combatGroundRequirementAllows(current, recipientId, capture) ||
          (!scopedGround &&
            !combatEffectRecipientIds(
              current,
              area.sourceCombatantId,
              recipientId,
              [recipientId],
              [getPlacement(current.tactical, recipientId).position],
              effect,
              area.target,
              area.content,
            ).includes(recipientId))
        )
          return []
        const key = combatGroundContactEffectKey(effect)
        if (!key) return []
        const claim = claimCombatGroundContactEffect(current, recipientId, key)
        current = claim.state
        if (claim.allowed && effect.type === 'displace') {
          afterDisplacement = true
          hasEligibleDisplacement = true
        }
        return claim.allowed ? [recipientId] : []
      })
      action = {
        ...action,
        effects: action.effects.map(
          (effect) =>
            ({
              ...effect,
              target:
                effect.target === 'all' ||
                (area.targetTeams !== undefined &&
                  (effect.target === 'ground' || effect.target === 'empty-tile'))
                  ? undefined
                  : effect.target,
              recipient: 'affected-units',
            }) as CombatEffectDefinition,
        ),
        effectEligibleRecipientIds: eligible,
        effectTimingModes: action.effects.map(() => 'instant'),
      }
      if (!eligible.some((ids) => ids.length))
        return {
          state: absentCaster ? withoutGroundCasterShim(current, area.sourceCombatantId) : current,
          events: [],
        }
    }
    if (
      action.effects.every((effect) =>
        airborneEffectGroundMiss(current, action, effect, recipientId, area.content),
      )
    ) {
      if (preview) return { state: originalCurrent, events: [] }
      const miss = rollCombatSkillAccuracyForTarget(
        current,
        { ...action, groundTargetedRecipientIds: [recipientId] },
        area.sourceCombatantId,
        recipientId,
        area.content,
      )
      return {
        state: absentCaster
          ? withoutGroundCasterShim(miss.state, area.sourceCombatantId)
          : miss.state,
        events: miss.event
          ? [
              {
                ...miss.event,
                groundAreaId: area.id,
                groundSourceActionId: area.sourceActionId,
                ...(area.sourceCommandVisibility
                  ? { sourceCommandVisibility: area.sourceCommandVisibility }
                  : {}),
              },
            ]
          : [],
      }
    }
    const evaluation: CombatActionEvaluation = {
      legal: true,
      actionId: action.id,
      primaryPosition: position,
      actorId: area.sourceCombatantId,
      primaryCombatantId: recipientId,
      affectedCombatantIds: [recipientId],
      affectedTiles: [position],
      projectedEffects: [],
      projectedTerrain: [],
      projectedEvents: [],
      mpCost: 0,
      spendsAction: false,
      issues: [],
    }
    if (area.contactPolicyVersion === 1) {
      action = accuracyActionForRecipient(current, action, evaluation, recipientId, area.content)
      action = withEffectDeliveryEligibility(current, action, evaluation, area.content)
    }
    const contactAccuracy =
      !preview && area.contactPolicyVersion === 1
        ? rollCombatSkillAccuracyForTarget(
            area.contactPolicyVersion === 1 ? withGroundCasterForDamage(current, area) : current,
            action,
            area.sourceCombatantId,
            recipientId,
            area.content,
          )
        : { state: current, event: null }
    current = withGroundRollRng(current, contactAccuracy.state)
    const contactMisses =
      contactAccuracy.event && !contactAccuracy.event.hit
        ? new Set([recipientId])
        : new Set<string>()
    if (current.ruinPolicyVersion === 1)
      ({ state: current, action } = prepareCombatRuinCommand(current, action, area.content, true))
    action =
      area.contactPolicyVersion === 1
        ? captureAttackTagDamage(current, action, area.content, true, area.sourceCombatantId)
        : action
    let contactContent = area.content
    if (
      area.contactPolicyVersion === 1 &&
      action.effects.some((effect) => effect.type === 'sensory')
    ) {
      const inputAction = action
      const materialized = materializeCsrCommittedAction({
        state: current,
        action: {
          ...action,
          target: { ...action.target, kind: 'unit' },
          effects: action.effects.map((effect) =>
            effect.type === 'sensory'
              ? { ...effect, recipient: 'primary-unit', target: 'enemy' }
              : effect,
          ),
        },
        selection: { kind: 'unit', combatantId: recipientId },
        evaluation,
        content: area.content,
        missedCombatantIds: contactMisses,
      })
      action = {
        ...materialized.action,
        target: area.target,
        effectSourceOrdinals: materialized.effectSourceOrdinals.map(
          (i) => inputAction.effectSourceOrdinals?.[i] ?? i,
        ),
      }
      contactContent = materialized.content
    }
    const resistance = preview
      ? {
          state: current,
          events: [],
          resistedEffectOrdinalsByTarget: new Map<string, ReadonlySet<number>>(),
        }
      : rollCombatStatusResistance(
          current,
          withEffectDeliveryEligibility(current, action, evaluation, contactContent),
          evaluation,
          contactContent,
          contactMisses,
        )
    const critical =
      !preview && area.contactPolicyVersion === 1
        ? rollCombatCritical(
            withGroundCasterForDamage(resistance.state, area),
            action,
            evaluation,
            contactMisses,
          )
        : { state: resistance.state, events: [], criticalEffectOrdinalsByTarget: undefined }
    const applied = resolveActionEffects(
      withGroundRollRng(resistance.state, critical.state),
      area.sourceCombatantId,
      recipientId,
      [recipientId],
      [position],
      action,
      contactContent,
      contactMisses,
      critical.criticalEffectOrdinalsByTarget,
      true,
      resistance.resistedEffectOrdinalsByTarget,
      undefined,
      { groundArea: area, preview, nativeHooks: groundHooks },
    )
    if (area.contactPolicyVersion === 1) {
      const provenance = createCombatActionProvenance({
        rulesetVersion: current.tactical.battle.rulesVersion,
        sourceKind: 'discipline-skill',
        actionDefinitionId: area.sourceActionId,
        actionVersion: area.sourceActionVersion,
        sourceCombatantId: area.sourceCombatantId,
        controllerCombatantId: area.sourceCombatantId,
        triggerChainId: action.id,
      })
      applied.state = attachCombatEffectProvenance(
        {
          ...withGroundRollRng(resistance.state, critical.state),
          effectTimingPolicy: { version: 1, modes: { 'ground-contact': 'instant' } },
        },
        applied.state,
        { ...action, effectTimingTags: action.effects.map(() => 'ground-contact') },
        evaluation,
        { provenance, triggerGuard: createCombatTriggerGuard({ triggerChainId: action.id }) },
        contactContent,
        resistance.resistedEffectOrdinalsByTarget,
      )
    }
    onProjection?.(
      applied.projections.map((projection) => ({
        ...projection,
        effectOrdinal:
          projection.effectOrdinal === undefined
            ? undefined
            : (action.effectSourceOrdinals?.[projection.effectOrdinal] ?? projection.effectOrdinal),
      })),
    )
    if (!preview && area.contactPolicyVersion === 1) {
      const command = { sourceCombatantId: area.sourceCombatantId, actionId: action.id }
      const recovered = applyCommittedAbsorbRecovery(
        applied.state,
        applied.events,
        contactContent,
        command,
        groundHooks,
      )
      const reflected = applyCommittedReflect(
        recovered.state,
        applied.events,
        contactContent,
        command,
        nativeHooks?.getGuard(),
        true,
        groundHooks,
      )
      nativeHooks?.setGuard(reflected.triggerGuard)
      applied.state = reflected.state
      applied.events = [...recovered.events, ...reflected.events]
    }
    const settledState = absentCaster
      ? withoutGroundCasterShim(applied.state, area.sourceCombatantId)
      : applied.state
    const filtered = filterBlockedCovertApplication({
      before: originalCurrent,
      after: settledState,
      events: applied.events,
    })
    const completed = deferCompletion
      ? { state: filtered.state, events: [] }
      : completeBattleIfResolved(filtered.state)
    const remainder =
      hasEligibleDisplacement && completed.state.tactical.battle.lifecycle === 'active'
        ? resolveGroundAtPosition(
            completed.state,
            recipientId,
            content,
            preview,
            deferCompletion,
            nativeHooks,
            onProjection,
          )
        : { state: completed.state, events: [] }
    return {
      state: remainder.state,
      events: [
        ...(contactAccuracy.event ? [contactAccuracy.event] : []),
        ...resistance.events,
        ...critical.events,
        ...(filtered.events as CombatResolutionEvent[]),
        ...completed.events,
      ]
        .map((event): CombatResolutionEvent => ({
          ...event,
          groundAreaId: area.id,
          groundSourceActionId: area.sourceActionId,
          ...(area.sourceCommandVisibility
            ? { sourceCommandVisibility: area.sourceCommandVisibility }
            : {}),
        }))
        .concat(remainder.events),
    }
  })
}
function withGroundRollRng(
  state: CombatEncounterState,
  rolled: CombatEncounterState,
): CombatEncounterState {
  return {
    ...state,
    tactical: {
      ...state.tactical,
      battle: { ...state.tactical.battle, rng: rolled.tactical.battle.rng },
    },
  }
}

function withoutGroundCasterShim(
  state: CombatEncounterState,
  sourceId: string,
): CombatEncounterState {
  return {
    ...state,
    tactical: {
      ...state.tactical,
      battle: {
        ...state.tactical.battle,
        combatants: state.tactical.battle.combatants.filter((unit) => unit.id !== sourceId),
        deferredInitiativeCombatantIds:
          state.tactical.battle.deferredInitiativeCombatantIds?.filter((id) => id !== sourceId),
      },
      placements: state.tactical.placements.filter((unit) => unit.combatantId !== sourceId),
    },
    statusState: state.statusState.filter((row) => row.combatantId !== sourceId),
    ...(state.statBridge
      ? {
          statBridge: {
            ...state.statBridge,
            combatants: state.statBridge.combatants.filter((row) => row.combatantId !== sourceId),
          },
        }
      : {}),
  }
}

function withGroundCasterForDamage(
  state: CombatEncounterState,
  area: CombatGroundAreaInstance,
): CombatEncounterState {
  const caster = area.caster
  return {
    ...state,
    // This is an ephemeral outgoing calculation view, never an encounter capture.
    // The Ground profile already includes its cast-time passive stats. Preserve all
    // other source payloads (including damage modifiers) without adding stats twice.
    capturedAbilitySources: state.capturedAbilitySources?.map((source) =>
      source.ownerCombatantId !== area.sourceCombatantId
        ? source
        : {
            ...source,
            definition: {
              ...source.definition,
              behaviors: source.definition.behaviors.map((behavior) => ({
                ...behavior,
                effects: behavior.effects.filter((effect) => effect.payload.type !== 'stat-bonus'),
              })),
            },
          },
    ),
    tactical: {
      ...state.tactical,
      battle: {
        ...state.tactical.battle,
        combatants: state.tactical.battle.combatants.map((unit) =>
          unit.id === area.sourceCombatantId ? caster.combatant : unit,
        ),
      },
      placements: state.tactical.placements.map((row) =>
        row.combatantId === area.sourceCombatantId ? caster.placement : row,
      ),
    },
    statusState: state.statusState.map((row) =>
      row.combatantId === area.sourceCombatantId ? { ...row, statuses: caster.statuses } : row,
    ),
    ...(state.statBridge && caster.statProfile
      ? {
          statBridge: {
            ...state.statBridge,
            combatants: state.statBridge.combatants.map((row) =>
              row.combatantId === area.sourceCombatantId ? caster.statProfile! : row,
            ),
          },
        }
      : {}),
  }
}

function resolvePoisonMovementStep(
  state: CombatEncounterState,
  combatantId: string,
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  const poison = currentPoisonInstance(state, combatantId)
  const advanced = advanceCurrentPoisonMovement(state, combatantId, 1)
  const observedAdvance = observeCombatNativeMutation(
    nativeHooks,
    state,
    { state: advanced.state, events: [] },
    { affectedCombatantIds: [combatantId], prepaid: true },
  ).state
  if (!poison || advanced.triggeredTicks === 0)
    return {
      state: observedAdvance,
      events:
        advanced.refreshedDurationTurns === undefined
          ? []
          : [
              {
                event: 'poison_duration_refreshed',
                targetCombatantId: combatantId,
                remainingOwnerTurnEnds: advanced.refreshedDurationTurns,
              },
            ],
    }

  let nextState = observedAdvance
  const events: CombatResolutionEvent[] = []
  const commands = new Map<string, number | undefined>()
  for (const { instance: poison, triggeredTicks } of advanced.ticks) {
    for (let index = 0; index < triggeredTicks; index += 1) {
      const target = getCombatant(nextState.tactical.battle, combatantId)
      if (target.hp <= 0) break
      const key = JSON.stringify([
        poison.sourceCombatantId,
        poison.sourceActionId,
        poison.summonDamageCommandId ?? null,
        index,
      ])
      if (!commands.has(key)) {
        const allocated = allocateSummonDamageCommand(nextState, poison.sourceCombatantId, content)
        nextState = allocated.state
        commands.set(key, allocated.commandId)
      }
      const beforeTick = nextState
      const barrier = absorbIndirectDamageWithBarrier(
        nextState,
        poison.sourceCombatantId,
        combatantId,
        'status.poison.current.v1',
        currentPoisonTickDamage(poison),
        { content, commandId: commands.get(key) },
      )
      const invoked = settleInvokedLoss(
        barrier.state,
        target,
        'hp',
        target.hp - barrier.remainingDamage,
        poison.sourceCombatantId,
      )
      nextState = invoked.state
      const hpAfter = invoked.unit.hp
      const defeatsCurrentActor =
        hpAfter === 0 &&
        nextState.tactical.battle.lifecycle === 'active' &&
        nextState.tactical.battle.currentTurn?.combatantId === combatantId
      const defeatTransition = defeatsCurrentActor
        ? defeatCurrentCombatant(battleForEffectStacking(nextState), combatantId)
        : null
      nextState = defeatTransition
        ? withBattle(nextState, defeatTransition.state)
        : withUpdatedCombatant(nextState, combatantId, invoked.unit)
      events.push(...barrier.events)
      events.push({
        event: 'damage_applied',
        actionId: 'status.poison.current.v1',
        ...captureCounterReturn(beforeTick, combatantId),
        ...(state.effectTimingPolicy || state.effectStackingPolicyVersion === 1
          ? { statusId: 'poison' as const, sourceActionId: poison.sourceActionId }
          : {}),
        sourceCombatantId: poison.sourceCombatantId,
        targetCombatantId: combatantId,
        amount: invoked.lossAmount,
        ...captureDamageOverkill(barrier.damageBeforeHpLimit, invoked.lossAmount),
        hpBefore: target.hp,
        hpAfter,
        ...(state.dotTriggerPolicyVersion !== undefined
          ? { damageTrigger: 'poison-movement' as const }
          : {}),
      })
      const damageReceipt = events.at(-1)!

      nextState = observeCombatNativeMutation(
        nativeHooks,
        beforeTick,
        { state: nextState, events: [...barrier.events, damageReceipt, ...invoked.events] },
        {
          triggeringCombatantId: poison.sourceCombatantId,
          affectedCombatantIds: [combatantId],
          prepaid: true,
        },
      ).state
      events.push(...invoked.events)
      const shared = settleIndirectSoulBindingDamage(
        nextState,
        barrier,
        poison.sourceCombatantId,
        'status.poison.current.v1',
        content,
        nativeHooks,
      )
      nextState = shared.state
      events.push(...shared.events)
      if (hpAfter < target.hp) {
        const revealed = removeGameplayTags(
          nextState,
          poison.sourceCombatantId,
          combatantId,
          'status.poison.current.v1',
          ['Invisible'],
          content,
        )
        nextState = observeCombatNativeMutation(nativeHooks, nextState, revealed, {
          triggeringCombatantId: poison.sourceCombatantId,
          affectedCombatantIds: [combatantId],
          prepaid: true,
        }).state
        events.push(...revealed.events)
      }
      if (defeatTransition) events.push(...defeatTransition.events)
    }
  }
  const returned = applyPeriodicCounterReturns(nextState, events, content, nativeHooks)
  return { state: returned.state, events: [...events, ...returned.events] }
}

function scheduleAfterRecovery(
  transition: CombatResolutionTransition,
  sourceCombatantId: string,
  targetCombatantId: string,
  sourceActionId: string,
  kind: 'hp' | 'mp',
  amountPerTick: number,
  ticks: number,
  percentageRecovery?: CapturedPercentageRecovery,
): CombatResolutionTransition {
  const recovery = {
    sourceCombatantId,
    targetCombatantId,
    sourceActionId,
    kind,
    amountPerTick,
    ...(percentageRecovery ? { percentageRecovery } : {}),
    remainingFutureTicks: ticks - 1,
    ...(transition.state.tactical.battle.currentTurn?.combatantId === targetCombatantId
      ? { skipCurrentOwnerTurnEnd: true }
      : {}),
  }
  const state = replaceRecoverySchedule(transition.state, recovery)
  if (state === transition.state) return transition
  return {
    state,
    events: [
      ...transition.events,
      {
        event: 'recovery_scheduled',
        actionId: sourceActionId,
        sourceCombatantId,
        targetCombatantId,
        resource: kind,
        amountPerTick,
        remainingFutureTicks: recovery.remainingFutureTicks,
      },
    ],
  }
}

function resolveEndOfTurnRecovery(
  state: CombatEncounterState,
  combatantId: string,
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  let nextState = clearDefeatedRecovery(state)
  const events: CombatResolutionEvent[] = []
  const schedules =
    nextState.effectState?.ongoingRecovery.filter((row) => row.targetCombatantId === combatantId) ??
    []
  for (const schedule of schedules) {
    if (getCombatant(nextState.tactical.battle, combatantId).hp <= 0) break
    if (schedule.skipCurrentOwnerTurnEnd === true) {
      nextState = replaceRecoverySchedule(
        nextState,
        {
          ...schedule,
          skipCurrentOwnerTurnEnd: false,
        },
        schedule,
      )
      continue
    }
    const effect: Extract<CombatEffectDefinition, { type: 'healing' | 'resource-change' }> =
      schedule.kind === 'hp'
        ? { type: 'healing', recipient: 'primary-unit', amount: schedule.amountPerTick }
        : {
            type: 'resource-change',
            recipient: 'primary-unit',
            resource: 'mp',
            delta: schedule.amountPerTick,
          }
    const beforeTick = nextState
    const tick = applyImmediateRecovery(
      nextState,
      schedule.sourceCombatantId,
      combatantId,
      schedule.sourceActionId,
      effect,
      content,
      schedule.percentageRecovery !== undefined,
    )
    nextState = replaceRecoverySchedule(
      tick.state,
      {
        ...schedule,
        remainingFutureTicks: schedule.remainingFutureTicks - 1,
      },
      schedule,
    )
    nextState = observeCombatNativeMutation(
      nativeHooks,
      beforeTick,
      { state: nextState, events: tick.events },
      {
        triggeringCombatantId: schedule.sourceCombatantId,
        affectedCombatantIds: [combatantId],
        prepaid: true,
      },
    ).state
    events.push(...tick.events)
  }
  return { state: nextState, events }
}

/** Casts and later recovery ticks share caps and Hex handling, but only casts schedule. */
function applyImmediateRecovery(
  state: CombatEncounterState,
  actorId: string,
  recipientId: string,
  actionId: string,
  effect: Extract<CombatEffectDefinition, { type: 'healing' | 'resource-change' }>,
  content: CombatContentCatalog,
  alreadyCaptured = false,
): CombatResolutionTransition {
  const target = getCombatant(state.tactical.battle, recipientId)
  if (effect.type === 'healing') {
    const hpAfter =
      target.hp <= 0
        ? target.hp
        : addClampedSafeInteger(
            target.hp,
            alreadyCaptured
              ? effect.amount
              : incomingHealingAmount(state, recipientId, effect.amount, content),
            0,
            Math.max(target.hp, readInvokedResourceCeiling(state, target, 'hp')),
          )
    return {
      state: withUpdatedCombatant(state, recipientId, { ...target, hp: hpAfter }),
      events: [
        {
          event: 'healing_applied',
          actionId,
          sourceCombatantId: actorId,
          targetCombatantId: recipientId,
          amount: hpAfter - target.hp,
          hpBefore: target.hp,
          hpAfter,
        },
      ],
    }
  }
  const candidateMp =
    alreadyCaptured && target.hp <= 0
      ? target.mp
      : addClampedSafeInteger(
          target.mp,
          !alreadyCaptured && state.healingDownPolicyVersion === 1 && effect.delta > 0
            ? incomingHealingAmount(state, recipientId, effect.delta, content)
            : effect.basis === 'maximum-mp-percent'
              ? -percentageRecoveryAmount(target.maxMp, Math.abs(effect.delta))
              : effect.delta,
          0,
          effect.delta > 0
            ? Math.max(target.mp, readInvokedResourceCeiling(state, target, 'mp'))
            : target.maxMp,
        )
  const loss = settleInvokedLoss(state, target, 'mp', candidateMp, actorId)
  const mpAfter = loss.unit.mp
  return {
    state: withUpdatedCombatant(loss.state, recipientId, loss.unit),
    events: [
      {
        event: 'resource_changed',
        actionId,
        sourceCombatantId: actorId,
        targetCombatantId: recipientId,
        resource: 'mp',
        delta: mpAfter - target.mp,
        before: target.mp,
        after: mpAfter,
      },
    ],
  }
}

function expireOwnerTurnEndStatuses(
  state: CombatEncounterState,
  combatantId: string,
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  const events: CombatResolutionEvent[] = []
  const transition: CombatResolutionTransition = {
    state: {
      ...state,
      statusState: state.statusState.map((row) =>
        row.combatantId !== combatantId
          ? row
          : {
              ...row,
              statuses: row.statuses.flatMap((status) => {
                if (
                  status.durationScope === 'rounds' ||
                  status.remainingOwnerTurnEnds === undefined
                )
                  return [status]
                if (status.skipCurrentOwnerTurnEnd)
                  return [{ ...status, skipCurrentOwnerTurnEnd: undefined }]
                const remaining = status.remainingOwnerTurnEnds - 1
                if (remaining > 0)
                  return [
                    {
                      ...status,
                      remainingOwnerTurnEnds: remaining,
                      remainingOwnerTurnStarts: remaining,
                    },
                  ]
                events.push({
                  event: 'status_expired',
                  combatantId,
                  statusId: status.statusId,
                  ...(status.sourceScopedMark
                    ? { sourceCombatantId: status.sourceCombatantId }
                    : {}),
                })
                return []
              }),
            },
      ),
    },
    events,
  }
  return releaseExpiredCombatEndure(
    state,
    {
      state: applyObservedStatusBoundary(state, transition.state.statusState, events, nativeHooks),
      events,
    },
    content,
    nativeHooks,
  )
}

function preparePendingSummonsForRound(
  state: CombatEncounterState,
  nextRound: number,
): CombatResolutionTransition {
  if (nextRound <= state.tactical.battle.round || !state.pendingSummons?.length)
    return { state, events: [] }
  let next: CombatEncounterState = {
    ...state,
    pendingSummons: state.pendingSummons.filter((row) => row.activationRound > nextRound),
  }
  const events: CombatResolutionEvent[] = []
  const spawnedIds = new Set<string>()
  for (const pending of state.pendingSummons.filter((row) => row.activationRound <= nextRound)) {
    const owner = next.tactical.battle.combatants.find(
      (unit) => unit.id === pending.input.ownerCombatantId,
    )
    const occupied = getLivingOccupantId(next.tactical, pending.input.position) !== null
    if (!owner || owner.hp <= 0 || occupied) continue
    const spawned = spawnCombatSummon(next as StatDrivenCombatEncounterState, pending.input)
    next = spawned.state
    for (const event of spawned.events)
      if (event.event === 'summon_spawned') spawnedIds.add(event.combatantId)
    events.push(
      ...spawned.events.map((event) =>
        pending.sourceCommandVisibility
          ? { ...event, sourceCommandVisibility: pending.sourceCommandVisibility }
          : event,
      ),
    )
  }
  if (spawnedIds.size) {
    const effectState = normalizeCombatEffectState(next.effectState)
    next = {
      ...next,
      effectState: {
        ...effectState,
        summons: effectState.summons?.map((row) =>
          spawnedIds.has(row.combatantId) ? { ...row, spawnedRound: nextRound } : row,
        ),
      },
    }
  }
  return { state: next, events }
}

function captureStatusCopySource(
  state: CombatEncounterState,
  combatantId: string,
): NonNullable<PendingCombatEffect['copySource']> {
  const effects = normalizeCombatEffectState(state.effectState)
  return JSON.parse(
    JSON.stringify({
      combatantId,
      statuses: getStatusRow(state, combatantId).statuses,
      effectState: {
        ...effects,
        poison: effects.poison.filter((row) => row.targetCombatantId === combatantId),
        burn: effects.burn.filter((row) => row.targetCombatantId === combatantId),
        bleed: effects.bleed.filter((row) => row.targetCombatantId === combatantId),
        ongoingRecovery: [],
        ...(effects.barriers ? { barriers: [] } : {}),
      },
    }),
  ) as NonNullable<PendingCombatEffect['copySource']>
}
function withStatusCopySource(
  state: CombatEncounterState,
  source: NonNullable<PendingCombatEffect['copySource']>,
): CombatEncounterState {
  const effects = normalizeCombatEffectState(state.effectState)
  return {
    ...state,
    statusState: state.statusState.map((row) =>
      row.combatantId === source.combatantId ? { ...row, statuses: source.statuses } : row,
    ),
    effectState: {
      ...effects,
      poison: [
        ...effects.poison.filter((row) => row.targetCombatantId !== source.combatantId),
        ...source.effectState.poison,
      ],
      burn: [
        ...effects.burn.filter((row) => row.targetCombatantId !== source.combatantId),
        ...source.effectState.burn,
      ],
      bleed: [
        ...effects.bleed.filter((row) => row.targetCombatantId !== source.combatantId),
        ...source.effectState.bleed,
      ],
    },
  }
}

function validateSourceCommandVisibility(
  state: CombatEncounterState,
  visibility: CombatSourceCommandVisibility | undefined,
  sourceId: string,
): void {
  if (visibility === undefined) return
  const source = state.tactical.battle.combatants.find((unit) => unit.id === sourceId)
  if (
    !visibility ||
    visibility.kind !== 'team-only' ||
    typeof visibility.teamId !== 'string' ||
    visibility.teamId !== source?.teamId ||
    Object.keys(visibility).some((key) => !['kind', 'teamId'].includes(key))
  )
    throw new TypeError('Invalid pinned source command visibility.')
}

function capturePercentageRecovery(
  state: CombatEncounterState,
  recipientId: string,
  effect: Extract<CombatEffectDefinition, { type: 'percentage-recovery' | 'resource-change' }>,
  content: CombatContentCatalog,
): CapturedPercentageRecovery {
  const target = getCombatant(state.tactical.battle, recipientId)
  const maximumAtCast = effect.resource === 'hp' ? target.maxHp : target.maxMp
  const percent = effect.type === 'percentage-recovery' ? effect.percent : Math.abs(effect.delta)
  const amount = percentageRecoveryAmount(maximumAtCast, percent)
  return {
    resource: effect.resource,
    percent,
    maximumAtCast,
    amountPerApplication:
      effect.type === 'percentage-recovery' &&
      (effect.resource === 'hp' || state.healingDownPolicyVersion === 1)
        ? incomingHealingAmount(state, recipientId, amount, content)
        : amount,
  }
}

/** Called only for native natural-expiry receipts, after removing the old window. */
function releaseExpiredCombatEndure(
  before: CombatEncounterState,
  transition: CombatResolutionTransition,
  content: CombatContentCatalog,
  nativeHooks?: CombatNativeExecutionHooks,
): CombatResolutionTransition {
  const expired = new Set(
    transition.events.flatMap((event) =>
      event.event === 'status_expired' && event.statusId === 'endure' ? [event.combatantId] : [],
    ),
  )
  if (!expired.size) return transition
  let state = pruneCombatEndure(transition.state)
  let events: CombatResolutionEvent[] = [...transition.events]
  const expiryState = state
  for (const combatantId of expired) {
    const ledger = before.endureState?.applications.find((row) => row.combatantId === combatantId)
    const profile = activeCombatEndure(before, combatantId)?.endure
    const source = expiryState.tactical.battle.combatants.find((unit) => unit.id === combatantId)
    const origin = expiryState.tactical.placements.find(
      (row) => row.combatantId === combatantId,
    )?.position
    if (!ledger || !profile || !source || source.hp <= 0 || !origin) continue
    const recordOutcome = (endureOutcome: 'empty' | 'no-targets') => {
      events = events.map((event) =>
        event.event === 'status_expired' &&
        event.statusId === 'endure' &&
        event.combatantId === combatantId
          ? { ...event, endureOutcome }
          : event,
      )
    }
    const amount = (BigInt(ledger.receivedDamage) * BigInt(profile.releaseBasisPoints)) / 10000n
    if (amount === 0n) {
      recordOutcome('empty')
      continue
    }
    const receipts: CombatResolutionEvent[] = []
    const counterReceipts: CombatResolutionEvent[] = []
    const recipients = state.tactical.battle.combatants
      .filter(
        (unit) =>
          unit.hp > 0 &&
          (profile.targetTeams === 'all' ||
            (unit.teamId === source.teamId) === (profile.targetTeams === 'allies')),
      )
      .filter((unit) => {
        const at = state.tactical.placements.find((row) => row.combatantId === unit.id)?.position
        return at && combatTileDistance(at, origin, state.tactical.topology) <= profile.radiusTiles
      })
      .map((unit) => unit.id)
      .sort()
    if (!recipients.length) {
      recordOutcome('no-targets')
      continue
    }
    for (const targetId of recipients) {
      const target = state.tactical.battle.combatants.find((unit) => unit.id === targetId)!
      if (target.hp <= 0) continue
      const prior = state
      const barrier = absorbIndirectDamageWithBarrier(
        state,
        combatantId,
        targetId,
        'status.endure.release',
        amount,
      )
      const invoked = settleInvokedLoss(
        barrier.state,
        target,
        'hp',
        target.hp - barrier.remainingDamage,
        combatantId,
      )
      const hpAfter = invoked.unit.hp
      const receipt: Extract<CombatResolutionEvent, { event: 'damage_applied' }> = {
        event: 'damage_applied',
        actionId: 'status.endure.release',
        sourceCombatantId: combatantId,
        targetCombatantId: targetId,
        amount: invoked.lossAmount,
        ...captureDamageOverkill(barrier.damageBeforeHpLimit, invoked.lossAmount),
        hpBefore: target.hp,
        hpAfter,
        ...captureCounterReturn(prior, targetId),
      }
      const defeated =
        hpAfter === 0 && invoked.state.tactical.battle.currentTurn?.combatantId === targetId
          ? defeatCombatActionActor(invoked.state, targetId, content, nativeHooks, receipt)
          : null
      let changed = defeated?.state ?? {
        ...invoked.state,
        tactical: createTacticalBattleState({
          ...barrier.state.tactical,
          battle: {
            ...barrier.state.tactical.battle,
            combatants: barrier.state.tactical.battle.combatants.map((unit) =>
              unit.id === targetId ? invoked.unit : unit,
            ),
          },
        }),
      }
      changed = observeCombatNativeMutation(
        nativeHooks,
        prior,
        { state: changed, events: [...barrier.events, receipt, ...invoked.events] },
        {
          actionId: 'status.endure.release',
          triggeringCombatantId: combatantId,
          affectedCombatantIds: [targetId],
          prepaid: true,
        },
      ).state
      if (defeated) receipts.push(...defeated.events)
      const shared = settleIndirectSoulBindingDamage(
        changed,
        barrier,
        combatantId,
        'status.endure.release',
        content,
        nativeHooks,
      )
      state = shared.state
      receipts.push(...barrier.events, receipt, ...invoked.events, ...shared.events)
      counterReceipts.push(...barrier.events, receipt, ...shared.events)
      if (receipt.amount > 0) {
        const revealed = removeGameplayTags(
          state,
          combatantId,
          targetId,
          'status.endure.release',
          ['Invisible'],
          content,
        )
        state = observeCombatNativeMutation(nativeHooks, state, revealed, {
          actionId: 'status.endure.release',
          triggeringCombatantId: combatantId,
          affectedCombatantIds: [targetId],
          prepaid: true,
        }).state
        receipts.push(...revealed.events)
      }
    }
    const returned = applyPeriodicCounterReturns(state, counterReceipts, content, nativeHooks, true)
    state = returned.state
    events.push(...receipts, ...returned.events)
  }
  if (events.some((event) => event.event === 'battle_completed')) {
    const teams = new Set(
      state.tactical.battle.combatants.filter((unit) => unit.hp > 0).map((unit) => unit.teamId),
    )
    events = events.filter((event) => event.event !== 'battle_completed')
    events.push({
      event: 'battle_completed',
      winningTeamId: teams.size === 1 ? [...teams][0]! : null,
    })
  }
  return { state: pruneCombatEndure(state), events }
}
