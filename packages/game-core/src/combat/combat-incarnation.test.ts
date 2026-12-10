import type { StatDrivenCombatEncounterState } from './stat-driven-combat'
import { expect, it } from 'vitest'
import { capturedTimevault, defaultTimevaultAbility } from './combat-incarnation'
import { parseAbilityDefinition } from './combat-definition'
import {
  reconcileCombatAbilitySources,
  combatAbilityCommandContext,
} from './combat-behavior-runtime'
import { commitCombatAbilityCommand, prepareCombatAbilityCommand } from './combat-ability-command'
import { percentageDotEncounter } from './combat-percentage-dots.test-utils'
import { PV1F_COMBAT_CONTENT } from './pv1f-combat-content'
import {
  finishPv1fTurn,
  preparePv1fTurnEconomy,
  readPv1fActionEconomy,
  spendPv1fActionEconomy,
} from './pv1f-action-economy'

type State = StatDrivenCombatEncounterState
function setup(percent: number) {
  const state = percentageDotEncounter()
  const battle = state.tactical.battle
  const actor = battle.currentTurn!.combatantId
  const source = capturedTimevault(actor)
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
function command(state: State, source: ReturnType<typeof capturedTimevault>, behaviorId: string) {
  return {
    state,
    actorId: source.ownerCombatantId,
    root: { kind: 'canonical' as const, source, behaviorId },
    selection: { kind: 'self' as const },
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
