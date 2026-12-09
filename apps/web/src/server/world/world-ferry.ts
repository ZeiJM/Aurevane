import 'server-only'
import {
  coastalFerryTicketSector,
  publicFerryTerminals,
  FERRY_ASTERWAKE_DOCK,
  FERRY_DIRECTIONS,
  FERRY_TERMINAL_NAMES,
  isIsolaFerryDirection,
  isolaFerryOffset,
  nearFerryDock,
  ferryBoardingOpens,
  nextFerryDeparture,
  nextFerryDepartureAtOffset,
  type FerryConnection,
  type FerryDirection,
  type FerryPort,
  type IsolaFerryOption,
  type IsolaFerryLane,
  type WorldFerryView,
} from '@/world/ferry'
import { STEP_MS } from '@/world/catalog'
import type { WorldPosition, WorldSector, WorldState } from '@/world/types'
import { archipelagoLocalTile, archipelagoTerminalName } from '@/world/archipelago-atlas'
import { archipelagoTileIndex } from '@/world/archipelago-geography'
import { parseVoidSectorId } from '@/world/void-realms'
import { voidRealmFerryDock } from './void-realms'
import { WARPED_CONTINENT_LANDING } from './warped-continent'
import { isolaAtlas, isolaGeography } from './world-layout'

const [{ dock: mainlandDock }, { dock: northDock }] = publicFerryTerminals(isolaGeography)

let regionalNetwork: ReturnType<typeof buildRegionalNetwork> | undefined
let chartLanes: readonly IsolaFerryLane[] | undefined
let portDirectory: Map<string, FerryConnection[]> | undefined
const portIds: Record<FerryPort, string> = {
  mainland: 'lantern-quay-terminal',
  'north-shore': 'greywake-terminal',
  asterwake: 'gildtide-terminal',
  uncharted: 'veilwatch-terminal',
}
export function publicIsolaFerryLanes() {
  const atlas = isolaAtlas()
  if (!atlas) return
  return (chartLanes ??= atlas.ferries.crossings.map(
    ({ id, skipper, lane, approachTiles }, index) => ({
      id,
      skipper,
      offset: isolaFerryOffset(index),
      tiles: lane.map((tile) => archipelagoTileIndex(tile).toString(36).padStart(4, '0')).join(''),
      approachTiles,
    }),
  ))
}
function buildRegionalNetwork() {
  const atlas = isolaAtlas()
  const terminals = new Map<string, { name: string; keeper?: string; dock: WorldPosition }>()
  if (!atlas) return { terminals, crossings: [] }
  const terminalNames: Readonly<Record<string, string>> = {
    'gildtide-terminal': FERRY_TERMINAL_NAMES.asterwake,
    'greywake-terminal': FERRY_TERMINAL_NAMES['north-shore'],
    'lantern-quay-terminal': FERRY_TERMINAL_NAMES.mainland,
  }
  const terminalSectors = new Map(
    atlas.sectors
      .filter((sector) => sector.ferryDock)
      .map((sector) => [`${sector.atlasColumn}:${sector.atlasRow}`, sector]),
  )
  for (const [id, terminal] of atlas.ferries.terminals) {
    if ('dock' in terminal) {
      terminals.set(id, { name: terminalNames[id]!, dock: terminal.dock })
      continue
    }
    const { column, row } = archipelagoLocalTile(terminal.terminal)
    const sector = terminalSectors.get(`${column}:${row}`)!
    const { x, y } = sector.ferryDock!
    terminals.set(id, {
      name: archipelagoTerminalName(id),
      keeper: terminal.keeper,
      dock: { sectorId: sector.id, x, y },
    })
  }
  return { terminals, crossings: atlas.ferries.crossings }
}

function buildPortDirectory(network: ReturnType<typeof buildRegionalNetwork>) {
  const names = new Map(Array.from(network.terminals, ([id, terminal]) => [id, terminal.name]))
  for (const port of Object.keys(portIds) as FerryPort[]) {
    names.set(portIds[port], FERRY_TERMINAL_NAMES[port])
  }
  const uncharted = portIds.uncharted
  type Leg = { to: string; direction: FerryDirection | null }
  const links = new Map<string, Leg[]>()
  function connect(a: string, b: string, forward: Leg['direction'], reverse: Leg['direction']) {
    links.set(a, [...(links.get(a) ?? []), { to: b, direction: forward }])
    links.set(b, [...(links.get(b) ?? []), { to: a, direction: reverse }])
  }
  connect(portIds.mainland, uncharted, 'outbound', 'return')
  connect(portIds['north-shore'], portIds.asterwake, 'asterwake-outbound', 'asterwake-return')
  for (const { id, ports } of network.crossings) {
    connect(ports[0], ports[1], `isola:${id}:forward`, `isola:${id}:reverse`)
  }
  // Greywake and Lantern Quay share a walkable island. No ticket or new
  // authority is needed to get from the regional ferries to the Void service.
  connect(portIds.mainland, portIds['north-shore'], null, null)

  return new Map(
    Array.from(names.keys(), (origin) => {
      const reached = new Set([origin])
      const queue: { to: string; path: Leg[] }[] = [{ to: origin, path: [] }]
      const connections: FerryConnection[] = []
      for (const { to, path } of queue) {
        for (const leg of links.get(to) ?? []) {
          if (reached.has(leg.to)) continue
          reached.add(leg.to)
          const next = [...path, leg]
          queue.push({ to: leg.to, path: next })
          if (path.length || leg.direction === null) {
            const walking = next.findIndex(({ direction }) => direction === null)
            connections.push({
              destination: names.get(leg.to)!,
              via: path.map((entry) => names.get(entry.to)!),
              firstDirection: next[0]!.direction,
              uncharted: origin === uncharted || leg.to === uncharted,
              ...(walking >= 0
                ? {
                    walk: {
                      from: names.get(next[walking - 1]?.to ?? origin)!,
                      to: names.get(next[walking]!.to)!,
                    },
                  }
                : {}),
            })
          }
        }
      }
      return [origin, connections.sort((a, b) => a.destination.localeCompare(b.destination, 'en'))]
    }),
  )
}

const shipRows = [
  '~~~~~~~~~~~~~',
  '~~~~~~s~~~~~~',
  '~~~sssssss~~~',
  '~~s##ssssss~~',
  '~sssssssssss~',
  '~~sssssssss~~',
  '~~~sssss#s~~~',
  '~~~~~~s~~~~~~',
  '~~~~~~~~~~~~~',
] as const

export function ferryDeckSector(id: string): WorldSector | null {
  const trip = /^ferry:(.+):[1-9]\d{9,15}$/.exec(id)?.[1]
  if (
    !trip ||
    (!Object.values(FERRY_DIRECTIONS).some((direction) => direction === trip) &&
      !(isIsolaFerryDirection(trip) && isolaAtlas()))
  )
    return null
  return {
    id,
    name: 'Ferry Deck',
    coordinate: 'At sea',
    regionId: 'hollow-coast',
    art: null,
    east: 0,
    north: 0,
    rows: shipRows,
    roads: [],
    stepMs: STEP_MS,
    charted: false,
    landmarks: [
      { id: 'ferry-stern', name: 'Stern cabin', kind: 'waystone', x: 3, y: 3 },
      { id: 'ferry-mast', name: 'Foremast', kind: 'waystone', x: 8, y: 6 },
    ],
  }
}

export function worldFerryDock(sectorId: string) {
  if (sectorId === mainlandDock.sectorId) return { ...mainlandDock, shoreSide: 'south' } as const
  if (sectorId === northDock.sectorId) return { ...northDock, shoreSide: 'north' } as const
  if (sectorId === FERRY_ASTERWAKE_DOCK.sectorId)
    return { ...FERRY_ASTERWAKE_DOCK, shoreSide: 'south' } as const
  if (sectorId === WARPED_CONTINENT_LANDING.sectorId)
    return { ...WARPED_CONTINENT_LANDING, shoreSide: 'south' } as const
  const realm = parseVoidSectorId(sectorId)
  if (!realm) return null
  const dock = voidRealmFerryDock(realm.realmId)
  return dock.sectorId === sectorId ? dock : null
}

export function projectWorldFerry(state: WorldState, now: number): WorldFerryView | undefined {
  const network = (regionalNetwork ??= buildRegionalNetwork())
  if (state.ferry) {
    const { direction, departureAt, arrivalAt } = state.ferry
    const skipper = isIsolaFerryDirection(direction)
      ? network.crossings.find((crossing) => crossing.id === direction.split(':')[1])?.skipper
      : undefined
    return {
      port: null,
      nextDepartureAt: null,
      fareCrowns: 0,
      passage: { direction, departureAt, arrivalAt, ...(skipper ? { skipper } : {}) },
    }
  }
  const dock = state.route.length ? null : worldFerryDock(state.position.sectorId)
  const port =
    !dock || !nearFerryDock(state.position, dock)
      ? null
      : dock.sectorId === mainlandDock.sectorId
        ? 'mainland'
        : dock.sectorId === northDock.sectorId
          ? 'north-shore'
          : dock.sectorId === FERRY_ASTERWAKE_DOCK.sectorId
            ? 'asterwake'
            : 'uncharted'
  const nextDepartureAt = port ? nextFerryDeparture(port, now) : null
  const regionalTerminal = state.route.length
    ? undefined
    : Array.from(network.terminals).find(([, terminal]) =>
        nearFerryDock(state.position, terminal.dock),
      )
  const services: IsolaFerryOption[] = []
  if (regionalTerminal) {
    for (const [index, crossing] of network.crossings.entries()) {
      const side = crossing.ports.findIndex((terminal) => terminal === regionalTerminal[0])
      if (side < 0) continue
      const direction = side === 0 ? 'forward' : 'reverse'
      const offset = isolaFerryOffset(index, side === 1)
      services.push({
        serviceId: crossing.id,
        direction: `isola:${crossing.id}:${direction}`,
        destination: network.terminals.get(crossing.ports[1 - side]!)!.name,
        skipper: crossing.skipper,
        departureAt: nextFerryDepartureAtOffset(now, offset),
      })
    }
    services.sort((a, b) => a.departureAt - b.departureAt)
  }
  const regional = services.length
    ? {
        isolaServices: services,
        ...(regionalTerminal?.[1].keeper
          ? {
              isolaTerminal: { name: regionalTerminal[1].name, keeper: regionalTerminal[1].keeper },
            }
          : {}),
      }
    : {}
  const origin = regionalTerminal?.[0] ?? (port ? portIds[port] : null)
  const connections = origin
    ? (portDirectory ??= buildPortDirectory(network)).get(origin)
    : undefined
  const directory = connections?.length ? { connections } : {}
  const ticket = state.ferryTicket
  if (ticket && now < ticket.departureAt) {
    const ticketSector = isolaGeography ? coastalFerryTicketSector(ticket) : ticket.sectorId
    const canBoardHere = isIsolaFerryDirection(ticket.direction)
      ? state.position.sectorId === ticketSector &&
        services.some((service) => service.direction === ticket.direction)
      : !!port && FERRY_DIRECTIONS[port] === ticket.direction && dock?.sectorId === ticketSector
    return {
      port,
      nextDepartureAt,
      fareCrowns: 0,
      ...regional,
      ...directory,
      ticket: {
        direction: ticket.direction,
        departureAt: ticket.departureAt,
        canBoard: canBoardHere && now >= ferryBoardingOpens(ticket.departureAt, ticket.direction),
      },
    }
  }
  if (port || services.length)
    return { port, nextDepartureAt, fareCrowns: 0, ...regional, ...directory }
}
