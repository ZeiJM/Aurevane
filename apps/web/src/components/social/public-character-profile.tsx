'use client'

import { useState, type Ref } from 'react'

import { resolvePublicCharacterImageUrl } from '@/media/public-character-portrait'

import type {
  CharacterPresenceDirectoryEntry,
  OnlineCharacter,
} from '@/server/presence/character-presence-service'

import { formatLastSeenAt, readableDisciplineName } from './online-users-directory-utils'
import styles from './public-character-profile.module.css'
import { VowbondProfileLink } from './vowbond-profile-link'

type PublicCharacter = OnlineCharacter | CharacterPresenceDirectoryEntry

export function PublicCharacterPortrait({
  character,
  large = false,
}: {
  character: PublicCharacter
  large?: boolean
}) {
  const [failedSources, setFailedSources] = useState<string[]>([])
  const className = large ? styles.heroPortrait : styles.avatar
  const activeSource = resolvePublicCharacterImageUrl(character.imageUrl, null)
  const starterSource = resolvePublicCharacterImageUrl(null, character.portraitRef, true)
  const source =
    [activeSource, starterSource].find(
      (candidate): candidate is string => Boolean(candidate) && !failedSources.includes(candidate!),
    ) ?? null
  if (source) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        className={className}
        src={source}
        alt={`${character.name} portrait`}
        width={large ? 180 : 48}
        height={large ? 180 : 48}
        loading={large ? 'eager' : 'lazy'}
        referrerPolicy="no-referrer"
        onError={() =>
          setFailedSources((current) => (current.includes(source) ? current : [...current, source]))
        }
      />
    )
  }
  return (
    <span
      className={`${className} ${styles.fallbackPortrait}`}
      role="img"
      aria-label={`${character.name} portrait`}
    >
      {character.name.slice(0, 1).toUpperCase()}
    </span>
  )
}

/** This view consumes only the existing shallow public projection, never private build data. */
export function PublicCharacterProfile({
  character,
  nowMs,
  ref,
}: {
  character: PublicCharacter
  nowMs: number
  ref?: Ref<HTMLElement>
}) {
  const online = 'isOnline' in character ? character.isOnline : true
  const primaryDiscipline = readableDisciplineName(character.disciplineId, character.disciplineName)
  const secondaryDiscipline = readableDisciplineName(
    character.secondaryDisciplineId,
    character.secondaryDisciplineName,
  )
  return (
    <aside
      ref={ref}
      id="directory-character-preview"
      className={styles.profileCard}
      data-public-character-profile="true"
      aria-labelledby="online-profile-name"
    >
      <PublicCharacterPortrait character={character} large />
      <div className={styles.profileCopy}>
        <header className={styles.header}>
          <h2 id="online-profile-name">{character.name}</h2>
          {character.personalTitle ? <p>{character.personalTitle}</p> : null}
        </header>
        {primaryDiscipline || secondaryDiscipline ? (
          <div className={styles.tags} aria-label="Disciplines">
            {primaryDiscipline ? <span title="Primary Discipline">{primaryDiscipline}</span> : null}
            {secondaryDiscipline ? (
              <span title="Secondary Discipline">{secondaryDiscipline}</span>
            ) : null}
          </div>
        ) : null}
        <dl className={styles.facts}>
          <div>
            <dt>Level</dt>
            <dd>{character.level}</dd>
          </div>
          <div>
            <dt>EXP</dt>
            <dd>{character.xp?.toLocaleString('en-US') ?? 'Unavailable'}</dd>
          </div>
          <VowbondProfileLink key={character.characterId} characterId={character.characterId} />
          <div className={styles.presence}>
            <dt>Presence</dt>
            <dd>
              <span data-online={online || undefined}>{online ? 'Online' : 'Offline'}</span>
              {online ? null : <small>{formatLastSeenAt(character.lastSeenAt, nowMs)}</small>}
            </dd>
          </div>
        </dl>
      </div>
    </aside>
  )
}
