'use client'

import { useEffect, useRef, useState } from 'react'
import { InterfaceIcon } from '@/components/interface-icon'

import type { ChatMessage } from './chat-api'
import { extractEmbeds, mentionsName, segmentMentions, type ChatEmbed } from './chat-format'
import styles from './chat.module.css'

export const REACTION_CHOICES = ['❤️', '🔥', '⚔️', '😮', '😂', '👏'] as const

const NAME_COLORS = ['#7fd0c2', '#e0b46a', '#e59aa8', '#8fb4ff', '#b7d98a', '#f0a050', '#c9a0e8']
const TAVERN_NAME_COLORS = ['#2c594c', '#864720', '#793d50', '#3f5074', '#56456c', '#69501f']

export function nameColor(name: string, colors: readonly string[] = NAME_COLORS): string {
  let hash = 0
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return colors[hash % colors.length]!
}

function time(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function Embed({ embed }: { embed: ChatEmbed }) {
  const [playing, setPlaying] = useState(false)
  if (embed.kind === 'image') {
    return (
      <span className={styles.embed}>
        {/* Player-shared media from allowlisted hosts only; no referrer is sent. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={embed.url}
          alt="Shared image or GIF"
          loading="lazy"
          referrerPolicy="no-referrer"
        />
      </span>
    )
  }
  return (
    <span className={styles.embed}>
      {playing ? (
        <span className={styles.video}>
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${embed.videoId}?autoplay=1&rel=0`}
            title="Shared YouTube video"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="no-referrer"
          />
        </span>
      ) : (
        <button
          type="button"
          className={styles.video}
          onClick={() => setPlaying(true)}
          aria-label="Play shared YouTube video"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={`https://i.ytimg.com/vi/${embed.videoId}/hqdefault.jpg`}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
          />
          <span aria-hidden="true">▶</span>
        </button>
      )}
    </span>
  )
}

export function ChatLine({
  message,
  grouped,
  docked = false,
  selfName,
  knownNames,
  showEmbeds,
  onReply,
  onReact,
}: {
  message: ChatMessage
  grouped: boolean
  docked?: boolean
  selfName: string
  knownNames: readonly string[]
  showEmbeds: boolean
  onReply: (message: ChatMessage) => void
  onReact?: (message: ChatMessage, emoji: string) => void
}) {
  const actionsRef = useRef<HTMLButtonElement>(null)
  const toolsRef = useRef<HTMLDivElement>(null)
  const [actionsOpen, setActionsOpen] = useState(false)
  const [reactionsOpen, setReactionsOpen] = useState(false)
  const [failedPortrait, setFailedPortrait] = useState<string>()
  useEffect(() => {
    if (!actionsOpen) return
    const close = (event: PointerEvent) => {
      const path = event.composedPath()
      if (
        (actionsRef.current && path.includes(actionsRef.current)) ||
        (toolsRef.current && path.includes(toolsRef.current))
      )
        return
      setActionsOpen(false)
      setReactionsOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [actionsOpen])
  if (message.kind !== 'chat') {
    return (
      <div
        className={`${styles.row} ${message.kind === 'system' ? styles.system : styles.story}`}
        role="status"
      >
        <div className={styles.content}>
          {message.kind === 'story' ? <span className={styles.tag}>STORY</span> : null}
          {message.body}
        </div>
      </div>
    )
  }
  const name = message.senderName ?? 'Unknown'
  const speakerColor = nameColor(name, docked ? TAVERN_NAME_COLORS : NAME_COLORS)
  const { text, embeds } = extractEmbeds(message.body, showEmbeds)
  const segments = segmentMentions(text, [...knownNames, selfName], selfName)
  const mentioned = mentionsName(message.body, selfName)
  const replyAction = (
    <button
      type="button"
      className={styles.replyAction}
      aria-label="Reply"
      onClick={() => {
        if (docked) {
          setActionsOpen(false)
          setReactionsOpen(false)
        }
        onReply(message)
      }}
    >
      {docked ? <InterfaceIcon name="reply" /> : null}
      Reply
    </button>
  )
  const reactions = (message.reactions ?? []).map((reaction) => (
    <button
      type="button"
      key={reaction.emoji}
      className={styles.reactionBadge}
      aria-pressed={reaction.mine}
      aria-label={`${reaction.emoji}, ${reaction.count} reactions`}
      disabled={!onReact}
      onClick={() => onReact?.(message, reaction.emoji)}
    >
      {reaction.emoji} {reaction.count}
    </button>
  ))
  const reactAction = onReact ? (
    <button
      type="button"
      className={styles.reactionToggle}
      aria-label={`React to message from ${name}`}
      aria-expanded={reactionsOpen}
      onClick={() => setReactionsOpen((open) => !open)}
    >
      {docked ? <InterfaceIcon name="react" /> : null}
      React
    </button>
  ) : null
  const reactionChoices =
    reactionsOpen && onReact ? (
      <div className={styles.reactionChoices} role="group" aria-label="Choose a reaction">
        {REACTION_CHOICES.map((emoji) => (
          <button
            type="button"
            key={emoji}
            aria-label={`React ${emoji}`}
            onClick={() => {
              onReact(message, emoji)
              setReactionsOpen(false)
              setActionsOpen(false)
              actionsRef.current?.focus()
            }}
          >
            {emoji}
          </button>
        ))}
      </div>
    ) : null
  return (
    <div
      className={styles.row}
      data-chat-message-id={message.id}
      data-chat-own={(docked && message.senderName === selfName) || undefined}
      data-grouped={grouped || undefined}
      data-mention={mentioned || undefined}
    >
      {grouped ? (
        <span className={styles.avatarSpacer} />
      ) : (
        <span className={styles.avatar} style={{ color: speakerColor }} aria-hidden="true">
          {message.senderPortraitUrl && message.senderPortraitUrl !== failedPortrait ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={message.senderPortraitUrl}
              alt=""
              width={34}
              height={34}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setFailedPortrait(message.senderPortraitUrl)}
            />
          ) : (
            name.charAt(0).toUpperCase()
          )}
        </span>
      )}
      <div className={styles.content}>
        {grouped ? null : (
          <div className={styles.meta}>
            <span className={styles.name} style={{ color: speakerColor }}>
              {name}
            </span>
            <span className={styles.time}>{time(message.createdAt)}</span>
          </div>
        )}
        {message.replyTo ? (
          <span className={styles.reply}>
            {docked ? <InterfaceIcon name="reply" /> : '↳ '}
            {message.replyTo.senderName ?? 'Someone'}: {message.replyTo.body}
          </span>
        ) : null}
        {text ? (
          <div className={styles.text}>
            {segments.map((segment, index) =>
              segment.type === 'mention' ? (
                <span key={index} className={styles.mention} data-self={segment.self || undefined}>
                  {segment.text}
                </span>
              ) : (
                <span key={index}>{segment.text}</span>
              ),
            )}
          </div>
        ) : null}
        {embeds.map((embed, index) => (
          <Embed key={index} embed={embed} />
        ))}
        {docked ? (
          <>
            {reactions.length > 0 ? <div className={styles.messageActions}>{reactions}</div> : null}
            <button
              type="button"
              className={styles.messageMenu}
              ref={actionsRef}
              aria-label={`Message actions for ${name}`}
              aria-expanded={actionsOpen}
              onClick={() => {
                setActionsOpen((open) => !open)
                setReactionsOpen(false)
              }}
            >
              <InterfaceIcon name="more" />
            </button>
            {actionsOpen ? (
              <div className={styles.tavernMessageTools} ref={toolsRef}>
                <div className={styles.inlineMessageActions}>
                  {replyAction}
                  {reactAction}
                </div>
                {reactionChoices}
              </div>
            ) : null}
          </>
        ) : (
          <div className={styles.messageActions}>
            {replyAction}
            {reactions}
            {reactAction ? (
              <div className={styles.reactionPicker}>
                {reactAction}
                {reactionChoices}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
