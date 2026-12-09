import type { AbilityEffect } from '../combat/combat-definition'
import type { EssenceDefinition } from '../combat/essence'
import { DISCIPLINE_EXPANSION } from './discipline-expansion'

export const FIRMAMENT_ID = 'essence.crownless.uncrowned-firmament'

const original = DISCIPLINE_EXPANSION.find(
  ({ essence }) => essence.essenceId === FIRMAMENT_ID,
)!.essence

const effects: readonly AbilityEffect[] = [
  {
    id: 'effect-1',
    payload: {
      type: 'endure',
      recipient: 'actor',
      durationTurns: 1,
      radiusTiles: 3,
      releaseBasisPoints: 5000,
      targetTeams: 'enemies',
    },
  },
]

/** Build a new immutable version from the exact v1 source. */
export function prepareFirmamentRevision(current: EssenceDefinition): EssenceDefinition {
  const ability = current.skill.ability
  if (
    current.essenceId !== FIRMAMENT_ID ||
    current.contentVersion !== original.contentVersion ||
    current.skill.contentVersion !== original.skill.contentVersion ||
    !ability ||
    ability.behaviors.length !== 1
  )
    throw new Error('Firmament changed. Review the current Essence before preparing a revision.')

  const description =
    'Until the end of your next turn you cannot use damaging actions. Then deal half the HP damage you took to each enemy within three tiles.'
  return {
    ...current,
    contentVersion: 2,
    description,
    skill: {
      ...current.skill,
      contentVersion: 2,
      description,
      apCost: 60,
      ability: {
        ...ability,
        behaviors: [
          {
            ...ability.behaviors[0]!,
            costs: [{ resource: 'ap', amount: 60 }],
            effects,
          },
        ],
      },
    },
  }
}
