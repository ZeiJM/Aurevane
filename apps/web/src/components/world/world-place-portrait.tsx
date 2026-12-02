import type { WorldLandmark } from '@/world/types'
import { isFerryTerminalLandmark } from '@/world/ferry'
import { worldMapArtSource } from './map-art-source'
import styles from './workspace.module.css'

// Cells from the existing original World runtime sheets (see runtime/manifest.json).
const placeArt: Record<WorldLandmark['kind'], readonly [string, number, number, number]> = {
  settlement: ['props-v03.webp', 1, 4, 2],
  watchtower: ['buildings-v03.webp', 8, 3, 3],
  frontier: ['buildings-v03.webp', 7, 3, 3],
  anchor: ['painterly-landmarks-v01.webp', 5, 4, 2],
  shrine: ['props-v03.webp', 4, 4, 2],
  ruin: ['props-v03.webp', 3, 4, 2],
  camp: ['props-v03.webp', 5, 4, 2],
  grove: ['painterly-landmarks-v01.webp', 6, 4, 2],
  spring: ['props-v03.webp', 6, 4, 2],
  hamlet: ['buildings-v03.webp', 0, 3, 3],
  waystone: ['props-v03.webp', 7, 4, 2],
  marketplace: ['props-v03.webp', 0, 4, 2],
  bridge: ['props-v03.webp', 2, 4, 2],
}

export function WorldPlacePortrait({ place }: { place: WorldLandmark }) {
  if (isFerryTerminalLandmark(place.id)) {
    const terminal = place.id.startsWith('isola-port:')
      ? 'isola-ferry-terminal-v03.webp'
      : place.id.startsWith('asterwake:')
        ? 'asterwake-ferry-terminal-v04.webp'
        : /^(void:|uncharted)/.test(place.id)
          ? 'ferry-void-terminal-v01.webp'
          : 'ferry-terminal-v04.webp'
    return (
      <span
        className={styles.placePortrait}
        aria-hidden="true"
        style={{
          backgroundImage: `url(${worldMapArtSource(terminal)})`,
          backgroundPosition: 'center',
          backgroundSize: 'cover',
        }}
      />
    )
  }
  const [sheet, index, columns, rows] =
    place.sceneryIndex !== undefined &&
    Number.isInteger(place.sceneryIndex) &&
    place.sceneryIndex >= 0 &&
    place.sceneryIndex < 8
      ? (['painterly-landmarks-v01.webp', place.sceneryIndex, 4, 2] as const)
      : placeArt[place.kind]
  return (
    <span
      className={styles.placePortrait}
      aria-hidden="true"
      style={{
        backgroundImage: `url(${worldMapArtSource(sheet)})`,
        backgroundSize: `${columns * 100}% ${rows * 100}%`,
        backgroundPosition: `${((index % columns) / (columns - 1)) * 100}% ${(Math.floor(index / columns) / (rows - 1)) * 100}%`,
      }}
    />
  )
}
