import { AurevaneError } from '@aurevane/game-core/errors'
import { getAuthRequestOrigin } from '@/lib/auth/request-origin'
import type {
  WorkshopCraftCommand,
  WorkshopCraftResult,
  WorkshopView,
} from '@/lib/workshop/workshop'
import { toServerErrorResponse } from '@/server/http/error-response'

type SelectedOwner = { userId: string; characterId: string }
const privateHeaders = { 'Cache-Control': 'private, no-store' }
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/
const recipeKey = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

function parseCommand(body: unknown): WorkshopCraftCommand {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new AurevaneError('INVALID_REQUEST', 'Choose a recipe to craft.')
  }
  const { characterId, recipeId, recipeVersion, requestId, quote, expectedRevision } =
    body as Record<string, unknown>
  if (
    Object.keys(body).length !== 6 ||
    typeof characterId !== 'string' ||
    !uuid.test(characterId) ||
    typeof requestId !== 'string' ||
    !uuid.test(requestId) ||
    typeof recipeId !== 'string' ||
    recipeId.length > 80 ||
    !recipeKey.test(recipeId) ||
    typeof recipeVersion !== 'number' ||
    !Number.isInteger(recipeVersion) ||
    recipeVersion < 1 ||
    recipeVersion > 2147483647 ||
    typeof quote !== 'string' ||
    !/^[a-f0-9]{32}$/.test(quote) ||
    typeof expectedRevision !== 'number' ||
    !Number.isSafeInteger(expectedRevision) ||
    expectedRevision < 0
  )
    throw new AurevaneError('INVALID_REQUEST', 'Refresh the recipes and try again.')
  return { characterId, recipeId, recipeVersion, requestId, quote, expectedRevision }
}

export function createWorkshopHandler(dependencies: {
  selected(): Promise<SelectedOwner>
  read(owner: SelectedOwner): Promise<WorkshopView>
  craft(owner: SelectedOwner, command: WorkshopCraftCommand): Promise<WorkshopCraftResult>
}) {
  return async (request: Request): Promise<Response> => {
    try {
      if (request.method === 'GET') {
        const owner = await dependencies.selected()
        return Response.json({ view: await dependencies.read(owner) }, { headers: privateHeaders })
      }
      if (request.method !== 'POST')
        return new Response(null, {
          status: 405,
          headers: { ...privateHeaders, Allow: 'GET, POST' },
        })
      const origin = getAuthRequestOrigin(request)
      if (!origin || request.headers.get('origin') !== origin)
        throw new AurevaneError('FORBIDDEN', 'Craft from the AUREVANE workshop.')
      if (
        request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !==
        'application/json'
      )
        throw new AurevaneError('INVALID_REQUEST', 'Submit the recipe as JSON.')
      const owner = await dependencies.selected()
      const body: unknown = await request.json().catch(() => null)
      const command = parseCommand(body)
      if (command.characterId !== owner.characterId)
        throw new AurevaneError('STALE_VERSION', 'The selected character changed. Reopen Crafting.')
      return Response.json(await dependencies.craft(owner, command), { headers: privateHeaders })
    } catch (error) {
      return toServerErrorResponse(error)
    }
  }
}
