import 'server-only'

import { parseStoredCombatEffectTimingPolicy } from '@aurevane/game-core/combat/combat-effect-timing'
import { parseRuntimeItemDefinition } from '@aurevane/game-core/content/items'
import { starterItemDefinitions, starterItemGrant } from '@aurevane/game-core/content/starter-items'
import { AurevaneError } from '@aurevane/game-core/errors'
import { presentItem } from '@/lib/items/item-presentation'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import type {
  WorkshopCraftCommand,
  WorkshopCraftResult,
  WorkshopView,
} from '@/lib/workshop/workshop'
import { throwItemRpcError } from '@/server/character/supabase-character-items-repository'

type SelectedOwner = { userId: string; characterId: string }

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
const integer = (
  value: unknown,
  minimum: number,
  maximum = Number.MAX_SAFE_INTEGER,
): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= minimum && value <= maximum

function unavailable(cause?: unknown): never {
  throw new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Crafting is unavailable right now.', {
    cause,
  })
}

function parseView(value: unknown, characterId: string): WorkshopView {
  if (
    !record(value) ||
    value.characterId !== characterId ||
    !integer(value.revision, 0) ||
    typeof value.battleLocked !== 'boolean' ||
    !Array.isArray(value.recipes)
  )
    unavailable()

  try {
    const timingPolicy = parseStoredCombatEffectTimingPolicy(value.timingPolicy)
    const recipes = value.recipes.map((recipe: unknown) => {
      if (
        !record(recipe) ||
        typeof recipe.id !== 'string' ||
        !integer(recipe.version, 1, 2147483647) ||
        typeof recipe.quote !== 'string' ||
        !/^[a-f0-9]{32}$/.test(recipe.quote) ||
        !integer(recipe.outputQuantity, 1, 99) ||
        typeof recipe.missingMaterials !== 'boolean' ||
        typeof recipe.outputFits !== 'boolean' ||
        !Array.isArray(recipe.ingredients) ||
        !recipe.ingredients.length
      )
        unavailable()
      const ingredients = recipe.ingredients.map((input: unknown) => {
        if (
          !record(input) ||
          typeof input.itemId !== 'string' ||
          typeof input.name !== 'string' ||
          !integer(input.required, 1, 3960) ||
          !integer(input.owned, 0, 3960)
        )
          unavailable()
        return {
          itemId: input.itemId,
          name: input.name,
          required: input.required,
          owned: input.owned,
        }
      })
      const definition = parseRuntimeItemDefinition(recipe.output)
      if (!definition.enabled || definition.itemClass !== 'battle-item') unavailable()
      return {
        id: recipe.id,
        version: recipe.version,
        quote: recipe.quote,
        ingredients,
        output: presentItem(definition, { timingPolicy }),
        outputQuantity: recipe.outputQuantity,
        missingMaterials: recipe.missingMaterials,
        outputFits: recipe.outputFits,
      }
    })
    return { characterId, revision: value.revision, battleLocked: value.battleLocked, recipes }
  } catch (error) {
    return unavailable(error)
  }
}

async function call(
  client: ReturnType<typeof createSupabaseAdminClient>,
  functionName: string,
  params: Record<string, unknown>,
) {
  const { data, error } = await client.rpc(functionName, params)
  if (!error) return data as unknown
  switch (error.message) {
    case 'WORKSHOP_STALE_PREVIEW':
      throw new AurevaneError(
        'STALE_VERSION',
        'The recipe or inventory changed. Refresh the recipes.',
      )
    case 'WORKSHOP_REQUEST_CONFLICT':
      throw new AurevaneError('IDEMPOTENCY_CONFLICT', 'This craft request was already used.')
    case 'WORKSHOP_MATERIALS_MISSING':
      throw new AurevaneError('INVALID_REQUEST', 'The required materials are no longer available.')
    case 'WORKSHOP_INVALID_REQUEST':
      throw new AurevaneError('INVALID_REQUEST', 'Review the recipe and submit again.')
  }
  if (error.code === 'PGRST202') unavailable(error)
  throwItemRpcError(error)
}

export async function readCharacterWorkshop(owner: SelectedOwner): Promise<WorkshopView> {
  const client = createSupabaseAdminClient()
  const params = { p_user_id: owner.userId, p_character_id: owner.characterId }
  // This is the same idempotent starter delivery as the Items screen.
  await call(client, 'prepare_character_starter_items_v1', {
    ...params,
    p_definitions: starterItemDefinitions(),
    p_grant_key: starterItemGrant.key,
    p_items: starterItemGrant.items,
  })
  return parseView(await call(client, 'read_character_workshop_v1', params), owner.characterId)
}

export async function craftCharacterWorkshopRecipe(
  owner: SelectedOwner,
  command: WorkshopCraftCommand,
): Promise<WorkshopCraftResult> {
  const result = await call(createSupabaseAdminClient(), 'craft_character_workshop_recipe_v1', {
    p_user_id: owner.userId,
    p_character_id: owner.characterId,
    p_request_id: command.requestId,
    p_recipe_id: command.recipeId,
    p_recipe_version: command.recipeVersion,
    p_quote: command.quote,
    p_expected_revision: command.expectedRevision,
  })
  if (
    !record(result) ||
    !record(result.receipt) ||
    result.receipt.requestId !== command.requestId ||
    typeof result.receipt.outputName !== 'string' ||
    !integer(result.receipt.quantity, 1, 99) ||
    typeof result.receipt.replayed !== 'boolean'
  )
    unavailable()
  return {
    view: parseView(result.view, owner.characterId),
    receipt: {
      requestId: command.requestId,
      outputName: result.receipt.outputName,
      quantity: result.receipt.quantity,
      replayed: result.receipt.replayed,
    },
  }
}
