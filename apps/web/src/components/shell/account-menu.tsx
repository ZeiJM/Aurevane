'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { InterfaceIcon } from '@/components/interface-icon'

import styles from './account-menu.module.css'

interface AccountMenuProps {
  activeSessionHref?: Route | null
  activeSessionLabel?: string | null
  characterName?: string | null
  characterLevel?: number
  characterResources?: { maxHp: number; maxMp: number } | null
  triggerPortrait?: ReactNode
  masterPanelHref?: Route | null
  characterPortrait?: ReactNode
  /** Online Users link; shown under the character greeting. */
  presence?: ReactNode
}

export function AccountMenu({
  activeSessionHref = null,
  activeSessionLabel = null,
  characterName = null,
  characterLevel,
  characterResources = null,
  triggerPortrait,
  masterPanelHref = null,
  characterPortrait = null,
  presence = null,
}: AccountMenuProps) {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [resolvedMasterPanelHref, setResolvedMasterPanelHref] = useState<Route | null>(null)
  const [masterAccessResolved, setMasterAccessResolved] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const effectiveMasterPanelHref = masterPanelHref ?? resolvedMasterPanelHref
  const canQueueAppearance =
    activeSessionHref?.startsWith('/game/battle/') &&
    !activeSessionHref.startsWith('/game/battle/spectate/')

  useEffect(() => {
    if (!open || masterPanelHref || masterAccessResolved) return
    let cancelled = false

    async function loadMasterPanelAccess() {
      try {
        const response = await fetch('/api/master/access', { cache: 'no-store' })
        const body = (await response.json()) as { hasAccess?: boolean }
        if (cancelled) return
        setResolvedMasterPanelHref(response.ok && body.hasAccess === true ? '/master' : null)
      } catch {
        if (cancelled) return
        setResolvedMasterPanelHref(null)
      } finally {
        if (!cancelled) setMasterAccessResolved(true)
      }
    }

    void loadMasterPanelAccess()
    return () => {
      cancelled = true
    }
  }, [masterAccessResolved, masterPanelHref, open])

  useEffect(() => {
    if (!open) return
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', closeOnOutside, true)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside, true)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="Account"
        data-portrait-trigger={Boolean(triggerPortrait) || undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {triggerPortrait ?? <InterfaceIcon name="user" />}
        {characterName && triggerPortrait ? (
          <>
            <span className={styles.triggerIdentity}>
              <strong>{characterName}</strong>
              {characterLevel !== undefined ? <small>Level {characterLevel}</small> : null}
            </span>
            <InterfaceIcon name="chevron" />
          </>
        ) : (
          'Account'
        )}
      </button>
      <div className={styles.menu} role="menu" aria-label="Account menu" hidden={!open}>
        {characterName ? (
          <div className={styles.characterGreeting} data-testid="character-rail-profile">
            <div className={styles.greetingCopy} data-character-identity-copy>
              <span>Current character</span>
              <strong>Welcome back, {characterName}.</strong>
              {presence ? <div className={styles.presenceBlock}>{presence}</div> : null}
            </div>
            <div className={styles.greetingStatus}>
              {characterPortrait}
              {characterResources ? (
                <div className={styles.resources} data-character-resources>
                  {(
                    [
                      ['hp', characterResources.maxHp],
                      ['mp', characterResources.maxMp],
                    ] as const
                  ).map(([resource, maximum]) => {
                    const label = resource.toUpperCase()
                    return (
                      <div
                        className={styles.resource}
                        data-character-resource={resource}
                        key={resource}
                      >
                        <div>
                          <span>{label}</span>
                          <b>
                            {maximum.toLocaleString('en')} / {maximum.toLocaleString('en')}
                          </b>
                        </div>
                        <meter
                          aria-label={label}
                          min={0}
                          max={Math.max(1, maximum)}
                          value={maximum}
                        />
                      </div>
                    )
                  })}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
        {pathname !== '/game/settings/audio' ? (
          <Link
            href="/game/settings/audio"
            prefetch={false}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            Audio
          </Link>
        ) : null}
        {pathname !== '/game/settings/controls' ? (
          <Link
            href="/game/settings/controls"
            prefetch={false}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            Controls &amp; Keybinds
          </Link>
        ) : null}
        {(!activeSessionHref || canQueueAppearance) && pathname !== '/game/account/titles' ? (
          <Link
            href="/game/account/titles"
            prefetch={false}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            {canQueueAppearance ? 'Character appearance' : 'Appearance & Title'}
          </Link>
        ) : null}
        {activeSessionHref ? (
          <Link
            href={activeSessionHref}
            prefetch={false}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            {activeSessionLabel ?? 'Return to Active Session'}
          </Link>
        ) : pathname !== '/game' ? (
          <Link href="/game" prefetch={false} role="menuitem" onClick={() => setOpen(false)}>
            Switch Character
          </Link>
        ) : null}
        {effectiveMasterPanelHref && !pathname.startsWith('/master') ? (
          <Link
            className={styles.masterPanelLink}
            href={effectiveMasterPanelHref}
            prefetch={false}
            role="menuitem"
            onClick={() => setOpen(false)}
          >
            <span aria-hidden="true">✦</span>
            Master Panel
          </Link>
        ) : null}
        <form action="/auth/signout" method="post">
          <button type="submit" role="menuitem">
            Sign out
          </button>
        </form>
      </div>
    </div>
  )
}
