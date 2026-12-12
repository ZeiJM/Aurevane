import { isAurevaneError } from '@aurevane/game-core/errors'

import { PartyBoard } from '@/components/party/party-board'
import { AuthenticatedGameRecoveryContent } from '@/components/shell/authenticated-game-shell'
import { requireRoamingCharacter } from '@/server/character/require-roaming-character'
import { readParty } from '@/server/party/party-service'

export const dynamic = 'force-dynamic'

export default async function PartyPage() {
  const { actor, character } = await requireRoamingCharacter()
  const initialView = await readParty(actor.userId, character.id).catch((error: unknown) => {
    if (isAurevaneError(error) && error.code === 'PERSISTENCE_UNAVAILABLE') return null
    throw error
  })
  if (!initialView) return <AuthenticatedGameRecoveryContent />
  return <PartyBoard key={character.id} characterId={character.id} initialView={initialView} />
}
