'use client'

import {
  defaultIncarnationAbility,
  IMPLEMENTED_INCARNATIONS,
  type ImplementedIncarnationId,
} from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { INCARNATION_ROSTER } from '@aurevane/game-core/content/incarnation-roster'
import { useRef, useState } from 'react'
import type { PublishedIncarnation } from '@/server/character/incarnation-store'
import { IncarnationReport } from './incarnation-report'
import styles from './incarnation-report.module.css'

export function NexusIncarnation({
  characterId,
  initialIncarnation,
  canChoose,
}: {
  characterId: string
  initialIncarnation: PublishedIncarnation | null
  canChoose: boolean
}) {
  const [selected, setSelected] = useState<ImplementedIncarnationId | null>(null)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const saving = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const incarnation = selected
    ? { id: selected, definition: defaultIncarnationAbility(selected), presentation: undefined }
    : initialIncarnation
  const name = incarnation
    ? (incarnation.presentation?.name ?? INCARNATION_ROSTER[incarnation.id].name)
    : null

  async function select(id: ImplementedIncarnationId) {
    if (saving.current) return
    saving.current = true
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/character/incarnation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, id }),
      })
      const result = await response.json()
      if (!response.ok || result.id !== id)
        throw new Error(result.error?.message ?? 'Could not switch Incarnations.')
      setSelected(id)
      setOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not switch Incarnations.')
    } finally {
      saving.current = false
      setPending(false)
    }
  }

  return (
    <>
      <h2 id="nexus-power-heading" className={styles.nexusHeading}>
        {canChoose ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="nexus-incarnation-choices"
            onClick={() => setOpen((value) => !value)}
          >
            Incarnation: {name ?? 'Choose an Incarnation'} <span aria-hidden="true">▾</span>
          </button>
        ) : (
          <>Incarnation{name ? `: ${name}` : ''}</>
        )}
      </h2>
      {canChoose ? (
        <ul id="nexus-incarnation-choices" className={styles.nexusChoices} hidden={!open}>
          {IMPLEMENTED_INCARNATIONS.map((id) => (
            <li key={id}>
              <button
                type="button"
                disabled={pending}
                aria-pressed={incarnation?.id === id}
                onClick={() => void select(id)}
              >
                {INCARNATION_ROSTER[id].name}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {pending ? <p role="status">Switching Incarnation…</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      {incarnation ? (
        <IncarnationReport
          incarnationId={incarnation.id}
          definition={incarnation.definition}
          presentation={incarnation.presentation}
          compact
        />
      ) : !canChoose ? (
        <p>No Incarnation bound.</p>
      ) : null}
    </>
  )
}
