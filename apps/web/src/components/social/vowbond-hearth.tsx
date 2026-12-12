'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import dynamic from 'next/dynamic'

import type { VowbondCommand, VowbondState } from '@/social/vowbond-contract'

import { startVisibleChatPolling } from './chat/chat-polling'
import styles from './vowbond-hearth.module.css'

const ChatPanel = dynamic(() => import('./chat/chat-panel').then((module) => module.ChatPanel), {
  loading: () => <p role="status">Opening Shared Hearth…</p>,
})

const dates = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

async function requestState(characterId: string, command?: VowbondCommand): Promise<VowbondState> {
  const response = await fetch(
    command ? '/api/vowbond' : `/api/vowbond?characterId=${encodeURIComponent(characterId)}`,
    command
      ? {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ...command, characterId }),
        }
      : { cache: 'no-store' },
  )
  const payload = (await response.json().catch(() => null)) as
    (VowbondState & { error?: { message?: string } }) | null
  if (!response.ok || !payload) {
    throw new Error(payload?.error?.message ?? 'Vowbond is temporarily unavailable.')
  }
  return payload
}

function VisibilityChoice({ name }: { name: string }) {
  return (
    <label className={styles.choice}>
      <input type="checkbox" name="show-on-profile" />
      <span>Show {name} as my Vowbond partner if we both agree.</span>
    </label>
  )
}

export function VowbondHearth({
  characterId,
  characterName,
  initialState,
}: {
  characterId: string
  characterName: string
  initialState: VowbondState
}) {
  const [state, setState] = useState(initialState)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>()
  const [confirming, setConfirming] = useState(false)
  const [hearthOpen, setHearthOpen] = useState(false)
  const [friendId, setFriendId] = useState('')
  const inFlight = useRef(false)
  const stateRevision = useRef(0)
  const confirmation = useRef<HTMLDivElement>(null)
  const { bond, proposals, friends } = state
  const outgoing = proposals.find(({ incoming }) => !incoming)
  const incoming = proposals.filter(({ incoming }) => incoming)
  const friend = friends.find(({ id }) => id === friendId)
  const hearthCharacterId = bond?.hearthCharacterId
  const hearthActive = hearthOpen && Boolean(hearthCharacterId)

  useEffect(() => {
    if (confirming) confirmation.current?.focus()
  }, [confirming])

  useEffect(() => {
    if (!hearthActive) return
    let disposed = false
    const stop = startVisibleChatPolling(async () => {
      if (inFlight.current) return
      const revision = stateRevision.current
      try {
        const fresh = await requestState(characterId)
        if (!disposed && revision === stateRevision.current) {
          setState(fresh)
          if (!fresh.bond?.hearthCharacterId) setHearthOpen(false)
        }
      } catch {
        if (!disposed && revision === stateRevision.current) setHearthOpen(false)
      }
    }, 7500)
    return () => {
      disposed = true
      stop()
    }
  }, [characterId, hearthActive])

  async function change(message: string, command?: VowbondCommand, openHearth = false) {
    if (inFlight.current) return
    inFlight.current = true
    stateRevision.current += 1
    setBusy(true)
    setFeedback(undefined)
    try {
      const fresh = await requestState(characterId, command)
      setState(fresh)
      setConfirming(false)
      if (!fresh.bond?.hearthCharacterId) setHearthOpen(false)
      if (openHearth && fresh.bond?.hearthCharacterId) setHearthOpen(true)
      if (command?.action === 'propose') setFriendId('')
      setFeedback({
        message:
          openHearth && !fresh.bond?.hearthCharacterId
            ? 'Shared Hearth is currently unavailable.'
            : message,
      })
    } catch (error) {
      setFeedback({
        message: error instanceof Error ? error.message : 'Vowbond is temporarily unavailable.',
        error: true,
      })
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  function submitProposal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!friend) return
    const visible = new FormData(event.currentTarget).has('show-on-profile')
    void change(`Proposal sent to ${friend.name}.`, {
      action: 'propose',
      subjectId: friend.id,
      visible,
    })
  }

  return (
    <section className={styles.hearth} aria-labelledby="vowbond-title">
      <header className={styles.banner}>
        <div>
          <h1 id="vowbond-title">Vowbond</h1>
          <p>Choose a partner and decide together how to share your bond.</p>
        </div>
      </header>
      <fieldset className={styles.controls} disabled={busy}>
        <legend className={styles.hidden}>Vowbond choices for {characterName}</legend>
        <div className={styles.toolbar}>
          <span>Playing as {characterName}</span>
          <button type="button" onClick={() => void change('Vowbond refreshed.')}>
            Refresh
          </button>
        </div>
        <p className={styles.feedback} role="status">
          {busy ? 'Updating Vowbond…' : !feedback?.error ? feedback?.message : null}
        </p>
        {feedback?.error && (
          <p className={styles.error} role="alert">
            {feedback.message}
          </p>
        )}
        {bond ? (
          <>
            <section className={styles.panel}>
              <h2>{bond.partner ? `Bond with ${bond.partner}` : 'Your Vowbond'}</h2>
              <p>
                Formed <time dateTime={bond.formedAt}>{dates.format(new Date(bond.formedAt))}</time>
              </p>
              {bond.partner && (
                <div className={styles.visibility}>
                  <p>
                    {bond.profileVisible
                      ? 'Your profiles show your Vowbond.'
                      : 'Your Vowbond is private.'}
                  </p>
                  <label className={styles.choice}>
                    <input
                      type="checkbox"
                      checked={bond.showOnProfile}
                      onChange={(event) =>
                        void change('Profile preference saved.', {
                          action: 'visibility',
                          subjectId: bond.id,
                          visible: event.target.checked,
                        })
                      }
                    />
                    <span>Show {bond.partner} as my Vowbond partner if we both agree.</span>
                  </label>
                </div>
              )}
              <div className={styles.actions}>
                {hearthCharacterId &&
                  (hearthOpen ? (
                    <button type="button" onClick={() => setHearthOpen(false)}>
                      Close Shared Hearth
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={() => void change('Shared Hearth opened.', undefined, true)}
                    >
                      Open Shared Hearth
                    </button>
                  ))}
                <button type="button" onClick={() => setConfirming(true)}>
                  Dissolve Vowbond
                </button>
              </div>
              {confirming && (
                <div
                  className={styles.confirmation}
                  role="group"
                  aria-label="Confirm dissolution"
                  aria-describedby="dissolution-effect"
                  ref={confirmation}
                  tabIndex={-1}
                >
                  <p id="dissolution-effect">
                    End this Vowbond and remove its profile links and Shared Hearth shortcut?
                  </p>
                  <div className={styles.actions}>
                    <button type="button" onClick={() => setConfirming(false)}>
                      Keep Vowbond
                    </button>
                    <button
                      type="button"
                      className={styles.primary}
                      onClick={() =>
                        void change('Vowbond dissolved.', {
                          action: 'dissolve',
                          subjectId: bond.id,
                        })
                      }
                    >
                      End Vowbond
                    </button>
                  </div>
                </div>
              )}
            </section>
            {hearthOpen && hearthCharacterId && (
              <section className={styles.panel} aria-labelledby="shared-hearth-title">
                <h2 id="shared-hearth-title">Shared Hearth</h2>
                <ChatPanel
                  selfName={characterName}
                  key={hearthCharacterId}
                  lockedChannel={`whisper:${hearthCharacterId}`}
                />
              </section>
            )}
          </>
        ) : (
          <div className={styles.columns}>
            <section className={styles.panel}>
              <h2>Proposals</h2>
              {!incoming.length && !outgoing && <p>No Vowbond proposals are waiting.</p>}
              {incoming.map((proposal) => (
                <form
                  key={proposal.id}
                  className={styles.proposal}
                  onSubmit={(event) => {
                    event.preventDefault()
                    void change(`Vowbond formed with ${proposal.name}.`, {
                      action: 'accept',
                      subjectId: proposal.id,
                      visible: new FormData(event.currentTarget).has('show-on-profile'),
                    })
                  }}
                >
                  <strong>{proposal.name} proposed a Vowbond.</strong>
                  <small>
                    Expires{' '}
                    <time dateTime={proposal.expiresAt}>
                      {dates.format(new Date(proposal.expiresAt))}
                    </time>
                  </small>
                  <VisibilityChoice name={proposal.name} />
                  <div className={styles.actions}>
                    <button type="submit" className={styles.primary}>
                      Accept Vowbond
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void change('Proposal declined.', {
                          action: 'decline',
                          subjectId: proposal.id,
                        })
                      }
                    >
                      Decline
                    </button>
                  </div>
                </form>
              ))}
              {outgoing && (
                <div className={styles.proposal}>
                  <strong>Waiting for {outgoing.name}.</strong>
                  <small>
                    Expires{' '}
                    <time dateTime={outgoing.expiresAt}>
                      {dates.format(new Date(outgoing.expiresAt))}
                    </time>
                  </small>
                  <div className={styles.actions}>
                    <button
                      type="button"
                      onClick={() =>
                        void change('Proposal withdrawn.', {
                          action: 'withdraw',
                          subjectId: outgoing.id,
                        })
                      }
                    >
                      Withdraw proposal
                    </button>
                  </div>
                </div>
              )}
            </section>
            {!outgoing && (
              <section className={styles.panel}>
                <h2>Propose a Vowbond</h2>
                {friends.length ? (
                  <form className={styles.proposal} onSubmit={submitProposal}>
                    <label htmlFor="vowbond-friend">Choose a friend</label>
                    <select
                      id="vowbond-friend"
                      required
                      value={friendId}
                      onChange={(event) => setFriendId(event.target.value)}
                    >
                      <option value="">Select a friend</option>
                      {friends.map(({ id, name }) => (
                        <option value={id} key={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                    {friend && <VisibilityChoice name={friend.name} key={friend.id} />}
                    <button type="submit" className={styles.primary} disabled={!friend}>
                      Send proposal
                    </button>
                  </form>
                ) : (
                  <p>A proposal requires an eligible character on your Friends list.</p>
                )}
              </section>
            )}
          </div>
        )}
      </fieldset>
    </section>
  )
}
