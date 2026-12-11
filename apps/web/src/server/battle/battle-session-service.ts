import { newBattlefieldTopology } from './battlefield-topology'
import { combatTileDistance } from '@aurevane/game-core/combat/combat-space'
import {
  projectBattleIncarnationCommands,
  projectBattleInvokedEffects,
  projectBattleHorizons,
  projectBattleSwords,
} from './battle-incarnations'
import {
  claimInvokedSword,
  INVOKED_CLAIM_ACTION,
} from '@aurevane/game-core/combat/combat-invoked-sovereignty'
import { projectBattleItems } from './battle-item-projection'
import { PV1F_BASIC_ATTACK_ID } from '@aurevane/game-core/combat/pv1f-skills'
import { effectiveCombatStatProfile } from '@aurevane/game-core/combat/combat-stat-bonuses'
import { airborneMovementTactical } from '@aurevane/game-core/combat/combat-airborne'
import { SKILL_COOLDOWN_RESOURCE_PREFIX } from '@aurevane/game-core/combat/skill-cooldowns'
import { createBattleUsageProvenance } from './usage-balance-provenance'
import type { ArenaNpc, ArenaNpcIdentity } from '@aurevane/validation/combat/npc-design'
import { assertPreparedBattleSource } from './battle-source-authority'
import {
  projectPublicCombat,
  type PublicCombat,
} from '@aurevane/game-core/combat/public-combat-presentation'
import {
  defaultCombatEffectTimingPolicy,
  type CombatEffectTimingPolicy,
} from '@aurevane/game-core/combat/combat-effect-timing'
import type { PublicCombatGroundArea } from '@aurevane/game-core/combat/combat-ground-visuals'
import {
  omitPendingBattlePayloads,
  type PrivateBattleStateKey,
} from './battle-live-viewer-projection'
import 'server-only'
import {
  executeStarlessCommand,
  STARLESS_AP_COMMAND,
} from '@aurevane/game-core/combat/starless-crown'
import {
  battleStarlessEye,
  projectBattlePhantomSkills,
  projectBattleStarlessCrown,
} from './battle-starless-crown'

import { createHash, randomInt, randomUUID } from 'node:crypto'

import type {
  BattleSessionCommitRecord,
  BattleSessionRepository,
  CreateBattleSessionInput,
} from '@aurevane/db/battle-session'
import type { TransactionalCommandResult } from '@aurevane/db/transactional-command'
import type { CharacterRecord, CharacterRepository } from '@aurevane/db/character'
import { calculateCharacterBuildDerivedStats } from '@aurevane/game-core/character/discipline-build'
import { calculateDerivedStats } from '@aurevane/game-core/character/derived-stats'
import { capturedBasicSkillSource } from '@aurevane/game-core/combat/combat-basic-actions'
import { createCombatEncounterState } from '@aurevane/game-core/combat/actions'
import { createPendingBattle, startBattle } from '@aurevane/game-core/combat/battle-state'
import {
  P2_2_ORDINARY_GROUND_PROFILE,
  P2_2_VERTICAL_SLICE_TERRAINS,
  createTacticalBattleState,
} from '@aurevane/game-core/combat/board'
import { executePv1fEssenceSkill } from '@aurevane/game-core/combat/essence'
import {
  activateCombatAbilitySources,
  commitCombatAbilityCommand,
} from '@aurevane/game-core/combat/combat-ability-command'
import {
  combatAbilityCommandContext,
  primeCombatControlledAbility,
  cancelCombatControlledAbility,
  refreezeCapturedCombatAbilityState,
} from '@aurevane/game-core/combat/combat-behavior-runtime'
import { resolveMatureSkillVersion } from '@aurevane/game-core/combat/mature-skills'
import {
  calculatePv1fBasicAttackDamage,
  PV1F_COMBAT_CONTENT,
  createPv1fTemporaryResources,
  executePv1fAction,
  executePv1fMatureSkill,
  executePv1fMovement,
  finishPv1fTurn,
  preparePv1fTurnEconomy,
} from '@aurevane/game-core/combat/pv1f-action-economy'
import { resetPvpMissedTurnStreak } from '@aurevane/game-core/combat/pvp-quality'
import {
  createCharacterDerivedCombatProfile,
  createDuelBalancedCombatEncounterState,
  validateStatDrivenCombatEncounterState,
  reattachStatDrivenCombatBridge,
  type StatDrivenCombatEncounterState,
  type StatDrivenCombatProfileV4,
} from '@aurevane/game-core/combat/stat-driven-combat'
import {
  getTacticalHallArena,
  type TacticalHallArenaId,
} from '@aurevane/game-core/combat/tactical-hall-arenas'
import { getTacticalHallRecord } from '@aurevane/game-core/combat/tactical-hall-records'
import {
  createStandardBattlefieldTiles,
  randomizeRaisedTileHeights,
  defaultBattlefieldElevationPolicy,
  parseBattlefieldElevationPolicy,
  type BattlefieldElevationPolicy,
} from '@aurevane/game-core/combat/standard-battlefield'
import { AurevaneError, StaleBattleVersionError } from '@aurevane/game-core/errors'
import {
  createBattleSessionChangedInvalidation,
  type BattleSessionChangedInvalidation,
} from '@aurevane/realtime'
import type {
  BattleAiDifficulty,
  BattleHallRecordId,
  BattleIntent,
} from '@aurevane/validation/combat/battle-session'

import type {
  CharacterActiveBuildRecord,
  CharacterBuildRepository,
} from '../character/character-build-service'
import { loadCharacterCommittedBuildSnapshot } from '../character/character-build-service'
import type { CombatContentResolver } from '@/server/combat/combat-content-resolver'
import { battleActionResourceIssue } from './battle-action-resource-availability'
import {
  buildBattlePrivacyJournalInput,
  type BattlePrivacyCommandKind,
} from './battle-history-privacy'
import {
  projectBattleEffectStateForViewer,
  projectBattleStatusStateForViewer,
  projectBattleManualModifierAvailability,
  projectBattleManualActionTargets,
  projectBattleBasicActions,
  projectBattleTagPresentations,
} from './battle-live-viewer-projection'
import {
  battleBuildAuthorityForCombatant,
  createBattleBuildAuthoritySnapshot,
  capturedBattleActionSource,
  capturedBattleActionBehaviorId,
  captureBattleBuildAbilitySources,
  resolvePinnedBattleEssenceDefinition,
  createResolvedBattleBuildAuthoritySnapshot,
  narratorIdentityForCharacter,
  parseBattleBuildAuthoritySnapshot,
  resolveBattleDisciplineSkillDefinition,
  type BattleBuildAuthoritySnapshot,
} from './battle-build-authority'
import {
  deriveParticipantBattleViewerEntitlement,
  type BattleViewerEntitlement,
} from './battle-viewer-entitlement'
import type { BattlefieldSceneryId } from '@/media/battlefield-scenery'
import type { WorldWeather } from '@aurevane/game-core/world/weather'
import type { BattleWalkReceipt } from './battle-walk-receipts'

const PV1F_RULES_VERSION = 3

const PV1F_CONTENT_VERSION = 2
const PV1F_RECRUIT_OFFENSIVE_BENCHMARK = calculateDerivedStats({
  attributes: {
    might: 5,
    finesse: 5,
    vitality: 5,
    agility: 5,
    intellect: 5,
    resolve: 5,
  },
  level: 1,
})

export type BattleAuthoritativeEncounterState = StatDrivenCombatEncounterState & {
  recentWalks?: readonly BattleWalkReceipt[]
  buildAuthority?: BattleBuildAuthoritySnapshot
  arenaNpc?: ArenaNpcIdentity
  worldBattleOrigin?: 'npc' | 'realm'
  battlefieldScenery?: BattlefieldSceneryId
  battlefieldWeather?: WorldWeather
}

type ProjectedBattleState = Omit<BattleAuthoritativeEncounterState['tactical']['battle'], 'rng'>
type ProjectedTacticalState = Omit<BattleAuthoritativeEncounterState['tactical'], 'battle'> & {
  battle: ProjectedBattleState
}
/** New projections emit these fields; saved public snapshots may predate them. */
type HistoricalProjection<Row, Added extends keyof Row> = Omit<Row, Added> &
  Partial<Pick<Row, Added>>
export type BattleSessionProjection = PublicCombat<
  Omit<
    BattleAuthoritativeEncounterState,
    'tactical' | 'statusState' | 'groundAreas' | PrivateBattleStateKey
  > & {
    manualModifierAvailability?: readonly HistoricalProjection<
      ReturnType<typeof projectBattleManualModifierAvailability>[number],
      'abilityId' | 'contentVersion' | 'report' | 'compatibility'
    >[]
    manualActionTargets?: readonly HistoricalProjection<
      ReturnType<typeof projectBattleManualActionTargets>[number],
      'modifierRoot' | 'dealsDamage'
    >[]
    equipmentActions?: ReturnType<typeof projectBattleItems>
    basicActions?: ReturnType<typeof projectBattleBasicActions>
    incarnationCommands?: ReturnType<typeof projectBattleIncarnationCommands>
    invokedStatuses?: ReturnType<typeof projectBattleInvokedEffects>
    horizons?: ReturnType<typeof projectBattleHorizons>
    sovereignSwords?: ReturnType<typeof projectBattleSwords>
    starlessCommands?: ReturnType<typeof projectBattleStarlessCrown>
    phantomSkills?: ReturnType<typeof projectBattlePhantomSkills>
    tagPresentations?: ReturnType<typeof projectBattleTagPresentations>
    groundAreas?: readonly PublicCombatGroundArea[]
    statusState: ReturnType<typeof projectBattleStatusStateForViewer>
    tactical: ProjectedTacticalState
  }
>

export interface BattleSessionView {
  battleSessionId: string
  battleVersion: number
  snapshot: BattleSessionProjection
  replayed: boolean
  invalidation: BattleSessionChangedInvalidation | null
}

export interface CreateBattleSessionCommand {
  userId: string
  characterId: string
  arenaId?: TacticalHallArenaId
  arenaNpcId?: string
  /** Server-only context; the public Battle Hall parser cannot set it. */
  realmRunId?: string
  worldNpcEncounter?: true
  battlefieldScenery?: BattlefieldSceneryId
  aiDifficulty?: BattleAiDifficulty
  battleHallRecordId?: BattleHallRecordId
  allyCount?: number
  enemyCount?: number
  idempotencyKey: string
}

export interface SubmitBattleIntentCommand {
  userId: string
  battleSessionId: string
  expectedBattleVersion: number
  idempotencyKey: string
  intent: BattleIntent
}

export interface BattleSessionService {
  createSession(command: CreateBattleSessionCommand): Promise<BattleSessionView>
  getSession(userId: string, battleSessionId: string): Promise<BattleSessionView>
  getSessionIfChanged?(
    userId: string,
    battleSessionId: string,
    knownVersion: number,
  ): Promise<BattleSessionView | null>
  submitIntent(command: SubmitBattleIntentCommand): Promise<BattleSessionView>
}

interface Dependencies {
  characters: CharacterRepository
  battles: BattleSessionRepository
  builds?: CharacterBuildRepository
  combatContentResolver?: CombatContentResolver
  readEffectTimingPolicy?: () => Promise<CombatEffectTimingPolicy>
  readElevationPolicy?: () => Promise<BattlefieldElevationPolicy>
  readWeather?: () => Promise<WorldWeather>
  readArenaNpc?: (id: string) => Promise<ArenaNpc | null>
  readUsageProvenance?: typeof createBattleUsageProvenance
}

function battleIntentPrivacyKind(kind: BattleIntent['kind']): BattlePrivacyCommandKind {
  if (kind === 'action') return 'action'
  if (kind === 'move') return 'move'
  if (kind === 'face') return 'face'
  return 'system'
}

function invalidBattleIntent(
  message = 'That battle command is not legal in the current state.',
): AurevaneError {
  return new AurevaneError('INVALID_REQUEST', message)
}

function battleUnavailable(): AurevaneError {
  return new AurevaneError('FORBIDDEN', 'That battle is not available to this account.')
}

function persistenceInvalid(): AurevaneError {
  return new AurevaneError('PERSISTENCE_UNAVAILABLE', 'The stored battle state is invalid.')
}

function fingerprintBattleIntent(intent: BattleIntent): BattleIntent {
  if (intent.kind !== 'action' && intent.kind !== 'ability-prime') return intent
  const { manualModifiers, ...root } = intent
  if (!manualModifiers?.length) return root
  const compare = (left: string, right: string) => (left < right ? -1 : left > right ? 1 : 0)
  return {
    ...root,
    manualModifiers: [...manualModifiers].sort(
      (left, right) =>
        compare(left.sourceInstanceId, right.sourceInstanceId) ||
        compare(left.behaviorId, right.behaviorId),
    ),
  }
}

function fingerprint(value: unknown): string {
  return `sha256:${createHash('sha256').update(JSON.stringify(value)).digest('hex')}`
}

function authoritativeBattleHallAiDifficulty(
  battleHallRecordId: BattleHallRecordId,
): BattleAiDifficulty {
  return getTacticalHallRecord(battleHallRecordId).combinedDuel ? 'high' : 'easy'
}

function recruitScenarioProfile(
  arenaId: TacticalHallArenaId,
  difficulty: BattleAiDifficulty,
  battleHallRecordId: BattleHallRecordId,
  level: number,
): Omit<StatDrivenCombatProfileV4, 'combatantId'> {
  return {
    provenance: {
      kind: 'scenario',
      sourceId: `scenario:p2-7-recruit:${arenaId}:${battleHallRecordId}:${difficulty}`,
      sourceRulesVersion: PV1F_CONTENT_VERSION,
    },
    // Difficulty changes decision quality only. All three Recruit tiers obey the same visible stats.
    accuracy: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.accuracy.value,
    evasion: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.evasion.value,
    armor: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.armor.value,
    ward: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.ward.value,
    jump: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.jump.value,
    level,
    physicalPower: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.physicalPower.value,
    mysticPower: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.mysticPower.value,
    criticalChance: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.criticalChance.value,
    statusResistance: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.statusResistance.value,
  }
}

function createVerticalSliceEncounter(
  character: CharacterRecord,
  arenaId: TacticalHallArenaId,
  aiDifficulty: BattleAiDifficulty,
  battleHallRecordId: BattleHallRecordId,
  committedBuild: CharacterActiveBuildRecord | null,
  allyCount: number,
  enemyCount: number,
  elevationPolicy: BattlefieldElevationPolicy,
): StatDrivenCombatEncounterState {
  const arena = getTacticalHallArena(arenaId)
  const standard = battleHallRecordId === 'recruit-sparring' && arena.scale === 'duel'
  const topology = standard ? newBattlefieldTopology() : undefined
  const playerCombatantId = `character:${character.id}`
  const recruits = [
    ...Array.from({ length: allyCount }, (_, index) => ({
      id: `recruit:ally-${index + 1}`,
      teamId: 'players',
    })),
    ...Array.from({ length: enemyCount }, (_, index) => ({
      id: `recruit:p2-4-${index + 1}`,
      teamId: 'opponents',
    })),
  ]
  const attributes = {
    might: character.might,
    finesse: character.finesse,
    vitality: character.vitality,
    agility: character.agility,
    intellect: character.intellect,
    resolve: character.resolve,
  }
  const derived = committedBuild
    ? calculateCharacterBuildDerivedStats({
        attributes,
        level: character.level,
        primaryDefinition: committedBuild.primaryDefinition,
        primaryProfile: committedBuild.primaryProfile,
      })
    : calculateDerivedStats({ attributes, level: character.level })
  const playerProfile = createCharacterDerivedCombatProfile(
    playerCombatantId,
    character.id,
    character.level,
    derived,
  )
  const recruitProfiles: StatDrivenCombatProfileV4[] = recruits.map(({ id }) => ({
    combatantId: id,
    ...recruitScenarioProfile(arenaId, aiDifficulty, battleHallRecordId, character.level),
  }))
  const playerMovementProfile = {
    ...P2_2_ORDINARY_GROUND_PROFILE,
    id: `character-ground:${character.id}`,
    maxElevationStep: derived.stats.jump.value,
  }
  const playerAttackDamage = calculatePv1fBasicAttackDamage({
    physicalPower: derived.stats.physicalPower.value,
  })
  const recruitAttackDamage = calculatePv1fBasicAttackDamage({
    physicalPower: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.physicalPower.value,
  })

  const battle = startBattle(
    createPendingBattle({
      battleId: `battle:${randomUUID()}`,
      rulesVersion: PV1F_RULES_VERSION,
      contentVersion: PV1F_CONTENT_VERSION,
      rngSeed: randomInt(1, 0x1_0000_0000),
      combatants: [
        {
          id: playerCombatantId,
          teamId: 'players',
          initiative: derived.stats.initiative.value,
          baseMovementBudget: derived.stats.movement.value,
          hp:
            battleHallRecordId === 'guided-fundamentals'
              ? Math.max(1, Math.floor(derived.stats.maxHp.value * 0.75))
              : derived.stats.maxHp.value,
          maxHp: derived.stats.maxHp.value,
          mp: derived.stats.maxMp.value,
          maxMp: derived.stats.maxMp.value,
          temporaryResources: createPv1fTemporaryResources(playerAttackDamage),
        },
        ...recruits.map(({ id, teamId }) => ({
          id,
          teamId,
          initiative: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.initiative.value,
          baseMovementBudget: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.movement.value,
          hp: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.maxHp.value,
          maxHp: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.maxHp.value,
          mp: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.maxMp.value,
          maxMp: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.maxMp.value,
          temporaryResources: createPv1fTemporaryResources(recruitAttackDamage),
        })),
      ],
    }),
  ).state

  const occupied = new Set([`${arena.playerSpawn.x}:${arena.playerSpawn.y}`])
  const recruitPlacements = recruits.map(({ id, teamId }) => {
    const origin = teamId === 'players' ? arena.playerSpawn : arena.recruitSpawn
    const candidates = arena.tiles
      .filter((tile) => !occupied.has(`${tile.position.x}:${tile.position.y}`))
      .sort(
        (a, b) =>
          combatTileDistance(a.position, origin, topology) -
            combatTileDistance(b.position, origin, topology) ||
          a.position.x - b.position.x ||
          a.position.y - b.position.y,
      )
    const position = candidates[0]?.position
    if (!position) throw invalidBattleIntent('The selected arena cannot fit these teams.')
    occupied.add(`${position.x}:${position.y}`)
    return {
      combatantId: id,
      position,
      facing: teamId === 'players' ? ('east' as const) : ('west' as const),
      movementProfileId: P2_2_ORDINARY_GROUND_PROFILE.id,
    }
  })

  const encounter = createCombatEncounterState(
    createTacticalBattleState({
      battle,
      topology,
      width: arena.width,
      height: arena.height,
      terrains: P2_2_VERTICAL_SLICE_TERRAINS,
      tiles: standard
        ? createStandardBattlefieldTiles({
            elevationPolicy,
            topology,
            width: arena.width,
            height: arena.height,
            seed: battle.rng.seed,
            spawns: [
              arena.playerSpawn,
              ...recruitPlacements.map((placement) => placement.position),
            ],
          })
        : randomizeRaisedTileHeights(arena.tiles, battle.rng.seed, elevationPolicy),
      movementProfiles: [
        playerMovementProfile,
        {
          ...P2_2_ORDINARY_GROUND_PROFILE,
          maxElevationStep: PV1F_RECRUIT_OFFENSIVE_BENCHMARK.stats.jump.value,
        },
      ],
      placements: [
        {
          combatantId: playerCombatantId,
          position: arena.playerSpawn,
          facing: 'east',
          movementProfileId: playerMovementProfile.id,
        },
        ...recruitPlacements,
      ],
    }),
  )

  return preparePv1fTurnEconomy(
    createDuelBalancedCombatEncounterState(encounter, [playerProfile, ...recruitProfiles]),
  )
}

function validateBattleBuildAuthorityCoverage(
  state: StatDrivenCombatEncounterState,
  authority: BattleBuildAuthoritySnapshot,
): void {
  const characterProfiles = state.statBridge.combatants.filter(
    (profile) => profile.provenance.kind === 'character-derived',
  )
  if (characterProfiles.length !== authority.combatants.length) throw persistenceInvalid()

  for (const profile of characterProfiles) {
    const build = battleBuildAuthorityForCombatant(authority, profile.combatantId)
    if (
      !build ||
      profile.provenance.sourceId !== `character:${build.characterId}` ||
      build.combatantId !== profile.combatantId
    ) {
      throw persistenceInvalid()
    }
  }
}

function readPersistedEncounter(snapshot: unknown): BattleAuthoritativeEncounterState {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    throw persistenceInvalid()
  }
  try {
    const candidate = snapshot as BattleAuthoritativeEncounterState
    const issues = validateStatDrivenCombatEncounterState(candidate)
    if (issues.length > 0) throw persistenceInvalid()

    if (!Object.prototype.hasOwnProperty.call(candidate, 'buildAuthority'))
      return refreezeCapturedCombatAbilityState(candidate)
    const authority = parseBattleBuildAuthoritySnapshot(candidate.buildAuthority)
    if (!authority) throw persistenceInvalid()
    validateBattleBuildAuthorityCoverage(candidate, authority)
    return { ...refreezeCapturedCombatAbilityState(candidate), buildAuthority: authority }
  } catch (error) {
    if (error instanceof AurevaneError) throw error
    throw persistenceInvalid()
  }
}

function deriveBattleViewerEntitlement(
  state: BattleAuthoritativeEncounterState,
  controlledCombatantIds: readonly string[],
): BattleViewerEntitlement {
  try {
    return deriveParticipantBattleViewerEntitlement(
      state.tactical.battle.combatants,
      controlledCombatantIds,
    )
  } catch {
    throw persistenceInvalid()
  }
}

export function projectBattleSnapshot(
  state: BattleAuthoritativeEncounterState,
  viewer: BattleViewerEntitlement,
): BattleSessionProjection {
  const battle = state.tactical.battle
  const incarnationCommands = projectBattleIncarnationCommands(state, viewer)
  const invokedStatuses = projectBattleInvokedEffects(state)
  const horizons = projectBattleHorizons(state)
  const sovereignSwords = projectBattleSwords(state, viewer)
  const starlessCommands = projectBattleStarlessCrown(state, viewer)
  const phantomSkills = projectBattlePhantomSkills(state, viewer)
  const equipmentActions = projectBattleItems(state, viewer)
  const nativeBasics = projectBattleBasicActions(state, viewer)
  const basicActions =
    nativeBasics === undefined && equipmentActions.length === 0
      ? undefined
      : [
          ...(nativeBasics ?? []),
          ...equipmentActions
            .filter((item) => item.role !== 'use')
            .map((item) => ({
              ...item,
              actionId: item.role === 'attack' ? PV1F_BASIC_ATTACK_ID : item.actionId,
            })),
        ]
  return projectPublicCombat({
    ...omitPendingBattlePayloads(state),
    ...(incarnationCommands.length ? { incarnationCommands } : {}),
    ...(invokedStatuses.length ? { invokedStatuses } : {}),
    ...(horizons.length ? { horizons } : {}),
    ...(sovereignSwords.objectives.length ? { sovereignSwords } : {}),
    ...(starlessCommands ? { starlessCommands } : {}),
    ...(phantomSkills ? { phantomSkills } : {}),
    statBridge: {
      ...state.statBridge,
      combatants: state.statBridge.combatants.map((row) =>
        effectiveCombatStatProfile(state, row.combatantId)!,
      ),
    },
    ...(state.capturedAbilitySources
      ? {
          ...(equipmentActions.length ? { equipmentActions } : {}),
          tagPresentations: projectBattleTagPresentations(state, viewer),
          manualModifierAvailability: projectBattleManualModifierAvailability(state, viewer),
          manualActionTargets: projectBattleManualActionTargets(state, viewer),
          ...(basicActions === undefined ? {} : { basicActions }),
        }
      : {}),
    statusState: projectBattleStatusStateForViewer(state, viewer),
    ...(state.effectState ? { effectState: projectBattleEffectStateForViewer(state, viewer) } : {}),
    tactical: {
      ...state.tactical,
      movementProfiles:
        battle.currentTurn && viewer.controlledCombatantIds.has(battle.currentTurn.combatantId)
          ? airborneMovementTactical(state, PV1F_COMBAT_CONTENT).movementProfiles
          : state.tactical.movementProfiles,
      battle: {
        schemaVersion: battle.schemaVersion,
        battleId: battle.battleId,
        rulesVersion: battle.rulesVersion,
        contentVersion: battle.contentVersion,
        lifecycle: battle.lifecycle,
        combatants: battle.combatants.map((combatant) =>
          viewer.controlledCombatantIds.has(combatant.id)
            ? combatant
            : {
                ...combatant,
                temporaryResources: combatant.temporaryResources.filter(
                  (resource) => !resource.key.startsWith(SKILL_COOLDOWN_RESOURCE_PREFIX),
                ),
              },
        ),
        initiativeOrder: battle.initiativeOrder,
        ...(battle.initiativeTieOrder ? { initiativeTieOrder: battle.initiativeTieOrder } : {}),
        ...(battle.roundInitiativeModifiers
          ? { roundInitiativeModifiers: battle.roundInitiativeModifiers }
          : {}),
        round: battle.round,
        turnNumber: battle.turnNumber,
        currentTurn: battle.currentTurn,
      },
    },
  })
}

export function projectCommittedBattleSession(
  committed: TransactionalCommandResult<BattleSessionCommitRecord>,
  controlledCombatantIds: readonly string[],
): BattleSessionView {
  const state = readPersistedEncounter(committed.result.snapshot)
  const viewer = deriveBattleViewerEntitlement(state, controlledCombatantIds)
  return {
    battleSessionId: committed.result.battleSessionId,
    battleVersion: committed.result.battleVersion,
    snapshot: projectBattleSnapshot(state, viewer),
    replayed: committed.replayed,
    invalidation: createBattleSessionChangedInvalidation({
      battleSessionId: committed.result.battleSessionId,
      battleVersion: committed.result.battleVersion,
      occurredAt: committed.result.committedAt,
      reason: 'state_changed',
    }),
  }
}

function assertPlayerControlledTurn(
  state: BattleAuthoritativeEncounterState,
  controlledCombatantIds: readonly string[],
): void {
  const battle = state.tactical.battle
  const turn = battle.currentTurn
  if (battle.lifecycle !== 'active' || !turn) throw invalidBattleIntent()
  if (!controlledCombatantIds.includes(turn.combatantId)) {
    throw new AurevaneError(
      'FORBIDDEN',
      'Player battle commands are accepted only during the selected character’s turn.',
    )
  }
}

function preserveBuildAuthority(
  source: BattleAuthoritativeEncounterState,
  transition: { state: StatDrivenCombatEncounterState; events: readonly unknown[] },
): { state: BattleAuthoritativeEncounterState; events: readonly unknown[] } {
  return {
    state: source.buildAuthority
      ? { ...transition.state, buildAuthority: source.buildAuthority }
      : transition.state,
    events: transition.events,
  }
}

async function resolveIntent(
  state: BattleAuthoritativeEncounterState,
  intent: BattleIntent,
  combatContentResolver?: CombatContentResolver,
): Promise<{ state: BattleAuthoritativeEncounterState; events: readonly unknown[] }> {
  try {
    if (intent.kind === 'ability-prime' || intent.kind === 'ability-cancel-prime') {
      const actorId = state.tactical.battle.currentTurn?.combatantId
      if (!actorId) throw invalidBattleIntent()
      const source =
        capturedBattleActionSource(
          state,
          state.buildAuthority,
          actorId,
          intent.actionId,
          intent.behaviorId,
        ) ?? capturedBasicSkillSource(state, actorId, intent.actionId)
      if (!source)
        throw invalidBattleIntent('That captured action is not available to this character.')
      const transition = (
        intent.kind === 'ability-prime'
          ? primeCombatControlledAbility
          : cancelCombatControlledAbility
      )({
        state,
        actorId,
        sourceInstanceId: source.sourceInstanceId,
        behaviorId: capturedBattleActionBehaviorId(source, intent.actionId, intent.behaviorId)!,
        ...(intent.kind === 'ability-prime'
          ? {
              manualModifiers: intent.manualModifiers,
              selection: intent.target,
              content: PV1F_COMBAT_CONTENT,
            }
          : {}),
      })
      return preserveBuildAuthority(state, {
        state: reattachStatDrivenCombatBridge(transition.state, state.statBridge),
        events: transition.events,
      })
    }
    if (intent.kind === 'move') {
      return preserveBuildAuthority(state, executePv1fMovement(state, intent.path))
    }
    if (intent.kind === 'action') {
      if (intent.actionId === INVOKED_CLAIM_ACTION) {
        const actorId = state.tactical.battle.currentTurn?.combatantId
        if (
          !actorId ||
          intent.target.kind !== 'self' ||
          intent.behaviorId ||
          intent.movementPath ||
          intent.manualModifiers
        )
          throw invalidBattleIntent('Stand on a sword to claim it.')
        const claim = claimInvokedSword(state, actorId)
        return preserveBuildAuthority(state, {
          state: reattachStatDrivenCombatBridge(claim.state, state.statBridge),
          events: claim.events,
        })
      }
      if (intent.actionId === STARLESS_AP_COMMAND) {
        const actorId = state.tactical.battle.currentTurn?.combatantId
        if (
          state.starlessCrownPolicyVersion !== 1 ||
          !actorId ||
          intent.behaviorId !== undefined ||
          intent.movementPath !== undefined ||
          intent.manualModifiers !== undefined
        )
          throw invalidBattleIntent()
        return preserveBuildAuthority(
          state,
          executeStarlessCommand(state, battleStarlessEye(state, actorId), intent.target),
        )
      }
      const resourceIssue = battleActionResourceIssue(state, intent)
      if (resourceIssue) throw invalidBattleIntent(resourceIssue.message)

      const actorId = state.tactical.battle.currentTurn?.combatantId
      const build = actorId ? battleBuildAuthorityForCombatant(state.buildAuthority, actorId) : null
      const capturedSource = actorId
        ? capturedBattleActionSource(
            state,
            state.buildAuthority,
            actorId,
            intent.actionId,
            intent.behaviorId,
          )
        : null
      if (capturedSource && actorId) {
        const transition = commitCombatAbilityCommand({
          state,
          actorId,
          root: {
            kind: 'canonical',
            source: capturedSource,
            behaviorId: capturedBattleActionBehaviorId(
              capturedSource,
              intent.actionId,
              intent.behaviorId,
            ),
          },
          movementPath: intent.movementPath,
          manualModifiers: intent.manualModifiers,
          selection: intent.target,
          content: PV1F_COMBAT_CONTENT,
          context: combatAbilityCommandContext(state, capturedSource),
        })
        return preserveBuildAuthority(state, {
          state: reattachStatDrivenCombatBridge(
            transition.state,
            (transition.state as StatDrivenCombatEncounterState).statBridge ?? state.statBridge,
          ),
          events: transition.events,
        })
      }
      const essence = actorId
        ? await resolvePinnedBattleEssenceDefinition(
            state.buildAuthority,
            actorId,
            combatContentResolver,
          )
        : null
      if (build && essence && intent.actionId === essence.skill.id && state.buildAuthority) {
        return preserveBuildAuthority(
          state,
          executePv1fEssenceSkill({
            state,
            essence,
            primaryDisciplineId: build.primary.disciplineId,
            secondaryDisciplineId: build.secondary?.disciplineId ?? null,
            combatContext: state.buildAuthority.combatContext,
            selection: intent.target,
            options: {
              behaviorId: intent.behaviorId,
              movementPath: intent.movementPath,
              manualModifiers: intent.manualModifiers,
            },
          }),
        )
      }

      const taggedTechnique = build?.disciplineSkills.find(
        (reference) => reference.skillId === intent.actionId,
      )
      if (taggedTechnique && state.buildAuthority) {
        const definition = await resolveBattleDisciplineSkillDefinition(
          state.buildAuthority,
          actorId ?? '',
          taggedTechnique.skillId,
          combatContentResolver,
        )
        if (!definition) {
          if (state.buildAuthority.catalogVersion === 3) throw persistenceInvalid()
          throw invalidBattleIntent('That tagged Technique is no longer available.')
        }
        return preserveBuildAuthority(
          state,
          executePv1fMatureSkill(
            state,
            definition,
            intent.target,
            state.buildAuthority.combatContext,
            {
              behaviorId: intent.behaviorId,
              movementPath: intent.movementPath,
              manualModifiers: intent.manualModifiers,
            },
          ),
        )
      }
      if (resolveMatureSkillVersion(intent.actionId)) {
        throw invalidBattleIntent('That Technique is not tagged in this battle build.')
      }

      return preserveBuildAuthority(
        state,
        executePv1fAction(state, intent.actionId, intent.target, {
          behaviorId: intent.behaviorId,
          movementPath: intent.movementPath,
          manualModifiers: intent.manualModifiers,
        }),
      )
    }
    if (intent.kind === 'face') {
      return preserveBuildAuthority(state, finishPv1fTurn(state, intent.facing))
    }
    throw invalidBattleIntent('Choose a final facing direction to finish the turn.')
  } catch (error) {
    if (error instanceof AurevaneError) throw error
    throw invalidBattleIntent(error instanceof Error ? error.message : undefined)
  }
}

async function findOwnedCharacter(
  repository: CharacterRepository,
  userId: string,
  characterId: string,
): Promise<CharacterRecord | null> {
  if (repository.findByOwnerId) {
    return repository.findByOwnerId(userId, characterId)
  }

  // Compatibility path for the pre-PV-1F isolated tests, which model only base slot 0.
  const legacy = await repository.findByOwnerSlot(userId, 0)
  return legacy?.id === characterId ? legacy : null
}

export function createBattleSessionService({
  characters,
  battles,
  builds,
  combatContentResolver,
  readEffectTimingPolicy,
  readElevationPolicy,
  readWeather,
  readArenaNpc,
  readUsageProvenance = createBattleUsageProvenance,
}: Dependencies): BattleSessionService {
  function readSession(userId: string, battleSessionId: string): Promise<BattleSessionView>
  function readSession(
    userId: string,
    battleSessionId: string,
    knownVersion: number,
  ): Promise<BattleSessionView | null>
  async function readSession(
    userId: string,
    battleSessionId: string,
    knownVersion?: number,
  ): Promise<BattleSessionView | null> {
    const persisted = await battles.findBattleSession(userId, battleSessionId)
    if (!persisted) throw battleUnavailable()
    const snapshot = readPersistedEncounter(persisted.snapshot)
    if (
      snapshot.tactical.battle.battleId !== persisted.battleId ||
      snapshot.tactical.battle.rulesVersion !== persisted.rulesVersion ||
      snapshot.tactical.battle.contentVersion !== persisted.contentVersion
    ) {
      throw persistenceInvalid()
    }
    const viewer = deriveBattleViewerEntitlement(snapshot, persisted.controlledCombatantIds)
    if (knownVersion === persisted.battleVersion) return null
    return {
      battleSessionId: persisted.battleSessionId,
      battleVersion: persisted.battleVersion,
      snapshot: projectBattleSnapshot(snapshot, viewer),
      replayed: false,
      invalidation: null,
    }
  }

  return {
    async createSession(command) {
      const battleHallRecordId = command.battleHallRecordId ?? 'recruit-sparring'
      const allyCount = command.allyCount ?? 0,
        enemyCount = command.enemyCount ?? 1
      if (
        !Number.isInteger(allyCount) ||
        allyCount < 0 ||
        allyCount > 2 ||
        !Number.isInteger(enemyCount) ||
        enemyCount < 1 ||
        enemyCount > 5 ||
        1 + allyCount + enemyCount > 6 ||
        (battleHallRecordId !== 'recruit-sparring' && (allyCount !== 0 || enemyCount !== 1))
      ) {
        throw invalidBattleIntent('AI Sparring supports two teams and at most six participants.')
      }

      if (
        command.arenaNpcId &&
        (battleHallRecordId !== 'recruit-sparring' || allyCount !== 0 || enemyCount !== 1)
      ) {
        throw invalidBattleIntent('An Arena fighter can only be challenged in a duel.')
      }

      const requestedArenaId =
        battleHallRecordId === 'mastery-trial' || battleHallRecordId === 'guided-fundamentals'
          ? getTacticalHallRecord(battleHallRecordId).defaultArenaId
          : (command.arenaId ?? 'basic-training-floor')
      // Battle Hall difficulty is server-owned: full duels always use High AI,
      // while guided/legacy teaching records stay Easy regardless of client input.
      const requestedDifficulty = authoritativeBattleHallAiDifficulty(battleHallRecordId)
      const requestFingerprint = fingerprint(
        command.arenaNpcId
          ? {
              command: 'battle.create.arena-npc.v1',
              userId: command.userId,
              characterId: command.characterId,
              arenaNpcId: command.arenaNpcId,
              ...(command.realmRunId ? { realmRunId: command.realmRunId } : {}),
              ...(command.worldNpcEncounter ? { worldNpcEncounter: true } : {}),
            }
          : {
              command: 'battle.create.v5',
              userId: command.userId,
              characterId: command.characterId,
              arenaId: requestedArenaId,
              aiDifficulty: requestedDifficulty,
              battleHallRecordId,
              allyCount,
              enemyCount,
            },
      )
      const readCreationReplay = async (): Promise<BattleSessionView | null> => {
        const replay = await battles.findBattleCreationReplay?.({
          actorKey: command.userId,
          userId: command.userId,
          idempotencyKey: command.idempotencyKey,
          requestFingerprint,
        })
        if (!replay) return null
        const state = readPersistedEncounter(replay.snapshot)
        return {
          battleSessionId: replay.battleSessionId,
          battleVersion: replay.battleVersion,
          snapshot: projectBattleSnapshot(
            state,
            deriveBattleViewerEntitlement(state, [`character:${command.characterId}`]),
          ),
          replayed: true,
          invalidation: createBattleSessionChangedInvalidation({
            battleSessionId: replay.battleSessionId,
            battleVersion: replay.battleVersion,
            occurredAt: replay.createdAt,
            reason: 'created',
          }),
        }
      }
      const replay = await readCreationReplay()
      if (replay) return replay
      // Current character entry may refresh its published Primary profile. Capture only
      // after it completes so Core totals and the immutable build share that version.
      const character = await findOwnedCharacter(characters, command.userId, command.characterId)
      if (!character) {
        throw new AurevaneError('FORBIDDEN', 'That character is not available to this account.')
      }
      const arenaNpc = command.arenaNpcId ? await readArenaNpc?.(command.arenaNpcId) : null
      if (command.arenaNpcId && !arenaNpc) {
        const racedReplay = await readCreationReplay()
        if (racedReplay) return racedReplay
        throw invalidBattleIntent('That Arena fighter is unavailable.')
      }
      const arenaId = arenaNpc?.arenaId ?? requestedArenaId
      const aiDifficulty = arenaNpc?.aiDifficulty ?? requestedDifficulty
      const [committedBuildResult, committedBuildSnapshotResult] = await Promise.allSettled([
        builds
          ? builds.findActiveBuild(command.userId, command.characterId)
          : Promise.resolve(null),
        builds
          ? loadCharacterCommittedBuildSnapshot(command.userId, command.characterId, builds, true)
          : Promise.resolve(null),
      ])

      if (
        committedBuildResult.status === 'rejected' ||
        committedBuildSnapshotResult.status === 'rejected'
      ) {
        // A concurrent identical request may have committed after the first receipt read,
        // making fresh outside-battle preparation invalid. Its frozen result still wins.
        const racedReplay = await readCreationReplay()
        if (racedReplay) return racedReplay
      }
      if (committedBuildResult.status === 'rejected') throw committedBuildResult.reason
      if (committedBuildSnapshotResult.status === 'rejected') {
        throw committedBuildSnapshotResult.reason
      }
      const committedBuild = committedBuildResult.value
      const committedBuildSnapshot = committedBuildSnapshotResult.value

      if (builds && (!committedBuild || !committedBuildSnapshot)) {
        throw new AurevaneError(
          'PERSISTENCE_UNAVAILABLE',
          'The committed character build is unavailable right now.',
        )
      }

      if (committedBuildSnapshot)
        assertPreparedBattleSource(character, committedBuildSnapshot, committedBuild?.buildVersion)

      const [elevation, battlefieldWeather] = await Promise.all([
        readElevationPolicy ? readElevationPolicy() : defaultBattlefieldElevationPolicy(),
        command.realmRunId ? undefined : readWeather?.(),
      ])
      const elevationPolicy = parseBattlefieldElevationPolicy(elevation)
      const catalogue = await combatContentResolver?.captureCurrentCatalogue?.()
      const admissionResolver = catalogue?.resolver ?? combatContentResolver
      const baseEncounter = createVerticalSliceEncounter(
        character,
        arenaId,
        aiDifficulty,
        battleHallRecordId,
        committedBuild,
        allyCount,
        enemyCount,
        elevationPolicy,
      )
      baseEncounter.battlefieldElevationPolicy = elevationPolicy
      baseEncounter.effectTimingPolicy =
        catalogue?.policy ??
        (readEffectTimingPolicy
          ? await readEffectTimingPolicy()
          : defaultCombatEffectTimingPolicy())
      baseEncounter.effectStackingPolicyVersion = 1
      baseEncounter.percentageDotPolicyVersion = 1
      baseEncounter.dotTriggerPolicyVersion = 2
      baseEncounter.skillPacketPolicyVersion = 1
      baseEncounter.displacementPolicyVersion = 1
      baseEncounter.displacementOriginPolicyVersion = 1
      baseEncounter.rangeModifierPolicyVersion = 1
      baseEncounter.frozenGroundPolicyVersion = 1
      baseEncounter.airbornePolicyVersion = 1
      baseEncounter.airborneJumpPolicyVersion = 1
      baseEncounter.elementalDamagePolicyVersion = 2
      baseEncounter.dynamicInitiativePolicyVersion = 1
      baseEncounter.healingDownPolicyVersion = 1
      baseEncounter.conditionalDamageRoundingPolicyVersion = 1
      baseEncounter.blindsideActivationPolicyVersion = 1
      baseEncounter.abilityCooldownScopeVersion = 1
      baseEncounter.reflectBarrierPolicyVersion = 1
      baseEncounter.supportActionPolicyVersion = 1
      if (battleHallRecordId === 'recruit-sparring' || battleHallRecordId === 'mastery-trial')
        baseEncounter.starlessCrownPolicyVersion = 1
      if (baseEncounter.effectTimingPolicy?.tagAuthority === 'global') {
        baseEncounter.modularSkillPolicyVersion = 1
      }
      baseEncounter.groundEffectPolicyVersion = 1
      baseEncounter.groundContactPolicyVersion = 1
      baseEncounter.reversalPolicyVersion = 1
      baseEncounter.pierceCriticalPolicyVersion = 1
      baseEncounter.summonPotencyPolicyVersion = 1
      baseEncounter.ruinPolicyVersion = 1
      let encounter: BattleAuthoritativeEncounterState = {
        ...baseEncounter,
        ...(battlefieldWeather ? { battlefieldWeather } : {}),
      }
      if (builds) {
        if (!committedBuildSnapshot) {
          throw new AurevaneError(
            'PERSISTENCE_UNAVAILABLE',
            'The committed character build is unavailable right now.',
          )
        }
        encounter = {
          ...encounter,
          buildAuthority: admissionResolver
            ? await createResolvedBattleBuildAuthoritySnapshot(
                'pve',
                [
                  {
                    combatantId: `character:${character.id}`,
                    characterId: character.id,
                    snapshot: committedBuildSnapshot,
                    narratorIdentity: narratorIdentityForCharacter(character),
                  },
                ],
                admissionResolver,
              )
            : createBattleBuildAuthoritySnapshot('pve', [
                {
                  combatantId: `character:${character.id}`,
                  characterId: character.id,
                  snapshot: committedBuildSnapshot,
                  narratorIdentity: narratorIdentityForCharacter(character),
                },
              ]),
        }
      }
      if (arenaNpc) {
        const worldBattleOrigin = command.worldNpcEncounter
          ? 'npc'
          : command.realmRunId
            ? 'realm'
            : undefined
        const { id, name, portraitRef, revision, imageUrl } = arenaNpc
        encounter = {
          ...encounter,
          arenaNpc: { id, name, portraitRef, revision, ...(imageUrl ? { imageUrl } : {}) },
          ...(worldBattleOrigin ? { worldBattleOrigin } : {}),
          ...(worldBattleOrigin && command.battlefieldScenery
            ? { battlefieldScenery: command.battlefieldScenery }
            : {}),
        }
      }
      let startup: CreateBattleSessionInput['startup']
      if (encounter.buildAuthority) {
        const sources = await captureBattleBuildAbilitySources(
          encounter,
          encounter.buildAuthority,
          admissionResolver,
          battleHallRecordId === 'guided-fundamentals',
        )
        const startSnapshot = encounter
        const initialized = activateCombatAbilitySources(
          encounter,
          sources,
          PV1F_COMBAT_CONTENT,
          true,
        )
        encounter = {
          ...initialized.state,
          buildAuthority: encounter.buildAuthority,
        } as BattleAuthoritativeEncounterState
        if (sources.length)
          startup = {
            startSnapshot,
            events: initialized.events,
            privacyJournal: buildBattlePrivacyJournalInput({
              before: startSnapshot,
              after: encounter,
              commandKind: 'system',
              events: initialized.events,
            }),
          }
      }
      const battle = encounter.tactical.battle
      const usageBalance =
        command.realmRunId || command.worldNpcEncounter
          ? undefined
          : await readUsageProvenance('pve-recruit', [command.userId])
      const persisted = await battles.createBattleSession({
        actorKey: command.userId,
        idempotencyKey: command.idempotencyKey,
        requestFingerprint,
        userId: command.userId,
        battleId: battle.battleId,
        rulesVersion: battle.rulesVersion,
        contentVersion: battle.contentVersion,
        initialSnapshot: { ...encounter, usageBalance },
        ...(startup
          ? {
              startup: {
                ...startup,
                startSnapshot: { ...(startup.startSnapshot as object), usageBalance },
              },
            }
          : {}),
        participants: [
          {
            combatantId: `character:${character.id}`,
            participantRole: 'player',
            characterId: character.id,
          },
          // Persistence roles describe control/ownership; team membership lives in the snapshot.
          ...battle.combatants
            .filter((combatant) => combatant.id !== `character:${character.id}`)
            .map((combatant) => ({
              combatantId: combatant.id,
              participantRole: 'opponent' as const,
              characterId: null,
            })),
        ],
      })
      const persistedState = readPersistedEncounter(persisted.result.snapshot)
      const viewer = deriveBattleViewerEntitlement(persistedState, [`character:${character.id}`])

      return {
        battleSessionId: persisted.result.battleSessionId,
        battleVersion: persisted.result.battleVersion,
        snapshot: projectBattleSnapshot(persistedState, viewer),
        replayed: persisted.replayed,
        invalidation: createBattleSessionChangedInvalidation({
          battleSessionId: persisted.result.battleSessionId,
          battleVersion: persisted.result.battleVersion,
          occurredAt: persisted.result.createdAt,
          reason: 'created',
        }),
      }
    },

    getSession: readSession,
    getSessionIfChanged: readSession,

    async submitIntent(command) {
      const current = await battles.findBattleSession(command.userId, command.battleSessionId)
      if (!current) throw battleUnavailable()
      const state = readPersistedEncounter(current.snapshot)
      deriveBattleViewerEntitlement(state, current.controlledCombatantIds)
      const requestFingerprint = fingerprint({
        command: 'battle.intent.v3',
        battleSessionId: command.battleSessionId,
        expectedBattleVersion: command.expectedBattleVersion,
        intent: fingerprintBattleIntent(command.intent),
      })

      if (current.battleVersion !== command.expectedBattleVersion) {
        const replay = await battles.findBattleIntentReplay({
          actorKey: command.userId,
          idempotencyKey: command.idempotencyKey,
          requestFingerprint,
          userId: command.userId,
          battleSessionId: command.battleSessionId,
        })

        if (!replay) {
          throw new StaleBattleVersionError(current.battleVersion)
        }

        const replayState = readPersistedEncounter(replay.snapshot)
        const replayViewer = deriveBattleViewerEntitlement(
          replayState,
          current.controlledCombatantIds,
        )
        return {
          battleSessionId: replay.battleSessionId,
          battleVersion: replay.battleVersion,
          snapshot: projectBattleSnapshot(replayState, replayViewer),
          replayed: true,
          invalidation: createBattleSessionChangedInvalidation({
            battleSessionId: replay.battleSessionId,
            battleVersion: replay.battleVersion,
            occurredAt: replay.committedAt,
            reason: 'state_changed',
          }),
        }
      }

      assertPlayerControlledTurn(state, current.controlledCombatantIds)
      // Timeouts read the turn activity marker. A manual handoff must clear the streak before
      // changing actors, and the candidate is persisted only if the handoff succeeds.
      const commandState =
        state.rankedDuelPolicyVersion === 1 && command.intent.kind === 'face'
          ? resetPvpMissedTurnStreak(state)
          : state
      const resolved = await resolveIntent(commandState, command.intent, combatContentResolver)
      const resolvedIssues = validateStatDrivenCombatEncounterState(resolved.state)
      if (resolvedIssues.length > 0) {
        throw new AurevaneError(
          'PERSISTENCE_UNAVAILABLE',
          `The next battle state is invalid: ${resolvedIssues[0]!.field}: ${resolvedIssues[0]!.message}`,
        )
      }
      const privacyJournal = buildBattlePrivacyJournalInput({
        before: state,
        after: resolved.state,
        commandKind: battleIntentPrivacyKind(command.intent.kind),
        events: resolved.events,
      })
      const committed = await battles.commitBattleIntent({
        actorKey: command.userId,
        idempotencyKey: command.idempotencyKey,
        requestFingerprint,
        userId: command.userId,
        battleSessionId: command.battleSessionId,
        expectedBattleVersion: command.expectedBattleVersion,
        nextSnapshot: resolved.state,
        events: resolved.events,

        privacyJournal,
      })

      return projectCommittedBattleSession(committed, current.controlledCombatantIds)
    },
  }
}
