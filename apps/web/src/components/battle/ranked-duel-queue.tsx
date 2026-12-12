'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { RankedDuelAction, RankedDuelView } from '@/server/battle/ranked-duel-service'

import styles from './ranked-duel-queue.module.css'
import { RankedDuelStandings } from './ranked-duel-standings'

const statusText = {
  idle: 'Elimination against one other player. Gear bonuses are tempered and turns last 45 seconds.',
  busy: 'Finish your current battle, spectating session, or match offer before joining.',
  queued: 'Looking for an opponent. Keep Arena Queue open to stay in the queue.',
  offered: 'Opponent found. Accept within 30 seconds.',
  accepted: 'Waiting for your opponent to accept.',
  ready: 'Both players are ready. Enter the battle before the offer expires.',
  battle: 'Opening your ranked duel…',
} satisfies Record<RankedDuelView['state'], string>

export function RankedDuelQueue() {
  const { push } = useRouter()
  const [view, setView] = useState<RankedDuelView | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null)
  const inFlight = useRef<AbortController | null>(null)

  const send = useCallback(
    async (action: RankedDuelAction, offerId: string | null = null) => {
      if (action === 'status' && inFlight.current) return
      inFlight.current?.abort()
      const controller = new AbortController()
      inFlight.current = controller
      if (action !== 'status') {
        setError(null)
        setPending(true)
      }
      try {
        const response = await fetch('/api/pvp/ranked', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ action, offerId }),
        })
        const result = (await response.json().catch(() => null)) as {
          queue?: RankedDuelView
          error?: { message?: string }
        } | null
        if (controller.signal.aborted) return
        if (!response.ok || !result?.queue) {
          throw new Error(result?.error?.message ?? 'The arena queue is temporarily unavailable.')
        }
        const queue = result.queue
        setView(queue)
        if (action === 'status') setError(null)
        if (queue.state === 'battle' && queue.battleSessionId) {
          push(`/game/battle/${encodeURIComponent(queue.battleSessionId)}`)
        }
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : 'Could not reach the arena queue.')
        }
      } finally {
        if (inFlight.current === controller) {
          inFlight.current = null
          if (action !== 'status') setPending(false)
        }
      }
    },
    [push],
  )

  useEffect(() => {
    const initialRead = window.setTimeout(() => void send('status'), 0)
    return () => {
      window.clearTimeout(initialRead)
      inFlight.current?.abort()
      inFlight.current = null
    }
  }, [send])

  const state = view?.state
  const offerId = view?.offerId ?? null
  const poll =
    state !== undefined && ['busy', 'queued', 'offered', 'accepted', 'ready'].includes(state)

  useEffect(() => {
    if (!poll) return
    const timer = window.setInterval(() => void send('status'), 2800)
    return () => window.clearInterval(timer)
  }, [poll, send])

  const offerExpiresAt = view?.offerExpiresAt
  useEffect(() => {
    if (!offerExpiresAt) return
    const deadline = Date.parse(offerExpiresAt)
    function readRemaining() {
      setSecondsLeft(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)))
    }
    const frame = window.requestAnimationFrame(readRemaining)
    const timer = window.setInterval(readRemaining, 1000)
    return () => {
      window.cancelAnimationFrame(frame)
      window.clearInterval(timer)
    }
  }, [offerExpiresAt])

  return (
    <section className="av-matchmaking" aria-labelledby="matchmaking-title">
      <h2 id="matchmaking-title">Ranked 1v1</h2>
      {view ? (
        <dl className={styles.record}>
          <div>
            <dt>Match rating</dt>
            <dd>{view.rating}</dd>
          </div>
          <div>
            <dt>Wins</dt>
            <dd>{view.wins}</dd>
          </div>
          <div>
            <dt>Losses</dt>
            <dd>{view.losses}</dd>
          </div>
          <div>
            <dt>Draws</dt>
            <dd>{view.draws}</dd>
          </div>
        </dl>
      ) : null}
      <p role="status">
        {state ? statusText[state] : error ? 'Queue status is unavailable.' : 'Loading queue…'}
      </p>
      {offerExpiresAt && secondsLeft !== null ? <p>{secondsLeft}s remaining</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      <div className={styles.actions}>
        {state === 'idle' ? (
          <button
            type="button"
            className="av-action"
            disabled={pending}
            onClick={() => void send('join')}
          >
            Join queue
          </button>
        ) : null}
        {state === 'queued' ? (
          <button
            type="button"
            className="av-action"
            disabled={pending}
            onClick={() => void send('leave')}
          >
            Leave queue
          </button>
        ) : null}
        {state === 'offered' || state === 'accepted' || state === 'ready' ? (
          <>
            {state === 'offered' || state === 'ready' ? (
              <button
                type="button"
                className="av-action"
                disabled={pending}
                onClick={() => void send(state === 'ready' ? 'launch' : 'accept', offerId)}
              >
                {state === 'ready' ? 'Enter battle' : 'Accept match'}
              </button>
            ) : null}
            <button
              type="button"
              className="av-action"
              disabled={pending}
              onClick={() => void send('decline', offerId)}
            >
              Decline match
            </button>
          </>
        ) : null}
        {!state && error ? (
          <button type="button" className="av-action" onClick={() => void send('status')}>
            Retry
          </button>
        ) : null}
      </div>
      {state === 'idle' ? <RankedDuelStandings /> : null}
    </section>
  )
}
