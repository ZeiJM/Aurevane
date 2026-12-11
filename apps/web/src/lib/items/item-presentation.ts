import { STARLESS_CROWN, starlessEyeId } from '@aurevane/game-core/content/starless-crown'
import {
  itemActionMedia,
  type ItemActionBinding,
  type RuntimeItemDefinition,
} from '@aurevane/game-core/content/items'
import { contentMediaSource } from '@aurevane/game-core/combat/content-media'
import { abilityBehaviorInformation } from '@/components/character/ability-detail-presentation'
import { imageAssetRegistry } from '@/media/registry'
import type { CombatEffectTimingPolicy } from '@aurevane/game-core/combat/combat-effect-timing'
import { itemStatBonuses } from './equipment-stat-presentation'
import { itemEquipRequirementSummaries } from '@aurevane/game-core/character/item-equip-requirements'

export function itemTechniqueArtworkSrc(definition: RuntimeItemDefinition): string | null {
  const media = itemActionMedia(definition, 'support')
  return media.artwork
    ? contentMediaSource(media.artwork)
    : (imageAssetRegistry.get(media.artworkId ?? '')?.src ?? null)
}

/** Safe shared reader for inventory, Master previews and captured Item information. */
export function presentItem(
  definition: RuntimeItemDefinition,
  context: {
    timingPolicy?: CombatEffectTimingPolicy | null
    disciplineNames?: Readonly<Record<string, string>>
  } = {},
) {
  const image = definition.media.artwork
    ? contentMediaSource(definition.media.artwork)
    : (imageAssetRegistry.get(definition.media.artworkId ?? '')?.src ?? null)
  const statBonuses = itemStatBonuses(definition)
  const eye = starlessEyeId(definition.id)
  const ability = definition.crownAbility ?? definition.ability
  const actions: {
    attack?: ItemActionBinding
    support?: ItemActionBinding & { artworkSrc: string | null }
    use?: ItemActionBinding
  } = {
    ...structuredClone(definition.actions ?? {}),
    support: definition.actions?.support
      ? {
          ...structuredClone(definition.actions.support),
          artworkSrc: itemTechniqueArtworkSrc(definition),
        }
      : undefined,
  }
  if (!actions.support) delete actions.support
  return {
    ...(statBonuses.length ? { statBonuses } : {}),
    ...(definition.equipRequirements ? { equipRequirements: definition.equipRequirements } : {}),
    ...(definition.equipRequirements
      ? {
          equipRequirementSummaries: itemEquipRequirementSummaries(
            definition.equipRequirements,
            context.disciplineNames,
          ),
        }
      : {}),
    id: definition.id,
    contentVersion: definition.contentVersion,
    name: definition.name,
    description:
      eye && definition.crownAbility
        ? `Grants the Eye of ${STARLESS_CROWN[eye].name}, ${STARLESS_CROWN[eye].title}. Equipping this relic replaces Inspect.`
        : definition.description,
    enabled: definition.enabled,
    inventoryCategory: definition.inventoryCategory,
    itemClass: definition.itemClass,
    tier: definition.tier,
    qualityPoints: definition.qualityPoints,
    equipment: definition.equipment ? { ...definition.equipment } : null,
    maximumStack: definition.maximumStack,
    battleUses: definition.battleUses,
    consumeOnUse: false as const,
    artworkSrc: image,
    tags: [...definition.tags],
    actions,
    reports: (ability?.behaviors ?? []).map((behavior) => ({
      behaviorId: behavior.id,
      maximumUsesPerBattle:
        definition.actions?.use?.behaviorId === behavior.id && definition.battleUses !== null
          ? Math.min(behavior.maximumUsesPerBattle ?? 99, definition.battleUses)
          : behavior.maximumUsesPerBattle,
      name:
        Object.values(definition.actions ?? {}).find(
          (binding) => binding.behaviorId === behavior.id,
        )?.name ?? (eye && definition.crownAbility ? STARLESS_CROWN[eye].technique : 'Passive'),
      ...abilityBehaviorInformation(
        definition.actions?.use?.behaviorId === behavior.id && definition.battleUses !== null
          ? {
              ...behavior,
              maximumUsesPerBattle: Math.min(
                behavior.maximumUsesPerBattle ?? 99,
                definition.battleUses,
              ),
            }
          : behavior,
        { ...context, tagPresentation: ability?.tagPresentation },
      ),
    })),
  }
}
export type ItemPresentation = ReturnType<typeof presentItem>
