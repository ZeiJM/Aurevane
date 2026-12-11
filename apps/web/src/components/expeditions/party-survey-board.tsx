'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PartySurvey, PartySurveyAction } from '@/server/expeditions/party-survey-service'

import styles from './party-survey-board.module.css'

export function PartySurveyBoard({ initialSurvey }: { initialSurvey: PartySurvey | null }) {
  const [survey, setSurvey] = useState(initialSurvey)
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const request = useRef<AbortController | null>(null)

  const send = useCallback(async (command: PartySurveyAction) => {
    if (command.action === 'view' && request.current) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    if (command.action !== 'view') {
      setPending(true)
      setNotice('')
    }
    try {
      const response = await fetch('/api/expeditions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(command),
        signal: controller.signal,
      })
      const payload = (await response.json()) as {
        survey?: PartySurvey | null
        error?: { message: string }
      }
      if (controller.signal.aborted) return
      if (!response.ok || payload.survey === undefined)
        throw new Error(payload.error?.message ?? 'The survey could not be updated.')
      setSurvey(payload.survey)
    } catch (error) {
      if (!controller.signal.aborted)
        setNotice(error instanceof Error ? error.message : 'The survey could not be updated.')
    } finally {
      if (request.current === controller) {
        request.current = null
        if (command.action !== 'view') setPending(false)
      }
    }
  }, [])

  const active = survey?.status === 'active'
  useEffect(() => {
    const timer = window.setInterval(() => void send({ action: 'view' }), 5000)
    return () => window.clearInterval(timer)
  }, [send])

  useEffect(() => () => request.current?.abort(), [])

  const checkpoint = active ? survey.checkpoints[survey.checkpoint] : null
  const checkedIn = survey?.members.some((member) => member.self && member.arrived)

  return (
    <section className={styles.page} aria-labelledby="party-survey-title">
      <header className={styles.header}>
        <Link href="/game/activities">← Activities</Link>
        <h1 id="party-survey-title">Eastern Watch Survey</h1>
        <p>
          Check in at each waymark with your party. Every member needs to reach the current point
          before your survey can advance.
        </p>
      </header>
      <section className={styles.panel} aria-label="Survey progress">
        {survey ? (
          <>
            <h2>
              {survey.status === 'completed'
                ? 'Survey recorded'
                : survey.status === 'active'
                  ? 'Survey in progress'
                  : survey.status === 'expired'
                    ? 'Survey expired'
                    : 'Survey abandoned'}
            </h2>
            <ol className={styles.route}>
              {survey.checkpoints.map((point, index) => (
                <li
                  key={point.label}
                  aria-current={active && index === survey.checkpoint ? 'step' : undefined}
                >
                  {point.label}
                  {index < survey.checkpoint || survey.status === 'completed' ? ' ✓' : ''}
                </li>
              ))}
            </ol>
            {active && checkpoint ? (
              <>
                <p>
                  Verdant Expanse · local tile {checkpoint.x}, {checkpoint.y}
                </p>
                <p>
                  Deadline{' '}
                  <time dateTime={survey.expiresAt}>
                    {new Date(survey.expiresAt).toISOString().slice(11, 16)} UTC
                  </time>
                </p>
                <ul>
                  {survey.members.map((member) => (
                    <li key={member.name}>
                      {member.name} · {member.arrived ? 'Checked in' : 'Travelling'}
                    </li>
                  ))}
                </ul>
                <div className={styles.actions}>
                  <Link className="av-action" href="/game/world">
                    Open World
                  </Link>
                  <button
                    className="av-action"
                    type="button"
                    disabled={pending || checkedIn}
                    onClick={() =>
                      void send({
                        action: 'check-in',
                        surveyId: survey.id,
                        checkpoint: survey.checkpoint,
                      })
                    }
                  >
                    Check in
                  </button>
                  {survey.leader ? (
                    <button
                      className="av-action"
                      type="button"
                      disabled={pending}
                      onClick={() => void send({ action: 'abandon', surveyId: survey.id })}
                    >
                      Abandon survey
                    </button>
                  ) : null}
                </div>
              </>
            ) : null}
          </>
        ) : (
          <h2>Prepare your party</h2>
        )}
        {!active ? (
          <>
            <p>
              Complete a ready check with two or three party members. The leader can then start a
              45-minute survey.
            </p>
            <div className={styles.actions}>
              <Link className="av-action" href="/game/party">
                Open Party
              </Link>
              <button
                className="av-action"
                type="button"
                disabled={pending}
                onClick={() => void send({ action: 'start' })}
              >
                Start survey
              </button>
            </div>
          </>
        ) : null}
        {notice ? <p role="alert">{notice}</p> : null}
      </section>
    </section>
  )
}
