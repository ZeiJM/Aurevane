import { isImplementedIncarnationId } from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { AurevaneError } from '@aurevane/game-core/errors'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { toServerErrorResponse } from '@/server/http/error-response'
import { createServerMasterPanelStaffAccessService } from '@/server/master/staff-access-server'
import {
  assignCharacterIncarnation,
  publishIncarnation,
} from '@/server/character/incarnation-store'

export async function POST(request: Request) {
  try {
    const actor = await getAuthenticatedActor()
    const staff = createServerMasterPanelStaffAccessService()
    const access = await staff.requireCapability(actor.userId, 'content.production_publish')
    if (!access.roles.includes('game-owner'))
      throw new AurevaneError('FORBIDDEN', 'Only the Game Owner can manage Incarnations.')
    const input = (await request.json().catch(() => null)) as Record<string, unknown> | null
    if (
      (input?.kind === 'publish' || input?.kind === 'save-draft') &&
      isImplementedIncarnationId(input.id) &&
      typeof input.expectedVersion === 'number' &&
      Number.isSafeInteger(input.expectedVersion) &&
      input.expectedVersion >= 0 &&
      typeof input.enabled === 'boolean'
    ) {
      const record = await publishIncarnation({
        draft: input.kind === 'save-draft',
        authorId: actor.userId,
        id: input.id,
        definition: input.definition,
        presentation: input.presentation,
        expectedVersion: input.expectedVersion,
        enabled: input.enabled,
      })
      return Response.json(input.kind === 'save-draft' ? { draft: record } : { record }, {
        headers: { 'Cache-Control': 'private, no-store' },
      })
    }
    if (
      input?.kind === 'assign' &&
      typeof input.characterId === 'string' &&
      /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(input.characterId) &&
      (input.id === null ||
        (isImplementedIncarnationId(input.id) &&
          typeof input.version === 'number' &&
          Number.isSafeInteger(input.version) &&
          input.version > 0))
    ) {
      await assignCharacterIncarnation({
        authorId: actor.userId,
        characterId: input.characterId,
        id: input.id as Parameters<typeof assignCharacterIncarnation>[0]['id'],
        version: input.id === null ? null : (input.version as number),
      })
      return Response.json({ ok: true }, { headers: { 'Cache-Control': 'private, no-store' } })
    }
    throw new AurevaneError('INVALID_REQUEST', 'Invalid Incarnation action.')
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
