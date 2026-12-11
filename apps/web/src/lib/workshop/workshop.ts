import type { ItemPresentation } from '@/lib/items/item-presentation'

export interface WorkshopRecipe {
  id: string
  version: number
  quote: string
  ingredients: { itemId: string; name: string; required: number; owned: number }[]
  output: ItemPresentation
  outputQuantity: number
  missingMaterials: boolean
  outputFits: boolean
}

export interface WorkshopView {
  characterId: string
  revision: number
  battleLocked: boolean
  recipes: WorkshopRecipe[]
}

export interface WorkshopCraftCommand {
  characterId: string
  recipeId: string
  recipeVersion: number
  requestId: string
  quote: string
  expectedRevision: number
}

export interface WorkshopCraftResult {
  view: WorkshopView
  receipt: { requestId: string; outputName: string; quantity: number; replayed: boolean }
}
