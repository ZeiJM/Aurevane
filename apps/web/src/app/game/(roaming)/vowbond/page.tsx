import { isAurevaneError } from '@aurevane/game-core/errors'

import { VowbondHearth } from '@/components/social/vowbond-hearth'
import { AuthenticatedGameRecoveryContent } from '@/components/shell/authenticated-game-shell'
import { requireRoamingCharacter } from '@/server/character/require-roaming-character'
import { loadVowbond } from '@/server/social/vowbond-service'

export const dynamic = 'force-dynamic'

export default async function VowbondPage() {
  const { actor, character } = await requireRoamingCharacter()
  const state = await loadVowbond(actor.userId, character.id).catch((error) => {
    if (isAurevaneError(error) && error.code === 'PERSISTENCE_UNAVAILABLE') return null
    throw error
  })
  if (!state) return <AuthenticatedGameRecoveryContent />

  return (
    <VowbondHearth
      key={character.id}
      characterId={character.id}
      characterName={character.name}
      initialState={state}
    />
  )
}
