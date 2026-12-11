import {
  exclusiveCombatTagSourceAllowed,
  type ExclusiveTagSource,
} from '@aurevane/game-core/combat/combat-exclusive-tags'

/** Current authoring restrictions only; captured definitions retain their own grammar. */
export function currentEffectSourceAllowed(
  type: string,
  contentId?: string,
  source?: ExclusiveTagSource,
): boolean {
  return type === 'summon'
    ? contentId === 'basic.invocation'
    : type === 'loot'
      ? contentId === 'basic.pilfer'
      : exclusiveCombatTagSourceAllowed(type, source)
}
