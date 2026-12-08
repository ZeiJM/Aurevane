'use client'

import { useEffect, useId, useState, type MouseEventHandler } from 'react'
import {
  FERRY_CONVERSATION_ID,
  FERRY_DIRECTIONS,
  ferryTimetable,
  FERRYMAN_DECK_POSITION,
  publicFerryTerminals,
  type FerryPort,
  FERRY_TERMINAL_NAMES,
  UNCHARTED_FERRY_TIMETABLE,
  ferryBoardingOpens,
  isIsolaFerryDirection,
  type FerryIntent,
  type WorldFerryView,
} from '@/world/ferry'
import type { WorldInteraction, WorldView } from '@/world/types'
import { compileAppearanceManifest } from '@/appearance/appearance-manifest'
import { authoredAppearance } from '@/appearance/appearance-authored-catalog'
import styles from './world-ferry.module.css'

const ferrymen = {
  mainland: { name: 'Krane', character: 'human-m-0001' },
  uncharted: { name: 'Sable', character: 'human-f-0002' },
  'north-shore': { name: 'Merrick', character: 'human-m-0002' },
  asterwake: { name: 'Iona', character: 'human-f-0004' },
} satisfies Record<FerryPort, { name: string; character: string }>
const legacyDestinations: Record<FerryPort, FerryPort> = {
  mainland: 'uncharted',
  uncharted: 'mainland',
  'north-shore': 'asterwake',
  asterwake: 'north-shore',
}

function ferrymanIdentity(
  ferry?: WorldFerryView,
  dockSectorId?: string,
  keeper?: string,
  isola = false,
) {
  const [mainland, north, asterwake] = publicFerryTerminals(isola)
  const regionalName = ferry?.passage?.skipper ?? ferry?.isolaTerminal?.keeper ?? keeper
  if (regionalName) {
    const appearances = Object.values(ferrymen)
    const variant =
      [...regionalName].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % appearances.length
    return {
      name: `${regionalName} (Ferryman)`,
      imageUrl: compileAppearanceManifest(authoredAppearance(appearances[variant]!.character, 1)!)
        .neutralUrl,
    }
  }
  const departure = ferry?.passage?.direction
  const port: FerryPort =
    departure === 'outbound'
      ? 'mainland'
      : departure === 'return'
        ? 'uncharted'
        : departure === 'asterwake-outbound'
          ? 'north-shore'
          : departure === 'asterwake-return'
            ? 'asterwake'
            : (ferry?.port ??
              (dockSectorId === north.dock.sectorId
                ? 'north-shore'
                : dockSectorId === asterwake.dock.sectorId
                  ? 'asterwake'
                  : dockSectorId === mainland.dock.sectorId
                    ? 'mainland'
                    : 'uncharted'))
  const crew = ferrymen[port]
  return {
    name: `${crew.name} (Ferryman)`,
    imageUrl: compileAppearanceManifest(authoredAppearance(crew.character, 1)!).neutralUrl,
  }
}

function portName(ferry: WorldFerryView) {
  return (
    ferry.isolaTerminal?.name ?? (ferry.port ? FERRY_TERMINAL_NAMES[ferry.port] : 'Ferry crossing')
  )
}

export function ferrymanTopic(
  ferry: WorldFerryView | undefined,
  serverNow: number,
): WorldInteraction | null {
  if (!ferry || (!ferry.port && !ferry.passage && !ferry.isolaServices?.length)) return null
  const { passage, ticket } = ferry
  const crew = ferrymanIdentity(ferry)
  const body = passage
    ? serverNow < passage.departureAt
      ? 'You’re aboard. You can step back onto the dock and reboard before we leave.'
      : 'We’re underway. You can walk the deck while we make the crossing.'
    : ticket && ticket.departureAt > serverNow
      ? serverNow < ferryBoardingOpens(ticket.departureAt, ticket.direction)
        ? 'Your place is booked. You can cancel it to choose another sailing.'
        : ticket.canBoard
          ? 'Boarding is open. Get aboard before the countdown ends.'
          : 'Boarding is open at your departure terminal. Return there before it sails.'
      : 'Choose a destination to reserve your place.'
  return {
    id: FERRY_CONVERSATION_ID,
    objectiveId: FERRY_CONVERSATION_ID,
    speakerId: FERRY_CONVERSATION_ID,
    speaker: crew.name,
    title: portName(ferry),
    body,
    portraitUrl: crew.imageUrl,
    actionId: null,
    actionLabel: null,
    progress: 'completed',
  }
}

export function ferryStatus(ferry: WorldFerryView, now: number) {
  const passage = ferry.passage
  if (passage) {
    if (now < passage.departureAt) {
      return {
        label: 'Boarded · departs in',
        at: passage.departureAt,
        action: 'leave-ferry',
      } as const
    }
    if (now < passage.arrivalAt) {
      return { label: 'Underway · arrives in', at: passage.arrivalAt, action: null } as const
    }
    return { label: 'Arriving…', at: null, action: null } as const
  }
  if (ferry.ticket && now < ferry.ticket.departureAt) {
    const opensAt = ferryBoardingOpens(ferry.ticket.departureAt, ferry.ticket.direction)
    if (now < opensAt) return { label: 'Boarding opens in', at: opensAt, action: null } as const
    return {
      label: ferry.ticket.canBoard ? 'Boarding open · departs in' : 'Reserved · departs in',
      at: ferry.ticket.departureAt,
      action: ferry.ticket.canBoard ? 'board-ferry' : null,
    } as const
  }
  const regional = ferry.isolaServices?.find((service) => service.departureAt > now)
  if (
    regional &&
    (ferry.nextDepartureAt === null ||
      now >= ferry.nextDepartureAt ||
      regional.departureAt < ferry.nextDepartureAt)
  )
    return { label: 'Next departure in', at: regional.departureAt, action: null } as const
  if (!ferry.port) return { label: '', at: null, action: null } as const
  if (ferry.nextDepartureAt === null)
    return { label: 'Ferry timetable unavailable', at: null, action: null } as const
  if (now >= ferry.nextDepartureAt)
    return { label: 'Sailing departed', at: null, action: null } as const
  return {
    label: 'Next departure in',
    at: ferry.nextDepartureAt,
    action: 'buy-ferry-boarding',
  } as const
}

export function worldViewWithFerryman(
  view: WorldView,
  positionSectorId = view.position.sectorId,
): WorldView {
  const sector =
    view.sectors.find((candidate) => candidate.id === positionSectorId && candidate.ferryDock) ??
    view.sectors.find((candidate) => candidate.ferryDock)
  const dock = sector?.ferryDock
  const position = view.ferry?.passage
    ? { ...FERRYMAN_DECK_POSITION, sectorId: view.position.sectorId }
    : dock
      ? {
          x: dock.x,
          y: dock.y,
          sectorId: sector.id,
        }
      : null
  if (!position) return view
  return {
    ...view,
    npcs: [
      ...(view.npcs ?? []),
      {
        id: FERRY_CONVERSATION_ID,
        ...ferrymanIdentity(
          view.ferry,
          sector?.id,
          dock?.keeper,
          view.geography === 'isola-archipelago-v1',
        ),
        position,
        interactionRadius: 1,
      },
    ],
  }
}

export function formatFerryCountdown(at: number, now: number) {
  const seconds = Math.ceil(Math.max(0, at - now) / 1_000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function useFerryClock(serverNow: number) {
  const [sample, setSample] = useState({ serverNow, now: serverNow })
  useEffect(() => {
    const started = performance.now()
    const interval = window.setInterval(() => {
      setSample({ serverNow, now: serverNow + performance.now() - started })
    }, 250)
    return () => window.clearInterval(interval)
  }, [serverNow])
  return sample.serverNow === serverNow ? sample.now : serverNow
}

export function WorldFerryStation({
  ferry,
  serverNow,
  disabled,
  showPort = true,
  onTalk,
}: {
  ferry: WorldFerryView
  serverNow: number
  disabled: boolean
  showPort?: boolean
  onTalk: MouseEventHandler<HTMLButtonElement>
}) {
  const now = useFerryClock(serverNow)
  const status = ferryStatus(ferry, now)
  const statusId = useId()
  const ticketActive = ferry.ticket && now < ferry.ticket.departureAt
  const atPort = Boolean(ferry.port || ferry.isolaServices?.length)
  if (!ferry.passage && !ticketActive && (!showPort || !atPort)) return null
  const canTalk = Boolean(ferry.passage || (showPort && atPort))
  const name = ferry.passage ? 'Ferry crossing' : ticketActive ? 'Ferry boarding' : portName(ferry)
  const details = (
    <span className={styles.stationCopy}>
      <strong>{name}</strong>
      <span className={styles.stationStatus} id={statusId}>
        {status.label}{' '}
        {status.at !== null ? <time>{formatFerryCountdown(status.at, now)}</time> : null}
      </span>
    </span>
  )
  return (
    <section className={styles.station} aria-label="Ferry station">
      {canTalk ? (
        <button
          type="button"
          className={styles.stationCard}
          aria-label={`${name}. Talk to ${ferrymanIdentity(ferry).name}`}
          aria-haspopup="dialog"
          aria-describedby={statusId}
          disabled={disabled}
          onClick={onTalk}
        >
          {details}
          <span className={styles.stationArrow} aria-hidden="true">
            →
          </span>
        </button>
      ) : (
        <div className={styles.stationCard}>{details}</div>
      )}
    </section>
  )
}

export function FerryDialogueAction({
  ferry,
  serverNow,
  busy,
  onCommand,
}: {
  ferry: WorldFerryView
  serverNow: number
  busy: boolean
  onCommand: (intent: FerryIntent) => void
}) {
  const now = useFerryClock(serverNow)
  const status = ferryStatus(ferry, now)
  const ticket = ferry.ticket
  const booked = Boolean(ticket && now < ticket.departureAt)
  const serviceId = isIsolaFerryDirection(ticket?.direction)
    ? ticket!.direction.split(':')[1]
    : undefined
  const [confirmCancel, setConfirmCancel] = useState(false)
  const options = [
    ...(ferry.port && ferry.nextDepartureAt !== null
      ? [
          {
            destination:
              ferry.port === 'mainland'
                ? 'Uncharted Lands · Veilwatch Ferry Terminal'
                : FERRY_TERMINAL_NAMES[legacyDestinations[ferry.port]],
            departureAt: ferry.nextDepartureAt,
            direction: FERRY_DIRECTIONS[ferry.port],
            serviceId: undefined,
          },
        ]
      : []),
    ...(ferry.isolaServices ?? []),
  ]
    .filter(({ departureAt }) => departureAt > now)
    .sort((a, b) => a.departureAt - b.departureAt)
  const book = ({ departureAt, serviceId }: (typeof options)[number]) =>
    onCommand({ kind: 'buy-ferry-boarding', departureAt, ...(serviceId ? { serviceId } : {}) })
  return (
    <div className={styles.sailings}>
      <span className={styles.dialogueStatus}>
        {status.label}{' '}
        {status.at !== null ? <time>{formatFerryCountdown(status.at, now)}</time> : null}
      </span>
      {status.action === 'board-ferry' || status.action === 'leave-ferry' ? (
        <button
          type="button"
          className={styles.primary}
          disabled={busy}
          onClick={() => {
            if (status.action === 'leave-ferry') onCommand({ kind: 'leave-ferry' })
            else if (ticket)
              onCommand({
                kind: 'board-ferry',
                departureAt: ticket.departureAt,
                ...(serviceId ? { serviceId } : {}),
              })
          }}
        >
          {status.action === 'leave-ferry' ? 'Disembark' : 'Board ferry'}
        </button>
      ) : null}
      {booked && ticket && !ferry.passage ? (
        confirmCancel ? (
          <div className={styles.cancelActions}>
            <p>Cancel this booking? No refund will be issued.</p>
            <button
              className={styles.primary}
              type="button"
              disabled={busy}
              onClick={() => {
                onCommand({
                  kind: 'cancel-ferry-booking',
                  departureAt: ticket.departureAt,
                  direction: ticket.direction,
                })
                setConfirmCancel(false)
              }}
            >
              Confirm cancellation
            </button>
            <button
              className={styles.secondary}
              type="button"
              onClick={() => setConfirmCancel(false)}
            >
              Keep booking
            </button>
          </div>
        ) : (
          <button
            className={styles.secondary}
            type="button"
            disabled={busy}
            onClick={() => setConfirmCancel(true)}
          >
            Cancel booking
          </button>
        )
      ) : null}
      {!booked && !ferry.passage && options.length ? (
        <ul className={styles.destinations} aria-label="Ferry destinations">
          {options.map((option) => {
            const timetable = ferryTimetable(option.direction)
            return (
              <li key={option.direction}>
                <button
                  type="button"
                  disabled={busy}
                  className={styles.destination}
                  onClick={() => book(option)}
                >
                  <span>
                    <strong>{option.destination}</strong>
                    <small>
                      {timetable.durationMs / 60_000} min crossing · {timetable.boardingMs / 60_000}{' '}
                      min boarding
                    </small>
                  </span>
                  <time>{formatFerryCountdown(option.departureAt, now)}</time>
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
      {!booked && !ferry.passage && ferry.connections?.length ? (
        <details className={styles.connections}>
          <summary>More destinations</summary>
          <ul className={styles.destinations} aria-label="Connecting ferry destinations">
            {ferry.connections.map((connection) => {
              const sailing = options.find(
                ({ direction }) => direction === connection.firstDirection,
              )
              return (
                <li key={connection.destination} className={styles.connection}>
                  <strong>{connection.destination}</strong>
                  {connection.via.length ? <small>Via {connection.via.join(' → ')}</small> : null}
                  {connection.walk ? (
                    <small>
                      Walk from {connection.walk.from} to {connection.walk.to}.
                    </small>
                  ) : null}
                  {connection.uncharted ? (
                    <small>
                      {UNCHARTED_FERRY_TIMETABLE.durationMs / 60_000} min Uncharted crossing ·{' '}
                      {UNCHARTED_FERRY_TIMETABLE.boardingMs / 60_000} min boarding
                    </small>
                  ) : null}
                  {sailing ? (
                    <button type="button" disabled={busy} onClick={() => book(sailing)}>
                      Book first leg to {sailing.destination}
                    </button>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </details>
      ) : null}
    </div>
  )
}
