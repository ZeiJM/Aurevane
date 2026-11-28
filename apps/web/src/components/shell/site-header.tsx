import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { InterfaceIcon } from '../interface-icon'

import styles from '../public-information/public-header-rail.module.css'

interface SiteHeaderProps {
  brandHref: Route | '#account-main'
  brandLabel: string
  utility: ReactNode
  className?: string
  utilityClassName?: string
  navigationLabel?: string
  primaryNavigation?: ReactNode
  activeSection?: 'news' | 'manual' | 'rules'
}

/** One masthead presentation; each shell keeps its own identity and account authority. */
export function SiteHeader({
  brandHref,
  brandLabel,
  utility,
  className,
  utilityClassName,
  navigationLabel = 'Public information',
  activeSection,
  primaryNavigation,
}: SiteHeaderProps) {
  const referenceLinks = (
    <nav className={styles.navigation} aria-label={navigationLabel}>
      {(['news', 'manual', 'rules'] as const).map((section) => (
        <Link
          key={section}
          href={`/${section}`}
          prefetch={false}
          aria-current={activeSection === section ? 'page' : undefined}
        >
          {section.charAt(0).toUpperCase() + section.slice(1)}
        </Link>
      ))}
    </nav>
  )

  return (
    <header
      className={[styles.masthead, className].filter(Boolean).join(' ')}
      data-av-site-header="true"
      data-av-header-mode={primaryNavigation ? 'game' : 'public'}
    >
      <Link className={styles.brand} href={brandHref} prefetch={false} aria-label={brandLabel}>
        <svg className={styles.mark} viewBox="0 0 28 28" aria-hidden="true" data-av-brand-mark>
          <path
            d="M14 2c1.6 6.7 3.4 9 11.5 12C17.4 17 15.6 19.3 14 26 12.4 19.3 10.6 17 2.5 14 10.6 11 12.4 8.7 14 2Z"
            fill="currentColor"
            opacity=".26"
          />
          <path
            d="M14 2 26 14 14 26 2 14 14 2Zm0 5 2.2 4.8L21 14l-4.8 2.2L14 21l-2.2-4.8L7 14l4.8-2.2L14 7Z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
        </svg>
        <span className={styles.wordmark} data-av-wordmark>
          Aurevane
        </span>
      </Link>
      {primaryNavigation ?? referenceLinks}
      <div className={[styles.utility, utilityClassName].filter(Boolean).join(' ')}>
        {primaryNavigation ? (
          <details className={styles.reference}>
            <summary aria-label="Reference">
              <InterfaceIcon name="book" />
              <span>Reference</span>
            </summary>
            {referenceLinks}
          </details>
        ) : null}
        {utility}
      </div>
    </header>
  )
}
