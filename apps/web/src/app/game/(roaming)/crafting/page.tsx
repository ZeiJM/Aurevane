import { isAurevaneError } from '@aurevane/game-core/errors'
import { CraftingWorkshop } from '@/components/workshop/crafting-workshop'
import { requireRoamingCharacter } from '@/server/character/require-roaming-character'
import { readCharacterWorkshop } from '@/server/workshop/workshop-service'

export const dynamic = 'force-dynamic'

export default async function CraftingPage() {
  const { actor, character } = await requireRoamingCharacter()
  let view = null
  try {
    view = await readCharacterWorkshop({ userId: actor.userId, characterId: character.id })
  } catch (error) {
    if (
      !isAurevaneError(error) ||
      !['PERSISTENCE_UNAVAILABLE', 'STALE_VERSION'].includes(error.code)
    ) {
      throw error
    }
  }
  return <CraftingWorkshop key={character.id} initialView={view} characterId={character.id} />
}
