'use client'

import { useRef, useState } from 'react'
import styles from './ranked-duel-queue.module.css'

interface RecordLine {
  rating: number
  wins: number
  losses: number
  draws: number
}

interface RankedLadder {
  season: { name: string } | null
  record: (RecordLine & { listed: boolean }) | null
  leaders: (RecordLine & { place: number; name: string })[]
}

const divisions = [
  { minimum: 2000, name: 'Mythic' },
  { minimum: 1850, name: 'Grandmaster' },
  { minimum: 1700, name: 'Master' },
  { minimum: 1550, name: 'Diamond' },
  { minimum: 1400, name: 'Platinum' },
  { minimum: 1250, name: 'Gold' },
  { minimum: 1100, name: 'Silver' },
  { minimum: 0, name: 'Bronze' },
] as const

function placedRank(record: RecordLine) {
  const matches = record.wins + record.losses + record.draws
  if (matches < 5) return `Placement matches ${matches}/5`
  return divisions.find((division) => record.rating >= division.minimum)?.name ?? 'Bronze'
}

export function RankedDuelStandings() {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<RankedLadder | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)

  async function readStandings(listed?: boolean) {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const response = await fetch(
        '/api/pvp/ranked/standings',
        listed === undefined
          ? { cache: 'no-store' }
          : {
              method: 'PATCH',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ listed }),
            },
      )
      if (!response.ok) throw new Error('Standings are temporarily unavailable.')
      setView((await response.json()) as RankedLadder)
    } catch {
      setError('Standings are temporarily unavailable.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  return (
    <section className={styles.ladder}>
      <button
        type="button"
        className="av-action"
        aria-expanded={open}
        onClick={() => {
          if (!open) void readStandings()
          setOpen(!open)
        }}
      >
        {open ? 'Close standings' : 'Season standings'}
      </button>
      {open ? (
        <>
          {error ? <p role="alert">{error}</p> : null}
          {busy && !view ? <p role="status">Loading standings…</p> : null}
          {view?.season && view.record ? (
            <>
              <h3>{view.season.name}</h3>
              <p>
                Your season rating is {view.record.rating}. {placedRank(view.record)}.
              </p>
              <label className={styles.ladderOptIn}>
                <input
                  type="checkbox"
                  checked={view.record.listed}
                  disabled={busy}
                  onChange={(event) => void readStandings(event.currentTarget.checked)}
                />
                Show my character and rating on the ladder after placements
              </label>
              {view.leaders.length ? (
                <table aria-label="Ranked season ladder">
                  <thead>
                    <tr>
                      <th scope="col">Place</th>
                      <th scope="col">Character</th>
                      <th scope="col">Rating</th>
                    </tr>
                  </thead>
                  <tbody>
                    {view.leaders.map((leader) => (
                      <tr key={leader.name}>
                        <td>{leader.place}</td>
                        <th scope="row">{leader.name}</th>
                        <td>{leader.rating}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p>No players are listed yet.</p>
              )}
            </>
          ) : view ? (
            <p>There is no open ranked season.</p>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
