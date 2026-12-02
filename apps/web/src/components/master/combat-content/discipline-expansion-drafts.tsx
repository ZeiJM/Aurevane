'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { postCombatContentAuthoring } from './combat-content-client'
import styles from './combat-content-editor.module.css'

export function DisciplineExpansionDrafts() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function addDrafts() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const result = await postCombatContentAuthoring<{ firstDisciplineId: string }>({
        operation: 'create-discipline-expansion-drafts',
      })
      router.push(
        `/master/combat-content?contentKey=${encodeURIComponent(result.firstDisciplineId)}`,
      )
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The drafts could not be added.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className={styles.mediaEditor}>
      <button type="button" disabled={pending} onClick={() => void addDrafts()}>
        {pending ? 'Opening expansion drafts…' : 'Add 12 Discipline drafts'}
      </button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  )
}
