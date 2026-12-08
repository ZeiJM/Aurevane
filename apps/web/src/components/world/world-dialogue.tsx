'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { NpcDialoguePage } from '@aurevane/validation/combat/npc-design'
import { appearanceManifestFromImageUrl } from '@/appearance/appearance-manifest'
import { FERRY_CONVERSATION_ID } from '@/world/ferry'
import type { WorldInteraction, WorldInteractionActionId, WorldObjective } from '@/world/types'
import styles from './world-dialogue.module.css'

const MAX_HISTORY = 12
const progressLabel: Record<WorldInteraction['progress'], string> = {
  available: 'Available',
  active: 'In progress',
  ready: 'Ready',
  completed: 'Completed',
}

export function dialogueSpeakerId(topic: WorldInteraction) {
  return topic.speakerId ?? topic.id
}

export type NarrativeReply = (
  topic: WorldInteraction,
  path: readonly number[],
) => Promise<NpcDialoguePage | null>

export function WorldDialogue({
  opener,
  initialTopic,
  topics,
  objectives,
  interruption,
  error,
  busy: commandBusy,
  onReply,
  onNarrativeReply,
  onClose,
  extraResponses,
  showHistory = true,
}: {
  opener: HTMLElement
  initialTopic: WorldInteraction
  topics: WorldInteraction[]
  objectives: WorldObjective[]
  interruption: string | null
  error: string
  busy: boolean
  onReply: (id: string, actionId: WorldInteractionActionId) => Promise<boolean>
  onNarrativeReply?: NarrativeReply
  onClose: () => void
  extraResponses?: ReactNode
  showHistory?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const close = useRef<HTMLButtonElement>(null)
  const primaryReply = useRef<HTMLButtonElement>(null)
  const cancelReply = useRef<HTMLButtonElement>(null)
  const responding = useRef(false)
  const [topicId, setTopicId] = useState<string | null>(initialTopic.id)
  const [confirmingTopic, setConfirmingTopic] = useState<string | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [loreTopic, setLoreTopic] = useState<string | null>(null)
  const [history, setHistory] = useState<{ speaker: string; body: string }[]>([])
  const [failedPortraits, setFailedPortraits] = useState(() => new Set<string>())
  const [ended, setEnded] = useState<string | null>(null)
  const [narrative, setNarrative] = useState<{
    topicId: string
    revision: number
    path: readonly number[]
    page: NpcDialoguePage
  } | null>(null)
  const [narrativeBusy, setNarrativeBusy] = useState(false)
  const [narrativeError, setNarrativeError] = useState('')
  const busy = commandBusy || narrativeBusy
  const topic = topics.find((entry) => entry.id === topicId)
  const currentNarrative =
    narrative && narrative.topicId === topic?.id && narrative.revision === topic.narrative?.revision
      ? narrative
      : null
  const choices = currentNarrative?.page.replies ?? topic?.narrative?.replies
  const speech = currentNarrative?.page.body ?? topic?.body ?? ''
  const confirmation = topic && topic.id === confirmingTopic ? topic.confirmation : undefined
  const confirmationOpen = Boolean(confirmation)
  const speaker = topic ?? topics[0] ?? initialTopic
  const neutralPortrait = speaker.portraitUrl
  const expression = currentNarrative ? currentNarrative.page.expression : speaker.expression
  const expressionPortrait =
    appearanceManifestFromImageUrl(neutralPortrait)?.portraits[expression ?? 'neutral']
  const portrait = [expressionPortrait, neutralPortrait].find(
    (asset) => asset && !failedPortraits.has(asset),
  )
  const objective = objectives.find((entry) => entry.id === topic?.objectiveId)
  const originalNarrative = initialTopic.narrative
  const narrativeWithdrawn =
    originalNarrative &&
    !topics.some(
      (candidate) =>
        candidate.id === initialTopic.id &&
        candidate.narrative?.revision === originalNarrative.revision,
    )
  const interrupted =
    interruption ??
    (!topics.length
      ? 'This speaker is no longer within reach.'
      : narrativeWithdrawn
        ? 'This conversation changed. Speak to them again.'
        : null)
  if (interrupted && !ended) setEnded(interrupted)
  const showReplies = !ended && !historyOpen && !confirmation
  const routeChoice =
    topic?.actionId === 'choose-restoration' &&
    topic.alternative?.actionId === 'choose-restoration-trial'

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    element.showModal()
    close.current?.focus({ preventScroll: true })
    return () => {
      element.close()
      if (opener.isConnected) opener.focus({ preventScroll: true })
    }
  }, [opener])

  useEffect(() => {
    if (busy) dialog.current?.focus({ preventScroll: true })
  }, [busy])

  useEffect(() => {
    if (confirmationOpen) cancelReply.current?.focus({ preventScroll: true })
  }, [confirmationOpen])

  const cancelConfirmation = () => {
    setConfirmingTopic(null)
    requestAnimationFrame(() => primaryReply.current?.focus({ preventScroll: true }))
  }

  const recordReply = (speaker: string, body: string, label: string) => {
    setHistory((entries) =>
      [...entries, { speaker, body }, { speaker: 'You', body: label }].slice(-MAX_HISTORY),
    )
  }

  const chooseNarrative = async (choice: number, label: string) => {
    if (!topic?.narrative || !onNarrativeReply || busy || ended || responding.current) return
    responding.current = true
    setNarrativeBusy(true)
    setNarrativeError('')
    const path = [...(currentNarrative?.path ?? []), choice]
    try {
      const page = await onNarrativeReply(topic, path)
      if (!page) {
        setNarrativeError('That reply is no longer available.')
        return
      }
      setNarrative({ topicId: topic.id, revision: topic.narrative.revision, path, page })
      recordReply(topic.speaker, speech, label)
    } catch (failure) {
      setNarrativeError(failure instanceof Error ? failure.message : 'The speaker could not reply.')
    } finally {
      responding.current = false
      setNarrativeBusy(false)
      requestAnimationFrame(() => close.current?.focus({ preventScroll: true }))
    }
  }

  const reply = async (actionId: WorldInteractionActionId, label: string) => {
    if (!topic || busy || responding.current) return
    responding.current = true
    setConfirmingTopic(null)
    try {
      if (await onReply(topic.id, actionId)) {
        setLoreTopic(null)
        if (actionId === 'travel-realm' || actionId === 'leave-realm') onClose()
        recordReply(topic.speaker, topic.body, label)
      }
    } finally {
      responding.current = false
      close.current?.focus({ preventScroll: true })
    }
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialogue}
      data-world-dialogue
      data-world-ferry-dialogue={
        dialogueSpeakerId(initialTopic) === FERRY_CONVERSATION_ID || undefined
      }
      aria-labelledby="world-dialogue-speaker"
      aria-busy={busy || undefined}
      onCancel={(event) => {
        event.preventDefault()
        if (busy || responding.current) return
        if (confirmation && !ended) cancelConfirmation()
        else onClose()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return
        const controls = Array.from(
          event.currentTarget.querySelectorAll<HTMLElement>(
            'button:not(:disabled), summary, [tabindex="0"]',
          ),
        ).filter((control) => control.getClientRects().length > 0)
        const first = controls[0]
        const last = controls.at(-1)
        const focused = document.activeElement
        if (!first || !last) {
          event.preventDefault()
        } else if (
          !controls.includes(focused as HTMLElement) ||
          (event.shiftKey ? focused === first : focused === last)
        ) {
          event.preventDefault()
          const target = event.shiftKey ? last : first
          target.focus()
        }
      }}
    >
      <div className={styles.portrait} aria-hidden="true">
        {portrait ? (
          // A published NPC may use a registered asset or an approved external portrait.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={portrait}
            src={portrait}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setFailedPortraits((failed) => new Set([...failed, portrait]))}
          />
        ) : (
          <svg viewBox="0 0 40 48" fill="none">
            <path d="M20 3 35 9v13c0 10-6 17-15 23C11 39 5 32 5 22V9L20 3Z" />
            <path d="m20 12 8 10-8 10-8-10 8-10Z" />
          </svg>
        )}
      </div>
      <header className={styles.header}>
        <div>
          <h2 id="world-dialogue-speaker">{speaker.speaker}</h2>
        </div>
        <button
          ref={close}
          type="button"
          aria-label="End conversation"
          onClick={onClose}
          disabled={busy}
        >
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div className={styles.reading} role="region" aria-label="Dialogue content" tabIndex={0}>
        {ended ? (
          <p className={styles.speech} role="status">
            {ended}
          </p>
        ) : confirmation ? (
          <p className={styles.speech} id="world-dialogue-confirmation" aria-live="polite">
            {confirmation.prompt}
          </p>
        ) : historyOpen ? (
          <section aria-label="Conversation history" className={styles.context}>
            {history.length ? (
              <ol className={styles.history}>
                {history.map((entry, index) => (
                  <li key={index}>
                    <strong>{entry.speaker}</strong> {entry.body}
                  </li>
                ))}
              </ol>
            ) : topic?.lastReply ? (
              <p>
                <strong>Your last reply:</strong> {topic.lastReply}
              </p>
            ) : (
              <p>No replies sent in this conversation.</p>
            )}
          </section>
        ) : topic ? (
          <>
            <p className={styles.speech} aria-live="polite">
              {loreTopic === topic.id ? topic.lore : speech}
            </p>
            {objective ? (
              <section className={styles.context} aria-label="Quest details">
                <div>
                  <h3>{topic.title}</h3>
                  <span>{progressLabel[topic.progress]}</span>
                </div>
                <p>{objective.description}</p>
              </section>
            ) : null}
          </>
        ) : (
          <section aria-label="Conversation topics" className={styles.topics}>
            {topics.map((entry) => (
              <button
                type="button"
                key={entry.id}
                onClick={() => {
                  setTopicId(entry.id)
                  close.current?.focus({ preventScroll: true })
                }}
              >
                {entry.title}
              </button>
            ))}
          </section>
        )}
        {error || narrativeError ? (
          <p className={styles.error} role="alert">
            {error || narrativeError}
          </p>
        ) : null}
      </div>
      <footer className={styles.responses}>
        {!ended && confirmation && topic?.actionId && topic.actionLabel ? (
          <>
            <button
              type="button"
              className={styles.primary}
              aria-describedby="world-dialogue-confirmation"
              onClick={() => void reply(topic.actionId!, topic.actionLabel!)}
              disabled={busy}
            >
              {confirmation.label}
            </button>
            <button
              ref={cancelReply}
              type="button"
              aria-describedby="world-dialogue-confirmation"
              onClick={cancelConfirmation}
              disabled={busy}
            >
              {confirmation.cancelLabel}
            </button>
          </>
        ) : null}
        {showReplies && onNarrativeReply && choices?.length ? (
          <div className={styles.branchReplies} role="group" aria-label="Choose a reply">
            {choices.map((label, choice) => (
              <button
                key={choice}
                type="button"
                disabled={busy}
                onClick={() => void chooseNarrative(choice, label)}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
        {showReplies ? extraResponses : null}
        {showReplies && routeChoice && topic?.actionLabel && topic.alternative ? (
          <div className={styles.branchReplies} role="group" aria-label="Choose a route">
            <button
              ref={primaryReply}
              type="button"
              disabled={busy}
              onClick={() => void reply('choose-restoration', topic.actionLabel!)}
            >
              {topic.actionLabel}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void reply('choose-restoration-trial', topic.alternative!.label)}
            >
              {topic.alternative.label}
            </button>
          </div>
        ) : null}
        {showReplies && !routeChoice && topic?.actionId && topic.actionLabel ? (
          <button
            ref={primaryReply}
            type="button"
            className={styles.primary}
            onClick={() =>
              topic.confirmation
                ? setConfirmingTopic(topic.id)
                : void reply(topic.actionId!, topic.actionLabel!)
            }
            disabled={busy}
          >
            {busy ? 'Sending reply…' : topic.actionLabel}
          </button>
        ) : null}
        {showReplies && !routeChoice && topic?.alternative ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const alternative = topic.alternative!
              void reply(alternative.actionId, alternative.label)
            }}
          >
            {topic.alternative.label}
          </button>
        ) : null}
        {showReplies && topic?.lore ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setLoreTopic(loreTopic === topic.id ? null : topic.id)}
          >
            {loreTopic === topic.id ? 'Back to the quest' : 'About the sealed realm'}
          </button>
        ) : null}
        {showReplies && topic?.declineLabel ? (
          <button type="button" disabled={busy} onClick={onClose}>
            {topic.declineLabel}
          </button>
        ) : null}
        {showReplies && topic && topics.length > 1 ? (
          <button
            type="button"
            onClick={() => {
              setTopicId(null)
              close.current?.focus({ preventScroll: true })
            }}
            disabled={busy}
          >
            Topics
          </button>
        ) : null}
        {showHistory && (!confirmation || ended) ? (
          <button
            type="button"
            onClick={() => setHistoryOpen(!historyOpen)}
            disabled={busy || Boolean(ended)}
          >
            {historyOpen ? 'Back to conversation' : 'History'}
          </button>
        ) : null}
      </footer>
    </dialog>
  )
}
