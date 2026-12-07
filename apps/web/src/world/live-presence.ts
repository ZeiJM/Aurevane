import type { WorldPlayer } from './types'

/** Peer-only receipt; never replaces the owner's clock, movement or terrain. */
export interface WorldLivePlayers {
  characterId: string
  version: number
  serverNow: number
  sceneSectorIds: string[]
  players: WorldPlayer[]
  registered: boolean
}

export const WORLD_PEER_VERSIONS_HEADER = 'x-world-peer-versions'
export const MAX_WORLD_PEERS = 200
export const WORLD_PEER_VERSION_LENGTH = 22
export const isWorldPeerVersion = (value: string) => /^[\w-]{22}$/.test(value)

export interface WorldLivePlayersDelta extends Omit<WorldLivePlayers, 'players'> {
  peers: { version: string; player?: WorldPlayer }[]
}

export type WorldLivePlayersResponse = WorldLivePlayers | WorldLivePlayersDelta

/** Versions describe peer state, while the enclosing view supplies the current scene clock. */
export function worldLivePeerAt(player: WorldPlayer, serverNow: number): WorldPlayer {
  if (!player.movement || player.movement.serverNow === serverNow) return player
  return { ...player, movement: { ...player.movement, serverNow } }
}

export function worldLiveChangedPlayers(receipt: WorldLivePlayersResponse) {
  return 'players' in receipt
    ? receipt.players
    : receipt.peers.flatMap(({ player }) => (player ? [player] : []))
}
