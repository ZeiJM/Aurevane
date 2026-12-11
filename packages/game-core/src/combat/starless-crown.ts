import { combatTileDistance } from './combat-space'
import { createCombatNativeAbilityRuntime } from './combat-ability-command'
import { reconcileCombatAbilitySources } from './combat-behavior-runtime'
import { combatEffectTimingRoundOffset } from './combat-effect-timing'
import {
  SCOUT_INSPECT,
  STARLESS_AP_COMMAND,
  STARLESS_CROWN,
  type StarlessEyeId,
} from '../content/starless-crown'
import {
  evaluateCombatAction,
  executeCombatAction,
  finishCombatNativeConsequences,
  resolveCombatMovementStepEffects,
  synchronizeCombatInitiative,
  type CombatTargetSelection,
} from './actions'
import { getLivingOccupantId, movementTraversalCostAt, type GridPosition } from './board'
import { hasCombatStatus } from './covert-sensory-revealed'
import { hasCombatTargetLineOfSight } from './combat-targeting-shapes'
import { effectiveCombatStatProfile } from './combat-stat-bonuses'
import { spawnCombatSummon } from './combat-summons'
import { PV1F_COMBAT_CONTENT } from './pv1f-combat-content'
import {
  preparePv1fTurnEconomy,
  readPv1fActionEconomy,
  spendPv1fActionEconomy,
} from './pv1f-action-economy'
import { SKILL_COOLDOWN_RESOURCE_PREFIX } from './skill-cooldowns'
import { setTerrainOverlay } from './terrain-overlays'
import {
  reattachStatDrivenCombatBridge,
  type StatDrivenCombatEncounterState,
} from './stat-driven-combat'
import type { SummonAbilityDefinition } from './summon-content'
import {
  PHANTOM_BODY_SOURCE_ID,
  PHANTOM_BODY_SOURCE_VERSION,
  removeStarlessStatus,
  starlessBoundPartner,
  starlessStatus,
  type StarlessWard,
} from './starless-crown-state'

export { STARLESS_AP_COMMAND }
export {
  isCanonicalStarlessPhantom,
  starlessAppraisalBonus,
  starlessCooldown,
} from './starless-crown-state'

export function starlessCommand(
  state: StatDrivenCombatEncounterState,
  actorId: string,
  eye: StarlessEyeId | null,
) {
  const echo = eye === 'vorathiel' ? state.starlessCrown?.echoes?.[actorId] : undefined
  const authority = eye && STARLESS_CROWN[eye]
  return {
    eye,
    name: echo?.name ?? (authority ? authority.technique : SCOUT_INSPECT.name),
    description: echo
      ? STARLESS_CROWN.vorathiel.description
      : authority
        ? authority.description
        : SCOUT_INSPECT.description,
    cost: echo?.ap ?? (authority ? authority.cost : SCOUT_INSPECT.cost),
    target: echo ? ('echo' as const) : authority ? authority.target : ('enemy' as const),
    ...(echo ? { targetSpec: echo.action.target, mpCost: echo.mp, hpCost: echo.hp } : {}),
  }
}

const samePosition = (a: GridPosition, b: GridPosition) => a.x === b.x && a.y === b.y
const getPlacement = (state: StatDrivenCombatEncounterState, id: string) =>
  state.tactical.placements.find((row) => row.combatantId === id)

const addStatus = (
  state: StatDrivenCombatEncounterState,
  id: string,
  status: StarlessWard,
  remainingTurns: number,
  activatesOnRound?: number,
) => ({
  ...state,
  starlessCrown: {
    ...state.starlessCrown,
    effects: [
      ...(state.starlessCrown?.effects ?? []).filter(
        (row) =>
          row.combatantId !== id ||
          row.status !== status ||
          row.activatesOnRound !== activatesOnRound,
      ),
      {
        combatantId: id,
        status,
        remainingTurns,
        ...(activatesOnRound === undefined
          ? {}
          : { activatesOnRound, expiresBeforeRound: activatesOnRound + remainingTurns }),
      },
    ],
  },
})
const wardForEye = {
  azhrael: 'celestial-seal',
  vaelthos: 'time-debt',
  serakiel: 'karmic-reversal',
} as const

function crownWardRecipient(
  state: StatDrivenCombatEncounterState,
  eye: keyof typeof wardForEye,
  actorId: string,
  targetId: string,
): string {
  return eye !== 'serakiel' && starlessStatus(state, targetId, 'karmic-reversal')
    ? actorId
    : targetId
}

export function quoteStarlessCommand(
  state: StatDrivenCombatEncounterState,
  eye: StarlessEyeId | null,
  selection: CombatTargetSelection,
) {
  state = preparePv1fTurnEconomy(state)
  const battle = state.tactical.battle
  const actor = battle.combatants.find((row) => row.id === battle.currentTurn?.combatantId)
  if (!actor || actor.hp <= 0 || battle.lifecycle !== 'active')
    throw new Error('An active turn is required.')
  const command = starlessCommand(state, actor.id, eye)
  const before = readPv1fActionEconomy(state, actor.id)?.current ?? 0
  const actorPosition = getPlacement(state, actor.id)!.position
  const combatants = (selection.kind === 'selections' ? selection.selections : [selection]).flatMap(
    (row) => {
      const id = row.kind === 'unit' ? row.combatantId : row.kind === 'self' ? actor.id : ''
      return id ? [id] : []
    },
  )
  const target = battle.combatants.find((row) => row.id === combatants[0])
  const targetPosition = target ? getPlacement(state, target.id)?.position : undefined
  const tile =
    selection.kind === 'tile'
      ? state.tactical.tiles.find((row) => samePosition(row.position, selection.position))
      : undefined
  const echo = eye === 'vorathiel' ? state.starlessCrown?.echoes?.[actor.id] : undefined
  const evaluation = echo
    ? evaluateCombatAction(state, echo.action, selection, PV1F_COMBAT_CONTENT)
    : null
  const activeBond = (id: string) => starlessBoundPartner(state, id) !== null
  const livingVisible = (id: string) => {
    const unit = battle.combatants.find((row) => row.id === id)
    return (
      !!unit &&
      unit.hp > 0 &&
      (unit.teamId === actor.teamId || !hasCombatStatus(state, id, 'invisible'))
    )
  }
  let error: string | undefined
  if (before < command.cost) {
    error = `You need ${command.cost} AP to use ${command.name}.`
  } else if (evaluation) {
    error = evaluation.legal
      ? undefined
      : (evaluation.issues[0]?.message ?? 'The echo cannot reach that target.')
  } else if (command.target === 'tile') {
    if (
      !tile ||
      getLivingOccupantId(state.tactical, tile.position) ||
      !state.tactical.terrains.some(
        (terrain) => terrain.id === tile.terrainId && terrain.traversalCost !== null,
      ) ||
      state.terrainOverlays?.some(
        (row) => row.kind === 'void' && samePosition(row.position, tile.position),
      )
    ) {
      error = 'Choose an unoccupied, passable tile.'
    } else if (
      eye === 'ythara' &&
      (combatTileDistance(tile.position, actorPosition, state.tactical.topology) !== 1 ||
        phantomBlocked(state, actor.id))
    ) {
      error = 'Phantom Body needs an adjacent tile and can only be used while your body is whole.'
    } else if (
      eye === 'nytharoth' &&
      state.terrainOverlays?.some((row) => samePosition(row.position, tile.position))
    ) {
      error = 'Choose a tile without an active terrain effect.'
    }
  } else if (command.target === 'pair') {
    if (
      combatants.length !== 2 ||
      new Set(combatants).size !== 2 ||
      !combatants.every(livingVisible)
    ) {
      error = 'Choose two different living combatants.'
    } else if (combatants.some(activeBond))
      error = 'A combatant can be part of only one Soul Binding.'
  } else if (!target || !targetPosition || combatants.length !== 1 || !livingVisible(target.id)) {
    error = 'Choose a living, visible combatant.'
  } else if (command.target === 'enemy' && target.teamId === actor.teamId) {
    error = 'Choose an enemy.'
  } else if (command.target === 'ally' && target.teamId !== actor.teamId) {
    error = 'Choose an ally.'
  } else if (
    eye === null &&
    (!hasCombatTargetLineOfSight(
      state.tactical,
      actorPosition,
      targetPosition,
      state.terrainOverlays,
    ) ||
      combatTileDistance(targetPosition, actorPosition, state.tactical.topology) > 5)
  ) {
    error = 'Inspect needs line of sight within five tiles.'
  } else if (eye === 'vorathiel' && !Object.hasOwn(state.starlessCrown?.latest ?? {}, target.id)) {
    error = 'This enemy has not used an eligible Skill yet.'
  } else if (
    eye === 'xaeroth' &&
    (target.id === actor.id ||
      [actor.id, target.id].some(
        (id) =>
          hasCombatStatus(state, id, 'rooted') ||
          state.effectState?.summons?.some(
            (summon) => summon.combatantId === id && summon.profile.neverMoves,
          ),
      ) ||
      movementTraversalCostAt(state.tactical, actor.id, targetPosition) === null ||
      movementTraversalCostAt(state.tactical, target.id, actorPosition) === null)
  ) {
    error = 'Choose another combatant able to exchange positions with you.'
  } else if (
    eye &&
    eye in wardForEye &&
    starlessStatus(
      state,
      crownWardRecipient(state, eye as keyof typeof wardForEye, actor.id, target.id),
      wardForEye[eye as keyof typeof wardForEye],
    )
  ) {
    error = 'That effect is already active on this combatant.'
  }
  return { state, actor, command, before, target, tile, combatants, evaluation, echo, error }
}

function phantomBlocked(state: StatDrivenCombatEncounterState, id: string) {
  return (
    state.statBridge.rulesVersion !== 4 ||
    !effectiveCombatStatProfile(state, id) ||
    !!starlessStatus(state, id, 'phantom-body')
  )
}

export function executeStarlessCommand(
  state: StatDrivenCombatEncounterState,
  eye: StarlessEyeId | null,
  selection: CombatTargetSelection,
) {
  const quote = quoteStarlessCommand(state, eye, selection)
  const { actor, command, target, tile } = quote
  if (quote.error) throw new Error(quote.error)
  state = spendPv1fActionEconomy(quote.state, command.cost)
  const events: unknown[] = [
    {
      event: 'combat_action_used',
      actorId: actor.id,
      actionId: quote.echo?.action.id ?? (eye ? `starless-crown.${eye}` : 'basic.inspect'),
    },
    {
      event: 'action_economy_spent',
      combatantId: actor.id,
      amount: command.cost,
      remaining: quote.before - command.cost,
    },
  ]
  if (quote.echo) {
    const echoes = { ...state.starlessCrown?.echoes }
    delete echoes[actor.id]
    const result = executeCombatAction(
      { ...state, starlessCrown: { ...state.starlessCrown, echoes } },
      quote.echo.action,
      selection,
      PV1F_COMBAT_CONTENT,
    )
    return {
      state: result.state as StatDrivenCombatEncounterState,
      events: [events[1], ...result.events],
    }
  }
  switch (eye) {
    case null: {
      const round = state.tactical.battle.round
      const activatesOnRound = round + combatEffectTimingRoundOffset('delayed')
      const inspections = state.starlessCrown?.inspections ?? []
      const sameInspection = inspections.find(
        (row) =>
          row.observerId === actor.id &&
          row.targetId === target!.id &&
          row.activatesOnRound === activatesOnRound,
      )
      state = {
        ...state,
        starlessCrown: {
          ...state.starlessCrown,
          inspections: [
            ...inspections.filter((row) => row !== sameInspection),
            {
              observerId: actor.id,
              targetId: target!.id,
              activatesOnRound,
              stacks: (sameInspection?.stacks ?? 0) + 1,
            },
          ],
        },
      }
      state = addStatus(
        state,
        actor.id,
        'anticipation',
        2,
        round + combatEffectTimingRoundOffset('next-round'),
      )
      break
    }
    case 'vorathiel':
      state = {
        ...state,
        starlessCrown: {
          ...state.starlessCrown,
          echoes: {
            ...state.starlessCrown?.echoes,
            [actor.id]: state.starlessCrown!.latest![target!.id]!,
          },
        },
      }
      break
    case 'ythara': {
      const result = spawnPhantom(state, actor.id, tile!.position)
      state = result.state
      events.push(...result.events)
      break
    }
    case 'morvaelis': {
      const [first, second] = quote.combatants
      const round = state.tactical.battle.round
      state = {
        ...state,
        starlessCrown: {
          ...state.starlessCrown,
          bonds: [
            ...(state.starlessCrown?.bonds ?? []).filter(
              (row) =>
                row.expiresRound > round &&
                [row.first, row.second].every((id) =>
                  state.tactical.battle.combatants.some(
                    (combatant) => combatant.id === id && combatant.hp > 0,
                  ),
                ),
            ),
            {
              first: first!,
              second: second!,
              expiresRound: round + 2,
              pendingTurns: [first!, second!],
            },
          ],
        },
      }
      break
    }
    case 'xaeroth': {
      const first = getPlacement(state, actor.id)!
      const second = getPlacement(state, target!.id)!
      state = {
        ...state,
        tactical: {
          ...state.tactical,
          placements: state.tactical.placements.map((row) =>
            row === first
              ? { ...row, position: second.position }
              : row === second
                ? { ...row, position: first.position }
                : row,
          ),
        },
      }
      events.push(
        {
          event: 'combatant_moved',
          combatantId: actor.id,
          from: first.position,
          to: second.position,
          movementCost: 0,
        },
        {
          event: 'combatant_moved',
          combatantId: target!.id,
          from: second.position,
          to: first.position,
          movementCost: 0,
        },
      )
      const hooks = createCombatNativeAbilityRuntime(state, PV1F_COMBAT_CONTENT)
      const firstEntry = resolveCombatMovementStepEffects(state, actor.id, PV1F_COMBAT_CONTENT, {
        deferCompletion: true,
        nativeHooks: hooks,
      })
      const secondEntry = resolveCombatMovementStepEffects(
        firstEntry.state,
        target!.id,
        PV1F_COMBAT_CONTENT,
        {
          deferCompletion: true,
          nativeHooks: hooks,
        },
      )
      const settled = hooks?.settleOutcomes?.(secondEntry) ?? secondEntry
      const complete = finishCombatNativeConsequences(settled.state)
      state = reattachStatDrivenCombatBridge(
        complete.state,
        (complete.state as StatDrivenCombatEncounterState).statBridge ?? state.statBridge,
      )
      events.push(...firstEntry.events, ...settled.events, ...complete.events)
      break
    }
    case 'azhrael':
    case 'vaelthos': {
      const recipient = crownWardRecipient(state, eye, actor.id, target!.id)
      if (recipient !== target!.id)
        state = removeStarlessStatus(state, target!.id, 'karmic-reversal')
      state = addStatus(state, recipient, wardForEye[eye], 4)
      if (eye === 'vaelthos') break
      state = {
        ...state,
        tactical: {
          ...state.tactical,
          battle: {
            ...state.tactical.battle,
            combatants: state.tactical.battle.combatants.map((row) =>
              row.id !== recipient
                ? row
                : {
                    ...row,
                    temporaryResources: row.temporaryResources.map((resource) =>
                      resource.key.startsWith(SKILL_COOLDOWN_RESOURCE_PREFIX) &&
                      resource.current > 0 &&
                      resource.maximum < Number.MAX_SAFE_INTEGER
                        ? {
                            ...resource,
                            current: resource.current + 1,
                            maximum: resource.maximum + 1,
                          }
                        : resource,
                    ),
                  },
            ),
          },
        },
      }
      break
    }
    case 'serakiel':
      state = addStatus(state, target!.id, 'karmic-reversal', 2)
      break
    case 'nytharoth': {
      const fractured = setTerrainOverlay(
        state,
        tile!.position,
        'void',
        actor.id,
        'starless-crown.nytharoth',
      )
      state = fractured.state as StatDrivenCombatEncounterState
      events.push(...fractured.events)
      break
    }
  }
  return { state, events }
}

function spawnPhantom(
  state: StatDrivenCombatEncounterState,
  actorId: string,
  position: GridPosition,
) {
  const actor = state.tactical.battle.combatants.find((row) => row.id === actorId)!
  const stats = state.statBridge.combatants.find((row) => row.combatantId === actorId)!
  const activeSources = (state.capturedAbilitySources ?? []).filter((source) =>
    state.abilityRuntime?.activeSourceIds.includes(source.sourceInstanceId),
  )
  const ownerSkills = activeSources.filter(
    (source) =>
      source.ownerCombatantId === actorId &&
      (source.sourceKind === 'discipline-skill' || source.sourceKind === 'basic'),
  )
  const abilities: SummonAbilityDefinition[] = [
    {
      id: 'starless-phantom-strike',
      name: 'Phantom Strike',
      description: 'Strike a nearby enemy.',
      apCost: 30,
      mpCost: 0,
      tags: ['phantom-body'],
      requirements: [],
      target: {
        kind: 'unit',
        teamPolicy: 'enemy',
        shape: { kind: 'single' },
        friendlyFire: 'enemies-only',
        minimumRange: 1,
        maximumRange: 1,
        requiresLineOfSight: true,
        maximumElevationDifference: 1,
      },
      effects: [
        {
          type: 'damage',
          recipient: 'primary-unit',
          amount: 1,
          scaling: { source: 'physical-power', coefficientBasisPoints: 10000 },
          defenseKind: 'armor',
        },
      ],
      ai: { baseUtility: 30, purposeTags: ['damage'] },
      media: { iconKey: null, audioCueKey: null, vfxKey: null },
    },
  ]
  const result = spawnCombatSummon(state, {
    ownerCombatantId: actorId,
    sourceSkillId: PHANTOM_BODY_SOURCE_ID,
    sourceSkillVersion: PHANTOM_BODY_SOURCE_VERSION,
    position,
    facing: getPlacement(state, actorId)!.facing,
    profile: {
      schemaVersion: 1,
      id: 'starless-phantom',
      name: 'Phantom Body',
      description: 'A replica that uses the summoner’s captured Skills and Support action.',
      flavorLine: 'Ythara casts a second shadow.',
      portraitKey: 'item.starless-eye-ythara.art.v1',
      tags: ['phantom-body'],
      maxHp: actor.maxHp,
      maxMp: actor.maxMp,
      initiative: actor.initiative,
      movementBudget: Math.max(1, actor.baseMovementBudget),
      stats: {
        accuracy: stats.accuracy ?? 0,
        evasion: stats.evasion ?? 0,
        armor: stats.armor ?? 0,
        ward: stats.ward ?? 0,
        jump: stats.jump ?? 0,
        physicalPower: stats.physicalPower ?? 0,
        mysticPower: stats.mysticPower ?? 0,
        criticalChance: stats.criticalChance ?? 0,
        statusResistance: stats.statusResistance ?? 0,
      },
      aiProfile: 'standard',
      aiPurposeTags: ['damage'],
      lifetimeTurns: 99,
      abilities,
    },
  })
  const spawn = result.events.find((event) => event.event === 'summon_spawned')!
  const replicaSkills = ownerSkills.map((source) => ({
    ...source,
    ownerCombatantId: spawn.combatantId,
    sourceInstanceId: JSON.stringify(['phantom-body', spawn.combatantId, source.sourceInstanceId]),
  }))
  const bound = replicaSkills.length
    ? reattachStatDrivenCombatBridge(
        reconcileCombatAbilitySources(result.state, [...activeSources, ...replicaSkills]),
        result.state.statBridge,
      )
    : result.state
  const split = addStatus(bound, actorId, 'phantom-body', 99)
  const battle = split.tactical.battle
  const turn = battle.currentTurn!
  const movementMaximum = Math.max(turn.movementSpent, Math.floor(turn.movementMaximum / 2))
  return {
    ...result,
    state: synchronizeCombatInitiative({
      ...split,
      tactical: {
        ...split.tactical,
        battle: {
          ...battle,
          currentTurn: {
            ...turn,
            movementPenaltyAtTurnStart: turn.movementMaximum - movementMaximum,
            movementMaximum,
            movementRemaining: movementMaximum - turn.movementSpent,
          },
        },
      },
    }),
  }
}
