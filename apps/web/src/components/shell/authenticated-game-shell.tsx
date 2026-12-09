import { AccountBannedError } from '@aurevane/game-core/errors'
import { redirect } from 'next/navigation'
import type { PersistedCharacter } from '@aurevane/game-core/character/persistence'
import type { AuthenticatedActor } from '@aurevane/game-core/command'
import type { Route } from 'next'
import type { ReactNode } from 'react'

import { loadCharacterIdentityRailContext } from '@/server/character/character-identity-rail-context'
import { CharacterPortraitImage } from '@/components/character/character-portrait-image'
import { getStarterPortraitImageAssetId } from '@/media/character'
import { liveCharacterAppearanceUrl } from '@/appearance/appearance-live'
import {
  getActiveBattleForUser,
  getActiveSpectatingForUser,
} from '@/server/account/active-game-session'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadCharacterProfileDisplay } from '@/server/character/character-profile-display-service'
import { loadSelectedCharacter } from '@/server/character/selected-character'

import { AuthenticatedShellPresentation } from './authenticated-shell-presentation'
import styles from './authenticated-game-shell.module.css'

type CharacterBackRoute = '/game' | '/game/character'

interface AuthenticatedShellFrameProps {
  children: ReactNode
  sessionLabel?: string
  layout?: 'standard' | 'battlefield'
  footerLabel?: string
  backHref?: CharacterBackRoute
  backLabel?: string
}

function ShellCharacterPortrait({
  character,
  imageUrl,
}: {
  character: PersistedCharacter
  imageUrl: string | null
}) {
  return (
    <span className={styles.screenPortrait} title={character.name}>
      <CharacterPortraitImage
        imageUrl={liveCharacterAppearanceUrl(imageUrl, character.portraitRef)}
        fallbackAssetId={getStarterPortraitImageAssetId(character.portraitRef)}
        className={styles.screenPortraitImage}
        sizes="3.25rem"
        alt=""
        priority
      />
    </span>
  )
}

export function AuthenticatedGameRecoveryContent() {
  return (
    <section className={styles.recovery} aria-labelledby="game-recovery-title">
      <div className={styles.recoveryContent}>
        <p className={styles.recoveryStatus}>Game service interruption</p>
        <h1 id="game-recovery-title">The road is briefly closed.</h1>
        <p className={styles.recoveryLead}>
          You’re still signed in. Aurevane couldn’t load your account and character right now. Your
          character and progress are unchanged.
        </p>
        <div className={styles.recoveryPanel} data-testid="persistence-recovery">
          <h2>Private game state unavailable</h2>
          <p>Try loading your game again, or use the Account menu to sign out.</p>
          <form action="/game" method="get">
            <button type="submit">Retry private-state load</button>
          </form>
        </div>
      </div>
    </section>
  )
}

export function AuthenticatedGameRecovery() {
  return (
    <AuthenticatedShellFrame sessionLabel="Service Recovery">
      <AuthenticatedGameRecoveryContent />
    </AuthenticatedShellFrame>
  )
}

async function loadShellCharacter(
  actor: AuthenticatedActor,
  layout: NonNullable<AuthenticatedShellFrameProps['layout']>,
) {
  const character = await loadSelectedCharacter(actor)
  if (!character) return null

  // The roaming identity includes the portrait. The battlefield only needs its appearance.
  const identity =
    layout === 'standard'
      ? await loadCharacterIdentityRailContext(actor, character).catch(() => null)
      : null
  const display = identity
    ? null
    : await loadCharacterProfileDisplay(actor.userId, character.id).catch(() => null)
  return { character, identity, imageUrl: identity?.imageUrl ?? display?.imageUrl ?? null }
}

export async function AuthenticatedShellFrame({
  children,
  sessionLabel = 'Character Profile',
  backHref,
  backLabel,
  layout = 'standard',
}: AuthenticatedShellFrameProps) {
  let selection: Awaited<ReturnType<typeof loadShellCharacter>> = null
  let activeBattleHref: Route | null = null
  let activeSpectatingHref: Route | null = null
  try {
    const actor = await getAuthenticatedActor()
    const [activeBattle, activeSpectating, selectedCharacter] = await Promise.all([
      getActiveBattleForUser(actor.userId).catch(() => null),
      getActiveSpectatingForUser(actor.userId).catch(() => null),
      loadShellCharacter(actor, layout),
    ])
    activeBattleHref = activeBattle
      ? (`/game/battle/${activeBattle.battleSessionId}` as Route)
      : null
    activeSpectatingHref =
      !activeBattle && activeSpectating
        ? (`/game/battle/spectate/${activeSpectating.battleKey}` as Route)
        : null
    selection = selectedCharacter
  } catch (error) {
    if (error instanceof AccountBannedError) redirect('/account/banned')
  }

  const activeSessionHref = activeBattleHref ?? activeSpectatingHref
  const activeSessionLabel = activeBattleHref
    ? 'Return to Active Battle'
    : activeSpectatingHref
      ? 'Return to Spectated Battle'
      : null

  const activeCharacter = selection?.character
  const identity = selection?.identity

  return (
    <AuthenticatedShellPresentation
      sessionLabel={sessionLabel}
      backHref={backHref}
      backLabel={backLabel}
      layout={layout}
      character={
        activeCharacter
          ? { id: activeCharacter.id, name: activeCharacter.name, level: activeCharacter.level }
          : null
      }
      characterPortrait={
        selection ? (
          <ShellCharacterPortrait character={selection.character} imageUrl={selection.imageUrl} />
        ) : null
      }
      characterResources={identity ? { maxHp: identity.maxHp, maxMp: identity.maxMp } : null}
      activeBattleHref={activeBattleHref}
      activeSpectatingHref={activeSpectatingHref}
      activeSessionHref={activeSessionHref}
      activeSessionLabel={activeSessionLabel}
    >
      {children}
    </AuthenticatedShellPresentation>
  )
}
