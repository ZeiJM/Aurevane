import type { CombatActionDefinition, CombatEncounterState, CombatResolutionEvent } from './actions'
import type { BattleCombatant } from './battle-state'
import { isInvokedEffect, type InvokedEffect, type InvokedTagId } from './combat-exclusive-tags'
import type { AbilityBehavior } from './combat-definition'
import type { CapturedCombatAbilitySource } from './combat-behavior-capture'
import { canOccupyCombatFootprint, combatPlacementTiles, type GridPosition } from './board'
import { terrainOverlayAt } from './terrain-overlays'
import { combatTurnCycle } from './combat-turn-trigger-state'
import type { CombatEffectInstanceProvenance } from './combat-kernel-types'
import { combatTargetAllowsHostileHit } from './combat-targeting-shapes'
import { isPercentageDotEffect } from './combat-percentage-dots'

export interface AppliedInvokedEffect {
  readonly payload: InvokedEffect
  readonly sourceCombatantId: string
  readonly sourceInstanceId: string
  readonly actionId: string
  readonly appliedOnTurn: number
  readonly remainingTurns: number
  readonly chamberCeiling?: number
  readonly interposePermissions?: { readonly turn: number; readonly count: number }
  readonly horizonAxis?: 'horizontal' | 'vertical'
  readonly horizonCrossings?: Readonly<
    Record<string, { readonly cycle: number; readonly count: number }>
  >
  readonly sovereignSwords?: readonly {
    readonly position: GridPosition
    readonly claimantId?: string
  }[]
  readonly titanMaximums?: { readonly hp: number; readonly mp: number }
}

type Resource = 'hp' | 'mp'
const partitions = { hp: 'invoked-hp-partition', mp: 'invoked-mp-partition' } as const
const seals = { hp: 'invoked-hp-recovery-seal', mp: 'invoked-mp-recovery-seal' } as const
const maximums = { hp: 'maxHp', mp: 'maxMp' } as const

function records(
  state: Pick<CombatEncounterState, 'invokedEffects'>,
  actorId: string,
): readonly AppliedInvokedEffect[] {
  return state.invokedEffects?.[actorId] ?? []
}
export function hasInvokedEffect(
  state: Pick<CombatEncounterState, 'invokedEffects'>,
  actorId: string,
  type: InvokedTagId,
) {
  return records(state, actorId).some((row) => row.payload.type === type)
}

export function steadyStateProtects(
  state: CombatEncounterState,
  actorId: string,
  provenance?: CombatEffectInstanceProvenance,
) {
  return (
    (provenance?.action.sourceKind === 'incarnation' ||
      provenance?.action.sourceKind === 'starless-crown') &&
    hasInvokedEffect(state, actorId, 'invoked-steady-state')
  )
}

export function invokedInterposeBlocks(state: CombatEncounterState, id: string): boolean {
  const turn = state.tactical.battle.turnNumber
  return records(state, id).some(
    (row) =>
      row.payload.type === 'invoked-interpose' &&
      (row.interposePermissions?.turn !== turn || row.interposePermissions.count < 1),
  )
}

export function recordInvokedInterpose<T extends CombatEncounterState>(
  state: T,
  id: string,
  delta: 1 | -1,
): T {
  if (!hasInvokedEffect(state, id, 'invoked-interpose')) return state
  const turn = state.tactical.battle.turnNumber
  return {
    ...state,
    invokedEffects: {
      ...state.invokedEffects,
      [id]: records(state, id).map((row) => {
        if (row.payload.type !== 'invoked-interpose') return row
        const previous =
          row.interposePermissions?.turn === turn ? row.interposePermissions.count : 0
        return {
          ...row,
          interposePermissions: { turn, count: Math.min(1, Math.max(0, previous + delta)) },
        }
      }),
    },
  }
}

export function filterInvokedDisciplinePackets(
  state: CombatEncounterState,
  id: string,
  action: CombatActionDefinition,
  sourceInstanceId: string,
): CombatActionDefinition {
  const heaven = hasInvokedEffect(state, id, 'invoked-heavenly-seal')
  const earth = hasInvokedEffect(state, id, 'invoked-earthly-seal')
  if (!heaven && !earth) return action
  const hostileDamage =
    combatTargetAllowsHostileHit(action.target, action.effects) &&
    action.effects.some(
      (effect, index) =>
        effect.type === 'damage' &&
        effect.recipient !== 'actor' &&
        action.effectOrigins?.[index]?.sourceInstanceId === sourceInstanceId,
    )
  const ordinals = action.effects.flatMap((effect, index) => {
    if (action.effectOrigins?.[index]?.sourceInstanceId !== sourceInstanceId) return [index]
    if (effect.type === 'damage') return earth ? [] : [index]
    if (
      earth &&
      (isPercentageDotEffect(effect) ||
        (hostileDamage &&
          (effect.type === 'healing' ||
            (effect.type === 'percentage-recovery' && effect.resource === 'hp'))))
    )
      return []
    return heaven ? [] : [index]
  })
  const keep = <T>(values: readonly T[] | undefined) =>
    values && ordinals.map((index) => values[index]!)
  const entryEffectOrdinals = action.groundArea?.entryEffectOrdinals.flatMap((original) => {
    const index = ordinals.indexOf(original)
    return index < 0 ? [] : [index]
  })
  const effects = keep(action.effects)!
  return {
    ...action,
    effects,
    accuracyRule:
      combatTargetAllowsHostileHit(action.target, effects) &&
      effects.some((effect) => effect.recipient !== 'actor')
        ? action.accuracyRule
        : undefined,
    effectOrigins: keep(action.effectOrigins),
    effectRequirementCaptures: keep(action.effectRequirementCaptures),
    effectSourceOrdinals: keep(action.effectSourceOrdinals),
    effectTimingModes: keep(action.effectTimingModes),
    effectTimingTags: keep(action.effectTimingTags),
    effectEligibleRecipientIds: keep(action.effectEligibleRecipientIds),
    groundArea:
      action.groundArea && entryEffectOrdinals?.length
        ? { ...action.groundArea, entryEffectOrdinals }
        : undefined,
  }
}
function withRecords(
  state: CombatEncounterState,
  actorId: string,
  value: readonly AppliedInvokedEffect[],
) {
  return { ...state, invokedEffects: { ...state.invokedEffects, [actorId]: value } }
}

export function invokedTitanAnchor(state: CombatEncounterState, actorId: string) {
  const existing = state.tactical.placements.find((row) => row.combatantId === actorId)
  if (!existing) return undefined
  return [
    [0, 0],
    [-1, 0],
    [0, -1],
    [-1, -1],
  ]
    .map(([dx, dy]) => ({
      ...existing,
      footprint: 2 as const,
      position: { x: existing.position.x + dx!, y: existing.position.y + dy! },
    }))
    .find(
      (candidate) =>
        canOccupyCombatFootprint(state.tactical, candidate) &&
        combatPlacementTiles(candidate).every(
          (position) => terrainOverlayAt(state, position)?.kind !== 'void',
        ),
    )
}

function scaledMaximum(value: number, basis: number) {
  const scaled = (BigInt(value) * BigInt(basis)) / 10000n
  return Math.max(
    value > 0 ? 1 : 0,
    Number(scaled > BigInt(Number.MAX_SAFE_INTEGER) ? BigInt(Number.MAX_SAFE_INTEGER) : scaled),
  )
}

function scaleResource(value: number, previous: number, maximum: number, alive = false) {
  return Math.max(
    alive && value > 0 ? 1 : 0,
    previous ? Number((BigInt(value) * BigInt(maximum)) / BigInt(previous)) : 0,
  )
}

function withTitanResources(state: CombatEncounterState, id: string, maxHp: number, maxMp: number) {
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
                maxHp,
                maxMp,
                hp: scaleResource(unit.hp, unit.maxHp, maxHp, true),
                mp: scaleResource(unit.mp, unit.maxMp, maxMp),
              },
        ),
      },
    },
  }
}

export function invokedHorizonBoundaries(state: CombatEncounterState) {
  return Object.entries(state.invokedEffects ?? {}).flatMap(([ownerId, active]) => {
    if (!state.tactical.battle.combatants.some((unit) => unit.id === ownerId && unit.hp > 0))
      return []
    return active.flatMap((record) => {
      if (
        !record.horizonAxis ||
        (record.payload.type !== 'invoked-world-division' &&
          record.payload.type !== 'invoked-world-inversion')
      )
        return []
      const axis = record.horizonAxis
      return [
        {
          ownerId,
          axis,
          coordinate: Math.ceil(
            (axis === 'horizontal' ? state.tactical.height : state.tactical.width) / 2,
          ),
          inverted: record.payload.type === 'invoked-world-inversion',
          record,
        },
      ]
    })
  })
}

function horizonSide(
  boundary: ReturnType<typeof invokedHorizonBoundaries>[number],
  position: GridPosition,
) {
  return (boundary.axis === 'horizontal' ? position.y : position.x) >= boundary.coordinate
}

export function invokedHorizonAllows(
  state: CombatEncounterState,
  actorId: string,
  recipientId: string,
): boolean {
  if (actorId === recipientId) return true
  const boundaries = invokedHorizonBoundaries(state)
  if (!boundaries.length) return true
  const origin = state.tactical.placements.find((row) => row.combatantId === actorId)?.position
  const destination = state.tactical.placements.find(
    (row) => row.combatantId === recipientId,
  )?.position
  if (!origin || !destination) return false
  return boundaries.every(
    (boundary) =>
      (horizonSide(boundary, origin) !== horizonSide(boundary, destination)) === boundary.inverted,
  )
}

export function settleInvokedHorizonCrossing(
  state: CombatEncounterState,
  actorId: string,
  previous: GridPosition,
  current: GridPosition,
) {
  const events: CombatResolutionEvent[] = []
  for (const boundary of invokedHorizonBoundaries(state)) {
    if (horizonSide(boundary, previous) === horizonSide(boundary, current)) continue
    const battle = state.tactical.battle
    const actor = battle.combatants.find((unit) => unit.id === actorId)
    const owner = battle.combatants.find((unit) => unit.id === boundary.ownerId)
    if (
      !actor ||
      !owner ||
      actor.hp <= 0 ||
      (boundary.inverted ? owner.teamId === actor.teamId : owner.id !== actorId)
    )
      continue
    const effect = records(state, owner.id).find(
      (row) =>
        row.payload.type ===
          (boundary.inverted ? 'invoked-horizon-drain' : 'invoked-horizon-recovery') &&
        row.sourceInstanceId === boundary.record.sourceInstanceId,
    )
    if (
      !effect ||
      (effect.payload.type !== 'invoked-horizon-drain' &&
        effect.payload.type !== 'invoked-horizon-recovery')
    )
      continue
    const cycle = combatTurnCycle(state, owner.id)
    const previousCrossings = effect.horizonCrossings?.[actorId]
    const count = previousCrossings?.cycle === cycle ? previousCrossings.count : 0
    if (count >= effect.payload.crossingsPerOwnerTurn) continue
    state = withRecords(
      state,
      owner.id,
      records(state, owner.id).map((row) =>
        row === effect
          ? {
              ...row,
              horizonCrossings: { ...row.horizonCrossings, [actorId]: { cycle, count: count + 1 } },
            }
          : row,
      ),
    )
    const amount = Number(
      (BigInt(actor.maxMp) * BigInt(effect.payload.percentageBasisPoints)) / 10000n,
    )
    let mp = Math.max(
      actor.mp,
      Math.min(readInvokedResourceCeiling(state, actor, 'mp'), actor.mp + amount),
    )
    if (boundary.inverted) {
      const loss = settleInvokedLoss(state, actor, 'mp', actor.mp - amount, owner.id)
      state = loss.state
      mp = loss.unit.mp
      events.push(...loss.events)
    }
    if (actor.mp === mp) continue
    state = {
      ...state,
      tactical: {
        ...state.tactical,
        battle: {
          ...battle,
          combatants: battle.combatants.map((unit) =>
            unit.id === actorId ? { ...unit, mp } : unit,
          ),
        },
      },
    }
    events.push({
      event: 'resource_changed',
      actionId: effect.actionId,
      sourceCombatantId: owner.id,
      targetCombatantId: actorId,
      resource: 'mp',
      before: actor.mp,
      after: mp,
      delta: mp - actor.mp,
    })
  }
  return { state, events }
}
function maximumResource(unit: BattleCombatant, resource: Resource) {
  return unit[maximums[resource]]
}

function chamberBoundaries(maximum: number, chambers: number): number[] {
  return Array.from({ length: chambers }, (_, index) =>
    Number((BigInt(maximum) * BigInt(index + 1)) / BigInt(chambers)),
  )
}
function ceilingIndex(value: number, maximum: number, chambers: number) {
  return chamberBoundaries(maximum, chambers).findIndex((boundary) => boundary >= value)
}
function chamberCount(
  state: CombatEncounterState,
  id: string,
  resource: Resource,
  sourceId?: string,
) {
  const match = records(state, id).find(
    (row) =>
      row.payload.type === partitions[resource] && (!sourceId || row.sourceInstanceId === sourceId),
  )?.payload
  return match && 'chambers' in match ? match.chambers : undefined
}
export function readInvokedResourceCeiling(
  state: CombatEncounterState,
  unit: BattleCombatant,
  resource: Resource,
): number {
  const maximum = maximumResource(unit, resource)
  return records(state, unit.id).reduce((ceiling, row) => {
    if (row.payload.type !== seals[resource] || row.chamberCeiling === undefined) return ceiling
    const parts = chamberCount(state, unit.id, resource, row.sourceInstanceId)
    if (!parts) return ceiling
    return Math.min(ceiling, chamberBoundaries(maximum, parts)[row.chamberCeiling] ?? maximum)
  }, maximum)
}
export function projectInvokedChambers(state: CombatEncounterState, unit: BattleCombatant) {
  const hp = chamberCount(state, unit.id, 'hp')
  const mp = chamberCount(state, unit.id, 'mp')
  if (!hp && !mp) return null
  return {
    ...(hp ? { hp: { chambers: hp, ceiling: readInvokedResourceCeiling(state, unit, 'hp') } } : {}),
    ...(mp ? { mp: { chambers: mp, ceiling: readInvokedResourceCeiling(state, unit, 'mp') } } : {}),
  }
}

export function applyInvokedEffects(
  state: CombatEncounterState,
  source: CapturedCombatAbilitySource,
  behavior: AbilityBehavior,
  targetId: string | null,
  swordPositions: readonly GridPosition[] = [],
): CombatEncounterState {
  const packets = behavior.effects.map((row) => row.payload).filter(isInvokedEffect)
  const duration = packets.reduce(
    (max, packet) => ('durationTurns' in packet ? Math.max(max, packet.durationTurns) : max),
    1,
  )
  for (const payload of packets) {
    if (
      [
        'invoked-ap-reserve',
        'invoked-ap-refresh',
        'invoked-ap-debt',
        'invoked-soul-reversal',
        'invoked-skill-rotation',
      ].includes(payload.type)
    )
      continue
    const id = payload.recipient === 'actor' ? source.ownerCombatantId : targetId
    const unit = state.tactical.battle.combatants.find((row) => row.id === id)
    if (!unit || unit.hp <= 0) continue
    const resource = payload.type === seals.hp ? 'hp' : payload.type === seals.mp ? 'mp' : null
    const parts = resource
      ? chamberCount(state, unit.id, resource, source.sourceInstanceId)
      : undefined
    const previous = records(state, unit.id)
    const ceiling = previous.find(
      (row) =>
        row.sourceInstanceId === source.sourceInstanceId && row.payload.type === payload.type,
    )?.chamberCeiling
    state = withRecords(state, unit.id, [
      ...previous.filter(
        (row) =>
          payload.type === 'invoked-judgement' ||
          row.sourceInstanceId !== source.sourceInstanceId ||
          row.payload.type !== payload.type,
      ),
      {
        payload,
        ...(payload.type === 'invoked-resize'
          ? { titanMaximums: { hp: unit.maxHp, mp: unit.maxMp } }
          : {}),
        ...(payload.type === 'invoked-manifest-sword'
          ? { sovereignSwords: swordPositions.map((position) => ({ position })) }
          : {}),
        ...(payload.type === 'invoked-world-division' || payload.type === 'invoked-world-inversion'
          ? {
              horizonAxis: behavior.id.endsWith('-vertical')
                ? ('vertical' as const)
                : ('horizontal' as const),
            }
          : {}),
        sourceCombatantId: source.ownerCombatantId,
        sourceInstanceId: source.sourceInstanceId,
        actionId: source.abilityId,
        appliedOnTurn: state.tactical.battle.turnNumber,
        remainingTurns:
          'durationTurns' in payload && payload.type !== 'invoked-steady-state'
            ? payload.durationTurns
            : duration,
        ...(resource && parts
          ? {
              chamberCeiling: Math.min(
                ceiling ?? parts - 1,
                ceilingIndex(unit[resource], maximumResource(unit, resource), parts),
              ),
            }
          : {}),
      },
    ])
  }
  const hp = packets.find((row) => row.type === 'invoked-hp-multiplier')
  const mp = packets.find((row) => row.type === 'invoked-mp-multiplier')
  if (hp?.type === 'invoked-hp-multiplier' && mp?.type === 'invoked-mp-multiplier') {
    const unit = state.tactical.battle.combatants.find((row) => row.id === source.ownerCombatantId)!
    const placement = invokedTitanAnchor(state, unit.id)
    if (!placement) throw new Error('Titan Form requires a legal footprint.')
    state = withTitanResources(
      state,
      unit.id,
      scaledMaximum(unit.maxHp, hp.multiplierBasisPoints),
      scaledMaximum(unit.maxMp, mp.multiplierBasisPoints),
    )
    state = {
      ...state,
      tactical: {
        ...state.tactical,
        placements: state.tactical.placements.map((row) =>
          row.combatantId === unit.id ? placement : row,
        ),
      },
    }
  }
  return state
}

export function settleInvokedLoss(
  state: CombatEncounterState,
  unit: BattleCombatant,
  resource: Resource,
  next: number,
  sourceId: string,
  unpreventable = false,
  bypassChambers = false,
) {
  let value = Math.max(0, next)
  const events: CombatResolutionEvent[] = []
  const effects = records(state, unit.id)
  if (!effects.length || value >= unit[resource])
    return {
      state,
      unit: { ...unit, [resource]: value },
      events,
      lossAmount: Math.max(0, unit[resource] - value),
    }
  const source = state.tactical.battle.combatants.find((row) => row.id === sourceId)
  if (!unpreventable && !bypassChambers && source && source.teamId !== unit.teamId) {
    const protection = effects.find((row) => row.payload.type === 'invoked-threshold-protection')
    const parts = protection && chamberCount(state, unit.id, resource, protection.sourceInstanceId)
    if (parts) {
      const boundary = chamberBoundaries(maximumResource(unit, resource), parts)
        .reverse()
        .find((threshold) => threshold < unit[resource])
      if (boundary !== undefined) value = Math.max(value, boundary)
    }
  }
  state = recordInvokedResourceLoss(state, unit, resource, value)
  let updated = { ...unit, [resource]: value }
  let lossAmount = unit[resource] - value
  if (resource === 'hp' && value === 0 && !unpreventable) {
    const deathless = effects.find((row) => row.payload.type === 'invoked-deathless')
    if (deathless) {
      updated = { ...updated, hp: 1 }
      lossAmount -= 1
    } else {
      const trigger = effects.find((row) => row.payload.type === 'invoked-death-prevention')
      const conversion =
        trigger &&
        effects.find(
          (row) =>
            row.payload.type === 'invoked-mp-conversion' &&
            row.sourceInstanceId === trigger.sourceInstanceId,
        )
      if (trigger && conversion?.payload.type === 'invoked-mp-conversion' && unit.mp > 0) {
        const restored = Math.min(
          unit.maxHp,
          Math.max(
            1,
            Number((BigInt(unit.mp) * BigInt(conversion.payload.conversionBasisPoints)) / 10000n),
          ),
        )
        state = withRecords(
          state,
          unit.id,
          records(state, unit.id).filter(
            (row) => row.sourceInstanceId !== trigger.sourceInstanceId,
          ),
        )
        state = recordInvokedResourceLoss(state, unit, 'mp', 0)
        updated = { ...updated, hp: restored, mp: 0 }
        events.push(
          {
            event: 'resource_changed',
            actionId: trigger.actionId,
            sourceCombatantId: unit.id,
            targetCombatantId: unit.id,
            resource: 'mp',
            delta: -unit.mp,
            before: unit.mp,
            after: 0,
          },
          {
            event: 'healing_applied',
            actionId: trigger.actionId,
            sourceCombatantId: unit.id,
            targetCombatantId: unit.id,
            hpBefore: 0,
            hpAfter: restored,
            amount: restored,
          },
        )
      }
    }
  }
  return { state, unit: updated, events, lossAmount }
}

export function recordInvokedResourceLoss(
  state: CombatEncounterState,
  unit: BattleCombatant,
  resource: Resource,
  value: number,
): CombatEncounterState {
  const active = records(state, unit.id)
  if (value >= unit[resource] || !active.some((row) => row.payload.type === seals[resource]))
    return state
  return withRecords(
    state,
    unit.id,
    active.map((row) => {
      if (row.payload.type !== seals[resource] || row.chamberCeiling === undefined) return row
      const parts = chamberCount(state, unit.id, resource, row.sourceInstanceId)
      if (!parts) return row
      return {
        ...row,
        chamberCeiling: Math.min(
          row.chamberCeiling,
          ceilingIndex(value, maximumResource(unit, resource), parts),
        ),
      }
    }),
  )
}

export function invokedTurnEndLoss(
  state: CombatEncounterState,
  unit: BattleCombatant,
  resource: Resource,
  turnNumber: number,
) {
  const tag = resource === 'hp' ? 'invoked-hp-loss' : 'invoked-mp-loss'
  return records(state, unit.id).flatMap((row) =>
    row.payload.type === tag && row.appliedOnTurn !== turnNumber
      ? [
          {
            sourceId: row.sourceCombatantId,
            actionId: row.actionId,
            amount: Number(
              (BigInt(maximumResource(unit, resource)) *
                BigInt(row.payload.percentageBasisPoints)) /
                10000n,
            ),
          },
        ]
      : [],
  )
}
export function invokedAbsoluteDemiseDue(
  state: CombatEncounterState,
  id: string,
  turnNumber: number,
): boolean {
  return records(state, id).some(
    (row) =>
      row.payload.type === 'invoked-absolute-demise' &&
      row.remainingTurns === 1 &&
      row.appliedOnTurn !== turnNumber,
  )
}
export function finishInvokedEffects(state: CombatEncounterState, id: string, turnNumber: number) {
  if (!records(state, id).length) return state
  const titan = records(state, id).find(
    (row) => row.titanMaximums && row.remainingTurns === 1 && row.appliedOnTurn !== turnNumber,
  )?.titanMaximums
  state = withRecords(
    state,
    id,
    records(state, id).flatMap((row) =>
      row.appliedOnTurn === turnNumber
        ? [row]
        : row.remainingTurns > 1
          ? [{ ...row, remainingTurns: row.remainingTurns - 1 }]
          : [],
    ),
  )
  if (!titan) return state
  state = withTitanResources(state, id, titan.hp, titan.mp)
  const placements = state.tactical.placements.map((row) => {
    if (row.combatantId !== id) return row
    const single = { ...row }
    delete single.footprint
    return single
  })
  return { ...state, tactical: { ...state.tactical, placements } }
}
