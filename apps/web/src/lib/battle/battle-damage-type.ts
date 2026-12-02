import { isCombatElement } from '@aurevane/game-core/combat/gameplay-tags'

/** Never infer a hit's element from its Skill name or current content definition. */
export function battleDamageLabel(element: unknown, damageKind?: unknown): string {
  if (damageKind === 'piercing') return 'piercing damage'
  return isCombatElement(element) && element !== 'ice' ? `${element} damage` : 'damage'
}
