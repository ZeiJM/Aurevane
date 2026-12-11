import type { PaintedPlayerLook } from './appearance-painted-wardrobe'

type Slot = 'hair' | 'headwear'

/** Adapted from visibleSpriteLayers in Core 4's characterSprites/catalog.ts.
 * Coverage affects the composed picture. The recipe keeps the selected hair
 * and its dyes so removing the hood restores them in every view. */
export function core4HairVisible(look: PaintedPlayerLook) {
  const wardrobe: readonly { slot: Slot; replacementSlots: readonly Slot[] }[] = [
    { slot: 'hair', replacementSlots: [] },
    { slot: 'headwear', replacementSlots: look.headwear === 'hunterhood' ? ['hair'] : [] },
  ]
  const replaced = new Set<Slot>(
    wardrobe.flatMap(({ slot, replacementSlots }) =>
      replacementSlots.filter((covered) => covered !== slot),
    ),
  )
  return wardrobe.filter(({ slot }) => !replaced.has(slot)).some(({ slot }) => slot === 'hair')
}

/** Adapted from Core 4's characterSprites/playground.ts. Each design replaces
 * its logical slot, preserving the dyes and options belonging to other slots. */
export function wearCore4CharacterDesign<Field extends keyof PaintedPlayerLook>(
  recipe: PaintedPlayerLook,
  slot: Field,
  profile: PaintedPlayerLook[Field],
): PaintedPlayerLook {
  return { ...recipe, [slot]: profile }
}
