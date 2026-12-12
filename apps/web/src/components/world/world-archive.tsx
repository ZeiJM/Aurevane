import type { WorldArchiveEntry, WorldView } from '@/world/types'
import styles from './workspace.module.css'
import archiveStyles from './world-archive.module.css'

function ArchiveSource({
  entry,
  grouped = false,
}: {
  entry: WorldArchiveEntry
  grouped?: boolean
}) {
  const Heading = grouped ? 'h4' : 'h3'
  return (
    <>
      <Heading>{entry.title}</Heading>
      <p>{entry.summary}</p>
      <p className={styles.quiet}>
        Field Observation · {entry.location} · {entry.provenance}
      </p>
    </>
  )
}

export function WorldArchive({
  archive,
  archiveFragmentSets = [],
}: Pick<WorldView, 'archive' | 'archiveFragmentSets'>) {
  if (!archive.length) return null

  const entries = new Map(archive.map((entry) => [entry.id, entry]))
  const groupedIds = new Set(archiveFragmentSets.flatMap((set) => set.recordedEntryIds))
  return (
    <section className={styles.panel} aria-label="Archive">
      <h2>▤ Archive</h2>
      {archiveFragmentSets.map((set) => (
        <section className={styles.quest} key={set.id} aria-label={set.title}>
          <h3>{set.title}</h3>
          <p className={styles.quiet}>
            Fragment Set · {set.recordedEntryIds.length} of {set.totalSources} sources recorded
          </p>
          <ul className={archiveStyles.sources} role="list">
            {set.recordedEntryIds.map((id) => {
              const entry = entries.get(id)
              return entry ? (
                <li key={id}>
                  <ArchiveSource entry={entry} grouped />
                </li>
              ) : null
            })}
          </ul>
          {set.reconstruction ? (
            <div className={archiveStyles.reconstruction}>
              <h4>Current reconstruction</h4>
              <p>{set.reconstruction}</p>
            </div>
          ) : null}
        </section>
      ))}
      {archive
        .filter((entry) => !groupedIds.has(entry.id))
        .map((entry) => (
          <article className={styles.quest} key={entry.id}>
            <ArchiveSource entry={entry} />
          </article>
        ))}
    </section>
  )
}
