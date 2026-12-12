import Link from 'next/link'
import { Suspense } from 'react'
import styles from './page.module.css'
import { isAurevaneError } from '@aurevane/game-core/errors'
import {
  loadPracticeStatus,
  isPassiveTrainingActive,
} from '@/server/wayfarers-practice/wayfarers-practice-service'
import { createSupabaseWayfarersPracticeRepository } from '@/server/wayfarers-practice/supabase-wayfarers-practice-repository'
import { availableSupernaturalChoiceTransitions } from '@aurevane/game-core/character/supernatural-content'
import { CharacterSupernaturalPath } from '@/components/character/character-supernatural-path'
import { newsArticles } from '@/content/public-information'
import { requireRoamingCharacter } from '@/server/character/require-roaming-character'
import { findAuthoredSupernaturalStoryState } from '@/server/character/supernatural-story-state-service'
import { createSupabaseSupernaturalStoryStateRepository } from '@/server/character/supabase-supernatural-story-state-repository'

export const dynamic = 'force-dynamic'
export default async function HavenPage() {
  const { actor, character } = await requireRoamingCharacter()
  const state = await findAuthoredSupernaturalStoryState(
    actor.userId,
    character.id,
    createSupabaseSupernaturalStoryStateRepository(),
  ).catch((error) => {
    if (isAurevaneError(error) && error.code === 'PERSISTENCE_UNAVAILABLE') return null
    throw error
  })
  const choices = state
    ? availableSupernaturalChoiceTransitions(state).flatMap((transition) =>
        transition.result.path === 'ascended' || transition.result.path === 'severed'
          ? [
              {
                transitionId: transition.id,
                transitionContentVersion: transition.contentVersion,
                path: transition.result.path,
              },
            ]
          : [],
      )
    : []
  return (
    <div className={styles.haven} data-composition="expedition">
      <header className={styles.scene} data-haven-scene>
        <div className={styles.heading}>
          <h1>Welcome home, {character.name}.</h1>
          <p>A longer road awaits.</p>
          <div className={styles.departureActions}>
            <Link className={`av-action ${styles.depart}`} href="/game/world">
              Continue your journey <span aria-hidden="true">→</span>
            </Link>
            <Link className={`av-action ${styles.depart}`} href="/game/activities">
              Activities <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </header>
      <div className={styles.workspace} data-haven-briefing>
        <aside className={`${styles.panel} ${styles.path}`} aria-label="Current Path">
          <span className="av-eyebrow">Current Path</span>
          <CharacterSupernaturalPath state={state} choices={choices} />
        </aside>
        <section className={`${styles.panel} ${styles.training}`}>
          <span className="av-eyebrow">Your practice</span>
          <Suspense fallback={<p>Reading your training status…</p>}>
            <HavenTraining userId={actor.userId} characterId={character.id} />
          </Suspense>
        </section>
        <section className={`${styles.panel} ${styles.news}`}>
          <span className="av-eyebrow">From the chronicle</span>
          <h2>Latest news</h2>
          {newsArticles.length ? (
            newsArticles.slice(0, 3).map((article) => (
              <Link key={article.id} href={`/news/${article.slug}`}>
                {article.title}
              </Link>
            ))
          ) : (
            <p>The chronicle is quiet. Updates will appear here when published.</p>
          )}
          <Link href="/news">Read the chronicle →</Link>
        </section>
        <section className={`${styles.panel} ${styles.rewards}`} aria-label="Daily rewards">
          <h2>Daily Rewards</h2>
          <span aria-hidden="true">◇</span>
          <strong>Coming Soon</strong>
          <p>Daily rewards will be available in a future update.</p>
        </section>
      </div>
    </div>
  )
}

async function HavenTraining({ userId, characterId }: { userId: string; characterId: string }) {
  const status = await loadPracticeStatus(
    { userId },
    characterId,
    createSupabaseWayfarersPracticeRepository(),
  ).catch((error) => {
    if (!isAurevaneError(error) || error.code !== 'PERSISTENCE_UNAVAILABLE') throw error
    return null
  })
  if (!status)
    return (
      <>
        <h2>Passive Training</h2>
        <p>Training status is temporarily unavailable.</p>
        <Link href="/game/training">Open training →</Link>
      </>
    )
  const active = isPassiveTrainingActive(status)
  return (
    <>
      <h2>{active ? 'Practice is underway.' : 'Prepare for the road.'}</h2>
      <p>
        {status.plannedWindow
          ? `Your ${status.plannedWindow} practice plan is set.`
          : 'Choose a practice plan before your next rest.'}
      </p>
      <Link href="/game/training">Review Passive Training →</Link>
    </>
  )
}
