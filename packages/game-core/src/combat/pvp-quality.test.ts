import { describe, expect, it } from 'vitest'

import { createCombatEncounterState } from './actions'
import { captureCombatAbilitySource } from './combat-behavior-capture'
import { reconcileCombatAbilitySources } from './combat-behavior-runtime'
import { source } from './combat-behavior.test-utils'
import { createPendingBattle, startBattle } from './battle-state'
import { createTacticalBattleState } from './board'
import { spawnCombatSummon } from './combat-summons'
import { resolveMatureSkillVersion } from './mature-skills'
import {
  createPv1fTemporaryResources,
  executePv1fAction,
  evaluatePv1fAction,
  executePv1fMovement,
  finishPv1fTurn,
  PV1F_BASIC_ATTACK_ID,
  PV1F_GUARD_ACTION_ID,
  PV1F_ACTION_ECONOMY_RESOURCE_KEY,
} from './pv1f-action-economy'
import {
  createAiQualityResources,
  createPvpQualityResources,
  PVP_LOWERED_GUARD_STATUS_ID,
  timeoutAiTurn,
  timeoutPvpTurn,
  surrenderPvpCombatant,
} from './pvp-quality'
import {
  createCurrentStatDrivenCombatEncounterState,
  createStatDrivenCombatEncounterState,
  type StatDrivenCombatProfile,
} from './stat-driven-combat'

function profile(combatantId: string): StatDrivenCombatProfile {
  return {
    combatantId,
    provenance: {
      kind: 'character-derived',
      sourceId: `character:${combatantId}`,
      sourceRulesVersion: 2,
    },
    accuracy: 10_000,
    evasion: 0,
    armor: 0,
    ward: 0,
    jump: 1,
  }
}

function encounter(kind: 'pvp' | 'ai' = 'pvp') {
  const player = profile('player')
  const opponent = profile('opponent')
  const quality = kind === 'pvp' ? createPvpQualityResources : createAiQualityResources
  const resources = () =>
    [...createPv1fTemporaryResources(10), ...quality()].sort((left, right) =>
      left.key.localeCompare(right.key),
    )
  const battle = startBattle(
    createPendingBattle({
      battleId: `battle:${kind}-quality-test`,
      rulesVersion: 2,
      contentVersion: 2,
      rngSeed: 123_456,
      combatants: [
        {
          id: 'player',
          teamId: 'team:0',
          initiative: 20,
          baseMovementBudget: 10,
          hp: 100,
          maxHp: 100,
          mp: 20,
          maxMp: 20,
          temporaryResources: resources(),
        },
        {
          id: 'opponent',
          teamId: 'team:1',
          initiative: 10,
          baseMovementBudget: 10,
          hp: 100,
          maxHp: 100,
          mp: 20,
          maxMp: 20,
          temporaryResources: resources(),
        },
      ],
    }),
  ).state
  const tactical = createTacticalBattleState({
    battle,
    width: 2,
    height: 1,
    terrains: [{ id: 'open-ground', traversalCost: 1 }],
    tiles: [
      { position: { x: 0, y: 0 }, elevation: 0, terrainId: 'open-ground' },
      { position: { x: 1, y: 0 }, elevation: 0, terrainId: 'open-ground' },
    ],
    movementProfiles: [
      { id: 'player-ground', maxElevationStep: 1, terrainCostOverrides: [] },
      { id: 'opponent-ground', maxElevationStep: 1, terrainCostOverrides: [] },
    ],
    placements: [
      {
        combatantId: 'player',
        position: { x: 0, y: 0 },
        facing: 'east',
        movementProfileId: 'player-ground',
      },
      {
        combatantId: 'opponent',
        position: { x: 1, y: 0 },
        facing: 'west',
        movementProfileId: 'opponent-ground',
      },
    ],
  })
  return createStatDrivenCombatEncounterState(createCombatEncounterState(tactical), [
    player,
    opponent,
  ])
}

function loweredGuard(state: ReturnType<typeof encounter>, combatantId: string) {
  return state.statusState
    .find((row) => row.combatantId === combatantId)
    ?.statuses.find((status) => status.statusId === PVP_LOWERED_GUARD_STATUS_ID)
}

function expectLoweredGuardDamage(
  state: ReturnType<typeof encounter>,
  events: readonly unknown[],
  expectedEvent: string,
) {
  const playerStatus = loweredGuard(state, 'player')
  expect(playerStatus).toMatchObject({
    statusId: PVP_LOWERED_GUARD_STATUS_ID,
    stacks: 1,
  })
  expect(events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        event: expectedEvent,
        combatantId: 'player',
        damageTakenMultiplierBasisPoints: 25_000,
      }),
    ]),
  )

  const attacked = executePv1fAction(state, PV1F_BASIC_ATTACK_ID, {
    kind: 'unit',
    combatantId: 'player',
  })
  expect(attacked.state.tactical.battle.combatants.find((row) => row.id === 'player')?.hp).toBe(75)
}

describe('battle turn quality rules', () => {
  it.each(['pvp', 'ai'] as const)(
    'keeps a real Automatic defeat during %s timeout settlement terminal without facing cleanup',
    (kind) => {
      const initial = {
        ...encounter(kind),
        effectTimingPolicy: { version: 1 as const, modes: { 'lowered-guard': 'instant' as const } },
      }
      initial.tactical.battle.combatants.find((unit) => unit.id === 'player')!.hp = 10
      const automatic = captureCombatAbilitySource({
        ...source({
          id: 'idle-punishment',
          activation: 'automatic',
          costs: [{ resource: 'mp', amount: 1 }],
          requirements: { kind: 'event', eventType: 'status_applied', phase: 'after' },
          automaticTarget: { subject: 'triggering' },
          effects: [
            { id: 'hit', payload: { type: 'damage', recipient: 'primary-unit', amount: 20 } },
          ],
        }),
        ownerCombatantId: 'opponent',
      })
      const state = reconcileCombatAbilitySources(initial, [automatic]) as typeof initial
      const result = kind === 'ai' ? timeoutAiTurn(state) : timeoutPvpTurn(state)
      expect(result.state.tactical.battle.lifecycle).toBe('completed')
      expect(result.state.tactical.battle.currentTurn).toBeNull()
      expect(result.state.tactical.battle.combatants.find((unit) => unit.id === 'player')!.hp).toBe(
        0,
      )
      expect(
        result.state.tactical.battle.combatants.find((unit) => unit.id === 'opponent')!.mp,
      ).toBe(19)
      expect(
        result.events.filter((event) => (event as { event: string }).event === 'battle_completed'),
      ).toHaveLength(1)
      const names = result.events.map((event) => (event as { event: string }).event)
      // Defeat settles the original turn once; timeout cleanup adds no second end.
      expect(names.filter((name) => name === 'turn_ended')).toHaveLength(1)
      expect(names.lastIndexOf('turn_ended')).toBeLessThan(names.indexOf('battle_completed'))
      expect(result.state.capturedAbilitySources).toEqual(state.capturedAbilitySources)
    },
  )
  it.each([
    ['pvp', 'instant'],
    ['ai', 'instant'],
    ['pvp', 'next-round'],
    ['ai', 'next-round'],
  ] as const)(
    'observes the real %s timeout Lowered Guard only on its %s status settlement',
    (kind, timing) => {
      const initial = {
        ...encounter(kind),
        effectTimingPolicy: { version: 1 as const, modes: { 'lowered-guard': timing } },
      }
      const automatic = captureCombatAbilitySource({
        ...source({
          id: 'lowered-witness',
          activation: 'automatic',
          classification: 'recovery',
          attackFamily: undefined,
          costs: [{ resource: 'mp', amount: 1 }],
          requirements: {
            kind: 'all',
            children: [
              { kind: 'event', eventType: 'status_applied', phase: 'after' },
              {
                kind: 'status-presence',
                subject: 'owner',
                statusId: 'lowered-guard',
                present: true,
              },
            ],
          },
          targeting: {
            kind: 'self',
            teamPolicy: 'self',
            friendlyFire: 'allies-only',
            shape: { kind: 'single' },
            minimumRange: 0,
            maximumRange: 0,
            requiresLineOfSight: false,
            maximumElevationDifference: null,
            maximumSelections: 1,
          },
          effects: [{ id: 'heal', payload: { type: 'healing', recipient: 'actor', amount: 1 } }],
        }),
        ownerCombatantId: 'player',
      })
      const state = reconcileCombatAbilitySources(initial, [automatic]) as typeof initial
      const first = kind === 'ai' ? timeoutAiTurn(state) : timeoutPvpTurn(state)
      if (timing === 'next-round') {
        expect(
          first.events.filter(
            (event) => (event as { actionId?: string }).actionId === automatic.abilityId,
          ),
        ).toEqual([])
        expect(
          first.state.tactical.battle.combatants.find((unit) => unit.id === 'player')!.mp,
        ).toBe(20)
      }
      const out = timing === 'instant' ? first : finishPv1fTurn(first.state, 'west')
      expect(
        out.events.filter(
          (event) =>
            (event as { event: string; actionId?: string }).event === 'combat_action_used' &&
            (event as { actionId?: string }).actionId === automatic.abilityId,
        ),
      ).toEqual([expect.objectContaining({ actionId: automatic.abilityId })])
      expect(out.state.tactical.battle.combatants.find((unit) => unit.id === 'player')!.mp).toBe(19)
      if (timing === 'instant')
        expect(
          out.events.findIndex(
            (event) => (event as { actionId?: string }).actionId === automatic.abilityId,
          ),
        ).toBeLessThan(
          out.events.findIndex((event) => (event as { event: string }).event === 'turn_ended'),
        )
    },
  )

  it('terminal surrender preserves immutable source archives and clears maintained contributions without activation', () => {
    const initial = encounter()
    const ongoing = captureCombatAbilitySource({
      ...source({
        id: 'maintained',
        activation: 'ongoing',
        mode: 'modifier',
        costs: [],
        targeting: null,
        effects: [
          {
            id: 'bonus',
            payload: { type: 'damage-bonus', recipient: 'actor', multiplierBasisPoints: 15000 },
          },
        ],
      }),
      ownerCombatantId: 'opponent',
    })
    const state = reconcileCombatAbilitySources(initial, [ongoing]) as typeof initial
    expect(state.abilityRuntime!.maintained).toHaveLength(1)
    const out = surrenderPvpCombatant(JSON.parse(JSON.stringify(state)) as typeof state, 'opponent')
    expect(out.state.tactical.battle.lifecycle).toBe('completed')
    expect(out.state.capturedAbilitySources).toEqual(state.capturedAbilitySources)
    expect(out.state.abilityRuntime!.maintained).toEqual([])
    expect(Object.isFrozen(out.state.capturedAbilitySources![0]!.definition)).toBe(true)
    expect(out.state.abilityRuntime!.usage).toEqual(state.abilityRuntime!.usage)
    expect(out.state.abilityRuntime!.conditionTruth).toEqual(state.abilityRuntime!.conditionTruth)
    expect(out.events).toEqual([
      { event: 'pvp_combatant_surrendered', combatantId: 'opponent' },
      { event: 'battle_completed', winningTeamId: 'team:0' },
    ])
  })

  it('completes a team surrender while its summon is taking a turn', () => {
    const initial = encounter('ai')
    const position = { x: 2, y: 0 }
    const tactical = createTacticalBattleState({
      ...initial.tactical,
      width: 3,
      tiles: [...initial.tactical.tiles, { position, elevation: 0, terrainId: 'open-ground' }],
    })
    const state = createCurrentStatDrivenCombatEncounterState(
      { ...initial, tactical },
      initial.statBridge.combatants.map((row) => ({
        ...row,
        level: 1,
        criticalChance: 0,
        physicalPower: 20,
        mysticPower: 20,
      })),
    )
    const skill = resolveMatureSkillVersion('wildwarden.renewing-herbs', 6)!
    const spawned = spawnCombatSummon(state, {
      ownerCombatantId: 'player',
      sourceSkillId: skill.id,
      sourceSkillVersion: skill.contentVersion,
      profile: skill.summonProfile!,
      position,
      facing: 'east',
    }).state
    const summonId = spawned.effectState!.summons![0]!.combatantId
    let turn = spawned
    for (let index = 0; index < 5; index += 1) {
      const active = turn.tactical.battle.currentTurn?.combatantId
      if (active === summonId) break
      turn = finishPv1fTurn(turn, active === 'opponent' ? 'west' : 'east').state
    }
    expect(turn.tactical.battle.currentTurn?.combatantId).toBe(summonId)

    const playerSurrender = surrenderPvpCombatant(turn, 'player')
    expect(playerSurrender.state.tactical.battle.currentTurn?.combatantId).toBe(summonId)
    const summonSurrender = surrenderPvpCombatant(playerSurrender.state, summonId)
    expect(summonSurrender.state.tactical.battle.lifecycle).toBe('completed')
    expect(summonSurrender.state.tactical.battle.currentTurn).toBeNull()
    expect(summonSurrender.state.tactical.battle.combatants.map(({ id, hp }) => [id, hp])).toEqual([
      ['player', 0],
      ['opponent', 100],
    ])
    expect(summonSurrender.state.effectState?.summons).toEqual([])
    expect(summonSurrender.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ event: 'summon_defeated', combatantId: summonId }),
        { event: 'pvp_combatant_surrendered', combatantId: summonId },
        { event: 'battle_completed', winningTeamId: 'team:1' },
      ]),
    )
  })

  it.each(['pvp', 'ai'] as const)(
    'does not count a preview, rejected command or passive AP loss as %s activity',
    (kind) => {
      const initial = { ...encounter(kind), effectTimingPolicy: { version: 1 as const, modes: {} } }
      const previewed = evaluatePv1fAction(initial, PV1F_GUARD_ACTION_ID, { kind: 'self' }).prepared
      expect(() => executePv1fAction(previewed, PV1F_BASIC_ATTACK_ID, { kind: 'self' })).toThrow()
      const actor = previewed.tactical.battle.combatants.find((unit) => unit.id === 'player')!
      actor.temporaryResources = actor.temporaryResources.map((resource) =>
        resource.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY ? { ...resource, current: 90 } : resource,
      )
      const idle = kind === 'ai' ? timeoutAiTurn(previewed) : timeoutPvpTurn(previewed)
      expect(idle.events).toEqual(
        expect.arrayContaining([expect.objectContaining({ effectTag: 'lowered-guard' })]),
      )
    },
  )
  it.each(['pvp', 'ai'] as const)(
    'does not apply Lowered Guard after a successful command on a %s timeout',
    (kind) => {
      for (const actionId of [PV1F_BASIC_ATTACK_ID, PV1F_GUARD_ACTION_ID]) {
        const initial = {
          ...encounter(kind),
          effectTimingPolicy: { version: 1 as const, modes: {} },
        }
        const acted = executePv1fAction(
          initial,
          actionId,
          actionId === PV1F_BASIC_ATTACK_ID
            ? { kind: 'unit', combatantId: 'opponent' }
            : { kind: 'self' },
        ).state
        // Activity survives AP restoration; it is not inferred from current AP alone.
        const actor = acted.tactical.battle.combatants.find((unit) => unit.id === 'player')!
        actor.temporaryResources = actor.temporaryResources.map((resource) =>
          resource.key === PV1F_ACTION_ECONOMY_RESOURCE_KEY
            ? { ...resource, current: 100 }
            : resource,
        )
        const timedOut = kind === 'ai' ? timeoutAiTurn(acted) : timeoutPvpTurn(acted)
        expect(
          (timedOut.state.pendingEffects ?? []).filter(
            (pending) =>
              pending.effect.type === 'apply-status' && pending.effect.statusId === 'lowered-guard',
          ),
        ).toHaveLength(0)
        expect(loweredGuard(timedOut.state, 'player')).toBeUndefined()
        expect(timedOut.events).not.toEqual(
          expect.arrayContaining([expect.objectContaining({ effectTag: 'lowered-guard' })]),
        )
        expect(timedOut.state.tactical.battle.currentTurn?.combatantId).toBe('opponent')
      }
    },
  )

  it.each(['pvp', 'ai'] as const)(
    'does not penalize a moved %s turn, but penalizes its next idle turn',
    (kind) => {
      const initial = { ...encounter(kind), effectTimingPolicy: { version: 1 as const, modes: {} } }
      const expanded = {
        ...initial,
        tactical: createTacticalBattleState({
          ...initial.tactical,
          width: 3,
          tiles: [0, 1, 2].map((x) => ({
            position: { x, y: 0 },
            elevation: 0,
            terrainId: 'open-ground',
          })),
          placements: initial.tactical.placements.map((unit) =>
            unit.combatantId === 'opponent' ? { ...unit, position: { x: 2, y: 0 } } : unit,
          ),
        }),
      }
      const moved = executePv1fMovement(expanded, [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ]).state
      const timedOut = kind === 'ai' ? timeoutAiTurn(moved) : timeoutPvpTurn(moved)
      expect(timedOut.state.pendingEffects ?? []).toHaveLength(0)
      const returned = finishPv1fTurn(timedOut.state, 'west').state
      const idle = kind === 'ai' ? timeoutAiTurn(returned) : timeoutPvpTurn(returned)
      expect(idle.state.pendingEffects).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            effect: expect.objectContaining({ statusId: 'lowered-guard' }),
          }),
        ]),
      )
    },
  )
  it('applies one-turn Lowered Guard after every missed PvP turn', () => {
    const firstMiss = timeoutPvpTurn(encounter('pvp'))

    expectLoweredGuardDamage(firstMiss.state, firstMiss.events, 'pvp_lowered_guard_applied')
    expect(firstMiss.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          event: 'pvp_lowered_guard_applied',
          combatantId: 'player',
          remainingOwnerTurnStarts: 1,
        }),
      ]),
    )
    expect(loweredGuard(firstMiss.state, 'player')?.remainingOwnerTurnStarts).toBe(1)
  })

  it('gives ranked players one idle turn of grace and settles the next consecutive miss once', () => {
    const initial = {
      ...encounter(),
      rankedDuelPolicyVersion: 1 as const,
      effectTimingPolicy: { version: 1 as const, modes: {} },
    }
    const grace = timeoutPvpTurn(initial)
    expect(grace.state.tactical.battle.lifecycle).toBe('active')
    expect(grace.events).toContainEqual(
      expect.objectContaining({ event: 'pvp_lowered_guard_applied', combatantId: 'player' }),
    )
    const returned = finishPv1fTurn(grace.state, 'west').state
    const reloaded = JSON.parse(JSON.stringify(returned)) as typeof returned
    const forfeited = timeoutPvpTurn(reloaded)

    expect(forfeited.state.rankedDuelPolicyVersion).toBe(1)
    expect(forfeited.state.tactical.battle).toMatchObject({
      lifecycle: 'completed',
      currentTurn: null,
      turnNumber: reloaded.tactical.battle.turnNumber,
    })
    expect(forfeited.events).toContainEqual({
      event: 'ranked_duel_forfeited',
      combatantId: 'player',
    })
    expect(
      forfeited.events.filter((event) => (event as { event: string }).event === 'battle_completed'),
    ).toEqual([{ event: 'battle_completed', winningTeamId: 'team:1' }])
    expect(() => timeoutPvpTurn(forfeited.state)).toThrow('requires an active turn')
  })

  it('grants a fresh ranked grace turn after a successful action, even if that turn expires', () => {
    const initial = { ...encounter(), rankedDuelPolicyVersion: 1 as const }
    const firstMiss = timeoutPvpTurn(initial).state
    const returned = finishPv1fTurn(firstMiss, 'west').state
    const acted = executePv1fAction(returned, PV1F_BASIC_ATTACK_ID, {
      kind: 'unit',
      combatantId: 'opponent',
    }).state
    const activeTimeout = timeoutPvpTurn(acted)
    expect(activeTimeout.events).toContainEqual({
      event: 'pvp_turn_timed_out',
      combatantId: 'player',
      consecutiveMisses: 0,
      hadActivity: true,
    })
    expect(activeTimeout.events).not.toContainEqual(
      expect.objectContaining({ event: 'pvp_lowered_guard_applied' }),
    )

    const nextIdleTurn = finishPv1fTurn(activeTimeout.state, 'west').state
    const grace = timeoutPvpTurn(nextIdleTurn)
    expect(grace.state.tactical.battle.lifecycle).toBe('active')
    expect(grace.events).toContainEqual({
      event: 'pvp_turn_timed_out',
      combatantId: 'player',
      consecutiveMisses: 1,
      hadActivity: false,
    })
  })

  it('expires Lowered Guard when the combatant returns, then reapplies on another timeout', () => {
    const firstPlayerMiss = timeoutPvpTurn(encounter('pvp')).state
    const opponentMiss = timeoutPvpTurn(firstPlayerMiss).state

    expect(opponentMiss.tactical.battle.currentTurn?.combatantId).toBe('player')
    expect(loweredGuard(opponentMiss, 'player')).toBeUndefined()

    const secondPlayerMiss = timeoutPvpTurn(opponentMiss)
    expect(loweredGuard(secondPlayerMiss.state, 'player')?.remainingOwnerTurnStarts).toBe(1)
    expect(secondPlayerMiss.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ event: 'pvp_lowered_guard_applied', combatantId: 'player' }),
      ]),
    )
  })

  it('adds a Lowered Guard stack when the timed-out combatant already has the debuff', () => {
    const firstMiss = timeoutPvpTurn(encounter('pvp')).state
    const stackedInput = {
      ...firstMiss,
      statusState: firstMiss.statusState.map((row) =>
        row.combatantId === 'opponent'
          ? {
              ...row,
              statuses: [
                {
                  statusId: PVP_LOWERED_GUARD_STATUS_ID,
                  statusVersion: 1,
                  stacks: 1,
                  remainingOwnerTurnStarts: 1,
                  sourceCombatantId: 'opponent',
                },
              ],
            }
          : row,
      ),
    }

    const secondApplication = timeoutPvpTurn(stackedInput)

    expect(loweredGuard(secondApplication.state, 'opponent')).toMatchObject({
      stacks: 2,
      remainingOwnerTurnStarts: 1,
    })
    expect(secondApplication.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          event: 'status_applied',
          statusId: PVP_LOWERED_GUARD_STATUS_ID,
          stacks: 2,
          refreshed: true,
        }),
      ]),
    )

    const attacked = executePv1fAction(secondApplication.state, PV1F_BASIC_ATTACK_ID, {
      kind: 'unit',
      combatantId: 'opponent',
    })
    expect(attacked.state.tactical.battle.combatants.find((row) => row.id === 'opponent')?.hp).toBe(
      38,
    )
  })

  it('applies one-turn Lowered Guard after all six forfeits across three no-action rounds', () => {
    let state = encounter('pvp')

    for (let timeoutIndex = 0; timeoutIndex < 6; timeoutIndex += 1) {
      const timedOutCombatantId = state.tactical.battle.currentTurn?.combatantId
      expect(timedOutCombatantId).toBeDefined()
      expect(state.tactical.battle.round).toBe(Math.floor(timeoutIndex / 2) + 1)

      const previousHp = state.tactical.battle.combatants.find(
        (combatant) => combatant.id === timedOutCombatantId,
      )?.hp
      const timedOut = timeoutPvpTurn(state)
      const nextCombatantId = timedOut.state.tactical.battle.currentTurn?.combatantId

      expect(timedOut.events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            event: 'pvp_turn_timed_out',
            combatantId: timedOutCombatantId,
          }),
          expect.objectContaining({
            event: 'pvp_lowered_guard_applied',
            combatantId: timedOutCombatantId,
            remainingOwnerTurnStarts: 1,
            damageTakenMultiplierBasisPoints: 25_000,
          }),
        ]),
      )
      expect(loweredGuard(timedOut.state, timedOutCombatantId ?? '')).toMatchObject({
        stacks: 1,
        remainingOwnerTurnStarts: 1,
      })
      expect(loweredGuard(timedOut.state, nextCombatantId ?? '')).toBeUndefined()

      const attacked = executePv1fAction(timedOut.state, PV1F_BASIC_ATTACK_ID, {
        kind: 'unit',
        combatantId: timedOutCombatantId ?? '',
      })
      expect(
        attacked.state.tactical.battle.combatants.find(
          (combatant) => combatant.id === timedOutCombatantId,
        )?.hp,
      ).toBe((previousHp ?? 0) - 25)

      state = timedOut.state
    }

    expect(state.tactical.battle.round).toBe(4)
  })

  it('keeps the two-miss AI rule while limiting Lowered Guard to one turn', () => {
    const firstPlayerMiss = timeoutAiTurn(encounter('ai')).state
    expect(loweredGuard(firstPlayerMiss, 'player')).toBeUndefined()

    const opponentTurn = timeoutAiTurn(firstPlayerMiss).state
    const secondPlayerMiss = timeoutAiTurn(opponentTurn)

    expectLoweredGuardDamage(
      secondPlayerMiss.state,
      secondPlayerMiss.events,
      'ai_lowered_guard_applied',
    )
    expect(loweredGuard(secondPlayerMiss.state, 'player')?.remainingOwnerTurnStarts).toBe(1)
    expect(secondPlayerMiss.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          event: 'ai_lowered_guard_applied',
          combatantId: 'player',
          remainingOwnerTurnStarts: 1,
        }),
      ]),
    )

    const playerReturns = timeoutAiTurn(secondPlayerMiss.state).state
    expect(playerReturns.tactical.battle.currentTurn?.combatantId).toBe('player')
    expect(loweredGuard(playerReturns, 'player')).toBeUndefined()

    const nextPlayerMiss = timeoutAiTurn(playerReturns)
    expect(loweredGuard(nextPlayerMiss.state, 'player')?.remainingOwnerTurnStarts).toBe(1)
  })
})
it.each(['ai', 'pvp'] as const)(
  'penalizes the first %s AFK timeout in round 3 through the complete round 4, while manual ends remain exempt',
  (kind) => {
    let state: ReturnType<typeof encounter> = {
      ...encounter(kind),
      effectTimingPolicy: { version: 1, modes: {} },
    }
    for (let index = 0; index < 4; index += 1) {
      const finished = finishPv1fTurn(state, index % 2 === 0 ? 'east' : 'west')
      expect(finished.events).not.toEqual(
        expect.arrayContaining([expect.objectContaining({ effectTag: 'lowered-guard' })]),
      )
      expect(finished.state.pendingEffects ?? []).toHaveLength(0)
      expect(loweredGuard(finished.state, 'player')).toBeUndefined()
      state = finished.state
    }
    expect(state.tactical.battle.round).toBe(3)
    const timedOut = kind === 'ai' ? timeoutAiTurn(state) : timeoutPvpTurn(state)
    expect(timedOut.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          event: 'effect_pending',
          effectTag: 'lowered-guard',
          activationRound: 4,
          remainingOwnerTurnEnds: 1,
        }),
      ]),
    )
    expect(timedOut.state.pendingEffects).toHaveLength(1)
    expect(loweredGuard(timedOut.state, 'player')).toBeUndefined()
    const roundFour = finishPv1fTurn(timedOut.state, 'west')
    expect(roundFour.state.tactical.battle.round).toBe(4)
    expect(loweredGuard(roundFour.state, 'player')).toMatchObject({
      stacks: 1,
      remainingOwnerTurnEnds: 1,
    })
    const endedAffectedTurn = finishPv1fTurn(roundFour.state, 'east')
    expect(loweredGuard(endedAffectedTurn.state, 'player')?.remainingRoundBoundaries).toBe(1)
    expect(endedAffectedTurn.state.pendingEffects ?? []).toHaveLength(0)
    const roundFive = finishPv1fTurn(endedAffectedTurn.state, 'west').state
    expect(roundFive.tactical.battle.round).toBe(5)
    expect(loweredGuard(roundFive, 'player')).toBeUndefined()
  },
)

it('queues timeout Lowered Guard under a pinned next-round policy', () => {
  const initial = { ...encounter(), effectTimingPolicy: { version: 1, modes: {} } }
  const transition = timeoutPvpTurn(initial)
  expect(transition.events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ event: 'effect_pending', effectTag: 'lowered-guard' }),
    ]),
  )
  expect(transition.state.pendingEffects).toHaveLength(1)
})

it('applies the AFK damage vulnerability for the next affected turn when the timer ends the round', () => {
  let state = finishPv1fTurn(
    { ...encounter('ai'), effectTimingPolicy: { version: 1, modes: {} } },
    'east',
  ).state
  const timedOut = timeoutAiTurn(state)
  expect(timedOut.state.tactical.battle.round).toBe(2)
  expect(timedOut.state.pendingEffects ?? []).toHaveLength(0)
  expect(loweredGuard(timedOut.state, 'opponent')).toMatchObject({
    stacks: 1,
    remainingOwnerTurnEnds: 1,
  })
  const attacked = executePv1fAction(timedOut.state, PV1F_BASIC_ATTACK_ID, {
    kind: 'unit',
    combatantId: 'opponent',
  })
  expect(attacked.state.tactical.battle.combatants.find((row) => row.id === 'opponent')?.hp).toBe(
    75,
  )
  state = finishPv1fTurn(attacked.state, 'east').state
  expect(loweredGuard(state, 'opponent')?.remainingOwnerTurnEnds).toBe(1)
  state = finishPv1fTurn(state, 'west').state
  expect(loweredGuard(state, 'opponent')).toBeUndefined()
  const normalDamage = executePv1fAction(state, PV1F_BASIC_ATTACK_ID, {
    kind: 'unit',
    combatantId: 'opponent',
  })
  expect(
    normalDamage.state.tactical.battle.combatants.find((row) => row.id === 'opponent')?.hp,
  ).toBe(65)
})

it('runs six participant timeout boundaries with pending effects lasting full rounds', () => {
  const ids = ['player', 'opponent', 'third', 'fourth', 'fifth', 'sixth']
  const resources = [...createPv1fTemporaryResources(10), ...createPvpQualityResources()].sort(
    (a, b) => a.key.localeCompare(b.key),
  )
  const battle = startBattle(
    createPendingBattle({
      battleId: 'six-timing',
      rulesVersion: 2,
      contentVersion: 2,
      rngSeed: 123,
      combatants: ids.map((id, index) => ({
        id,
        teamId: index % 2 ? 'b' : 'a',
        initiative: 10 - index,
        baseMovementBudget: 10,
        hp: 100,
        maxHp: 100,
        mp: 20,
        maxMp: 20,
        temporaryResources: resources,
      })),
    }),
  ).state
  let initial = createStatDrivenCombatEncounterState(
    createCombatEncounterState(
      createTacticalBattleState({
        battle,
        width: 6,
        height: 1,
        terrains: [{ id: 'open', traversalCost: 1 }],
        tiles: ids.map((_, x) => ({ position: { x, y: 0 }, elevation: 0, terrainId: 'open' })),
        movementProfiles: [{ id: 'ground', maxElevationStep: 1, terrainCostOverrides: [] }],
        placements: ids.map((id, x) => ({
          combatantId: id,
          position: { x, y: 0 },
          facing: 'east' as const,
          movementProfileId: 'ground',
        })),
      }),
    ),
    ids.map(profile),
  )
  initial = { ...initial, effectTimingPolicy: { version: 1, modes: {} } }
  for (let index = 0; index < 6; index += 1) initial = timeoutPvpTurn(initial).state
  expect(initial.tactical.battle.round).toBe(2)
  expect(initial.tactical.battle.currentTurn?.combatantId).toBe('player')
  expect(loweredGuard(initial, 'player')?.remainingOwnerTurnEnds).toBe(1)
  initial = timeoutPvpTurn(initial).state
  expect(loweredGuard(initial, 'player')?.remainingRoundBoundaries).toBe(1)
  expect(loweredGuard(initial, 'opponent')?.remainingOwnerTurnEnds).toBe(1)
  for (let index = 0; index < 5; index++) initial = finishPv1fTurn(initial, 'east').state
  expect(initial.tactical.battle.round).toBe(3)
  expect(loweredGuard(initial, 'player')?.remainingRoundBoundaries).toBe(1)
  expect(loweredGuard(initial, 'opponent')).toBeUndefined()
})
