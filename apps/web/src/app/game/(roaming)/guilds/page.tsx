import { isAurevaneError } from '@aurevane/game-core/errors'

import { GuildBoard } from '@/components/social/guild-board'
import { AuthenticatedGameRecoveryContent } from '@/components/shell/authenticated-game-shell'
import { requireRoamingCharacter } from '@/server/character/require-roaming-character'
import { loadGuildState } from '@/server/social/guild-service'

export const dynamic = 'force-dynamic'

export default async function GuildsPage() {
  const { actor, character } = await requireRoamingCharacter()
  const state = await loadGuildState(actor.userId, character.id).catch((error) => {
    if (isAurevaneError(error) && error.code === 'PERSISTENCE_UNAVAILABLE') return null
    throw error
  })
  if (!state) return <AuthenticatedGameRecoveryContent />

  return (
    <GuildBoard
      key={character.id}
      characterId={character.id}
      characterName={character.name}
      initialState={state}
    />
  )
}
