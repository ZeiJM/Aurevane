import { newBattlefieldTopology } from './battlefield-topology'
import { throwItemRpcError } from '@/server/character/supabase-character-items-repository'
import { throwCoreConversionAdmissionError } from './core-conversion-admission-error'
import { createBattleUsageProvenance } from './usage-balance-provenance'
import { assertPreparedBattleSource } from '@/server/battle/battle-source-authority'
import { readBattlefieldElevationPolicy } from '@/server/master/battlefield-elevation-policy-store'
import { readCombatEffectTimingPolicy } from '@/server/master/combat-effect-timing-policy-store'
import { readBattlefieldWeather } from '@/server/world/world-environment-store'
import 'server-only'

import { randomInt, randomUUID } from 'node:crypto'

import type { CharacterRecord } from '@aurevane/db/character'
import { calculateDerivedStats } from '@aurevane/game-core/character/derived-stats'
import { createCombatEncounterState } from '@aurevane/game-core/combat/actions'
import {
  createPendingBattle,
  startBattle,
  type BattleFacing,
} from '@aurevane/game-core/combat/battle-state'
import {
  P2_2_ORDINARY_GROUND_PROFILE,
  P2_2_VERTICAL_SLICE_TERRAINS,
  createTacticalBattleState,
  type GridPosition,
} from '@aurevane/game-core/combat/board'
import { attachCombatBuildBridge } from '@aurevane/game-core/combat/build-snapshot'
import {
  calculatePv1fBasicAttackDamage,
  createPv1fTemporaryResources,
  preparePv1fTurnEconomy,
} from '@aurevane/game-core/combat/pv1f-action-economy'
import { createPvpQualityResources } from '@aurevane/game-core/combat/pvp-quality'
import {
  createCharacterDerivedCombatProfile,
  createDuelBalancedCombatEncounterState,
} from '@aurevane/game-core/combat/stat-driven-combat'
import { AurevaneError } from '@aurevane/game-core/errors'
import {
  defaultBattlefieldElevationPolicy,
  parseBattlefieldElevationPolicy,
  type BattlefieldElevationPolicy,
  createStandardBattlefieldTiles,
} from '@aurevane/game-core/combat/standard-battlefield'
import type { PvpMapBias, PvpMapSize, PvpTurnTimerSeconds } from '@aurevane/validation/combat/pvp'

import { pvpMapProfile } from '@/lib/battle/pvp-map-presentation'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { createSupabaseCharacterBuildRepository } from '@/server/character/supabase-character-build-repository'
import { createSupabaseCharacterRepository } from '@/server/character/supabase-character-repository'
import { createServerCombatContentResolver } from '@/server/combat/combat-content-resolver'

import { toCombatBuildSnapshot } from '../character/character-combat-build-snapshot'
import {
  loadCharacterCommittedBuildSnapshot,
  type CharacterCommittedBuildSnapshotRecord,
} from '../character/character-build-service'
import {
  createResolvedBattleBuildAuthoritySnapshot,
  narratorIdentityForCharacter,
  type BattleBuildAuthoritySnapshot,
} from './battle-build-authority'
import { getPvpLobby, type PvpLobbyMemberView } from './pvp-lobby-service'
import { prepareBattleAbilityStartup } from './battle-ability-startup'

const PVP_RULES_VERSION = 2
const PVP_CONTENT_VERSION = 2

export interface PvpLobbyMapSettings {
  mapSize: PvpMapSize
  elevationBias: PvpMapBias
  terrainBias: PvpMapBias
  turnTimerSeconds: PvpTurnTimerSeconds
}

interface PvpRosterEntry {
  member: PvpLobbyMemberView
  character: CharacterRecord
  buildSnapshot: CharacterCommittedBuildSnapshotRecord
}

function unavailable(message = 'PvP staging services are unavailable right now.'): AurevaneError {
  return new AurevaneError('PERSISTENCE_UNAVAILABLE', message)
}

function mapRpcError(error: { code?: string; message?: string }): never {
  throwCoreConversionAdmissionError(error)
  if (error.message?.startsWith('ITEM_')) throwItemRpcError(error)
  const message = error.message ?? ''
  if (error.code === '42501') {
    throw new AurevaneError('FORBIDDEN', 'That PvP lobby is not available to this account.')
  }
  if (message === 'RANKED_OFFER_EXPIRED') {
    throw new AurevaneError('INVALID_REQUEST', 'This match offer expired. Join the queue again.')
  }
  if (message === 'RANKED_PLAYER_BUSY') {
    throw new AurevaneError('INVALID_REQUEST', 'A player has already entered another battle.')
  }
  if (message.includes('PVP_INVALID_SEAT')) {
    throw new AurevaneError('INVALID_REQUEST', 'That PvP seat is not available in this format.')
  }
  if (message.includes('PVP_LOBBY_NOT_WAITING')) {
    throw new AurevaneError('INVALID_REQUEST', 'Team composition is locked after battle begins.')
  }
  if (message.includes('PVP_INVALID_MAP_SETTINGS')) {
    throw new AurevaneError('INVALID_REQUEST', 'Choose supported PvP battlefield settings.')
  }
  throw unavailable()
}

export async function getPvpLobbyMapSettings(
  userId: string,
  lobbyId: string,
): Promise<PvpLobbyMapSettings> {
  const supabase = createSupabaseAdminClient()
  const { data, error } = await supabase.rpc('get_pvp_lobby_settings_v2', {
    p_user_id: userId,
    p_lobby_id: lobbyId,
  })
  if (error) mapRpcError(error)
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AurevaneError('FORBIDDEN', 'That PvP lobby is not available to this account.')
  }
  const row = data as Record<string, unknown>
  const mapSize = row.map_size
  const elevationBias = row.elevation_bias
  const terrainBias = row.terrain_bias
  const turnTimerSeconds = row.turn_timer_seconds
  if (
    (mapSize !== 'small' && mapSize !== 'medium' && mapSize !== 'large') ||
    (elevationBias !== 'less' && elevationBias !== 'neutral' && elevationBias !== 'more') ||
    (terrainBias !== 'less' && terrainBias !== 'neutral' && terrainBias !== 'more') ||
    (turnTimerSeconds !== null && turnTimerSeconds !== 60 && turnTimerSeconds !== 120)
  ) {
    throw unavailable('The PvP battlefield settings returned invalid state.')
  }
  return { mapSize, elevationBias, terrainBias, turnTimerSeconds }
}

export async function setPvpLobbyMapSettings(
  userId: string,
  lobbyId: string,
  settings: PvpLobbyMapSettings,
): Promise<PvpLobbyMapSettings> {
  const supabase = createSupabaseAdminClient()
  const { error } = await supabase.rpc('set_pvp_lobby_settings_v2', {
    p_user_id: userId,
    p_lobby_id: lobbyId,
    p_map_size: settings.mapSize,
    p_elevation_bias: settings.elevationBias,
    p_terrain_bias: settings.terrainBias,
    p_turn_timer_seconds: settings.turnTimerSeconds,
  })
  if (error) mapRpcError(error)
  return settings
}

export async function movePvpLobbySeat(
  userId: string,
  lobbyId: string,
  targetTeamIndex: number,
  targetSeatIndex: number,
) {
  const supabase = createSupabaseAdminClient()
  const { error } = await supabase.rpc('move_pvp_lobby_seat_v1', {
    p_user_id: userId,
    p_lobby_id: lobbyId,
    p_target_team_index: targetTeamIndex,
    p_target_seat_index: targetSeatIndex,
  })
  if (error) mapRpcError(error)
  return getPvpLobby(userId, lobbyId)
}

function spreadCoordinate(index: number, count: number, maximum: number): number {
  return Math.max(1, Math.min(maximum - 1, Math.round(((index + 1) * maximum) / (count + 1))))
}

function spawnFor(
  teamIndex: number,
  seatIndex: number,
  teamSize: number,
  width: number,
  height: number,
): { position: GridPosition; facing: BattleFacing } {
  if (teamIndex === 0) {
    return {
      position: { x: 1, y: spreadCoordinate(seatIndex, teamSize, height - 1) },
      facing: 'east',
    }
  }
  if (teamIndex === 1) {
    return {
      position: { x: width - 2, y: spreadCoordinate(seatIndex, teamSize, height - 1) },
      facing: 'west',
    }
  }
  return { position: { x: Math.floor(width / 2), y: 1 }, facing: 'south' }
}

function createPvpEncounter(
  roster: readonly PvpRosterEntry[],
  teamSizes: readonly [number, number, number],
  settings: PvpLobbyMapSettings,
  buildAuthority: BattleBuildAuthoritySnapshot,
  elevationPolicy: BattlefieldElevationPolicy = defaultBattlefieldElevationPolicy(),
) {
  const { width, height } = pvpMapProfile(settings.mapSize)
  const topology = newBattlefieldTopology()
  const spawnRows = roster.map(({ member }) => ({
    member,
    spawn: spawnFor(
      member.teamIndex,
      member.seatIndex,
      teamSizes[member.teamIndex] ?? 1,
      width,
      height,
    ),
  }))
  const profiles = []
  const movementProfiles = []
  const placements = []
  const combatants = []

  for (const { member, character } of roster) {
    const combatantId = `character:${character.id}`
    const derived = calculateDerivedStats({
      attributes: {
        might: character.might,
        finesse: character.finesse,
        vitality: character.vitality,
        agility: character.agility,
        intellect: character.intellect,
        resolve: character.resolve,
      },
      level: character.level,
    })
    const movementProfile = {
      ...P2_2_ORDINARY_GROUND_PROFILE,
      id: `character-ground:${character.id}`,
      maxElevationStep: derived.stats.jump.value,
    }
    const basicDamage = calculatePv1fBasicAttackDamage({
      physicalPower: derived.stats.physicalPower.value,
    })
    const spawn = spawnRows.find((row) => row.member.characterId === member.characterId)?.spawn
    if (!spawn) throw unavailable('A PvP combatant spawn could not be resolved.')

    profiles.push(
      createCharacterDerivedCombatProfile(combatantId, character.id, character.level, derived),
    )
    movementProfiles.push(movementProfile)
    placements.push({
      combatantId,
      position: spawn.position,
      facing: spawn.facing,
      movementProfileId: movementProfile.id,
    })
    combatants.push({
      id: combatantId,
      teamId: `team:${member.teamIndex}`,
      initiative: derived.stats.initiative.value,
      baseMovementBudget: derived.stats.movement.value,
      hp: derived.stats.maxHp.value,
      maxHp: derived.stats.maxHp.value,
      mp: derived.stats.maxMp.value,
      maxMp: derived.stats.maxMp.value,
      temporaryResources: [
        ...createPv1fTemporaryResources(basicDamage),
        ...createPvpQualityResources(),
      ].sort((left, right) => left.key.localeCompare(right.key)),
    })
  }

  const battle = startBattle(
    createPendingBattle({
      battleId: `battle:pvp:${randomUUID()}`,
      rulesVersion: PVP_RULES_VERSION,
      contentVersion: PVP_CONTENT_VERSION,
      rngSeed: randomInt(1, 0x1_0000_0000),
      combatants,
    }),
  ).state

  const encounter = preparePv1fTurnEconomy(
    createDuelBalancedCombatEncounterState(
      createCombatEncounterState(
        createTacticalBattleState({
          battle,
          topology,
          width,
          height,
          terrains: P2_2_VERTICAL_SLICE_TERRAINS,
          tiles: createStandardBattlefieldTiles({
            elevationPolicy,
            topology,
            width,
            height,
            seed: battle.rng.seed,
            spawns: spawnRows.map((row) => row.spawn.position),
            elevationBias: settings.elevationBias,
            terrainBias: settings.terrainBias,
          }),
          movementProfiles,
          placements,
        }),
      ),
      profiles,
    ),
  )
  // Preserve the committed bridge for historical/source-build inspection while runtime
  // authority pins the current published/static combat versions for this new battle.
  return {
    ...attachCombatBuildBridge(
      encounter,
      roster.map(({ character, buildSnapshot }) => ({
        combatantId: `character:${character.id}`,
        characterId: character.id,
        snapshot: toCombatBuildSnapshot(buildSnapshot),
      })),
    ),
    buildAuthority,
    battlefieldElevationPolicy: parseBattlefieldElevationPolicy(elevationPolicy),
  }
}

export async function startPvpLobbyWithQuality(
  userId: string,
  lobbyId: string,
  options: { rankedDuel?: boolean } = {},
): Promise<{ battleSessionId: string; battleKey: string }> {
  const lobby = await getPvpLobby(userId, lobbyId)
  if (lobby.status === 'active' && lobby.battleSessionId && lobby.battleKey) {
    return { battleSessionId: lobby.battleSessionId, battleKey: lobby.battleKey }
  }
  if (!lobby.readyToStart) {
    throw new AurevaneError(
      'INVALID_REQUEST',
      'Every required seat must be filled and ready first.',
    )
  }

  const settings = await getPvpLobbyMapSettings(userId, lobbyId)
  const characters = createSupabaseCharacterRepository()
  const builds = createSupabaseCharacterBuildRepository()
  const roster: PvpRosterEntry[] = await Promise.all(
    lobby.members.map(async (member) => {
      const character = characters.findByOwnerId
        ? await characters.findByOwnerId(member.userId, member.characterId)
        : null
      if (!character) {
        throw new AurevaneError('INVALID_REQUEST', 'A lobby character is no longer available.')
      }
      const buildSnapshot = await loadCharacterCommittedBuildSnapshot(
        member.userId,
        member.characterId,
        builds,
        true,
      )
      assertPreparedBattleSource(character, buildSnapshot)
      return { member, character, buildSnapshot }
    }),
  )

  const liveResolver = createServerCombatContentResolver()
  const catalogue = await liveResolver.captureCurrentCatalogue?.()
  const combatContentResolver = catalogue?.resolver ?? liveResolver
  const buildAuthority = await createResolvedBattleBuildAuthoritySnapshot(
    'pvp',
    roster.map(({ character, buildSnapshot }) => ({
      combatantId: `character:${character.id}`,
      characterId: character.id,
      snapshot: buildSnapshot,
      narratorIdentity: narratorIdentityForCharacter(character),
    })),
    combatContentResolver,
  )
  const [elevation, weather] = await Promise.all([
    options.rankedDuel ? defaultBattlefieldElevationPolicy() : readBattlefieldElevationPolicy(),
    readBattlefieldWeather(),
  ])
  const elevationPolicy = parseBattlefieldElevationPolicy(elevation)
  const encounter = {
    ...createPvpEncounter(roster, lobby.teamSizes, settings, buildAuthority, elevationPolicy),
    battlefieldWeather: weather,
    ...(options.rankedDuel ? { arenaTemperingPolicyVersion: 1 as const } : {}),
  }
  encounter.battlefieldElevationPolicy = elevationPolicy
  encounter.effectTimingPolicy = catalogue?.policy ?? (await readCombatEffectTimingPolicy())
  encounter.effectStackingPolicyVersion = 1
  encounter.percentageDotPolicyVersion = 1
  encounter.dotTriggerPolicyVersion = 2
  encounter.skillPacketPolicyVersion = 1
  encounter.displacementPolicyVersion = 1
  encounter.frozenGroundPolicyVersion = 1
  encounter.airbornePolicyVersion = 1
  encounter.airborneJumpPolicyVersion = 1
  encounter.elementalDamagePolicyVersion = 2
  encounter.dynamicInitiativePolicyVersion = 1
  encounter.healingDownPolicyVersion = 1
  encounter.conditionalDamageRoundingPolicyVersion = 1
  encounter.blindsideActivationPolicyVersion = 1
  encounter.abilityCooldownScopeVersion = 1
  encounter.reflectBarrierPolicyVersion = 1
  encounter.supportActionPolicyVersion = 1
  encounter.starlessCrownPolicyVersion = 1
  if (encounter.effectTimingPolicy?.tagAuthority === 'global') {
    encounter.modularSkillPolicyVersion = 1
  }
  encounter.groundEffectPolicyVersion = 1
  encounter.groundContactPolicyVersion = 1
  encounter.displacementOriginPolicyVersion = 1
  encounter.rangeModifierPolicyVersion = 1
  encounter.reversalPolicyVersion = 1
  encounter.pierceCriticalPolicyVersion = 1
  encounter.summonPotencyPolicyVersion = 1
  encounter.ruinPolicyVersion = 1
  const { snapshot, startup } = await prepareBattleAbilityStartup(
    encounter,
    buildAuthority,
    combatContentResolver,
  )
  const usageBalance = await createBattleUsageProvenance(
    'pvp',
    roster.map(({ member }) => member.userId),
  )
  const battle = snapshot.tactical.battle
  const supabase = createSupabaseAdminClient()
  const casualRpc = startup ? 'create_pvp_battle_session_v2' : 'create_pvp_battle_session_v1'
  const { data, error } = await supabase.rpc(
    options.rankedDuel ? 'create_ranked_duel_session_v1' : casualRpc,
    {
      p_actor_user_id: userId,
      p_lobby_id: lobbyId,
      p_battle_id: battle.battleId,
      p_rules_version: battle.rulesVersion,
      p_content_version: battle.contentVersion,
      p_initial_snapshot: { ...snapshot, usageBalance },
      ...(startup
        ? {
            ...startup,
            p_start_snapshot: { ...(startup.p_start_snapshot as object), usageBalance },
          }
        : {}),
      p_participants: roster.map(({ member, character }) => ({
        combatant_id: `character:${character.id}`,
        user_id: member.userId,
        character_id: character.id,
        team_index: member.teamIndex,
      })),
    },
  )
  if (error) mapRpcError(error)
  const row =
    Array.isArray(data) && data.length === 1 && data[0] && typeof data[0] === 'object'
      ? (data[0] as Record<string, unknown>)
      : null
  const battleSessionId =
    row && typeof row.battle_session_id === 'string' ? row.battle_session_id : null
  const battleKey = row && typeof row.battle_key === 'string' ? row.battle_key : null
  if (!battleSessionId || !battleKey) throw unavailable('The PvP battle could not be created.')
  return { battleSessionId, battleKey }
}
