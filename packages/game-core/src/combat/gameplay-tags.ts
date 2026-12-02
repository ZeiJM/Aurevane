import { CURRENT_EFFECT_DURATION_MAXIMUM_TURNS } from './combat-effect-duration'
import { validateCombatEndureEffect } from './combat-endure'
import {
  validateCombatStatusTuning,
  maximumCombatStatusPotencyBasisPoints,
} from './combat-status-tuning'
import { validateRecoveryEffect } from './combat-recovery'
import { validateBlindsideModifiers, isBlindsideStatusId } from './combat-blindside'
import { percentageDotMagnitude } from './combat-percentage-dots'
import type {
  CombatActionDefinition,
  CombatContentCatalog,
  CombatEffectDefinition,
  CombatEncounterState,
  CombatTargetSpec,
} from './actions'

/** Limited removal is a separate authored effect; it must never widen to full Cleanse. */
export function isCleanseChilledEffect(effect: {
  readonly type: string
  readonly statusIds?: readonly string[]
  readonly removalMode?: unknown
}): boolean {
  return (
    effect.type === 'remove-status' &&
    effect.removalMode === undefined &&
    effect.statusIds?.length === 1 &&
    effect.statusIds[0] === 'frozen'
  )
}

export const GAMEPLAY_TAGS = [
  'Scorched',
  'Frozen',
  'Conductive',
  'Wet',
  'Bleeding',
  'Marked',
  'Guarded',
  'Inspired',
  'Hexed',
  'Invisible',
  'Exposed',
  'Poisoned',
  'Fortified',
  'Airborne',
  'Blindside',
  'Suppress',
  'Displaced',
] as const
export type GameplayTag = (typeof GAMEPLAY_TAGS)[number]
export const COMBAT_ELEMENT_LABELS = {
  water: 'Water',
  storm: 'Storm',
  fire: 'Fire',
  ice: 'Ice',
  wind: 'Wind',
  earth: 'Earth',
} as const
export type CombatElement = keyof typeof COMBAT_ELEMENT_LABELS

export function isCombatElement(element: unknown): element is CombatElement {
  return typeof element === 'string' && Object.hasOwn(COMBAT_ELEMENT_LABELS, element)
}

/** Stable aliases read old snapshots without renaming their stored status identities. */
const STATUS_TAG_ALIASES: Readonly<Record<string, GameplayTag>> = {
  burn: 'Scorched',
  scorched: 'Scorched',
  frozen: 'Frozen',
  conductive: 'Conductive',
  wet: 'Wet',
  bleed: 'Bleeding',
  bleeding: 'Bleeding',
  mark: 'Marked',
  guarded: 'Guarded',
  inspired: 'Inspired',
  hexed: 'Hexed',
  invisible: 'Invisible',
  exposed: 'Exposed',
  poison: 'Poisoned',
  poisoned: 'Poisoned',
  fortified: 'Fortified',
  airborne: 'Airborne',
  blindside: 'Blindside',
  'blindside-vulnerability': 'Blindside',
  suppress: 'Suppress',
  displaced: 'Displaced',
}

const STATUS_PRESENTATION_TAGS: Readonly<Record<string, string>> = {
  guarded: 'Guard',
  exposed: 'Vulnerable',
  wet: 'Drenched',
  frozen: 'Chilled',
  conductive: 'Conductive',
  inspired: 'Damage Up',
  hexed: 'Healing Down',
  suppress: 'Suppress',
  invisible: 'Invisible',
  airborne: 'Airborne',
  displaced: 'Displaced',
  haste: 'Haste',
  slow: 'Slow',
  burn: 'Burn',
  bleed: 'Bleed',
  poison: 'Poison',
  reckless: 'Reckless',
  fortified: 'Fortified',
  challenged: 'Taunt',
  mark: 'Marked',
  warded: 'Burn Ward',
  'lowered-guard': 'Defenseless',
  root: 'Rooted',
  blind: 'Blind',
  seal: 'Seal',
  'range-up': 'Range Up',
  'range-down': 'Range Down',
  'absorb-hp': 'HP Leech',
  'absorb-mp': 'MP Leech',
  reflect: 'Reflect',
  counter: 'Reflect',
  amplify: 'Copy Buffs',
  curse: 'Copy Debuffs',
}

// Omitted removalMode must retain this historical classification: native settlement
// also uses Cleanse to include Suppress. New positive lists use explicit specified mode.
const HISTORICAL_DISPEL_STATUS_IDS = new Set([
  'guarded',
  'inspired',
  'invisible',
  'airborne',
  'blindside',
  'haste',
  'fortified',
  'warded',
  'absorb-hp',
  'absorb-mp',
  'reflect',
  'amplify',
])
const POSITIVE_STATUS_IDS = new Set([
  ...HISTORICAL_DISPEL_STATUS_IDS,
  'endure',
  'range-up',
  'covert',
  'counter',
])

type PresentationEffect = {
  type: string
  recipient?: unknown
  [key: string]: unknown
}

type PresentationAction = {
  readonly target: CombatActionDefinition['target']
  readonly effects: readonly {
    readonly type: string
    readonly recipient?: unknown
  }[]
}

export function validateGameplayTag(tag: unknown): asserts tag is GameplayTag {
  if (typeof tag !== 'string' || !GAMEPLAY_TAGS.includes(tag as GameplayTag))
    throw new TypeError('Unknown gameplay tag.')
}

export function combatStatusPresentationTag(statusId: string): string {
  return STATUS_PRESENTATION_TAGS[statusId] ?? titleIdentity(statusId)
}

export function combatActionPresentationTags(action: PresentationAction): readonly string[] {
  const result = [targetPresentationTag(action), shapePresentationTag(action)]
  const seen = new Set(result)

  for (const definition of action.effects) {
    const effect = definition as unknown as PresentationEffect
    for (const rawLabel of effectPresentationTags(effect)) {
      const label =
        effect.recipient === 'actor' && action.target.kind !== 'self'
          ? `${rawLabel} · Self`
          : rawLabel
      if (!seen.has(label)) {
        result.push(label)
        seen.add(label)
      }
    }
  }

  return result
}

export function combatantGameplayTags(
  state: Pick<CombatEncounterState, 'statusState'> &
    Partial<Pick<CombatEncounterState, 'effectState'>>,
  combatantId: string,
  content: CombatContentCatalog,
): readonly GameplayTag[] {
  const tags = new Set<GameplayTag>()
  if (state.effectState?.burn.some((instance) => instance.targetCombatantId === combatantId)) {
    tags.add('Scorched')
  }
  if (state.effectState?.bleed.some((stack) => stack.targetCombatantId === combatantId)) {
    tags.add('Bleeding')
  }
  if (state.effectState?.poison.some((instance) => instance.targetCombatantId === combatantId)) {
    tags.add('Poisoned')
  }
  for (const status of state.statusState.find((row) => row.combatantId === combatantId)?.statuses ??
    []) {
    if (status.timingState === 'pending') continue
    const alias = STATUS_TAG_ALIASES[status.statusId]
    if (alias) tags.add(alias)
    const definition = content.statuses.find(
      (candidate) => candidate.id === status.statusId && candidate.version === status.statusVersion,
    )
    for (const tag of definition?.gameplayTags ?? []) tags.add(tag)
  }
  return GAMEPLAY_TAGS.filter((tag) => tags.has(tag))
}

export function hasGameplayTag(
  state: Pick<CombatEncounterState, 'statusState'> &
    Partial<Pick<CombatEncounterState, 'effectState'>>,
  combatantId: string,
  tag: GameplayTag,
  content: CombatContentCatalog,
): boolean {
  return combatantGameplayTags(state, combatantId, content).includes(tag)
}

/** All registered identities for a tag, independent of any current combatant. */
export function statusDefinitionIdsForGameplayTag(
  tag: GameplayTag,
  content: CombatContentCatalog,
): readonly string[] {
  return [
    ...new Set([
      ...Object.entries(STATUS_TAG_ALIASES)
        .filter(([, value]) => value === tag)
        .map(([id]) => id),
      ...content.statuses.filter((row) => row.gameplayTags?.includes(tag)).map((row) => row.id),
    ]),
  ]
}

export function statusIdsForGameplayTag(
  state: Pick<CombatEncounterState, 'statusState'>,
  combatantId: string,
  tag: GameplayTag,
  content: CombatContentCatalog,
): readonly string[] {
  return (state.statusState.find((row) => row.combatantId === combatantId)?.statuses ?? [])
    .filter((status) => status.timingState !== 'pending')
    .filter(
      (status) =>
        STATUS_TAG_ALIASES[status.statusId] === tag ||
        content.statuses
          .find(
            (definition) =>
              definition.id === status.statusId && definition.version === status.statusVersion,
          )
          ?.gameplayTags?.includes(tag),
    )
    .map((status) => status.statusId)
}

/** Validate additive metadata without reinterpreting published historical Skill definitions. */
export function validateGameplayActionMetadata(
  action: Pick<CombatActionDefinition, 'target' | 'requirements' | 'effects'>,
): void {
  for (const requirement of action.requirements) {
    if (
      requirement.kind === 'actor-tag-present' ||
      requirement.kind === 'actor-tag-absent' ||
      requirement.kind === 'target-tag-present'
    )
      validateGameplayTag(requirement.tag)
  }
  for (const effect of action.effects) {
    validateGameplayEffectMetadata(effect)
    if (
      effect.type === 'create-terrain' &&
      !['ground-tile', 'empty-tile'].includes(action.target.kind) &&
      !(
        action.target.geometryVersion === 3 &&
        action.target.categories?.includes('ground') &&
        effect.target === 'ground'
      )
    )
      throw new TypeError('Frozen terrain requires authored ground targeting and affected tiles.')
  }
}

/** Shared content-boundary validation; the containing action supplies target-dependent legality. */
export function validateGameplayEffectMetadata(effect: CombatEffectDefinition): void {
  if (
    'applicationOrigin' in effect &&
    effect.applicationOrigin !== undefined &&
    (effect.type !== 'apply-status' ||
      effect.applicationOrigin !== 'frozen-ground' ||
      effect.statusId !== 'frozen' ||
      effect.target !== 'ground' ||
      effect.recipient === 'actor')
  )
    throw new TypeError(
      'Independent Frozen Ground origin requires Ground-targeted Chilled on non-actor recipients.',
    )
  if (
    effect.type === 'apply-status' &&
    ['range-up', 'range-down'].includes(effect.statusId) &&
    effect.rangeTiles === undefined
  )
    throw new TypeError('Range tags require positive tile strength.')
  validateRecoveryEffect(effect)
  validateCombatEndureEffect(effect)
  validateCombatStatusTuning(effect, effect.type === 'apply-status' ? effect.statusId : effect.type)
  if (effect.type === 'apply-status' && effect.blindsideModifiersBasisPoints !== undefined) {
    if (!isBlindsideStatusId(effect.statusId))
      throw new TypeError('Blindside percentages require Blindside.')
    validateBlindsideModifiers(effect.blindsideModifiersBasisPoints)
  }
  if (
    effect.type === 'apply-status' &&
    isBlindsideStatusId(effect.statusId) &&
    ((effect.durationTurns !== undefined && effect.durationTurns !== 1) ||
      effect.potencyBasisPoints !== undefined)
  )
    throw new TypeError(
      'Blindside lasts one owner turn and uses separate side/rear damage multipliers.',
    )
  if (
    effect.durationTurns !== undefined &&
    (!Number.isSafeInteger(effect.durationTurns) ||
      effect.durationTurns < 0 ||
      effect.durationTurns > CURRENT_EFFECT_DURATION_MAXIMUM_TURNS)
  ) {
    throw new RangeError(
      `Effect duration must be an integer from 0 to ${CURRENT_EFFECT_DURATION_MAXIMUM_TURNS} turns.`,
    )
  }
  if (
    effect.power !== undefined &&
    (!Number.isSafeInteger(effect.power) || effect.power < 1 || effect.power > 20)
  ) {
    throw new RangeError('Effect power must be an integer from 1 to 20.')
  }
  if (
    effect.potencyBasisPoints !== undefined &&
    (!Number.isSafeInteger(effect.potencyBasisPoints) ||
      effect.potencyBasisPoints < 100 ||
      effect.potencyBasisPoints >
        maximumCombatStatusPotencyBasisPoints(
          effect.type === 'apply-status' ? effect.statusId : undefined,
        ))
  ) {
    throw new RangeError(
      `Effect percentage potency must be from 1 to ${maximumCombatStatusPotencyBasisPoints(effect.type === 'apply-status' ? effect.statusId : undefined) / 100} percentage points.`,
    )
  }
  if (
    effect.type === 'apply-status' &&
    effect.statusId === 'suppress' &&
    ((effect.durationTurns !== undefined && effect.durationTurns < 1) ||
      effect.stacks !== 1 ||
      effect.power !== undefined)
  )
    throw new RangeError(
      `Suppress requires one application, a percentage and 1 to ${CURRENT_EFFECT_DURATION_MAXIMUM_TURNS} turns; power is unsupported.`,
    )
  if (
    effect.type === 'damage' &&
    effect.piercing !== undefined &&
    typeof effect.piercing !== 'boolean'
  )
    throw new TypeError('Pierce must be a boolean.')
  if (effect.type === 'damage' && effect.element !== undefined && !isCombatElement(effect.element))
    throw new TypeError('Unknown damage element.')
  if (
    effect.type === 'create-terrain' &&
    (effect.recipient !== 'affected-tiles' || effect.terrain !== 'frozen')
  )
    throw new TypeError('Frozen terrain requires affected tiles.')
  if (
    effect.type === 'create-terrain' &&
    effect.skillApSurcharge !== undefined &&
    (!Number.isSafeInteger(effect.skillApSurcharge) ||
      effect.skillApSurcharge < 0 ||
      effect.skillApSurcharge > 100)
  )
    throw new RangeError('Frozen Ground Skill AP surcharge must be an integer from 0 to 100.')
  if (effect.type === 'displace') {
    const authored = effect as unknown as { direction?: unknown; distance?: unknown }
    if (
      !['primary-unit', 'affected-units'].includes(effect.recipient) &&
      !(effect.recipient === 'actor' && effect.target === 'self')
    )
      throw new TypeError('Displacement requires a unit recipient.')
    if (!Number.isSafeInteger(authored.distance) || (authored.distance as number) <= 0)
      throw new TypeError('Displacement distance must be a positive safe integer.')
    if (authored.direction === undefined && authored.distance !== 1)
      throw new TypeError('Historical directionless displacement is limited to Push 1.')
    if (
      authored.direction !== undefined &&
      !['push', 'pull'].includes(authored.direction as string)
    )
      throw new TypeError('Displacement direction must be Push or Pull.')
  }
}

/** Authored team, friendly-fire and geometry policies must all allow the caster. */
export function combatTargetIncludesActor(target: CombatTargetSpec): boolean {
  if (!['self', 'unit'].includes(target.kind) || target.teamPolicy === 'enemy') return false
  if (!['all-units', 'allies-only'].includes(target.friendlyFire)) return false
  if (target.shape.kind === 'line') return false
  if (target.shape.kind === 'circle') {
    return target.geometryVersion !== 2 && target.shape.radius >= target.minimumRange
  }
  return target.shape.kind === 'all' || target.minimumRange === 0
}

function targetPresentationTag(action: Pick<CombatActionDefinition, 'target'>): string {
  const target = action.target
  if (target.kind === 'self') return 'Self'
  if (target.kind === 'ground-tile') return 'Ground'
  if (target.kind === 'empty-tile') return 'Empty Tile'
  if (target.teamPolicy === 'enemy') return 'Enemy'
  if (target.teamPolicy === 'self') return 'Self'
  if (target.teamPolicy === 'ally') return combatTargetIncludesActor(target) ? 'Self/Ally' : 'Ally'
  return 'Anyone'
}

function shapePresentationTag(action: Pick<CombatActionDefinition, 'target'>): string {
  const shape = action.target.shape
  if (shape.kind === 'single') return 'Single'
  if (shape.kind === 'all') return 'All'
  if (shape.kind === 'circle') return `Circle [${shape.radius}]`
  return `Line [${shape.length}]`
}

export function combatEffectPresentationTags(effect: CombatEffectDefinition): readonly string[] {
  return effectPresentationTags(effect as unknown as PresentationEffect)
}

function effectPresentationTags(effect: PresentationEffect): readonly string[] {
  if (['burn', 'poison', 'bleed'].includes(effect.type) && effect.damageProfile) {
    const typed = effect as unknown as Extract<
      CombatEffectDefinition,
      { type: 'burn' | 'poison' | 'bleed' }
    >
    const name = effect.type[0]!.toUpperCase() + effect.type.slice(1)
    const ticks = typed.type === 'bleed' ? typed.ticks : typed.durationTurns
    return [
      `${name} [${percentageDotMagnitude(typed)}] [${ticks} ${ticks === 1 ? 'turn' : 'turns'}]`,
    ]
  }
  if (effect.type === 'damage') {
    const element = isCombatElement(effect.element)
      ? `${COMBAT_ELEMENT_LABELS[effect.element]} Dmg`
      : 'Dmg'
    const label = `${element} [${positiveDisplayInteger(effect.amount, 1)}]`
    return effect.piercing === true ? [label, 'Pierce'] : [label]
  }
  if (effect.type === 'percentage-recovery')
    return [`${effect.resource === 'mp' ? 'MP' : 'HP'} Recovery [${effect.percent}%]`]
  if (effect.type === 'healing') return [`Heal [${positiveDisplayInteger(effect.amount, 1)}]`]
  if (effect.type === 'resource-change') {
    return typeof effect.delta === 'number' && effect.delta < 0
      ? [
          `MP Drain [${positiveDisplayInteger(Math.abs(effect.delta), 1)}${effect.basis === 'maximum-mp-percent' ? '%' : ''}]`,
        ]
      : [`MP Recovery [${positiveDisplayInteger(effect.delta, 1)}]`]
  }
  if (effect.type === 'remove-status') {
    const ids = Array.isArray(effect.statusIds)
      ? effect.statusIds.filter((id): id is string => typeof id === 'string')
      : []
    if (effect.removalMode === 'all-debuffs') return ['Cleanse']
    if (effect.removalMode === 'specified') {
      if (effect.selectionKind === 'buffs') return ['Dispel']
      if (effect.selectionKind === 'debuffs') return ['Conditional Cleanse']
      return [
        ids.length > 0 && ids.every((id) => POSITIVE_STATUS_IDS.has(id))
          ? 'Dispel'
          : 'Conditional Cleanse',
      ]
    }
    if (isCleanseChilledEffect(effect)) return ['Conditional Cleanse']
    return [
      ids.length > 0 && ids.every((id) => HISTORICAL_DISPEL_STATUS_IDS.has(id))
        ? 'Dispel'
        : 'Cleanse',
    ]
  }
  if (effect.type === 'return-to-turn-start' || effect.type === 'revert') return ['Rewind']
  if (effect.type === 'create-terrain' || effect.type === 'freeze-ground') return ['Freeze Ground']
  if (effect.type === 'displace') {
    const direction = effect.direction === 'pull' ? 'Pull' : 'Push'
    return [`${direction} [${positiveDisplayInteger(effect.distance, 1)}]`]
  }
  if (
    effect.type === 'apply-status' &&
    effect.statusId === 'counter' &&
    effect.counter &&
    typeof effect.counter === 'object'
  ) {
    const counter = effect.counter as { kind: string; basisPoints: number }
    return [
      `Reflect [${counter.kind === 'mystic' ? 'Magical' : counter.kind === 'physical' ? 'Physical' : 'Full'} Reflect ${counter.basisPoints / 100}%]`,
    ]
  }
  if (effect.type === 'apply-status' && typeof effect.statusId === 'string') {
    return [
      effect.statusId === 'suppress'
        ? `Suppress [${(typeof effect.potencyBasisPoints === 'number' ? effect.potencyBasisPoints : 2500) / 100}%]`
        : combatStatusPresentationTag(effect.statusId),
    ]
  }
  if (effect.type === 'copy-statuses') {
    if (effect.mode === 'amplify') return ['Copy Buffs']
    if (effect.mode === 'curse') return ['Copy Debuffs']
    return []
  }

  const directLabels: Readonly<Record<string, string>> = {
    'weak-point': `Weak Point [>${effect.debuffThreshold} debuffs]`,
    spike: 'Spike [2× critical damage]',
    ruin: `Ruin [+${Number(effect.bonusPerDebuffBasisPoints) / 100}% per debuff]`,
    'barrier-change': 'Barrier',
    'absorb-hp': 'HP Leech',
    'absorb-mp': 'MP Leech',
    reflect: 'Reflect',
    vengeance: 'Vengeance',
    amplify: 'Copy Buffs',
    curse: 'Copy Debuffs',
    cleanse: 'Cleanse',
    dispel: 'Dispel',
    sensory: 'Reveal',
    summon: 'Summon',
    loot: 'Loot',
    'apply-burn': 'Burn',
    'apply-bleed': 'Bleed',
    'apply-poison': 'Poison',
    burn: 'Burn',
    bleed: 'Bleed',
    poison: 'Poison',
  }
  return directLabels[effect.type] ? [directLabels[effect.type]!] : []
}

function positiveDisplayInteger(value: unknown, fallback: number): number {
  return Number.isSafeInteger(value) && (value as number) > 0 ? (value as number) : fallback
}

function titleIdentity(value: string): string {
  return value
    .replace(/^(?:buff|debuff)[._:-]/u, '')
    .replace(/[._-]+/gu, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}
