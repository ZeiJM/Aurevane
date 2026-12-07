'use client'

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'

import type { BattleLogView } from '@/server/battle/battle-log-service'
import type { BattleSessionView } from '@/server/battle/battle-session-service'

import { readBattleLog } from './battle-log-reader'

import { BattleLogFeed } from './battle-log-feed'
import { useDesktopBattleLayout } from './battle-responsive-layout'
import { useBattleSessionUiBoolean } from './battle-session-ui-state'
import styles from './battle-utility-windows.module.css'

interface BattleUtilityWindowsProps {
  battleSessionId: string
  initialBattleVersion: number
  playerName: string
}

interface LocalChatMessage {
  id: string
  author: string
  text: string
}

interface EmojiPreferencesBody {
  emojis?: string[]
}

const MAX_RECENT_EMOJIS = 10
const VIEWPORT_MARGIN = 4
const MIN_WINDOW_WIDTH = 256
const MIN_WINDOW_HEIGHT = 160
const DESKTOP_QUERY = '(min-width: 821px)'

function logTrigger(): HTMLButtonElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLButtonElement>('header button')).find((button) =>
      button.textContent?.includes('Combat Log'),
    ) ?? null
  )
}

function chatTrigger(): HTMLButtonElement | null {
  return (
    Array.from(document.querySelectorAll<HTMLButtonElement>('footer button')).find((button) =>
      /^Chat\b/i.test(button.textContent?.trim() ?? ''),
    ) ?? null
  )
}

function extractEmojis(text: string): string[] {
  return (
    text.match(
      /\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*/gu,
    ) ?? []
  )
}

function mergeRecentEmojis(current: readonly string[], used: readonly string[]): string[] {
  const result = [...current]
  for (const emoji of used) {
    const existing = result.indexOf(emoji)
    if (existing >= 0) result.splice(existing, 1)
    result.unshift(emoji)
  }
  return result.slice(0, MAX_RECENT_EMOJIS)
}

function lockWindowToCurrentRect(panel: HTMLElement) {
  const rect = panel.getBoundingClientRect()
  panel.style.left = `${rect.left}px`
  panel.style.top = `${rect.top}px`
  panel.style.width = `${rect.width}px`
  panel.style.height = `${rect.height}px`
  panel.style.right = 'auto'
  panel.style.bottom = 'auto'
  return rect
}

function UtilityWindow({
  title,
  meta,
  side,
  onClose,
  testId,
  desktopClickAway = false,
  hideDesktopClose = false,
  children,
}: {
  title: string
  meta: string
  side: 'left' | 'right'
  onClose: () => void
  testId?: string
  desktopClickAway?: boolean
  hideDesktopClose?: boolean
  children: ReactNode
}) {
  const windowRef = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!desktopClickAway || !window.matchMedia(DESKTOP_QUERY).matches) return

    function closeOutside(event: PointerEvent) {
      if (!(event.target instanceof Node)) return
      if (windowRef.current?.contains(event.target)) return
      if (side === 'left' && chatTrigger()?.contains(event.target)) return
      onClose()
    }

    document.addEventListener('pointerdown', closeOutside, true)
    return () => document.removeEventListener('pointerdown', closeOutside, true)
  }, [desktopClickAway, onClose, side])

  function beginDrag(event: ReactPointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    if ((event.target as Element | null)?.closest('button, input, textarea, select, a')) return
    const panel = windowRef.current
    if (!panel) return
    const panelElement = panel

    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const rect = lockWindowToCurrentRect(panelElement)
    const startX = event.clientX
    const startY = event.clientY

    function move(moveEvent: PointerEvent) {
      const left = Math.max(
        VIEWPORT_MARGIN,
        Math.min(
          window.innerWidth - rect.width - VIEWPORT_MARGIN,
          rect.left + moveEvent.clientX - startX,
        ),
      )
      const top = Math.max(
        VIEWPORT_MARGIN,
        Math.min(
          window.innerHeight - rect.height - VIEWPORT_MARGIN,
          rect.top + moveEvent.clientY - startY,
        ),
      )
      panelElement.style.left = `${left}px`
      panelElement.style.top = `${top}px`
    }

    function finish() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }

  function beginResize(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return
    const panel = windowRef.current
    if (!panel) return
    const panelElement = panel

    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const rect = lockWindowToCurrentRect(panelElement)
    const startX = event.clientX
    const startY = event.clientY

    function move(moveEvent: PointerEvent) {
      const maxWidth = Math.max(MIN_WINDOW_WIDTH, window.innerWidth - rect.left - VIEWPORT_MARGIN)
      const maxHeight = Math.max(MIN_WINDOW_HEIGHT, window.innerHeight - rect.top - VIEWPORT_MARGIN)
      const width = Math.max(
        MIN_WINDOW_WIDTH,
        Math.min(maxWidth, rect.width + moveEvent.clientX - startX),
      )
      const height = Math.max(
        MIN_WINDOW_HEIGHT,
        Math.min(maxHeight, rect.height + moveEvent.clientY - startY),
      )
      panelElement.style.width = `${width}px`
      panelElement.style.height = `${height}px`
    }

    function finish() {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', finish)
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', finish)
  }

  return (
    <section
      ref={windowRef}
      className={`${styles.utilityWindow} ${side === 'left' ? styles.leftWindow : styles.rightWindow}`}
      data-testid={testId}
      data-battle-utility-window={side}
      aria-label={title}
    >
      <header className={styles.windowHeader} onPointerDown={beginDrag}>
        <div>
          <strong>{title}</strong>
          <span>{meta}</span>
        </div>
        <button
          type="button"
          data-hide-desktop={hideDesktopClose || undefined}
          onClick={onClose}
          aria-label={`Close ${title.toLowerCase()}`}
        >
          ×
        </button>
      </header>
      <div className={styles.windowBody}>{children}</div>
      <button
        type="button"
        className={styles.resizeGrip}
        aria-label={`Resize ${title.toLowerCase()}`}
        title={`Resize ${title}`}
        onPointerDown={beginResize}
      >
        <span aria-hidden="true">⌟</span>
      </button>
    </section>
  )
}

export function BattleUtilityWindows({
  battleSessionId,
  initialBattleVersion,
  playerName,
}: BattleUtilityWindowsProps) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  )
  const [logOpen, setLogOpen] = useBattleSessionUiBoolean(battleSessionId, 'battleLogOpen')
  const desktopBattleLayout = useDesktopBattleLayout()
  const [chatOpen, setChatOpen] = useState(false)
  const [chatDraft, setChatDraft] = useState('')
  const [chatMessages, setChatMessages] = useState<LocalChatMessage[]>([])
  const [recentEmojis, setRecentEmojis] = useState<string[]>([])
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [battleVersion, setBattleVersion] = useState(initialBattleVersion)
  const [logEntries, setLogEntries] = useState<BattleLogView['entries']>([])
  const [logLoading, setLogLoading] = useState(false)
  const [logError, setLogError] = useState<string | null>(null)
  const emojiButtonRef = useRef<HTMLButtonElement>(null)
  const emojiPickerRef = useRef<HTMLDivElement>(null)

  const recordEmojiUsage = useCallback((used: readonly string[]) => {
    if (used.length === 0) return
    setRecentEmojis((current) => {
      const next = mergeRecentEmojis(current, used)
      void fetch('/api/battle/preferences/emojis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emojis: next }),
      })
        .then(async (response) => {
          if (!response.ok) return
          const body = (await response.json()) as EmojiPreferencesBody
          if (Array.isArray(body.emojis)) {
            setRecentEmojis(body.emojis.slice(0, MAX_RECENT_EMOJIS))
          }
        })
        .catch(() => undefined)
      return next
    })
  }, [])

  useEffect(() => {
    let cancelled = false
    void fetch('/api/battle/preferences/emojis', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return
        const body = (await response.json()) as EmojiPreferencesBody
        if (!cancelled && Array.isArray(body.emojis)) {
          setRecentEmojis(body.emojis.slice(0, MAX_RECENT_EMOJIS))
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    function interceptUtilityTrigger(event: MouseEvent) {
      const target = event.target instanceof Element ? event.target : null
      const button = target?.closest<HTMLButtonElement>('button')
      if (!button) return

      const isLog = button.closest('header') && button.textContent?.includes('Combat Log')
      const isChat = button.closest('footer') && /^Chat\b/i.test(button.textContent?.trim() ?? '')
      if (!isLog && !isChat) return
      if (isLog && window.matchMedia(DESKTOP_QUERY).matches) return

      event.preventDefault()
      event.stopImmediatePropagation()
      if (isLog) {
        setLogOpen((value) => !value)
      } else {
        setEmojiOpen(false)
        setChatOpen((value) => !value)
      }
    }

    document.addEventListener('click', interceptUtilityTrigger, true)
    return () => document.removeEventListener('click', interceptUtilityTrigger, true)
  }, [setLogOpen])

  useEffect(() => {
    if (!window.matchMedia(DESKTOP_QUERY).matches) {
      logTrigger()?.setAttribute('aria-expanded', String(logOpen))
    }
  }, [logOpen])

  useEffect(() => {
    chatTrigger()?.setAttribute('aria-expanded', String(chatOpen))
  }, [chatOpen])

  useEffect(() => {
    if (!emojiOpen) return
    function closeEmojiPicker(event: PointerEvent) {
      if (!(event.target instanceof Node)) return
      if (emojiButtonRef.current?.contains(event.target)) return
      if (emojiPickerRef.current?.contains(event.target)) return
      setEmojiOpen(false)
    }
    document.addEventListener('pointerdown', closeEmojiPicker, true)
    return () => document.removeEventListener('pointerdown', closeEmojiPicker, true)
  }, [emojiOpen])

  useEffect(() => {
    const receive = (event: Event) => {
      if (!(event instanceof CustomEvent)) return
      const next = event.detail as BattleSessionView | undefined
      if (next?.battleSessionId === battleSessionId)
        setBattleVersion((version) => Math.max(version, next.battleVersion))
    }
    window.addEventListener('aurevane:battle-state', receive)
    return () => window.removeEventListener('aurevane:battle-state', receive)
  }, [battleSessionId])

  useEffect(() => {
    if (!logOpen || desktopBattleLayout) return
    let active = true
    let pending = false
    let failures = 0
    let timer: number | undefined
    const load = async () => {
      if (!active || pending || document.hidden) return
      pending = true
      setLogLoading(true)
      try {
        const log = await readBattleLog(battleSessionId, battleVersion)
        if (!active) return
        setLogEntries(log.entries)
        setLogError(null)
        failures = 0
      } catch (error) {
        if (active) {
          setLogError(
            error instanceof Error ? error.message : 'Battle history is temporarily unavailable.',
          )
          failures = Math.min(failures + 1, 5)
          if (!document.hidden) timer = window.setTimeout(() => void load(), 1000 * 2 ** failures)
        }
      } finally {
        pending = false
        if (active) setLogLoading(false)
      }
    }
    timer = window.setTimeout(() => void load(), 0)
    const onVisibility = () => {
      window.clearTimeout(timer)
      if (!document.hidden) void load()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      active = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [battleSessionId, battleVersion, desktopBattleLayout, logOpen])

  function sendChatMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const text = chatDraft.trim()
    if (!text) return
    setChatMessages((messages) => [
      ...messages,
      { id: crypto.randomUUID(), author: playerName, text },
    ])
    recordEmojiUsage(extractEmojis(text))
    setChatDraft('')
    setEmojiOpen(false)
  }

  if (!mounted) return null

  return createPortal(
    <>
      {logOpen && !desktopBattleLayout ? (
        <UtilityWindow
          title="Battle Log"
          meta="Recent 4 turns · actions · outcomes · drag header · resize corner"
          side="right"
          testId="battle-log-panel"
          onClose={() => setLogOpen(false)}
        >
          <div className={styles.logContent} aria-label="Battle log">
            {logLoading && logEntries.length === 0 ? (
              <p>Reading battle history…</p>
            ) : logError ? (
              <p role="status">{logError}</p>
            ) : (
              <BattleLogFeed
                entries={logEntries}
                recentTurnCount={4}
                playerName={playerName}
                emptyMessage="No committed battle actions yet."
              />
            )}
          </div>
        </UtilityWindow>
      ) : null}

      {chatOpen ? (
        <UtilityWindow
          title="Battle Chat"
          meta="Self channel · drag header · resize corner"
          side="left"
          desktopClickAway
          hideDesktopClose
          onClose={() => {
            setEmojiOpen(false)
            setChatOpen(false)
          }}
        >
          <div className={styles.chatLayout}>
            <div className={styles.chatMessages} aria-live="polite">
              {chatMessages.length === 0 ? (
                <p>Use this solo channel for notes, callouts, or testing chat behavior.</p>
              ) : (
                chatMessages.map((message) => (
                  <p key={message.id}>
                    <strong>{message.author}</strong>
                    <span>{message.text}</span>
                  </p>
                ))
              )}
            </div>
            <form className={styles.chatComposer} onSubmit={sendChatMessage}>
              <input
                value={chatDraft}
                onChange={(event) => setChatDraft(event.target.value)}
                placeholder="Message…"
                maxLength={280}
                aria-label="Battle chat message"
              />
              <button
                ref={emojiButtonRef}
                type="button"
                className={styles.emojiTrigger}
                aria-label="Choose emoji"
                aria-expanded={emojiOpen}
                onClick={() => setEmojiOpen((value) => !value)}
              >
                ☺
              </button>
              <button type="submit" disabled={!chatDraft.trim()}>
                Send
              </button>
              {emojiOpen ? (
                <div
                  ref={emojiPickerRef}
                  className={styles.emojiPicker}
                  role="group"
                  aria-label="Recent emoji"
                >
                  {recentEmojis.length === 0 ? (
                    <span>No recent emoji yet</span>
                  ) : (
                    recentEmojis.map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        aria-label={`Insert ${emoji}`}
                        onClick={() => {
                          setChatDraft((draft) => `${draft}${emoji}`)
                          recordEmojiUsage([emoji])
                          setEmojiOpen(false)
                        }}
                      >
                        {emoji}
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </form>
          </div>
        </UtilityWindow>
      ) : null}
    </>,
    document.body,
  )
}
