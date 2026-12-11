import { expect, it } from 'vitest'
import { itemFixture } from '../content/items-test-fixtures'
import { validateCombatEncounterState } from './actions'
import { activateCombatAbilitySources } from './combat-ability-command'
import { captureEquipmentAbilitySource } from './combat-behavior-capture'
import { source } from './combat-behavior.test-utils'
import type { AbilityBehavior } from './combat-definition'
import type { BattleEquipmentCapture } from './combat-equipment'
import { percentageDotEncounter } from './combat-percentage-dots.test-utils'
import type { RequirementNode } from './combat-requirements'
import { combatStatBonus, type CombatBonusStat } from './combat-stat-bonuses'
import { PV1F_COMBAT_CONTENT, preparePv1fTurnEconomy } from './pv1f-action-economy'

function passive(
  bonuses: readonly (readonly [CombatBonusStat, number])[],
  requirements: RequirementNode | null = null,
): AbilityBehavior {
  return {
    id: 'passive',
    activation: 'ongoing',
    mode: 'modifier',
    classification: 'utility',
    targeting: null,
    costs: [],
    cooldown: null,
    requirements,
    effects: bonuses.map(([stat, amount], index) => ({
      id: `bonus-${index}`,
      payload: { type: 'stat-bonus', stat, amount, recipient: 'actor' },
    })),
  }
}

function equipmentSources(head: AbilityBehavior, body: AbilityBehavior) {
  const capture: BattleEquipmentCapture = {
    schemaVersion: 2,
    inventoryRevision: 1,
    selectedSupport: { kind: 'basic', actionId: 'basic.recover' },
    equipment: (['head', 'body'] as const).map((position, index) => ({
      position,
      ownedStackId: `test-${position}`,
      item: itemFixture({
        id: `test.${position}`,
        equipment: { slot: position, hands: 1 },
        ability: { schemaVersion: 1, behaviors: [index === 0 ? head : body] },
      }),
    })),
  }
  return capture.equipment.map((unit) => captureEquipmentAbilitySource(capture, unit, 'actor')!)
}

it('tempers the sum of active equipment bonuses and preserves conditional and non-equipment contributions', () => {
  const gear = equipmentSources(
    passive([
      ['physical-defense', 40],
      ['mystic-power', 12],
    ]),
    passive([['physical-defense', 40]], {
      kind: 'resource-state',
      subject: 'owner',
      resource: 'hp',
      comparison: 'at-most',
      basisPoints: 5000,
    }),
  )
  const discipline = {
    ...source(),
    definition: { schemaVersion: 1 as const, behaviors: [passive([['physical-defense', 8]])] },
  }
  const base = preparePv1fTurnEconomy(percentageDotEncounter())
  const ranked = activateCombatAbilitySources(
    { ...base, arenaTemperingPolicyVersion: 1 },
    [...gear, discipline],
    PV1F_COMBAT_CONTENT,
    true,
  ).state
  const untempered = activateCombatAbilitySources(
    base,
    [...gear, discipline],
    PV1F_COMBAT_CONTENT,
    true,
  ).state
  expect(combatStatBonus(ranked, 'actor', 'physical-defense')).toBe(34 + 8)
  expect(combatStatBonus(untempered, 'actor', 'physical-defense')).toBe(40 + 8)
  expect(combatStatBonus(ranked, 'actor', 'mystic-power')).toBe(12)
  expect(combatStatBonus(ranked, 'enemy', 'physical-defense')).toBe(0)

  ranked.tactical.battle.combatants.find(({ id }) => id === 'actor')!.hp = 500
  const restored = JSON.parse(JSON.stringify(ranked)) as typeof ranked
  expect(validateCombatEncounterState(restored)).toEqual([])
  expect(combatStatBonus(restored, 'actor', 'physical-defense')).toBe(44 + 8)
  expect(restored.capturedAbilitySources).toEqual(untempered.capturedAbilitySources)
})

it('caps extreme stacked bonuses in each ranked band and uses them at startup', () => {
  const maximumBonuses: readonly (readonly [CombatBonusStat, number])[] = [
    ['movement', 2],
    ['jump', 2],
    ['physical-power', 40],
    ['mystic-power', 40],
    ['physical-defense', 64],
    ['mystic-defense', 64],
    ['evasion', 1000],
    ['initiative', 12],
  ]
  const extreme = passive(maximumBonuses.map(([stat]) => [stat, Number.MAX_SAFE_INTEGER]))
  const ranked = activateCombatAbilitySources(
    {
      ...preparePv1fTurnEconomy(percentageDotEncounter()),
      arenaTemperingPolicyVersion: 1,
      dynamicInitiativePolicyVersion: 1,
    },
    equipmentSources(extreme, extreme),
    PV1F_COMBAT_CONTENT,
    true,
  ).state

  for (const [stat, maximum] of maximumBonuses)
    expect(combatStatBonus(ranked, 'actor', stat)).toBe(maximum)
  expect(ranked.tactical.battle.currentTurn?.movementBonusAtTurnStart).toBe(2)
  expect(ranked.tactical.battle.activeInitiativeModifiers).toContainEqual({
    combatantId: 'actor',
    amount: 12,
  })
})
