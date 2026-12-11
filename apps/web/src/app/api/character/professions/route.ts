import { AurevaneError } from '@aurevane/game-core/errors'
import { getAuthRequestOrigin } from '@/lib/auth/request-origin'
import {
  PROFESSION_IDS,
  type ChooseProfessionCommand,
  type ProfessionId,
} from '@/lib/professions/professions'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'
import { chooseProfession, readProfessions } from '@/server/professions/professions-service'

const headers = { 'Cache-Control': 'private, no-store' }
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/

async function selected() {
  const actor = await getAuthenticatedActor()
  const character = await loadSelectedCharacter(actor)
  if (!character)
    throw new AurevaneError('INVALID_REQUEST', 'Select a character to choose a profession.')
  return { userId: actor.userId, characterId: character.id }
}

function parse(body: unknown): ChooseProfessionCommand {
  if (typeof body !== 'object' || !body || Array.isArray(body))
    throw new AurevaneError('INVALID_REQUEST', 'Choose a profession.')
  const {
    characterId,
    requestId,
    professionId,
    expectedApprenticeshipId,
    expectedXp,
    confirmSwitch,
  } = body as Record<string, unknown>
  if (
    Object.keys(body).length !== 6 ||
    typeof characterId !== 'string' ||
    !uuid.test(characterId) ||
    typeof requestId !== 'string' ||
    !uuid.test(requestId) ||
    !PROFESSION_IDS.includes(professionId as ProfessionId) ||
    (expectedApprenticeshipId !== null &&
      (typeof expectedApprenticeshipId !== 'string' || !uuid.test(expectedApprenticeshipId))) ||
    typeof expectedXp !== 'number' ||
    !Number.isInteger(expectedXp) ||
    expectedXp < 0 ||
    expectedXp > 2147483647 ||
    typeof confirmSwitch !== 'boolean'
  )
    throw new AurevaneError('INVALID_REQUEST', 'Refresh your professions and try again.')
  return {
    characterId,
    requestId,
    professionId: professionId as ProfessionId,
    expectedApprenticeshipId,
    expectedXp,
    confirmSwitch,
  }
}

export async function GET() {
  try {
    return Response.json({ view: await readProfessions(await selected()) }, { headers })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}

export async function POST(request: Request) {
  try {
    const origin = getAuthRequestOrigin(request)
    if (!origin || request.headers.get('origin') !== origin)
      throw new AurevaneError('FORBIDDEN', 'Change professions from AUREVANE.')
    if (
      request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !==
      'application/json'
    )
      throw new AurevaneError('INVALID_REQUEST', 'Submit the profession as JSON.')
    const owner = await selected()
    const command = parse(await request.json().catch(() => null))
    if (command.characterId !== owner.characterId)
      throw new AurevaneError(
        'STALE_VERSION',
        'The selected character changed. Reopen Professions.',
      )
    return Response.json({ view: await chooseProfession(owner, command) }, { headers })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
