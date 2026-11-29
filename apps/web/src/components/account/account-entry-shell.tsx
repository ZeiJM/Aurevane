import { Surface } from '@aurevane/ui'
import type { ReactNode } from 'react'

import { SiteHeader } from '@/components/shell/site-header'
import { AudioSettingsMenu } from '@/components/audio/audio-settings-menu'
import { InterfaceIcon } from '@/components/interface-icon'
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
  heading = 'Sign in to Aurevane',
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
        <div className={styles.hero} data-account-scenery aria-hidden="true">
          <div className={styles.scenicName}>
            <small>Aurevane</small>
            <span className={styles.entryName}>Spellwater Flats</span>
            <span className={styles.recoveryName}>Whisper Coast</span>
          </div>
        </div>

        <Surface
          className={styles.entryCard}
          tone="elevated"
          data-av-surface="moonstone"
          data-account-concept="true"
        >
          {children ? (
            <>
              <span className={styles.authSymbol}>
                <InterfaceIcon name="key" />
              </span>
              <h1>{heading}</h1>
              {children}
            </>
          ) : (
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
