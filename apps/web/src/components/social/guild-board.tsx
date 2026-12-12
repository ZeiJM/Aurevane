'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'

import type { GuildCommand, GuildInvitation, GuildState } from '@/social/guild-contract'

import styles from './guild-board.module.css'

type Confirmation = {
  command: GuildCommand
  message: string
  label: string
  success: string
}

const guildDate = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

function GuildInvitationRow({
  invitation,
  incoming,
  act,
}: {
  invitation: GuildInvitation
  incoming: boolean
  act: (command: GuildCommand, success: string) => void
}) {
  const subjectId = invitation.id
  return (
    <li className={styles.row}>
      <div className={styles.identity}>
        <strong>{incoming ? invitation.guildName : invitation.characterName}</strong>
        <small>
          {incoming && <>Invited by {invitation.characterName} · </>}
          Expires{' '}
          <time dateTime={invitation.expiresAt}>
            {guildDate.format(new Date(invitation.expiresAt))}
          </time>
        </small>
      </div>
      <div className={styles.actions}>
        {incoming ? (
          <>
            <button
              type="button"
              className={styles.primary}
              onClick={() =>
                act({ action: 'accept', subjectId }, `You joined ${invitation.guildName}.`)
              }
            >
              Accept
            </button>
            <button
              type="button"
              onClick={() => act({ action: 'decline', subjectId }, 'Invitation declined.')}
            >
              Decline
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => act({ action: 'withdraw', subjectId }, 'Invitation withdrawn.')}
          >
            Withdraw
          </button>
        )}
      </div>
    </li>
  )
}

export function GuildBoard({
  characterId,
  characterName,
  initialState,
}: {
  characterId: string
  characterName: string
  initialState: GuildState
}) {
  const [state, setState] = useState(initialState)
  const [pending, setPending] = useState(false)
  const [confirmation, setConfirmation] = useState<Confirmation>()
  const [feedback, setFeedback] = useState<{ text: string; error: boolean }>()
  const [guildName, setGuildName] = useState('')
  const [invitee, setInvitee] = useState('')
  const requestInFlight = useRef(false)
  const confirmPanel = useRef<HTMLDivElement>(null)
  const { guild, incoming, outgoing } = state
  const ownsGuild = guild?.role === 'owner'

  useEffect(() => {
    if (confirmation) confirmPanel.current?.focus()
  }, [confirmation])

  async function update(success: string, command?: GuildCommand) {
    if (requestInFlight.current) return
    requestInFlight.current = true
    setPending(true)
    setFeedback(undefined)
    try {
      const result = await fetch(
        command ? '/api/guilds' : `/api/guilds?characterId=${encodeURIComponent(characterId)}`,
        command
          ? {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ ...command, characterId }),
            }
          : { cache: 'no-store' },
      )
      const response = (await result.json().catch(() => null)) as
        (GuildState & { error?: { message?: string } }) | null
      if (!response) throw new Error('Guilds are temporarily unavailable.')
      if (!result.ok)
        throw new Error(response.error?.message || 'Guilds are temporarily unavailable.')
      setState(response)
      setConfirmation(undefined)
      setFeedback({ text: success, error: false })
      if (command?.action === 'create') setGuildName('')
      if (command?.action === 'invite') setInvitee('')
    } catch (error) {
      setFeedback({
        text: error instanceof Error ? error.message : 'Guilds are temporarily unavailable.',
        error: true,
      })
    } finally {
      requestInFlight.current = false
      setPending(false)
    }
  }

  function act(command: GuildCommand, success: string) {
    setConfirmation(undefined)
    void update(success, command)
  }

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    act({ action: 'create', value: guildName }, `You founded ${guildName.trim()}.`)
  }

  function submitInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (guild) act({ action: 'invite', guildId: guild.id, value: invitee }, 'Invitation sent.')
  }

  return (
    <section className={styles.board} aria-labelledby="guild-title">
      <header className={styles.banner}>
        <div className={styles.bannerCopy}>
          <h1 id="guild-title">Guilds</h1>
          <p>{guild ? guild.name : `${characterName} has yet to join a guild.`}</p>
        </div>
      </header>

      <fieldset className={styles.content} disabled={pending}>
        <legend className={styles.visuallyHidden}>Guild membership and invitations</legend>
        <div className={styles.toolbar}>
          <p>{guild ? `Playing as ${characterName}` : 'Found a guild or answer an invitation.'}</p>
          <button type="button" onClick={() => void update('Guild records refreshed.')}>
            Refresh
          </button>
        </div>
        <div className={styles.feedback}>
          <p role="status">
            {pending ? 'Updating guild records…' : !feedback?.error ? feedback?.text : null}
          </p>
          {feedback?.error && <p role="alert">{feedback.text}</p>}
        </div>
        {confirmation && (
          <div
            className={styles.confirmation}
            role="group"
            aria-label="Confirm guild change"
            aria-describedby="confirm-guild-change-message"
            ref={confirmPanel}
            tabIndex={-1}
          >
            <p id="confirm-guild-change-message">{confirmation.message}</p>
            <div className={styles.actions}>
              <button type="button" onClick={() => setConfirmation(undefined)}>
                Cancel
              </button>
              <button
                type="button"
                className={styles.primary}
                onClick={() => void update(confirmation.success, confirmation.command)}
              >
                {confirmation.label}
              </button>
            </div>
          </div>
        )}
        <div className={styles.panels}>
          {guild ? (
            <>
              <section className={styles.panel} aria-labelledby="guild-roster">
                <div className={styles.panelHeading}>
                  <h2 id="guild-roster">Roster</h2>
                  <span>
                    {guild.occupied} / {guild.capacity} members
                  </span>
                </div>
                <p>
                  Founded{' '}
                  <time dateTime={guild.foundedAt}>
                    {guildDate.format(new Date(guild.foundedAt))}
                  </time>
                </p>
                <ul className={styles.list}>
                  {guild.roster.map((member) => (
                    <li className={styles.row} key={member.id}>
                      <div className={styles.identity}>
                        <strong>
                          {member.name}
                          {member.isYou && ' (you)'}
                        </strong>
                        <small>
                          {member.role === 'owner' ? 'Owner' : 'Member'} · Joined{' '}
                          <time dateTime={member.joinedAt}>
                            {guildDate.format(new Date(member.joinedAt))}
                          </time>
                        </small>
                      </div>
                      {ownsGuild && !member.isYou && (
                        <div className={styles.actions}>
                          {member.canReceiveOwnership && (
                            <button
                              type="button"
                              aria-label={`Transfer ownership to ${member.name}`}
                              onClick={() =>
                                setConfirmation({
                                  command: {
                                    action: 'transfer',
                                    guildId: guild.id,
                                    subjectId: member.id,
                                  },
                                  message: `Transfer ownership to ${member.name}? You will remain a member and they will manage the roster.`,
                                  label: 'Transfer ownership',
                                  success: `Ownership transferred to ${member.name}.`,
                                })
                              }
                            >
                              Transfer
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove ${member.name}`}
                            onClick={() =>
                              setConfirmation({
                                command: {
                                  action: 'remove',
                                  guildId: guild.id,
                                  subjectId: member.id,
                                },
                                message: `Remove ${member.name} from ${guild.name}?`,
                                label: 'Remove member',
                                success: `${member.name} was removed from the guild.`,
                              })
                            }
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
              <section className={styles.panel} aria-labelledby="guild-membership">
                <h2 id="guild-membership">Membership</h2>
                {ownsGuild && (
                  <>
                    <form className={styles.form} onSubmit={submitInvite}>
                      <label htmlFor="guild-invitee">Invite a character</label>
                      <div className={styles.actions}>
                        <input
                          id="guild-invitee"
                          value={invitee}
                          onChange={(event) => setInvitee(event.target.value)}
                          required
                          maxLength={80}
                          placeholder="Character name"
                        />
                        <button
                          type="submit"
                          className={styles.primary}
                          disabled={!invitee.trim() || guild.occupied >= guild.capacity}
                        >
                          Send invitation
                        </button>
                      </div>
                      <p>Players choose who can invite them in Chat Settings.</p>
                    </form>
                    <h3>Sent invitations</h3>
                    {outgoing.length ? (
                      <ul className={styles.list}>
                        {outgoing.map((invitation) => (
                          <GuildInvitationRow
                            key={invitation.id}
                            invitation={invitation}
                            incoming={false}
                            act={act}
                          />
                        ))}
                      </ul>
                    ) : (
                      <p>No invitations awaiting an answer.</p>
                    )}
                  </>
                )}
                <div className={styles.membershipAction}>
                  {ownsGuild && guild.occupied > 1 ? (
                    <p>Transfer ownership from the roster before leaving.</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmation({
                          command: {
                            action: 'leave',
                            guildId: guild.id,
                            subjectId: guild.membershipId,
                          },
                          message: ownsGuild
                            ? `Close ${guild.name} and withdraw its invitations?`
                            : `Leave ${guild.name}?`,
                          label: ownsGuild ? 'Close guild' : 'Leave guild',
                          success: ownsGuild ? 'Guild closed.' : `You left ${guild.name}.`,
                        })
                      }
                    >
                      {ownsGuild ? 'Close guild' : 'Leave guild'}
                    </button>
                  )}
                </div>
              </section>
            </>
          ) : (
            <>
              <section className={styles.panel} aria-labelledby="guild-invitations">
                <h2 id="guild-invitations">Invitations</h2>
                {incoming.length ? (
                  <ul className={styles.list}>
                    {incoming.map((invitation) => (
                      <GuildInvitationRow
                        key={invitation.id}
                        invitation={invitation}
                        incoming
                        act={act}
                      />
                    ))}
                  </ul>
                ) : (
                  <p>There are no invitations for {characterName}.</p>
                )}
              </section>
              <section className={styles.panel} aria-labelledby="found-guild">
                <h2 id="found-guild">Found a guild</h2>
                <form className={styles.form} onSubmit={submitCreate}>
                  <label htmlFor="guild-name">Guild name</label>
                  <input
                    id="guild-name"
                    aria-describedby="guild-name-rules"
                    value={guildName}
                    onChange={(event) => setGuildName(event.target.value)}
                    minLength={3}
                    required
                    maxLength={30}
                  />
                  <p id="guild-name-rules">
                    Use 3–30 characters, with at least three letters or numbers. Spaces and hyphens
                    are allowed.
                  </p>
                  <button
                    type="submit"
                    className={styles.primary}
                    disabled={guildName.trim().length < 3}
                  >
                    Found guild
                  </button>
                </form>
              </section>
            </>
          )}
        </div>
      </fieldset>
    </section>
  )
}
