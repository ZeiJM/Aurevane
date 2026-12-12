import 'server-only'
import { createHash, randomUUID } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { AurevaneError } from '@aurevane/game-core/errors'
import type { NpcDialogueRequest } from '@aurevane/validation/combat/npc-design'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import {
  publicPeerPortraits,
  resetPublicPeerPortraits,
} from '@/server/character/public-portrait-cache'
import { resolvePublicCharacterImageUrl } from '@/media/public-character-portrait'
import {
  isSafe,
  newWorldState,
  samePosition,
  validCell,
  MAX_PERSISTED_ROUTE_STEPS,
} from '@/world/travel'
import { savedWorldGeometryRecovery } from './world-geometry-recovery'
import { STEP_MS } from '@/world/catalog'
import { isIsolaFerryDirection } from '@/world/ferry'
import { worldMovementReceiptBoundary, type WorldMovementReceipt } from '@/world/movement-receipt'
import type {
  WorldCommand,
  WorldInteractionActionId,
  WorldPlayer,
  WorldSceneViewport,
  WorldState,
  WorldView,
} from '@/world/types'
import { eventWorldObjectives } from './world-events'
import {
  loadWorldNpcs,
  peekWorldNpcs,
  readLocalNpcDialogue,
  resetWorldNpcReadCache,
} from './world-npcs'
import { projectPersonalQuests, projectRepeatableTravel } from './world-personal-quests'
import { localWorldInteractions } from './world-objectives'
import { WORLD_OBJECTIVES, approvedVoidSteps, isKnownCell, resolveSector } from './world-content'
import { projectWorldFerry } from './world-ferry'
import { isolaGeography } from './world-layout'
import {
  avengerTicketReference,
  isWorldRestorationAction,
  isWorldMentorAction,
  mentorReference,
  isWorldUuid,
  personalQuestRunId,
  repeatableActivityReference,
} from '@/world/command'
import { resolveWorldEnvironment } from '@/world/environment'
import { readWorldEnvironmentSettings } from './world-environment-store'
import {
  projectWorld,
  projectWorldPlayers,
  projectWorldSector,
  resolveWorldIntent,
} from './world-service'

export function worldRpcError(error: { message?: string; code?: string }): never {
  const message = error.message ?? ''
  if (message.includes('WORLD_NOT_OWNED') || message === 'ITEM_OWNERSHIP')
    throw new AurevaneError('FORBIDDEN', 'That character is unavailable.')
  if (
    message.includes('WORLD_STALE') ||
    message.includes('WORLD_VOID_RETURN_DUE') ||
    error.code === 'PT409' ||
    error.code === '40001'
  )
    throw new AurevaneError(
      'STALE_VERSION',
      'The world changed. Refresh your position and try again.',
    )
  if (message.includes('WORLD_COMMAND_CONFLICT'))
    throw new AurevaneError('IDEMPOTENCY_CONFLICT', 'That travel command was already used.')
  if (message.includes('WORLD_TRAINING'))
    throw new AurevaneError(
      'INVALID_REQUEST',
      'Stop Passive Training before travelling or fighting.',
    )
  if (message.includes('WORLD_ACTIVE_BATTLE'))
    throw new AurevaneError('INVALID_REQUEST', 'Return to your active battle.')
  if (message.includes('WORLD_SPECTATING'))
    throw new AurevaneError('INVALID_REQUEST', 'Leave spectating before travelling.')
  if (message === 'WORLD_NPC_CHALLENGE_UNAVAILABLE')
    throw new AurevaneError('INVALID_REQUEST', 'This NPC challenge is no longer available.')
  if (message === 'WORLD_NPC_CHALLENGE_OUT_OF_RANGE')
    throw new AurevaneError(
      'INVALID_REQUEST',
      'Stop moving within reach of the NPC before challenging them.',
    )
  if (message.includes('WORLD_TARGET'))
    throw new AurevaneError('INVALID_REQUEST', 'That player is no longer within reach.')
  if (message.includes('WORLD_QUEST_OUT_OF_RANGE'))
    throw new AurevaneError(
      'INVALID_REQUEST',
      'Return to the quest giver and stop moving before replying.',
    )
  if (message === 'WORLD_QUEST_ITEMS_MISSING')
    throw new AurevaneError('INVALID_REQUEST', 'You no longer carry all of the required items.')
  if (message === 'ITEM_CAPACITY')
    throw new AurevaneError(
      'INVALID_REQUEST',
      'Make room in your inventory before collecting this item.',
    )
  if (message === 'ITEM_BATTLE_ACTIVE')
    throw new AurevaneError('INVALID_REQUEST', 'Return to your active battle.')
  if (
    message === 'EVENT_PERSONAL_EXCHANGE_ITEMS_UNAVAILABLE' ||
    message === 'ITEM_DEFINITION_UNAVAILABLE'
  )
    throw new AurevaneError('INVALID_REQUEST', 'An item in this exchange is currently unavailable.')
  if (message === 'EVENT_INVENTORY_RESTORATION_WEAPON_UNAVAILABLE')
    throw new AurevaneError('INVALID_REQUEST', 'The restored weapon is currently unavailable.')
  if (message === 'WORLD_RESTORATION_WEAPON_ALREADY_EARNED')
    throw new AurevaneError('INVALID_REQUEST', 'You have already earned this restored weapon.')
  if (message.includes('WORLD_QUEST_ACTION_UNAVAILABLE'))
    throw new AurevaneError('INVALID_REQUEST', 'This quest response is no longer available.')
  if (message.includes('WORLD_FERRY_PORT'))
    throw new AurevaneError(
      'INVALID_REQUEST',
      'Stop at the ferry terminal to buy boarding or board.',
    )
  if (message.includes('WORLD_FERRY_TICKET_REQUIRED'))
    throw new AurevaneError('INVALID_REQUEST', 'Buy boarding for this sailing first.')
  if (message.includes('WORLD_FERRY_TICKET_ACTIVE'))
    throw new AurevaneError('INVALID_REQUEST', 'You already have boarding for another sailing.')
  if (message.includes('WORLD_FERRY_BOARDING_CLOSED'))
    throw new AurevaneError('INVALID_REQUEST', 'Boarding has not opened for this sailing.')
  if (message.includes('WORLD_FERRY_CANCEL_UNAVAILABLE'))
    throw new AurevaneError(
      'INVALID_REQUEST',
      'That unboarded reservation is no longer available to cancel.',
    )
  if (message.includes('WORLD_FERRY_WINDOW'))
    throw new AurevaneError('INVALID_REQUEST', 'This sailing has departed.')
  if (message.includes('WORLD_FERRY_UNDERWAY'))
    throw new AurevaneError('INVALID_REQUEST', 'Disembark after the ferry reaches its destination.')
  if (message.includes('WORLD_STEP_NOT_DUE'))
    throw new AurevaneError('INVALID_REQUEST', 'Your next step is not due yet.')
  throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'World travel is temporarily unavailable.')
}
function storedState(state: WorldState) {
  const sector = resolveSector(state.position.sectorId)
  if (!sector)
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'This location cannot be loaded safely.')
  return { ...state, safe: isSafe(sector, state.position) }
}
function movementCommitKind<T extends WorldCommand['intent']['kind']>(
  kind: T,
  previous: WorldState,
  next: WorldState,
) {
  const last = previous.route.at(-1)?.position
  // The database validates every advanced step on the old window. Once that
  // window is exhausted, a replacement route must commit as a replan, not a tick.
  if (
    kind === 'tick' &&
    previous.routeDestination &&
    last &&
    samePosition(last, next.position) &&
    next.route.length
  )
    return previous.routeObjectiveId ? 'autopath' : 'walk'
  return kind
}
let movementReaderRetryAt = 0

async function readWorldData(
  userId: string,
  characterId: string,
  {
    ownedOnly = false,
    materializeExpired = true,
    recoveryRetry = 0,
  }: { ownedOnly?: boolean; materializeExpired?: boolean; recoveryRetry?: number } = {},
): Promise<{
  state: unknown
  players: WorldPlayer[]
  serverNow: number
  eventObjectives?: unknown
  personalQuests?: unknown
  repeatableActivities?: unknown
  trainingExpired?: boolean
  blocked?: string
  battleSessionId?: string
  lastCommandId?: string
  lastCommandFingerprint?: string
}> {
  const reader = createSupabaseAdminClient()
  const params = {
    p_user_id: userId,
    p_character_id: characterId,
    p_initial_state: storedState(newWorldState()),
  }
  const useMovementReader = ownedOnly && Date.now() >= movementReaderRetryAt
  let { data, error } = await reader.rpc(
    useMovementReader ? 'read_world_movement_authority_v1' : 'read_world_state_v1',
    params,
  )
  // Support the existing application/database rollout order and an older
  // disposable database. No authority or transport error uses this fallback.
  if (useMovementReader && ['42883', 'PGRST202'].includes(error?.code ?? '')) {
    movementReaderRetryAt = Date.now() + 30_000
    const fallback = await reader.rpc('read_world_state_v1', params)
    data = fallback.data
    error = fallback.error
  }
  if (error) worldRpcError(error)
  if (
    !data ||
    typeof data !== 'object' ||
    !data.state ||
    !Array.isArray(data.players) ||
    typeof data.serverNow !== 'number'
  )
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'World state could not be loaded.')
  const persisted = data.state as WorldState
  const recovery = savedWorldGeometryRecovery(persisted.position)
  if (recovery && !data.blocked && !data.battleSessionId) {
    if (recoveryRetry >= 2)
      throw new AurevaneError('STALE_VERSION', 'Your location changed. Refresh the world map.')
    const arrival = resolveSector(recovery.sectorId)
    if (!arrival)
      throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Safe recovery terrain is unavailable.')
    const repair = await createSupabaseAdminClient().rpc('recover_world_saved_geometry_v1', {
      p_user_id: userId,
      p_character_id: characterId,
      p_expected_version: persisted.version,
      p_from_sector_id: persisted.position.sectorId,
      p_from_x: persisted.position.x,
      p_from_y: persisted.position.y,
      p_to_sector_id: recovery.sectorId,
      p_to_x: recovery.x,
      p_to_y: recovery.y,
      p_to_safe: isSafe(arrival, recovery),
    })
    if (repair.error && !['PT409', '40001', '55P03'].includes(repair.error.code ?? ''))
      worldRpcError(repair.error)
    // An overlapping movement/teleport is authoritative; re-read, never
    // overwrite its version or return a made-up recovery acknowledgement.
    return readWorldData(userId, characterId, {
      ownedOnly,
      materializeExpired,
      recoveryRetry: recoveryRetry + 1,
    })
  }
  // Materialize through the existing training authority in a separate transaction,
  // before re-reading world state. Never invert its character -> training lock order.
  if (materializeExpired && data.trainingExpired === true) {
    const result = await createSupabaseAdminClient().rpc('materialize_training_report_v2', {
      p_user_id: userId,
      p_character_id: characterId,
    })
    if (result.error) worldRpcError(result.error)
    return readWorldData(userId, characterId, { ownedOnly, materializeExpired: false })
  }
  return data
}
const ENVIRONMENT_TTL_MS = 5_000
let environmentCache: {
  at: number
  value: Awaited<ReturnType<typeof readWorldEnvironmentSettings>>
} | null = null
export async function resolveWorldPlayerImages(players: readonly WorldPlayer[]) {
  const profileImages = await publicPeerPortraits(players.map((player) => player.characterId))
  return players.map((player) => ({
    ...player,
    imageUrl: resolvePublicCharacterImageUrl(
      profileImages.get(player.characterId),
      player.portraitRef,
      true,
    ),
  }))
}
async function cachedEnvironmentSettings() {
  const now = Date.now()
  if (environmentCache && now - environmentCache.at < ENVIRONMENT_TTL_MS)
    return environmentCache.value
  const value = await readWorldEnvironmentSettings()
  environmentCache = { at: now, value }
  return value
}
export function resetWorldReadCaches() {
  movementReaderRetryAt = 0
  resetWorldNpcReadCache()
  resetPublicPeerPortraits()
  environmentCache = null
}
export async function readWorldDialogue(userId: string, request: NpcDialogueRequest) {
  const data = await readWorldData(userId, request.characterId, {
    ownedOnly: true,
    materializeExpired: false,
  })
  const page =
    !data.blocked &&
    !data.battleSessionId &&
    (await readLocalNpcDialogue(data.state as WorldState, request))
  if (!page) throw new AurevaneError('INVALID_REQUEST', 'That reply is no longer available here.')
  return page
}

export async function readWorld(
  userId: string,
  characterId: string,
  viewport?: WorldSceneViewport,
) {
  return presentWorldWithRetry(
    userId,
    characterId,
    await readWorldData(userId, characterId, { ownedOnly: true }),
    viewport,
  )
}
/** Encounter preparation needs local visibility and attack authority, not scene presentation. */
function projectWorldAttackAuthority(data: Awaited<ReturnType<typeof readWorldData>>) {
  if (data.blocked) worldRpcError({ message: data.blocked })
  const state = data.state as WorldState
  return {
    state,
    serverNow: data.serverNow,
    players: projectWorldPlayers(state, data.players, [state.position.sectorId]),
  }
}
export async function readWorldAttackAuthority(userId: string, characterId: string) {
  return projectWorldAttackAuthority(await readWorldData(userId, characterId))
}
/** A confirmed route can reach attack range between heartbeats. Persist due owned steps first. */
export async function settleWorldAttackAuthority(
  userId: string,
  characterId: string,
  expectedVersion: number,
) {
  const current = await readWorldData(userId, characterId)
  const authority = projectWorldAttackAuthority(current)
  const { state } = authority
  if (state.version !== expectedVersion)
    throw new AurevaneError(
      'STALE_VERSION',
      'Your position changed. Try again from the updated map.',
    )
  if (!state.route.length || state.nextStepAt === null || state.nextStepAt > current.serverNow)
    return authority
  const intent = { kind: 'tick' } as const
  const next = resolveWorldIntent(state, intent, current.serverNow, [
    ...WORLD_OBJECTIVES,
    ...eventWorldObjectives(current.eventObjectives),
    ...projectPersonalQuests(current.personalQuests).objectives,
    ...projectRepeatableTravel(current.repeatableActivities).objectives,
  ])
  const fingerprint = createHash('sha256')
    .update(JSON.stringify({ characterId, expectedVersion, intent }))
    .digest('hex')
  const { data, error } = await createSupabaseAdminClient().rpc('commit_world_state_v1', {
    p_user_id: userId,
    p_character_id: characterId,
    p_expected_version: expectedVersion,
    p_command_id: randomUUID(),
    p_kind: movementCommitKind(intent.kind, state, next),
    p_next_state: storedState(next),
    p_request_fingerprint: fingerprint,
  })
  if (error) worldRpcError(error)
  if (!data || !Number.isSafeInteger(data.version) || data.version !== expectedVersion + 1)
    throw new AurevaneError(
      'PERSISTENCE_UNAVAILABLE',
      'Your confirmed position could not be loaded.',
    )
  const settled = await readWorldAttackAuthority(userId, characterId)
  if (settled.state.version !== data.version)
    throw new AurevaneError(
      'STALE_VERSION',
      'Your position changed. Try again from the updated map.',
    )
  return settled
}
class WorldSceneChanged extends AurevaneError {
  constructor() {
    super('STALE_VERSION', 'Your position changed. Refresh the map and try again.')
  }
}
async function presentWorldWithRetry(
  userId: string,
  characterId: string,
  data: Awaited<ReturnType<typeof readWorldData>>,
  viewport?: WorldSceneViewport,
) {
  try {
    return await presentWorldData(userId, characterId, data, viewport)
  } catch (error) {
    if (!(error instanceof WorldSceneChanged)) throw error
  }
  // A movement commit can race the split owned/scene reads. Retry only this
  // read conflict once; never publish partial legacy peers or repeat a command.
  return presentWorldData(
    userId,
    characterId,
    await readWorldData(userId, characterId, { ownedOnly: true }),
    viewport,
  )
}
async function presentWorldData(
  userId: string,
  characterId: string,
  data: Awaited<ReturnType<typeof readWorldData>>,
  viewport?: WorldSceneViewport,
) {
  const quests = projectPersonalQuests(data.personalQuests)
  const activities = projectRepeatableTravel(data.repeatableActivities)
  const objectives = [
    ...WORLD_OBJECTIVES,
    ...eventWorldObjectives(data.eventObjectives),
    ...quests.objectives,
    ...activities.objectives,
  ]
  const state = data.state as WorldState
  // Build the expensive terrain projection once. Only its server-derived scene IDs
  // can widen presence; unsurveyed cells are filtered before images or serialization.
  const view = projectWorld(state, [], data.serverNow, objectives, undefined, viewport)
  view.interactions.push(...quests.interactions, ...activities.interactions)
  const sceneSectorIds = view.sectors.map((sector) => sector.id)
  const [presence, environmentSettings, localNpcs] = await Promise.all([
    (async () => {
      const args = {
        p_user_id: userId,
        p_character_id: characterId,
        p_expected_version: state.version,
        p_scene_sector_ids: sceneSectorIds,
        p_initial_position: newWorldState().position,
      }
      const client = createSupabaseAdminClient()
      const result = await client.rpc('read_world_scene_players_v2', args)
      const code = result.error?.code
      if (code === '42883' || code === 'PGRST202' || code === '55P03')
        return { ...(await client.rpc('read_world_scene_players_v1', args)), live: false }
      return { ...result, live: true }
    })(),
    cachedEnvironmentSettings(),
    loadWorldNpcs(state),
  ])
  if (presence.error) worldRpcError(presence.error)
  const scene = presence.data
  if (
    !scene ||
    !Number.isSafeInteger(scene.version) ||
    !Array.isArray(scene.players) ||
    scene.players.length > 200
  )
    throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'World presence could not be loaded.')
  if (scene.version !== state.version) throw new WorldSceneChanged()
  const players = projectWorldPlayers(state, scene.players, sceneSectorIds)
  view.players = await resolveWorldPlayerImages(players)
  view.npcs = localNpcs.npcs
  view.interactions.push(...localNpcs.interactions)
  view.livePresence = presence.live
  view.environment = resolveWorldEnvironment(data.serverNow, environmentSettings)
  view.characterId = characterId
  view.battleSessionId = typeof data.battleSessionId === 'string' ? data.battleSessionId : null
  view.movementBlocked =
    data.blocked === 'WORLD_TRAINING_ACTIVE'
      ? 'Stop Passive Training to travel.'
      : data.blocked === 'WORLD_SPECTATING'
        ? 'Leave spectating to travel.'
        : data.blocked === 'WORLD_ACTIVE_BATTLE'
          ? 'Return to your active battle.'
          : null
  return {
    state,
    view,
    objectives,
    lastCommandId: data.lastCommandId as string | null,
    lastCommandFingerprint: data.lastCommandFingerprint as string | null,
  }
}
export interface WorldCommandTimings {
  authority?: number
  resolve?: number
  persist?: number
  confirm?: number
}

export function commitWorldCommand(
  userId: string,
  characterId: string,
  command: WorldCommand,
  compactMovement?: false,
  receivedAt?: string,
  timings?: WorldCommandTimings,
): Promise<WorldView>
export function commitWorldCommand(
  userId: string,
  characterId: string,
  command: WorldCommand,
  compactMovement: true,
  receivedAt?: undefined,
  timings?: WorldCommandTimings,
): Promise<WorldMovementReceipt>
export function commitWorldCommand(
  userId: string,
  characterId: string,
  command: WorldCommand,
  compactMovement: boolean,
  receivedAt?: undefined,
  timings?: WorldCommandTimings,
): Promise<WorldView | WorldMovementReceipt>
export async function commitWorldCommand(
  userId: string,
  characterId: string,
  command: WorldCommand,
  compactMovement = false,
  receivedAt?: string,
  timings?: WorldCommandTimings,
) {
  // Intent resolution needs authority, not terrain/scene/portrait/environment presentation.
  // Keep training materialization in this read and blocking/version checks in the commit RPC.
  const readStarted = performance.now()
  const current = await readWorldData(userId, characterId, { ownedOnly: compactMovement })
  const authorityAt = performance.now()
  if (timings) timings.authority = authorityAt - readStarted
  const state = current.state as WorldState
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify({
        characterId,
        expectedVersion: command.expectedVersion,
        intent: command.intent,
      }),
    )
    .digest('hex')
  if (command.intent.kind === 'cancel-ferry-booking') {
    const { error } = await createSupabaseAdminClient().rpc('cancel_world_ferry_booking_v1', {
      p_user_id: userId,
      p_character_id: characterId,
      p_expected_version: command.expectedVersion,
      p_command_id: command.commandId,
      p_request_fingerprint: fingerprint,
      p_direction: command.intent.direction,
      p_departure_at: command.intent.departureAt,
    })
    if (error) worldRpcError(error)
    return (await readWorld(userId, characterId)).view
  }
  if (
    command.intent.kind === 'buy-ferry-boarding' ||
    command.intent.kind === 'board-ferry' ||
    command.intent.kind === 'leave-ferry'
  ) {
    const serviceId = command.intent.kind === 'leave-ferry' ? null : command.intent.serviceId
    const regional =
      serviceId != null ||
      (command.intent.kind === 'leave-ferry' && isIsolaFerryDirection(state.ferry?.direction))
    if (regional && !isolaGeography)
      throw new AurevaneError('INVALID_REQUEST', 'That ferry service is unavailable.')
    const { error } = await createSupabaseAdminClient().rpc(
      regional
        ? 'commit_world_isola_ferry_v3'
        : isolaGeography
          ? 'commit_world_ferry_v5'
          : 'commit_world_ferry_v4',
      {
        p_user_id: userId,
        p_character_id: characterId,
        p_expected_version: command.expectedVersion,
        p_command_id: command.commandId,
        p_kind: command.intent.kind,
        p_departure_at: command.intent.kind === 'leave-ferry' ? null : command.intent.departureAt,
        p_request_fingerprint: fingerprint,
        ...(regional ? { p_service_id: serviceId ?? null } : {}),
      },
    )
    if (error) worldRpcError(error)
    return (await readWorld(userId, characterId)).view
  }
  if (command.intent.kind === 'interact' && command.intent.actionId === 'challenge-npc') {
    const npcId = command.intent.interactionId.startsWith('npc-challenge-')
      ? command.intent.interactionId.slice('npc-challenge-'.length)
      : null
    if (!isWorldUuid(npcId) || npcId !== npcId.toLowerCase())
      throw new AurevaneError('INVALID_REQUEST', 'Choose a valid World NPC challenge.')
    const { startWorldNpcBattle } = await import('./world-npc-battle')
    const battleSessionId = await startWorldNpcBattle(
      userId,
      characterId,
      npcId,
      command,
      fingerprint,
    )
    const { view } = await readWorld(userId, characterId)
    return { ...view, battleSessionId }
  }
  if (
    command.intent.kind === 'interact' &&
    (command.intent.actionId === 'challenge-avenger' ||
      command.intent.actionId === 'claim-avenger-reward')
  ) {
    const ticketId = avengerTicketReference(command.intent.interactionId)
    if (!ticketId) throw new AurevaneError('INVALID_REQUEST', 'Choose a valid private challenge.')
    if (command.intent.actionId === 'challenge-avenger') {
      const { startWorldAvengerBattle } = await import('./world-npc-battle')
      const battleSessionId = await startWorldAvengerBattle(
        userId,
        characterId,
        ticketId,
        command,
        fingerprint,
      )
      const { view } = await readWorld(userId, characterId)
      return { ...view, battleSessionId }
    }
    const { error } = await createSupabaseAdminClient().rpc('claim_world_avenger_reward_v1', {
      p_user_id: userId,
      p_character_id: characterId,
      p_expected_version: command.expectedVersion,
      p_command_id: command.commandId,
      p_ticket_id: ticketId,
      p_request_fingerprint: fingerprint,
    })
    if (error) worldRpcError(error)
    return (await readWorld(userId, characterId)).view
  }
  if (command.intent.kind === 'interact' && isWorldMentorAction(command.intent.actionId)) {
    const reference = mentorReference(command.intent.interactionId)
    if (!reference) throw new AurevaneError('INVALID_REQUEST', 'Choose a valid Mentor action.')
    if (command.intent.actionId !== 'claim-mentor-reward') {
      const { startWorldMentorBattle } = await import('./world-npc-battle')
      const battleSessionId = await startWorldMentorBattle(
        userId,
        characterId,
        reference,
        command.intent.actionId === 'train-mentor',
        command,
        fingerprint,
      )
      return { ...(await readWorld(userId, characterId)).view, battleSessionId }
    }
    const { error } = await createSupabaseAdminClient().rpc('claim_world_mentor_reward_v1', {
      p_user_id: userId,
      p_character_id: characterId,
      p_expected_version: command.expectedVersion,
      p_command_id: command.commandId,
      p_mentor_battle_id: reference,
      p_request_fingerprint: fingerprint,
    })
    if (error) worldRpcError(error)
    return (await readWorld(userId, characterId)).view
  }
  const commitPersonalQuest = async (runId: string, actionId: WorldInteractionActionId) => {
    const { error } = await createSupabaseAdminClient().rpc('commit_world_personal_quest_v1', {
      p_user_id: userId,
      p_character_id: characterId,
      p_expected_version: command.expectedVersion,
      p_command_id: command.commandId,
      p_run_id: runId,
      p_action: actionId,
      p_request_fingerprint: fingerprint,
    })
    if (error) worldRpcError(error)
    return (await readWorld(userId, characterId)).view
  }
  if (command.intent.kind === 'interact' && isWorldRestorationAction(command.intent.actionId)) {
    const runId = personalQuestRunId(command.intent.interactionId)
    if (!runId) throw new AurevaneError('INVALID_REQUEST', 'Choose a valid restoration quest.')
    // Only the database can distinguish a stale restoration from its durable receipt.
    return commitPersonalQuest(runId, command.intent.actionId)
  }
  if (command.intent.kind === 'interact') {
    const referenceId = repeatableActivityReference(command.intent.interactionId)
    if (referenceId) {
      if (
        command.intent.actionId !== 'accept' &&
        command.intent.actionId !== 'report' &&
        command.intent.actionId !== 'claim-hunt-reward'
      )
        throw new AurevaneError('INVALID_REQUEST', 'Choose an explicit activity response.')
      const params = {
        p_user_id: userId,
        p_character_id: characterId,
        p_expected_version: command.expectedVersion,
        p_command_id: command.commandId,
        p_reference_id: referenceId,
        p_action: command.intent.actionId,
        p_request_fingerprint: fingerprint,
      }
      const client = createSupabaseAdminClient()
      const { error } =
        command.intent.actionId === 'report' && receivedAt
          ? await client.rpc('commit_world_repeatable_activity_v2', {
              ...params,
              p_received_at: receivedAt,
            })
          : await client.rpc('commit_world_repeatable_travel_v1', params)
      if (error) worldRpcError(error)
      return (await readWorld(userId, characterId)).view
    }
  }
  if (current.lastCommandId === command.commandId) {
    if (current.lastCommandFingerprint !== fingerprint)
      throw new AurevaneError('IDEMPOTENCY_CONFLICT', 'That travel command was already used.')
    if (compactMovement) return movementReceipt(characterId, current)
    return (await presentWorldWithRetry(userId, characterId, current)).view
  }
  if (state.version !== command.expectedVersion)
    throw new AurevaneError(
      'STALE_VERSION',
      'Your position changed. Try again from the updated map.',
    )
  if (command.intent.kind === 'attack')
    throw new AurevaneError('INVALID_REQUEST', 'Use the encounter command for attacks.')
  if (command.intent.kind === 'interact') {
    const runId = personalQuestRunId(command.intent.interactionId)
    if (runId) {
      if (!command.intent.actionId)
        throw new AurevaneError('INVALID_REQUEST', 'Choose an explicit quest response.')
      if (command.intent.actionId === 'challenge-realm') {
        const { startPersonalRealmBattle } = await import('./world-realm-battle')
        const battle = await startPersonalRealmBattle(
          userId,
          characterId,
          runId,
          command,
          fingerprint,
        )
        const { view } = await readWorld(userId, characterId)
        return { ...view, battleSessionId: battle.battleSessionId }
      }
      return commitPersonalQuest(runId, command.intent.actionId)
    }
    if (command.intent.actionId?.endsWith('-realm'))
      throw new AurevaneError('INVALID_REQUEST', 'Choose a valid realm interaction.')
  }
  const resolveStarted = performance.now()
  const next = resolveWorldIntent(state, command.intent, current.serverNow, [
    ...WORLD_OBJECTIVES,
    ...eventWorldObjectives(current.eventObjectives),
    ...projectPersonalQuests(current.personalQuests).objectives,
    ...projectRepeatableTravel(current.repeatableActivities).objectives,
  ])
  const persistStarted = performance.now()
  if (timings) timings.resolve = persistStarted - resolveStarted
  const client = createSupabaseAdminClient()
  const params = {
    p_user_id: userId,
    p_character_id: characterId,
    p_expected_version: command.expectedVersion,
    p_command_id: command.commandId,
    p_kind: movementCommitKind(command.intent.kind, state, next),
    p_next_state: storedState(next),
    p_request_fingerprint: fingerprint,
  }
  let result = await client.rpc('commit_world_state_v1', params)
  // The database rolled back the write when its lock budget expired. Give the
  // holder time to finish, then retry the same authority version and command ID.
  if (compactMovement && result.error?.code === '55P03') {
    await delay(100)
    result = await client.rpc('commit_world_state_v1', params)
  }
  const { data: committed, error } = result
  if (timings) timings.persist = performance.now() - persistStarted
  if (error) worldRpcError(error)
  if (compactMovement) {
    if (
      !committed ||
      typeof committed !== 'object' ||
      !Number.isSafeInteger(committed.version) ||
      committed.version <= state.version
    )
      throw new AurevaneError(
        'PERSISTENCE_UNAVAILABLE',
        'Movement approval could not be loaded safely.',
      )
    const approved = committedMovementState(committed, state.version + 1)
    if (
      approved &&
      ['walk', 'autopath', 'tick'].includes(command.intent.kind) &&
      !current.blocked &&
      !current.battleSessionId
    ) {
      // SQL returns the normalized state committed under the authority locks.
      // Do not delay its acknowledgement behind another read of peers/events.
      // Existing independent hydration/next commands observe any later block.
      // Elapsed time advances display only; persistence still uses the DB read clock.
      return movementReceipt(characterId, {
        ...current,
        state: approved,
        serverNow: current.serverNow + Math.floor(Math.max(0, performance.now() - authorityAt)),
      })
    }
    // This lean read supplies the database clock and any concurrent blocking state.
    // Presentation is deliberately independent of the mutation response.
    const confirmStarted = performance.now()
    const confirmed = await readWorldData(userId, characterId, { ownedOnly: true })
    if (timings) timings.confirm = performance.now() - confirmStarted
    if ((confirmed.state as WorldState).version < committed.version)
      throw new AurevaneError(
        'PERSISTENCE_UNAVAILABLE',
        'Movement approval could not be loaded safely.',
      )
    return movementReceipt(characterId, confirmed)
  }
  return (await readWorld(userId, characterId)).view
}
function committedMovementState(value: unknown, version: number): WorldState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const state = value as Partial<WorldState>
  if (
    state.version !== version ||
    !state.position ||
    typeof state.position.sectorId !== 'string' ||
    !validCell(state.position) ||
    !resolveSector(state.position.sectorId) ||
    !Array.isArray(state.route) ||
    state.route.length > MAX_PERSISTED_ROUTE_STEPS ||
    !state.route.every(
      (step) =>
        step?.position &&
        typeof step.position.sectorId === 'string' &&
        validCell(step.position) &&
        Number.isSafeInteger(step.durationMs) &&
        step.durationMs >= STEP_MS,
    ) ||
    !(
      state.nextStepAt === null ||
      (Number.isSafeInteger(state.nextStepAt) && state.nextStepAt! >= 0)
    ) ||
    (state.route.length > 0 && state.nextStepAt === null) ||
    !state.discoveries ||
    typeof state.discoveries !== 'object' ||
    Array.isArray(state.discoveries) ||
    !Array.isArray(state.completedObjectives)
  )
    return null
  return state as WorldState
}
function movementReceipt(
  characterId: string,
  data: Awaited<ReturnType<typeof readWorldData>>,
): WorldMovementReceipt {
  const state = data.state as WorldState
  // The confirmed origin must be supplied even after a slow reply crosses the
  // previous scene horizon. This is private-filtered terrain, with no scene I/O.
  const sector = resolveSector(state.position.sectorId)
  const approvedRoute = approvedVoidSteps(state)
  const currentSector = sector ? projectWorldSector(state, sector, approvedRoute) : undefined
  if (!currentSector)
    throw new AurevaneError(
      'PERSISTENCE_UNAVAILABLE',
      'Movement terrain could not be loaded safely.',
    )
  // A short lookahead keeps the first approaching boundary drawable before
  // scene hydration. Only the currently known part of that sector is supplied.
  const boundary = worldMovementReceiptBoundary(state.position, state.route)
  const upcoming =
    boundary && (approvedRoute.includes(boundary) || isKnownCell(state, boundary.position))
      ? resolveSector(boundary.position.sectorId)
      : null
  const upcomingSector = upcoming ? projectWorldSector(state, upcoming, approvedRoute) : undefined
  const npcs = peekWorldNpcs(state)
  return {
    ferry: projectWorldFerry(state, data.serverNow),
    kind: 'movement',
    currentSector,
    ...(upcomingSector ? { upcomingSector } : {}),
    ...(npcs ? { npcs: npcs.npcs } : {}),
    interactions: [...localWorldInteractions(state), ...(npcs?.interactions ?? [])],
    characterId,
    version: state.version,
    serverNow: data.serverNow,
    position: state.position,
    route: state.route,
    nextStepAt: state.nextStepAt,
    routeObjectiveId: state.route.length ? (state.routeObjectiveId ?? null) : null,
    routeDestination: state.route.length ? (state.routeDestination ?? null) : null,
    battleSessionId: typeof data.battleSessionId === 'string' ? data.battleSessionId : null,
    movementBlocked:
      data.blocked === 'WORLD_TRAINING_ACTIVE'
        ? 'Stop Passive Training to travel.'
        : data.blocked === 'WORLD_SPECTATING'
          ? 'Leave spectating to travel.'
          : data.blocked === 'WORLD_ACTIVE_BATTLE'
            ? 'Return to your active battle.'
            : null,
  }
}
