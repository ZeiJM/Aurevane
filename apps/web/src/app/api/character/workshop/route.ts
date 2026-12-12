import { AurevaneError } from '@aurevane/game-core/errors'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { createWorkshopHandler } from '@/server/workshop/workshop-handler'
import {
  craftCharacterWorkshopRecipe,
  readCharacterWorkshop,
} from '@/server/workshop/workshop-service'

const handler = createWorkshopHandler({
  async selected() {
    const actor = await getAuthenticatedActor()
    const character = await loadSelectedCharacter(actor)
    if (!character)
      throw new AurevaneError('INVALID_REQUEST', 'Select a character before crafting.')
    return { userId: actor.userId, characterId: character.id }
  },
  read: readCharacterWorkshop,
  craft: craftCharacterWorkshopRecipe,
})

export const GET = handler
export const POST = handler
