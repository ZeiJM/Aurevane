import { CURRENT_EFFECT_DURATION_MAXIMUM_TURNS } from './combat-effect-duration'
import type { CombatStatusDefinition } from './actions'

export const CSR_STATUS_VERSION = 1 as const
export const CSR_MINIMUM_DURATION_OWNER_TURN_STARTS = 1 as const
export const CSR_MAXIMUM_DURATION_OWNER_TURN_STARTS = CURRENT_EFFECT_DURATION_MAXIMUM_TURNS
export const COVERT_STATUS_ID = 'covert' as const
export const REVEALED_STATUS_ID = 'revealed' as const

export function createCovertStatusDefinition(
  durationOwnerTurnStarts: number,
): CombatStatusDefinition {
  validateCsrDuration(durationOwnerTurnStarts, 'Covert duration')
  return {
    id: COVERT_STATUS_ID,
    version: CSR_STATUS_VERSION,
    maximumStacks: 1,
    durationOwnerTurnStarts,
    damageTakenMultiplierBasisPoints: 10_000,
    polarity: 'positive',
    amplifyCopyable: true,
    curseCopyable: false,
    reactionClass: 'ordinary',
    effectCategories: ['Buff', 'Stealth'],
  }
}

export function createRevealedStatusDefinition(
  durationOwnerTurnStarts: number,
): CombatStatusDefinition {
  validateCsrDuration(durationOwnerTurnStarts, 'Revealed duration')
  return {
    id: REVEALED_STATUS_ID,
    version: CSR_STATUS_VERSION,
    maximumStacks: 1,
    durationOwnerTurnStarts,
    damageTakenMultiplierBasisPoints: 10_000,
    polarity: 'negative',
    amplifyCopyable: false,
    curseCopyable: false,
    reactionClass: 'ordinary',
    effectCategories: ['Debuff'],
  }
}

export function validateCsrDuration(value: number, field: string): void {
  if (
    !Number.isSafeInteger(value) ||
    value < CSR_MINIMUM_DURATION_OWNER_TURN_STARTS ||
    value > CSR_MAXIMUM_DURATION_OWNER_TURN_STARTS
  ) {
    throw new RangeError(
      `${field} must be an integer from 1 to ${CURRENT_EFFECT_DURATION_MAXIMUM_TURNS} owner-turn starts.`,
    )
  }
}
