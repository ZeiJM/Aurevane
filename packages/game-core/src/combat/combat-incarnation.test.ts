import type { StatDrivenCombatEncounterState } from './stat-driven-combat'
import { expect, it } from 'vitest'
import {
  activeInvokedTechnique,
  capturedTimevault,
  defaultTimevaultAbility,
} from './combat-incarnation'
import {
  captureIncarnation,
  defaultIncarnationAbility,
  IMPLEMENTED_INCARNATIONS,
  parseIncarnationAbility,
} from './combat-incarnation-definitions'
import {
  invokedHorizonAllows,
  invokedInterposeBlocks,
  hasInvokedEffect,
  projectInvokedChambers,
  readInvokedResourceCeiling,
  settleInvokedLoss,
} from './combat-invoked-effects'
import {
  claimInvokedSword,
  invokedSovereignDamage,
  invokedSwordObjectives,
} from './combat-invoked-sovereignty'
import { combatPlacementTiles, getLivingOccupantId } from './board'
import { executePv1fMovement } from './pv1f-action-economy'
import { applyCommittedAbsorbRecovery } from './combat-absorb-recovery'
import { applyCurrentPoisonState, currentPoisonEndTurnDamage } from './combat-dots'
import {
  executeCombatAction,
  type CombatTargetSelection,
  type CombatActionDefinition,
} from './actions'
import {
  createCombatActionProvenance,
  createCombatEffectInstanceProvenance,
} from './combat-kernel-types'
import { parseAbilityDefinition, type AbilityDefinition } from './combat-definition'
import {
  parseAuthoredIncarnationPresentation,
  type AuthoredIncarnationPresentation,
} from '../content/incarnation-roster'
import {
  reconcileCombatAbilitySources,
  combatAbilityCommandContext,
} from './combat-behavior-runtime'
import { commitCombatAbilityCommand, prepareCombatAbilityCommand } from './combat-ability-command'
import { percentageDotEncounter } from './combat-percentage-dots.test-utils'
import { PV1F_COMBAT_CONTENT, PV1F_GUARDED_STATUS } from './pv1f-combat-content'
import {
  finishPv1fTurn,
  preparePv1fTurnEconomy,
  readPv1fActionEconomy,
  spendPv1fActionEconomy,
} from './pv1f-action-economy'

type State = StatDrivenCombatEncounterState
function setup(
  percent: number,
  identity: (typeof IMPLEMENTED_INCARNATIONS)[number] = 'timevault',
  definition?: AbilityDefinition,
  presentation?: AuthoredIncarnationPresentation,
) {
  const state = percentageDotEncounter()
  const battle = state.tactical.battle
  const actor = battle.currentTurn!.combatantId
  const source = captureIncarnation(identity, actor, 1, definition, presentation)
  return {
    actor,
    source,
    state: preparePv1fTurnEconomy(
      reconcileCombatAbilitySources(
        {
          ...state,
          tactical: {
            ...state.tactical,
            battle: {
              ...battle,
              combatants: battle.combatants.map((unit) =>
                unit.id === actor
                  ? { ...unit, hp: Math.floor((unit.maxHp * percent) / 100) }
                  : unit,
              ),
            },
          },
        },
        [source],
      ) as State,
    ),
  }
}
function command(
  state: State,
  source: ReturnType<typeof capturedTimevault>,
  behaviorId: string,
  selection: CombatTargetSelection = { kind: 'self' },
) {
  return {
    state,
    actorId: source.ownerCombatantId,
    root: { kind: 'canonical' as const, source, behaviorId },
    selection,
    content: PV1F_COMBAT_CONTENT,
    context: combatAbilityCommandContext(state, source),
  }
}
function nextOwnerTurn(state: State, owner: string): State {
  for (let step = 0; step < state.tactical.battle.combatants.length; step++) {
    const turn = state.tactical.battle.currentTurn!
    const facing = state.tactical.placements.find(
      (unit) => unit.combatantId === turn.combatantId,
    )!.facing
    state = finishPv1fTurn(state, facing).state
    if (state.tactical.battle.currentTurn?.combatantId === owner) return state
  }
  throw new Error('Owner turn did not resume.')
}

it('reserves Invoked tags for the captured Incarnation and requires HP strictly below 90%', () => {
  expect(() => parseAbilityDefinition(defaultTimevaultAbility())).toThrow(/exclusive-tag-source/)
  const { state, source } = setup(90)
  expect(state.incarnations).toBeUndefined()
  expect(
    prepareCombatAbilityCommand(command(state, source, 'ascension')).evaluation.issues,
  ).toContainEqual(expect.objectContaining({ message: expect.stringContaining('below 90%') }))
})

const enemy = { kind: 'unit', combatantId: 'enemy' } as const
const unit = (state: State, id: string) =>
  state.tactical.battle.combatants.find((row) => row.id === id)!

it('parses all eight canonical Incarnations and rejects their packets on ordinary sources', () => {
  expect(IMPLEMENTED_INCARNATIONS).toHaveLength(8)
  for (const identity of IMPLEMENTED_INCARNATIONS) {
    const definition = defaultIncarnationAbility(identity)
    expect(parseIncarnationAbility(definition, `incarnation.${identity}`)).toEqual(definition)
    expect(() => parseAbilityDefinition(definition)).toThrow(/exclusive-tag-source/)
  }
})

it('pins approved authored art and sound in the battle receipt with the Soul State palette enforced', () => {
  expect(() =>
    parseAuthoredIncarnationPresentation({ artwork: { ascension: 'borrowed-time' } }, 'timevault'),
  ).toThrow(/registered/)
  const presentation = {
    name: 'Timekeeper',
    lore: 'A careful keeper of used and unused time.',
    artwork: { ascension: 'unending-world' },
    sounds: { ascension: 'lifestream' },
  }
  const { state, source } = setup(85, 'timevault', undefined, presentation)
  const restored = JSON.parse(JSON.stringify(state)) as State
  expect(restored.capturedAbilitySources?.[0]?.incarnationPresentation).toEqual(presentation)
  const active = commitCombatAbilityCommand(command(restored, source, 'ascension'))
  expect(active.events).toContainEqual(
    expect.objectContaining({
      event: 'combat_action_used',
      incarnationContentVersion: 1,
      incarnationArtworkId: 'unending-world',
      incarnationSoundId: 'lifestream',
    }),
  )
})

it('settles independent hostile chamber boundaries and MP-to-HP conversion', () => {
  const fourfold = setup(82, 'fourfold-soul')
  const active = commitCombatAbilityCommand(command(fourfold.state, fourfold.source, 'ascension'))
    .state as State
  const actor = unit(active, fourfold.actor)
  expect(projectInvokedChambers(active, actor)?.hp?.chambers).toBe(4)
  expect(settleInvokedLoss(active, actor, 'hp', 520, 'enemy').unit.hp).toBe(750)
  expect(settleInvokedLoss(active, { ...actor, hp: 750 }, 'hp', 5, 'enemy').unit.hp).toBe(500)
  expect(settleInvokedLoss(active, actor, 'mp', 1, 'enemy').unit.mp).toBe(15)
  const life = setup(85, 'forsaken-boundary')
  const live = commitCombatAbilityCommand(command(life.state, life.source, 'ascension'))
    .state as State
  const rescued = settleInvokedLoss(live, unit(live, life.actor), 'hp', 0, 'enemy')
  expect(rescued.unit).toMatchObject({ hp: 20, mp: 0 })
  expect(settleInvokedLoss(rescued.state, rescued.unit, 'hp', 0, 'enemy').unit.hp).toBe(0)
})

it('locks Fractured Mortality recovery to the separate HP and MP chambers', () => {
  const { state, source, actor } = setup(85, 'fourfold-soul')
  const reversed = commitCombatAbilityCommand(command(state, source, 'soul-reversal'))
    .state as State
  const live = commitCombatAbilityCommand(
    command(nextOwnerTurn(reversed, actor), source, 'severence', enemy),
  ).state as State
  const target = unit(live, 'enemy')
  const hit = settleInvokedLoss(live, target, 'hp', 249, actor)
  expect(readInvokedResourceCeiling(hit.state, hit.unit, 'hp')).toBe(250)
  expect(readInvokedResourceCeiling(hit.state, hit.unit, 'mp')).toBe(20)
  const absorb = PV1F_COMBAT_CONTENT.statuses.find((row) => row.id === 'absorb-hp')!
  const wounded = {
    ...hit.state,
    tactical: {
      ...hit.state.tactical,
      battle: {
        ...hit.state.tactical.battle,
        combatants: hit.state.tactical.battle.combatants.map((row) =>
          row.id === 'enemy' ? hit.unit : row,
        ),
      },
    },
    statusState: hit.state.statusState.map((row) =>
      row.combatantId === 'enemy'
        ? {
            ...row,
            statuses: [
              ...row.statuses,
              {
                statusId: absorb.id,
                statusVersion: absorb.version,
                sourceCombatantId: 'enemy',
                stacks: 1,
                remainingOwnerTurnStarts: 2,
              },
            ],
          }
        : row,
    ),
  }
  const recovered = applyCommittedAbsorbRecovery(
    wounded,
    [
      {
        event: 'damage_applied',
        actionId: 'test.hit',
        sourceCombatantId: actor,
        targetCombatantId: 'enemy',
        amount: 751,
        hpBefore: 1000,
        hpAfter: 249,
      },
    ],
    PV1F_COMBAT_CONTENT,
    { sourceCombatantId: actor, actionId: 'test.hit' },
  )
  expect(recovered.state.tactical.battle.combatants.find((row) => row.id === 'enemy')?.hp).toBe(250)
})

it('Dispels the ordinary application alongside a Steady State protected Crown application', () => {
  const { state, source, actor } = setup(85, 'fourfold-soul')
  const active = commitCombatAbilityCommand(command(state, source, 'ascension')).state as State
  const provenance = createCombatEffectInstanceProvenance({
    action: createCombatActionProvenance({
      rulesetVersion: 1,
      sourceKind: 'starless-crown',
      actionDefinitionId: 'starless-crown.serakiel',
      actionVersion: 1,
      sourceCombatantId: actor,
      controllerCombatantId: actor,
      triggerChainId: 'integration.dispel',
    }),
    targetCombatantId: actor,
    effectOrdinal: 0,
    createdRound: 1,
    createdTurn: 1,
  })
  const mixed: State = {
    ...active,
    statusState: active.statusState.map((row) =>
      row.combatantId !== actor
        ? row
        : {
            ...row,
            statuses: [
              ...row.statuses,
              {
                statusId: PV1F_GUARDED_STATUS.id,
                statusVersion: PV1F_GUARDED_STATUS.version,
                remainingOwnerTurnStarts: 3,
                sourceCombatantId: actor,
                stacks: 2,
                applicationModifiers: [
                  { stacks: 1, sourceCombatantId: actor, provenance },
                  { stacks: 1, sourceCombatantId: actor },
                ],
              },
            ],
          },
    ),
  }
  const dispel: CombatActionDefinition = {
    id: 'test.dispel',
    version: 1,
    sourceType: 'scenario',
    tags: [],
    target: source.definition.behaviors.find((row) => row.id === 'ascension')!.targeting!,
    cost: { spendsAction: false, mp: 0 },
    requirements: [],
    effects: [{ type: 'remove-status', recipient: 'actor', statusIds: ['guarded'] }],
  }
  const settled = executeCombatAction(mixed, dispel, { kind: 'self' }, PV1F_COMBAT_CONTENT)
  expect(
    settled.state.statusState.find((row) => row.combatantId === actor)?.statuses,
  ).toContainEqual(expect.objectContaining({ statusId: 'guarded', stacks: 1, provenance }))
})

it('applies Interpose on a real hit and rotates Split Moment with one shared cooldown', () => {
  const { state, source, actor } = setup(85, 'the-interstice')
  const control = commitCombatAbilityCommand(command(state, source, 'ascension', enemy))
  expect(control.events).toContainEqual(
    expect.objectContaining({ event: 'combat_accuracy_resolved', hit: true }),
  )
  expect(invokedInterposeBlocks(control.state, 'enemy')).toBe(true)
  const reversed = commitCombatAbilityCommand(command(state, source, 'soul-reversal'))
    .state as State
  const heaven = nextOwnerTurn(reversed, actor)
  const cast = commitCombatAbilityCommand(command(heaven, source, 'severence', enemy))
    .state as State
  const earth = nextOwnerTurn(cast, actor)
  expect(earth.incarnations?.[actor]?.splitMoment).toBe('severence-earth')
  expect(
    prepareCombatAbilityCommand(command(earth, source, 'severence-earth', enemy)).evaluation.issues,
  ).toContainEqual(expect.objectContaining({ code: 'cooldown-active' }))
})

it('claims the selected enemy’s Sovereign Swords through occupied objectives', () => {
  const { state, source, actor } = setup(85, 'sovereign-trial')
  let live = commitCombatAbilityCommand(command(state, source, 'ascension', enemy)).state as State
  const swords = invokedSwordObjectives(live)
  expect(swords).toHaveLength(3)
  expect(invokedSovereignDamage(live, 'enemy', 100)).toBe(100)
  live = nextOwnerTurn(live, actor)
  live = {
    ...live,
    tactical: {
      ...live.tactical,
      placements: live.tactical.placements.map((row) =>
        row.combatantId === actor ? { ...row, position: swords[0]!.position } : row,
      ),
    },
  }
  live = claimInvokedSword(live, actor).state as State
  expect(readPv1fActionEconomy(live)?.current).toBe(70)
  expect(invokedSovereignDamage(live, 'enemy', 100)).toBe(70)
  expect(invokedSovereignDamage(live, 'other', 100)).toBe(100)
  const poisoned = applyCurrentPoisonState(
    live,
    'enemy',
    actor,
    'test.invoked-poison',
    true,
    undefined,
    3,
    { capturedDamage: 100, profile: { kind: 'attack-percentage', basisPoints: 2000 } },
  ) as State
  const ended = finishPv1fTurn(poisoned, 'west')
  expect(ended.events).toContainEqual(
    expect.objectContaining({
      event: 'damage_applied',
      statusId: 'poison',
      sourceCombatantId: 'enemy',
      targetCombatantId: actor,
      amount: Math.floor(currentPoisonEndTurnDamage(poisoned, actor) * 0.7),
    }),
  )
})

it('uses three successful 50 AP strikes to execute only the judged opponent', () => {
  const { state, source, actor } = setup(85, 'sovereign-trial')
  let live = commitCombatAbilityCommand(command(state, source, 'soul-reversal')).state as State
  live = commitCombatAbilityCommand(command(nextOwnerTurn(live, actor), source, 'severence'))
    .state as State
  live = nextOwnerTurn(live, actor)
  for (let strike = 1; strike <= 3; strike++) {
    const resolution = commitCombatAbilityCommand(command(live, source, 'severence-strike', enemy))
    live = resolution.state as State
    expect(readPv1fActionEconomy(live)?.current).toBe(50)
    expect(
      live.invokedEffects?.enemy?.filter((row) => row.payload.type === 'invoked-judgement'),
    ).toHaveLength(strike)
    if (strike < 3) live = nextOwnerTurn(nextOwnerTurn(live, actor), actor)
  }
  expect(unit(live, 'enemy').hp).toBe(0)
  expect(unit(live, 'other').hp).toBe(1000)
  expect(live.tactical.battle.lifecycle).toBe('active')
})

it('selects and rotates a captured Discipline Skill without a repeat after reconnect', () => {
  const { state, source, actor } = setup(85, 'the-unwritten')
  const granted = (name: string): ReturnType<typeof capturedTimevault> => ({
    schemaVersion: 1,
    sourceInstanceId: `grant.${name}`,
    ownerCombatantId: actor,
    abilityId: `skill.${name}`,
    sourceKind: 'discipline-skill',
    sourceDisciplineId: 'vanguard',
    contentVersion: 1,
    tags: [],
    definition: {
      schemaVersion: 1,
      behaviors: [
        {
          id: 'cast',
          activation: 'manual',
          mode: 'action',
          classification: 'utility',
          costs: [
            { resource: 'ap', amount: 28 },
            { resource: 'mp', amount: 4 },
          ],
          cooldown: { key: `grant.${name}`, ownerTurns: 2 },
          requirements: null,
          targeting: source.definition.behaviors.find((row) => row.id === 'ascension')!.targeting,
          effects: [
            {
              id: 'heal',
              timing: 'instant',
              payload: { type: 'healing', recipient: 'actor', amount: 1 },
            },
          ],
        },
      ],
    },
  })
  const incarnation = {
    ...source,
    invocationPool: { ascension: [granted('first'), granted('second')], severence: [] },
  }
  const snapshot = reconcileCombatAbilitySources({ ...state, capturedAbilitySources: [] }, [
    incarnation,
  ]) as State
  const live = commitCombatAbilityCommand(command(snapshot, incarnation, 'ascension'))
    .state as State
  const first = activeInvokedTechnique(live, actor)
  expect(first?.sourceKind).toBe('discipline-skill')
  expect(activeInvokedTechnique(JSON.parse(JSON.stringify(live)) as State, actor)).toEqual(first)
  const rotated = nextOwnerTurn(live, actor)
  const second = activeInvokedTechnique(rotated, actor)!
  expect(second.abilityId).not.toBe(first?.abilityId)
  const action = commitCombatAbilityCommand(command(rotated, second, 'cast')).state as State
  expect(readPv1fActionEconomy(action)?.current).toBe(72)
  expect(unit(action, actor).mp).toBe(16)
})

it('uses one Titan combatant across four tiles and allows Hollow to wrap into a legal destination', () => {
  const { state, source, actor } = setup(85, 'anima')
  const titan = commitCombatAbilityCommand(command(state, source, 'ascension')).state as State
  expect(unit(titan, actor)).toMatchObject({ maxHp: 2000, hp: 1700, maxMp: 10, mp: 10 })
  const placement = titan.tactical.placements.find((row) => row.combatantId === actor)!
  expect(combatPlacementTiles(placement)).toHaveLength(4)
  for (const tile of combatPlacementTiles(placement))
    expect(getLivingOccupantId(titan.tactical, tile)).toBe(actor)
  const reversed = commitCombatAbilityCommand(command(state, source, 'soul-reversal'))
    .state as State
  const transformed = commitCombatAbilityCommand(
    command(nextOwnerTurn(reversed, actor), source, 'severence'),
  ).state as State
  const hollow = nextOwnerTurn(transformed, actor)
  const moved = executePv1fMovement(hollow, [
    { x: 1, y: 1 },
    { x: 0, y: 1 },
    { x: 4, y: 1 },
  ]).state
  expect(moved.tactical.placements.find((row) => row.combatantId === actor)?.position).toEqual({
    x: 4,
    y: 1,
  })
})

it('pushes a Titan through its own former tile and stops at a blocker in its trailing square', () => {
  const { state, actor } = setup(85, 'anima')
  const positions = {
    actor: { x: 0, y: 0 },
    enemy: { x: 1, y: 0 },
    other: { x: 4, y: 1 },
    ally: { x: 0, y: 2 },
  }
  const ready = {
    ...state,
    tactical: {
      ...state.tactical,
      placements: state.tactical.placements.map((row) => ({
        ...row,
        position: positions[row.combatantId as keyof typeof positions],
        ...(row.combatantId === 'enemy' ? { footprint: 2 as const } : {}),
      })),
    },
  }
  const action: CombatActionDefinition = {
    id: 'test.titan-push',
    version: 1,
    sourceType: 'test',
    tags: [],
    target: {
      kind: 'unit',
      teamPolicy: 'enemy',
      shape: { kind: 'single' },
      friendlyFire: 'enemies-only',
      minimumRange: 1,
      maximumRange: 2,
      requiresLineOfSight: false,
      maximumElevationDifference: null,
    },
    cost: { spendsAction: false, mp: 0 },
    requirements: [],
    effects: [{ type: 'displace', direction: 'push', distance: 2, recipient: 'primary-unit' }],
  }
  const result = executeCombatAction(ready, action, enemy, PV1F_COMBAT_CONTENT)
  expect(result.events).toContainEqual(
    expect.objectContaining({
      event: 'combatant_displaced',
      sourceCombatantId: actor,
      combatantId: 'enemy',
      to: { x: 2, y: 0 },
    }),
  )
  expect(
    result.state.tactical.placements.find((row) => row.combatantId === 'enemy')?.position,
  ).toEqual({ x: 2, y: 0 })
})

it('expires all Titan Form abilities together after an authored nine-tile transformation', () => {
  const definition = defaultIncarnationAbility('anima')
  const { state, source, actor } = setup(85, 'anima', {
    ...definition,
    behaviors: definition.behaviors.map((behavior) => ({
      ...behavior,
      effects: behavior.effects.map((effect) =>
        effect.payload.type === 'invoked-resize'
          ? { ...effect, payload: { ...effect.payload, durationTurns: 1, footprintWidth: 3 } }
          : effect,
      ),
    })),
  })
  const ready = {
    ...state,
    tactical: {
      ...state.tactical,
      placements: state.tactical.placements.map((row, index) =>
        row.combatantId === actor ? row : { ...row, position: { x: 4, y: index - 1 } },
      ),
    },
  }
  const transformed = commitCombatAbilityCommand(command(ready, source, 'ascension')).state as State
  expect(transformed.tactical.placements.find((row) => row.combatantId === actor)?.footprint).toBe(
    3,
  )
  expect(hasInvokedEffect(transformed, actor, 'invoked-maximum-jump')).toBe(true)
  expect(hasInvokedEffect(transformed, actor, 'invoked-ignore-line-of-sight')).toBe(true)
  const expired = nextOwnerTurn(nextOwnerTurn(transformed, actor), actor)
  expect(
    expired.tactical.placements.find((row) => row.combatantId === actor)?.footprint,
  ).toBeUndefined()
  expect(unit(expired, actor).maxHp).toBe(1000)
  expect(expired.invokedEffects?.[actor]).toEqual([])
})

it('keeps Deathless, Absolute Demise and Steady State on Final Testament’s controlling clock', () => {
  const definition = defaultIncarnationAbility('forsaken-boundary')
  const { state, source, actor } = setup(85, 'forsaken-boundary', {
    ...definition,
    behaviors: definition.behaviors.map((behavior) => ({
      ...behavior,
      effects: behavior.effects.map((effect) =>
        effect.payload.type === 'invoked-steady-state'
          ? { ...effect, payload: { ...effect.payload, durationTurns: 99 } }
          : effect,
      ),
    })),
  })
  const reversed = commitCombatAbilityCommand(command(state, source, 'soul-reversal'))
    .state as State
  const active = commitCombatAbilityCommand(
    command(nextOwnerTurn(reversed, actor), source, 'severence'),
  ).state as State
  expect(active.invokedEffects?.[actor]?.map((row) => row.remainingTurns)).toEqual([3, 3, 3])
  const finalTurn = nextOwnerTurn(nextOwnerTurn(nextOwnerTurn(active, actor), actor), actor)
  expect(unit(finalTurn, actor).hp).toBeGreaterThan(0)
  const expired = finishPv1fTurn(finalTurn, 'west').state
  expect(unit(expired, actor).hp).toBe(0)
  expect(unit(expired, 'ally').hp).toBe(1000)
  expect(expired.tactical.battle.lifecycle).toBe('active')
})

it('changes Discipline target domains when a vertical Horizon is inverted', () => {
  const { state, source, actor } = setup(85, 'endless-horizon')
  const same = commitCombatAbilityCommand(command(state, source, 'ascension-vertical'))
    .state as State
  expect(invokedHorizonAllows(same, actor, 'enemy')).toBe(true)
  expect(invokedHorizonAllows(same, actor, 'other')).toBe(false)
  const reversed = commitCombatAbilityCommand(command(state, source, 'soul-reversal'))
    .state as State
  const opposite = commitCombatAbilityCommand(
    command(nextOwnerTurn(reversed, actor), source, 'severence-vertical'),
  ).state as State
  expect(invokedHorizonAllows(opposite, actor, 'enemy')).toBe(false)
  expect(invokedHorizonAllows(opposite, actor, 'other')).toBe(true)
  expect(invokedHorizonAllows(opposite, actor, actor)).toBe(true)
})

it('commits Ascension and banks base AP without recycling the 40 AP after spending more than 100', () => {
  const { state, source, actor } = setup(85)
  let active = commitCombatAbilityCommand(command(state, source, 'ascension')).state as State
  expect(readPv1fActionEconomy(active)?.current).toBe(0)
  expect(active.incarnations?.[actor]).toMatchObject({
    soulState: 'ascension',
    steadyStateTurns: 99,
    committed: true,
  })
  active = nextOwnerTurn(active, actor)
  expect(readPv1fActionEconomy(active)?.current).toBe(100)
  expect(
    prepareCombatAbilityCommand(command(active, source, 'soul-reversal')).evaluation.legal,
  ).toBe(false)
  active = nextOwnerTurn(spendPv1fActionEconomy(active, 50), actor)
  expect(readPv1fActionEconomy(active)).toMatchObject({ current: 140, maximum: 140 })
  active = spendPv1fActionEconomy(spendPv1fActionEconomy(active, 80), 21)
  active = nextOwnerTurn(active, actor)
  expect(readPv1fActionEconomy(active)?.current).toBe(100)
})

it('charges reversal and activation separately, refreshes exactly to 180, and restores 100 only after one debt turn', () => {
  const { state, source, actor } = setup(85)
  let active = commitCombatAbilityCommand(command(state, source, 'soul-reversal')).state as State
  expect(readPv1fActionEconomy(active)?.current).toBe(90)
  expect(active.incarnations?.[actor]).toMatchObject({
    soulState: 'severence',
    steadyStateTurns: 0,
    committed: true,
  })
  expect(
    prepareCombatAbilityCommand(command(active, source, 'severence')).evaluation.issues,
  ).toContainEqual(expect.objectContaining({ message: expect.stringContaining('next turn') }))
  active = nextOwnerTurn(active, actor)
  active = commitCombatAbilityCommand(command(active, source, 'severence')).state as State
  expect(readPv1fActionEconomy(active)?.current).toBe(180)
  expect(active.incarnations?.[actor]?.debt?.activeOnTurn).toBeUndefined()
  active = nextOwnerTurn(JSON.parse(JSON.stringify(active)) as State, actor)
  expect(readPv1fActionEconomy(active)?.current).toBe(20)
  expect(active.incarnations?.[actor]?.debt?.activeOnTurn).toBe(active.tactical.battle.turnNumber)
  expect(preparePv1fTurnEconomy(active)).toEqual(active)
  active = nextOwnerTurn(active, actor)
  expect(active.incarnations?.[actor]?.debt).toBeUndefined()
  expect(readPv1fActionEconomy(active)?.current).toBe(100)
})
