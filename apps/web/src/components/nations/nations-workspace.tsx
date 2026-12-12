'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import type { NationCampaign, NationChoice, NationIntroduction, NationsView } from './nations-view'
import styles from './nations.module.css'

function Introduction({ nation }: { nation: NationIntroduction }) {
  return (
    <dl className={styles.facts}>
      <dt>Values</dt>
      <dd>{nation.values}</dd>
      <dt>Obligations</dt>
      <dd>{nation.obligations}</dd>
      <dt>Representative</dt>
      <dd>{nation.representative}</dd>
      <dt>Meeting place</dt>
      <dd>
        <Link href={`/game/world?destination=${encodeURIComponent(nation.sectorId)}`}>
          {nation.place}
        </Link>
      </dd>
    </dl>
  )
}

const endTime = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'UTC',
})

function Campaign({
  campaign,
  allegiance,
}: {
  campaign: NationCampaign
  allegiance: NationIntroduction | null
}) {
  const accountNation = campaign.entries.find(
    (entry) => entry.nationId === campaign.accountNationId,
  )
  const eligibleNation = campaign.entries.find((entry) => entry.nationId === allegiance?.id)
  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <h3>{campaign.title}</h3>
        <span>
          {campaign.status === 'open' ? 'Open' : campaign.status === 'paused' ? 'Paused' : 'Closed'}
        </span>
      </header>
      {campaign.status !== 'closed' ? (
        <p>
          Scheduled end{' '}
          <time dateTime={campaign.endsAt}>{endTime.format(new Date(campaign.endsAt))} UTC</time>
        </p>
      ) : null}
      {campaign.status === 'open' ? (
        <>
          {campaign.arrivals || campaign.victories ? (
            <p>
              {campaign.arrivals && campaign.victories
                ? 'Reach an event objective or win its World NPC battle.'
                : campaign.arrivals
                  ? 'Reach a marked event objective.'
                  : 'Win the event’s World NPC battle.'}{' '}
              <Link href="/game/world">Open World</Link>
            </p>
          ) : (
            <p>Check World for the next eligible event objective.</p>
          )}
          {accountNation ? (
            <p>
              This account represents {accountNation.name} in this campaign.
              {campaign.creditedToday ? ' Today’s contribution is recorded.' : ''}
              {allegiance && allegiance.id !== accountNation.nationId
                ? ' This character’s pledge belongs to a different nation.'
                : ''}
            </p>
          ) : eligibleNation ? (
            <p>Your first contribution will represent {eligibleNation.name}.</p>
          ) : (
            <p>
              World objectives are open to you. A pledge to a participating nation makes them count
              toward its campaign goal.
            </p>
          )}
        </>
      ) : null}
      <ul className={styles.scoreList}>
        {campaign.entries.map((entry) => (
          <li key={entry.nationId}>
            <span>{entry.name}</span>
            <progress
              aria-label={`${entry.name} campaign progress`}
              value={Math.min(campaign.goal, entry.contributions)}
              max={campaign.goal}
            />
            <span>
              {entry.contributions} / {campaign.goal}
            </span>
          </li>
        ))}
      </ul>
    </article>
  )
}

export function NationsWorkspace({
  characterId,
  characterName,
  initialView,
}: {
  characterId: string
  characterName: string
  initialView: NationsView
}) {
  const router = useRouter()
  const [savedView, setSavedView] = useState<NationsView | null>(null)
  const [review, setReview] = useState<NationChoice | null>(null)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const view = savedView ?? initialView

  async function commit(choice: NationChoice) {
    setPending(true)
    setMessage('')
    setError('')
    try {
      const response = await fetch('/api/nations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, expectedVersion: view.version, ...choice }),
      })
      if (!response.ok) {
        const problem = await response.json().catch(() => null)
        if (response.status === 409) {
          setReview(null)
          setSavedView(null)
          router.refresh()
        }
        setError(problem?.error?.message ?? 'The choice could not be saved. Try again.')
        return
      }
      const result: NationsView = await response.json()
      setSavedView(result)
      setReview(null)
      setMessage(
        choice.action === 'pledge' && result.allegiance
          ? `Your pledge to ${result.allegiance.name} is recorded.`
          : choice.action === 'leave'
            ? 'Your allegiance has ended.'
            : 'Your decision has been deferred.',
      )
    } catch {
      setError('The choice could not be saved. Refresh Nations to check your allegiance.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className={styles.workspace} aria-labelledby="nations-heading">
      <header className={styles.heading}>
        <h1 id="nations-heading">Nations</h1>
        <p>Read each nation’s values and obligations before making a pledge for {characterName}.</p>
      </header>
      <section className={styles.allegiance} aria-labelledby="nation-allegiance">
        <div>
          <h2 id="nation-allegiance">Your allegiance</h2>
          <p>
            {view.allegiance
              ? view.allegiance.name
              : view.status === 'deferred'
                ? 'Decision deferred'
                : 'Unaffiliated'}
          </p>
        </div>
        {view.allegiance ? (
          review?.action === 'leave' ? (
            <div className={styles.actions}>
              <p>Your campaign contributions will stay with their original nation.</p>
              <button
                type="button"
                disabled={pending}
                onClick={() => void commit({ action: 'leave' })}
              >
                Confirm leaving
              </button>
              <button type="button" disabled={pending} onClick={() => setReview(null)}>
                Keep allegiance
              </button>
            </div>
          ) : (
            <button type="button" disabled={pending} onClick={() => setReview({ action: 'leave' })}>
              Leave allegiance
            </button>
          )
        ) : view.status === 'undecided' ? (
          <button type="button" disabled={pending} onClick={() => void commit({ action: 'defer' })}>
            Decide later
          </button>
        ) : null}
        {view.allegiance ? <Introduction nation={view.allegiance} /> : null}
      </section>
      {message ? (
        <p className={styles.notice} role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className={styles.notice} role="alert">
          {error}
        </p>
      ) : null}
      <section aria-labelledby="nation-introductions">
        <h2 id="nation-introductions">Introductions</h2>
        {view.nations.length === 0 ? <p>No nation introductions have been published yet.</p> : null}
        <div className={styles.cards}>
          {view.nations.map((nation) => {
            const reviewing = review?.action === 'pledge' && review.nationId === nation.id
            const pledged = nation.id === view.allegiance?.id
            return (
              <article className={styles.card} key={nation.id}>
                <header className={styles.cardHeader}>
                  <h3>{nation.name}</h3>
                  {pledged ? (
                    <span>Your nation</span>
                  ) : !nation.acceptingPledges ? (
                    <span>Pledges closed</span>
                  ) : null}
                </header>
                <Introduction nation={nation} />
                {!view.allegiance && nation.acceptingPledges ? (
                  reviewing ? (
                    <div className={styles.actions}>
                      <p>
                        Campaigns credit eligible activity to your pledged nation. Your build and
                        access to competitive rewards are independent of allegiance.
                      </p>
                      <button type="button" disabled={pending} onClick={() => void commit(review)}>
                        Confirm pledge
                      </button>
                      <button type="button" disabled={pending} onClick={() => setReview(null)}>
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() =>
                        setReview({
                          action: 'pledge',
                          nationId: nation.id,
                          nationVersion: nation.version,
                        })
                      }
                    >
                      Review pledge to {nation.name}
                    </button>
                  )
                ) : null}
              </article>
            )
          })}
        </div>
      </section>
      <section aria-labelledby="nation-campaigns">
        <header className={styles.sectionHeader}>
          <h2 id="nation-campaigns">Campaigns</h2>
          {view.campaigns.length > 0 ? (
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setSavedView(null)
                router.refresh()
              }}
            >
              Refresh progress
            </button>
          ) : null}
        </header>
        {view.campaigns.length ? (
          <>
            <p>
              Each account can contribute once per UTC day in a campaign. World Event progress may
              take a moment to appear.
            </p>
            <div className={styles.cards}>
              {view.campaigns.map((campaign) => (
                <Campaign key={campaign.id} campaign={campaign} allegiance={view.allegiance} />
              ))}
            </div>
          </>
        ) : (
          <p>No nation campaigns have opened yet.</p>
        )}
      </section>
    </section>
  )
}
