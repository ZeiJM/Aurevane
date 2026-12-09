import type { WorldPosition } from './types'
import { WORLD_MAP_WIDTH } from './topology'

export const REGULAR_FERRY_TIMETABLE = {
  intervalMs: 600_000,
  boardingMs: 120_000,
  durationMs: 180_000,
}
export const UNCHARTED_FERRY_TIMETABLE = {
  intervalMs: 1_200_000,
  boardingMs: 300_000,
  durationMs: 300_000,
}
// The Uncharted aliases are used by tests and the two-port voyage chart.
export const FERRY_CIRCUIT_MS = UNCHARTED_FERRY_TIMETABLE.intervalMs
export const FERRY_BOARDING_MS = UNCHARTED_FERRY_TIMETABLE.boardingMs
export const FERRY_DURATION_MS = UNCHARTED_FERRY_TIMETABLE.durationMs
export const FERRY_CONVERSATION_ID = 'world-ferryman'
export const FERRYMAN_DECK_POSITION = { x: 4, y: 4 } as const
export const FERRY_RETURN_OFFSET_MS = FERRY_DURATION_MS + FERRY_BOARDING_MS
export const FERRY_MAINLAND_DOCK = { sectorId: 'atlas:126:33', x: 6, y: 8 } as const
export const FERRY_NORTH_DOCK = { sectorId: 'atlas:126:30', x: 6, y: 0 } as const
export const FERRY_ASTERWAKE_DOCK = { sectorId: 'atlas:4:15', x: 6, y: 8 } as const
export const ISOLA_FERRY_MAINLAND_DOCK = { sectorId: 'atlas:126:35', x: 3, y: 0 } as const
export const ISOLA_FERRY_NORTH_DOCK = { sectorId: 'atlas:126:29', x: 8, y: 2 } as const
export const FERRY_TERMINAL_NAMES = {
  mainland: 'Lantern Quay Ferry Terminal',
  'north-shore': 'Greywake Ferry Terminal',
  asterwake: 'Gildtide Ferry Terminal',
  uncharted: 'Veilwatch Ferry Terminal',
} as const
export const FERRY_TERMINAL_NAME = FERRY_TERMINAL_NAMES.mainland
export const PUBLIC_FERRY_TERMINALS = [
  { dock: FERRY_MAINLAND_DOCK, name: FERRY_TERMINAL_NAMES.mainland },
  { dock: FERRY_NORTH_DOCK, name: FERRY_TERMINAL_NAMES['north-shore'] },
  { dock: FERRY_ASTERWAKE_DOCK, name: FERRY_TERMINAL_NAMES.asterwake },
] as const
export function publicFerryTerminals(isola: boolean) {
  if (!isola) return PUBLIC_FERRY_TERMINALS
  return [
    { dock: ISOLA_FERRY_MAINLAND_DOCK, name: FERRY_TERMINAL_NAMES.mainland },
    { dock: ISOLA_FERRY_NORTH_DOCK, name: FERRY_TERMINAL_NAMES['north-shore'] },
    PUBLIC_FERRY_TERMINALS[2],
  ] as const
}
export function coastalFerryTicketSector(ticket: FerryTicket): string {
  if (ticket.direction === 'outbound' && ticket.sectorId === FERRY_MAINLAND_DOCK.sectorId)
    return ISOLA_FERRY_MAINLAND_DOCK.sectorId
  if (
    (ticket.direction === 'asterwake-outbound' ||
      ticket.direction === 'isola:starfall-to-greywake:reverse') &&
    ticket.sectorId === FERRY_NORTH_DOCK.sectorId
  )
    return ISOLA_FERRY_NORTH_DOCK.sectorId
  return ticket.sectorId
}
export const FERRY_TERMINAL_LANDMARK = 'mainland-ferry-terminal'
export const FERRYMAN_PORTRAIT = '/media/art/world/runtime/ferryman-portrait-v02.webp'
export const FERRYMAN_SPRITE = '/media/art/world/runtime/ferryman-sprite-v01.webp'

export type FerryPort = 'mainland' | 'uncharted' | 'north-shore' | 'asterwake'
export type FerryShoreSide = 'south' | 'west' | 'north' | 'east'
export const FERRY_JETTY_MAX_TILES = 4
export const FERRY_SHORE_VECTOR: Readonly<Record<FerryShoreSide, { x: number; y: number }>> = {
  north: { x: 0, y: -1 },
  south: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
  east: { x: 1, y: 0 },
}

export function ferryJettyTiles(
  shore: { x: number; y: number },
  side: FerryShoreSide,
  isSea: (point: { x: number; y: number }) => boolean,
) {
  const normal = FERRY_SHORE_VECTOR[side]
  const deck: { x: number; y: number }[] = []
  for (let step = 1; step <= FERRY_JETTY_MAX_TILES; step++) {
    const point = { x: shore.x + normal.x * step, y: shore.y + normal.y * step }
    if (!isSea(point)) break
    deck.push(point)
  }
  return deck
}
export type LegacyFerryDirection = 'outbound' | 'return' | 'asterwake-outbound' | 'asterwake-return'
export type IsolaFerryDirection = `isola:${string}:${'forward' | 'reverse'}`
export type FerryDirection = LegacyFerryDirection | IsolaFerryDirection

export const FERRY_DIRECTIONS: Readonly<Record<FerryPort, LegacyFerryDirection>> = {
  mainland: 'outbound',
  uncharted: 'return',
  'north-shore': 'asterwake-outbound',
  asterwake: 'asterwake-return',
}

export function ferryTimetable(direction?: FerryDirection) {
  return direction === 'outbound' || direction === 'return'
    ? UNCHARTED_FERRY_TIMETABLE
    : REGULAR_FERRY_TIMETABLE
}

/** The new timetable uses :30 departures so stored old voyages never share a trip ID. */
export function ferryTicketBoardingMs(direction: FerryDirection, departureAt: number) {
  return departureAt % 60_000 === 0 ? 600_000 : ferryTimetable(direction).boardingMs
}

export interface FerryPassage {
  direction: FerryDirection
  departureAt: number
  arrivalAt: number
}

export interface FerryTicket {
  direction: FerryDirection
  departureAt: number
  sectorId: string
}

export type FerryIntent =
  | { kind: 'buy-ferry-boarding'; departureAt: number; serviceId?: string }
  | { kind: 'board-ferry'; departureAt: number; serviceId?: string }
  | { kind: 'leave-ferry' }
  | { kind: 'cancel-ferry-booking'; departureAt: number; direction: FerryDirection }

export interface WorldFerryView {
  port: FerryPort | null
  nextDepartureAt: number | null
  fareCrowns: 0
  passage?: FerryPassage & { skipper?: string }
  ticket?: Omit<FerryTicket, 'sectorId'> & { canBoard: boolean }
  isolaServices?: readonly IsolaFerryOption[]
  isolaTerminal?: { name: string; keeper: string }
  connections?: readonly FerryConnection[]
}

/** A destination reached by changing ferries or walking between terminals. */
export interface FerryConnection {
  destination: string
  via: readonly string[]
  firstDirection: FerryDirection | null
  uncharted: boolean
  walk?: { from: string; to: string }
}

export interface IsolaFerryOption {
  serviceId: string
  direction: IsolaFerryDirection
  destination: string
  skipper: string
  departureAt: number
}

/** Public chart presentation. Four base-36 digits per water-only world tile. */
export interface IsolaFerryLane {
  id: string
  skipper: string
  offset: number
  tiles: string
  /** Number of route edges inside the harbor at each end, in tile order. */
  approachTiles?: readonly [number, number]
}

export function isolaFerryOffset(index: number, reverse = false) {
  const { intervalMs, durationMs, boardingMs } = REGULAR_FERRY_TIMETABLE
  return (150_000 + index * 420_000 + (reverse ? durationMs + boardingMs : 0)) % intervalMs
}

export function projectIsolaVessel(lane: IsolaFerryLane, now: number) {
  const { intervalMs, durationMs, boardingMs } = REGULAR_FERRY_TIMETABLE
  const forward = nextFerryDepartureAtOffset(now, lane.offset) - intervalMs
  const reverse =
    nextFerryDepartureAtOffset(now, (lane.offset + durationMs + boardingMs) % intervalMs) -
    intervalMs
  const departureAt = Math.max(forward, reverse)
  const fraction = (now - departureAt) / durationMs
  if (fraction >= 1) return
  const last = lane.tiles.length / 4 - 1
  const direction = departureAt === forward ? 'forward' : 'reverse'
  const segment = (direction === 'forward' ? fraction : 1 - fraction) * last
  const start = Math.floor(segment)
  const end = Math.ceil(segment)
  const cellAt = (index: number) => parseInt(lane.tiles.slice(index * 4, index * 4 + 4), 36)
  const a = cellAt(start)
  const b = cellAt(end)
  const startX = a % WORLD_MAP_WIDTH
  const rawX = (b % WORLD_MAP_WIDTH) - startX
  const dx = Math.abs(rawX) > 1 ? rawX - Math.sign(rawX) * WORLD_MAP_WIDTH : rawX
  const startY = Math.floor(a / WORLD_MAP_WIDTH)
  const dy = Math.floor(b / WORLD_MAP_WIDTH) - startY
  const ratio = segment - start
  const x = ((startX + ratio * dx + WORLD_MAP_WIDTH) % WORLD_MAP_WIDTH) + 0.5
  const y = startY + ratio * dy + 0.5
  // The surveyed lane uses individual cells. Aim along several of them so
  // stepped diagonals do not turn the vessel on every other tile.
  const behind = cellAt(Math.max(0, start - 3))
  const ahead = cellAt(Math.min(last, end + 3))
  const headingX = (ahead % WORLD_MAP_WIDTH) - (behind % WORLD_MAP_WIDTH)
  const wrappedHeadingX = headingX - Math.round(headingX / WORLD_MAP_WIDTH) * WORLD_MAP_WIDTH
  const sign = direction === 'forward' ? 1 : -1
  const heading = {
    x: wrappedHeadingX * sign,
    y: (Math.floor(ahead / WORLD_MAP_WIDTH) - Math.floor(behind / WORLD_MAP_WIDTH)) * sign,
  }
  return {
    x,
    y,
    heading,
    progress: fraction,
    berthing:
      !lane.approachTiles ||
      segment < lane.approachTiles[0] ||
      segment > last - lane.approachTiles[1],
    trip: `ferry:isola:${lane.id}:${direction}:${departureAt}`,
  }
}

export function isIsolaServiceId(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 32 && /^[a-z]+(?:-[a-z]+)+$/.test(value)
}

export function isIsolaFerryDirection(value: string | undefined): value is IsolaFerryDirection {
  const parts = value?.split(':')
  return (
    parts?.length === 3 &&
    parts[0] === 'isola' &&
    isIsolaServiceId(parts[1]) &&
    (parts[2] === 'forward' || parts[2] === 'reverse')
  )
}

export function isFerryDirection(value: unknown): value is FerryDirection {
  return (
    typeof value === 'string' &&
    (Object.values(FERRY_DIRECTIONS).some((direction) => direction === value) ||
      isIsolaFerryDirection(value))
  )
}

export function nextFerryDeparture(port: FerryPort, now: number): number {
  const { intervalMs, durationMs, boardingMs } = ferryTimetable(FERRY_DIRECTIONS[port])
  const reverse = port === 'uncharted' || port === 'asterwake'
  const offset =
    (port === 'north-shore' || port === 'asterwake' ? 390_000 : 90_000) +
    (reverse ? durationMs + boardingMs : 0)
  return nextFerryDepartureAtOffset(now, offset % intervalMs, intervalMs)
}

export function nextFerryDepartureAtOffset(
  now: number,
  offset: number,
  intervalMs = REGULAR_FERRY_TIMETABLE.intervalMs,
) {
  return (Math.floor((now - offset) / intervalMs) + 1) * intervalMs + offset
}

export function ferryBoardingOpens(departureAt: number, direction: FerryDirection) {
  return departureAt - ferryTicketBoardingMs(direction, departureAt)
}

/** Public timetable. The private crossing uses a masked cartographic endpoint. */
export function projectWorldFerries(now: number): readonly FerryPassage[] {
  return (Object.keys(FERRY_DIRECTIONS) as FerryPort[]).flatMap((port) => {
    const direction = FERRY_DIRECTIONS[port]
    const { intervalMs, durationMs } = ferryTimetable(direction)
    const departureAt = nextFerryDeparture(port, now) - intervalMs
    const arrivalAt = departureAt + durationMs
    return now < arrivalAt ? [{ direction, departureAt, arrivalAt }] : []
  })
}

export function ferryAtPort(port: FerryPort, now: number) {
  const direction = FERRY_DIRECTIONS[port]
  const { boardingMs } = ferryTimetable(direction)
  return nextFerryDeparture(port, now) - now <= boardingMs
}

export function isFerryTerminalLandmark(id: string) {
  return id === FERRY_TERMINAL_LANDMARK || id.endsWith(':ferry-terminal')
}

export function nearFerryDock(position: WorldPosition, dock: WorldPosition): boolean {
  return (
    position.sectorId === dock.sectorId &&
    Math.abs(position.x - dock.x) + Math.abs(position.y - dock.y) <= 1
  )
}
