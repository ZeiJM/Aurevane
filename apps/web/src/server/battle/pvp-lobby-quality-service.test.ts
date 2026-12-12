import { battleSourceHash } from './battle-source-authority'
import { validateStatDrivenCombatEncounterState } from '@aurevane/game-core/combat/stat-driven-combat'
import type { CharacterRecord } from '@aurevane/db/character'
import type { BattleSessionRecord, BattleSessionRepository } from '@aurevane/db/battle-session'
import { readCombatBuildSnapshot } from '@aurevane/game-core/combat/build-snapshot'
import { defaultBasicSkills } from '@aurevane/game-core/combat/combat-basic-actions'
import type { BattleEquipmentCapture } from '@aurevane/game-core/combat/combat-equipment'
import { effectiveCombatStatProfile } from '@aurevane/game-core/combat/combat-stat-bonuses'
import { resolveMatureSkillVersion } from '@aurevane/game-core/combat/mature-skills'
import { surrenderPvpCombatant, timeoutPvpTurn } from '@aurevane/game-core/combat/pvp-quality'
import { readPv1fActionEconomy } from '@aurevane/game-core/combat/pv1f-action-economy'
import { createStandardBattlefieldTiles } from '@aurevane/game-core/combat/standard-battlefield'
import { starterItemDefinitions } from '@aurevane/game-core/content/starter-items'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  sourceProof: 'none' as 'none' | 'current' | 'stale',
  canonicalStartup: false,
  globalTiming: false,
  captureAtomic: false,
  timingReads: 0,
  createdRpc: '',
  withEquipment: false,
  groundSkill: false,
  elevationPolicy: {
    version: 1,
    level1BasisPoints: 6000,
    level2BasisPoints: 3000,
    level3BasisPoints: 1000,
  },
  mapSize: 'medium' as 'small' | 'medium' | 'large',
  terrainBias: 'neutral' as 'less' | 'neutral' | 'more',
  elevationBias: 'neutral' as 'less' | 'neutral' | 'more',
  createdBattleArgs: null as Record<string, unknown> | null,
}))

vi.mock('server-only', () => ({}))

vi.mock('@/server/combat/combat-content-resolver', async () => {
  const { startupEssence } = await import('./battle-startup.test-utils')
  const { resolveMatureSkillVersion: resolve } =
    await import('@aurevane/game-core/combat/mature-skills')
  return {
    createServerCombatContentResolver: () => {
      const resolver = {
        resolveCurrentSkillDefinition: async (skillId: string) => resolve(skillId),
        resolvePinnedSkillDefinition: async (skillId: string, contentVersion: number) =>
          resolve(skillId, contentVersion),
        ...(mocks.withEquipment
          ? {
              resolveCurrentBasicSkillDefinitions: async () =>
                new Map(defaultBasicSkills().map((definition) => [definition.id, definition])),
              resolveCurrentItemDefinition: async (id: string) =>
                equippedUnits.find(({ item }) => item.id === id)?.item ?? null,
              resolvePinnedItemDefinition: async (id: string, version: number) =>
                equippedUnits.find(({ item }) => item.id === id && item.contentVersion === version)
                  ?.item ?? null,
            }
          : {}),
        ...(mocks.canonicalStartup
          ? {
              resolveCurrentEssenceDefinition: async (
                _primary: string,
                secondary: string | null,
              ) => (secondary ? null : startupEssence()),
              resolvePinnedEssenceDefinition: async (_primary: string, secondary: string | null) =>
                secondary ? null : startupEssence(),
            }
          : {}),
      }
      return mocks.captureAtomic
        ? {
            ...resolver,
            captureCurrentCatalogue: async () => ({
              resolver,
              policy: { version: 8, tagAuthority: 'global' as const, modes: {} },
            }),
          }
        : resolver
    },
  }
})

const hostUserId = '00000000-0000-4000-8000-000000003721'
const guestUserId = '00000000-0000-4000-8000-000000003722'
const hostCharacterId = '00000000-0000-4000-8000-000000003723'
const guestCharacterId = '00000000-0000-4000-8000-000000003724'
const lobbyId = '00000000-0000-4000-8000-000000003725'

function character(id: string, userId: string, name: string): CharacterRecord {
  return {
    id,
    userId,
    slotIndex: 0,
    rulesVersion: 1,
    name,
    nameKey: name.toLowerCase(),
    presentationId: 'androgynous',
    pronounPresetId: 'they_them',
    portraitRef: 'portrait.starter.wayfarer-01',
    starterAppearanceRef: 'appearance.starter.roadworn',
    foundationDisciplineId: 'vanguard',
    might: 7,
    finesse: 6,
    vitality: 5,
    agility: 6,
    intellect: 5,
    resolve: 7,
    level: 12,
    xp: 100,
    progressionCycle: 1,
    createdAt: '2026-09-04T00:00:00.000Z',
    cycleStartedAt: '2026-09-04T00:00:00.000Z',
    lastActiveAt: '2026-09-04T00:00:00.000Z',
  }
}

const characters = new Map([
  [hostCharacterId, character(hostCharacterId, hostUserId, 'Host')],
  [guestCharacterId, character(guestCharacterId, guestUserId, 'Guest')],
])

const equippedUnits: BattleEquipmentCapture['equipment'] = [
  {
    position: 'body',
    ownedStackId: 'test-body',
    item: (() => {
      const body = starterItemDefinitions().find(({ id }) => id === 'duskplate-cuirass')!
      const passive = body.ability!.behaviors[0]!
      return {
        ...body,
        ability: {
          schemaVersion: 1 as const,
          behaviors: [
            {
              ...passive,
              effects: passive.effects.map((effect) => ({
                ...effect,
                payload:
                  effect.payload.type === 'stat-bonus' && effect.payload.stat === 'physical-defense'
                    ? { ...effect.payload, amount: 200 }
                    : effect.payload,
              })),
            },
          ],
        },
      }
    })(),
  },
  {
    position: 'main-hand',
    ownedStackId: 'test-weapon',
    item: starterItemDefinitions().find(({ id }) => id === 'iron-shortsword')!,
  },
]

vi.mock('@/server/character/supabase-character-repository', () => ({
  createSupabaseCharacterRepository: () => ({
    findByOwnerId: async (userId: string, characterId: string) => {
      const row = characters.get(characterId) ?? null
      return row?.userId === userId ? row : null
    },
  }),
}))

vi.mock('@/server/character/supabase-character-build-repository', () => ({
  createSupabaseCharacterBuildRepository: () => ({
    ...(mocks.withEquipment
      ? {
          loadBattleEquipment: async (
            _userId: string,
            characterId: string,
          ): Promise<BattleEquipmentCapture> => ({
            schemaVersion: 2,
            inventoryRevision: 3,
            selectedSupport: { kind: 'basic', actionId: 'basic.recover' },
            equipment: characterId === hostCharacterId ? equippedUnits : [],
          }),
        }
      : {}),
    loadCommittedBuildSnapshot: async (_userId: string, characterId: string) => {
      if (characterId === hostCharacterId) {
        return {
          ...(mocks.sourceProof === 'none'
            ? {}
            : {
                sourceHash:
                  mocks.sourceProof === 'stale'
                    ? '0'.repeat(64)
                    : battleSourceHash(characters.get(characterId)!),
              }),
          schemaVersion: mocks.groundSkill ? 3 : 2,
          buildVersion: 3,
          primary: {
            disciplineId: mocks.groundSkill ? 'frostweaver' : 'vanguard',
            definitionVersion: 1,
            profileVersion: 1,
          },
          secondary: null,
          disciplineSkills: mocks.groundSkill
            ? [
                {
                  slotIndex: 1,
                  skillId: 'frostweaver.chilling-mist',
                  contentVersion: 2,
                  sourceDisciplineId: 'frostweaver',
                },
              ]
            : [],
          extensions: {
            resonance: null,
            essence: {
              essenceId: mocks.groundSkill
                ? 'essence.frostweaver.absolute-winter'
                : 'essence.vanguard.unbroken-strike',
              contentVersion: 1,
              sourceDisciplineId: mocks.groundSkill ? 'frostweaver' : 'vanguard',
              skillId: mocks.groundSkill
                ? 'essence.frostweaver.absolute-winter'
                : 'essence.vanguard.unbroken-strike',
              skillContentVersion: 1,
            },
            equipmentSkills: [],
            supernatural: null,
            prestige: null,
          },
        }
      }
      return {
        ...(mocks.sourceProof === 'none'
          ? {}
          : {
              sourceHash:
                mocks.sourceProof === 'stale'
                  ? '0'.repeat(64)
                  : battleSourceHash(characters.get(characterId)!),
            }),
        schemaVersion: 2,
        buildVersion: 4,
        primary: { disciplineId: 'vanguard', definitionVersion: 1, profileVersion: 1 },
        secondary: { disciplineId: 'lifebinder', definitionVersion: 1 },
        disciplineSkills: [
          {
            slotIndex: 1,
            skillId: 'lifebinder.barrier',
            contentVersion: 1,
            sourceDisciplineId: 'lifebinder',
          },
        ],
        extensions: {
          resonance: {
            resonanceId: 'resonance.lifebinder-vanguard.mercys-edge',
            contentVersion: 1,
            disciplinePair: ['lifebinder', 'vanguard'],
          },
          essence: null,
          equipmentSkills: [],
          supernatural: null,
          prestige: null,
        },
      }
    },
  }),
}))

vi.mock('./pvp-lobby-service', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./pvp-lobby-service')>()),
  getPvpLobby: async () => ({
    lobbyId,
    lobbyKey: 'P37TEST',
    mode: '1v1',
    ownerUserId: hostUserId,
    teamSizes: [1, 1, 0],
    status: 'waiting',
    battleSessionId: null,
    battleKey: null,
    readyToStart: true,
    members: [
      {
        userId: hostUserId,
        characterId: hostCharacterId,
        characterName: 'Host',
        characterLevel: 12,
        portraitRef: 'portrait.starter.wayfarer-01',
        profileImageUrl: null,
        teamIndex: 0,
        seatIndex: 0,
        seated: true,
        ready: true,
        isHost: true,
      },
      {
        userId: guestUserId,
        characterId: guestCharacterId,
        characterName: 'Guest',
        characterLevel: 12,
        portraitRef: 'portrait.starter.wayfarer-01',
        profileImageUrl: null,
        teamIndex: 1,
        seatIndex: 0,
        seated: true,
        ready: true,
        isHost: false,
      },
    ],
  }),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createSupabaseAdminClient: () => ({
    rpc: async (name: string, args: Record<string, unknown>) => {
      if (name === 'get_pvp_lobby_v1')
        return {
          data: {
            lobby_id: lobbyId,
            lobby_key: 'P37TEST',
            mode: '1v1',
            owner_user_id: hostUserId,
            team_a_size: 1,
            team_b_size: 1,
            team_c_size: 0,
            status: 'waiting',
            ready_to_start: true,
            members: [
              [hostUserId, hostCharacterId, 'Host'],
              [guestUserId, guestCharacterId, 'Guest'],
            ].map(([user, character, name], team) => ({
              user_id: user,
              character_id: character,
              character_name: name,
              character_level: 12,
              portrait_ref: 'portrait.starter.wayfarer-01',
              team_index: team,
              seat_index: 0,
              seated: true,
              ready: true,
              is_host: team === 0,
            })),
          },
          error: null,
        }
      if (name === 'read_battlefield_elevation_policy_v1')
        return { data: mocks.elevationPolicy, error: null }
      if (name === 'read_world_environment_v1')
        return { data: { version: 3, timeOffsetMinutes: 0, weatherOverride: 'fog' }, error: null }
      if (name === 'read_combat_effect_timing_policy_v1') {
        mocks.timingReads++
        return {
          data: {
            version: 8,
            modes: {},
            ...(mocks.globalTiming ? { tagAuthority: 'global' } : {}),
          },
          error: null,
        }
      }
      if (name === 'get_pvp_lobby_settings_v2') {
        return {
          data: {
            map_size: mocks.mapSize,
            elevation_bias: mocks.elevationBias,
            terrain_bias: mocks.terrainBias,
            turn_timer_seconds: null,
          },
          error: null,
        }
      }
      if (
        name === 'create_pvp_battle_session_v1' ||
        name === 'create_pvp_battle_session_v2' ||
        name === 'create_ranked_duel_session_v1'
      ) {
        mocks.createdRpc = name
        mocks.createdBattleArgs = args
        return {
          data: [
            {
              battle_session_id: '00000000-0000-4000-8000-000000003726',
              battle_key: 'P37BATTLE',
            },
          ],
          error: null,
        }
      }
      throw new Error(`Unexpected RPC ${name}`)
    },
  }),
}))

import type { BattleAuthoritativeEncounterState } from './battle-session-service'
import { createBattleSessionService } from './battle-session-service'
import { createBattlePreviewService } from './battle-preview-service'
import { startPvpLobby } from './pvp-lobby-service'
import { startPvpLobbyWithQuality } from './pvp-lobby-quality-service'

describe('P3.7 direct PvP committed build snapshots', () => {
  beforeEach(() => {
    mocks.sourceProof = 'none'
    mocks.canonicalStartup = false
    mocks.globalTiming = false
    mocks.captureAtomic = false
    mocks.timingReads = 0
    mocks.createdRpc = ''
    mocks.withEquipment = false
    mocks.elevationPolicy = {
      version: 1,
      level1BasisPoints: 6000,
      level2BasisPoints: 3000,
      level3BasisPoints: 1000,
    }
    mocks.createdBattleArgs = null
    mocks.groundSkill = false
    mocks.mapSize = 'medium'
    mocks.terrainBias = 'neutral'
    mocks.elevationBias = 'neutral'
  })

  it.each([false, true])(
    'captures literal gear with Arena Tempering enabled only for ranked (%s)',
    async (ranked) => {
      mocks.withEquipment = true
      await startPvpLobbyWithQuality(hostUserId, lobbyId, { rankedDuel: ranked })

      const args = mocks.createdBattleArgs!
      const state = JSON.parse(
        JSON.stringify(args.p_initial_snapshot),
      ) as BattleAuthoritativeEncounterState
      const hostId = `character:${hostCharacterId}`
      const base = state.statBridge.combatants.find(({ combatantId }) => combatantId === hostId)!
      expect(mocks.createdRpc).toBe(
        ranked ? 'create_ranked_duel_session_v1' : 'create_pvp_battle_session_v2',
      )
      for (const snapshot of [args.p_start_snapshot, state]) {
        if (ranked) expect(snapshot).toHaveProperty('arenaTemperingPolicyVersion', 1)
        else expect(snapshot).not.toHaveProperty('arenaTemperingPolicyVersion')
      }
      expect(validateStatDrivenCombatEncounterState(state)).toEqual([])
      expect(effectiveCombatStatProfile(state, hostId)).toMatchObject({
        armor: base.armor + (ranked ? 64 : 200),
        ward: base.ward + 20,
      })
      const gearSources = state.capturedAbilitySources!.filter((source) => source.equipment)
      expect(gearSources.map((source) => source.equipment!.unit.item)).toEqual(
        equippedUnits.map(({ item }) => item),
      )
      expect(gearSources.find((source) => source.equipment!.roles.attack)?.definition).toEqual(
        equippedUnits[1]!.item.ability,
      )
    },
  )

  it.each(['quality', 'legacy'] as const)(
    'actual %s producer rejects mixed source before admission and captures fresh proof',
    async (entry) => {
      mocks.sourceProof = 'stale'
      await expect(
        (entry === 'quality' ? startPvpLobbyWithQuality : startPvpLobby)(hostUserId, lobbyId),
      ).rejects.toMatchObject({ code: 'STALE_VERSION' })
      expect(mocks.createdBattleArgs).toBeNull()
      mocks.sourceProof = 'current'
      await (entry === 'quality' ? startPvpLobbyWithQuality : startPvpLobby)(hostUserId, lobbyId)
      const snapshot = mocks.createdBattleArgs!.p_initial_snapshot as {
        buildAuthority: { combatants: { sourceHash?: string }[] }
      }
      expect(snapshot.buildAuthority.combatants).toHaveLength(2)
      expect(snapshot.buildAuthority.combatants.every((row) => row.sourceHash?.length === 64)).toBe(
        true,
      )
    },
  )

  it.each([
    ['quality', false],
    ['quality', true],
    ['legacy', false],
    ['legacy', true],
  ] as const)(
    'enrolls new %s PvP encounters only with global timing authority (%s)',
    async (entry, global) => {
      mocks.globalTiming = global
      await (entry === 'quality' ? startPvpLobbyWithQuality : startPvpLobby)(hostUserId, lobbyId)
      const saved = mocks.createdBattleArgs!.p_initial_snapshot as BattleAuthoritativeEncounterState
      expect(saved.effectTimingPolicy).toEqual({
        version: 8,
        modes: {},
        ...(global ? { tagAuthority: 'global' } : {}),
      })
      expect(saved.modularSkillPolicyVersion).toBe(global ? 1 : undefined)
      expect(saved.conditionalDamageRoundingPolicyVersion).toBe(1)
    },
  )

  it.each(['quality', 'legacy'] as const)(
    'captures %s PvP content and policy from one catalogue generation',
    async (entry) => {
      mocks.captureAtomic = true
      mocks.canonicalStartup = true
      await (entry === 'quality' ? startPvpLobbyWithQuality : startPvpLobby)(hostUserId, lobbyId)
      const saved = mocks.createdBattleArgs!.p_initial_snapshot as BattleAuthoritativeEncounterState
      expect(saved.effectTimingPolicy).toEqual({ version: 8, tagAuthority: 'global', modes: {} })
      expect(saved).toHaveProperty('battlefieldWeather', 'fog')
      expect(mocks.createdBattleArgs!.p_start_snapshot).toHaveProperty('battlefieldWeather', 'fog')
      expect(saved.modularSkillPolicyVersion).toBe(1)
      expect(saved.capturedAbilitySources).toContainEqual(
        expect.objectContaining({ contentVersion: 77 }),
      )
      expect(mocks.timingReads).toBe(0)
    },
  )

  it('captures and settles published startup behavior through the actual quality-enabled PvP entry point', async () => {
    mocks.canonicalStartup = true
    await startPvpLobbyWithQuality(hostUserId, lobbyId)
    const args = mocks.createdBattleArgs!
    const state = args.p_initial_snapshot as BattleAuthoritativeEncounterState
    expect(mocks.createdRpc).toBe('create_pvp_battle_session_v2')
    expect(state.capturedAbilitySources).toHaveLength(1)
    expect(state.capturedAbilitySources![0]!.contentVersion).toBe(77)
    const host = state.tactical.battle.combatants.find(
      (row) => row.id === `character:${hostCharacterId}`,
    )!
    expect(host.mp).toBe(host.maxMp - 1)
    expect(args.p_initial_events).toContainEqual(
      expect.objectContaining({ event: 'mp_spent', amount: 1 }),
    )
    expect(args.p_privacy_journal).toMatchObject({
      schemaVersion: 1,
      commandVisibility: { kind: 'public' },
    })
    expect(args.p_start_snapshot).not.toHaveProperty('abilityRuntime')
  })

  it('uses the published Owner height chances before creating a PvP snapshot', async () => {
    mocks.elevationPolicy = {
      version: 7,
      level1BasisPoints: 0,
      level2BasisPoints: 0,
      level3BasisPoints: 10000,
    }
    await startPvpLobbyWithQuality(hostUserId, lobbyId)
    const state = mocks.createdBattleArgs!.p_initial_snapshot as BattleAuthoritativeEncounterState
    expect(state.battlefieldElevationPolicy).toEqual(mocks.elevationPolicy)
    expect(state.tactical.tiles.some((tile) => tile.elevation > 0)).toBe(true)
    expect(
      state.tactical.tiles
        .filter((tile) => tile.elevation > 0)
        .every((tile) => tile.elevation === 3),
    ).toBe(true)
  })

  it.each([
    ['less', 'more', 6],
    ['more', 'less', 25],
  ] as const)(
    'preserves explicit %s rough/%s elevation settings in a seeded large arena',
    async (terrainBias, elevationBias, roughCount) => {
      mocks.mapSize = 'large'
      mocks.terrainBias = terrainBias
      mocks.elevationBias = elevationBias
      await startPvpLobbyWithQuality(hostUserId, lobbyId)
      const state = mocks.createdBattleArgs!.p_initial_snapshot as BattleAuthoritativeEncounterState
      expect(state.tactical.width).toBe(15)
      expect(state.tactical.tiles.filter((tile) => tile.terrainId === 'rough-ground')).toHaveLength(
        roughCount,
      )
      expect(state.tactical.tiles).toEqual(
        createStandardBattlefieldTiles({
          width: 15,
          height: 7,
          seed: state.tactical.battle.rng.seed,
          spawns: state.tactical.placements.map((placement) => placement.position),
          terrainBias,
          elevationBias,
        }),
      )
    },
  )

  it('generates elevated PvP platforms with an orthogonal neighbor on every raised tile', async () => {
    for (let attempt = 0; attempt < 20; attempt++) {
      await startPvpLobbyWithQuality(hostUserId, lobbyId)
      const state = mocks.createdBattleArgs!.p_initial_snapshot as BattleAuthoritativeEncounterState
      for (const tile of state.tactical.tiles.filter((tile) => tile.elevation > 0)) {
        expect([1, 2, 3]).toContain(tile.elevation)
        expect(
          state.tactical.tiles.some(
            (neighbor) =>
              neighbor.elevation > 0 &&
              Math.abs(neighbor.position.x - tile.position.x) +
                Math.abs(neighbor.position.y - tile.position.y) ===
                1,
          ),
        ).toBe(true)
      }
      expect(state.tactical.battle.rng).toMatchObject({
        state: state.tactical.battle.rng.seed,
        draws: 0,
      })
    }
  })

  it.each([
    ['small', 9, 63],
    ['medium', 12, 84],
    ['large', 15, 105],
  ] as const)(
    'persists a %s PvP arena with seven rows and safe spawns',
    async (size, width, count) => {
      mocks.mapSize = size
      await startPvpLobbyWithQuality(hostUserId, lobbyId)
      const state = mocks.createdBattleArgs!.p_initial_snapshot as BattleAuthoritativeEncounterState
      expect(state.statBalancePolicyVersion).toBe(1)
      expect(state.effectStackingPolicyVersion).toBe(1)
      expect(state.percentageDotPolicyVersion).toBe(1)
      expect(state.dotTriggerPolicyVersion).toBe(2)
      expect(state.groundEffectPolicyVersion).toBe(1)
      expect(state.frozenGroundPolicyVersion).toBe(1)
      expect(state.airbornePolicyVersion).toBe(1)
      expect(state.airborneJumpPolicyVersion).toBe(1)
      expect(state.elementalDamagePolicyVersion).toBe(2)
      expect(state.dynamicInitiativePolicyVersion).toBe(1)
      expect(state.healingDownPolicyVersion).toBe(1)
      expect(state.blindsideActivationPolicyVersion).toBe(1)
      expect(state.displacementPolicyVersion).toBe(1)
      expect(state.tactical).toMatchObject({ width, height: 7 })
      expect(state.tactical.tiles).toHaveLength(count)
      expect(state.tactical.tiles.at(-1)?.position).toEqual({ x: width - 1, y: 6 })
      expect(state.tactical.placements.map((placement) => placement.position)).toEqual([
        { x: 1, y: 3 },
        { x: width - 2, y: 3 },
      ])
      for (const { position } of state.tactical.placements) {
        expect(
          state.tactical.tiles.find(
            (tile) => tile.position.x === position.x && tile.position.y === position.y,
          ),
        ).toMatchObject({ elevation: 0, terrainId: 'open-ground' })
      }
    },
  )

  it('persists the same frozen build grammar for both PvP participants', async () => {
    await startPvpLobbyWithQuality(hostUserId, lobbyId)

    const state = mocks.createdBattleArgs?.p_initial_snapshot as
      BattleAuthoritativeEncounterState | undefined
    expect(state).toBeDefined()
    if (!state) throw new Error('Expected PvP initial snapshot.')

    const host = readCombatBuildSnapshot(state, `character:${hostCharacterId}`)
    const guest = readCombatBuildSnapshot(state, `character:${guestCharacterId}`)
    expect(state.buildAuthority).toMatchObject({ catalogVersion: 3, combatContext: 'pvp' })
    expect(state.buildAuthority?.combatants.map((combatant) => combatant.narratorIdentity)).toEqual(
      [
        { name: 'Host', pronounPresetId: 'they_them' },
        { name: 'Guest', pronounPresetId: 'they_them' },
      ],
    )
    for (const combatant of state.buildAuthority!.combatants) {
      const bridge = readCombatBuildSnapshot(state, combatant.combatantId)!
      expect(combatant.primary).toEqual(bridge.primary)
      expect(combatant.secondary).toEqual(bridge.secondary)
      expect(combatant.buildVersion).toBe(bridge.sourceBuildVersion)
      expect(
        combatant.disciplineSkills.map(({ slotIndex, skillId, sourceDisciplineId }) => ({
          slotIndex,
          skillId,
          sourceDisciplineId,
        })),
      ).toEqual(
        bridge.disciplineSkills.map(({ slotIndex, skillId, sourceDisciplineId }) => ({
          slotIndex,
          skillId,
          sourceDisciplineId,
        })),
      )
      for (const skill of combatant.disciplineSkills) {
        const source = bridge.disciplineSkills.find(
          (candidate) => candidate.skillId === skill.skillId,
        )
        expect(source).toBeDefined()
        expect(skill.contentVersion).toBeGreaterThanOrEqual(source!.contentVersion)
      }
      if (bridge.extensions.essence) {
        expect(combatant.extensions.essence).toMatchObject({
          essenceId: bridge.extensions.essence.essenceId,
          sourceDisciplineId: bridge.extensions.essence.sourceDisciplineId,
        })
        expect(combatant.extensions.essence!.contentVersion).toBeGreaterThanOrEqual(
          bridge.extensions.essence.contentVersion,
        )
      } else {
        expect(combatant.extensions.essence).toBeNull()
      }
      expect(combatant.extensions.resonance?.resonanceId ?? null).toBe(
        bridge.extensions.resonance?.resonanceId ?? null,
      )
      expect(combatant.fingerprint).toMatch(/^sha256:[0-9a-f]{64}$/u)
    }
    expect(host?.sourceBuildVersion).toBe(3)
    expect(host?.extensions.essence?.essenceId).toBe('essence.vanguard.unbroken-strike')
    expect(host?.extensions.resonance).toBeNull()
    expect(guest?.sourceBuildVersion).toBe(4)
    expect(guest?.extensions.essence).toBeNull()
    expect(guest?.extensions.resonance?.resonanceId).toBe(
      'resonance.lifebinder-vanguard.mercys-edge',
    )
  })

  it.each(['current', '9x7', '13x9'])(
    'plays persisted %s geometry through reload',
    async (geometry) => {
      mocks.groundSkill = true
      await startPvpLobbyWithQuality(hostUserId, lobbyId)
      const initial = structuredClone(
        mocks.createdBattleArgs!.p_initial_snapshot,
      ) as BattleAuthoritativeEncounterState
      if (geometry !== 'current') {
        const width = geometry === '9x7' ? 9 : 13
        const height = geometry === '9x7' ? 7 : 9
        initial.tactical = {
          ...initial.tactical,
          width,
          height,
          placements: initial.tactical.placements.map((placement, index) => ({
            ...placement,
            position: { x: index === 0 ? 1 : width - 2, y: 3 },
          })),
          tiles: Array.from({ length: width * height }, (_, index) => ({
            position: { x: index % width, y: Math.floor(index / width) },
            elevation: 0,
            terrainId: 'open-ground',
          })),
        }
      }
      // Relocating a saved-map fixture must also relocate the active turn's origin.
      if (initial.turnOrigin) {
        initial.turnOrigin.position = {
          ...initial.tactical.placements.find(
            (placement) => placement.combatantId === initial.turnOrigin!.combatantId,
          )!.position,
        }
      }
      const battle = initial.tactical.battle
      let record: BattleSessionRecord = {
        battleSessionId: '00000000-0000-4000-8000-000000003726',
        battleId: battle.battleId,
        battleVersion: 1,
        rulesVersion: battle.rulesVersion,
        contentVersion: battle.contentVersion,
        lifecycle: battle.lifecycle,
        snapshot: initial,
        controlledCombatantIds: [],
        updatedAt: '2026-09-12T00:00:00.000Z',
      }
      const repository: BattleSessionRepository = {
        createBattleSession: async () => {
          throw new Error('Use the actual lobby RPC snapshot.')
        },
        findBattleSession: async (userId) => ({
          ...structuredClone(record),
          controlledCombatantIds: [
            `character:${userId === hostUserId ? hostCharacterId : guestCharacterId}`,
          ],
        }),
        findBattleIntentReplay: async () => null,
        commitBattleIntent: async (input) => {
          expect(input.expectedBattleVersion).toBe(record.battleVersion)
          record = {
            ...record,
            battleVersion: record.battleVersion + 1,
            snapshot: structuredClone(input.nextSnapshot),
          }
          return {
            replayed: false,
            result: {
              battleSessionId: record.battleSessionId,
              battleVersion: record.battleVersion,
              snapshot: record.snapshot,
              committedAt: record.updatedAt,
            },
          }
        },
      }
      const combatContentResolver = {
        async resolveCurrentSkillDefinition(skillId: string) {
          return resolveMatureSkillVersion(skillId)
        },
        async resolvePinnedSkillDefinition(skillId: string, contentVersion: number) {
          return resolveMatureSkillVersion(skillId, contentVersion)
        },
      }
      const service = createBattleSessionService({
        battles: repository,
        characters: {
          findByOwnerSlot: async () => null,
          createBaseCharacter: async () => {
            throw new Error('Not a character creation test.')
          },
        },
        combatContentResolver,
      })
      const hostId = `character:${hostCharacterId}`
      // Always include a real server-facing transition, even if the host initially wins initiative.
      for (let handoff = 0; handoff < 2; handoff += 1) {
        expect(
          validateStatDrivenCombatEncounterState(
            record.snapshot as BattleAuthoritativeEncounterState,
          ),
        ).toEqual([])
        const current = await service.getSession(hostUserId, record.battleSessionId)
        const owner =
          current.snapshot.tactical.battle.currentTurn!.combatantId === hostId
            ? hostUserId
            : guestUserId
        await service.submitIntent({
          userId: owner,
          battleSessionId: record.battleSessionId,
          expectedBattleVersion: record.battleVersion,
          idempotencyKey: `00000000-0000-4000-8000-${String(record.battleVersion).padStart(12, '0')}`,
          intent: { kind: 'face', facing: 'east' },
        })
        if (
          (record.snapshot as BattleAuthoritativeEncounterState).tactical.battle.currentTurn!
            .combatantId === hostId
        )
          break
      }
      const before = await service.getSession(hostUserId, record.battleSessionId)
      const beforePersisted = structuredClone(record.snapshot) as BattleAuthoritativeEncounterState
      expect(before.snapshot.tactical.battle.currentTurn!.combatantId).toBe(hostId)
      expect(before.snapshot.tactical).toMatchObject({
        width: initial.tactical.width,
        height: initial.tactical.height,
      })
      expect(before.snapshot.tactical.tiles).toEqual(initial.tactical.tiles)
      expect(before.snapshot.buildAuthority).toEqual({
        ...initial.buildAuthority,
        combatants: initial.buildAuthority!.combatants.map((combatant) => {
          const publicCombatant = { ...combatant }
          delete publicCombatant.narratorIdentity
          return publicCombatant
        }),
      })
      const hostBuild = before.snapshot.buildAuthority!.combatants.find(
        (row) => row.combatantId === hostId,
      )!
      const currentMist = resolveMatureSkillVersion('frostweaver.chilling-mist')
      if (!currentMist) throw new Error('Expected current Chilling Mist definition.')
      expect(before.snapshot.buildAuthority?.catalogVersion).toBe(3)
      expect(hostBuild.disciplineSkills).toEqual([
        {
          slotIndex: 1,
          skillId: 'frostweaver.chilling-mist',
          contentVersion: currentMist.contentVersion,
          sourceDisciplineId: 'frostweaver',
        },
      ])
      expect(readCombatBuildSnapshot(beforePersisted, hostId)!.disciplineSkills).toEqual([
        {
          slotIndex: 1,
          skillId: 'frostweaver.chilling-mist',
          contentVersion: 2,
          sourceDisciplineId: 'frostweaver',
        },
      ])
      const previewService = createBattlePreviewService(repository, combatContentResolver)
      const intent = {
        kind: 'action' as const,
        actionId: 'frostweaver.chilling-mist',
        target: { kind: 'activate' as const },
      }
      const preview = await previewService.previewIntent({
        userId: hostUserId,
        battleSessionId: record.battleSessionId,
        expectedBattleVersion: record.battleVersion,
        intent,
      })
      expect(currentMist.target.geometryVersion).toBe(2)
      if (preview.preview.kind !== 'action')
        throw new Error('Expected a caster-centered Chilling Mist preview.')
      expect(preview.preview).toMatchObject({
        legal: true,
        affectedCombatantIds: [],
        projectedTerrain: [],
        projectedGroundAreas: [
          expect.objectContaining({
            activationRound: before.snapshot.tactical.battle.round + 1,
            expiresAtRound: before.snapshot.tactical.battle.round + 3,
            visualPresetId: 'frost',
            effectVisualIds: ['status:slow', 'status:frozen'],
          }),
        ],
      })
      expect(await service.getSession(hostUserId, record.battleSessionId)).toEqual(before)
      const after = await service.submitIntent({
        userId: hostUserId,
        battleSessionId: record.battleSessionId,
        expectedBattleVersion: record.battleVersion,
        idempotencyKey: '00000000-0000-4000-8000-000000000009',
        intent,
      })
      expect(after.battleVersion).toBe(before.battleVersion + 1)
      expect(
        readPv1fActionEconomy(beforePersisted, hostId)!.current -
          readPv1fActionEconomy(record.snapshot as BattleAuthoritativeEncounterState, hostId)!
            .current,
      ).toBe(45)
      expect(after.snapshot.terrainOverlays ?? []).toHaveLength(0)
      expect(after.snapshot).not.toHaveProperty('pendingEffects')
      const capturedGround = record.snapshot as BattleAuthoritativeEncounterState
      expect(capturedGround.pendingEffects ?? []).toEqual([])
      expect(capturedGround.groundAreas).toEqual([
        expect.objectContaining({
          contactPolicyVersion: 1,
          activationRound: before.snapshot.tactical.battle.round + 1,
          expiresAtRound: before.snapshot.tactical.battle.round + 3,
          entryEffectSourceOrdinals: [1, 2],
          entryEffects: [
            expect.objectContaining({ type: 'apply-status', statusId: 'slow' }),
            expect.objectContaining({
              type: 'apply-status',
              statusId: 'frozen',
              target: 'ground',
              applicationOrigin: 'frozen-ground',
            }),
          ],
        }),
      ])
      expect(after.snapshot.groundAreas).toEqual(preview.preview.projectedGroundAreas)
      expect(after.snapshot.buildAuthority).toEqual({
        ...initial.buildAuthority,
        combatants: initial.buildAuthority!.combatants.map((combatant) => {
          const publicCombatant = { ...combatant }
          delete publicCombatant.narratorIdentity
          return publicCombatant
        }),
      })
      expect((await service.getSession(hostUserId, record.battleSessionId)).snapshot).toEqual(
        after.snapshot,
      )

      // The independent timeout/surrender transitions must keep the same frozen extension contract.
      let timedOut = initial
      for (let turn = 0; turn < 3; turn += 1) {
        timedOut = timeoutPvpTurn(timedOut).state as BattleAuthoritativeEncounterState
        expect(timedOut.buildAuthority).toEqual(initial.buildAuthority)
        expect(readCombatBuildSnapshot(timedOut, hostId)).toEqual(
          readCombatBuildSnapshot(initial, hostId),
        )
      }
      for (const combatant of initial.tactical.battle.combatants) {
        const surrendered = surrenderPvpCombatant(initial, combatant.id)
          .state as BattleAuthoritativeEncounterState
        expect(surrendered.buildAuthority).toEqual(initial.buildAuthority)
        expect(readCombatBuildSnapshot(surrendered, hostId)).toEqual(
          readCombatBuildSnapshot(initial, hostId),
        )
      }
      // Historical bridge-only battles remain readable; never reconstruct them from today's Profile.
      const legacy = structuredClone(initial)
      delete legacy.buildAuthority
      record = { ...record, snapshot: legacy }
      const legacyView = await service.getSession(hostUserId, record.battleSessionId)
      expect(legacyView.snapshot).not.toHaveProperty('buildAuthority')
      expect(
        readCombatBuildSnapshot(record.snapshot as BattleAuthoritativeEncounterState, hostId),
      ).toEqual(readCombatBuildSnapshot(initial, hostId))
    },
  )
})
