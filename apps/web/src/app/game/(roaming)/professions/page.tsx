import { isAurevaneError } from '@aurevane/game-core/errors'
import { ProfessionsPanel } from '@/components/professions/professions-panel'
import { requireRoamingCharacter } from '@/server/character/require-roaming-character'
import { readProfessions } from '@/server/professions/professions-service'

export const dynamic = 'force-dynamic'

export default async function ProfessionsPage() {
  const { actor, character } = await requireRoamingCharacter()
  let view = null
  try {
    view = await readProfessions({ userId: actor.userId, characterId: character.id })
  } catch (error) {
    if (
      !isAurevaneError(error) ||
      !['PERSISTENCE_UNAVAILABLE', 'STALE_VERSION'].includes(error.code)
    )
      throw error
  }
  return <ProfessionsPanel key={character.id} characterId={character.id} initialView={view} />
}
