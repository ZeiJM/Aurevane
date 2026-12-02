import type { Route } from 'next'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'

import { brandMark, brandWordmark } from '@/media/branding'

import { ReferenceMenu } from './reference-menu'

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
        <picture className={styles.brandArtwork} data-av-brand-mark data-av-wordmark>
          {!primaryNavigation ? (
            <source
              media="(max-width: 520px)"
              srcSet={brandMark.src}
              width={brandMark.width}
              height={brandMark.height}
            />
          ) : null}
          <Image {...brandWordmark} alt="" loading="eager" unoptimized />
        </picture>
      </Link>
      {primaryNavigation ?? referenceLinks}
      <div className={[styles.utility, utilityClassName].filter(Boolean).join(' ')}>
        {primaryNavigation ? <ReferenceMenu>{referenceLinks}</ReferenceMenu> : null}
        {utility}
      </div>
    </header>
  )
}
