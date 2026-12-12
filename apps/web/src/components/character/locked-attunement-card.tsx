import { InterfaceIcon } from '@/components/interface-icon'
import styles from './character-arsenal-shell.module.css'

export function LockedAttunementCard({ label, reason }: { label: string; reason: string }) {
  return (
    <article className={styles.attunementCard} data-active="false">
      <span
        className={`${styles.attunementArt} ${styles.emptyAttunement}`}
        data-gameplay-art="attunement"
        aria-hidden="true"
      >
        <InterfaceIcon name="react" />
      </span>
      <div>
        <strong>{label}</strong>
        <p>{reason}</p>
        <b>▣ Locked</b>
      </div>
    </article>
  )
}
