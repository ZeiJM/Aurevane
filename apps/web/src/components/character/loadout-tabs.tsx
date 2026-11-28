import Link from 'next/link'
import { InterfaceIcon } from '@/components/interface-icon'

import styles from './loadout-tabs.module.css'

export function LoadoutTabs({ active }: { active: 'nexus' | 'items' }) {
  return (
    <nav className={styles.tabs} aria-label="Arsenal sections" data-loadout-tabs="true">
      <Link
        href="/game/nexus"
        data-loadout-section="nexus"
        aria-current={active === 'nexus' ? 'page' : undefined}
      >
        <InterfaceIcon name="react" />
        <strong>Nexus</strong>
      </Link>
      <Link
        href="/game/loadout/items"
        data-loadout-section="items"
        aria-current={active === 'items' ? 'page' : undefined}
      >
        <InterfaceIcon name="items" />
        <strong>Items</strong>
      </Link>
    </nav>
  )
}
