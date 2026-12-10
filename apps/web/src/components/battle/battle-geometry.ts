import {
  findBattleBasicAction,
  battleBasicBehavior,
  canAffordBattleBasicAction,
  canAffordBattleCosts,
} from '@/lib/battle/battle-basic-actions'
import type { AbilityBehavior } from '@aurevane/game-core/combat/combat-definition'
import { pv1fMovementModifiers } from '@aurevane/game-core/combat/pv1f-action-economy'
import { PV1F_COMBAT_CONTENT } from '@aurevane/game-core/combat/pv1f-action-economy'
import { airborneMovementTactical } from '@aurevane/game-core/combat/combat-airborne'
import { canEnterElevation, combatPlacementTiles } from '@aurevane/game-core/combat/board'
import { hasCombatTargetLineOfSight } from '@aurevane/game-core/combat/combat-targeting-shapes'
import {
  PV1F_MOVEMENT_COST_PER_TERRAIN_POINT,
  movementApCostForTile,
} from '@aurevane/game-core/combat/pv1f-skills'

import type { BattleSessionView } from '@/server/battle/battle-session-service'

export const MOVE_COST_PER_TERRAIN_POINT = PV1F_MOVEMENT_COST_PER_TERRAIN_POINT

export type BattleGridPosition = { x: number; y: number }
export type BattleFacing = 'north' | 'east' | 'south' | 'west'

type Tactical = BattleSessionView['snapshot']['tactical']
type Placement = Tactical['placements'][number]

export function positionKey(position: BattleGridPosition): string {
  return `${position.x}:${position.y}`
}

export function positionsEqual(left: BattleGridPosition, right: BattleGridPosition): boolean {
  return left.x === right.x && left.y === right.y
}

/** A corpse remains visible on vacant ground; a living occupant receives tile selection priority. */
export function buildDisplayedPlacementByTile(tactical: Tactical): Map<string, Placement> {
  const livingIds = new Set(
    tactical.battle.combatants.filter((row) => row.hp > 0).map((row) => row.id),
  )
  const result = new Map<string, Placement>()
  for (const placement of tactical.placements) {
    for (const tile of combatPlacementTiles(placement)) {
      const key = positionKey(tile)
      const existing = result.get(key)
      if (!existing || livingIds.has(placement.combatantId) || !livingIds.has(existing.combatantId))
        result.set(key, placement)
    }
  }
  return result
}

/**
 * Returns the shortened projected path when the player selects a tile already contained earlier in
 * the current projection. The committed origin is represented by an empty projected path so the UI
 * can retract all the way back to zero uncommitted movement without cancelling Move mode.
 */
export function retractProjectedPath(
  path: readonly BattleGridPosition[],
  target: BattleGridPosition,
): BattleGridPosition[] | null {
  const targetIndex = path.findIndex((position) => positionsEqual(position, target))
  if (targetIndex < 0 || targetIndex === path.length - 1) return null
  return targetIndex === 0
    ? []
    : path.slice(0, targetIndex + 1).map((position) => ({ ...position }))
}

export function facingGlyph(facing: BattleFacing): string {
  if (facing === 'north') return '↑'
  if (facing === 'east') return '→'
  if (facing === 'south') return '↓'
  return '←'
}

export function meterPercent(value: number, maximum: number): number {
  if (maximum <= 0) return 0
  return Math.max(0, Math.min(100, (value / maximum) * 100))
}

export function percentFromBasisPoints(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${Math.round(value / 100)}%`
}

export function manhattanDistance(left: BattleGridPosition, right: BattleGridPosition): number {
  return Math.abs(left.x - right.x) + Math.abs(left.y - right.y)
}

export function terrainTraversalCost(
  tactical: Tactical,
  terrainId: string,
  movementProfileId: string,
): number | null {
  const profile = tactical.movementProfiles.find((candidate) => candidate.id === movementProfileId)
  const override = profile?.terrainCostOverrides.find(
    (candidate) => candidate.terrainId === terrainId,
  )
  if (override) return override.traversalCost
  return tactical.terrains.find((candidate) => candidate.id === terrainId)?.traversalCost ?? null
}

export function buildReachablePaths(
  state: BattleSessionView['snapshot'],
  activePlacement: Placement | null,
  actionEconomy: number,
  maximumSteps = Infinity,
  behaviorId?: string,
  attachedMove?: {
    maximumTiles: number
    costs: AbilityBehavior['costs']
    independentAllowance?: boolean
    maximumElevation?: number
    requiresLineOfSight?: boolean
  },
): Map<string, BattleGridPosition[]> {
  let tactical = airborneMovementTactical(state, PV1F_COMBAT_CONTENT)
  const turn = tactical.battle.currentTurn
  if (!turn || !activePlacement || turn.combatantId !== activePlacement.combatantId) {
    return new Map()
  }

  const basic = attachedMove
    ? undefined
    : findBattleBasicAction(state, activePlacement.combatantId, 'basic.move')
  if (basic === null || basic?.enabled === false) return new Map()
  const actor = tactical.battle.combatants.find((unit) => unit.id === activePlacement.combatantId)!
  const activeInvoked =
    state.invokedStatuses?.find((entry) => entry.combatantId === actor.id)?.effects ?? []
  const hollow = activeInvoked.some((effect) => effect.id === 'invoked-boundary-traversal')
  const clearSight = activeInvoked.some((effect) => effect.id === 'invoked-ignore-line-of-sight')
  const behavior = basic ? battleBasicBehavior(basic, behaviorId) : undefined
  const movementRules = attachedMove ?? behavior?.move ?? basic?.movement
  tactical = airborneMovementTactical(state, PV1F_COMBAT_CONTENT, movementRules?.maximumElevation)
  const profile = tactical.movementProfiles.find(
    (candidate) => candidate.id === activePlacement.movementProfileId,
  )
  if (!profile) return new Map()
  const flat = Boolean(attachedMove) || basic?.movement?.costBasis === 'flat'
  if (
    attachedMove &&
    !canAffordBattleCosts(attachedMove.costs, { ap: actionEconomy, mp: actor.mp, hp: actor.hp })
  )
    return new Map()
  if (
    !attachedMove &&
    flat &&
    !canAffordBattleBasicAction(
      basic,
      { ap: actionEconomy, mp: actor.mp, hp: actor.hp },
      behaviorId,
    )
  )
    return new Map()
  const tileCap =
    attachedMove?.maximumTiles ??
    behavior?.move?.maximumTiles ??
    basic?.movement?.maximumTiles ??
    Infinity
  const apPerPoint = basic?.movement?.apPerTraversalPoint ?? MOVE_COST_PER_TERRAIN_POINT

  const modifiers = pv1fMovementModifiers(state)
  if (modifiers.blocked) return new Map()
  const tiles = new Map(tactical.tiles.map((tile) => [positionKey(tile.position), tile] as const))
  const defeatedIds = new Set(
    tactical.battle.combatants.filter((row) => row.hp === 0).map((row) => row.id),
  )
  const occupied = new Map(
    tactical.placements
      .filter((placement) => !defeatedIds.has(placement.combatantId))
      .flatMap((placement) =>
        combatPlacementTiles(placement).map(
          (tile) => [positionKey(tile), placement.combatantId] as const,
        ),
      ),
  )
  const result = new Map<string, BattleGridPosition[]>()
  // Neither AP nor Movement dominates the other once tile/status surcharges apply.
  // Keep the Pareto frontier at each tile so a useful detour is never discarded.
  const bestCosts = new Map<string, { movement: number; ap: number }[]>()
  const selectedAp = new Map<string, number>()
  const frontier: Array<{
    position: BattleGridPosition
    movement: number
    ap: number
    path: BattleGridPosition[]
  }> = [
    {
      position: { ...activePlacement.position },
      movement: 0,
      ap: 0,
      path: [{ ...activePlacement.position }],
    },
  ]

  bestCosts.set(positionKey(activePlacement.position), [{ movement: 0, ap: 0 }])
  selectedAp.set(positionKey(activePlacement.position), 0)
  result.set(positionKey(activePlacement.position), [{ ...activePlacement.position }])

  while (frontier.length > 0) {
    frontier.sort((left, right) => left.ap - right.ap || left.movement - right.movement)
    const current = frontier.shift()
    if (!current) break

    for (const next of [
      { x: current.position.x + 1, y: current.position.y },
      { x: current.position.x - 1, y: current.position.y },
      { x: current.position.x, y: current.position.y + 1 },
      { x: current.position.x, y: current.position.y - 1 },
    ]) {
      const neighbor = hollow
        ? {
            x: (next.x + tactical.width) % tactical.width,
            y: (next.y + tactical.height) % tactical.height,
          }
        : next
      if (
        neighbor.x < 0 ||
        neighbor.x >= tactical.width ||
        neighbor.y < 0 ||
        neighbor.y >= tactical.height
      ) {
        continue
      }

      const neighborKey = positionKey(neighbor)
      if (
        !clearSight &&
        movementRules?.requiresLineOfSight &&
        !hasCombatTargetLineOfSight(
          tactical,
          activePlacement.position,
          neighbor,
          state.terrainOverlays,
        )
      )
        continue
      const neighborTile = tiles.get(neighborKey)
      const currentTile = tiles.get(positionKey(current.position))
      if (!neighborTile || !currentTile) continue
      const occupant = occupied.get(neighborKey)
      const landing =
        (!occupant || occupant === activePlacement.combatantId) &&
        canEnterElevation(
          currentTile.elevation,
          neighborTile.elevation,
          profile.maxElevationStep,
          state.statBalancePolicyVersion,
          state.airborneJumpPolicyVersion,
        )
      if (!landing && !hollow) continue
      if (
        activePlacement.footprint === 2 &&
        !combatPlacementTiles({ ...activePlacement, position: neighbor }).every((position) => {
          const key = positionKey(position)
          const tile = tiles.get(key)
          return (
            tile &&
            terrainTraversalCost(tactical, tile.terrainId, activePlacement.movementProfileId) !==
              null &&
            (!occupied.has(key) || occupied.get(key) === activePlacement.combatantId)
          )
        })
      )
        continue

      const traversalCost = terrainTraversalCost(
        tactical,
        neighborTile.terrainId,
        activePlacement.movementProfileId,
      )
      if (traversalCost === null) continue
      const movement = current.movement + 1
      const ap =
        current.ap +
        (flat
          ? 0
          : movementApCostForTile(traversalCost, modifiers.additionalApAt(neighbor), apPerPoint))
      const allowance =
        attachedMove && attachedMove.independentAllowance !== false
          ? tileCap
          : turn.movementRemaining
      if (movement > Math.min(allowance, maximumSteps, tileCap) || ap > actionEconomy) continue
      const known = bestCosts.get(neighborKey) ?? []
      const dominated = known.some((cost) => cost.movement <= movement && cost.ap <= ap)
      if (!dominated)
        bestCosts.set(neighborKey, [
          ...known.filter((cost) => !(movement <= cost.movement && ap <= cost.ap)),
          { movement, ap },
        ])
      const nextPath = [...current.path, { ...neighbor }]
      if (landing && ap < (selectedAp.get(neighborKey) ?? Infinity)) {
        selectedAp.set(neighborKey, ap)
        result.set(neighborKey, nextPath)
      }
      if (!dominated) frontier.push({ position: neighbor, movement, ap, path: nextPath })
    }
  }

  return result
}

/** Every highlighted destination has one complete affordable route from the committed origin. */
export function buildMovementPaths(
  state: BattleSessionView['snapshot'],
  activePlacement: Placement | null,
  actionEconomy: number,
  behaviorId?: string,
): Map<string, BattleGridPosition[]> {
  const paths = buildReachablePaths(state, activePlacement, actionEconomy, Infinity, behaviorId)
  return new Map([...paths].filter(([, path]) => path.length > 1))
}
