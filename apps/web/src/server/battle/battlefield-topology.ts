import type { CombatBoardTopology } from '@aurevane/game-core/combat/combat-space'

/** Only encounter creation reads this setting. Stored boards own their topology. */
export function newBattlefieldTopology(): CombatBoardTopology | undefined {
  return process.env.AUREVANE_HEX_BATTLEFIELD === '1' ? 'hex-odd-q' : undefined
}
