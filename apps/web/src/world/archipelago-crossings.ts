import {
  ARCHIPELAGO_COLUMNS,
  ARCHIPELAGO_ROWS,
  archipelagoIslandAt,
  archipelagoTile,
  archipelagoTileIndex,
  type ArchipelagoTile,
} from './archipelago-geography'
import { FERRY_ASTERWAKE_DOCK, ISOLA_FERRY_MAINLAND_DOCK, ISOLA_FERRY_NORTH_DOCK } from './ferry'
import { GRID_HEIGHT, GRID_WIDTH } from './catalog'
import { ARCHIPELAGO_BRIDGES, archipelagoFerryUnderpass } from './archipelago-bridges'

const ports = {
  'wisteria-quay': { island: 'starfall', around: [39, 24], keeper: 'Maren Voss' },
  'frostmere-quay': { island: 'frostmere', around: [63, 20], keeper: 'Siv Rime' },
  'emberreach-quay': { island: 'emberreach', around: [86, 26], keeper: 'Oren Cinder' },
  'verdant-quay': { island: 'heartlands', around: [73, 36], keeper: 'Iona Reed' },
  'aureth-quay': { island: 'heartlands', around: [43, 31], keeper: 'Caro Vale' },
  'glasswind-quay': { island: 'glasswind', around: [37, 41], keeper: 'Nessa Sand' },
  'hollow-quay': { island: 'hollow', around: [76, 44], keeper: 'Jory Tide' },
  'umbral-quay': { island: 'umbral', around: [93, 47], keeper: 'Aven Flint' },
  'gildtide-terminal': { island: 'asterwake', dock: FERRY_ASTERWAKE_DOCK },
  'greywake-terminal': { island: 'lantern-quay', dock: ISOLA_FERRY_NORTH_DOCK },
  'lantern-quay-terminal': { island: 'lantern-quay', dock: ISOLA_FERRY_MAINLAND_DOCK },
  'morrow-quay': { island: 'morrow', around: [120, 6], keeper: 'Bryn Morrow' },
  'kestrel-quay': { island: 'kestrel', around: [16, 6], keeper: 'Tavin Gull' },
  'copperwake-quay': { island: 'copperwake', around: [11, 17], keeper: 'Mira Brass' },
  'lanternward-quay': { island: 'lanternward', around: [112, 44], keeper: 'Edda Wick' },
} as const

type PortId = keyof typeof ports

/** Two-way services. The established Asterwake and Uncharted services keep their IDs. */
export const ARCHIPELAGO_CROSSINGS = [
  { id: 'crown-to-starfall', ports: ['aureth-quay', 'wisteria-quay'], skipper: 'Vela Quill' },
  {
    id: 'starfall-to-frostmere',
    ports: ['wisteria-quay', 'frostmere-quay'],
    skipper: 'Halvor Rusk',
  },
  {
    id: 'frostmere-to-emberreach',
    ports: ['frostmere-quay', 'emberreach-quay'],
    skipper: 'Dara Venn',
  },
  { id: 'emberreach-to-verdant', ports: ['emberreach-quay', 'verdant-quay'], skipper: 'Nial Ash' },
  { id: 'crown-to-glasswind', ports: ['aureth-quay', 'glasswind-quay'], skipper: 'Safa Dune' },
  { id: 'verdant-to-hollow', ports: ['verdant-quay', 'hollow-quay'], skipper: 'Orla Bell' },
  { id: 'hollow-to-umbral', ports: ['hollow-quay', 'umbral-quay'], skipper: 'Perrin Mist' },
  {
    id: 'starfall-to-asterwake',
    ports: ['wisteria-quay', 'gildtide-terminal'],
    skipper: 'Mina North',
  },
  {
    id: 'starfall-to-greywake',
    ports: ['wisteria-quay', 'greywake-terminal'],
    skipper: 'Tomas Wake',
  },
  { id: 'gildtide-to-morrow', ports: ['gildtide-terminal', 'morrow-quay'], skipper: 'Bryn Morrow' },
  {
    id: 'gildtide-to-kestrel',
    ports: ['gildtide-terminal', 'kestrel-quay'],
    skipper: 'Tavin Gull',
  },
  {
    id: 'gildtide-to-copperwake',
    ports: ['gildtide-terminal', 'copperwake-quay'],
    skipper: 'Mira Brass',
  },
  { id: 'umbral-to-lanternward', ports: ['umbral-quay', 'lanternward-quay'], skipper: 'Edda Wick' },
] as const satisfies ReadonlyArray<{
  id: string
  ports: readonly [PortId, PortId]
  skipper: string
}>

const directions = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const

function onMap({ y }: ArchipelagoTile) {
  return y >= 0 && y < ARCHIPELAGO_ROWS
}

function adjoiningSea(land: Uint8Array, tile: ArchipelagoTile) {
  return directions
    .map(([dx, dy]) => ({ x: tile.x + dx, y: tile.y + dy }))
    .filter((next) => onMap(next) && land[archipelagoTileIndex(next)] === 0)
}

function coastalPort(land: Uint8Array, port: (typeof ports)[PortId]) {
  const radius = GRID_WIDTH * 4
  const seed =
    'around' in port
      ? archipelagoTile(port.around)
      : (() => {
          const [, c, r] = port.dock.sectorId.split(':')
          return {
            x: Number(c) * GRID_WIDTH + port.dock.x,
            y: Number(r) * GRID_HEIGHT + port.dock.y,
          }
        })()
  let bestDistance = Infinity
  let berth: { shore: ArchipelagoTile; sea: ArchipelagoTile } | undefined
  for (let y = seed.y - radius; y <= seed.y + radius; y++) {
    for (let x = seed.x - radius; x <= seed.x + radius; x++) {
      const distance = (seed.x - x) ** 2 + (seed.y - y) ** 2
      if (distance >= bestDistance) continue
      const shore = { x: (x + ARCHIPELAGO_COLUMNS) % ARCHIPELAGO_COLUMNS, y }
      if (!onMap(shore) || archipelagoIslandAt(land, shore) !== port.island) continue
      const sea = adjoiningSea(land, shore)[0]
      if (!sea) continue
      bestDistance = distance
      berth = { shore, sea: { ...sea, x: (sea.x + ARCHIPELAGO_COLUMNS) % ARCHIPELAGO_COLUMNS } }
    }
  }
  if (!berth) throw new Error(`No open-water berth for ${port.island}`)
  if ('dock' in port && (seed.x !== berth.shore.x || seed.y !== berth.shore.y))
    throw new Error(`Approved ferry dock is no longer on the coast: ${port.dock.sectorId}`)
  return { ...port, ...berth, terminal: berth.shore }
}

function createSeaRouter(land: Uint8Array) {
  // Allow room for the full traveling sprite and a tile of visible water.
  // Dilate the coast in two passes, including across the longitude seam.
  const margin = 4
  const horizontal = new Uint8Array(land.length)
  const coast = new Uint8Array(land.length)
  for (let y = 0; y < ARCHIPELAGO_ROWS; y++)
    for (let x = 0; x < ARCHIPELAGO_COLUMNS; x++) {
      const row = y * ARCHIPELAGO_COLUMNS
      for (let dx = -margin; dx <= margin; dx++)
        if (land[archipelagoTileIndex({ x: x + dx, y })]) {
          horizontal[row + x] = 1
          break
        }
    }
  for (let y = 0; y < ARCHIPELAGO_ROWS; y++)
    for (let x = 0; x < ARCHIPELAGO_COLUMNS; x++)
      for (let dy = -margin; dy <= margin; dy++)
        if (horizontal[(y + dy) * ARCHIPELAGO_COLUMNS + x]) {
          coast[y * ARCHIPELAGO_COLUMNS + x] = 1
          break
        }
  const previous = new Int32Array(land.length)
  const queue = new Int32Array(land.length)
  const find = (from: ArchipelagoTile, blocked: Uint8Array, reached: (cell: number) => boolean) => {
    const start = archipelagoTileIndex(from)
    if (!onMap(from) || blocked[start]) throw new Error('A ferry waypoint has no water clearance')
    previous.fill(0)
    previous[start] = -1
    queue[0] = start
    let end = 1
    for (let head = 0; head < end; head++) {
      const cell = queue[head]!
      if (reached(cell)) {
        const lane: ArchipelagoTile[] = []
        for (let index = cell; index !== start; index = previous[index]! - 1)
          lane.push({
            x: index % ARCHIPELAGO_COLUMNS,
            y: Math.floor(index / ARCHIPELAGO_COLUMNS),
          })
        return [from, ...lane.reverse()]
      }
      const x = cell % ARCHIPELAGO_COLUMNS
      const y = Math.floor(cell / ARCHIPELAGO_COLUMNS)
      for (const [dx, dy] of directions) {
        const next = { x: x + dx, y: y + dy }
        if (!onMap(next)) continue
        const index = archipelagoTileIndex(next)
        if (blocked[index] || previous[index]) continue
        previous[index] = cell + 1
        queue[end++] = index
      }
    }
    throw new Error('No continuous sea lane with clearance between these berths')
  }
  return {
    harbor: (from: ArchipelagoTile) => find(from, land, (cell) => coast[cell] === 0),
    openSea: (from: ArchipelagoTile, to: ArchipelagoTile) => {
      const finish = archipelagoTileIndex(to)
      if (!onMap(to) || coast[finish]) throw new Error('A ferry waypoint has no water clearance')
      return find(from, coast, (cell) => cell === finish)
    },
  }
}

export function buildArchipelagoFerries(land: Uint8Array) {
  const terminals = new Map(
    (Object.entries(ports) as [PortId, (typeof ports)[PortId]][]).map(([id, port]) => [
      id,
      coastalPort(land, port),
    ]),
  )
  const router = createSeaRouter(land)
  const approaches = new Map([...terminals].map(([id, { sea }]) => [id, router.harbor(sea)]))
  const crossings = ARCHIPELAGO_CROSSINGS.map((crossing) => {
    const bridge = ARCHIPELAGO_BRIDGES.find(({ ferryService }) => ferryService === crossing.id)
    const outward = approaches.get(crossing.ports[0])!
    const inward = approaches.get(crossing.ports[1])!
    const stops = [
      outward.at(-1)!,
      ...(bridge ? archipelagoFerryUnderpass(bridge) : []),
      inward.at(-1)!,
    ]
    const lane = [...outward]
    for (let i = 1; i < stops.length; i++)
      lane.push(...router.openSea(stops[i - 1]!, stops[i]!).slice(1))
    lane.push(...inward.slice(0, -1).reverse())
    const approachTiles = [outward.length - 1, inward.length - 1] as const
    return { ...crossing, lane, approachTiles }
  })
  return { terminals, crossings }
}
