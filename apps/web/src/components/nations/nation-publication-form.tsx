'use client'

import Link from 'next/link'
import { useState, type SubmitEvent } from 'react'

import type { NationIntroduction } from './nations-view'
import styles from './nations.module.css'

type PublicationAction = 'publish-nation' | 'link-world-event'

export function NationPublicationForm({
  characterId,
  publications,
}: {
  characterId: string
  publications: NationIntroduction[]
}) {
  const [pending, setPending] = useState(false)
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null)
  const [versions, setVersions] = useState(() =>
    Object.fromEntries(publications.map((entry) => [entry.id, entry.version])),
  )

  async function publish(event: SubmitEvent<HTMLFormElement>, action: PublicationAction) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const nationId = String(fields.get('nationId') ?? '').trim()
    const values =
      action === 'publish-nation'
        ? {
            nationId,
            expectedVersion: versions[nationId] ?? 0,
            name: fields.get('name'),
            values: fields.get('values'),
            obligations: fields.get('obligations'),
            representativeId: fields.get('representativeId'),
            sectorId: fields.get('sectorId'),
            acceptingPledges: fields.has('acceptingPledges'),
          }
        : {
            runId: fields.get('runId'),
            goal: Number(fields.get('goal')),
          }

    setPending(true)
    setFeedback(null)
    try {
      const response = await fetch('/api/master/nations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterId,
          action,
          ...values,
          confirmed: fields.has('confirmed'),
        }),
      })
      const result = await response.json()
      if (!response.ok) {
        setFeedback({
          text: result.error?.message ?? 'Publication could not be saved.',
          error: true,
        })
        return
      }
      if (action === 'publish-nation') {
        setVersions((before) => ({ ...before, [nationId]: result.version }))
        setFeedback({ text: `Published ${nationId} version ${result.version}.`, error: false })
      } else {
        setFeedback({
          text: 'Campaign linked. It will appear when the World Event goes live.',
          error: false,
        })
      }
      const confirmation = form.elements.namedItem('confirmed')
      if (confirmation instanceof HTMLInputElement) confirmation.checked = false
    } catch {
      setFeedback({
        text: 'Publication could not be verified. Reload to check for a new version.',
        error: true,
      })
    } finally {
      setPending(false)
    }
  }

  return (
    <div className={styles.workspace}>
      <p>
        Publish approved introductions and connect nations to{' '}
        <Link href="/master/events">scheduled World Events</Link>.
      </p>
      {feedback ? <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p> : null}
      <form
        className={styles.publicationForm}
        onSubmit={(event) => void publish(event, 'publish-nation')}
      >
        <h2>Nation introduction</h2>
        <label>
          Nation ID
          <input
            name="nationId"
            required
            minLength={3}
            maxLength={60}
            pattern="[a-z][a-z0-9\-]{2,59}"
            list="published-nation-ids"
          />
          <datalist id="published-nation-ids">
            {Object.entries(versions).map(([id, version]) => (
              <option key={id} value={id}>
                Version {version}
              </option>
            ))}
          </datalist>
        </label>
        <label>
          Display name
          <input name="name" required maxLength={80} />
        </label>
        <label className={styles.fullRow}>
          Values
          <textarea name="values" rows={3} required maxLength={700} />
        </label>
        <label className={styles.fullRow}>
          Obligations
          <textarea name="obligations" rows={3} required maxLength={700} />
        </label>
        <label>
          Published World NPC ID
          <input name="representativeId" required minLength={36} maxLength={36} />
        </label>
        <label>
          NPC’s publicly charted sector ID
          <input name="sectorId" required maxLength={100} />
        </label>
        <label className={styles.checkbox}>
          <input name="acceptingPledges" type="checkbox" />
          Accept pledges
        </label>
        <label className={styles.checkbox}>
          <input name="confirmed" type="checkbox" required />
          This introduction is approved for public release.
        </label>
        <button type="submit" disabled={pending}>
          Publish introduction
        </button>
      </form>
      <form
        className={styles.publicationForm}
        onSubmit={(event) => void publish(event, 'link-world-event')}
      >
        <h2>Campaign World Event</h2>
        <p>
          Use a scheduled production World Event with an end time and at least one arrival or
          victory objective. Each published nation receives the same goal.
        </p>
        <label>
          World Event run ID
          <input name="runId" required minLength={36} maxLength={36} />
        </label>
        <label>
          Contributions per nation
          <input name="goal" type="number" required min={1} max={1_000_000} />
        </label>
        <label className={styles.checkbox}>
          <input name="confirmed" type="checkbox" required />
          Open a campaign with this event.
        </label>
        <button type="submit" disabled={pending}>
          Publish campaign
        </button>
      </form>
    </div>
  )
}
