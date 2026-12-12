import { AurevaneError } from '@aurevane/game-core/errors'

import { toServerErrorResponse } from '@/server/http/error-response'
import { createServerMasterPanelStaffAccessService } from '@/server/master/staff-access-server'
import {
  getSelectedNationActor,
  isNationVersion,
  nationSlug,
  nationUuid,
  readNationsRequest,
} from '@/server/nations/nations-request'
import { publishNation, publishNationCampaign } from '@/server/nations/nations-service'
import { worldAtlasSector } from '@/server/world/world-layout'

function invalid(): never {
  throw new AurevaneError(
    'INVALID_REQUEST',
    'Review the nation publication fields and confirm publication.',
  )
}

function text(value: unknown, maximum: number): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) return invalid()
  return value.trim()
}

export async function POST(request: Request) {
  try {
    const actor = await getSelectedNationActor()
    const access = await createServerMasterPanelStaffAccessService().readAccess(actor.userId)
    if (!access?.roles.includes('game-owner')) {
      throw new AurevaneError('FORBIDDEN', 'Only the Game Owner can publish a nation or campaign.')
    }
    const body = await readNationsRequest(request)
    if (body.characterId !== actor.characterId) {
      throw new AurevaneError(
        'STALE_VERSION',
        'Your selected character has changed. Reload the publication page.',
      )
    }
    if (body.confirmed !== true) return invalid()
    const headers = { 'Cache-Control': 'private, no-store' }
    if (body.action === 'publish-nation') {
      const nationId = text(body.nationId, 60)
      const representativeId = text(body.representativeId, 36)
      if (
        !nationSlug.test(nationId) ||
        !nationUuid.test(representativeId) ||
        !isNationVersion(body.expectedVersion) ||
        typeof body.acceptingPledges !== 'boolean'
      ) {
        return invalid()
      }
      const sector = typeof body.sectorId === 'string' ? worldAtlasSector(body.sectorId) : undefined
      if (!sector?.charted) {
        throw new AurevaneError(
          'INVALID_REQUEST',
          'Choose a publicly charted location for the representative.',
        )
      }
      const version = await publishNation(actor, {
        nationId,
        expectedVersion: body.expectedVersion,
        name: text(body.name, 80),
        values: text(body.values, 700),
        obligations: text(body.obligations, 700),
        representativeId,
        sectorId: sector.id,
        place: sector.name,
        acceptingPledges: body.acceptingPledges,
      })
      return Response.json({ version }, { headers })
    }
    if (body.action === 'link-world-event') {
      const runId = text(body.runId, 36)
      if (!nationUuid.test(runId) || !isNationVersion(body.goal, 1) || body.goal > 1_000_000) {
        return invalid()
      }
      return Response.json(
        { runId: await publishNationCampaign(actor, runId, body.goal) },
        { headers },
      )
    }
    return invalid()
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
