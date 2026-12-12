import type { CSSProperties } from 'react'
import type { GridPosition, TacticalBattleState } from '@aurevane/game-core/combat/board'
import type { CombatBoardTopology } from '@aurevane/game-core/combat/combat-space'

export function battlefieldBoardStyle({
  width,
  height,
  topology,
}: Pick<TacticalBattleState, 'width' | 'height' | 'topology'>): CSSProperties {
  const hex = topology === 'hex-odd-q'
  const columns = hex ? width * 3 + 1 : width
  const rows = hex ? height * 2 + 1 : height
  return {
    '--battle-columns': width,
    '--battle-rows': height,
    gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
    aspectRatio: hex ? `${columns * 0.71} / ${rows}` : `${width} / ${height}`,
  } as CSSProperties
}

export function battlefieldTileStyle(
  { x, y }: GridPosition,
  topology?: CombatBoardTopology,
): CSSProperties | undefined {
  if (topology !== 'hex-odd-q') return undefined
  return { gridColumn: `${x * 3 + 1} / span 4`, gridRow: `${y * 2 + (x & 1) + 1} / span 2` }
}
