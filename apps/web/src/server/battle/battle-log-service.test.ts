import type { BattleEventRepository } from '@aurevane/db/battle-session'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { buildBattleLogView, createBattleLogService } from './battle-log-service'
import { buildBattleLogPresentation } from '../../components/battle/battle-log-presentation'
import { buildBattleChronicle } from '../../components/battle/battle-log-chronicle-model'

const USER_ID = '11111111-1111-4111-8111-111111111111'
const SESSION_ID = '33333333-3333-4333-8333-333333333333'

describe('sanitized battle log service', () => {
  it('describes a timed pool expiry while another Barrier remains', () => {
    const view = buildBattleLogView(SESSION_ID, [
      {
        battleVersion: 2,
        eventIndex: 0,
        createdAt: '2026-10-19T14:00:00Z',
        event: {
          event: 'barrier_changed',
          reason: 'expired',
          actionId: 'barrier',
          sourceCombatantId: 'actor',
          targetCombatantId: 'ally',
          amount: -75,
          before: 175,
          after: 100,
        },
      },
    ])
    expect(view.entries[0]!.messageTemplate).toBe("{target}'s Barrier expired.")
    expect(view.entries[0]!.facts).toEqual([
      { label: '75 Barrier expired', tone: 'neutral' },
      { label: '100 Barrier remaining', tone: 'neutral' },
    ])
    expect(JSON.stringify(view)).not.toContain('shattered')
    expect(JSON.stringify(view)).not.toContain('gained')
  })
  it('describes a shattered Barrier without claiming a negative grant or absorbed HP damage', () => {
    const view = buildBattleLogView(SESSION_ID, [
      {
        battleVersion: 2,
        eventIndex: 0,
        createdAt: '2026-10-18T14:00:00Z',
        event: {
          event: 'barrier_changed',
          actionId: 'pierce',
          sourceCombatantId: 'actor',
          targetCombatantId: 'enemy',
          amount: -75,
          before: 75,
          after: 0,
        },
      },
    ])
    expect(view.entries[0]!.messageTemplate).toBe("{target}'s Barrier shattered.")
    expect(JSON.stringify(view)).not.toContain('gained')
    expect(JSON.stringify(view)).not.toContain('damage absorbed')
  })
  it('describes recorded Poison movement as a duration refresh without claiming damage', () => {
    const view = buildBattleLogView(SESSION_ID, [
      {
        battleVersion: 2,
        eventIndex: 0,
        createdAt: '2026-10-09T00:00:00Z',
        event: {
          event: 'poison_duration_refreshed',
          targetCombatantId: 'recruit:weon',
          remainingOwnerTurnEnds: 4,
        },
      },
    ])
    expect(view.entries[0]).toMatchObject({
      eventType: 'poison_duration_refreshed',
      headline: 'Poison duration refreshed',
      templateValues: { turns: '4' },
    })
    const chronicle = buildBattleChronicle(view.entries, {
      combatantNames: { 'recruit:weon': 'Weon' },
    })
    const narration = chronicle.flatMap((round) =>
      round.actors.flatMap((actor) =>
        actor.actions.flatMap((action) => action.outcomes.map((outcome) => outcome.text)),
      ),
    )
    expect(narration).toContain(
      "Weon's Poison duration reset to 4 turns after five traversed tiles",
    )
    expect(JSON.stringify(view)).not.toContain('damage_applied')
  })
  it.each([true, false, 'true', undefined])(
    'shows only a confirmed critical result: %s',
    (critical) => {
      const result = buildBattleLogView(SESSION_ID, [
        {
          battleVersion: 37,
          eventIndex: 1,
          createdAt: '2026-10-06T23:04:00Z',
          event: {
            event: 'combat_critical_resolved',
            actionId: 'basic.attack.unarmed.basic',
            sourceCombatantId: 'character:zei',
            targetCombatantId: 'recruit:weon',
            critical,
            rollBasisPoints: 47,
            criticalChanceBasisPoints: 75,
            privatePayload: 'secret',
          },
        },
      ])
      expect(result.entries).toHaveLength(critical === true ? 1 : 0)
      if (critical === true)
        expect(result.entries[0]).toMatchObject({
          eventType: 'combat_critical_resolved',
          templateValues: { outcome: 'CRITICAL' },
          actorCombatantId: 'character:zei',
          targetCombatantId: 'recruit:weon',
        })
      expect(JSON.stringify(result)).not.toMatch(/rollBasisPoints|criticalChanceBasisPoints|secret/)
    },
  )
  it.each([
    [undefined, '21 piercing damage', 'piercing'],
    ['fire', '21 fire damage'],
    ['water', '21 water damage'],
    ['storm', '21 storm damage'],
    [undefined, '21 damage'],
    ['private-unknown-element', '21 damage'],
  ])(
    'preserves only recorded canonical damage types: %s',
    (element, wording, damageKind?: string) => {
      const view = buildBattleLogView(SESSION_ID, [
        {
          battleVersion: 1,
          eventIndex: 0,
          createdAt: '2026-10-06T00:00:00Z',
          event: {
            event: 'damage_applied',
            actionId: 'cinderweaver.cinder-bolt',
            sourceCombatantId: 'character:zei',
            targetCombatantId: 'recruit:weon',
            amount: 21,
            hpAfter: 50,
            element,
            damageKind,
          },
        },
      ])
      expect(view.entries[0].message).toContain(`took ${wording}`)
      const chronicle = buildBattleChronicle(view.entries, {
        combatantNames: { 'character:zei': 'Zei', 'recruit:weon': 'Weon' },
      })
      expect(
        chronicle.flatMap((round) =>
          round.actors.flatMap((actor) =>
            actor.actions.flatMap((action) => action.outcomes.map((outcome) => outcome.text)),
          ),
        ),
      ).toContain(wording)
      const presentation = buildBattleLogPresentation(view.entries, {
        combatantNames: { 'character:zei': 'Zei', 'recruit:weon': 'Weon' },
      })
      expect(JSON.stringify(presentation)).toContain(wording)
      expect(JSON.stringify(view)).not.toContain('private-unknown-element')
    },
  )
  it('shows a resisted ordinary debuff beneath its cast without exposing RNG or suppressing damage', () => {
    const result = buildBattleLogView(
      SESSION_ID,
      [
        {
          event: 'combat_status_resistance_resolved',
          sourceCombatantId: 'character:zei',
          targetCombatantId: 'recruit:weon',
          actionId: 'skill.root',
          resisted: true,
          rollBasisPoints: 19,
          resistanceChanceBasisPoints: 1000,
          eligibleEffectOrdinals: [1],
          privatePayload: 'secret',
        },
        {
          event: 'damage_applied',
          sourceCombatantId: 'character:zei',
          targetCombatantId: 'recruit:weon',
          actionId: 'skill.root',
          amount: 14,
        },
        {
          event: 'combat_action_used',
          actorId: 'character:zei',
          actionId: 'skill.root',
          targetCombatantIds: ['recruit:weon'],
        },
        {
          event: 'combat_status_resistance_resolved',
          sourceCombatantId: 'character:zei',
          targetCombatantId: 'recruit:weon',
          actionId: 'skill.root',
          resisted: false,
        },
        {
          event: 'combat_status_resistance_resolved',
          sourceCombatantId: 'character:zei',
          targetCombatantId: 'recruit:weon',
          actionId: 'skill.root',
          resisted: 'yes',
        },
      ].map((event, eventIndex) => ({
        battleVersion: 1,
        eventIndex,
        createdAt: '2026-10-05T00:00:00Z',
        event,
      })),
    )
    expect(
      result.entries.filter((entry) => entry.eventType === 'combat_status_resistance_resolved'),
    ).toHaveLength(1)
    const chronicle = buildBattleChronicle(result.entries, {
      combatantNames: { 'character:zei': 'Zei', 'recruit:weon': 'Weon' },
    })
    const outcomes = chronicle.flatMap((round) =>
      round.actors.flatMap((actor) => actor.actions.flatMap((action) => action.outcomes)),
    )
    expect(outcomes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ text: 'Weon resists the harmful effect tags.', tone: 'benefit' }),
        expect.objectContaining({ tone: 'damage' }),
      ]),
    )
    expect(JSON.stringify(result)).not.toMatch(
      /secret|rollBasisPoints|eligibleEffectOrdinals|resistanceChanceBasisPoints/,
    )
  })

  it('retains only valid recorded pending lifetime metadata, never inferring old durations', () => {
    const entries = buildBattleLogView(
      SESSION_ID,
      [
        { remainingOwnerTurnEnds: 2 },
        { remainingRoundBoundaries: 3, durationScope: 'rounds' },
        { durationScope: 'until-removed' },
        { remainingOwnerTurnEnds: -1, remainingRoundBoundaries: '3', durationScope: 'secret' },
        {},
      ].map((timing, eventIndex) => ({
        battleVersion: 1,
        eventIndex,
        createdAt: '2026-10-04T00:00:00Z',
        event: {
          event: 'effect_pending',
          sourceCombatantId: 'character:zei',
          targetCombatantId: 'recruit:weon',
          actionId: 'skill.test',
          effectTag: 'mark',
          activationRound: 3,
          ...timing,
        },
      })),
    ).entries
    expect(entries[0].effectTiming).toEqual({ remainingOwnerTurnEnds: 2 })
    expect(entries[1].effectTiming).toEqual({
      remainingRoundBoundaries: 3,
      durationScope: 'rounds',
    })
    expect(entries[2].effectTiming).toEqual({ durationScope: 'until-removed' })
    expect(entries[3].effectTiming).toBeUndefined()
    expect(entries[4].effectTiming).toBeUndefined()
  })

  it('preserves a canonical successful summon receipt with the casting actor and source Skill', () => {
    const result = buildBattleLogView(SESSION_ID, [
      {
        battleVersion: 1,
        eventIndex: 0,
        createdAt: '2026-10-04T00:00:00Z',
        event: {
          event: 'summon_spawned',
          combatantId: 'summon:stalker',
          ownerCombatantId: 'character:zei',
          sourceSkillId: 'wildwarden.renewing-herbs',
          sourceSkillVersion: 4,
          profileId: 'summon.stalker',
          privatePayload: 'secret',
        },
      },
    ])
    expect(result.entries[0]).toMatchObject({
      eventType: 'summon_spawned',
      actorCombatantId: 'character:zei',
      targetCombatantId: 'summon:stalker',
      actionId: 'wildwarden.renewing-herbs',
    })
    expect(JSON.stringify(result)).not.toContain('secret')
  })

  it('retains periodic damage identity and source Skill without altering ordinary damage', () => {
    const entries = buildBattleLogView(
      SESSION_ID,
      [
        { statusId: 'bleed', sourceActionId: 'skill.severing-cut' },
        { statusId: 'poison', sourceActionId: 'skill.venom' },
        { statusId: 'burn', sourceActionId: 'skill.flame' },
        { statusId: 'unknown-secret', sourceActionId: 'skill.secret' },
        {},
      ].map((periodic, eventIndex) => ({
        battleVersion: 1,
        eventIndex,
        createdAt: '2026-10-04T00:00:00Z',
        event: {
          event: 'damage_applied',
          sourceCombatantId: 'character:zei',
          targetCombatantId: 'recruit:weon',
          actionId: 'skill.original',
          amount: 4,
          ...periodic,
        },
      })),
    ).entries
    expect(entries.slice(0, 3).map((entry) => [entry.periodicStatusId, entry.actionId])).toEqual([
      ['bleed', 'skill.severing-cut'],
      ['poison', 'skill.venom'],
      ['burn', 'skill.flame'],
    ])
    expect(entries[3].periodicStatusId).toBeUndefined()
    expect(entries[3].actionId).toBe('skill.original')
    expect(entries[4].periodicStatusId).toBeUndefined()
    expect(entries[4].actionId).toBe('skill.original')
  })
  it('retains actual per-target Skill accuracy receipts without exposing RNG or inventing malformed misses', () => {
    const result = buildBattleLogView(
      SESSION_ID,
      [false, true, undefined, 'false'].map((hit, eventIndex) => ({
        battleVersion: 1,
        eventIndex,
        createdAt: '2026-10-03T00:00:00.000Z',
        event: {
          event: 'combat_accuracy_resolved',
          actionId: 'skill.reflection',
          sourceCombatantId: 'character:player-1',
          targetCombatantId: 'recruit:p2-4-1',
          hit,
          hitChanceBasisPoints: 7400,
          rollBasisPoints: 8000,
          accuracyRulesVersion: 1,
        },
      })),
    )
    expect(result.entries).toHaveLength(2)
    expect(result.entries[0]).toMatchObject({
      eventType: 'combat_accuracy_resolved',
      actorCombatantId: 'character:player-1',
      targetCombatantId: 'recruit:p2-4-1',
      actionId: 'skill.reflection',
      templateValues: { outcome: 'MISSED' },
    })
    expect(result.entries[1].templateValues.outcome).toBe('HIT')
    expect(JSON.stringify(result)).not.toContain('rollBasisPoints')
    expect(JSON.stringify(result)).not.toContain('8000')
    expect(JSON.stringify(result)).not.toContain('accuracyRulesVersion')
  })

  it('carries a saved Skill miss into its own action without deriving a miss for unknown history', () => {
    const records = [
      {
        event: 'combat_accuracy_resolved',
        sourceCombatantId: 'character:player-1',
        targetCombatantId: 'recruit:p2-4-1',
        actionId: 'skill.reflection',
        hit: false,
      },
      {
        event: 'combat_action_used',
        actorId: 'character:player-1',
        targetCombatantId: 'recruit:p2-4-1',
        actionId: 'skill.reflection',
      },
    ].map((event, eventIndex) => ({
      battleVersion: 1,
      eventIndex,
      createdAt: '2026-10-03T00:00:00.000Z',
      event,
    }))
    const view = buildBattleLogView(SESSION_ID, records)
    const chronicle = buildBattleChronicle(view.entries, {
      combatantNames: { 'recruit:p2-4-1': 'Weon' },
    })
    expect(chronicle[0].actors[0].actions).toHaveLength(1)
    expect(chronicle[0].actors[0].actions[0].outcomes.map((result) => result.text)).toEqual([
      'The skill misses Weon.',
    ])
    const historical = buildBattleChronicle(
      buildBattleLogView(SESSION_ID, records.slice(1)).entries,
    )
    expect(historical[0].actors[0].actions[0].outcomes).toEqual([])
  })

  it('projects committed events into rich readable entries without returning raw resolution payloads', async () => {
    const repository: BattleEventRepository = {
      findBattleEvents: vi.fn(async () => [
        {
          battleVersion: 8,
          eventIndex: 0,
          event: {
            event: 'recruit_ai_decision',
            combatantId: 'recruit:p2-4-1',
            reason: 'close-distance',
            utility: 28,
            candidateCount: 6,
            profileId: 'recruit-weak-v1',
            profileVersion: 1,
            rulesVersion: 1,
            tieBreakSeed: 999,
          },
          createdAt: '2026-08-17T13:01:00.000Z',
        },
        {
          battleVersion: 5,
          eventIndex: 3,
          event: {
            event: 'damage_applied',
            actionId: 'basic.attack.unarmed.basic',
            sourceCombatantId: 'character:player-1',
            targetCombatantId: 'recruit:p2-4-1',
            amount: 13,
            hpBefore: 80,
            hpAfter: 67,
          },
          createdAt: '2026-08-17T13:00:00.000Z',
        },
        {
          battleVersion: 5,
          eventIndex: 2,
          event: {
            event: 'stat_driven_attack_resolved',
            actorId: 'character:player-1',
            targetId: 'recruit:p2-4-1',
            hitChanceBasisPoints: 7400,
            rollBasisPoints: 1234,
            hit: true,
            defenseKind: 'armor',
            defenseRating: 20,
            rulesVersion: 1,
          },
          createdAt: '2026-08-17T13:00:00.000Z',
        },
        {
          battleVersion: 4,
          eventIndex: 0,
          event: {
            event: 'combatant_moved',
            combatantId: 'character:player-1',
            from: { x: 2, y: 1 },
            to: { x: 3, y: 1 },
            movementCost: 1,
          },
          createdAt: '2026-08-17T12:59:00.000Z',
        },
      ]),
    }

    const result = await createBattleLogService(repository).getLog(USER_ID, SESSION_ID)

    expect(result.battleSessionId).toBe(SESSION_ID)
    expect(result.entries).toHaveLength(4)
    expect(result.entries[1]).toEqual(
      expect.objectContaining({
        battleVersion: 5,
        eventIndex: 3,
        eventType: 'damage_applied',
        message: 'Recruit took 13 damage and has 67 HP remaining.',
        messageTemplate: '{target} took {amount} damage.',
        templateValues: { amount: '13' },
        actorCombatantId: 'character:player-1',
        targetCombatantId: 'recruit:p2-4-1',
        actionId: 'basic.attack.unarmed.basic',
        actionLabel: 'Basic Attack',
        kind: 'offense',
        headline: 'Basic Attack',
        tone: 'damage',
        facts: [
          { label: '13 DMG', tone: 'damage' },
          { label: '67 HP remaining', tone: 'neutral' },
        ],
      }),
    )
    expect(result.entries[2]).toEqual(
      expect.objectContaining({
        eventType: 'stat_driven_attack_resolved',
        messageTemplate: '{actor} {action} {outcome}.',
        actorCombatantId: 'character:player-1',
        targetCombatantId: 'recruit:p2-4-1',
        actionLabel: 'Basic Attack',
        facts: [
          { label: 'HIT', tone: 'damage' },
          { label: '74% hit chance', tone: 'neutral' },
        ],
      }),
    )
    expect(result.entries[3]).toEqual(
      expect.objectContaining({
        eventType: 'combatant_moved',
        actorCombatantId: 'character:player-1',
        kind: 'movement',
        headline: 'Move',
        facts: [
          { label: '3, 2 → 4, 2', tone: 'neutral' },
          { label: '1 Move spent', tone: 'neutral' },
        ],
      }),
    )
    expect(repository.findBattleEvents).toHaveBeenCalledWith(USER_ID, SESSION_ID, 100)

    const serialized = JSON.stringify(result)
    expect(serialized).not.toContain('rollBasisPoints')
    expect(serialized).not.toContain('hpBefore')
    expect(serialized).not.toContain('hpAfter')
    expect(serialized).not.toContain('candidateCount')
    expect(serialized).not.toContain('tieBreakSeed')
    expect(serialized).not.toContain('profileId')
    expect(serialized).not.toContain('raw')
  })

  it('translates timeout and Defenseless internals into player-facing facts', async () => {
    const repository: BattleEventRepository = {
      findBattleEvents: vi.fn(async () => [
        {
          battleVersion: 10,
          eventIndex: 0,
          event: {
            event: 'pvp_turn_timed_out',
            combatantId: 'character:player-1',
            consecutiveMisses: 2,
          },
          createdAt: '2026-08-17T13:03:00.000Z',
        },
        {
          battleVersion: 10,
          eventIndex: 1,
          event: {
            event: 'pvp_lowered_guard_applied',
            combatantId: 'character:player-1',
            remainingOwnerTurnStarts: 1,
            damageTakenMultiplierBasisPoints: 25_000,
          },
          createdAt: '2026-08-17T13:03:00.000Z',
        },
      ]),
    }

    const result = await createBattleLogService(repository).getLog(USER_ID, SESSION_ID)
    const loweredGuard = result.entries.find(
      (entry) => entry.eventType === 'pvp_lowered_guard_applied',
    )
    const timeout = result.entries.find((entry) => entry.eventType === 'pvp_turn_timed_out')
    expect(loweredGuard?.facts).toEqual([
      { label: 'Defenseless', tone: 'warning' },
      { label: '1 turn', tone: 'neutral' },
      { label: 'Takes 2.5× damage', tone: 'warning' },
    ])
    expect(timeout?.facts).toEqual([{ label: '2 consecutive timeouts', tone: 'warning' }])
    const serialized = JSON.stringify(result)
    expect(serialized).toContain('2 consecutive timeouts')
    expect(serialized).not.toMatch(/\b2 misses\b/iu)
    expect(serialized).not.toContain('25000')
  })

  it('describes an added status stack instead of reducing it to a duration refresh', async () => {
    const repository: BattleEventRepository = {
      findBattleEvents: vi.fn(async () => [
        {
          battleVersion: 11,
          eventIndex: 0,
          event: {
            event: 'status_applied',
            actionId: 'basic.guard',
            sourceCombatantId: 'character:player-1',
            targetCombatantId: 'character:player-1',
            statusId: 'guarded',
            stacks: 2,
            remainingOwnerTurnStarts: 2,
            refreshed: true,
            stacked: true,
          },
          createdAt: '2026-08-17T13:04:00.000Z',
        },
      ]),
    }

    const result = await createBattleLogService(repository).getLog(USER_ID, SESSION_ID)

    expect(result.entries[0]).toEqual(
      expect.objectContaining({
        message: 'Wayfarer stacked Guard to ×2 for 2 owner-turn starts.',
        messageTemplate: "{target}'s {status} stacks to ×{stacks}.",
        templateValues: { status: 'Guard', statusChange: 'STACKED', stacks: '2' },
        facts: [
          { label: 'Guard', tone: 'benefit' },
          { label: '×2 stacks', tone: 'neutral' },
          { label: '2 turns', tone: 'neutral' },
        ],
      }),
    )
  })

  it('carries authoritative round and turn context forward into later action entries', async () => {
    const repository: BattleEventRepository = {
      findBattleEvents: vi.fn(async () => [
        {
          battleVersion: 3,
          eventIndex: 0,
          event: {
            event: 'combatant_moved',
            combatantId: 'character:player-1',
            from: { x: 0, y: 0 },
            to: { x: 1, y: 0 },
            movementCost: 1,
          },
          createdAt: '2026-08-17T13:02:00.000Z',
        },
        {
          battleVersion: 2,
          eventIndex: 0,
          event: {
            event: 'turn_started',
            combatantId: 'character:player-1',
            round: 2,
            turnNumber: 4,
          },
          createdAt: '2026-08-17T13:01:00.000Z',
        },
        {
          battleVersion: 1,
          eventIndex: 0,
          event: { event: 'round_started', round: 2 },
          createdAt: '2026-08-17T13:00:00.000Z',
        },
      ]),
    }

    const result = await createBattleLogService(repository).getLog(USER_ID, SESSION_ID)

    expect(result.entries[0]).toEqual(
      expect.objectContaining({
        eventType: 'combatant_moved',
        round: 2,
        turnNumber: 4,
      }),
    )
  })

  it('drops internal low-level events that are not useful to the player log', async () => {
    const repository: BattleEventRepository = {
      findBattleEvents: vi.fn(async () => [
        {
          battleVersion: 2,
          eventIndex: 0,
          event: { event: 'action_spent', combatantId: 'character:player-1' },
          createdAt: '2026-08-17T13:00:00.000Z',
        },
      ]),
    }

    const result = await createBattleLogService(repository).getLog(USER_ID, SESSION_ID)
    expect(result.entries).toEqual([])
  })

  it('pages through complete history, restores early round context, and never duplicates a page boundary', async () => {
    const newestPage = Array.from({ length: 100 }, (_, index) => ({
      battleVersion: 102 - index,
      eventIndex: 0,
      event: {
        event: 'combatant_moved',
        combatantId: 'character:player-1',
        from: { x: 0, y: 0 },
        to: { x: 1, y: 0 },
        movementCost: 1,
      },
      createdAt: '2026-08-17T13:02:00.000Z',
    }))
    const findBattleEvents = vi.fn(
      async (
        _userId: string,
        _battleSessionId: string,
        _limit: number,
        before?: { battleVersion: number; eventIndex: number },
      ) => {
        if (!before) return newestPage
        expect(before).toEqual({ battleVersion: 3, eventIndex: 0 })
        return [
          newestPage.at(-1)!,
          {
            battleVersion: 2,
            eventIndex: 0,
            event: {
              event: 'turn_started',
              combatantId: 'character:player-1',
              round: 1,
              turnNumber: 1,
            },
            createdAt: '2026-08-17T12:01:00.000Z',
          },
          {
            battleVersion: 1,
            eventIndex: 0,
            event: { event: 'round_started', round: 1 },
            createdAt: '2026-08-17T12:00:00.000Z',
          },
        ]
      },
    )
    const repository: BattleEventRepository = { findBattleEvents }

    const result = await createBattleLogService(repository).getLog(USER_ID, SESSION_ID)

    expect(findBattleEvents).toHaveBeenCalledTimes(2)
    expect(findBattleEvents).toHaveBeenNthCalledWith(1, USER_ID, SESSION_ID, 100)
    expect(findBattleEvents).toHaveBeenNthCalledWith(2, USER_ID, SESSION_ID, 100, {
      battleVersion: 3,
      eventIndex: 0,
    })
    expect(result.entries.some((entry) => entry.battleVersion === 1)).toBe(true)
    expect(result.entries.filter((entry) => entry.battleVersion === 3)).toHaveLength(1)
    expect(result.entries.find((entry) => entry.battleVersion === 102)).toEqual(
      expect.objectContaining({ round: 1, turnNumber: 1 }),
    )
  })
})

it('retains committed terrain conversions, expiry and failed displacement as readable facts', async () => {
  const events = [
    {
      event: 'terrain_overlay_changed',
      actionId: 'frostweaver.chilling-mist',
      sourceCombatantId: 'character:player',
      position: { x: 1, y: 2 },
      before: null,
      after: 'frozen',
      remainingRoundBoundaries: 2,
    },
    {
      event: 'terrain_overlay_changed',
      actionId: 'cinderweaver.flame-burst',
      sourceCombatantId: 'character:player',
      position: { x: 1, y: 2 },
      before: 'frozen',
      after: 'steam',
      remainingRoundBoundaries: 2,
    },
    { event: 'terrain_overlay_expired', position: { x: 1, y: 2 }, kind: 'steam' },
    {
      event: 'terrain_overlay_changed',
      actionId: 'starless-crown.nytharoth',
      sourceCombatantId: 'character:player',
      position: { x: 2, y: 2 },
      before: null,
      after: 'void',
      remainingRoundBoundaries: 3,
    },
    { event: 'terrain_overlay_expired', position: { x: 2, y: 2 }, kind: 'void' },
    {
      event: 'combatant_displaced',
      actionId: 'ironfist.rising-fist',
      sourceCombatantId: 'character:player',
      combatantId: 'recruit:one',
      from: { x: 1, y: 2 },
      to: { x: 2, y: 2 },
    },
    {
      event: 'displacement_failed',
      actionId: 'ironfist.rising-fist',
      sourceCombatantId: 'character:player',
      combatantId: 'recruit:one',
      position: { x: 1, y: 2 },
      reason: 'occupied-tile',
    },
  ]
  const log = await createBattleLogService({
    findBattleEvents: async () =>
      events.map((event, eventIndex) => ({
        event,
        eventIndex,
        battleVersion: 2,
        createdAt: '2026-09-12T00:00:00.000Z',
      })),
  }).getLog(USER_ID, SESSION_ID)
  expect(log.entries).toHaveLength(7)
  expect(log.entries[0]?.terrainChange).toEqual({
    position: { x: 1, y: 2 },
    before: null,
    after: 'frozen',
    remainingRoundBoundaries: 2,
  })
  const text = log.entries.map((entry) => entry.message).join(' ')
  expect(text).toContain('Frozen')
  expect(text).toContain('Steam')
  expect(text).toContain('Void Fracture at tile 3,3')
  expect(text).toContain('Void Fracture expired at tile 3,3')
  expect(text).toContain('2 round boundaries')
  expect(text).toContain('expired')
  expect(text).toContain('was not displaced')
  expect(text).not.toContain('occupied')
  expect(text).not.toContain('no refund')
  expect(text).not.toContain('sourceCombatantId')
})

describe('Complete battle log opening context', () => {
  const openingGuard = {
    battleVersion: 2,
    eventIndex: 0,
    event: {
      event: 'combat_action_used',
      actionId: 'basic.guard',
      actorId: 'character:player-1',
    },
    createdAt: '2026-09-13T00:00:02.000Z',
  }

  it('shows the opening Guard in round 1 and actor turn 1 before a turn marker is recorded', () => {
    const log = buildBattleLogView(SESSION_ID, [openingGuard])
    expect(log.entries[0]).toMatchObject({ round: 1, turnNumber: 1 })
    const presentation = buildBattleLogPresentation(log.entries)
    expect(presentation[0]).toMatchObject({ key: 'round:1', round: 1 })
    expect(presentation[0]?.actions[0]).toMatchObject({ round: 1, turnNumber: 1 })
    expect(presentation[0]?.actions[0]?.primary.some((part) => part.text === 'Guard')).toBe(true)
    expect(openingGuard.event).not.toHaveProperty('round')
  })

  it('does not backfill opening commands from the first marker of a later round', () => {
    const log = buildBattleLogView(SESSION_ID, [
      {
        battleVersion: 5,
        eventIndex: 0,
        event: {
          event: 'turn_started',
          round: 2,
          turnNumber: 3,
          combatantId: 'character:player-1',
        },
        createdAt: '2026-09-13T00:00:05.000Z',
      },
      openingGuard,
    ])
    expect(log.entries[1]).toMatchObject({ round: 1, turnNumber: 1 })
    expect(log.entries[0]).toMatchObject({ round: 2, turnNumber: 3 })
  })

  it('keeps opening actions in round 1 when later markers arrive, preserving boundary and terminal context', () => {
    const log = buildBattleLogView(SESSION_ID, [
      {
        battleVersion: 6,
        eventIndex: 0,
        event: { event: 'battle_completed' },
        createdAt: '2026-09-13T00:00:06.000Z',
      },
      {
        battleVersion: 5,
        eventIndex: 3,
        event: { ...openingGuard.event, actorId: 'character:player-1' },
        createdAt: '2026-09-13T00:00:05.000Z',
      },
      {
        battleVersion: 5,
        eventIndex: 2,
        event: {
          event: 'turn_started',
          round: 2,
          turnNumber: 3,
          combatantId: 'character:player-1',
        },
        createdAt: '2026-09-13T00:00:05.000Z',
      },
      {
        battleVersion: 5,
        eventIndex: 1,
        event: { event: 'round_started', round: 2 },
        createdAt: '2026-09-13T00:00:05.000Z',
      },
      {
        battleVersion: 5,
        eventIndex: 0,
        event: { event: 'turn_ended', turnNumber: 2, combatantId: 'recruit:p2-4-1' },
        createdAt: '2026-09-13T00:00:05.000Z',
      },
      {
        battleVersion: 4,
        eventIndex: 0,
        event: { ...openingGuard.event, actorId: 'recruit:p2-4-1' },
        createdAt: '2026-09-13T00:00:04.000Z',
      },
      {
        battleVersion: 3,
        eventIndex: 1,
        event: { event: 'turn_started', round: 1, turnNumber: 2, combatantId: 'recruit:p2-4-1' },
        createdAt: '2026-09-13T00:00:03.000Z',
      },
      {
        battleVersion: 3,
        eventIndex: 0,
        event: { event: 'turn_ended', turnNumber: 1, combatantId: 'character:player-1' },
        createdAt: '2026-09-13T00:00:03.000Z',
      },
      openingGuard,
    ])
    expect(
      log.entries.map(({ battleVersion, eventIndex, round, turnNumber }) => [
        battleVersion,
        eventIndex,
        round,
        turnNumber,
      ]),
    ).toEqual([
      [6, 0, 2, 3],
      [5, 3, 2, 3],
      [5, 2, 2, 3],
      [5, 1, 2, null],
      [5, 0, 1, 2],
      [4, 0, 1, 2],
      [3, 1, 1, 2],
      [3, 0, 1, 1],
      [2, 0, 1, 1],
    ])
    const actions = buildBattleLogPresentation(log.entries).flatMap((group) => group.actions)
    expect(actions.find((action) => action.battleVersion === 2)).toMatchObject({
      round: 1,
      turnNumber: 1,
    })
    expect(actions.find((action) => action.battleVersion === 5)).toMatchObject({
      round: 2,
      turnNumber: 3,
    })
  })
})

it('describes a passive Ground pulse without printing internal area identifiers', () => {
  const view = buildBattleLogView(SESSION_ID, [
    {
      battleVersion: 3,
      eventIndex: 0,
      createdAt: '2026-10-07T15:04:00Z',
      event: {
        event: 'damage_applied',
        actionId: 'ground.pulse.ground.area.1',
        sourceCombatantId: 'enemy',
        targetCombatantId: 'actor',
        amount: 23,
        hpBefore: 100,
        hpAfter: 77,
        element: 'fire',
        groundAreaId: 'ground.area.1',
      },
    },
  ])
  expect(view.entries[0]).toMatchObject({
    actionLabel: 'Ground Effect',
    templateValues: { amount: '23', element: 'fire' },
  })
  expect(view.entries[0].message).toContain('23 fire damage')
})

it('projects canonical blocked Rewind reasons without raw anchors or arbitrary strings', () => {
  const view = buildBattleLogView(SESSION_ID, [
    {
      battleVersion: 1,
      eventIndex: 0,
      createdAt: '2026-10-08T12:00:00Z',
      event: {
        event: 'combatant_rewind_blocked',
        actionId: 'chronist.rewind-step',
        combatantId: 'actor',
        reason: 'occupied',
        returnAnchor: { x: 9, y: 9 },
        private: 'secret',
      },
    },
  ])
  expect(view.entries).toHaveLength(1)
  expect(view.entries[0]!.message).toContain('occupied')
  expect(JSON.stringify(view)).not.toMatch(/secret|returnAnchor/)
})

it('projects only bounded recovery application counts on the appropriate pending tags', () => {
  const rows = [
    { effectTag: 'healing', recoveryApplications: 4 },
    { effectTag: 'mp-recovery', recoveryApplications: 1 },
    { effectTag: 'healing', recoveryApplications: 5 },
    { effectTag: 'healing', recoveryApplications: 100 },
    { effectTag: 'healing', recoveryApplications: 101 },
    { effectTag: 'damage', recoveryApplications: 4 },
  ]
  const result = buildBattleLogView(
    SESSION_ID,
    rows.map((row, eventIndex) => ({
      battleVersion: 1,
      eventIndex,
      createdAt: '2026-10-08T00:00:00Z',
      event: {
        event: 'effect_pending',
        sourceCombatantId: 'actor',
        targetCombatantId: 'enemy',
        actionId: 'skill.test',
        activationRound: 4,
        ...row,
      },
    })),
  )
  expect(result.entries.map((entry) => entry.effectTiming?.recoveryApplications)).toEqual([
    4,
    1,
    5,
    100,
    undefined,
    undefined,
  ])
  const chronicle = buildBattleChronicle(result.entries, {
    combatantNames: { actor: 'Zei', enemy: 'Weon' },
  })
  const outcomes = chronicle.flatMap((r) =>
    r.actors.flatMap((a) => a.actions.flatMap((c) => c.outcomes)),
  )
  expect(outcomes).toContainEqual(
    expect.objectContaining({
      text: 'HP Recovery: 4 applications on Weon (from round 4)',
    }),
  )
  expect(JSON.stringify(outcomes)).not.toContain('a future round')
})
it('records only authoritative administrative no contest as No rewards without ordinary abandonment attribution', () => {
  const view = buildBattleLogView(SESSION_ID, [
    {
      battleVersion: 2,
      eventIndex: 0,
      createdAt: '2026-10-20T00:00:00Z',
      event: { event: 'administrative_no_contest', outcome: 'NoContest', rewards: 'NoRewards' },
    },
  ])
  expect(view.entries[0]?.message).toBe('Encounter ended: No contest. No rewards.')
  const ordinary = buildBattleLogView(SESSION_ID, [
    {
      battleVersion: 2,
      eventIndex: 0,
      createdAt: '2026-10-20T00:00:00Z',
      event: { event: 'battle_abandoned' },
    },
  ])
  expect(ordinary.entries[0]?.message).not.toContain('No contest')
})

it('reports HP payment as a resource cost rather than damage or an unknown event', () => {
  const view = buildBattleLogView(SESSION_ID, [
    {
      battleVersion: 2,
      eventIndex: 0,
      createdAt: '2026-10-28T00:00:00Z',
      event: { event: 'hp_spent', combatantId: 'actor', amount: 12, remaining: 1 },
    },
  ])
  expect(view.entries[0]).toMatchObject({
    kind: 'resource',
    headline: 'HP',
    messageTemplate: '{actor} spent {amount} HP.',
  })
  expect(view.entries[0]!.facts).toEqual([
    { label: '−12 HP', tone: 'neutral' },
    { label: '1 left', tone: 'neutral' },
  ])
})

it('labels reflection receipts without leaking the internal status action/version into any reader', () => {
  const records = [
    {
      battleVersion: 2,
      eventIndex: 0,
      createdAt: '2026-11-01T00:00:00Z',
      event: {
        event: 'damage_applied',
        actionId: 'status.reflect.current.v1',
        sourceCombatantId: 'character:zei',
        targetCombatantId: 'recruit:weon',
        amount: 13,
        hpBefore: 90,
        hpAfter: 77,
      },
    },
  ]
  const before = JSON.stringify(records)
  const view = buildBattleLogView(SESSION_ID, records)
  expect(view.entries[0]).toMatchObject({
    actionId: 'status.reflect.current.v1',
    actionLabel: 'Reflect',
    headline: 'Reflect',
    templateValues: { amount: '13' },
  })
  const action = buildBattleChronicle(view.entries, {
    combatantNames: { 'character:zei': 'Zei', 'recruit:weon': 'Weon' },
  })[0]!.actors[0]!.actions[0]!
  expect(action.fallbackNarration).toBe('Zei reflects the damage.')
  expect(action.outcomes[0]).toMatchObject({ text: '13 damage', recipient: ' to Weon' })
  expect(JSON.stringify(records)).toBe(before)
})
