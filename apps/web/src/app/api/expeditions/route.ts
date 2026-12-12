import { AurevaneError } from '@aurevane/game-core/errors'
import { parsePvpLobbyId } from '@aurevane/validation/combat/pvp'

import { assertNoActiveBattle } from '@/server/account/active-game-session'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import {
  updatePartySurvey,
  type PartySurveyAction,
} from '@/server/expeditions/party-survey-service'
import { toServerErrorResponse } from '@/server/http/error-response'

function parseAction(input: unknown): PartySurveyAction | null {
  if (!input || typeof input !== 'object' || !('action' in input)) return null
  const { action } = input
  if (action === 'view' || action === 'start') return { action }
  const surveyId = 'surveyId' in input ? parsePvpLobbyId(input.surveyId) : null
  if (!surveyId) return null
  if (action === 'abandon') return { action, surveyId }
  if (action === 'check-in' && 'checkpoint' in input) {
    const { checkpoint } = input
    if (checkpoint === 0 || checkpoint === 1 || checkpoint === 2) {
      return { action, surveyId, checkpoint }
    }
  }
  return null
}

export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor()
    const character = await loadSelectedCharacter(actor)
    if (!character)
      throw new AurevaneError('FORBIDDEN', 'Select a character to open the expedition board.')
    const command = parseAction(await request.json().catch(() => null))
    if (!command) throw new AurevaneError('INVALID_REQUEST', 'Choose a survey action.')
    if (command.action !== 'view') await assertNoActiveBattle(actor.userId)
    const survey = await updatePartySurvey(actor.userId, character.id, command)
    return Response.json({ survey }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
