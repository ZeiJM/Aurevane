import { validCell } from './travel'
import { isFerryDirection, isIsolaServiceId } from './ferry'
import type { WorldCommand, WorldIntent, WorldRestorationActionId } from './types'
const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v)
export const isWorldUuid = (v: unknown): v is string =>
  typeof v === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)
export const PERSONAL_QUEST_INTERACTION_PREFIX = 'quest-run-'
export const REPEATABLE_ACTIVITY_INTERACTION_PREFIX = 'repeatable-travel-'
export const AVENGER_INTERACTION_PREFIX = 'avenger-'
export const MENTOR_INTERACTION_PREFIX = 'mentor-'
export function personalQuestRunId(interactionId: string): string | null {
  if (!interactionId.startsWith(PERSONAL_QUEST_INTERACTION_PREFIX)) return null
  const runId = interactionId.slice(PERSONAL_QUEST_INTERACTION_PREFIX.length)
  return isWorldUuid(runId) ? runId : null
}
export function repeatableActivityReference(interactionId: string): string | null {
  if (!interactionId.startsWith(REPEATABLE_ACTIVITY_INTERACTION_PREFIX)) return null
  const reference = interactionId.slice(REPEATABLE_ACTIVITY_INTERACTION_PREFIX.length)
  return isWorldUuid(reference) ? reference : null
}
export function avengerTicketReference(interactionId: string): string | null {
  if (!interactionId.startsWith(AVENGER_INTERACTION_PREFIX)) return null
  const ticketId = interactionId.slice(AVENGER_INTERACTION_PREFIX.length)
  return isWorldUuid(ticketId) ? ticketId : null
}
export function mentorReference(interactionId: string): string | null {
  if (!interactionId.startsWith(MENTOR_INTERACTION_PREFIX)) return null
  const reference = interactionId.slice(MENTOR_INTERACTION_PREFIX.length)
  return isWorldUuid(reference) ? reference : null
}
export function isWorldMentorAction(
  value: unknown,
): value is 'challenge-mentor' | 'train-mentor' | 'claim-mentor-reward' {
  return value === 'challenge-mentor' || value === 'train-mentor' || value === 'claim-mentor-reward'
}
export function isWorldRestorationAction(value: unknown): value is WorldRestorationActionId {
  return (
    value === 'choose-restoration' ||
    value === 'choose-restoration-trial' ||
    value === 'restore-item' ||
    value === 'claim-restoration'
  )
}
export function parseWorldCommand(value: unknown): WorldCommand | null {
  if (
    !object(value) ||
    !Number.isSafeInteger(value.expectedVersion) ||
    (value.expectedVersion as number) < 1 ||
    !isWorldUuid(value.commandId) ||
    !isWorldUuid(value.characterId) ||
    !object(value.intent)
  )
    return null
  const input = value.intent
  let intent: WorldIntent
  if (
    input.kind === 'tick' ||
    input.kind === 'stop' ||
    input.kind === 'cross' ||
    input.kind === 'leave-ferry'
  )
    intent = { kind: input.kind }
  else if (input.kind === 'cancel-ferry-booking') {
    if (
      typeof input.departureAt !== 'number' ||
      !Number.isSafeInteger(input.departureAt) ||
      input.departureAt < 1 ||
      !isFerryDirection(input.direction)
    )
      return null
    intent = { kind: input.kind, departureAt: input.departureAt, direction: input.direction }
  } else if (input.kind === 'buy-ferry-boarding' || input.kind === 'board-ferry') {
    if (
      typeof input.departureAt !== 'number' ||
      !Number.isSafeInteger(input.departureAt) ||
      input.departureAt < 1 ||
      (input.serviceId !== undefined && !isIsolaServiceId(input.serviceId))
    )
      return null
    intent = {
      kind: input.kind,
      departureAt: input.departureAt,
      ...(input.serviceId ? { serviceId: input.serviceId } : {}),
    }
  } else if (input.kind === 'walk' && object(input.destination)) {
    const p = input.destination
    if (
      (input.direction !== undefined &&
        input.direction !== 'north' &&
        input.direction !== 'east' &&
        input.direction !== 'south' &&
        input.direction !== 'west') ||
      (input.finishLanding !== undefined &&
        (input.finishLanding !== true || input.direction === undefined)) ||
      typeof p.sectorId !== 'string' ||
      p.sectorId.length > 64 ||
      typeof p.x !== 'number' ||
      typeof p.y !== 'number' ||
      !validCell({ x: p.x, y: p.y })
    )
      return null
    intent = {
      kind: 'walk',
      destination: { sectorId: p.sectorId, x: p.x, y: p.y },
      ...(input.direction === undefined ? {} : { direction: input.direction }),
      ...(input.finishLanding === true ? { finishLanding: true } : {}),
    }
  } else if (
    input.kind === 'interact' &&
    typeof input.interactionId === 'string' &&
    /^[a-z0-9][a-z0-9-]{0,99}$/.test(input.interactionId) &&
    (input.actionId === undefined ||
      input.actionId === 'accept' ||
      input.actionId === 'report' ||
      input.actionId === 'hand-over' ||
      input.actionId === 'claim-exchange' ||
      input.actionId === 'travel-realm' ||
      input.actionId === 'leave-realm' ||
      input.actionId === 'challenge-realm' ||
      input.actionId === 'challenge-npc' ||
      ((input.actionId === 'challenge-avenger' || input.actionId === 'claim-avenger-reward') &&
        avengerTicketReference(input.interactionId) !== null) ||
      (isWorldMentorAction(input.actionId) && mentorReference(input.interactionId) !== null) ||
      (input.actionId === 'claim-hunt-reward' &&
        repeatableActivityReference(input.interactionId) !== null) ||
      (isWorldRestorationAction(input.actionId) &&
        personalQuestRunId(input.interactionId) !== null))
  )
    intent = {
      kind: 'interact',
      interactionId: input.interactionId,
      ...(input.actionId === undefined ? {} : { actionId: input.actionId }),
    }
  else if (
    input.kind === 'autopath' &&
    typeof input.objectiveId === 'string' &&
    input.objectiveId.length <= 100
  )
    intent = { kind: 'autopath', objectiveId: input.objectiveId }
  else if (input.kind === 'attack' && isWorldUuid(input.targetId))
    intent = { kind: 'attack', targetId: input.targetId }
  else return null
  return {
    characterId: value.characterId,
    expectedVersion: value.expectedVersion as number,
    commandId: value.commandId,
    intent,
  }
}
