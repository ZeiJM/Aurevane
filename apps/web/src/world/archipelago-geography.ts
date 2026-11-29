import { asterwakeSector } from './asterwake'
import { GRID_HEIGHT, GRID_WIDTH } from './catalog'
import { FERRY_MAINLAND_DOCK, FERRY_NORTH_DOCK } from './ferry'
import { terrainWalkable } from './terrain'
import { ATLAS_COLUMNS, ATLAS_ROWS } from './topology'

export const ARCHIPELAGO_COLUMNS = ATLAS_COLUMNS * GRID_WIDTH
export const ARCHIPELAGO_ROWS = ATLAS_ROWS * GRID_HEIGHT

type SectorPoint = readonly [column: number, row: number]
export type ArchipelagoTile = Readonly<{ x: number; y: number }>

type Island = {
  id: string
  outline: readonly SectorPoint[]
}

/**
 * Isola's proposed public terrain, in atlas-sector units. The same outlines are
 * sampled at walking-tile resolution for both chart art and collision review.
 * Asterwake's existing terrain is read separately to retain its current shore.
 */
const islands: readonly Island[] = [
  {
    id: 'starfall',
    outline: [
      [18, 18],
      [21, 15],
      [21, 12],
      [27, 10],
      [33, 12],
      [37, 11],
      [41, 15],
      [40, 18],
      [45, 21],
      [42, 25],
      [36, 25],
      [34, 27],
      [28, 26],
      [26, 23],
      [20, 23],
    ],
  },
  {
    id: 'frostmere',
    outline: [
      [43, 10],
      [44, 6],
      [49, 7],
      [53, 3],
      [61, 3],
      [64, 5],
      [72, 4],
      [77, 7],
      [78, 10],
      [74, 12],
      [74, 16],
      [69, 18],
      [65, 17],
      [62, 21],
      [57, 20],
      [54, 17],
      [48, 17],
      [49, 14],
    ],
  },
  {
    id: 'emberreach',
    outline: [
      [77, 21],
      [80, 16],
      [85, 15],
      [89, 11],
      [95, 14],
      [96, 18],
      [102, 20],
      [104, 24],
      [102, 28],
      [98, 29],
      [96, 26],
      [91, 27],
      [86, 26],
      [84, 29],
      [80, 27],
    ],
  },
  {
    id: 'heartlands',
    outline: [
      [40, 32],
      [44, 29],
      [43, 26],
      [48, 24],
      [53, 26],
      [58, 25],
      [61, 28],
      [67, 25],
      [73, 27],
      [75, 31],
      [71, 33],
      [77, 37],
      [74, 40],
      [68, 40],
      [64, 43],
      [58, 42],
      [57, 38],
      [52, 39],
      [47, 37],
      [46, 40],
      [42, 38],
    ],
  },
  {
    id: 'glasswind',
    outline: [
      [16, 40],
      [18, 35],
      [22, 34],
      [24, 30],
      [29, 32],
      [35, 31],
      [37, 34],
      [34, 37],
      [39, 40],
      [41, 44],
      [36, 45],
      [39, 50],
      [36, 53],
      [30, 52],
      [26, 48],
      [22, 50],
      [20, 47],
      [17, 46],
    ],
  },
  {
    id: 'hollow',
    outline: [
      [58, 48],
      [62, 47],
      [64, 49],
      [68, 45],
      [75, 46],
      [78, 43],
      [84, 46],
      [86, 49],
      [82, 51],
      [83, 55],
      [79, 57],
      [75, 55],
      [71, 58],
      [66, 55],
      [62, 56],
      [60, 53],
    ],
  },
  {
    id: 'umbral',
    outline: [
      [82, 37],
      [87, 35],
      [89, 31],
      [95, 32],
      [98, 34],
      [102, 32],
      [108, 35],
      [111, 40],
      [109, 43],
      [112, 47],
      [108, 50],
      [103, 47],
      [99, 51],
      [94, 49],
      [92, 45],
      [87, 44],
      [88, 40],
    ],
  },
  {
    id: 'lantern-quay',
    outline: [
      [-8, 30],
      [-5, 28],
      [-1, 29],
      [2, 28],
      [5, 31],
      [2, 34],
      [-1, 35],
      [-5, 34],
      [-9, 33],
    ],
  },
]

/** For a chart's stable authored anchors, their identity stays distinct from their address. */
export const ARCHIPELAGO_TOWN_ADDRESSES = {
  'aureth-crown': [49, 31],
  'verdant-expanse': [64, 33],
  emberreach: [92, 20],
  frostmere: [61, 12],
  'glasswind-desert': [28, 41],
  'hollow-coast': [74, 50],
  'starfall-highlands': [32, 19],
  'umbral-march': [99, 41],
} as const satisfies Record<string, SectorPoint>

/** Authored sector IDs follow the content. Existing route and objective references
 * can keep those IDs when their sector coordinates change. */
export const ARCHIPELAGO_AUTHORED_SECTORS = {
  ...ARCHIPELAGO_TOWN_ADDRESSES,
  'crown-road': [55, 32],
  'crown-hinterland': [51, 34],
  'crown-northfields': [50, 28],
  'crown-uplands': [54, 29],
  'coastal-road': [78, 50],
  'ember-road': [89, 24],
  'southern-caravan-road': [32, 43],
  'highland-road': [30, 21],
  'northern-pass': [66, 11],
  'eastern-march-road': [102, 41],
  'old-coast-road': [69, 51],
} as const satisfies Record<string, SectorPoint>

export const ARCHIPELAGO_LANDMARK_ADDRESSES = {
  'Wisteria Hollow': [25, 18],
  'Amberwood Glade': [53, 30],
  'Cherryblossom Grove': [58, 33],
  'Willow Cascades': [68, 35],
  'Wildflower Meadow': [49, 34],
  'The Shadows’ Vigil': [69, 30],
  'The Thousand Steps': [25, 44],
  'Farwater Span approach': [107, 43],
} as const satisfies Record<string, SectorPoint>

export function archipelagoTile([column, row]: SectorPoint): ArchipelagoTile {
  return { x: column * GRID_WIDTH + (GRID_WIDTH >> 1), y: row * GRID_HEIGHT + (GRID_HEIGHT >> 1) }
}

function insideOutline(column: number, row: number, outline: Island['outline']) {
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const [x1, y1] = outline[i]!
    const [x2, y2] = outline[j]!
    if (y1 > row !== y2 > row && column < ((x2 - x1) * (row - y1)) / (y2 - y1) + x1)
      inside = !inside
  }
  return inside
}

const envelopes = islands.map(({ id, outline }) => ({
  id,
  outline,
  left: Math.min(...outline.map(([x]) => x)) - 1,
  right: Math.max(...outline.map(([x]) => x)) + 1,
  top: Math.min(...outline.map(([, y]) => y)) - 1,
  bottom: Math.max(...outline.map(([, y]) => y)) + 1,
}))

function wrapTileX(x: number) {
  return ((x % ARCHIPELAGO_COLUMNS) + ARCHIPELAGO_COLUMNS) % ARCHIPELAGO_COLUMNS
}

export function archipelagoTileIndex({ x, y }: ArchipelagoTile) {
  return y * ARCHIPELAGO_COLUMNS + wrapTileX(x)
}

export const ARCHIPELAGO_ISLANDS = ['asterwake', ...islands.map(({ id }) => id)]

/** Generate once on demand. Zero is seawater. Positive values index ARCHIPELAGO_ISLANDS. */
export function buildArchipelagoLand() {
  const land = new Uint8Array(ARCHIPELAGO_COLUMNS * ARCHIPELAGO_ROWS)
  for (let row = 0; row < ATLAS_ROWS; row++) {
    for (let column = 0; column < ATLAS_COLUMNS; column++) {
      const sector = asterwakeSector(column, row)
      if (!sector) continue
      for (const [dy, line] of sector.rows.entries())
        for (let dx = 0; dx < GRID_WIDTH; dx++)
          if (terrainWalkable(line[dx]))
            land[archipelagoTileIndex({ x: column * GRID_WIDTH + dx, y: row * GRID_HEIGHT + dy })] =
              1
    }
  }
  for (const [islandIndex, island] of envelopes.entries()) {
    const { id, left, right, top, bottom, outline } = island
    for (let y = top * GRID_HEIGHT; y < bottom * GRID_HEIGHT; y++) {
      for (let x = left * GRID_WIDTH; x < right * GRID_WIDTH; x++) {
        const column = (x + 0.5) / GRID_WIDTH
        const row = (y + 0.5) / GRID_HEIGHT
        const shoreX = column + Math.sin(row * 2.1 + column * 0.8) * 0.32
        const shoreY = row + Math.cos(column * 1.9 - row * 0.9) * 0.38
        if (!insideOutline(shoreX, shoreY, outline)) continue
        const index = archipelagoTileIndex({ x, y })
        if (land[index]) throw new Error(`Overlapping archipelago terrain at ${x},${y} (${id})`)
        land[index] = islandIndex + 2
      }
    }
  }
  // Preserve the existing ferry's exact dry boarding pads through the cutover.
  for (const dock of [FERRY_MAINLAND_DOCK, FERRY_NORTH_DOCK]) {
    const [, column, row] = dock.sectorId.split(':')
    const tile = { x: Number(column) * GRID_WIDTH + dock.x, y: Number(row) * GRID_HEIGHT + dock.y }
    if (land[archipelagoTileIndex(tile)] !== envelopes.length + 1)
      throw new Error(`Existing terminal left its island: ${dock.sectorId}`)
  }
  return land
}

export function archipelagoIslandAt(land: Uint8Array, tile: ArchipelagoTile) {
  return ARCHIPELAGO_ISLANDS[(land[archipelagoTileIndex(tile)] ?? 0) - 1]
}
