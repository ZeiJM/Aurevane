import { addStarlessStatus } from './starless-crown-effects'
import {
  defaultStarlessAbility,
  parseStarlessAbility,
  starlessCapturedSource,
} from './combat-starless-definition'
import { STARLESS_EYE_IDS, starlessEyeItems } from '../content/starless-crown'
import { parseAbilityDefinition } from './combat-definition'
import { expect, it } from 'vitest'
import { executeCombatAction, type CombatActionDefinition } from './actions'
import { source as skillSource } from './combat-behavior.test-utils'
import {
  combatAbilityCommandContext,
  reconcileCombatAbilitySources,
} from './combat-behavior-runtime'
import { commitCombatAbilityCommand } from './combat-ability-command'
import { captureIncarnation, IMPLEMENTED_INCARNATIONS } from './combat-incarnation-definitions'
import { removeCombatSummon } from './combat-summons'
import {
  chooseBuildAwareRecruitAiDecision,
  executeBuildAwareRecruitAiAction,
} from './recruit-ai-build'
import { captureBasicSkillSources, defaultBasicSkills } from './combat-basic-actions'
import type { AbilityBehavior } from './combat-definition'
import { PV1F_COMBAT_CONTENT } from './pv1f-combat-content'
import { captureStarlessEcho, starlessBoundPartner } from './starless-crown-state'
import { effectiveCombatStatProfile } from './combat-stat-bonuses'
import { SKILL_COOLDOWN_RESOURCE_PREFIX } from './skill-cooldowns'
import { percentageDotEncounter } from './combat-percentage-dots.test-utils'
import {
  executePv1fAction,
  finishPv1fTurn,
  preparePv1fTurnEconomy,
  readPv1fActionEconomy,
} from './pv1f-action-economy'
import {
  createDuelBalancedCombatEncounterState,
  type StatDrivenCombatEncounterState,
} from './stat-driven-combat'
import {
  executeStarlessCommand,
  quoteStarlessCommand,
  starlessAppraisalBonus,
} from './starless-crown'
import { starlessStatus } from './starless-crown-state'
import { setTerrainOverlay, terrainOverlayAt } from './terrain-overlays'
import { movementTraversalCostAt } from './board'
import { hasCombatTargetLineOfSight } from './combat-targeting-shapes'
import { invokedHorizonAllows } from './combat-invoked-effects'

function encounter(): StatDrivenCombatEncounterState {
  const base = percentageDotEncounter()
  return createDuelBalancedCombatEncounterState(
    { ...base, starlessCrownPolicyVersion: 1 },
    base.statBridge.combatants.map((row) => ({
      ...row,
      level: 1,
      criticalChance: 0,
      physicalPower: 20,
      mysticPower: 20,
    })),
  )
}

const unit = (combatantId: string) => ({ kind: 'unit' as const, combatantId })

function advance(state: ReturnType<typeof encounter>, count: number) {
  for (let turn = 0; turn < count; turn++) state = finishPv1fTurn(state, 'west').state
  return state
}

it('charges 30 AP, rejects allies and insufficient AP, and activates each Appraisal stack after two rounds', () => {
  let state = encounter()
  expect(quoteStarlessCommand(state, null, unit('ally')).error).toMatch(/enemy/)
  state = executeStarlessCommand(state, null, unit('enemy')).state
  state = executeStarlessCommand(state, null, unit('enemy')).state
  state = executeStarlessCommand(state, null, unit('enemy')).state
  expect(readPv1fActionEconomy(state, 'actor')?.current).toBe(10)
  expect(() => executeStarlessCommand(state, null, unit('enemy'))).toThrow(/30 AP/)
  expect(starlessAppraisalBonus(state, 'actor', 'enemy')).toBe(0)
  state = advance(state, 4)
  expect(starlessAppraisalBonus(state, 'actor', 'enemy')).toBe(0)
  state = advance(state, 4)
  expect(starlessAppraisalBonus(state, 'actor', 'enemy')).toBe(300)
  expect(starlessAppraisalBonus(state, 'actor', 'other')).toBe(0)
  expect(starlessAppraisalBonus(state, 'ally', 'enemy')).toBe(0)
})

it('activates Anticipation at Normal timing and turns away Basic Attacks through two full rounds', () => {
  const initial = executeStarlessCommand(encounter(), null, unit('enemy')).state
  expect(starlessStatus(initial, 'actor', 'anticipation')).toBeUndefined()
  const active = advance(initial, 4)
  expect(starlessStatus(active, 'actor', 'anticipation')?.remainingTurns).toBe(2)
  const enemyTurn = advance(active, 1)
  const attack = executePv1fAction(enemyTurn, 'basic.attack.unarmed.basic', unit('actor'))
  expect(attack.events).toContainEqual(
    expect.objectContaining({
      event: 'stat_driven_attack_resolved',
      targetId: 'actor',
      hitChanceBasisPoints: 0,
      hit: false,
    }),
  )
  expect(attack.events).not.toContainEqual(expect.objectContaining({ event: 'damage_applied' }))
  expect(starlessStatus(advance(enemyTurn, 4), 'actor', 'anticipation')?.remainingTurns).toBe(1)
  expect(starlessStatus(advance(enemyTurn, 7), 'actor', 'anticipation')).toBeUndefined()
})

it('exchanges two positions atomically and blocks occupied Void Fracture targets', () => {
  const state = encounter()
  const position = (snapshot: typeof state, id: string) =>
    snapshot.tactical.placements.find((entry) => entry.combatantId === id)?.position
  const result = executeStarlessCommand(state, 'xaeroth', unit('enemy'))
  expect(position(result.state, 'actor')).toEqual(position(state, 'enemy'))
  expect(position(result.state, 'enemy')).toEqual(position(state, 'actor'))
  expect(
    quoteStarlessCommand(state, 'nytharoth', {
      kind: 'tile',
      position: position(state, 'enemy')!,
    }).error,
  ).toMatch(/unoccupied/)
})

it.each([
  { titan: 'actor', obstacle: 'edge' },
  { titan: 'enemy', obstacle: 'edge' },
  { titan: 'actor', obstacle: 'combatant' },
  { titan: 'actor', obstacle: 'void' },
  { titan: 'actor', obstacle: null },
  { titan: 'enemy', obstacle: null },
])('checks an exchange of a $titan Titan with obstacle $obstacle', ({ titan, obstacle }) => {
  const titanStart = { x: 0, y: 0 }
  const ordinaryStart = obstacle === 'edge' ? { x: 4, y: 4 } : { x: 2, y: 2 }
  const trailing = { x: 3, y: 3 }
  const base = encounter()
  const positioned = {
    ...base,
    tactical: {
      ...base.tactical,
      placements: base.tactical.placements.map((row) =>
        row.combatantId === titan
          ? { ...row, position: titanStart, footprint: 2 as const }
          : row.combatantId === 'actor' || row.combatantId === 'enemy'
            ? { ...row, position: ordinaryStart }
            : row.combatantId === 'other'
              ? { ...row, position: obstacle === 'combatant' ? trailing : { x: 4, y: 0 } }
              : { ...row, position: { x: 4, y: 1 } },
      ),
    },
  }
  const terrain =
    obstacle === 'void'
      ? setTerrainOverlay(positioned, trailing, 'void', 'ally', 'test.void', undefined, 3).state
      : positioned
  const item = starlessEyeItems().find((row) => row.id === 'starless-eye-xaeroth')!
  const source = starlessCapturedSource('xaeroth', item, 'actor')
  const state = reconcileCombatAbilitySources(terrain, [source]) as typeof base
  const aim = unit('enemy')
  if (obstacle) {
    expect(quoteStarlessCommand(state, 'xaeroth', aim).error).toMatch(/able to exchange/)
    expect(() => executeStarlessCommand(state, 'xaeroth', aim)).toThrow(/able to exchange/)
    return
  }
  expect(quoteStarlessCommand(state, 'xaeroth', aim).error).toBeUndefined()
  const swapped = executeStarlessCommand(state, 'xaeroth', aim).state
  expect(swapped.tactical.placements.find((row) => row.combatantId === titan)).toMatchObject({
    footprint: 2,
    position: ordinaryStart,
  })
  expect(
    swapped.tactical.placements.find(
      (row) => row.combatantId === (titan === 'actor' ? 'enemy' : 'actor'),
    )?.position,
  ).toEqual(titanStart)
})

it('blocks movement and sight through a Void Fracture and restores the original tile after three boundaries', () => {
  const position = { x: 2, y: 2 }
  const start = { x: 1, y: 2 }
  const end = { x: 3, y: 2 }
  const cast = executeStarlessCommand(encounter(), 'nytharoth', { kind: 'tile', position }).state
  expect(terrainOverlayAt(cast, position)?.kind).toBe('void')
  expect(movementTraversalCostAt(cast.tactical, 'actor', position)).toBeNull()
  expect(hasCombatTargetLineOfSight(cast.tactical, start, end, cast.terrainOverlays)).toBe(false)
  const after = advance(cast, 12)
  expect(terrainOverlayAt(after, position)).toBeNull()
  expect(movementTraversalCostAt(after.tactical, 'actor', position)).toBe(1)
  expect(hasCombatTargetLineOfSight(after.tactical, start, end, after.terrainOverlays)).toBe(true)
})

const sampleSkill: CombatActionDefinition = {
  id: 'test.starless-strike',
  version: 1,
  tags: ['attack', 'physical'],
  sourceType: 'discipline-skill',
  target: {
    kind: 'unit',
    teamPolicy: 'enemy',
    shape: { kind: 'single' },
    minimumRange: 1,
    maximumRange: 1,
    requiresLineOfSight: true,
    maximumElevationDifference: 0,
    friendlyFire: 'enemies-only',
  },
  cost: { spendsAction: false, mp: 0 },
  requirements: [],
  effects: [{ type: 'damage', recipient: 'primary-unit', amount: 20 }],
  effectTimingModes: ['instant'],
}

it('captures a Technique Echo at half cost and potency and consumes only the successful cast', () => {
  const state = captureStarlessEcho(encounter(), 'enemy', sampleSkill, [
    { resource: 'ap', amount: 40 },
    { resource: 'mp', amount: 4 },
  ])
  const captured = executeStarlessCommand(state, 'vorathiel', unit('enemy')).state
  expect(captured.starlessCrown?.echoes?.actor).toMatchObject({
    ap: 20,
    mp: 2,
    action: { effects: [{ amount: 10 }], effectTimingModes: ['instant'] },
  })
  expect(quoteStarlessCommand(captured, 'vorathiel', unit('ally')).error).toBeTruthy()
  const result = executeStarlessCommand(captured, 'vorathiel', unit('enemy'))
  expect(result.state.starlessCrown?.echoes?.actor).toBeUndefined()
  expect(readPv1fActionEconomy(result.state, 'actor')?.current).toBe(30)
  expect(result.events).toContainEqual(
    expect.objectContaining({
      event: 'damage_applied',
      targetCombatantId: 'enemy',
      amount: 14,
    }),
  )
})

it('replays a Discipline echo across a Horizon as a pinned Crown action', () => {
  const baseline = encounter()
  const ready = {
    ...baseline,
    tactical: {
      ...baseline.tactical,
      battle: {
        ...baseline.tactical.battle,
        combatants: baseline.tactical.battle.combatants.map((row) =>
          row.id === 'actor' ? { ...row, hp: 800 } : row,
        ),
      },
    },
  }
  const item = starlessEyeItems().find((row) => row.id === 'starless-eye-vorathiel')!
  const eye = starlessCapturedSource('vorathiel', item, 'actor')
  const horizon = captureIncarnation('endless-horizon', 'actor')
  const admitted = preparePv1fTurnEconomy(
    reconcileCombatAbilitySources(ready, [eye, horizon]) as typeof baseline,
  )
  const divided = commitCombatAbilityCommand({
    state: admitted,
    actorId: 'actor',
    root: { kind: 'canonical', source: horizon, behaviorId: 'ascension-vertical' },
    selection: { kind: 'self' },
    content: PV1F_COMBAT_CONTENT,
    context: combatAbilityCommandContext(admitted, horizon),
  }).state as typeof baseline
  const state = captureStarlessEcho(
    advance(divided, 4),
    'enemy',
    {
      ...sampleSkill,
      target: { ...sampleSkill.target, maximumRange: 3, invokedDomainRestriction: true },
    },
    [{ resource: 'ap', amount: 40 }],
  )
  expect(invokedHorizonAllows(state, 'actor', 'other')).toBe(false)
  const captured = executeStarlessCommand(state, 'vorathiel', unit('enemy')).state
  expect(quoteStarlessCommand(captured, 'vorathiel', unit('other')).error).toBeUndefined()
  const cast = executeStarlessCommand(captured, 'vorathiel', unit('other'))
  expect(cast.events).toContainEqual(
    expect.objectContaining({ event: 'damage_applied', targetCombatantId: 'other' }),
  )
  expect(cast.state.starlessCrown?.echoes?.actor).toBeUndefined()
  expect(readPv1fActionEconomy(cast.state, 'actor')?.current).toBe(30)
})

it.each(['instant', 'delayed'] as const)(
  'attributes a reflected %s Echo to its actual application without recoloring an ordinary effect',
  (timing) => {
    const base = encounter()
    const item = starlessEyeItems().find((row) => row.id === 'starless-eye-vorathiel')!
    const eye = starlessCapturedSource('vorathiel', item, 'actor')
    const state = preparePv1fTurnEconomy(reconcileCombatAbilitySources(base, [eye]) as typeof base)
    const exposure: CombatActionDefinition = {
      ...sampleSkill,
      id: 'test.exposed',
      effects: [
        {
          type: 'apply-status',
          statusId: 'exposed',
          recipient: 'primary-unit',
          stacks: 1,
          potencyBasisPoints: 1000,
          durationTurns: 5,
        },
      ],
    }
    const applied = executeCombatAction(state, exposure, unit('enemy'), PV1F_COMBAT_CONTENT)
      .state as typeof base
    const warded = addStarlessStatus(applied, 'enemy', 'karmic-reversal', 5)
    const ready = captureStarlessEcho(
      warded,
      'enemy',
      { ...exposure, effectTimingModes: [timing] },
      [{ resource: 'ap', amount: 30 }],
    )
    const captured = executeStarlessCommand(ready, 'vorathiel', unit('enemy')).state
    const cast = executeStarlessCommand(captured, 'vorathiel', unit('enemy')).state
    if (timing === 'delayed') {
      expect(cast.pendingEffects).toContainEqual(
        expect.objectContaining({
          actionId: exposure.id,
          crownStatusSource: {
            action: expect.objectContaining({ sourceKind: 'starless-crown' }),
            effectOrdinal: 0,
          },
        }),
      )
    }
    const reflected =
      timing === 'instant' ? cast : advance(JSON.parse(JSON.stringify(cast)) as typeof base, 8)
    const exposed = (id: string) =>
      reflected.statusState
        .find((row) => row.combatantId === id)
        ?.statuses.find((status) => status.statusId === 'exposed')
    expect(exposed('enemy')?.provenance).toBeUndefined()
    expect(exposed('actor')).toMatchObject({
      potencyBasisPoints: 500,
      sourceCombatantId: 'enemy',
      provenance: {
        action: { sourceKind: 'starless-crown', actionDefinitionId: 'starless-crown.vorathiel' },
      },
    })
  },
)

it('summons a Phantom Body with unchanged HP and MP pools and halves the owner’s other stats', () => {
  const state = encounter()
  const result = executeStarlessCommand(state, 'ythara', { kind: 'tile', position: { x: 0, y: 1 } })
  const phantom = result.state.effectState?.summons?.find(
    (row) => row.profile.id === 'starless-phantom',
  )
  expect(phantom?.profile).toMatchObject({
    maxHp: 1000,
    maxMp: 20,
    lifetimeTurns: 99,
  })
  expect(effectiveCombatStatProfile(result.state, 'actor')?.physicalPower).toBe(10)
  expect(effectiveCombatStatProfile(result.state, phantom!.combatantId)).toMatchObject({
    physicalPower: 10,
    mysticPower: 10,
  })
  expect(starlessStatus(result.state, 'actor', 'phantom-body')?.remainingTurns).toBe(99)
  expect(result.state.tactical.battle.currentTurn?.movementMaximum).toBe(2)
  let later = advance(result.state, 1)
  for (let step = 0; step < 5 && later.tactical.battle.currentTurn?.combatantId !== 'actor'; step++)
    later = advance(later, 1)
  expect(later.tactical.battle.currentTurn?.combatantId).toBe('actor')
  expect(later.tactical.battle.currentTurn?.movementMaximum).toBe(2)
  expect(
    quoteStarlessCommand(result.state, 'ythara', { kind: 'tile', position: { x: 1, y: 0 } }).error,
  ).toMatch(/whole/)
})

it('lets an out-of-range AI use the equipped Phantom Body Eye through the shared command', () => {
  const base = encounter()
  const distant = {
    ...base,
    tactical: {
      ...base.tactical,
      placements: base.tactical.placements.map((row) =>
        row.combatantId === 'enemy' ? { ...row, position: { x: 4, y: 4 } } : row,
      ),
    },
  }
  const item = starlessEyeItems().find((row) => row.id === 'starless-eye-ythara')!
  const source = starlessCapturedSource('ythara', item, 'actor')
  const state = preparePv1fTurnEconomy(
    reconcileCombatAbilitySources(distant, [source]) as typeof base,
  )
  const choice = chooseBuildAwareRecruitAiDecision({ state, tieBreakSeed: 25 })
  expect(choice.intent).toMatchObject({ kind: 'action', actionId: source.abilityId })
  if (choice.intent.kind !== 'action') throw new Error('Expected an equipped Eye command.')
  expect(
    executeBuildAwareRecruitAiAction(state, choice.intent.actionId, choice.intent.target).state
      .effectState?.summons,
  ).toContainEqual(
    expect.objectContaining({ ownerCombatantId: 'actor', sourceSkillId: source.abilityId }),
  )
})

it('splits damage once through Soul Binding and ends after both linked targets take a turn', () => {
  const state = executeStarlessCommand(encounter(), 'morvaelis', {
    kind: 'selections',
    selections: [unit('enemy'), unit('other')],
  }).state
  expect(starlessBoundPartner(state, 'enemy')?.id).toBe('other')
  expect(
    quoteStarlessCommand(state, 'morvaelis', {
      kind: 'selections',
      selections: [unit('enemy'), unit('ally')],
    }).error,
  ).toMatch(/only one Soul Binding/)
  const result = executeCombatAction(state, sampleSkill, unit('enemy'), PV1F_COMBAT_CONTENT)
  expect(result.events.filter((event) => event.event === 'damage_applied')).toEqual([
    expect.objectContaining({ targetCombatantId: 'enemy', amount: 14 }),
    expect.objectContaining({ targetCombatantId: 'other', amount: 14 }),
  ])
  expect(
    starlessBoundPartner(advance(result.state as StatDrivenCombatEncounterState, 3), 'enemy'),
  ).toBeNull()
})

it('adds a turn to running cooldowns under Celestial Seal and does not stack the ward', () => {
  const base = encounter()
  const key = SKILL_COOLDOWN_RESOURCE_PREFIX + 'test'
  const state = {
    ...base,
    tactical: {
      ...base.tactical,
      battle: {
        ...base.tactical.battle,
        combatants: base.tactical.battle.combatants.map((row) =>
          row.id === 'enemy'
            ? { ...row, temporaryResources: [{ key, current: 2, maximum: 3 }] }
            : row,
        ),
      },
    },
  }
  const result = executeStarlessCommand(state, 'azhrael', unit('enemy')).state
  expect(
    result.tactical.battle.combatants.find((row) => row.id === 'enemy')?.temporaryResources,
  ).toContainEqual({ key, current: 3, maximum: 4 })
  expect(starlessStatus(result, 'enemy', 'celestial-seal')?.remainingTurns).toBe(4)
  expect(quoteStarlessCommand(result, 'azhrael', unit('enemy')).error).toMatch(/already active/)
})

it.each([
  ['discipline-skill', 'instant'],
  ['discipline-skill', 'next-round'],
  ['basic-action', 'instant'],
] as const)(
  'schedules a %s with %s timing two rounds later under Time Debt',
  (sourceType, timing) => {
    const state = advance(executeStarlessCommand(encounter(), 'vaelthos', unit('enemy')).state, 1)
    const result = executeCombatAction(
      state,
      { ...sampleSkill, sourceType, effectTimingModes: [timing] },
      unit('actor'),
      PV1F_COMBAT_CONTENT,
    )
    expect(result.events).not.toContainEqual(expect.objectContaining({ event: 'damage_applied' }))
    expect(result.state.pendingEffects).toContainEqual(
      expect.objectContaining({
        actorId: 'enemy',
        timingMode: 'delayed',
        activationRound: state.tactical.battle.round + 2,
      }),
    )
    expect(starlessStatus(result.state, 'enemy', 'time-debt')?.remainingTurns).toBe(4)
  },
)

it('queues Invocation under Time Debt and keeps the summon delayed until its recorded round', () => {
  const initial = {
    ...encounter(),
    effectTimingPolicy: { version: 1, modes: { summon: 'instant' as const } },
  }
  const invocation = captureBasicSkillSources({
    ownerCombatantId: 'enemy',
    supportActionId: 'basic.invocation',
    definitions: defaultBasicSkills(),
  }).find((source) => source.abilityId === 'basic.invocation')!
  const admitted = reconcileCombatAbilitySources(initial, [invocation]) as typeof initial
  const cursed = advance(executeStarlessCommand(admitted, 'vaelthos', unit('enemy')).state, 1)
  const round = cursed.tactical.battle.round
  const result = executeBuildAwareRecruitAiAction(cursed, invocation.abilityId, {
    kind: 'tile',
    position: { x: 2, y: 2 },
  })
  expect(result.state.effectState?.summons ?? []).toEqual([])
  expect(result.state.pendingSummons).toMatchObject([
    { activationRound: round + 2, input: { ownerCombatantId: 'enemy' } },
  ])
  expect(advance(result.state, 4).effectState?.summons ?? []).toEqual([])
  expect(advance(result.state, 7).effectState?.summons).toContainEqual(
    expect.objectContaining({ ownerCombatantId: 'enemy', sourceSkillId: invocation.abilityId }),
  )
})

it.each([
  ['azhrael', 'celestial-seal'],
  ['vaelthos', 'time-debt'],
] as const)('reflects %s with Karmic Reversal', (eye, ward) => {
  const protectedState = executeStarlessCommand(encounter(), 'serakiel', unit('actor')).state
  const enemyTurn = advance(protectedState, 1)
  const result = executeStarlessCommand(enemyTurn, eye, unit('actor')).state
  expect(starlessStatus(result, 'actor', ward)).toBeUndefined()
  expect(starlessStatus(result, 'actor', 'karmic-reversal')).toBeUndefined()
  expect(starlessStatus(result, 'enemy', ward)?.remainingTurns).toBe(4)
})

it('reflects the next negative status to its caster and consumes Karmic Reversal', () => {
  const state = advance(executeStarlessCommand(encounter(), 'serakiel', unit('actor')).state, 1)
  const result = executeCombatAction(
    state,
    {
      ...sampleSkill,
      effects: [
        {
          type: 'apply-status',
          recipient: 'primary-unit',
          statusId: 'exposed',
          stacks: 1,
          durationTurns: 2,
        },
      ],
    },
    unit('actor'),
    PV1F_COMBAT_CONTENT,
  )
  const statuses = (id: string) =>
    result.state.statusState.find((row) => row.combatantId === id)?.statuses
  expect(statuses('enemy')).toContainEqual(expect.objectContaining({ statusId: 'exposed' }))
  expect(statuses('actor')).not.toContainEqual(expect.objectContaining({ statusId: 'exposed' }))
  expect(starlessStatus(result.state, 'actor', 'karmic-reversal')).toBeUndefined()
})

it('reseats pinned Move, Controlled and Summon skills on the replica and removes them with it', () => {
  const skill = (id: string, behavior: Partial<AbilityBehavior>) => ({
    ...skillSource(behavior, id),
    abilityId: id,
  })
  const move = skill('test.phantom-move', {
    effects: [
      {
        id: 'advance',
        timing: 'instant',
        payload: { type: 'move', recipient: 'actor', maximumTiles: 2 },
      },
      { id: 'hit', payload: { type: 'damage', recipient: 'primary-unit', amount: 10 } },
    ],
  })
  const controlled = skill('test.phantom-controlled', {
    effects: [
      {
        id: 'hit',
        timing: 'controlled',
        payload: { type: 'damage', recipient: 'primary-unit', amount: 10 },
      },
    ],
  })
  const summon = captureBasicSkillSources({
    ownerCombatantId: 'actor',
    supportActionId: 'basic.invocation',
    definitions: defaultBasicSkills(),
  }).find((source) => source.abilityId === 'basic.invocation')!
  const original = encounter()
  const initial = reconcileCombatAbilitySources(original, [
    move,
    controlled,
    summon,
  ]) as StatDrivenCombatEncounterState
  const spawn = executeStarlessCommand(initial, 'ythara', {
    kind: 'tile',
    position: { x: 0, y: 1 },
  })
  const replicaId = spawn.state.effectState!.summons![0]!.combatantId
  const captures = spawn.state.capturedAbilitySources!.filter(
    (source) => source.ownerCombatantId === replicaId,
  )
  expect(captures.map((source) => source.definition)).toEqual(
    initial.capturedAbilitySources!.map((source) => source.definition),
  )
  expect(captures.map((source) => source.sourceInstanceId)).not.toContain(move.sourceInstanceId)
  expect(spawn.state.abilityRuntime!.activeSourceIds).toEqual(
    expect.arrayContaining(captures.map((source) => source.sourceInstanceId)),
  )

  let state = advance(spawn.state, 1)
  for (
    let step = 0;
    step < 9 && state.tactical.battle.currentTurn?.combatantId !== replicaId;
    step++
  )
    state = advance(state, 1)
  expect(state.tactical.battle.currentTurn).toMatchObject({
    combatantId: replicaId,
    movementMaximum: 2,
  })

  const moved = executeBuildAwareRecruitAiAction(
    state,
    move.abilityId,
    unit('enemy'),
    {},
    {
      movementPath: [
        { x: 0, y: 1 },
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
    },
  )
  expect(
    moved.state.tactical.placements.find((entry) => entry.combatantId === replicaId)?.position,
  ).toEqual({ x: 1, y: 0 })

  const primed = executeBuildAwareRecruitAiAction(
    moved.state,
    controlled.abilityId,
    unit('enemy'),
    {},
    {
      controlledOperation: 'prime',
    },
  )
  const released = executeBuildAwareRecruitAiAction(
    primed.state,
    controlled.abilityId,
    unit('enemy'),
  )
  expect(released.events).toContainEqual(
    expect.objectContaining({
      event: 'damage_applied',
      sourceCombatantId: replicaId,
      targetCombatantId: 'enemy',
    }),
  )
  expect(readPv1fActionEconomy(released.state, replicaId)?.current).toBe(78)

  const summoned = executeBuildAwareRecruitAiAction(released.state, summon.abilityId, {
    kind: 'tile',
    position: { x: 0, y: 0 },
  })
  expect(summoned.state.effectState?.summons).toContainEqual(
    expect.objectContaining({ ownerCombatantId: replicaId, sourceSkillId: summon.abilityId }),
  )
  const removed = removeCombatSummon(advance(summoned.state, 1), replicaId, 'expired')
  expect(removed.state.capturedAbilitySources?.map((source) => source.ownerCombatantId)).toEqual([
    'actor',
    'actor',
    'actor',
  ])
})

it.each(STARLESS_EYE_IDS)('compiles the %s Eye with its exact reserved effect', (eye) => {
  const ability = defaultStarlessAbility(eye)
  expect(parseStarlessAbility(ability, eye)).toEqual(ability)
  expect(() => parseAbilityDefinition(ability)).toThrow(/exclusive-tag-source/)
  const otherEye = eye === 'vorathiel' ? 'ythara' : 'vorathiel'
  expect(() => parseStarlessAbility(ability, otherEye)).toThrow(/exclusive-tag-source/)
})

it('uses the frozen Eye definition for quote, AP and targeted cooldown extension after reload', () => {
  const eye = 'azhrael'
  const ability = defaultStarlessAbility(eye)
  const base = ability.behaviors[0]!
  const effect = base.effects[0]!
  const item = {
    ...starlessEyeItems().find((item) => item.id === 'starless-eye-azhrael')!,
    crownAbility: {
      ...ability,
      behaviors: [
        {
          ...base,
          costs: [{ resource: 'ap' as const, amount: 42 }],
          maximumUsesPerBattle: 1,
          effects: [
            {
              ...effect,
              payload: {
                type: 'starless-cooldown-extension' as const,
                recipient: 'primary-unit' as const,
                durationTurns: 6,
                extraTurns: 3,
              },
            },
          ],
        },
      ],
    },
  }
  const state = reconcileCombatAbilitySources(encounter(), [
    starlessCapturedSource(eye, item, 'actor'),
  ]) as ReturnType<typeof encounter>
  const restored = JSON.parse(JSON.stringify(state)) as typeof state
  const quote = quoteStarlessCommand(restored, eye, unit('enemy'))
  expect(quote.error).toBeUndefined()
  expect(quote.command.cost).toBe(42)
  const result = executeStarlessCommand(restored, eye, unit('enemy'))
  expect(readPv1fActionEconomy(result.state, 'actor')?.current).toBe(58)
  expect(starlessStatus(result.state, 'enemy', 'celestial-seal')).toMatchObject({
    remainingTurns: 6,
    magnitude: 3,
  })
  expect(result.events).toContainEqual(
    expect.objectContaining({ event: 'status_applied', statusId: 'celestial-seal' }),
  )
  expect(quoteStarlessCommand(result.state, eye, unit('other')).error).toMatch(/activation limit/i)
})

const canonicalEyeCases = [
  ['vorathiel', unit('enemy')],
  ['ythara', { kind: 'tile', position: { x: 0, y: 1 } }],
  ['morvaelis', { kind: 'selections', selections: [unit('actor'), unit('enemy')] }],
  ['xaeroth', unit('enemy')],
  ['azhrael', unit('enemy')],
  ['vaelthos', unit('enemy')],
  ['serakiel', { kind: 'self' }],
  ['nytharoth', { kind: 'tile', position: { x: 1, y: 0 } }],
] as const

it.each(canonicalEyeCases)(
  'executes %s from the admitted AbilityDefinition and preserves its outcome',
  (eye, aim) => {
    const item = starlessEyeItems().find((item) => item.id === `starless-eye-${eye}`)!
    const baseline = encounter()
    const cannedEcho: CombatActionDefinition = {
      id: 'prior-test-skill',
      version: 4,
      sourceType: 'discipline-skill',
      tags: [],
      target: defaultStarlessAbility('vorathiel').behaviors[0]!.targeting!,
      cost: { spendsAction: false, mp: 0 },
      requirements: [],
      effects: [{ type: 'damage', recipient: 'primary-unit', amount: 18 }],
    }
    const state = reconcileCombatAbilitySources(baseline, [
      starlessCapturedSource(eye, item, 'actor'),
    ]) as typeof baseline
    const ready = captureStarlessEcho(state, 'enemy', cannedEcho, [{ resource: 'ap', amount: 30 }])
    const prior = captureStarlessEcho(baseline, 'enemy', cannedEcho, [
      { resource: 'ap', amount: 30 },
    ])
    const legacySelection = aim.kind === 'self' ? unit('actor') : aim
    expect(quoteStarlessCommand(ready, eye, aim).error).toBeUndefined()
    const canonical = executeStarlessCommand(ready, eye, aim)
    const legacy = executeStarlessCommand(prior, eye, legacySelection)
    expect(readPv1fActionEconomy(canonical.state, 'actor')?.current).toBe(50)
    expect(canonical.state.tactical.placements.map(({ position }) => position)).toEqual(
      legacy.state.tactical.placements.map(({ position }) => position),
    )
    expect(canonical.state.terrainOverlays).toEqual(legacy.state.terrainOverlays)
    expect(canonical.state.starlessCrown?.effects).toEqual(legacy.state.starlessCrown?.effects)
    expect(canonical.state.starlessCrown?.bonds).toEqual(legacy.state.starlessCrown?.bonds)
    expect(canonical.state.starlessCrown?.echoes).toEqual(legacy.state.starlessCrown?.echoes)
    expect(canonical.state.effectState?.summons?.map((summon) => summon.profile)).toEqual(
      legacy.state.effectState?.summons?.map((summon) => summon.profile),
    )
  },
)

const mixedSoulCases = canonicalEyeCases.flatMap(([eye, aim]) =>
  IMPLEMENTED_INCARNATIONS.flatMap((identity) =>
    (['ascension', 'severence'] as const).map((soul) => ({ eye, aim, identity, soul })),
  ),
)

it.each(mixedSoulCases)(
  'resolves $identity $soul after using the pinned $eye Eye in the same battle',
  ({ eye, aim, identity, soul }) => {
    const base = encounter()
    const initial = {
      ...base,
      tactical: {
        ...base.tactical,
        battle: {
          ...base.tactical.battle,
          combatants: base.tactical.battle.combatants.map((row) =>
            row.id === 'actor' ? { ...row, hp: 800 } : row,
          ),
        },
      },
    }
    const technique = skillSource()
    const incarnation = {
      ...captureIncarnation(identity, 'actor'),
      ...(identity === 'the-unwritten'
        ? { invocationPool: { ascension: [technique], severence: [technique] } }
        : {}),
    }
    const item = starlessEyeItems().find((row) => row.id === `starless-eye-${eye}`)!
    const crown = starlessCapturedSource(eye, item, 'actor')
    const state = reconcileCombatAbilitySources(initial, [incarnation, crown]) as typeof base
    const ready = captureStarlessEcho(state, 'enemy', sampleSkill, [{ resource: 'ap', amount: 30 }])
    expect(quoteStarlessCommand(ready, eye, aim).error).toBeUndefined()
    const used = executeStarlessCommand(ready, eye, aim).state
    const invoke = (snapshot: typeof base, behaviorId: string) => {
      const behavior = incarnation.definition.behaviors.find((row) => row.id === behaviorId)!
      return commitCombatAbilityCommand({
        state: snapshot,
        actorId: 'actor',
        root: { kind: 'canonical', source: incarnation, behaviorId },
        selection: behavior.targeting?.kind === 'self' ? { kind: 'self' } : unit('enemy'),
        content: PV1F_COMBAT_CONTENT,
        context: combatAbilityCommandContext(snapshot, incarnation),
      }).state as typeof base
    }
    let next = soul === 'severence' ? invoke(used, 'soul-reversal') : used
    for (let turn = 0; turn < next.tactical.battle.combatants.length; turn++) {
      next = finishPv1fTurn(next, 'west').state
      if (next.tactical.battle.currentTurn?.combatantId === 'actor') break
    }
    const restored = JSON.parse(JSON.stringify(next)) as typeof base
    if (
      identity === 'anima' &&
      soul === 'ascension' &&
      (eye === 'ythara' || eye === 'xaeroth' || eye === 'nytharoth')
    ) {
      // The replica, position exchange and fractured tile each deny this fixture's Titan footprint.
      expect(() => invoke(restored, soul)).toThrow(/available four-tile footprint/)
      expect(readPv1fActionEconomy(restored, 'actor')?.current).toBe(100)
      expect(restored.incarnations?.actor).toBeUndefined()
      return
    }
    const active = invoke(restored, soul)
    expect(active.incarnations?.actor).toMatchObject({
      sourceInstanceId: incarnation.sourceInstanceId,
      committed: true,
      soulState: soul,
    })
    expect(active.abilityRuntime?.activeSourceIds).toContain(crown.sourceInstanceId)
    expect(readPv1fActionEconomy(active, 'actor')?.current).toBe(
      soul === 'severence' && identity === 'timevault' ? 180 : 0,
    )
  },
)
