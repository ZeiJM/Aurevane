import { PV1F_GUARD_ACTION_ID } from '@aurevane/game-core/combat/pv1f-action-economy'
import type {
  BattleSessionCommitRecord,
  BattleSessionRepository,
  BattleSessionRecord,
  CommitBattleIntentInput,
  CreateBattleSessionInput,
} from '@aurevane/db/battle-session'
import type { CharacterRecord, CharacterRepository } from '@aurevane/db/character'
import {
  P2_3_COMBAT_CONTENT,
  createCombatEncounterState,
  endCombatTurn,
} from '@aurevane/game-core/combat/actions'
import { moveCurrentCombatant, selectCurrentFinalFacing } from '@aurevane/game-core/combat/board'
import { getTacticalHallArena } from '@aurevane/game-core/combat/tactical-hall-arenas'
import { createStandardBattlefieldTiles } from '@aurevane/game-core/combat/standard-battlefield'
import {
  reattachStatDrivenCombatBridge,
  type StatDrivenCombatEncounterState,
  type StatDrivenCombatResolutionEvent,
} from '@aurevane/game-core/combat/stat-driven-combat'
import { AurevaneError, StaleBattleVersionError } from '@aurevane/game-core/errors'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { buildBattleViewModel, battleSparringTeamCounts } from '@/components/battle/battle-runtime'
import { createBattleSessionService } from './battle-session-service'

const USER_ID = '11111111-1111-4111-8111-111111111111'
const CHARACTER_ID = '22222222-2222-4222-8222-222222222222'
const SESSION_ID = '33333333-3333-4333-8333-333333333333'
const IDEMPOTENCY_KEY = '44444444-4444-4444-8444-444444444444'
const CREATED_AT = '2026-08-17T01:00:00.000Z'

function characterRecord(overrides: Partial<CharacterRecord> = {}): CharacterRecord {
  return {
    id: CHARACTER_ID,
    userId: USER_ID,
    slotIndex: 0,
    rulesVersion: 1,
    name: 'Wayfarer',
    nameKey: 'wayfarer',
    presentationId: 'androgynous',
    pronounPresetId: 'they_them',
    portraitRef: 'portrait.starter.wayfarer-01',
    starterAppearanceRef: 'appearance.starter.roadworn',
    foundationDisciplineId: 'vanguard',
    might: 6,
    finesse: 6,
    vitality: 6,
    agility: 6,
    intellect: 6,
    resolve: 6,
    level: 1,
    xp: 0,
    progressionCycle: 1,
    createdAt: CREATED_AT,
    cycleStartedAt: CREATED_AT,
    lastActiveAt: CREATED_AT,
    ...overrides,
  }
}

function isStatDrivenAttackResolvedEvent(
  event: unknown,
): event is Extract<StatDrivenCombatResolutionEvent, { event: 'stat_driven_attack_resolved' }> {
  return (
    typeof event === 'object' &&
    event !== null &&
    'event' in event &&
    (event as { event?: unknown }).event === 'stat_driven_attack_resolved'
  )
}

function withFinalFacing(
  state: StatDrivenCombatEncounterState,
  facing: 'north' | 'east' | 'south' | 'west' = 'east',
): StatDrivenCombatEncounterState {
  return {
    ...state,
    tactical: selectCurrentFinalFacing(state.tactical, facing).state,
  }
}

function createCharacterRepository(character = characterRecord()) {
  const findByOwnerSlot = vi.fn(async () => character)
  const repository: CharacterRepository = {
    findByOwnerSlot,
    createBaseCharacter: vi.fn(async () => {
      throw new Error('Not used by P2.4 battle service tests.')
    }),
  }

  return { repository, findByOwnerSlot }
}

function createBattleRepository() {
  const createBattleSession = vi.fn(async (input: CreateBattleSessionInput) => ({
    replayed: false,
    result: {
      battleSessionId: SESSION_ID,
      battleVersion: 1,
      snapshot: input.initialSnapshot,
      createdAt: CREATED_AT,
    },
  }))
  const findBattleSession = vi.fn(async (): Promise<BattleSessionRecord | null> => null)
  const findBattleIntentReplay = vi.fn<BattleSessionRepository['findBattleIntentReplay']>(
    async (): Promise<BattleSessionCommitRecord | null> => null,
  )
  const commitBattleIntent = vi.fn(async (input: CommitBattleIntentInput) => ({
    replayed: false,
    result: {
      battleSessionId: input.battleSessionId,
      battleVersion: input.expectedBattleVersion + 1,
      snapshot: input.nextSnapshot,
      committedAt: CREATED_AT,
    },
  }))
  const repository: BattleSessionRepository = {
    createBattleSession,
    findBattleSession,
    findBattleIntentReplay,
    commitBattleIntent,
  }

  return {
    repository,
    createBattleSession,
    findBattleSession,
    findBattleIntentReplay,
    commitBattleIntent,
  }
}

async function createPersistedFixture(character = characterRecord(), arenaId?: 'duel-yard') {
  const characters = createCharacterRepository(character)
  const battles = createBattleRepository()
  const service = createBattleSessionService({
    characters: characters.repository,
    battles: battles.repository,
  })
  const created = await service.createSession({
    userId: USER_ID,
    characterId: character.id,
    idempotencyKey: IDEMPOTENCY_KEY,
    ...(arenaId ? { arenaId } : {}),
  })
  const createInput = battles.createBattleSession.mock.calls[0]?.[0]
  if (!createInput) throw new Error('Expected battle create input.')

  const persistedSnapshot = createInput.initialSnapshot as StatDrivenCombatEncounterState
  const battle = persistedSnapshot.tactical.battle
  const record: BattleSessionRecord = {
    battleSessionId: SESSION_ID,
    battleId: battle.battleId,
    battleVersion: 1,
    rulesVersion: battle.rulesVersion,
    contentVersion: battle.contentVersion,
    lifecycle: battle.lifecycle,
    snapshot: persistedSnapshot,
    controlledCombatantIds: [`character:${character.id}`],
    updatedAt: CREATED_AT,
  }
  return { characters, battles, service, created, persistedSnapshot, record }
}

describe('P2.4 battle session service', () => {
  it('pins opted-in hex sparring and submits a diagonal move after the rollout is disabled', async () => {
    vi.stubEnv('AUREVANE_HEX_BATTLEFIELD', '1')
    try {
      const { battles, service, created, record } = await createPersistedFixture(
        characterRecord(),
        'duel-yard',
      )
      expect(created.snapshot.tactical.topology).toBe('hex-odd-q')
      vi.stubEnv('AUREVANE_HEX_BATTLEFIELD', '0')
      expect((await createPersistedFixture()).created.snapshot.tactical.topology).toBeUndefined()
      battles.findBattleSession.mockResolvedValue(record)
      expect((await service.getSession(USER_ID, SESSION_ID)).snapshot.tactical.topology).toBe(
        'hex-odd-q',
      )
      const path = [
        { x: 1, y: 3 },
        { x: 2, y: 4 },
      ]
      const next = await service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: 1,
        idempotencyKey: '55555555-5555-4555-8555-555555555555',
        intent: { kind: 'move', path },
      })
      expect(
        next.snapshot.tactical.placements.find(
          (placement) => placement.combatantId === `character:${CHARACTER_ID}`,
        )?.position,
      ).toEqual(path[1])
      expect(next.snapshot.tactical.topology).toBe('hex-odd-q')
      expect(battles.commitBattleIntent).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('stores the starting outdoor weather and returns it on reload without reading live weather again', async () => {
    const battles = createBattleRepository()
    const readWeather = vi.fn().mockResolvedValue('rain')
    const service = createBattleSessionService({
      characters: createCharacterRepository().repository,
      battles: battles.repository,
      readWeather,
    })
    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: IDEMPOTENCY_KEY,
    })
    expect(created.snapshot).toHaveProperty('battlefieldWeather', 'rain')
    const snapshot = battles.createBattleSession.mock.calls[0]![0]
      .initialSnapshot as StatDrivenCombatEncounterState
    const { battle } = snapshot.tactical
    battles.findBattleSession.mockResolvedValue({
      battleSessionId: SESSION_ID,
      battleId: battle.battleId,
      battleVersion: 1,
      rulesVersion: battle.rulesVersion,
      contentVersion: battle.contentVersion,
      lifecycle: battle.lifecycle,
      snapshot,
      controlledCombatantIds: [`character:${CHARACTER_ID}`],
      updatedAt: CREATED_AT,
    })
    readWeather.mockResolvedValue('clear')
    expect((await service.getSession(USER_ID, SESSION_ID)).snapshot).toHaveProperty(
      'battlefieldWeather',
      'rain',
    )
    expect(readWeather).toHaveBeenCalledTimes(1)
  })

  it.each(['duel-yard', 'crossroads-court', 'terraced-yard'] as const)(
    'gives a fresh standard %s sparring battle a new mostly neutral map',
    async (arenaId) => {
      const battles = createBattleRepository()
      const service = createBattleSessionService({
        characters: createCharacterRepository().repository,
        battles: battles.repository,
      })
      const first = await service.createSession({
        userId: USER_ID,
        characterId: CHARACTER_ID,
        idempotencyKey: IDEMPOTENCY_KEY,
        arenaId,
        battleHallRecordId: 'recruit-sparring',
        allyCount: 2,
        enemyCount: 3,
      })
      const rematch = await service.createSession({
        userId: USER_ID,
        characterId: CHARACTER_ID,
        idempotencyKey: '44444444-4444-4444-8444-444444444445',
        arenaId,
        battleHallRecordId: 'recruit-sparring',
        allyCount: 2,
        enemyCount: 3,
      })
      expect(rematch.snapshot.tactical.tiles).not.toEqual(first.snapshot.tactical.tiles)
      for (const state of [first.snapshot, rematch.snapshot]) {
        expect(
          state.tactical.tiles.filter(
            (tile) => tile.terrainId === 'open-ground' && tile.elevation === 0,
          ).length,
        ).toBeGreaterThan(state.tactical.tiles.length * 0.7)
        for (const placement of state.tactical.placements) {
          expect(
            state.tactical.tiles.find(
              (tile) =>
                tile.position.x === placement.position.x &&
                tile.position.y === placement.position.y,
            ),
          ).toMatchObject({ terrainId: 'open-ground', elevation: 0 })
        }
      }
      for (const call of battles.createBattleSession.mock.calls) {
        const state = call[0].initialSnapshot as StatDrivenCombatEncounterState
        expect(state.tactical.battle.rng).toMatchObject({
          state: state.tactical.battle.rng.seed,
          draws: 0,
        })
        expect(state.tactical.tiles).toEqual(
          createStandardBattlefieldTiles({
            width: state.tactical.width,
            height: state.tactical.height,
            seed: state.tactical.battle.rng.seed,
            spawns: state.tactical.placements.map((placement) => placement.position),
          }),
        )
      }
    },
  )

  it.each([
    ['guided-fundamentals', 'duel-yard'],
    ['mastery-trial', 'terraced-yard'],
    ['movement-drill', 'basic-training-floor'],
  ] as const)(
    'preserves authored %s teaching geometry while drawing raised heights',
    async (recordId, arenaId) => {
      const service = createBattleSessionService({
        characters: createCharacterRepository().repository,
        battles: createBattleRepository().repository,
      })
      const created = await service.createSession({
        userId: USER_ID,
        characterId: CHARACTER_ID,
        idempotencyKey: IDEMPOTENCY_KEY,
        arenaId,
        battleHallRecordId: recordId,
      })
      const tiles = created.snapshot.tactical.tiles
      expect(tiles.map((tile) => ({ ...tile, elevation: tile.elevation > 0 ? 1 : 0 }))).toEqual(
        getTacticalHallArena(arenaId).tiles,
      )
      expect(tiles.every((tile) => [0, 1, 2, 3].includes(tile.elevation))).toBe(true)
    },
  )

  it.each([0, 1, 2])(
    'creates every supported two-team sparring setup with %s allies',
    async (allyCount) => {
      for (const arenaId of ['duel-yard', 'crossroads-court', 'terraced-yard'] as const) {
        for (let enemyCount = 1; enemyCount <= 5 - allyCount; enemyCount++) {
          const characters = createCharacterRepository(),
            battles = createBattleRepository()
          const service = createBattleSessionService({
            characters: characters.repository,
            battles: battles.repository,
          })
          const result = await service.createSession({
            userId: USER_ID,
            characterId: CHARACTER_ID,
            idempotencyKey: IDEMPOTENCY_KEY,
            arenaId,
            battleHallRecordId: 'recruit-sparring',
            allyCount,
            enemyCount,
          })
          const state = result.snapshot,
            combatants = state.tactical.battle.combatants
          expect(combatants).toHaveLength(1 + allyCount + enemyCount)
          expect(battleSparringTeamCounts(result)).toEqual({ allyCount, enemyCount })
          expect(combatants.filter((c) => c.teamId === 'players')).toHaveLength(1 + allyCount)
          expect(combatants.filter((c) => c.teamId === 'opponents')).toHaveLength(enemyCount)
          expect(new Set(combatants.map((c) => c.teamId)).size).toBe(2)
          const view = buildBattleViewModel(result, {
            kind: 'pve',
            playerName: 'Wayfarer',
            playerLevel: 1,
            playerPortraitAssetId: 'character.adventure.male-01',
            playerProfileImageUrl: null,
          })
          expect(view.participants.filter((p) => p.teamIndex === 0)).toHaveLength(1 + allyCount)
          expect(view.participants.filter((p) => p.teamIndex === 1)).toHaveLength(enemyCount)
          expect(new Set(view.participants.map((p) => `${p.teamIndex}:${p.seatIndex}`)).size).toBe(
            combatants.length,
          )

          const positions = state.tactical.placements.map((p) => `${p.position.x}:${p.position.y}`)
          expect(new Set(positions).size).toBe(combatants.length)
          expect(state.statBridge.combatants).toHaveLength(combatants.length)
          expect(battles.createBattleSession.mock.calls[0]?.[0].participants).toHaveLength(
            combatants.length,
          )
          expect(
            state.tactical.placements.every(
              (p) =>
                p.position.x >= 0 &&
                p.position.x < state.tactical.width &&
                p.position.y >= 0 &&
                p.position.y < state.tactical.height,
            ),
          ).toBe(true)
        }
      }
    },
  )
  it('rejects forged over-capacity or non-sparring team setups before persistence', async () => {
    const characters = createCharacterRepository(),
      battles = createBattleRepository()
    const service = createBattleSessionService({
      characters: characters.repository,
      battles: battles.repository,
    })
    for (const extra of [
      { allyCount: 2, enemyCount: 4 },
      { allyCount: 3, enemyCount: 1 },
      { allyCount: 1, enemyCount: 1, battleHallRecordId: 'guided-fundamentals' as const },
    ]) {
      await expect(
        service.createSession({
          userId: USER_ID,
          characterId: CHARACTER_ID,
          idempotencyKey: IDEMPOTENCY_KEY,
          ...extra,
        }),
      ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
    }
    expect(battles.createBattleSession).not.toHaveBeenCalled()
  })
  it('creates authority state from persisted Phase 1 stats without exposing deterministic RNG', async () => {
    const characters = createCharacterRepository()
    const battles = createBattleRepository()
    const service = createBattleSessionService({
      characters: characters.repository,
      battles: battles.repository,
    })

    const result = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: IDEMPOTENCY_KEY,
    })

    expect(characters.findByOwnerSlot).toHaveBeenCalledWith(USER_ID, 0)
    expect(battles.createBattleSession).toHaveBeenCalledTimes(1)

    const input = battles.createBattleSession.mock.calls[0]?.[0]
    if (!input) throw new Error('Expected battle create input.')

    expect(input).toMatchObject({
      actorKey: USER_ID,
      userId: USER_ID,
      rulesVersion: 3,
      contentVersion: 2,
      participants: [
        {
          combatantId: `character:${CHARACTER_ID}`,
          participantRole: 'player',
          characterId: CHARACTER_ID,
        },
        {
          combatantId: 'recruit:p2-4-1',
          participantRole: 'opponent',
          characterId: null,
        },
      ],
    })
    expect(input.battleId).toMatch(/^battle:/)
    expect(input.requestFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/)

    const persistedSnapshot = input.initialSnapshot as StatDrivenCombatEncounterState
    expect(persistedSnapshot.statBalancePolicyVersion).toBe(1)
    expect(persistedSnapshot.effectStackingPolicyVersion).toBe(1)
    expect(result.snapshot.effectStackingPolicyVersion).toBe(1)
    expect(result.snapshot.percentageDotPolicyVersion).toBe(1)
    expect(result.snapshot.dotTriggerPolicyVersion).toBe(2)
    expect(result.snapshot.groundEffectPolicyVersion).toBe(1)
    expect(result.snapshot.frozenGroundPolicyVersion).toBe(1)
    expect(result.snapshot.airbornePolicyVersion).toBe(1)
    expect(result.snapshot.airborneJumpPolicyVersion).toBe(1)
    expect(result.snapshot.elementalDamagePolicyVersion).toBe(2)
    expect(result.snapshot.dynamicInitiativePolicyVersion).toBe(1)
    expect(result.snapshot.healingDownPolicyVersion).toBe(1)
    expect(result.snapshot.conditionalDamageRoundingPolicyVersion).toBe(1)
    expect(persistedSnapshot.conditionalDamageRoundingPolicyVersion).toBe(1)
    expect(result.snapshot.blindsideActivationPolicyVersion).toBe(1)
    expect(result.snapshot.displacementPolicyVersion).toBe(1)
    const player = persistedSnapshot.tactical.battle.combatants.find(
      (combatant) => combatant.id === `character:${CHARACTER_ID}`,
    )
    const playerProfile = persistedSnapshot.statBridge.combatants.find(
      (profile) => profile.combatantId === `character:${CHARACTER_ID}`,
    )
    const recruitProfile = persistedSnapshot.statBridge.combatants.find(
      (profile) => profile.combatantId === 'recruit:p2-4-1',
    )
    const playerPlacement = persistedSnapshot.tactical.placements.find(
      (placement) => placement.combatantId === `character:${CHARACTER_ID}`,
    )
    const playerMovementProfile = persistedSnapshot.tactical.movementProfiles.find(
      (profile) => profile.id === playerPlacement?.movementProfileId,
    )

    expect(persistedSnapshot.tactical.battle.rng.seed).toBeGreaterThan(0)
    expect(persistedSnapshot.tactical.battle.rng.seed).toBeLessThanOrEqual(0xffff_ffff)
    expect(persistedSnapshot.tactical.battle.lifecycle).toBe('active')
    expect(player).toMatchObject({
      initiative: 23,
      baseMovementBudget: 2,
      hp: 143,
      maxHp: 143,
      mp: 73,
      maxMp: 73,
    })
    expect(playerProfile).toMatchObject({
      provenance: {
        kind: 'character-derived',
        sourceId: `character:${CHARACTER_ID}`,
        sourceRulesVersion: 5,
      },
      accuracy: 8_875,
      evasion: 375,
      armor: 52,
      ward: 52,
      jump: 0,
      criticalChance: 225,
      statusResistance: 150,
    })
    expect(recruitProfile).toMatchObject({
      provenance: { kind: 'scenario' },
      level: 1,
      physicalPower: 50,
      mysticPower: 50,
      criticalChance: 187,
      statusResistance: 125,
    })
    expect(playerMovementProfile?.maxElevationStep).toBe(0)
    expect([1, 2, 3]).toContain(
      persistedSnapshot.tactical.tiles.find(
        (tile) => tile.position.x === 2 && tile.position.y === 0,
      )?.elevation,
    )
    expect(persistedSnapshot.tactical.battle.rng.draws).toBe(0)
    expect(persistedSnapshot.tactical.placements).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          combatantId: `character:${CHARACTER_ID}`,
          position: { x: 0, y: 1 },
        }),
        expect.objectContaining({
          combatantId: 'recruit:p2-4-1',
          position: { x: 4, y: 1 },
        }),
      ]),
    )
    expect(result).toMatchObject({
      battleSessionId: SESSION_ID,
      battleVersion: 1,
      replayed: false,
    })
    expect(result.snapshot.statBridge.rulesVersion).toBe(4)
    expect(result.snapshot.tactical.battle).not.toHaveProperty('rng')
  })

  it.each([
    ['duel-yard', 9, 63],
    ['crossroads-court', 12, 84],
    ['terraced-yard', 15, 105],
  ] as const)('creates new %s sparring sessions with seven rows', async (arenaId, width, count) => {
    const characters = createCharacterRepository()
    const battles = createBattleRepository()
    const service = createBattleSessionService({
      characters: characters.repository,
      battles: battles.repository,
    })
    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: IDEMPOTENCY_KEY,
      arenaId,
      battleHallRecordId: 'recruit-sparring',
    })
    expect(created.snapshot.tactical).toMatchObject({ width, height: 7 })
    expect(created.snapshot.tactical.tiles).toHaveLength(count)
  })

  it.each([
    ['crossroads-court', 7, 49],
    ['terraced-yard', 11, 77],
  ] as const)(
    'loads historical %s geometry without replacing it with the current arena',
    async (arenaId, width, count) => {
      const fixture = await createPersistedFixture()
      const historical = structuredClone(fixture.persistedSnapshot)
      historical.tactical = {
        ...historical.tactical,
        width,
        height: 7,
        tiles: Array.from({ length: count }, (_, index) => ({
          position: { x: index % width, y: Math.floor(index / width) },
          elevation: 0,
          terrainId: 'open-ground',
        })),
      }
      historical.statBridge = {
        ...historical.statBridge,
        combatants: historical.statBridge.combatants.map((profile) =>
          profile.provenance.kind === 'scenario'
            ? {
                ...profile,
                provenance: {
                  ...profile.provenance,
                  sourceId: `scenario:p2-7-recruit:${arenaId}:recruit-sparring:standard`,
                },
              }
            : profile,
        ),
      }
      fixture.battles.findBattleSession.mockResolvedValue({
        ...fixture.record,
        snapshot: historical,
      })
      const loaded = await fixture.service.getSession(USER_ID, SESSION_ID)
      expect(loaded.snapshot.tactical).toMatchObject({ width, height: 7 })
      expect(loaded.snapshot.tactical.tiles).toEqual(historical.tactical.tiles)
      expect(loaded.snapshot.tactical.placements).toEqual(historical.tactical.placements)
      expect(fixture.record.snapshot).toEqual(fixture.persistedSnapshot)
    },
  )

  it('owns Battle Hall AI difficulty and the Mastery Trial arena on the server', async () => {
    const characters = createCharacterRepository()
    const battles = createBattleRepository()
    const service = createBattleSessionService({
      characters: characters.repository,
      battles: battles.repository,
    })

    const cases = [
      {
        recordId: 'recruit-sparring' as const,
        proposedArenaId: 'duel-yard' as const,
        expectedArenaId: 'duel-yard' as const,
        proposedDifficulty: 'easy' as const,
        expectedDifficulty: 'high',
        idempotencyKey: '11111111-2222-4333-8444-555555555551',
      },
      {
        recordId: 'mastery-trial' as const,
        proposedArenaId: 'crossroads-court' as const,
        expectedArenaId: 'terraced-yard' as const,
        proposedDifficulty: 'standard' as const,
        expectedDifficulty: 'high',
        idempotencyKey: '11111111-2222-4333-8444-555555555552',
      },
      {
        recordId: 'guided-fundamentals' as const,
        proposedArenaId: 'crossroads-court' as const,
        expectedArenaId: 'duel-yard' as const,
        proposedDifficulty: 'high' as const,
        expectedDifficulty: 'easy',
        idempotencyKey: '11111111-2222-4333-8444-555555555553',
      },
    ]

    for (const testCase of cases) {
      await service.createSession({
        userId: USER_ID,
        characterId: CHARACTER_ID,
        arenaId: testCase.proposedArenaId,
        aiDifficulty: testCase.proposedDifficulty,
        battleHallRecordId: testCase.recordId,
        idempotencyKey: testCase.idempotencyKey,
      })

      const input = battles.createBattleSession.mock.calls.at(-1)?.[0]
      if (!input) throw new Error('Expected battle create input.')

      const state = input.initialSnapshot as StatDrivenCombatEncounterState
      if (testCase.recordId === 'guided-fundamentals') {
        expect(state.tactical).toMatchObject({ width: 9, height: 7 })
        expect(state.tactical.tiles).toHaveLength(63)
        const player = state.tactical.battle.combatants.find(
          (row) => row.id === `character:${CHARACTER_ID}`,
        )!
        expect(player.hp).toBe(Math.max(1, Math.floor(player.maxHp * 0.75)))
      }
      const recruitProfile = state.statBridge.combatants.find(
        (profile) => profile.combatantId === 'recruit:p2-4-1',
      )
      expect(recruitProfile?.provenance.sourceId).toBe(
        `scenario:p2-7-recruit:${testCase.expectedArenaId}:${testCase.recordId}:${testCase.expectedDifficulty}`,
      )
    }
  })

  it('changes authoritative combat and reliability values for a different legal character build', async () => {
    const character = characterRecord({ might: 5, finesse: 9, intellect: 5, resolve: 5 })
    const { battles } = await createPersistedFixture(character)
    const input = battles.createBattleSession.mock.calls[0]?.[0]
    if (!input) throw new Error('Expected battle create input.')

    const state = input.initialSnapshot as StatDrivenCombatEncounterState
    const player = state.tactical.battle.combatants.find(
      (combatant) => combatant.id === `character:${CHARACTER_ID}`,
    )
    const profile = state.statBridge.combatants.find(
      (candidate) => candidate.combatantId === `character:${CHARACTER_ID}`,
    )

    expect(player).toMatchObject({
      initiative: 23,
      baseMovementBudget: 2,
      hp: 143,
      maxHp: 143,
      mp: 64,
      maxMp: 64,
    })
    expect(profile).toMatchObject({
      accuracy: 9_062,
      evasion: 375,
      armor: 52,
      ward: 50,
      jump: 0,
    })
  })

  it('uses the derived Movement stat as the authoritative player movement budget up to its cap', async () => {
    const character = characterRecord({
      foundationDisciplineId: 'farstrider',
      agility: 55,
      level: 50,
    })
    const { persistedSnapshot } = await createPersistedFixture(character)
    const player = persistedSnapshot.tactical.battle.combatants.find(
      (combatant) => combatant.id === `character:${CHARACTER_ID}`,
    )
    const recruit = persistedSnapshot.tactical.battle.combatants.find(
      (combatant) => combatant.id === 'recruit:p2-4-1',
    )

    expect(player?.baseMovementBudget).toBe(4)
    expect(persistedSnapshot.tactical.battle.currentTurn?.movementRemaining).toBe(4)
    expect(recruit?.baseMovementBudget).toBe(2)
  })

  it('resolves a legal move on the server before persisting the next snapshot', async () => {
    const { battles, service, record } = await createPersistedFixture()
    battles.findBattleSession.mockResolvedValue(record)

    const result = await service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '55555555-5555-4555-8555-555555555555',
      intent: {
        kind: 'move',
        path: [
          { x: 0, y: 1 },
          { x: 1, y: 1 },
        ],
      },
    })

    expect(battles.commitBattleIntent).toHaveBeenCalledTimes(1)
    const commit = battles.commitBattleIntent.mock.calls[0]?.[0]
    if (!commit) throw new Error('Expected battle commit input.')

    expect(commit.expectedBattleVersion).toBe(1)
    expect(commit.events.length).toBeGreaterThan(0)
    expect(commit.nextSnapshot).not.toBe(record.snapshot)
    expect((commit.nextSnapshot as StatDrivenCombatEncounterState).tactical.battle).toHaveProperty(
      'rng',
    )
    expect(result.battleVersion).toBe(2)
    expect(result.snapshot.tactical.battle).not.toHaveProperty('rng')
    expect(
      result.snapshot.tactical.placements.find(
        (placement) => placement.combatantId === `character:${CHARACTER_ID}`,
      )?.position,
    ).toEqual({ x: 1, y: 1 })
  })

  it('rejects contiguous movement beyond the character Movement stat even when AP is available', async () => {
    const { battles, service, record } = await createPersistedFixture()
    battles.findBattleSession.mockResolvedValue(record)

    await expect(
      service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: 1,
        idempotencyKey: '59595959-5959-4595-8595-595959595959',
        intent: {
          kind: 'move',
          path: [
            { x: 0, y: 1 },
            { x: 1, y: 1 },
            { x: 2, y: 1 },
            { x: 3, y: 1 },
          ],
        },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  })

  it('uses authoritative stat reliability and RNG when resolving a basic attack', async () => {
    const character = characterRecord({
      foundationDisciplineId: 'farstrider',
      agility: 55,
      level: 50,
    })
    const { battles, service, record, persistedSnapshot } = await createPersistedFixture(character)
    const positioned = moveCurrentCombatant(persistedSnapshot.tactical, [
      { x: 0, y: 1 },
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ])
    const adjacentSnapshot = reattachStatDrivenCombatBridge(
      createCombatEncounterState(positioned.state, persistedSnapshot.statusState),
      persistedSnapshot.statBridge,
    )
    battles.findBattleSession.mockResolvedValue({ ...record, snapshot: adjacentSnapshot })

    const result = await service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '52525252-5252-4525-8525-525252525252',
      intent: {
        kind: 'action',
        actionId: 'basic.attack.unarmed.basic',
        target: { kind: 'unit', combatantId: 'recruit:p2-4-1' },
      },
    })

    const actionCommit = battles.commitBattleIntent.mock.calls[0]?.[0]
    if (!actionCommit) throw new Error('Expected action commit input.')
    const nextState = actionCommit.nextSnapshot as StatDrivenCombatEncounterState

    const attackResolution = actionCommit.events.find(isStatDrivenAttackResolvedEvent)
    expect(attackResolution).toMatchObject({
      event: 'stat_driven_attack_resolved',
      actorId: `character:${CHARACTER_ID}`,
      targetId: 'recruit:p2-4-1',
      hitChanceBasisPoints: 8_563,
      defenseKind: 'armor',
      defenseRating: 50,
      rulesVersion: 4,
    })

    if (attackResolution?.event === 'stat_driven_attack_resolved' && attackResolution.hit) {
      expect(nextState.tactical.battle.rng.draws).toBe(2)
      expect(actionCommit.events).toContainEqual(
        expect.objectContaining({
          event: 'combat_critical_resolved',
          sourceCombatantId: `character:${CHARACTER_ID}`,
          targetCombatantId: 'recruit:p2-4-1',
          criticalChanceBasisPoints: 225,
          criticalRulesVersion: 1,
        }),
      )
    } else {
      expect(nextState.tactical.battle.rng.draws).toBe(1)
      expect(actionCommit.events).not.toContainEqual(
        expect.objectContaining({ event: 'combat_critical_resolved' }),
      )
    }
    expect(result.battleVersion).toBe(2)
    expect(result.snapshot.tactical.battle).not.toHaveProperty('rng')
  })

  it('uses persisted control mapping instead of team membership for turn ownership', async () => {
    const { battles, service, persistedSnapshot, record } = await createPersistedFixture()
    const opponentTurn = reattachStatDrivenCombatBridge(
      endCombatTurn(withFinalFacing(persistedSnapshot), P2_3_COMBAT_CONTENT).state,
      persistedSnapshot.statBridge,
    )
    const teamSpoofedOpponentTurn: StatDrivenCombatEncounterState = {
      ...opponentTurn,
      tactical: {
        ...opponentTurn.tactical,
        battle: {
          ...opponentTurn.tactical.battle,
          combatants: opponentTurn.tactical.battle.combatants.map((combatant) =>
            combatant.id === 'recruit:p2-4-1' ? { ...combatant, teamId: 'players' } : combatant,
          ),
        },
      },
    }
    battles.findBattleSession.mockResolvedValue({ ...record, snapshot: teamSpoofedOpponentTurn })

    await expect(
      service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: 1,
        idempotencyKey: '56565656-5656-4565-8565-565656565656',
        intent: { kind: 'end-turn' },
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  })

  it('fails closed when the persisted control projection references an unknown combatant', async () => {
    const { battles, service, record } = await createPersistedFixture()
    battles.findBattleSession.mockResolvedValue({
      ...record,
      controlledCombatantIds: ['combatant:missing'],
    })

    await expect(service.getSession(USER_ID, SESSION_ID)).rejects.toMatchObject({
      code: 'PERSISTENCE_UNAVAILABLE',
    })
  })

  it('fails closed when the persisted stat bridge loses a combatant profile', async () => {
    const { battles, service, record, persistedSnapshot } = await createPersistedFixture()
    battles.findBattleSession.mockResolvedValue({
      ...record,
      snapshot: {
        ...persistedSnapshot,
        statBridge: {
          ...persistedSnapshot.statBridge,
          combatants: persistedSnapshot.statBridge.combatants.filter(
            (profile) => profile.combatantId !== 'recruit:p2-4-1',
          ),
        },
      },
    })

    await expect(service.getSession(USER_ID, SESSION_ID)).rejects.toMatchObject({
      code: 'PERSISTENCE_UNAVAILABLE',
    })
  })

  it('rejects an illegal client-proposed move before persistence', async () => {
    const { battles, service, record } = await createPersistedFixture()
    battles.findBattleSession.mockResolvedValue(record)

    await expect(
      service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: 1,
        idempotencyKey: '66666666-6666-4666-8666-666666666666',
        intent: {
          kind: 'move',
          path: [
            { x: 0, y: 1 },
            { x: 4, y: 1 },
          ],
        },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  })

  it('uses the historical fingerprint for an omitted or empty Manual modifier set on a stale replay', async () => {
    const { battles, service, record, persistedSnapshot } = await createPersistedFixture()
    battles.findBattleSession.mockResolvedValue({ ...record, battleVersion: 2 })
    battles.findBattleIntentReplay.mockResolvedValue({
      battleSessionId: SESSION_ID,
      battleVersion: 2,
      snapshot: persistedSnapshot,
      committedAt: CREATED_AT,
    })
    const intent = {
      kind: 'action' as const,
      actionId: PV1F_GUARD_ACTION_ID,
      target: { kind: 'self' as const },
    }
    const command = {
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '77777777-7777-4777-8777-777777777777',
      intent,
    }
    await service.submitIntent(command)
    await service.submitIntent({ ...command, intent: { ...intent, manualModifiers: [] } })
    expect(battles.findBattleIntentReplay.mock.calls[1]![0].requestFingerprint).toBe(
      battles.findBattleIntentReplay.mock.calls[0]![0].requestFingerprint,
    )
    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  })

  it('replays an old player-intent retry even after the battle advances to an opponent turn', async () => {
    const { battles, service, record, persistedSnapshot } = await createPersistedFixture()
    const opponentTurn = reattachStatDrivenCombatBridge(
      endCombatTurn(withFinalFacing(persistedSnapshot), P2_3_COMBAT_CONTENT).state,
      persistedSnapshot.statBridge,
    )
    battles.findBattleSession.mockResolvedValue({
      ...record,
      battleVersion: 2,
      snapshot: opponentTurn,
    })
    battles.findBattleIntentReplay.mockResolvedValue({
      battleSessionId: SESSION_ID,
      battleVersion: 2,
      snapshot: persistedSnapshot,
      committedAt: CREATED_AT,
    })

    const result = await service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '77777777-7777-4777-8777-777777777777',
      intent: { kind: 'end-turn' },
    })

    expect(result).toMatchObject({ battleVersion: 2, replayed: true })
    expect(result.snapshot.tactical.battle).not.toHaveProperty('rng')
    expect(battles.findBattleIntentReplay).toHaveBeenCalledWith(
      expect.objectContaining({
        actorKey: USER_ID,
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        idempotencyKey: '77777777-7777-4777-8777-777777777777',
      }),
    )
    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  })

  it('surfaces the authoritative version for an unused stale request without mutating persistence', async () => {
    const { battles, service, record } = await createPersistedFixture()
    battles.findBattleSession.mockResolvedValue({ ...record, battleVersion: 3 })

    await expect(
      service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: 1,
        idempotencyKey: '88888888-8888-4888-8888-888888888888',
        intent: { kind: 'end-turn' },
      }),
    ).rejects.toMatchObject({
      code: 'STALE_VERSION',
      currentVersion: 3,
    })
    expect(battles.findBattleIntentReplay).toHaveBeenCalledTimes(1)
    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  })

  it('uses Aurevane errors for rejected authority requests', () => {
    expect(new StaleBattleVersionError(2)).toBeInstanceOf(AurevaneError)
  })
})

it.each([undefined, 'independent-highest'] as const)(
  'pins Owner elevation chances (%s) at creation and never consults them when reloading a saved battle',
  async (model) => {
    const characters = createCharacterRepository()
    const battles = createBattleRepository()
    const policy = {
      ...(model ? { model } : {}),
      version: 9,
      level1BasisPoints: 0,
      level2BasisPoints: 0,
      level3BasisPoints: 10000,
    }
    const readElevationPolicy = vi.fn(async () => policy)
    const service = createBattleSessionService({
      characters: characters.repository,
      battles: battles.repository,
      readElevationPolicy,
    })
    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: IDEMPOTENCY_KEY,
      arenaId: 'duel-yard',
    })
    expect(created.snapshot.battlefieldElevationPolicy).toEqual(policy)
    expect(created.snapshot.tactical.tiles.some((tile) => tile.elevation > 0)).toBe(true)
    expect(
      created.snapshot.tactical.tiles
        .filter((tile) => tile.elevation > 0)
        .every((tile) => tile.elevation === 3),
    ).toBe(true)
    const persistedSnapshot = battles.createBattleSession.mock.calls[0]![0]
      .initialSnapshot as StatDrivenCombatEncounterState
    const record: BattleSessionRecord = {
      battleSessionId: SESSION_ID,
      battleId: created.snapshot.tactical.battle.battleId,
      battleVersion: 1,
      rulesVersion: created.snapshot.tactical.battle.rulesVersion,
      contentVersion: created.snapshot.tactical.battle.contentVersion,
      lifecycle: created.snapshot.tactical.battle.lifecycle,
      snapshot: persistedSnapshot,
      controlledCombatantIds: [`character:${CHARACTER_ID}`],
      updatedAt: CREATED_AT,
    }
    battles.findBattleSession.mockResolvedValueOnce(record)
    readElevationPolicy.mockRejectedValue(new Error('current policy is unavailable'))
    const loaded = await service.getSession(USER_ID, SESSION_ID)
    expect(loaded.snapshot.tactical.tiles).toEqual(created.snapshot.tactical.tiles)
    expect(loaded.snapshot.battlefieldElevationPolicy).toEqual(policy)
    expect(readElevationPolicy).toHaveBeenCalledTimes(1)
  },
)
