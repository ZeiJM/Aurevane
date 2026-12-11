'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type {
  ChooseProfessionCommand,
  ProfessionOption,
  ProfessionSelection,
  ProfessionTrack,
  ProfessionsView,
} from '@/lib/professions/professions'
import styles from './professions-panel.module.css'

const endpoint = '/api/character/professions'
const tracks = [
  { id: 'craft', label: 'Craft', help: 'Matching field recipes grant Craft XP.' },
  { id: 'gathering', label: 'Gathering', help: 'Choose a specialty for upcoming resource sites.' },
] as const satisfies readonly { id: ProfessionTrack; label: string; help: string }[]

type Proposal = {
  option: ProfessionOption
  previous?: ProfessionSelection
  previousName?: string
}

export function ProfessionsPanel({
  characterId,
  initialView,
}: {
  characterId: string
  initialView: ProfessionsView | null
}) {
  const [view, setView] = useState(initialView)
  const [proposal, setProposal] = useState<Proposal>()
  const [notice, setNotice] = useState<string>()
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)
  const [needsRefresh, setNeedsRefresh] = useState(false)
  const [retry, setRetry] = useState<ChooseProfessionCommand>()
  const inFlight = useRef(false)
  const confirmation = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (proposal) confirmation.current?.focus()
  }, [proposal])

  async function load(command?: ChooseProfessionCommand) {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setNotice(undefined)
    setError(undefined)
    try {
      const response = await fetch(
        endpoint,
        command
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(command),
            }
          : { cache: 'no-store' },
      )
      if (response.status >= 500) throw new Error('Result unavailable')
      const data = (await response.json()) as {
        view?: ProfessionsView
        error?: { message: string }
      }
      if (!response.ok || data.view?.characterId !== characterId) {
        setError(data.error?.message ?? 'Reopen Professions from your selected character.')
        setProposal(undefined)
        setRetry(undefined)
        setNeedsRefresh(true)
        return
      }
      setView(data.view)
      setProposal(undefined)
      setRetry(undefined)
      setNeedsRefresh(false)
      if (command) {
        const chosen = data.view.options.find((option) => option.id === command.professionId)
        setNotice(
          chosen ? `Profession choice saved for ${chosen.name}.` : 'Profession choice saved.',
        )
      }
    } catch {
      setRetry(command)
      setError(
        command
          ? 'The result is unknown. Check the same request to recover it.'
          : 'Professions are unavailable right now.',
      )
    } finally {
      setPending(false)
      inFlight.current = false
    }
  }

  function confirm() {
    if (!proposal || pending || retry || needsRefresh) return
    void load({
      characterId,
      requestId: crypto.randomUUID(),
      professionId: proposal.option.id,
      expectedApprenticeshipId: proposal.previous?.apprenticeshipId ?? null,
      expectedXp: proposal.previous?.xp ?? 0,
      confirmSwitch: Boolean(proposal.previous),
    })
  }

  return (
    <section className={styles.panel}>
      <header className={styles.header}>
        <div>
          <h1>Professions</h1>
          <p>Choose one craft and one gathering specialty. Each has its own five levels.</p>
        </div>
        <Link href="/game/crafting">Open Crafting</Link>
      </header>
      <div className={styles.toolbar}>
        <button onClick={() => void load(retry)} disabled={pending} type="button">
          {retry ? 'Check profession request' : 'Refresh professions'}
        </button>
      </div>
      {notice ? (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      {!view && !error ? <p className={styles.notice}>Refresh to load your professions.</p> : null}
      {proposal ? (
        <div
          className={styles.confirmation}
          role="group"
          aria-label="Confirm profession choice"
          ref={confirmation}
          tabIndex={-1}
        >
          <div>
            <h2>
              {proposal.previous
                ? `Switch to ${proposal.option.name}`
                : `Choose ${proposal.option.name}`}
            </h2>
            <p>
              {proposal.previous
                ? `You will lose Level ${proposal.previous.level} and ${proposal.previous.xp} XP for ${proposal.previousName ?? 'this specialty'}. ${proposal.option.name} starts at Level 1.`
                : `Start at Level 1 as ${proposal.option.name}.`}
            </p>
          </div>
          <div className={styles.actions}>
            <button
              disabled={pending || Boolean(retry)}
              onClick={() => setProposal(undefined)}
              type="button"
            >
              Cancel
            </button>
            <button
              disabled={pending || Boolean(retry) || needsRefresh}
              onClick={confirm}
              type="button"
            >
              {proposal.previous ? 'Confirm switch' : 'Confirm choice'}
            </button>
          </div>
        </div>
      ) : null}
      {view ? (
        <div className={styles.tracks}>
          {tracks.map((track) => {
            const selection = view.selections.find((candidate) => candidate.track === track.id)
            const current = view.options.find((option) => option.id === selection?.professionId)
            return (
              <section
                className={styles.track}
                aria-labelledby={`profession-${track.id}`}
                key={track.id}
              >
                <h2 id={`profession-${track.id}`}>{track.label}</h2>
                <p>{track.help}</p>
                {current && selection ? (
                  <p className={styles.progress}>
                    <strong>{current.name}</strong> · Level {selection.level} · {selection.xp}
                    {selection.nextLevelXp === null ? ' XP' : ` / ${selection.nextLevelXp} XP`}
                  </p>
                ) : (
                  <p className={styles.progress}>Choose a specialization.</p>
                )}
                <ul className={styles.options}>
                  {view.options
                    .filter((option) => option.track === track.id)
                    .map((option) => (
                      <li key={option.id}>
                        <div>
                          <h3>{option.name}</h3>
                          <p>{option.description}</p>
                        </div>
                        {current?.id === option.id ? (
                          <span className={styles.current}>Active</span>
                        ) : (
                          <button
                            aria-label={`${current ? 'Switch to' : 'Choose'} ${option.name}`}
                            disabled={pending || Boolean(retry) || needsRefresh}
                            onClick={() =>
                              setProposal({
                                option,
                                previous: selection,
                                previousName: current?.name,
                              })
                            }
                            type="button"
                          >
                            {current ? 'Switch' : 'Choose'}
                          </button>
                        )}
                      </li>
                    ))}
                </ul>
              </section>
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
