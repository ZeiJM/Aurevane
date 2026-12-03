import { describe, expect, it } from 'vitest'
import { executeCombatAction, type CombatTargetSelection } from '../combat/actions'
import {
  commitCombatAbilityCommand,
  prepareCombatAbilityCommand,
} from '../combat/combat-ability-command'
import {
  capturedMatureSkillAbilitySource,
  capturedResonanceAbilitySource,
} from '../combat/combat-action-source'
import {
  primeCombatControlledAbility,
  reconcileCombatAbilitySources,
} from '../combat/combat-behavior-runtime'
import { source as fixtureSource } from '../combat/combat-behavior.test-utils'
import {
  identityBaseline,
  identityCommand,
  identitySource,
  identityState,
  seedWitness,
} from '../combat/essence-resonance-identity.test-utils'
import { finishPv1fTurn } from '../combat/pv1f-action-economy'
import { currentBarrierAmount } from '../combat/combat-barrier'
import { captureCombatAbilitySource } from '../combat/combat-behavior-capture'
import { activateCombatAbility, evaluateCombatAbility } from '../combat/combat-behavior-runtime'
import {
  createCombatActionProvenance,
  createCombatTriggerGuard,
} from '../combat/combat-kernel-types'
import { percentageDotEncounter } from '../combat/combat-percentage-dots.test-utils'
import { preparePv1fTurnEconomy } from '../combat/pv1f-action-economy'
import { PV1F_COMBAT_CONTENT } from '../combat/pv1f-combat-content'
import { DISCIPLINE_ATLAS } from '../character/discipline-atlas'
import { validateAbilityDefinition } from '../combat/combat-definition'
import type { CombatEffectTimingPolicy } from '../combat/combat-effect-timing'
import { validateMatureSkillDefinition } from '../combat/mature-skills'
import { parseNoncombatContentDefinition } from './authored-content'
import { validateEssenceDefinition } from '../combat/essence'
import { validateResonanceDefinitionV2 } from '../combat/resonance-v2'
import { DISCIPLINE_EXPANSION, EXPANSION_PAIRED_RESONANCES } from './discipline-expansion'

describe('Discipline expansion', () => {
  it('defines twelve distinct Disciplines with eight correctly linked Skills each', () => {
    expect(DISCIPLINE_EXPANSION).toHaveLength(12)
    const catalogueIds = new Set(DISCIPLINE_ATLAS.map(({ id }) => id))
    for (const { discipline, skills } of DISCIPLINE_EXPANSION) {
      expect(catalogueIds.has(discipline.id)).toBe(false)
      catalogueIds.add(discipline.id)
      expect(parseNoncombatContentDefinition('discipline', discipline)).toEqual(discipline)
      const unlock = discipline.unlock
      expect(unlock.kind).toBe('mastery')
      if (unlock.kind === 'mastery')
        expect(DISCIPLINE_ATLAS.find(({ id }) => id === unlock.disciplineId)?.publication).toBe(
          'published',
        )
      expect(skills).toHaveLength(8)
      expect(discipline.linkedSkills).toEqual(skills.map(({ id }) => id))
      expect(discipline.skillStages?.map(({ minimumStage }) => minimumStage)).toEqual([
        1, 1, 1, 1, 2, 2, 3, 3,
      ])
      for (const skill of skills) {
        expect(catalogueIds.has(skill.id)).toBe(false)
        catalogueIds.add(skill.id)
        expect(skill.sourceDisciplineId).toBe(discipline.id)
        expect(skill.unlockRequirement).toEqual({
          kind: 'discipline-mastery',
          minimumStage: discipline.skillStages?.find(({ skillId }) => skillId === skill.id)
            ?.minimumStage,
        })
      }
    }
  })

  it.each(
    DISCIPLINE_EXPANSION.flatMap(({ skills }) => skills.map((skill) => [skill.id, skill] as const)),
  )('%s passes the current combat validators', (_id, skill) => {
    expect(validateAbilityDefinition(skill.ability)).toEqual([])
    expect(validateMatureSkillDefinition(skill)).toEqual([])
  })

  it('caps Ivoryweaver damage power and binds payoffs to existing cross-element setup', () => {
    const ivoryweaver = DISCIPLINE_EXPANSION.find(
      ({ discipline }) => discipline.id === 'ivoryweaver',
    )!
    const elements = ivoryweaver.skills.map((skill) => {
      const damage = skill.ability!.behaviors[0]!.effects[0]!.payload
      if (damage.type !== 'damage') throw new Error('Expected an elemental hit.')
      expect(damage.amount).toBeLessThanOrEqual(8)
      return damage.element
    })
    expect(new Set(elements)).toEqual(new Set(['water', 'wind', 'earth', 'fire', 'ice', 'storm']))
    for (const [id, statusId] of Object.entries({
      'fire-form': 'frozen',
      'ice-form': 'wet',
      earthburst: 'range-down',
      'gale-spiral': 'conductive',
    })) {
      const skill = ivoryweaver.skills.find((candidate) => candidate.id === `ivoryweaver.${id}`)!
      expect(skill.ability!.behaviors[0]!.requirements).toEqual({
        kind: 'status-presence',
        subject: 'selected',
        statusId,
        present: true,
      })
    }
  })
})

function expansionAction(
  disciplineId: string,
  name: string,
  modes: CombatEffectTimingPolicy['modes'] = {
    'range-down': 'instant',
    'barrier-change': 'instant',
    push: 'instant',
  },
) {
  const skill = DISCIPLINE_EXPANSION.find(
    ({ discipline }) => discipline.id === disciplineId,
  )!.skills.find(({ id }) => id === `${disciplineId}.${name}`)!
  const id = skill.id
  const state = preparePv1fTurnEconomy({
    ...percentageDotEncounter(),
    elementalDamagePolicyVersion: 2,
    modularSkillPolicyVersion: 1,
    displacementOriginPolicyVersion: 1,
    rangeModifierPolicyVersion: 1,
    effectTimingPolicy: { version: 1, modes, tagAuthority: 'global' },
  })
  return {
    state,
    actorId: 'actor',
    source: captureCombatAbilitySource({
      schemaVersion: 1,
      sourceInstanceId: id,
      ownerCombatantId: 'actor',
      abilityId: id,
      contentVersion: 1,
      sourceKind: 'discipline-skill',
      sourceDisciplineId: skill.sourceDisciplineId,
      tags: skill.tags,
      definition: skill.ability!,
    }),
    selection: { kind: 'unit', combatantId: 'enemy' } as const,
    content: PV1F_COMBAT_CONTENT,
    context: {
      provenance: createCombatActionProvenance({
        rulesetVersion: 1,
        sourceKind: 'discipline-skill',
        actionDefinitionId: id,
        actionVersion: 1,
        sourceCombatantId: 'actor',
        controllerCombatantId: 'actor',
        triggerChainId: id,
      }),
      triggerGuard: createCombatTriggerGuard({ triggerChainId: id }),
    },
  }
}

it('settles typed Wind and Earth through the canonical action path', () => {
  const wind = activateCombatAbility(expansionAction('ivoryweaver', 'wind-form'))
  expect(wind.events).toContainEqual(
    expect.objectContaining({ event: 'damage_applied', element: 'wind' }),
  )
  expect(
    wind.state.statusState.find(({ combatantId }) => combatantId === 'enemy')?.statuses,
  ).toContainEqual(expect.objectContaining({ statusId: 'range-down', rangeTiles: 1 }))
  const earth = activateCombatAbility(expansionAction('ivoryweaver', 'earth-form'))
  expect(earth.events).toContainEqual(
    expect.objectContaining({ event: 'damage_applied', element: 'earth' }),
  )
  expect(currentBarrierAmount(earth.state, 'actor')).toBe(30)
  expect(currentBarrierAmount(earth.state, 'enemy')).toBe(0)
})

it('requires live Wind setup to make Earthburst legal', () => {
  const earth = expansionAction('ivoryweaver', 'earthburst')
  expect(evaluateCombatAbility(earth).legal).toBe(false)
  const wind = activateCombatAbility(expansionAction('ivoryweaver', 'wind-form'))
  const setupState = { ...earth.state, statusState: wind.state.statusState }
  expect(evaluateCombatAbility({ ...earth, state: setupState }).legal).toBe(true)
  const result = activateCombatAbility({ ...earth, state: setupState })
  expect(result.events).toContainEqual(
    expect.objectContaining({ event: 'damage_applied', element: 'earth' }),
  )
  expect(currentBarrierAmount(result.state, 'actor')).toBe(30)
})

it('queues the Wind and Earth riders under default global timing', () => {
  const wind = activateCombatAbility(expansionAction('ivoryweaver', 'wind-form', {}))
  expect(wind.state.pendingEffects).toContainEqual(
    expect.objectContaining({
      timingMode: 'delayed',
      recipientIds: ['enemy'],
      effect: expect.objectContaining({ statusId: 'range-down' }),
    }),
  )
  const earth = activateCombatAbility(expansionAction('ivoryweaver', 'earth-form', {}))
  expect(earth.state.pendingEffects).toContainEqual(
    expect.objectContaining({
      recipientIds: ['actor'],
      effect: expect.objectContaining({ type: 'barrier-change', amount: 3 }),
    }),
  )
})

it('uses the Sablevein Absorb ward to recover part of a surviving hostile hit', () => {
  const input = expansionAction('sablevein', 'profane-vessel', { 'absorb-hp': 'instant' })
  const ward = activateCombatAbility({ ...input, selection: { kind: 'self' } })
  const warded = ward.state as typeof input.state
  expect(
    warded.statusState.find(({ combatantId }) => combatantId === 'actor')?.statuses,
  ).toContainEqual(expect.objectContaining({ statusId: 'absorb-hp' }))
  const next = finishPv1fTurn(warded, 'west').state
  const hit = executeCombatAction(
    next,
    {
      id: 'test.absorb-hit',
      version: 1,
      sourceType: 'scenario',
      tags: ['attack'],
      target: {
        kind: 'unit',
        teamPolicy: 'enemy',
        shape: { kind: 'single' },
        minimumRange: 1,
        maximumRange: 1,
        requiresLineOfSight: false,
        maximumElevationDifference: null,
        friendlyFire: 'enemies-only',
      },
      cost: { spendsAction: false, mp: 0 },
      requirements: [],
      effects: [{ type: 'damage', recipient: 'primary-unit', amount: 100 }],
    },
    { kind: 'unit', combatantId: 'actor' },
    PV1F_COMBAT_CONTENT,
  )
  expect(hit.events).toContainEqual(
    expect.objectContaining({
      event: 'healing_applied',
      actionId: 'status.absorb-hp.current.v1',
      amount: 14,
      targetCombatantId: 'actor',
    }),
  )
})

it('validates every expansion Essence and offers a distinct cross-expansion pairing to all twelve', () => {
  for (const { essence, resonance } of DISCIPLINE_EXPANSION) {
    expect(validateEssenceDefinition(essence)).toEqual([])
    expect(validateResonanceDefinitionV2(resonance)).toEqual([])
  }
  const pairs = EXPANSION_PAIRED_RESONANCES
  const expected = DISCIPLINE_EXPANSION.map(({ discipline }) => discipline.id).sort()
  expect(pairs.flatMap(({ disciplinePair }) => disciplinePair).sort()).toEqual(expected)
  expect(new Set(pairs.map(({ id }) => id)).size).toBe(pairs.length)
  for (const pairing of pairs) {
    expect(validateAbilityDefinition(pairing.ability), pairing.id).toEqual([])
    expect(validateResonanceDefinitionV2(pairing)).toEqual([])
    expect(pairing.ability?.behaviors[0]?.requirements).not.toBeNull()
    expect(pairing.ability?.behaviors[0]?.activationLimits).toContain('once-per-round')
  }
  expect(
    new Set(pairs.map((pairing) => JSON.stringify(pairing.ability?.behaviors[0]?.effects))).size,
  ).toBe(6)
})

it.each(DISCIPLINE_EXPANSION)(
  'the $essence.name Essence executes from its immutable Discipline version',
  ({ essence }) => {
    const start = identityState([])
    const captured = capturedMatureSkillAbilitySource(start, essence.skill, 'actor')!
    const state = identityState([captured])
    const behavior = captured.definition.behaviors[0]!
    const targeting = behavior.targeting!
    const selection: CombatTargetSelection =
      targeting.kind === 'self'
        ? { kind: 'self' }
        : targeting.kind === 'empty-tile'
          ? { kind: 'tile', position: { x: 0, y: 1 } }
          : targeting.shape.kind === 'circle'
            ? { kind: 'activate' }
            : targeting.shape.kind === 'line'
              ? { kind: 'direction', direction: 'east' }
              : { kind: 'unit', combatantId: 'enemy' }
    const move = behavior.effects.some(({ payload }) => payload.type === 'move')
    const copy = behavior.effects.some(({ payload }) => payload.type === 'copy-statuses')
    const reversal = behavior.effects.some(({ payload }) => payload.type === 'reversal')
    const ready = seedWitness(
      state,
      copy
        ? { kind: 'status-presence', subject: 'owner', statusId: 'slow', present: true }
        : behavior.requirements,
      { owner: 'actor', affected: 'enemy', selected: 'enemy', triggering: 'actor' },
    )!
    const command = {
      ...identityCommand(ready, captured, selection),
      ...(move
        ? {
            movementPath: [
              { x: 1, y: 1 },
              { x: 0, y: 1 },
            ],
          }
        : {}),
      ...(reversal ? { reversalPreparation: true as const } : {}),
    }
    const evaluation = prepareCombatAbilityCommand(command).evaluation
    expect(evaluation.legal, JSON.stringify(evaluation.issues)).toBe(true)
    const result = commitCombatAbilityCommand(command)
    expect(result.events).toContainEqual(
      expect.objectContaining({ event: 'combat_action_used', actionId: essence.essenceId }),
    )
    if (move) {
      expect(
        result.state.tactical.placements.find(({ combatantId }) => combatantId === 'actor')
          ?.position,
      ).toEqual({ x: 0, y: 1 })
      const blocked = prepareCombatAbilityCommand({
        ...command,
        movementPath: [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ],
      })
      expect(blocked.evaluation.legal).toBe(false)
    }
  },
)

it.each(
  DISCIPLINE_EXPANSION.flatMap(({ skills }) => skills).filter((skill) =>
    skill.ability?.behaviors.some(({ effects }) =>
      effects.some(({ payload }) => payload.type === 'move'),
    ),
  ),
)('$name resolves its landing through the eligible Move path', (skill) => {
  const start = identityState([])
  const captured = capturedMatureSkillAbilitySource(start, skill, 'actor')!
  const state = identityState([captured])
  const command = {
    ...identityCommand(state, captured, { kind: 'self' }),
    movementPath: [
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ],
  }
  const evaluation = prepareCombatAbilityCommand(command).evaluation
  expect(evaluation.legal, JSON.stringify(evaluation.issues)).toBe(true)
  expect(
    commitCombatAbilityCommand(command).state.tactical.placements.find(
      ({ combatantId }) => combatantId === 'actor',
    )?.position,
  ).toEqual({ x: 0, y: 1 })
})

const reciprocalCases = [
  { name: 'Splintered Guard', setup: 'exposed', effect: 'status_removed' },
  { name: 'Debt of the Unbowed', setup: 'low-hp', effect: 'resource_changed' },
  { name: 'Gravity Fault', setup: 'root', effect: 'effect_pending' },
  { name: 'Borrowed Road', setup: 'slow', effect: 'status_removed' },
  { name: 'Updraft Circuit', setup: 'airborne', effect: 'effect_pending' },
  { name: 'Redacted Tithe', setup: 'prime', effect: 'resource_changed' },
] as const
it.each(reciprocalCases)(
  '$name responds to the actual trigger and only to its own setup',
  ({ name, setup, effect }) => {
    const definition = EXPANSION_PAIRED_RESONANCES.find((row) => row.name === name)!
    const actorId = setup === 'low-hp' || setup === 'prime' ? 'enemy' : 'actor'
    const target = actorId === 'actor' ? 'enemy' : 'actor'
    const strike = captureCombatAbilitySource({
      ...fixtureSource(
        {
          costs: [],
          effects:
            setup === 'exposed'
              ? [
                  {
                    id: 'push',
                    timing: 'instant',
                    payload: {
                      type: 'displace',
                      recipient: 'primary-unit',
                      direction: 'push',
                      distance: 1,
                    },
                  },
                ]
              : [
                  {
                    id: 'hit',
                    timing: 'instant',
                    payload: { type: 'damage', recipient: 'primary-unit', amount: 8 },
                  },
                ],
        },
        'test.expansion-strike',
      ),
      ownerCombatantId: actorId,
    })
    const start = identityState([strike])
    const resonance = capturedResonanceAbilitySource(
      start,
      'actor',
      definition,
      definition.disciplinePair,
    )!
    const controlled = identitySource(
      identityBaseline.records.find(({ id }) => id === 'chronist.rewind-step')!,
      'enemy',
    )
    const prepared = reconcileCombatAbilitySources(start, [
      strike,
      resonance,
      ...(setup === 'prime' ? [controlled] : []),
    ])
    function run(withSetup: boolean) {
      let state = structuredClone(prepared) as typeof start
      state.tactical.placements.find(({ combatantId }) => combatantId === 'other')!.position = {
        x: 4,
        y: 4,
      }
      if (setup === 'exposed') {
        state = seedWitness(
          state,
          { kind: 'status-presence', subject: 'affected', statusId: 'guarded', present: true },
          {
            owner: 'actor',
            affected: 'enemy',
            selected: 'enemy',
            triggering: 'actor',
          },
        ) as typeof start
      }
      if (actorId === 'enemy') state = finishPv1fTurn(state, 'west').state
      if (withSetup) {
        if (setup === 'prime') {
          state = primeCombatControlledAbility({
            state,
            actorId,
            sourceInstanceId: controlled.sourceInstanceId,
            behaviorId: controlled.definition.behaviors[0]!.id,
          }).state as typeof start
        } else {
          state = seedWitness(state, resonance.definition.behaviors[0]!.requirements, {
            owner: 'actor',
            affected: target,
            selected: target,
            triggering: actorId,
          }) as typeof start
        }
      }
      return setup === 'prime'
        ? finishPv1fTurn(state, 'west')
        : commitCombatAbilityCommand(
            identityCommand(state, strike, { kind: 'unit', combatantId: target }),
          )
    }
    const enabled = run(true)
    expect(enabled.events).toContainEqual(
      expect.objectContaining({ event: 'combat_action_used', actionId: definition.id }),
    )
    expect(enabled.events).toContainEqual(
      expect.objectContaining({ event: effect, actionId: definition.id }),
    )
    expect(enabled.state.abilityRuntime!.usage.some(({ key }) => key.includes(definition.id))).toBe(
      true,
    )
    expect(run(false).events).not.toContainEqual(
      expect.objectContaining({ event: 'combat_action_used', actionId: definition.id }),
    )
  },
)
