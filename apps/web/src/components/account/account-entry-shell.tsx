import { Surface } from '@aurevane/ui'
import type { ReactNode } from 'react'

import { SiteHeader } from '@/components/shell/site-header'
import { AudioSettingsMenu } from '@/components/audio/audio-settings-menu'
import { AurevaneImage } from '@/components/media/aurevane-image'
import type { BrowserSupabaseConfig } from '@/lib/supabase/client'

import { AccountAccessPanel } from './account-access-panel'
import styles from './account-entry-shell.module.css'

interface AccountEntryShellProps {
  authConfig: BrowserSupabaseConfig | null
  sessionNotice?: string
  initialRecovery?: boolean
  heading?: string
  children?: ReactNode
}

export function AccountEntryShell({
  authConfig,
  sessionNotice,
  initialRecovery,
  heading = 'Your Aurevane account',
  children,
}: AccountEntryShellProps) {
  return (
    <div className={styles.shell} data-testid="account-shell" data-approved-entry="gateway">
      <a className="skip-link" href="#account-main">
        Skip to account entry
      </a>

      <SiteHeader
        className={styles.masthead}
        brandHref="#account-main"
        brandLabel="AUREVANE account entry home"
        utility={<AudioSettingsMenu />}
      />

      <main className={styles.main} id="account-main">
        <section className={styles.hero} aria-labelledby="aurevane-title">
          <AurevaneImage
            className={styles.scene}
            assetId="environment.adventure.spellwater-flats"
            sizes="(max-width: 760px) 100vw, 65vw"
            loading="eager"
          />
          <div className={styles.heroContent}>
            <h1 id="aurevane-title">Aurevane</h1>
            <p>A persistent online tactical fantasy RPG.</p>
          </div>
        </section>

        <Surface
          className={styles.entryCard}
          tone="elevated"
          data-av-surface="moonstone"
          data-account-concept="true"
        >
          <h2>{heading}</h2>
          {children ?? (
            <AccountAccessPanel
              authConfig={authConfig}
              initialMessage={sessionNotice}
              initialRecovery={initialRecovery}
            />
          )}
        </Surface>
      </main>
    </div>
  )
}
