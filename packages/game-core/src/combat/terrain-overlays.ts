import { combatTileDistance } from './combat-space'
import type { CombatActionEvaluation, CombatEncounterIssue, CombatEncounterState } from './actions'
import type { GridPosition } from './board'
import { hasCombatStatus } from './covert-sensory-revealed'

export type CombatTerrainOverlayKind = 'frozen' | 'steam' | 'void'
export interface CombatTerrainOverlay {
  frozenGroundPolicyVersion?: 1
  /** Absent on historical captures that surcharge walking instead. */
  skillApSurcharge?: number
  kind: CombatTerrainOverlayKind
  position: GridPosition
  remainingRoundBoundaries: number
  sourceCombatantId: string
  originalTerrainId?: string
}
export interface CombatTerrainProjection {
  frozenGroundPolicyVersion?: 1
  /** Absent on historical captures that surcharge walking instead. */
  skillApSurcharge?: number
  /** Forecast-only activation boundary; absent on immediate committed terrain receipts. */
  activationRound?: number
  position: GridPosition
  before: CombatTerrainOverlayKind | null
  after: CombatTerrainOverlayKind | null
  remainingRoundBoundaries: number
}
export type CombatTerrainEvent =
  | ({
      event: 'terrain_overlay_changed'
      actionId: string
      sourceCombatantId: string
    } & CombatTerrainProjection)
  | { event: 'terrain_overlay_expired'; position: GridPosition; kind: CombatTerrainOverlayKind }

export const COMBAT_TERRAIN_OVERLAY_DETAILS = {
  frozen: {
    name: 'Frozen Ground',
    description:
      'Raises Skill AP costs by the authored amount for the caster’s grounded enemies on the affected tiles. Airborne ignores the surcharge.',
    additionalApPerTile: 10,
    blocksLineOfSight: false,
    roundBoundaries: 2,
  },
  void: {
    name: 'Void Fracture',
    description: 'Blocks traversal and line of sight through this tile for either team.',
    additionalApPerTile: 0,
    blocksLineOfSight: true,
    roundBoundaries: 3,
  },
  steam: {
    name: 'Steam',
    description: 'Blocks line of sight through this tile for either team. Preserves base terrain.',
    additionalApPerTile: 0,
    blocksLineOfSight: true,
    roundBoundaries: 2,
  },
} as const

export function frozenGroundDescription(
  policyVersion: 1 | null | undefined = 1,
  skillApSurcharge?: number,
): string {
  if (skillApSurcharge !== undefined)
    return `Adds ${skillApSurcharge} AP to Skills used by the caster’s grounded enemies on this tile. Airborne ignores this surcharge.`
  return policyVersion === 1
    ? 'Adds 10 AP per entered tile only for the caster’s enemies. Airborne ignores this surcharge; Movement allowance is unchanged.'
    : 'Adds 10 AP per entered tile for either team. Airborne ignores this surcharge; Movement allowance is unchanged.'
}

/** Apply a captured terrain price once per paid Skill, at its caster's current tile. */
export function frozenGroundSkillApCost(
  state: Pick<CombatEncounterState, 'tactical' | 'terrainOverlays' | 'statusState'>,
  combatantId: string,
  intrinsicApCost: number,
): number {
  const position = state.tactical.placements.find(
    (row) => row.combatantId === combatantId,
  )?.position
  const overlay = position ? terrainOverlayAt(state, position) : null
  if (
    overlay?.kind !== 'frozen' ||
    overlay.skillApSurcharge === undefined ||
    hasCombatStatus(state, combatantId, 'airborne')
  )
    return intrinsicApCost
  const team = state.tactical.battle.combatants.find((row) => row.id === combatantId)?.teamId
  const sourceTeam = state.tactical.battle.combatants.find(
    (row) => row.id === overlay.sourceCombatantId,
  )?.teamId
  if (team === undefined || sourceTeam === undefined || team === sourceTeam) return intrinsicApCost
  const cost = intrinsicApCost + overlay.skillApSurcharge
  if (!Number.isSafeInteger(cost) || cost < 0)
    throw new RangeError('Frozen Ground Skill AP cost exceeds safe range.')
  return cost
}

export function terrainOverlayAt(
  state: Pick<CombatEncounterState, 'terrainOverlays'>,
  position: GridPosition,
): CombatTerrainOverlay | null {
  return (
    state.terrainOverlays?.find(
      (overlay) => overlay.position.x === position.x && overlay.position.y === position.y,
    ) ?? null
  )
}

export function validateTerrainOverlays(
  state: CombatEncounterState,
): readonly CombatEncounterIssue[] {
  if (state.terrainOverlays === undefined) return []
  const invalid = [
    {
      field: 'terrainOverlays',
      message:
        'Overlays must occupy distinct board tiles with a known kind, source and a valid number of round boundaries.',
    },
  ]
  if (
    !Array.isArray(state.terrainOverlays) ||
    state.terrainOverlays.length > state.tactical.tiles.length
  )
    return invalid
  const positions = new Set<string>()
  for (const overlay of state.terrainOverlays) {
    if (
      !overlay ||
      !['frozen', 'steam', 'void'].includes(overlay.kind) ||
      (overlay.kind === 'void' &&
        !state.tactical.terrains.some((terrain) => terrain.id === overlay.originalTerrainId)) ||
      (overlay.frozenGroundPolicyVersion !== undefined &&
        (overlay.frozenGroundPolicyVersion !== 1 || state.frozenGroundPolicyVersion !== 1)) ||
      (overlay.skillApSurcharge !== undefined &&
        (overlay.kind !== 'frozen' ||
          !Number.isSafeInteger(overlay.skillApSurcharge) ||
          overlay.skillApSurcharge < 0 ||
          overlay.skillApSurcharge > 100)) ||
      !overlay.position ||
      !Number.isSafeInteger(overlay.position.x) ||
      !Number.isSafeInteger(overlay.position.y) ||
      !state.tactical.tiles.some(
        (tile) => tile.position.x === overlay.position.x && tile.position.y === overlay.position.y,
      ) ||
      !(
        overlay.kind === 'void'
          ? [1, 2, 3]
          : state.elementalDamagePolicyVersion !== undefined
            ? [1, 2, 3, 4]
            : [1, 2]
      ).includes(overlay.remainingRoundBoundaries) ||
      !state.tactical.battle.combatants.some((unit) => unit.id === overlay.sourceCombatantId)
    )
      return invalid
    const key = `${overlay.position.x},${overlay.position.y}`
    if (positions.has(key)) return invalid
    positions.add(key)
  }
  return []
}

export function setTerrainOverlay(
  state: CombatEncounterState,
  position: GridPosition,
  kind: CombatTerrainOverlayKind,
  sourceCombatantId: string,
  actionId: string,
  skillApSurcharge?: number,
  durationRounds?: number,
): { state: CombatEncounterState; events: readonly CombatTerrainEvent[] } {
  const previous = terrainOverlayAt(state, position)
  if (previous?.kind === 'void') return { state, events: [] }
  const before = previous?.kind ?? null
  const sameTile = (tile: { position: GridPosition }) =>
    tile.position.x === position.x && tile.position.y === position.y
  const originalTerrainId =
    kind === 'void' ? state.tactical.tiles.find(sameTile)?.terrainId : undefined
  if (kind === 'void' && !originalTerrainId)
    throw new RangeError('Void Fracture requires a valid tile.')
  const overlay: CombatTerrainOverlay = {
    ...(state.frozenGroundPolicyVersion === 1 ? { frozenGroundPolicyVersion: 1 as const } : {}),
    ...(kind === 'frozen' && skillApSurcharge !== undefined ? { skillApSurcharge } : {}),
    position: { ...position },
    ...(originalTerrainId ? { originalTerrainId } : {}),
    kind,
    sourceCombatantId,
    remainingRoundBoundaries:
      state.elementalDamagePolicyVersion !== undefined &&
      kind === 'steam' &&
      terrainOverlayAt(state, position)?.kind === 'frozen'
        ? terrainOverlayAt(state, position)!.remainingRoundBoundaries
        : (durationRounds ?? COMBAT_TERRAIN_OVERLAY_DETAILS[kind].roundBoundaries),
  }
  return {
    state: {
      ...state,
      ...(kind === 'void'
        ? {
            tactical: {
              ...state.tactical,
              terrains: state.tactical.terrains.some((terrain) => terrain.id === 'blocked')
                ? state.tactical.terrains
                : [{ id: 'blocked', traversalCost: null }, ...state.tactical.terrains].sort(
                    (left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0),
                  ),
              tiles: state.tactical.tiles.map((tile) =>
                sameTile(tile) ? { ...tile, terrainId: 'blocked' } : tile,
              ),
            },
          }
        : {}),
      terrainOverlays: [
        ...(state.terrainOverlays ?? []).filter(
          (row) => row.position.x !== position.x || row.position.y !== position.y,
        ),
        overlay,
      ].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x),
    },
    events: [
      {
        event: 'terrain_overlay_changed',
        ...(state.frozenGroundPolicyVersion === 1 ? { frozenGroundPolicyVersion: 1 as const } : {}),
        actionId,
        ...(overlay.skillApSurcharge === undefined
          ? {}
          : { skillApSurcharge: overlay.skillApSurcharge }),
        sourceCombatantId,
        position: { ...position },
        before,
        after: kind,
        remainingRoundBoundaries: overlay.remainingRoundBoundaries,
      },
    ],
  }
}

export function expireTerrainOverlays(state: CombatEncounterState): {
  state: CombatEncounterState
  events: readonly CombatTerrainEvent[]
} {
  if (state.terrainOverlays === undefined) return { state, events: [] }
  const restored = state.terrainOverlays.filter(
    (row) => row.kind === 'void' && row.remainingRoundBoundaries === 1,
  )
  return {
    state: {
      ...state,
      ...(restored.length
        ? {
            tactical: {
              ...state.tactical,
              tiles: state.tactical.tiles.map((tile) => {
                const row = restored.find(
                  (entry) =>
                    entry.position.x === tile.position.x && entry.position.y === tile.position.y,
                )
                return row?.originalTerrainId ? { ...tile, terrainId: row.originalTerrainId } : tile
              }),
            },
          }
        : {}),
      terrainOverlays: state.terrainOverlays
        .filter((row) => row.remainingRoundBoundaries > 1)
        .map((row) => ({ ...row, remainingRoundBoundaries: row.remainingRoundBoundaries - 1 })),
    },
    events: state.terrainOverlays
      .filter((row) => row.remainingRoundBoundaries === 1)
      .map((row) => ({
        event: 'terrain_overlay_expired',
        kind: row.kind,
        position: { ...row.position },
      })),
  }
}

/** Shared AI values Frozen near opponents and avoids slowing its own team; no hidden information. */
export function terrainOverlayAiUtility(
  state: CombatEncounterState,
  evaluation: CombatActionEvaluation,
): number {
  const actorTeam = state.tactical.battle.combatants.find(
    (unit) => unit.id === evaluation.actorId,
  )?.teamId
  let utility = 0
  for (const terrain of evaluation.projectedTerrain) {
    if (
      terrain.after !== 'frozen' ||
      (terrain.before === terrain.after &&
        terrainOverlayAt(state, terrain.position)?.remainingRoundBoundaries === 2 &&
        (state.frozenGroundPolicyVersion !== 1 ||
          state.tactical.battle.combatants.find(
            (unit) => unit.id === terrainOverlayAt(state, terrain.position)?.sourceCombatantId,
          )?.teamId === actorTeam))
    )
      continue
    for (const placement of state.tactical.placements) {
      const unit = state.tactical.battle.combatants.find(
        (unit) => unit.id === placement.combatantId,
      )
      if (!unit || unit.hp <= 0) continue
      const distance = combatTileDistance(
        placement.position,
        terrain.position,
        state.tactical.topology,
      )
      if (distance <= 1)
        utility += unit.teamId === actorTeam ? (state.frozenGroundPolicyVersion === 1 ? 0 : -6) : 6
    }
  }
  return Math.max(-24, Math.min(24, utility))
}
