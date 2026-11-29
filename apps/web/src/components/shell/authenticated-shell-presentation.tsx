import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { PvpBattleKeyInputAssist } from '@/components/battle/pvp-battle-key-input-assist'

import { AccountMenu } from './account-menu'
import { SiteHeader } from './site-header'
import { GameRail, type GameRailProps } from './game-rail'
import { MobileShellInsets } from './mobile-shell-insets'
import { OnlinePresenceHeartbeat, OnlinePresenceLink } from './online-presence-link'
import styles from './authenticated-game-shell.module.css'

export interface AuthenticatedShellPresentationProps extends GameRailProps {
  children: ReactNode
  sessionLabel?: string
  backHref?: '/game' | '/game/character'
  backLabel?: string
  layout?: 'standard' | 'battlefield'
  character?: { id: string; name: string; level?: number } | null
  characterPortrait?: ReactNode
  railIdentity?: ReactNode
  activeBattleHref?: Route | null
  activeSpectatingHref?: Route | null
  masterPanelHref?: Route | null
}

/** Resolved presentation only. Authentication and session authority stay in AuthenticatedShellFrame. */
export function AuthenticatedShellPresentation({
  children,
  layout = 'standard',
  character,
  characterPortrait,
  railIdentity,
  activeBattleHref = null,
  activeSpectatingHref = null,
  activeSessionHref = activeBattleHref ?? activeSpectatingHref,
  activeSessionLabel = null,
  masterPanelHref = null,
}: AuthenticatedShellPresentationProps) {
  const hasCharacterSummary = layout === 'standard' && Boolean(railIdentity)
  return (
    <div className={styles.worldFrame}>
      <div
        className={styles.shell}
        data-testid="authenticated-shell"
        data-av-shell="concept"
        data-av-layout={layout}
        data-av-session-restricted={Boolean(activeSessionHref) || undefined}
      >
        <PvpBattleKeyInputAssist />
        {character ? (
          <OnlinePresenceHeartbeat key={character.id} characterId={character.id} />
        ) : null}
        {layout === 'standard' ? <MobileShellInsets /> : null}
        <a className="skip-link" href="#game-main">
          Skip to game content
        </a>
        <SiteHeader
          className={styles.masthead}
          brandHref="/game/haven"
          brandLabel="AUREVANE Haven"
          navigationLabel="Reference"
          primaryNavigation={
            layout === 'standard' ? (
              <GameRail
                activeSessionHref={activeSessionHref}
                activeSessionLabel={activeSessionLabel}
              />
            ) : undefined
          }
          utilityClassName={styles.mastheadUtility}
          utility={
            <>
              {activeBattleHref ? (
                <Link className={styles.activeBattleLink} href={activeBattleHref} prefetch={false}>
                  <span aria-hidden="true">●</span> IN BATTLE
                </Link>
              ) : activeSpectatingHref ? (
                <Link
                  className={styles.activeBattleLink}
                  href={activeSpectatingHref}
                  prefetch={false}
                >
                  <span aria-hidden="true">●</span> SPECTATING
                </Link>
              ) : null}
              <AccountMenu
                activeSessionHref={activeSessionHref}
                activeSessionLabel={activeSessionLabel}
                characterName={character?.name ?? null}
                characterLevel={character?.level}
                characterSummary={
                  hasCharacterSummary ? (
                    <div className={styles.railCharacter}>{railIdentity}</div>
                  ) : null
                }
                triggerPortrait={characterPortrait}
                masterPanelHref={masterPanelHref}
                characterPortrait={
                  character && !hasCharacterSummary ? (
                    <div
                      className={styles.accountCharacter}
                      role="img"
                      aria-label={`Current character: ${character.name}`}
                    >
                      {characterPortrait}
                    </div>
                  ) : null
                }
                presence={
                  character ? (
                    <OnlinePresenceLink
                      key={character.id}
                      characterId={character.id}
                      className={styles.accountOnline}
                    />
                  ) : null
                }
              />
            </>
          }
        />

        <main className={styles.main} id="game-main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  )
}
