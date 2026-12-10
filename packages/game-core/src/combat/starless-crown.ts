import { commitCombatAbilityCommand, prepareCombatAbilityCommand } from './combat-ability-command'
import { combatAbilityCommandContext } from './combat-behavior-runtime'
import {
  STARLESS_TAGS,
  starlessEffectDescription,
  type StarlessEffect,
} from './combat-exclusive-tags'
import {
  defaultStarlessAbility,
  starlessAbilityEffect,
  starlessAbilityId,
} from './combat-starless-definition'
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
  type CombatTargetSpec,
  type CombatResolutionEvent,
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
  scaleStarlessEcho,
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

interface StarlessCommandProjection {
  readonly eye: StarlessEyeId | null
  readonly name: string
  readonly description: string
  readonly cost: number
  readonly effectLabel?: string
  readonly target: (typeof STARLESS_CROWN)[StarlessEyeId]['target'] | 'echo'
  readonly targetSpec?: CombatTargetSpec
  readonly mpCost?: number
  readonly hpCost?: number
}
export function starlessCommand(
  state: StatDrivenCombatEncounterState,
  actorId: string,
  eye: StarlessEyeId | null,
): StarlessCommandProjection {
  const echo = eye === 'vorathiel' ? state.starlessCrown?.echoes?.[actorId] : undefined
  const authority = eye && STARLESS_CROWN[eye]
  const source = findStarlessSource(state, actorId, eye)
  const behavior = source?.definition.behaviors[0]
  const effect = source ? starlessAbilityEffect(source.definition) : undefined
  const costs = behavior?.costs
  const cost = (resource: 'ap' | 'mp' | 'hp') =>
    costs?.find((entry) => entry.resource === resource)?.amount ?? 0
  return {
    eye,
    name: echo?.name ?? (authority ? authority.technique : SCOUT_INSPECT.name),
    description: echo
      ? STARLESS_CROWN.vorathiel.description
      : authority
        ? effect
          ? starlessEffectDescription(effect)
          : authority.description
        : SCOUT_INSPECT.description,
    cost: echo?.ap ?? (behavior ? cost('ap') : authority ? authority.cost : SCOUT_INSPECT.cost),
    target: echo ? ('echo' as const) : authority ? authority.target : ('enemy' as const),
    ...(echo
      ? { targetSpec: echo.action.target, mpCost: echo.mp, hpCost: echo.hp }
      : behavior
        ? { targetSpec: behavior.targeting!, mpCost: cost('mp'), hpCost: cost('hp') }
        : {}),
    ...(effect ? { effectLabel: STARLESS_TAGS[effect.type].label } : {}),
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
  magnitude?: number,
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
        ...(magnitude === undefined ? {} : { magnitude }),
        ...(activatesOnRound === undefined
          ? {}
          : { activatesOnRound, expiresBeforeRound: activatesOnRound + remainingTurns }),
      },
    ],
  },
})
const wardForEye = {
  'starless-cooldown-extension': 'celestial-seal',
  'starless-timing-override': 'time-debt',
  'starless-status-reflection': 'karmic-reversal',
} as const

function crownWardRecipient(
  state: StatDrivenCombatEncounterState,
  eye: keyof typeof wardForEye,
  actorId: string,
  targetId: string,
): string {
  return eye !== 'starless-status-reflection' && starlessStatus(state, targetId, 'karmic-reversal')
    ? actorId
    : targetId
}

function findStarlessSource(
  state: StatDrivenCombatEncounterState,
  actorId: string,
  eye: StarlessEyeId | null,
) {
  if (!eye) return undefined
  return state.capturedAbilitySources?.find(
    (source) =>
      source.sourceKind === 'starless-crown' &&
      source.ownerCombatantId === actorId &&
      source.abilityId === starlessAbilityId(eye) &&
      state.abilityRuntime?.activeSourceIds.includes(source.sourceInstanceId),
  )
}

function starlessCommandInput(
  state: StatDrivenCombatEncounterState,
  eye: StarlessEyeId | null,
  selection: CombatTargetSelection,
) {
  const actorId = state.tactical.battle.currentTurn?.combatantId
  if (!actorId || (eye === 'vorathiel' && state.starlessCrown?.echoes?.[actorId])) return undefined
  const source = findStarlessSource(state, actorId, eye)
  if (!source) return undefined
  return {
    state,
    actorId,
    root: { kind: 'canonical' as const, source },
    selection:
      selection.kind === 'self' ? { kind: 'unit' as const, combatantId: actorId } : selection,
    content: PV1F_COMBAT_CONTENT,
    context: combatAbilityCommandContext(state, source),
  }
}

export function quoteStarlessCommand(
  state: StatDrivenCombatEncounterState,
  eye: StarlessEyeId | null,
  selection: CombatTargetSelection,
) {
  state = preparePv1fTurnEconomy(state)
  const quote = inspectStarlessSelection(state, eye, selection)
  const input = starlessCommandInput(state, eye, selection)
  if (!input) return quote
  const canonical = prepareCombatAbilityCommand(input)
  return {
    ...quote,
    error: canonical.evaluation.issues[0]?.message,
    evaluation: canonical.evaluation,
  }
}

export function starlessEffectSelectionIssue(
  state: StatDrivenCombatEncounterState,
  effect: StarlessEffect,
  selection: CombatTargetSelection,
) {
  return inspectStarlessSelection(state, STARLESS_TAGS[effect.type].eye, selection, effect).error
}

function inspectStarlessSelection(
  state: StatDrivenCombatEncounterState,
  eye: StarlessEyeId | null,
  selection: CombatTargetSelection,
  effect?: StarlessEffect,
) {
  const opcode =
    effect?.type ?? (eye ? starlessAbilityEffect(defaultStarlessAbility(eye)).type : undefined)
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
  if (!effect && before < command.cost) {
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
      opcode === 'starless-phantom-body' &&
      ((!effect &&
        Math.abs(tile.position.x - actorPosition.x) +
          Math.abs(tile.position.y - actorPosition.y) !==
          1) ||
        phantomBlocked(state, actor.id))
    ) {
      error = 'Phantom Body needs an adjacent tile and can only be used while your body is whole.'
    } else if (
      opcode === 'starless-terrain-fracture' &&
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
      Math.abs(targetPosition.x - actorPosition.x) + Math.abs(targetPosition.y - actorPosition.y) >
        5)
  ) {
    error = 'Inspect needs line of sight within five tiles.'
  } else if (
    opcode === 'starless-technique-echo' &&
    !Object.hasOwn(state.starlessCrown?.latest ?? {}, target.id)
  ) {
    error = 'This enemy has not used an eligible Skill yet.'
  } else if (
    opcode === 'starless-position-exchange' &&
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
    opcode &&
    opcode in wardForEye &&
    starlessStatus(
      state,
      crownWardRecipient(state, opcode as keyof typeof wardForEye, actor.id, target.id),
      wardForEye[opcode as keyof typeof wardForEye],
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
  state = preparePv1fTurnEconomy(state)
  const input = starlessCommandInput(state, eye, selection)
  if (input) {
    const result = commitCombatAbilityCommand(input)
    return {
      ...result,
      state: reattachStatDrivenCombatBridge(
        result.state,
        (result.state as StatDrivenCombatEncounterState).statBridge ?? state.statBridge,
      ),
    }
  }
  const quote = inspectStarlessSelection(state, eye, selection)
  const { actor, command, target } = quote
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
  if (eye) {
    const result = applyStarlessEffect(
      state,
      actor.id,
      starlessAbilityEffect(defaultStarlessAbility(eye)),
      selection,
    )
    return { ...result, events: [...events, ...result.events] }
  }
  {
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
  }
  return { state, events }
}

export function applyStarlessEffect(
  state: StatDrivenCombatEncounterState,
  actorId: string,
  effect: StarlessEffect,
  selection: CombatTargetSelection,
  content?: { readonly id: string; readonly version: number },
) {
  const { actor, target, tile, combatants, error } = inspectStarlessSelection(
    state,
    STARLESS_TAGS[effect.type].eye,
    selection,
    effect,
  )
  const events: CombatResolutionEvent[] = []
  if (error || actor.id !== actorId) return { state, events }
  const actionId = content?.id ?? starlessAbilityId(STARLESS_TAGS[effect.type].eye)
  switch (effect.type) {
    case 'starless-technique-echo': {
      const latest = state.starlessCrown!.latest![target!.id]!
      const echo = latest.original
        ? scaleStarlessEcho(latest.original, effect.potencyBasisPoints, effect.costBasisPoints)
        : latest
      state = {
        ...state,
        starlessCrown: {
          ...state.starlessCrown,
          echoes: {
            ...state.starlessCrown?.echoes,
            [actor.id]: echo,
          },
        },
      }
      break
    }
    case 'starless-phantom-body': {
      const result = spawnPhantom(state, actor.id, tile!.position, effect, content?.version)
      state = result.state
      events.push(...result.events)
      break
    }
    case 'starless-soul-binding': {
      const [first, second] = combatants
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
              expiresRound: round + effect.durationRounds,
              pendingTurns: [first!, second!],
            },
          ],
        },
      }
      break
    }
    case 'starless-position-exchange': {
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
    case 'starless-cooldown-extension':
    case 'starless-timing-override': {
      const recipient = crownWardRecipient(state, effect.type, actor.id, target!.id)
      if (recipient !== target!.id)
        state = removeStarlessStatus(state, target!.id, 'karmic-reversal')
      const extra = effect.type === 'starless-cooldown-extension' ? effect.extraTurns : undefined
      const status = wardForEye[effect.type]
      state = addStatus(state, recipient, status, effect.durationTurns, undefined, extra)
      events.push(starlessStatusReceipt(actionId, actorId, recipient, status, effect.durationTurns))
      if (extra === undefined) break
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
                      resource.maximum <= Number.MAX_SAFE_INTEGER - extra
                        ? {
                            ...resource,
                            current: resource.current + extra,
                            maximum: resource.maximum + extra,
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
    case 'starless-status-reflection':
      state = addStatus(state, target!.id, 'karmic-reversal', effect.durationTurns)
      events.push(
        starlessStatusReceipt(
          actionId,
          actorId,
          target!.id,
          'karmic-reversal',
          effect.durationTurns,
        ),
      )
      break
    case 'starless-terrain-fracture': {
      const fractured = setTerrainOverlay(
        state,
        tile!.position,
        'void',
        actor.id,
        actionId,
        undefined,
        effect.durationRounds,
      )
      state = fractured.state as StatDrivenCombatEncounterState
      events.push(...fractured.events)
      break
    }
  }
  return { state, events }
}

function starlessStatusReceipt(
  actionId: string,
  sourceCombatantId: string,
  targetCombatantId: string,
  statusId: StarlessWard,
  duration: number,
): CombatResolutionEvent {
  return {
    event: 'status_applied',
    actionId,
    sourceCombatantId,
    targetCombatantId,
    statusId,
    stacks: 1,
    remainingOwnerTurnStarts: duration,
    expiryBoundary: 'owner-turn-end',
    refreshed: false,
    stacked: false,
  }
}

function spawnPhantom(
  state: StatDrivenCombatEncounterState,
  actorId: string,
  position: GridPosition,
  effect: Extract<StarlessEffect, { type: 'starless-phantom-body' }>,
  sourceVersion = PHANTOM_BODY_SOURCE_VERSION,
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
    sourceSkillVersion: sourceVersion,
    position,
    facing: getPlacement(state, actorId)!.facing,
    profile: {
      schemaVersion: 1,
      id: 'starless-phantom',
      name: 'Phantom Body',
      description: 'A replica that uses the summoner’s captured Skills and Support action.',
      flavorLine: 'Ythara casts a second shadow.',
      portraitKey: 'item.starless-eye-ythara.art.v1',
      tags: ['phantom-body', `starless-stat-basis-points.${effect.statBasisPoints}`],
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
      lifetimeTurns: effect.durationTurns,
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
  const split = addStatus(
    bound,
    actorId,
    'phantom-body',
    effect.durationTurns,
    undefined,
    effect.statBasisPoints,
  )
  const battle = split.tactical.battle
  const turn = battle.currentTurn!
  const movementMaximum = Math.max(
    turn.movementSpent,
    Math.floor((turn.movementMaximum * effect.statBasisPoints) / 10000),
  )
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
