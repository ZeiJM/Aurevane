import type { CombatActionDefinition, CombatEncounterState } from './actions'
import type { BattleCombatant } from './battle-state'
import type { CombatSummonInstance } from './combat-effect-state'
import type { SkillCooldownDefinition } from './skill-cooldowns'
import { combatActionEffectTimingTag, combatEffectTimingMode } from './combat-effect-timing'

export const PHANTOM_BODY_SOURCE_ID = 'starless-crown.ythara'
export const PHANTOM_BODY_SOURCE_VERSION = 2

export function isCanonicalStarlessPhantom(summon: CombatSummonInstance | null): boolean {
  return (
    summon?.sourceSkillId === PHANTOM_BODY_SOURCE_ID && summon.profile.id === 'starless-phantom'
  )
}

export function starlessStatBasisPoints(state: CombatEncounterState, id: string): number {
  const status = starlessStatus(state, id, 'phantom-body')
  if (status) return status.magnitude ?? 5000
  const phantom = state.effectState?.summons?.find(
    (summon) => summon.combatantId === id && isCanonicalStarlessPhantom(summon),
  )
  if (!phantom) return 10000
  const encoded = phantom.profile.tags.find((tag) => /^starless-stat-basis-points\.\d+$/u.test(tag))
  return encoded ? Number(encoded.split('.')[1]) : 5000
}

export type StarlessWard =
  'celestial-seal' | 'time-debt' | 'karmic-reversal' | 'phantom-body' | 'anticipation'
export interface StarlessStatus {
  readonly combatantId: string
  readonly status: StarlessWard
  readonly remainingTurns: number
  readonly magnitude?: number
  readonly activatesOnRound?: number
  readonly expiresBeforeRound?: number
}

interface StarlessInspection {
  readonly observerId: string
  readonly targetId: string
  readonly activatesOnRound: number
  readonly stacks: number
}
export interface StarlessTechniqueEcho {
  readonly name: string
  readonly action: CombatActionDefinition
  readonly original?: Omit<StarlessTechniqueEcho, 'original'>
  readonly ap: number
  readonly mp: number
  readonly hp: number
}

export function starlessEchoAction(action: CombatActionDefinition): CombatActionDefinition {
  const target = { ...action.target }
  delete target.invokedDomainRestriction
  return { ...action, sourceType: 'scenario', target }
}

export interface StarlessCombatState {
  readonly effects?: readonly StarlessStatus[]
  readonly bonds?: readonly {
    first: string
    second: string
    expiresRound: number
    pendingTurns: readonly string[]
  }[]
  readonly latest?: Readonly<Record<string, StarlessTechniqueEcho>>
  readonly echoes?: Readonly<Record<string, StarlessTechniqueEcho>>
  readonly inspections?: readonly StarlessInspection[]
}

export function starlessStatus(state: CombatEncounterState, id: string, status: StarlessWard) {
  const round = state.tactical.battle.round
  const entry = state.starlessCrown?.effects?.find(
    (row) =>
      row.combatantId === id &&
      row.status === status &&
      (row.activatesOnRound ?? 0) <= round &&
      (row.expiresBeforeRound === undefined || round < row.expiresBeforeRound),
  )
  return entry?.expiresBeforeRound === undefined
    ? entry
    : { ...entry, remainingTurns: entry.expiresBeforeRound - round }
}
export function removeStarlessStatus<T extends CombatEncounterState>(
  state: T,
  id: string,
  status: StarlessWard,
): T {
  if (!starlessStatus(state, id, status)) return state
  return {
    ...state,
    starlessCrown: {
      ...state.starlessCrown,
      effects: state.starlessCrown?.effects?.filter(
        (entry) => entry.combatantId !== id || entry.status !== status,
      ),
    },
  }
}
export function finishStarlessOwnerTurn<T extends CombatEncounterState>(
  state: T,
  id: string,
  outgoingRound: number,
): T {
  const expiresThisTurn = (row: StarlessStatus) =>
    row.combatantId === id && (row.activatesOnRound ?? 0) <= outgoingRound
  const crown = state.starlessCrown
  if (!crown) return state
  const effects = crown.effects?.flatMap((row) => {
    if (row.expiresBeforeRound !== undefined)
      return row.expiresBeforeRound > state.tactical.battle.round ? [row] : []
    if (!expiresThisTurn(row)) return [row]
    return row.remainingTurns > 1 ? [{ ...row, remainingTurns: row.remainingTurns - 1 }] : []
  })
  const bonds = crown.bonds?.flatMap((bond) => {
    const pendingTurns = bond.pendingTurns.filter((combatantId) => combatantId !== id)
    return pendingTurns.length && bond.expiresRound > state.tactical.battle.round
      ? [{ ...bond, pendingTurns }]
      : []
  })
  return { ...state, starlessCrown: { ...crown, effects, bonds } }
}
export function starlessSkillTiming(
  state: CombatEncounterState,
  action: CombatActionDefinition,
  actorId = state.tactical.battle.currentTurn?.combatantId,
): CombatActionDefinition {
  if (
    !actorId ||
    (action.sourceType !== 'discipline-skill' && action.sourceType !== 'basic-action') ||
    !starlessStatus(state, actorId, 'time-debt')
  )
    return action
  return {
    ...action,
    effectTimingModes: action.effects.map((effect, index) => {
      const authored = action.effectTimingModes?.[index]
      const origin = action.effectOrigins?.[index]
      const authoredEffect = origin
        ? state.capturedAbilitySources
            ?.find((source) => source.sourceInstanceId === origin.sourceInstanceId)
            ?.definition.behaviors.find((behavior) => behavior.id === origin.behaviorId)
            ?.effects.find((entry) => entry.id === origin.effectId)
        : undefined
      const policyTiming = combatEffectTimingMode(
        state.effectTimingPolicy,
        combatActionEffectTimingTag(state, effect, action.effectTimingTags?.[index]),
      )
      const controlled =
        state.effectTimingPolicy?.tagAuthority === 'global' || !authoredEffect
          ? policyTiming === 'controlled'
          : (authoredEffect.timing ?? policyTiming) === 'controlled'
      return controlled ? authored : 'delayed'
    }),
    ...(action.groundArea ? { groundArea: { ...action.groundArea, timing: 'delayed' } } : {}),
    ...(action.groundContactPlan
      ? {
          groundContactPlan: {
            ...action.groundContactPlan,
            fields: action.groundContactPlan.fields.map((field) => ({
              ...field,
              action: field.action.groundArea
                ? {
                    ...field.action,
                    groundArea: { ...field.action.groundArea, timing: 'delayed' as const },
                  }
                : field.action,
            })),
          },
        }
      : {}),
  }
}

export function starlessCooldown(
  state: CombatEncounterState,
  combatantId: string,
  cooldown: SkillCooldownDefinition,
): SkillCooldownDefinition {
  const active = starlessStatus(state, combatantId, 'celestial-seal')
  const extra = active?.magnitude ?? (active ? 1 : 0)
  return extra && cooldown.ownerTurns <= Number.MAX_SAFE_INTEGER - extra - 1
    ? { ...cooldown, ownerTurns: cooldown.ownerTurns + extra }
    : cooldown
}

export function starlessAppraisalBonus(
  state: CombatEncounterState,
  observerId: string,
  targetId: string,
): number {
  const round = state.tactical.battle.round
  const stacks = (state.starlessCrown?.inspections ?? []).reduce(
    (total, row) =>
      row.observerId === observerId && row.targetId === targetId && row.activatesOnRound <= round
        ? total + row.stacks
        : total,
    0,
  )
  return Math.min(10_000, stacks * 100)
}

export function starlessBoundPartner(
  state: CombatEncounterState,
  id: string,
): BattleCombatant | null {
  const bond = state.starlessCrown?.bonds?.find(
    (row) =>
      row.expiresRound > state.tactical.battle.round && (row.first === id || row.second === id),
  )
  if (!bond) return null
  const partnerId = bond.first === id ? bond.second : bond.first
  return state.tactical.battle.combatants.find((row) => row.id === partnerId && row.hp > 0) ?? null
}

export function captureStarlessEcho<T extends CombatEncounterState>(
  state: T,
  id: string,
  action: CombatActionDefinition,
  costs: readonly { resource: 'ap' | 'hp' | 'mp'; amount: number }[],
): T {
  if (
    !action.effects.length ||
    action.groundArea ||
    action.effects.some(
      (effect) =>
        ![
          'damage',
          'healing',
          'percentage-recovery',
          'resource-change',
          'barrier-change',
          'apply-status',
        ].includes(effect.type) ||
        (effect.type === 'apply-status' && effect.potencyBasisPoints === undefined),
    )
  )
    return state
  const {
    cooldown: _cooldown,
    effectOrigins: _origins,
    effectEligibleRecipientIds: _recipients,
    commandDamageBonuses: _bonuses,
    ...copy
  } = action
  void [_cooldown, _origins, _recipients, _bonuses]
  const name = action.id
    .split(/[.]/)
    .at(-1)!
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
  const cost = (resource: 'ap' | 'hp' | 'mp') =>
    costs.find((row) => row.resource === resource)?.amount ?? 0
  const ap = cost('ap'),
    mp = cost('mp'),
    hp = cost('hp')
  const original = { name, ap, mp, hp, action: { ...copy, cost: { spendsAction: false, mp, hp } } }
  const recorded = scaleStarlessEcho(original, 5000, 5000)
  if (
    state.capturedAbilitySources?.some((source) => source.abilityId === 'starless-crown.vorathiel')
  )
    return storeLatestStarlessEcho(state, id, { ...recorded, original })
  return storeLatestStarlessEcho(state, id, recorded)
}

function storeLatestStarlessEcho<T extends CombatEncounterState>(
  state: T,
  id: string,
  echo: StarlessTechniqueEcho,
): T {
  return {
    ...state,
    starlessCrown: {
      ...state.starlessCrown,
      latest: {
        ...state.starlessCrown?.latest,
        [id]: JSON.parse(JSON.stringify(echo)) as StarlessTechniqueEcho,
      },
    },
  }
}

export function scaleStarlessEcho(
  echo: Omit<StarlessTechniqueEcho, 'original'>,
  potencyBasisPoints: number,
  costBasisPoints: number,
): StarlessTechniqueEcho {
  const scale = (amount: number, basisPoints: number) =>
    Math.sign(amount) *
    Math.max(
      amount === 0 ? 0 : 1,
      Number((BigInt(Math.abs(amount)) * BigInt(basisPoints)) / 10000n),
    )
  const potency = (amount: number) => scale(amount, potencyBasisPoints)
  const { action } = echo
  const effects = action.effects.map((effect) => {
    switch (effect.type) {
      case 'damage':
        return {
          ...effect,
          amount: potency(effect.amount),
          ...(effect.scaling
            ? {
                scaling: {
                  ...effect.scaling,
                  coefficientBasisPoints: potency(effect.scaling.coefficientBasisPoints),
                },
              }
            : {}),
        }
      case 'healing':
      case 'barrier-change':
        return { ...effect, amount: potency(effect.amount) }
      case 'percentage-recovery':
        return { ...effect, percent: potency(effect.percent) }
      case 'resource-change':
        return { ...effect, delta: potency(effect.delta) }
      case 'apply-status':
        return { ...effect, potencyBasisPoints: potency(effect.potencyBasisPoints!) }
      default:
        return effect
    }
  })
  const ap = scale(echo.ap, costBasisPoints)
  const mp = scale(echo.mp, costBasisPoints)
  const hp = scale(echo.hp, costBasisPoints)
  return {
    name: echo.name,
    ap,
    mp,
    hp,
    action: { ...action, effects, cost: { spendsAction: false, mp, hp } },
  }
}
