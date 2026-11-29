import { LoadoutTabs } from './loadout-tabs'
import styles from './loadout-header.module.css'

export function LoadoutHeader({ active }: { active: 'nexus' | 'items' }) {
  return (
    <header className={styles.heading} data-loadout-header="true" aria-label="Arsenal">
      <LoadoutTabs active={active} />
      {active === 'nexus' && (
        <nav className={styles.shortcuts} aria-label="Jump to Nexus section">
          <a href="#nexus-disciplines-heading">Disciplines</a>
          <a href="#nexus-techniques-heading">Techniques</a>
          <a href="#nexus-attunement-heading">Attunement</a>
          <a href="#nexus-power-heading">Powers</a>
        </nav>
      )}
    </header>
  )
}
