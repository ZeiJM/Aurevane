import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  capturedMatureSkillAbilitySource,
  capturedResonanceAbilitySource,
} from '../combat/combat-action-source'
import { commitCombatAbilityCommand } from '../combat/combat-ability-command'
import { captureCombatAbilitySource } from '../combat/combat-behavior-capture'
import {
  combatAbilityCommandContext,
  reconcileCombatAbilitySources,
} from '../combat/combat-behavior-runtime'
import { source } from '../combat/combat-behavior.test-utils'
import { percentageDotEncounter } from '../combat/combat-percentage-dots.test-utils'
import { combatRangeTarget } from '../combat/combat-range'
import { PV1F_COMBAT_CONTENT, preparePv1fTurnEconomy } from '../combat/pv1f-action-economy'
import { validateAbilityDefinition } from '../combat/combat-definition'
import { seedWitness } from '../combat/essence-resonance-identity.test-utils'
import { validateResonanceDefinitionV2 } from '../combat/resonance-v2'
import { EXPANSION_PAIRED_RESONANCES } from './discipline-expansion'
import { DISCIPLINE_ROSTER_LORE } from './discipline-roster-lore'
import {
  prepareDisciplineRosterPublication,
  type DisciplineRosterSnapshot,
} from './discipline-roster-publication'
import { DISCIPLINE_ROSTER_RESONANCES, rosterPairKey } from './discipline-roster-resonance'

const snapshot = JSON.parse(
  readFileSync(
    new URL(
      '../../../../docs/verification/release-assets/2026-12-09-discipline-roster-baseline.json',
      import.meta.url,
    ),
    'utf8',
  ),
) as DisciplineRosterSnapshot
const newReactions = DISCIPLINE_ROSTER_RESONANCES.filter(({ id }) =>
  id.endsWith('.cross-discipline'),
)

describe('Discipline catalogue additions', () => {
  it('covers 29 eligible lore profiles and 258 distinct pair identities with legal native payoffs', () => {
    const lore = Object.values(DISCIPLINE_ROSTER_LORE)
    expect(lore).toHaveLength(29)
    expect(DISCIPLINE_ROSTER_LORE.crownless.name).toBe('Crownless')
    expect(new Set(lore.map(({ name }) => name)).size).toBe(lore.length)
    expect(lore.every(({ description }) => description.length <= 240)).toBe(true)
    expect(DISCIPLINE_ROSTER_RESONANCES).toHaveLength(258)
    expect(
      new Set(
        DISCIPLINE_ROSTER_RESONANCES.map(({ disciplinePair }) => rosterPairKey(...disciplinePair)),
      ).size,
    ).toBe(258)
    expect(new Set(DISCIPLINE_ROSTER_RESONANCES.map(({ name }) => name)).size).toBe(258)
    for (const definition of DISCIPLINE_ROSTER_RESONANCES) {
      expect(
        definition.disciplinePair.every((id) => Object.hasOwn(DISCIPLINE_ROSTER_LORE, id)),
      ).toBe(true)
      expect(validateAbilityDefinition(definition.ability), definition.id).toEqual([])
      expect(validateResonanceDefinitionV2(definition), definition.id).toEqual([])
      expect(definition.ability!.behaviors[0]!.activationLimits).toContain('once-per-round')
    }
  })

  it('uses the six complete existing definitions for those previously unselected pairs', () => {
    expect(
      DISCIPLINE_ROSTER_RESONANCES.filter((row) => !row.id.endsWith('.cross-discipline')),
    ).toEqual(expect.arrayContaining([...EXPANSION_PAIRED_RESONANCES]))
  })

  it('plans all 406 pair selections in both slot orders and preserves the exact live relationships', () => {
    const plan = prepareDisciplineRosterPublication(snapshot)
    expect(plan.techniques).toHaveLength(29)
    expect(new Set(plan.techniques.map((row) => row.definition.sourceDisciplineId)).size).toBe(29)
    expect(plan.resonances).toHaveLength(258)
    expect(plan.disciplines).toHaveLength(29)
    const selections = new Map(
      plan.disciplines.map(({ definition }) => [
        definition.id,
        new Map(
          definition.resonanceSelections!.map((row) => [row.withDisciplineId, row.resonanceId]),
        ),
      ]),
    )
    const check = (first: string, second: string, id: string) => {
      expect(selections.get(first)?.get(second)).toBe(id)
      expect(selections.get(second)?.get(first)).toBe(id)
    }
    for (const { a, b, id } of snapshot.resolvedResonances) check(a, b, id)
    for (const { definition } of plan.resonances) check(...definition.disciplinePair, definition.id)
    for (const { definition } of plan.disciplines) {
      const current = snapshot.disciplines.find((row) => row.definition.id === definition.id)!
      expect(definition.resonanceSelections).toHaveLength(28)
      expect(definition).toMatchObject({
        linkedSkills: current.definition.linkedSkills,
        skillStages: current.definition.skillStages,
        essenceId: current.effectiveEssenceId,
        unlock: current.definition.unlock,
        media: current.definition.media,
      })
    }
    for (const { definition } of plan.techniques) {
      const current = snapshot.techniques.find(
        (row) => row.definition.id === definition.id,
      )!.definition
      expect(definition.contentVersion).toBe(current.contentVersion + 1)
      expect(definition.media).toEqual(current.media)
      expect(definition.unlockRequirement).toEqual(current.unlockRequirement)
      if (definition.id !== 'shadehand.crippling-cut') {
        expect(definition.tags).toEqual(current.tags)
        expect(definition.ability?.behaviors[0]?.effects).toEqual(
          current.ability?.behaviors[0]?.effects,
        )
      }
      expect(definition.ability?.behaviors[0]?.requirements).toEqual(
        current.ability?.behaviors[0]?.requirements,
      )
      expect(definition.ability?.behaviors[0]?.targeting).toEqual(
        current.ability?.behaviors[0]?.targeting,
      )
    }
    expect(plan.firmament.definition.contentVersion).toBe(2)
  })

  it('gives Crippling Cut a distinct close-range disengagement tool', () => {
    const plan = prepareDisciplineRosterPublication(snapshot)
    const candidate = plan.techniques.find(
      (row) => row.contentKey === 'shadehand.crippling-cut',
    )!.definition
    const before = snapshot.techniques.find((row) => row.definition.id === candidate.id)!.definition
    const effect = candidate.ability!.behaviors[0]!.effects[1]!.payload
    expect(effect).toMatchObject({ statusId: 'range-down', rangeTiles: 1, durationTurns: 1 })
    expect(candidate.effects[1]).toEqual(effect)
    expect(candidate.tags).toEqual(before.tags.map((tag) => (tag === 'expose' ? 'control' : tag)))
    expect(candidate.ability!.behaviors[0]!.effects[0]).toEqual(
      before.ability!.behaviors[0]!.effects[0],
    )
    const base = preparePv1fTurnEconomy({
      ...percentageDotEncounter(),
      rangeModifierPolicyVersion: 1,
      effectTimingPolicy: { version: 1, modes: { 'range-down': 'instant', slow: 'instant' } },
    })
    const enemySkill = {
      id: 'test.enemy-reply',
      version: 1,
      sourceType: 'discipline-skill' as const,
      tags: [],
      requirements: [],
      effects: [],
      cost: { spendsAction: false, mp: 0 },
      target: { ...candidate.target, maximumRange: 4 },
    }
    const outcomes = [before, candidate].map((definition) => {
      const root = capturedMatureSkillAbilitySource(base, definition, 'actor')!
      const state = reconcileCombatAbilitySources(base, [root])
      return commitCombatAbilityCommand({
        state,
        actorId: 'actor',
        root: { kind: 'canonical', source: root },
        selection: { kind: 'unit', combatantId: 'enemy' },
        content: PV1F_COMBAT_CONTENT,
        context: combatAbilityCommandContext(state, root),
      })
    })
    expect(combatRangeTarget(outcomes[0]!.state, 'enemy', enemySkill).maximumRange).toBe(4)
    expect(combatRangeTarget(outcomes[1]!.state, 'enemy', enemySkill).maximumRange).toBe(3)
    expect(
      combatRangeTarget(outcomes[1]!.state, 'enemy', {
        ...enemySkill,
        target: candidate.target,
      }).maximumRange,
    ).toBe(1)
    expect(outcomes[1]!.events).toContainEqual(
      expect.objectContaining({
        event: 'status_applied',
        statusId: 'range-down',
        targetCombatantId: 'enemy',
      }),
    )
    expect(outcomes[1]!.events).not.toContainEqual(
      expect.objectContaining({
        event: 'status_applied',
        statusId: 'slow',
      }),
    )
  })

  it('fails closed if a draft is in progress or a new pair identity is already registered', () => {
    const first = snapshot.disciplines[0]!
    expect(() =>
      prepareDisciplineRosterPublication({
        ...snapshot,
        disciplines: [{ ...first, hasDraft: true }, ...snapshot.disciplines.slice(1)],
      }),
    ).toThrow(first.definition.id)
    const id = DISCIPLINE_ROSTER_RESONANCES[0]!.id
    expect(() =>
      prepareDisciplineRosterPublication({
        ...snapshot,
        existingResonanceKeys: [...snapshot.existingResonanceKeys, id],
      }),
    ).toThrow(id)
  })

  it('uses distinct native mechanics for all 252 newly authored reactions', () => {
    expect(newReactions).toHaveLength(252)
    const mechanics = new Set<string>()
    for (const definition of newReactions) {
      const { requirements, targeting, effects } = definition.ability!.behaviors[0]!
      const fingerprint = JSON.stringify([requirements, targeting, effects])
      expect(mechanics.has(fingerprint), definition.id).toBe(false)
      mechanics.add(fingerprint)
    }
  })

  it.each(newReactions)(
    'settles $id through native commands when the documented setup is present',
    (definition) => {
      const behavior = definition.ability!.behaviors[0]!
      const requirements = behavior.requirements
      if (requirements?.kind !== 'all') throw new Error(definition.id)
      const clauses = requirements.children
      const action = clauses.find((node) => node.kind === 'action')!
      const { classification, sourceDisciplineId } = action
      const base = preparePv1fTurnEconomy(percentageDotEncounter())
      const reaction = capturedResonanceAbilitySource(
        base,
        'actor',
        definition,
        definition.disciplinePair,
      )!
      const isAttack = classification === 'attack'
      const selfBehavior = {
        classification,
        attackFamily: undefined,
        targeting: {
          kind: 'self' as const,
          teamPolicy: 'self' as const,
          friendlyFire: 'allies-only' as const,
          shape: { kind: 'single' as const },
          minimumRange: 0,
          maximumRange: 0,
          requiresLineOfSight: false,
          maximumElevationDifference: null,
          maximumSelections: 1,
        },
        effects: [
          {
            id: 'restore',
            payload: {
              type: 'percentage-recovery' as const,
              recipient: 'actor' as const,
              resource: 'hp' as const,
              percentageBasisPoints: 100,
            },
          },
        ],
      }
      const finisher = captureCombatAbilitySource({
        ...source({ costs: [], cooldown: null, ...(isAttack ? {} : selfBehavior) }, 'finisher'),
        sourceDisciplineId,
        tags: [classification!],
      })
      const equipped = reconcileCombatAbilitySources(base, [reaction, finisher])
      const state = seedWitness(equipped, requirements, {
        owner: 'actor',
        triggering: 'actor',
        selected: 'enemy',
        affected: 'enemy',
      })
      if (!state) throw new Error(`No legal fixture for ${definition.id}`)
      state.statusState = state.statusState.map((row) => ({
        ...row,
        statuses: row.statuses.map((status) => {
          if (status.statusId === 'seal') return { ...status, sealedCategories: ['recovery'] }
          if (['range-up', 'range-down'].includes(status.statusId))
            return { ...status, rangeTiles: 1 }
          return status
        }),
      }))
      const result = commitCombatAbilityCommand({
        state,
        actorId: 'actor',
        root: { kind: 'canonical', source: finisher },
        selection: isAttack ? { kind: 'unit', combatantId: 'enemy' } : { kind: 'self' },
        content: PV1F_COMBAT_CONTENT,
        context: combatAbilityCommandContext(state, finisher),
      })
      expect(result.events, definition.id).toContainEqual(
        expect.objectContaining({ event: 'combat_action_used', actionId: definition.id }),
      )
    },
  )

  it('settles a matching damage reaction once and rejects absent setup and other schools', () => {
    const definition = DISCIPLINE_ROSTER_RESONANCES.find(
      ({ disciplinePair }) => rosterPairKey(...disciplinePair) === 'aetherist:mirrorwrit',
    )!
    const base = preparePv1fTurnEconomy(percentageDotEncounter())
    const reaction = capturedResonanceAbilitySource(
      base,
      'actor',
      definition,
      definition.disciplinePair,
    )!
    const attack = (discipline: string) =>
      captureCombatAbilitySource({
        ...source({ costs: [], cooldown: null }, 'finish-' + discipline),
        sourceDisciplineId: discipline,
      })
    const applicable = attack('aetherist')
    const other = attack('mirrorwrit')
    const equipped = reconcileCombatAbilitySources(base, [reaction, applicable, other])
    const blind = PV1F_COMBAT_CONTENT.statuses.find(({ id }) => id === 'blind')!
    const withSetup = {
      ...equipped,
      tactical: {
        ...equipped.tactical,
        battle: {
          ...equipped.tactical.battle,
          combatants: equipped.tactical.battle.combatants.map((unit) =>
            unit.id === 'actor' ? { ...unit, mp: 12 } : unit,
          ),
        },
      },
      statusState: equipped.statusState.map((row) =>
        row.combatantId === 'enemy'
          ? {
              ...row,
              statuses: [
                {
                  statusId: blind.id,
                  statusVersion: blind.version,
                  stacks: 1,
                  sourceCombatantId: 'actor',
                  remainingOwnerTurnStarts: 2,
                },
              ],
            }
          : row,
      ),
    }
    const use = (state: typeof equipped, finisher: typeof applicable) =>
      commitCombatAbilityCommand({
        state,
        actorId: 'actor',
        root: { kind: 'canonical', source: finisher },
        selection: { kind: 'unit', combatantId: 'enemy' },
        content: PV1F_COMBAT_CONTENT,
        context: combatAbilityCommandContext(state, finisher),
      })
    const reacted = (result: ReturnType<typeof use>) =>
      result.events.some((event) => 'actionId' in event && event.actionId === definition.id)
    expect(reacted(use(equipped, applicable))).toBe(false)
    expect(reacted(use(withSetup, other))).toBe(false)
    const first = use(withSetup, applicable)
    expect(first.events).toContainEqual(
      expect.objectContaining({
        actionId: definition.id,
        event: 'combat_action_used',
      }),
    )
    expect(reacted(use(first.state, applicable))).toBe(false)
  })
})
