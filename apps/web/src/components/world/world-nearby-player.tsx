import Image from 'next/image'
import type { WorldPlayer, WorldPosition } from '@/world/types'
import { worldInteractionRange } from '@/world/travel'
import styles from './workspace.module.css'

export interface WorldNearbyPlayerProps {
  player: WorldPlayer
  ownerPosition: WorldPosition | null
  disabled: boolean
  attacking: boolean
  onApproach: () => void
  onAttack: () => void
  onTalk?: () => void
  selected: boolean
}

export function WorldNearbyPlayer({
  player,
  ownerPosition,
  disabled,
  attacking,
  onApproach,
  onAttack,
  onTalk,
  selected,
}: WorldNearbyPlayerProps) {
  // Range follows the approved position; animated travel never grants attack authority.
  const inRange = ownerPosition !== null && worldInteractionRange(ownerPosition, player.position)
  const showAttack = inRange || attacking
  const primaryDisabled =
    disabled ||
    attacking ||
    (showAttack && (!inRange || !(player.attackEligible ?? player.attackable)))
  return (
    <article
      className={`${styles.player} ${selected ? styles.selected : ''}`}
      data-world-player={player.characterId}
    >
      {player.imageUrl ? (
        <Image src={player.imageUrl} alt="" width={36} height={36} unoptimized />
      ) : (
        <span className={styles.avatar} aria-hidden="true">
          {Array.from(player.name)[0] ?? '?'}
        </span>
      )}
      <div className={styles.playerIdentity}>
        <strong title={player.name}>{player.name}</strong>
        <small>
          Level {player.level}
          {player.online ? ' · Online' : ''}
        </small>
      </div>
      <div className={styles.rowActions} data-world-player-actions>
        {player.entityKind !== 'ai' ? (
          <button
            className={styles.secondaryPlayerAction}
            type="button"
            disabled={disabled || !inRange || !onTalk}
            title={inRange ? 'Open private whisper' : 'Move beside this traveller to talk'}
            onClick={onTalk}
          >
            Talk
          </button>
        ) : (
          <button
            className={styles.secondaryPlayerAction}
            type="button"
            disabled
            title="Coming soon"
          >
            Interact
          </button>
        )}
        <button
          className={styles.primaryPlayerAction}
          type="button"
          data-world-primary-action={showAttack ? 'attack' : 'approach'}
          disabled={primaryDisabled}
          aria-busy={attacking || undefined}
          onClick={primaryDisabled ? undefined : showAttack ? onAttack : onApproach}
        >
          {showAttack ? 'Attack' : 'Approach'}
        </button>
      </div>
    </article>
  )
}
