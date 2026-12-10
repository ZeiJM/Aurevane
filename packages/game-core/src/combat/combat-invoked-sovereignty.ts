import type { CombatEncounterState, CombatResolutionTransition } from './actions'
import type { AbilityBehavior } from './combat-definition'
import { getLivingOccupantId, type GridPosition } from './board'
import { hasInvokedEffect, settleInvokedLoss } from './combat-invoked-effects'
import { terrainOverlayAt } from './terrain-overlays'
import { markPv1fTurnActivity } from './pv1f-turn-activity'

export const INVOKED_CLAIM_ACTION = 'invoked.claim-sword'

function same(a: GridPosition, b: GridPosition) {
  return a.x === b.x && a.y === b.y
}

export function invokedSwordObjectives(state: CombatEncounterState) {
  return Object.entries(state.invokedEffects ?? {}).flatMap(([targetId, effects]) => {
    const target = state.tactical.battle.combatants.find((row) => row.id === targetId)
    if (!target || target.hp <= 0) return []
    return effects.flatMap((record) => {
      if (!record.sovereignSwords?.length) return []
      const owner = state.tactical.battle.combatants.find(
        (unit) => unit.id === record.sourceCombatantId,
      )
      if (!owner) return []
      const claim = effects.find(
        (row) =>
          row.sourceInstanceId === record.sourceInstanceId && row.payload.type === 'invoked-claim',
      )?.payload
      const suppression = effects.find(
        (row) =>
          row.sourceInstanceId === record.sourceInstanceId &&
          row.payload.type === 'invoked-sovereign-suppression',
      )?.payload
      if (claim?.type !== 'invoked-claim' || suppression?.type !== 'invoked-sovereign-suppression')
        return []
      return record.sovereignSwords.map((sword, index) => ({
        ...sword,
        index,
        record,
        owner,
        targetId,
        cost: claim.actionPoints,
        basisPoints: suppression.percentageBasisPoints,
      }))
    })
  })
}

export function invokedSwordLocations(
  state: CombatEncounterState,
  behavior: AbilityBehavior,
): GridPosition[] {
  const manifest = behavior.effects.find(
    (row) => row.payload.type === 'invoked-manifest-sword',
  )?.payload
  if (manifest?.type !== 'invoked-manifest-sword') return []
  const tactical = state.tactical
  const occupied = invokedSwordObjectives(state)
  const legal = tactical.tiles.filter((tile) => {
    const terrain = tactical.terrains.find((row) => row.id === tile.terrainId)
    return (
      terrain?.traversalCost != null &&
      !getLivingOccupantId(tactical, tile.position) &&
      !terrainOverlayAt(state, tile.position) &&
      !occupied.some((row) => same(row.position, tile.position)) &&
      !state.groundAreas?.some((area) =>
        area.tiles.some((position) => same(position, tile.position)),
      )
    )
  })
  const positions: GridPosition[] = []
  const objectiveAngles = [
    [0.25, 0.4],
    [0.75, 0.4],
    [0.5, 0.7],
  ]
  for (let index = 0; index < manifest.swords; index++) {
    const [x, y] = objectiveAngles[index % objectiveAngles.length]!
    const candidates = legal.filter(
      (tile) => !positions.some((position) => same(position, tile.position)),
    )
    const distance = (p: GridPosition) =>
      Math.abs(p.x - (tactical.width - 1) * x!) + Math.abs(p.y - (tactical.height - 1) * y!)
    candidates.sort(
      (a, b) =>
        distance(a.position) - distance(b.position) ||
        a.position.y - b.position.y ||
        a.position.x - b.position.x,
    )
    if (!candidates[0]) break
    positions.push(candidates[0].position)
  }
  return positions
}

export function invokedSwordClaim(state: CombatEncounterState, actorId: string) {
  const actor = state.tactical.battle.combatants.find((unit) => unit.id === actorId)
  const placement = state.tactical.placements.find((entry) => entry.combatantId === actorId)
  if (
    !placement ||
    !actor ||
    actor.hp <= 0 ||
    state.tactical.battle.currentTurn?.combatantId !== actorId
  )
    return undefined
  const sword = invokedSwordObjectives(state).find(
    (row) =>
      row.claimantId !== actorId && getLivingOccupantId(state.tactical, row.position) === actorId,
  )
  if (!sword) return undefined
  const ap = actor.temporaryResources.find((row) => row.key === 'pv1f.action-economy')
  return { sword, actor, affordable: !!ap && ap.current >= sword.cost }
}

export function claimInvokedSword(
  state: CombatEncounterState,
  actorId: string,
): CombatResolutionTransition {
  const claim = invokedSwordClaim(state, actorId)
  if (!claim?.affordable) throw new Error('Stand on a claimable sword tile and have enough AP.')
  const { sword, actor } = claim
  const battle = state.tactical.battle
  const remaining =
    actor.temporaryResources.find((row) => row.key === 'pv1f.action-economy')!.current - sword.cost
  return {
    state: markPv1fTurnActivity(
      {
        ...state,
        tactical: {
          ...state.tactical,
          battle: {
            ...battle,
            combatants: battle.combatants.map((unit) =>
              unit.id !== actorId
                ? unit
                : {
                    ...unit,
                    temporaryResources: unit.temporaryResources.map((row) =>
                      row.key === 'pv1f.action-economy' ? { ...row, current: remaining } : row,
                    ),
                  },
            ),
          },
        },
        invokedEffects: {
          ...state.invokedEffects,
          [sword.targetId]: state.invokedEffects![sword.targetId]!.map((row) =>
            row !== sword.record
              ? row
              : {
                  ...row,
                  sovereignSwords: row.sovereignSwords!.map((item, index) =>
                    index !== sword.index ? item : { ...item, claimantId: actorId },
                  ),
                },
          ),
        },
      },
      actorId,
    ),
    events: [
      { event: 'ap_spent', combatantId: actorId, amount: sword.cost, remaining },
      { event: 'combat_action_used', actionId: INVOKED_CLAIM_ACTION, actorId },
    ],
  }
}

export function invokedSovereignDamage(
  state: CombatEncounterState,
  actorId: string,
  damage: number,
): number
export function invokedSovereignDamage(
  state: CombatEncounterState,
  actorId: string,
  damage: bigint,
): bigint
export function invokedSovereignDamage(
  state: CombatEncounterState,
  actorId: string,
  damage: number | bigint,
) {
  if (!hasInvokedEffect(state, actorId, 'invoked-sovereign-suppression')) return damage
  const reduction = invokedSwordObjectives(state).reduce((sum, sword) => {
    if (sword.targetId !== actorId || !sword.claimantId) return sum
    const claimant = state.tactical.battle.combatants.find((unit) => unit.id === sword.claimantId)
    return claimant?.teamId === sword.owner.teamId ? sum + sword.basisPoints : sum
  }, 0)
  const adjusted = (BigInt(damage) * BigInt(Math.max(0, 10000 - reduction))) / 10000n
  return typeof damage === 'bigint' ? adjusted : Number(adjusted)
}

export function settleInvokedExecution(
  state: CombatEncounterState,
  ownerId: string,
  targetId: string,
  behavior: AbilityBehavior,
): CombatResolutionTransition {
  const threshold = behavior.effects.find(
    (row) => row.payload.type === 'invoked-execution',
  )?.payload
  const target = state.tactical.battle.combatants.find((unit) => unit.id === targetId)
  if (
    threshold?.type !== 'invoked-execution' ||
    !target ||
    target.hp <= 0 ||
    (state.invokedEffects?.[targetId]?.filter((row) => row.payload.type === 'invoked-judgement')
      .length ?? 0) < threshold.stacks ||
    hasInvokedEffect(state, targetId, 'invoked-deathless')
  )
    return { state, events: [] }
  const loss = settleInvokedLoss(state, target, 'hp', 0, ownerId, false, true)
  const battle = loss.state.tactical.battle
  return {
    state: {
      ...loss.state,
      tactical: {
        ...loss.state.tactical,
        battle: {
          ...battle,
          combatants: battle.combatants.map((unit) => (unit.id === targetId ? loss.unit : unit)),
        },
      },
    },
    events: [
      {
        event: 'damage_applied',
        actionId: 'incarnation.sovereign-trial.execution',
        sourceCombatantId: ownerId,
        targetCombatantId: targetId,
        amount: Math.max(0, target.hp - loss.unit.hp),
        hpBefore: target.hp,
        hpAfter: loss.unit.hp,
      },
      ...loss.events,
    ],
  }
}
