'use client'

import Link from 'next/link'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'

import type { PartyCommand, PartyView } from '@/party/contract'
import styles from './party-board.module.css'

const expiryFormat = new Intl.DateTimeFormat('en', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
})

function Expiry({ value }: { value: string }) {
  return <time dateTime={value}>{expiryFormat.format(new Date(value))} UTC</time>
}

async function fetchParty(characterId: string, signal: AbortSignal, command?: PartyCommand) {
  const response = await fetch('/api/party', {
    method: command ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', 'X-Aurevane-Party-Character': characterId },
    body: command ? JSON.stringify(command) : undefined,
    signal,
    cache: 'no-store',
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    throw new Error(data?.error?.message ?? 'The party board is temporarily unavailable.')
  }
  return data as PartyView
}

interface PartyBoardProps {
  characterId: string
  initialView: PartyView
}

export function PartyBoard({ characterId, initialView }: PartyBoardProps) {
  const [view, setView] = useState(initialView)
  const [name, setName] = useState('')
  const [pending, setPending] = useState(false)
  const [issue, setIssue] = useState('')
  const [refreshIssue, setRefreshIssue] = useState('')
  const request = useRef<AbortController | null>(null)
  const writing = useRef(false)

  const refresh = useCallback(async () => {
    if (request.current || document.visibilityState === 'hidden') return
    const controller = new AbortController()
    request.current = controller
    try {
      const next = await fetchParty(characterId, controller.signal)
      if (controller.signal.aborted) return
      setView(next)
      setRefreshIssue('')
    } catch (error) {
      if (!controller.signal.aborted)
        setRefreshIssue(
          error instanceof Error ? error.message : 'Unable to refresh the party board.',
        )
    } finally {
      if (request.current === controller) request.current = null
    }
  }, [characterId])

  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), 5000)
    const refreshWhenVisible = () => void refresh()
    document.addEventListener('visibilitychange', refreshWhenVisible)
    window.addEventListener('online', refreshWhenVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      window.removeEventListener('online', refreshWhenVisible)
      request.current?.abort()
      request.current = null
    }
  }, [refresh])

  async function act(command: PartyCommand) {
    if (writing.current) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    writing.current = true
    setPending(true)
    setIssue('')
    try {
      const next = await fetchParty(characterId, controller.signal, command)
      if (controller.signal.aborted) return
      setView(next)
      setRefreshIssue('')
      if (command.action === 'invite') setName('')
    } catch (error) {
      if (!controller.signal.aborted)
        setIssue(error instanceof Error ? error.message : 'Unable to complete that party action.')
    } finally {
      if (request.current === controller) request.current = null
      writing.current = false
      if (!controller.signal.aborted) setPending(false)
    }
  }

  const { party, invitations, otherCharacterName, otherCharacterPartyId } = view
  const leader = party?.leaderCharacterId === characterId
  const me = party?.members.find((member) => member.characterId === characterId)
  const readyCount = party?.members.filter((member) => member.ready).length ?? 0
  const readyCheck = party?.readyCheck

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (party && name.trim()) void act({ action: 'invite', partyId: party.id, name })
  }

  return (
    <section className={styles.board} aria-labelledby="party-title" data-party-board>
      <header className={styles.header}>
        <div>
          <h1 id="party-title">Party</h1>
          <p>Gather up to three players and check who is ready to head out.</p>
        </div>
        <nav className={styles.actions} aria-label="Party activities">
          <Link href="/game/world" className={styles.activityLink}>
            Open World
          </Link>
          <Link href="/game/expeditions" className={styles.activityLink}>
            Expeditions
          </Link>
        </nav>
      </header>
      {issue ? (
        <p role="alert" className={styles.notice}>
          {issue}
        </p>
      ) : null}
      {refreshIssue ? (
        <p role="status" className={styles.notice}>
          {refreshIssue}
        </p>
      ) : null}
      {party ? (
        <div className={styles.columns}>
          <section className={styles.panel} aria-labelledby="party-roster">
            <div className={styles.sectionHeading}>
              <h2 id="party-roster">Roster</h2>
              <span aria-label={`${party.members.length} of 3 places filled`}>
                {party.members.length} / 3
              </span>
            </div>
            <ul className={styles.rows}>
              {party.members.map((member) => (
                <li key={member.characterId}>
                  <div>
                    <strong>{member.name}</strong>
                    {member.characterId === characterId ? (
                      <span className={styles.detail}> · You</span>
                    ) : null}
                    {member.characterId === party.leaderCharacterId ? (
                      <span className={styles.detail}> · Leader</span>
                    ) : null}
                  </div>
                  {readyCheck ? (
                    <span className={member.ready ? styles.ready : styles.detail}>
                      {member.ready ? 'Ready' : 'Waiting'}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className={styles.secondary}
              disabled={pending}
              onClick={() => void act({ action: 'leave', partyId: party.id })}
            >
              Leave party
            </button>
          </section>
          <div className={styles.sidebar}>
            <section className={styles.panel} aria-labelledby="party-ready">
              <h2 id="party-ready">Ready check</h2>
              {readyCheck ? (
                <>
                  <p role="status">
                    {readyCount === party.members.length
                      ? 'Everyone is ready.'
                      : `${readyCount} of ${party.members.length} ready.`}
                    {' Ends at '}
                    <Expiry value={readyCheck.expiresAt} />.
                  </p>
                  <button
                    type="button"
                    className="av-action"
                    disabled={pending}
                    onClick={() =>
                      void act({
                        action: 'ready',
                        partyId: party.id,
                        checkId: readyCheck.id,
                        ready: !me?.ready,
                      })
                    }
                  >
                    {me?.ready ? 'Withdraw readiness' : 'I’m ready'}
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {party.members.length < 2
                      ? 'Invite a teammate to start a ready check.'
                      : 'The leader can ask everyone to confirm they’re ready.'}
                  </p>
                  {leader && party.members.length > 1 ? (
                    <button
                      type="button"
                      className="av-action"
                      disabled={pending}
                      onClick={() => void act({ action: 'startReady', partyId: party.id })}
                    >
                      Start ready check
                    </button>
                  ) : null}
                </>
              )}
            </section>
            {leader && party.members.length < 3 ? (
              <section className={styles.panel} aria-labelledby="party-invite">
                <h2 id="party-invite">Invite a friend</h2>
                <form className={styles.inviteForm} onSubmit={invite}>
                  <label htmlFor="party-character-name">Character name</label>
                  <input
                    id="party-character-name"
                    required
                    maxLength={80}
                    autoComplete="off"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                  <button type="submit" className="av-action" disabled={pending || !name.trim()}>
                    Send invitation
                  </button>
                </form>
                {party.sentInvitations.length ? (
                  <ul className={styles.rows} aria-label="Sent invitations">
                    {party.sentInvitations.map((invitation) => (
                      <li key={invitation.id}>
                        <div>
                          <strong>{invitation.characterName}</strong>
                          <div className={styles.detail}>
                            Expires at <Expiry value={invitation.expiresAt} />
                          </div>
                        </div>
                        <button
                          type="button"
                          className={styles.secondary}
                          disabled={pending}
                          aria-label={`Cancel invitation to ${invitation.characterName}`}
                          onClick={() =>
                            void act({
                              action: 'cancelInvite',
                              partyId: party.id,
                              inviteId: invitation.id,
                            })
                          }
                        >
                          Cancel
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            ) : null}
          </div>
        </div>
      ) : otherCharacterName && otherCharacterPartyId ? (
        <section className={styles.panel} aria-labelledby="party-other-character">
          <h2 id="party-other-character">{otherCharacterName} is in a party</h2>
          <p>Switch to that character to rejoin the party board, or leave their party here.</p>
          <button
            type="button"
            className={styles.secondary}
            disabled={pending}
            onClick={() => void act({ action: 'leave', partyId: otherCharacterPartyId })}
          >
            Leave {otherCharacterName}’s party
          </button>
        </section>
      ) : (
        <div className={styles.columns}>
          <section className={styles.panel} aria-labelledby="party-create">
            <h2 id="party-create">Form a party</h2>
            <p>Start a party and invite friends by character name.</p>
            <button
              type="button"
              className="av-action"
              disabled={pending}
              onClick={() => void act({ action: 'create' })}
            >
              Create party
            </button>
          </section>
          <section className={styles.panel} aria-labelledby="party-invitations">
            <h2 id="party-invitations">Invitations</h2>
            {invitations.length ? (
              <ul className={styles.rows}>
                {invitations.map((invitation) => (
                  <li key={invitation.id}>
                    <div>
                      <strong>{invitation.fromName}</strong>
                      <div className={styles.detail}>
                        Expires at <Expiry value={invitation.expiresAt} />
                      </div>
                    </div>
                    <div className={styles.actions}>
                      <button
                        type="button"
                        className="av-action"
                        disabled={pending}
                        aria-label={`Accept invitation from ${invitation.fromName}`}
                        onClick={() =>
                          void act({
                            action: 'accept',
                            partyId: invitation.partyId,
                            inviteId: invitation.id,
                          })
                        }
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className={styles.secondary}
                        disabled={pending}
                        aria-label={`Decline invitation from ${invitation.fromName}`}
                        onClick={() =>
                          void act({
                            action: 'decline',
                            partyId: invitation.partyId,
                            inviteId: invitation.id,
                          })
                        }
                      >
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p>No invitations waiting.</p>
            )}
          </section>
        </div>
      )}
    </section>
  )
}
