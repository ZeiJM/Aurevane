import { createHash } from 'node:crypto'
import { AurevaneError } from '@aurevane/game-core/errors'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { toServerErrorResponse } from '@/server/http/error-response'
import {
  isWorldPeerVersion,
  MAX_WORLD_PEERS,
  WORLD_PEER_VERSION_LENGTH,
  WORLD_PEER_VERSIONS_HEADER,
  worldLivePeerAt,
  type WorldLivePlayersDelta,
} from '@/world/live-presence'
import { readLiveWorldPlayers } from '@/server/world/world-live-presence-repository'

export const dynamic = 'force-dynamic'
export async function GET(request: Request) {
  try {
    const actor = await getAuthenticatedActor()
    const character = await loadSelectedCharacter(actor)
    if (!character) throw new AurevaneError('FORBIDDEN', 'Select a character to enter the world.')
    const rawVersion = new URL(request.url).searchParams.get('version')
    const version = Number(rawVersion)
    if (
      !rawVersion ||
      !/^\d{1,16}$/.test(rawVersion) ||
      !Number.isSafeInteger(version) ||
      version < 1
    )
      throw new AurevaneError('INVALID_REQUEST', 'The World receipt is invalid.')
    const receipt = await readLiveWorldPlayers(actor.userId, character.id, version)
    const headers = { 'Cache-Control': 'private, no-store' }
    const supplied = request.headers.get(WORLD_PEER_VERSIONS_HEADER)
    if (supplied === null || supplied.length > MAX_WORLD_PEERS * (WORLD_PEER_VERSION_LENGTH + 1))
      return Response.json(receipt, { headers })
    const known = new Set(supplied.split(',').filter(isWorldPeerVersion))
    const { players, ...scene } = receipt
    // Compare only after the authenticated, projected read. Knowledge of a
    // version can save bytes but never add a peer to the authorized scene.
    const delta: WorldLivePlayersDelta = {
      ...scene,
      peers: players.map((player) => {
        const version = createHash('sha256')
          .update(JSON.stringify(worldLivePeerAt(player, 0)))
          .digest()
          .subarray(0, 16)
          .toString('base64url')
        return known.has(version) ? { version } : { version, player }
      }),
    }
    return Response.json(delta, { headers })
  } catch (error) {
    return toServerErrorResponse(error)
  }
}
