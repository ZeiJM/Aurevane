'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { InterfaceIcon } from '@/components/interface-icon'

import {
  chatApi,
  type ChannelId,
  type ChatInbox,
  type ChatMessage,
  type ChatSettings,
  type MentionCandidate,
} from './chat-api'
import { ChatLine } from './chat-message'
import { activeMentionQuery, applyMention, EMOJI_CHOICES } from './chat-format'
import styles from './chat.module.css'
import { FriendsView, SettingsView } from './friends-view'
import { startVisibleChatPolling } from './chat-polling'

type View = 'chat' | 'friends' | 'settings'

const REMEMBERED_CHANNELS = ['world', 'village', 'feed'] as const

function channelMemoryKey(selfName: string): string {
  return `aurevane.chat.channel.${selfName.toLowerCase()}`
}

/** The last map channel the player picked survives reloads and resets (per character, per browser). */
function readRememberedChannel(selfName: string): ChannelId | null {
  try {
    const saved = window.localStorage.getItem(channelMemoryKey(selfName))
    return REMEMBERED_CHANNELS.find((id) => id === saved) ?? null
  } catch {
    return null
  }
}

function rememberChannel(selfName: string, channel: ChannelId) {
  if (!REMEMBERED_CHANNELS.some((id) => id === channel)) return
  try {
    window.localStorage.setItem(channelMemoryKey(selfName), channel)
  } catch {
    // Remembering is a convenience only.
  }
}

function channelTitle(channel: ChannelId, inbox: ChatInbox | null): string {
  if (channel === 'world') return 'World'
  if (channel === 'village') return 'Village'
  if (channel === 'feed') return 'Game feed'
  if (channel.startsWith('whisper:')) {
    return inbox?.whispers.find((w) => w.characterId === channel.slice(8))?.name ?? 'Whisper'
  }
  if (channel.startsWith('group:')) {
    return inbox?.groups.find((g) => g.id === channel.slice(6))?.name ?? 'Group'
  }
  return 'Lobby'
}

function channelScope(channel: ChannelId, inbox: ChatInbox | null): string | undefined {
  if (channel === 'world') return 'Public tavern'
  if (channel === 'village') return 'Village tavern'
  if (channel.startsWith('whisper:')) return 'Private whisper'
  if (channel.startsWith('group:')) {
    const group = inbox?.groups.find((entry) => entry.id === channel.slice(6))
    if (group) return group.members === 1 ? '1 member' : `${group.members} members`
  }
}

const FEED_POLL_MS = 2500
const SOCIAL_MESSAGE_TTL_MS = 60 * 60 * 1000

function expiresAt(createdAt?: string) {
  if (!createdAt) return Infinity
  const postedAt = Date.parse(createdAt)
  return Number.isFinite(postedAt) ? postedAt + SOCIAL_MESSAGE_TTL_MS : Infinity
}

export function ChatPanel({
  selfName,
  lockedChannel,
  initialWhisper,
  active = true,
  docked = false,
  sharedInbox,
  refreshSharedInbox,
  sizeControl,
}: {
  selfName: string
  /** Lobby chat pins the panel to one channel and hides the switcher. */
  lockedChannel?: ChannelId
  initialWhisper?: { characterId: string; name: string }
  active?: boolean
  docked?: boolean
  sharedInbox?: ChatInbox | null
  refreshSharedInbox?: () => Promise<void>
  sizeControl?: { label: string; expanded: boolean; controls: string; onToggle: () => void }
}) {
  const [settings, setSettings] = useState<ChatSettings | null>(null)
  const [channel, setChannel] = useState<ChannelId>(
    lockedChannel ?? (initialWhisper ? `whisper:${initialWhisper.characterId}` : 'world'),
  )
  const [view, setView] = useState<View>('chat')
  const [menuOpen, setMenuOpen] = useState(false)
  const [localInbox, setInbox] = useState<ChatInbox | null>(null)
  const inbox = sharedInbox === undefined ? localInbox : sharedInbox
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [typers, setTypers] = useState<{ characterId: string; name: string }[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [candidates, setCandidates] = useState<MentionCandidate[]>([])
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null)
  const [sending, setSending] = useState(false)
  const expanded = sizeControl?.expanded ?? false
  const feedRef = useRef<HTMLDivElement>(null)
  const switcherRef = useRef<HTMLButtonElement>(null)
  const channelMenuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const lastId = useRef(0)
  const pollRound = useRef(0)
  const lastTypingAt = useRef(0)
  const stickToBottom = useRef(true)
  useEffect(() => {
    if (!menuOpen) return
    const close = (event: PointerEvent) => {
      const path = event.composedPath()
      if (
        (switcherRef.current && path.includes(switcherRef.current)) ||
        (channelMenuRef.current && path.includes(channelMenuRef.current))
      )
        return
      setMenuOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [menuOpen])

  // The personal Game feed is owner-only; do not reuse the public World channel.
  const wireChannel = channel
  const feedOnly = channel === 'feed'

  useEffect(() => {
    void chatApi
      .settings()
      .then(({ settings: loaded }) => {
        setSettings(loaded)
        if (lockedChannel || initialWhisper) return
        // World is the default; the last channel the player chose wins over it on return.
        const initial = readRememberedChannel(selfName) ?? loaded.defaultChannel
        if (initial !== 'world') {
          setChannel(initial)
          setMessages([])
        }
      })
      .catch(() => undefined)
  }, [initialWhisper, lockedChannel, selfName])

  const refreshInbox = useCallback(async () => {
    if (refreshSharedInbox) await refreshSharedInbox()
    else setInbox(await chatApi.inbox())
  }, [refreshSharedInbox])
  useEffect(() => {
    if (!active || lockedChannel || refreshSharedInbox) return
    return startVisibleChatPolling(refreshInbox, 10000)
  }, [active, lockedChannel, refreshInbox, refreshSharedInbox])

  // Load and poll the active channel.
  useEffect(() => {
    if (!active || view !== 'chat') return
    let cancelled = false
    let acknowledgedId = 0
    lastId.current = 0
    pollRound.current = 0
    const load = async () => {
      try {
        // Refresh recent summaries every fourth poll so other players' reactions appear.
        const includeRecent = ++pollRound.current % 4 === 0
        const { messages: fresh } = await chatApi.messages(
          wireChannel,
          includeRecent ? 0 : lastId.current,
        )
        if (cancelled || document.visibilityState !== 'visible') return
        if (fresh.length > 0) {
          lastId.current = Math.max(lastId.current, ...fresh.map((m) => m.id))
          setMessages((current) => {
            const byId = new Map(current.map((message) => [message.id, message]))
            for (const message of fresh) byId.set(message.id, message)
            return [...byId.values()].sort((a, b) => a.id - b.id).slice(-200)
          })
        }
        const readId = lastId.current
        if (readId > acknowledgedId) {
          // Recent-message refreshes update reactions, but need no duplicate write.
          // Keep failed receipts eligible even when the next delta is empty.
          await chatApi
            .read(wireChannel, readId)
            .then(() => {
              acknowledgedId = readId
              if (refreshSharedInbox) void refreshSharedInbox().catch(() => undefined)
            })
            .catch(() => undefined)
        }
      } catch (error) {
        if (!cancelled) setNotice(error instanceof Error ? error.message : 'Chat is unavailable.')
        throw error
      }
    }
    const stopPolling = startVisibleChatPolling(load, FEED_POLL_MS)
    return () => {
      cancelled = true
      stopPolling()
    }
  }, [active, wireChannel, view, refreshSharedInbox])

  useEffect(() => {
    if (wireChannel === 'feed') return
    const deadline = Math.min(
      expiresAt(replyTo?.createdAt),
      ...messages.flatMap((message) => [
        expiresAt(message.createdAt),
        expiresAt(message.replyTo?.createdAt),
      ]),
    )
    if (!Number.isFinite(deadline)) return
    const timer = setTimeout(
      () => {
        const now = Date.now()
        setMessages((current) =>
          current
            .filter((message) => expiresAt(message.createdAt) > now)
            .map((message) =>
              expiresAt(message.replyTo?.createdAt) > now ? message : { ...message, replyTo: null },
            ),
        )
        setReplyTo((current) => (expiresAt(current?.createdAt) > now ? current : null))
      },
      Math.max(1, deadline - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [messages, replyTo, wireChannel])

  // Typing state expires in the database after five seconds; display only active
  // participants in private DM/group channels, never while appearing offline.
  useEffect(() => {
    if (
      !active ||
      view !== 'chat' ||
      !(channel.startsWith('whisper:') || channel.startsWith('group:'))
    ) {
      return
    }
    let cancelled = false
    const poll = async () => {
      try {
        const { typers: current } = await chatApi.typers(wireChannel)
        if (!cancelled) setTypers(current)
      } catch (error) {
        if (!cancelled) setTypers([])
        throw error
      }
    }
    const stopPolling = startVisibleChatPolling(poll, 2500)
    return () => {
      cancelled = true
      stopPolling()
    }
  }, [active, wireChannel, channel, view])

  useEffect(() => {
    const feed = feedRef.current
    if (feed && stickToBottom.current) feed.scrollTop = feed.scrollHeight
  }, [active, expanded, messages, view])

  const visible = useMemo(
    () => (feedOnly ? messages.filter((m) => m.kind !== 'chat') : messages),
    [feedOnly, messages],
  )
  const knownNames = useMemo(
    () => [...new Set(messages.map((m) => m.senderName).filter((n): n is string => Boolean(n)))],
    [messages],
  )

  // @mention autocomplete.
  useEffect(() => {
    if (!active || !mention || feedOnly) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void chatApi
        .mentions(wireChannel, mention.query)
        .then(({ candidates: found }) => !cancelled && setCandidates(found))
        .catch(() => !cancelled && setCandidates([]))
    }, 150)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [active, mention, wireChannel, feedOnly])

  const onDraftChange = (value: string, caret: number) => {
    setDraft(value)
    setMention(activeMentionQuery(value, caret))
    if (!(channel.startsWith('whisper:') || channel.startsWith('group:'))) return
    if (!value.trim()) {
      if (lastTypingAt.current > 0) {
        lastTypingAt.current = 0
        void chatApi.typing(wireChannel, false).catch(() => undefined)
      }
    } else if (Date.now() - lastTypingAt.current > 2800) {
      lastTypingAt.current = Date.now()
      void chatApi.typing(wireChannel, true).catch(() => undefined)
    }
  }

  const send = async () => {
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    setNotice(null)
    try {
      const { message } = await chatApi.send(wireChannel, body, replyTo?.id ?? null)
      lastId.current = Math.max(lastId.current, message.id)
      setMessages((current) =>
        current.some((m) => m.id === message.id) ? current : [...current, message].slice(-200),
      )
      setDraft('')
      if (lastTypingAt.current > 0) {
        lastTypingAt.current = 0
        void chatApi.typing(wireChannel, false).catch(() => undefined)
      }
      setReplyTo(null)
      setMention(null)
      stickToBottom.current = true
      void refreshInbox().catch(() => undefined)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Message not sent.')
    } finally {
      setSending(false)
    }
  }

  const insertAtCaret = (text: string) => {
    const input = inputRef.current
    const caret = input?.selectionStart ?? draft.length
    const next = `${draft.slice(0, caret)}${text}${draft.slice(caret)}`
    setDraft(next.slice(0, 500))
    requestAnimationFrame(() => {
      input?.focus()
      input?.setSelectionRange(caret + text.length, caret + text.length)
    })
  }

  const pickChannel = (next: ChannelId) => {
    if (next !== channel) {
      if (lastTypingAt.current > 0) {
        void chatApi.typing(wireChannel, false).catch(() => undefined)
        lastTypingAt.current = 0
      }
      setTypers([])
      setMessages([])
      setNotice(null)
    }
    setChannel(next)
    if (!lockedChannel) rememberChannel(selfName, next)
    setView('chat')
    setMenuOpen(false)
    setReplyTo(null)
  }

  const unread = (inbox?.unreadTotal ?? 0) + (inbox?.publicUnread ?? 0)
  const inviteCount = inbox?.groupInvites.length ?? 0
  const title =
    view === 'chat'
      ? initialWhisper && channel === `whisper:${initialWhisper.characterId}`
        ? initialWhisper.name
        : channelTitle(channel, inbox)
      : view === 'friends'
        ? 'Friends'
        : 'Settings'
  const roomScope = docked && view === 'chat' ? channelScope(channel, inbox) : undefined

  return (
    <div className={styles.panel} data-chat-panel data-chat-layout={docked ? 'docked' : undefined}>
      <div className={styles.bar}>
        {lockedChannel ? (
          <strong className={styles.switcher}>{channelTitle(channel, inbox)}</strong>
        ) : (
          <button
            type="button"
            className={styles.switcher}
            ref={switcherRef}
            aria-haspopup="listbox"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {docked ? (
              <>
                <span className={styles.roomMark}>
                  <InterfaceIcon name="tavern" />
                </span>
                <span className={styles.channelLabel}>
                  <span className={styles.channelTitle}>{title}</span>
                  {roomScope ? <small className={styles.channelScope}>{roomScope}</small> : null}
                </span>
              </>
            ) : (
              title
            )}
            {docked ? <InterfaceIcon name="chevron" /> : <span aria-hidden="true">▾</span>}
            {unread + inviteCount > 0 ? (
              <span className={styles.badge} aria-label={`${unread + inviteCount} unread`}>
                {unread + inviteCount}
              </span>
            ) : null}
          </button>
        )}
        <span className={styles.spacer} />
        {lockedChannel ? null : (
          <>
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Friends and groups"
              aria-pressed={view === 'friends'}
              onClick={() => setView(view === 'friends' ? 'chat' : 'friends')}
            >
              {docked ? <InterfaceIcon name="nearby" /> : '👥'}
            </button>
            <button
              type="button"
              className={styles.iconButton}
              aria-label="Chat settings"
              aria-pressed={view === 'settings'}
              onClick={() => setView(view === 'settings' ? 'chat' : 'settings')}
            >
              {docked ? <InterfaceIcon name="settings" /> : '⚙'}
            </button>
          </>
        )}
        {sizeControl ? (
          <button
            type="button"
            className={styles.iconButton}
            aria-label={`${expanded ? 'Minimize' : 'Maximize'} ${sizeControl.label}`}
            title={`${expanded ? 'Minimize' : 'Maximize'} ${sizeControl.label}`}
            aria-controls={sizeControl.controls}
            aria-expanded={expanded}
            onClick={sizeControl.onToggle}
          >
            <InterfaceIcon name={expanded ? 'minimize' : 'maximize'} />
          </button>
        ) : null}
      </div>

      {menuOpen && !lockedChannel ? (
        <div className={styles.menu} role="listbox" aria-label="Channels" ref={channelMenuRef}>
          <div className={styles.menuLabel}>Channels</div>
          <button
            type="button"
            className={styles.menuItem}
            role="option"
            aria-selected={channel === 'world'}
            aria-current={channel === 'world'}
            onClick={() => pickChannel('world')}
          >
            {docked ? <InterfaceIcon name="tavern" /> : '🌍'}
            <span>
              World<small>Everyone</small>
            </span>
          </button>
          <button
            type="button"
            className={styles.menuItem}
            role="option"
            aria-selected={channel === 'village'}
            aria-current={channel === 'village'}
            disabled={!inbox?.village.available}
            onClick={() => pickChannel('village')}
          >
            {docked ? <InterfaceIcon name="village" /> : '🏘'}
            <span>
              Village
              <small>
                {inbox?.village.available
                  ? 'People in this village'
                  : 'Opens when you stand in a village'}
              </small>
            </span>
          </button>
          <button
            type="button"
            className={styles.menuItem}
            role="option"
            disabled
            aria-selected={false}
          >
            {docked ? <InterfaceIcon name="shield" /> : '🛡'}
            <span>
              Team<small>Unlocks with teams</small>
            </span>
          </button>
          <button
            type="button"
            className={styles.menuItem}
            role="option"
            aria-selected={feedOnly}
            aria-current={feedOnly}
            onClick={() => pickChannel('feed')}
          >
            {docked ? <InterfaceIcon name="missions" /> : '📜'}
            <span>
              Game feed only<small>No player chat, just events and story</small>
            </span>
          </button>
          {inbox && inbox.whispers.length > 0 ? (
            <div className={styles.menuLabel}>Whispers</div>
          ) : null}
          {inbox?.whispers.map((w) => (
            <button
              key={w.characterId}
              type="button"
              className={styles.menuItem}
              role="option"
              aria-selected={channel === `whisper:${w.characterId}`}
              aria-current={channel === `whisper:${w.characterId}`}
              onClick={() => pickChannel(`whisper:${w.characterId}`)}
            >
              <span className={styles.dot} data-online={w.online} />
              <span>
                {w.name}
                <small>{w.lastBody}</small>
              </span>
              {w.unread > 0 ? <span className={styles.badge}>{w.unread}</span> : null}
            </button>
          ))}
          {inbox && inbox.groups.length > 0 ? (
            <div className={styles.menuLabel}>Private groups</div>
          ) : null}
          {inbox?.groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={styles.menuItem}
              role="option"
              aria-selected={channel === `group:${g.id}`}
              aria-current={channel === `group:${g.id}`}
              onClick={() => pickChannel(`group:${g.id}`)}
            >
              {docked ? <InterfaceIcon name="nearby" /> : '🫂'}
              <span>
                {g.name}
                <small>{g.members} of 10</small>
              </span>
              {g.unread > 0 ? <span className={styles.badge}>{g.unread}</span> : null}
            </button>
          ))}
          {inbox && inbox.groupInvites.length > 0 ? (
            <div className={styles.menuLabel}>Invites</div>
          ) : null}
          {inbox?.groupInvites.map((invite) => (
            <div key={invite.groupId} className={styles.menuItem}>
              <span>
                {invite.name}
                <small>
                  from {invite.invitedBy ?? 'someone'} · {invite.members} of 10
                </small>
              </span>
              <span className={styles.actions}>
                <button
                  type="button"
                  className={styles.small}
                  onClick={() =>
                    void chatApi
                      .groupAction({ action: 'accept', groupId: invite.groupId })
                      .then(refreshInbox)
                      .catch((e: Error) => setNotice(e.message))
                  }
                >
                  Join
                </button>
                <button
                  type="button"
                  className={styles.small}
                  data-tone="danger"
                  onClick={() =>
                    void chatApi
                      .groupAction({ action: 'decline', groupId: invite.groupId })
                      .then(refreshInbox)
                      .catch((e: Error) => setNotice(e.message))
                  }
                >
                  No
                </button>
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {view === 'friends' ? (
        <FriendsView
          onWhisper={(id) => pickChannel(`whisper:${id}`)}
          onOpenGroup={(id) => pickChannel(`group:${id}`)}
          onChanged={() => void refreshInbox().catch(() => undefined)}
        />
      ) : view === 'settings' ? (
        <SettingsView settings={settings} onSaved={setSettings} />
      ) : (
        <>
          <div
            ref={feedRef}
            className={styles.feed}
            role="log"
            aria-live="polite"
            aria-label={`${channelTitle(channel, inbox)} messages`}
            onScroll={(event) => {
              const el = event.currentTarget
              stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
            }}
          >
            {visible.length === 0 ? (
              <p className={styles.empty}>
                {feedOnly
                  ? 'Game events and story lines will appear here.'
                  : docked
                    ? 'It’s quiet in here. Say hello.'
                    : 'Nothing here yet. Say hello.'}
              </p>
            ) : (
              visible.map((message, index) => {
                const previous = visible[index - 1]
                const grouped =
                  message.kind === 'chat' &&
                  previous?.kind === 'chat' &&
                  previous.senderCharacterId === message.senderCharacterId &&
                  !message.replyTo &&
                  new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime() <
                    5 * 60_000
                return (
                  <ChatLine
                    key={message.id}
                    message={message}
                    grouped={grouped}
                    docked={docked}
                    selfName={selfName}
                    knownNames={knownNames}
                    showEmbeds={settings?.showEmbeds ?? true}
                    onReply={(target) => {
                      setReplyTo(target)
                      inputRef.current?.focus()
                    }}
                    onReact={(target, emoji) => {
                      void chatApi
                        .react(target.id, emoji)
                        .then(({ reactions }) => {
                          setMessages((current) =>
                            current.map((message) =>
                              message.id === target.id ? { ...message, reactions } : message,
                            ),
                          )
                        })
                        .catch((error) =>
                          setNotice(error instanceof Error ? error.message : 'Reaction failed.'),
                        )
                    }}
                  />
                )
              })
            )}
          </div>

          {typers.length > 0 && !feedOnly ? (
            <p className={styles.typingIndicator} role="status">
              {typers
                .slice(0, 2)
                .map((typer) => typer.name)
                .join(', ')}
              {typers.length > 2 ? ' and others' : ''} {typers.length === 1 ? 'is' : 'are'} typing…
            </p>
          ) : null}

          {notice ? (
            <p className={styles.notice} role="alert">
              {notice}
            </p>
          ) : null}

          <div className={styles.composerWrap}>
            {feedOnly ? (
              <button type="button" className={styles.joinPrompt} onClick={() => setMenuOpen(true)}>
                Join a channel to chat
              </button>
            ) : (
              <>
                {mention && !feedOnly && candidates.length > 0 ? (
                  <div className={styles.popover} role="listbox" aria-label="Mention someone">
                    {candidates.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        className={styles.menuItem}
                        role="option"
                        aria-selected={false}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => {
                          const caret = inputRef.current?.selectionStart ?? draft.length
                          const applied = applyMention(draft, caret, mention.start, candidate.name)
                          setDraft(applied.value)
                          setMention(null)
                          requestAnimationFrame(() => {
                            inputRef.current?.focus()
                            inputRef.current?.setSelectionRange(applied.caret, applied.caret)
                          })
                        }}
                      >
                        <span className={styles.dot} data-online={candidate.online} />
                        <span>
                          {candidate.name}
                          <small>{candidate.friend ? 'Friend' : `Level ${candidate.level}`}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
                {emojiOpen ? (
                  <div className={styles.popover} aria-label="Emoji">
                    <div className={styles.emojiGrid}>
                      {EMOJI_CHOICES.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          aria-label={`Insert ${emoji}`}
                          onClick={() => insertAtCaret(emoji)}
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {replyTo ? (
                  <p className={styles.reply}>
                    Replying to {replyTo.senderName ?? 'message'}{' '}
                    <button
                      type="button"
                      className={styles.small}
                      style={{ minHeight: 28, minWidth: 28 }}
                      onClick={() => setReplyTo(null)}
                      aria-label="Cancel reply"
                    >
                      ✕
                    </button>
                  </p>
                ) : null}
                <div className={styles.composer}>
                  <textarea
                    ref={inputRef}
                    rows={1}
                    maxLength={500}
                    value={draft}
                    placeholder={`Message ${channelTitle(channel, inbox)}`}
                    aria-label={`Message ${channelTitle(channel, inbox)}`}
                    onChange={(event) =>
                      onDraftChange(event.target.value, event.target.selectionStart)
                    }
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' && !event.shiftKey) {
                        event.preventDefault()
                        void send()
                      } else if (event.key === 'Escape') {
                        setMention(null)
                        setEmojiOpen(false)
                      }
                    }}
                  />
                  <button
                    type="button"
                    className={styles.iconButton}
                    aria-label="Emoji"
                    aria-pressed={emojiOpen}
                    onClick={() => setEmojiOpen((open) => !open)}
                  >
                    {docked ? <InterfaceIcon name="smile" /> : '🙂'}
                  </button>
                  <button
                    type="button"
                    className={styles.send}
                    aria-label="Send message"
                    disabled={sending || !draft.trim()}
                    onClick={() => void send()}
                  >
                    {docked ? <InterfaceIcon name="send" /> : '➤'}
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
