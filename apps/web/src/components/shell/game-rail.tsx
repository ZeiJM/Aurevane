'use client'

import type { Route } from 'next'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { gameNavigation } from './game-navigation'
import styles from './authenticated-game-shell.module.css'

function NavigationIcon({ name }: { name: (typeof gameNavigation)[number]['icon'] }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      data-nav-icon={name}
      aria-hidden="true"
    >
      {name === 'profile' ? (
        <>
          <circle cx="12" cy="7" r="3.25" />
          <path d="M5 21v-3a7 7 0 0 1 14 0v3Z" />
        </>
      ) : name === 'haven' ? (
        <>
          <path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7" />
        </>
      ) : name === 'nexus' ? (
        <>
          <path d="M12 2c.7 5.4 3.2 7.9 8 10-4.8 2.1-7.3 4.6-8 10-.7-5.4-3.2-7.9-8-10 4.8-2.1 7.3-4.6 8-10Z" />
        </>
      ) : name === 'battle' ? (
        <>
          <path d="m4 3 4 1 12 15-2 2L4 7V3Zm16 0-4 1-5 6M4 19l5-6M2 17l5 5m10 0 5-5" />
        </>
      ) : name === 'world' ? (
        <>
          <circle cx="12" cy="12" r="8" />
          <path d="m15.5 8.5-2 5-5 2 2-5 5-2ZM12 1v4m0 14v4M1 12h4m14 0h4" />
        </>
      ) : name === 'training' ? (
        <>
          <path d="M5 3h14M5 21h14M7 3v4c0 2.5 3 3 5 5-2 2-5 2.5-5 5v4m10-18v4c0 2.5-3 3-5 5 2 2 5 2.5 5 5v4M9 18l3-2 3 2" />
        </>
      ) : (
        <>
          <circle cx="12" cy="7" r="3" />
          <path d="M7 21v-4a5 5 0 0 1 10 0v4ZM5 6a3 3 0 0 0 0 6m14-6a3 3 0 0 1 0 6M4 14a4 4 0 0 0-3 4v2h3m16 0h3v-2a4 4 0 0 0-3-4" />
        </>
      )}
    </svg>
  )
}

function DestinationLabel({ label }: { label: string }) {
  const { pending } = useLinkStatus()
  return (
    <span aria-busy={pending || undefined} data-nav-pending={pending || undefined}>
      {label}
    </span>
  )
}

export interface GameRailProps {
  characterIdentity?: ReactNode
  activeSessionHref?: Route | null
  activeSessionLabel?: string | null
}

export function GameRail({
  activeSessionHref,
  activeSessionLabel,
  characterIdentity,
}: GameRailProps) {
  const pathname = usePathname()
  const restricted = Boolean(activeSessionHref)
  const [warmHref, setWarmHref] = useState<Route | null>(null)
  const dwell = useRef<ReturnType<typeof setTimeout> | null>(null)
  function cancelDwell() {
    if (dwell.current !== null) clearTimeout(dwell.current)
    dwell.current = null
  }
  function clearIntent() {
    cancelDwell()
    setWarmHref(null)
  }
  function warmDestination(href: Route) {
    cancelDwell()
    dwell.current = setTimeout(() => setWarmHref(href), 100)
  }
  useEffect(() => cancelDwell, [])

  return (
    <aside className={styles.rail} data-av-game-rail data-av-primary-dock="true">
      {characterIdentity ? <div className={styles.railCharacter}>{characterIdentity}</div> : null}
      <nav className={styles.railNavigation} aria-label="Primary game navigation">
        {gameNavigation.map((item) => {
          const active = Boolean(
            item.href &&
            (pathname === item.href ||
              pathname.startsWith(item.href + '/') ||
              (item.href === '/game/nexus' &&
                (pathname.startsWith('/game/loadout') || pathname.startsWith('/game/arsenal')))),
          )
          return restricted ? (
            <button
              key={item.href}
              className={styles.railLink}
              type="button"
              disabled
              title="Navigation is restricted until your active session ends"
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
            >
              <NavigationIcon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ) : (
            <Link
              key={item.href}
              prefetch={!active && warmHref === item.href}
              onPointerEnter={(event) => {
                if (!active && event.pointerType !== 'touch') warmDestination(item.href)
              }}
              onPointerDown={(event) => {
                if (!active && event.pointerType === 'touch' && event.isPrimary) {
                  cancelDwell()
                  setWarmHref(item.href)
                }
              }}
              onPointerLeave={clearIntent}
              onFocus={() => {
                if (!active) warmDestination(item.href)
              }}
              onBlur={clearIntent}
              onNavigate={clearIntent}
              className={styles.railLink}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
              title={item.detail}
            >
              <NavigationIcon name={item.icon} />
              <DestinationLabel label={item.label} />
            </Link>
          )
        })}
      </nav>
      {activeSessionHref ? (
        <Link className={styles.railSession} href={activeSessionHref} prefetch={false}>
          {activeSessionLabel ?? 'Return to Active Session'}
        </Link>
      ) : null}
    </aside>
  )
}
