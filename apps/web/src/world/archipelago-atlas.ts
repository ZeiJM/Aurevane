import { buildArchipelagoBridges } from './archipelago-bridges'
import { buildArchipelagoFerries } from './archipelago-crossings'
import { archipelagoDiscoveries } from './archipelago-discoveries'
import {
  ARCHIPELAGO_AUTHORED_SECTORS,
  ARCHIPELAGO_COLUMNS,
  ARCHIPELAGO_ISLANDS,
  ARCHIPELAGO_LANDMARK_ADDRESSES,
  ARCHIPELAGO_OFFSHORE,
  ARCHIPELAGO_TOWN_ADDRESSES,
  archipelagoSectorLand,
  archipelagoSectorRows,
  archipelagoTileIndex,
  buildArchipelagoLand,
  type ArchipelagoTile,
} from './archipelago-geography'
import { asterwakeSector } from './asterwake'
import { atlasSectors, connectAtlasSectors } from './atlas'
import { GRID_HEIGHT, GRID_WIDTH, WORLD_REGIONS } from './catalog'
import { grandDiscoveryBarrier } from './discovery-collision'
import { REMOTE_GRAND_CROSSING, vigilRiverDeck, vigilRiverReach } from './discovery-sites'
import {
  FERRY_TERMINAL_LANDMARK,
  FERRY_TERMINAL_NAMES,
  ferryJettyTiles,
  isFerryTerminalLandmark,
} from './ferry'
import { terrainWalkable, worldSurfaceRows } from './terrain'
import { seeded } from './terrain-gen'
import { ATLAS_COLUMNS, ATLAS_ROWS } from './topology'
import type { WorldLandmark, WorldSector } from './types'
import { willowWaterColumns } from './willow-watercourse'

const islandRegions: Readonly<Record<string, string>> = {
  asterwake: 'asterwake',
  morrow: 'asterwake',
  kestrel: 'asterwake',
  copperwake: 'asterwake',
  starfall: 'starfall-highlands',
  frostmere: 'frostmere',
  emberreach: 'emberreach',
  heartlands: 'verdant-expanse',
  glasswind: 'glasswind-desert',
  hollow: 'hollow-coast',
  umbral: 'umbral-march',
  lanternward: 'umbral-march',
  'lantern-quay': 'hollow-coast',
}

const regionNames = new Map(WORLD_REGIONS.map(({ id, name }) => [id, name]))
const key = (column: number, row: number) => `${column}:${row}`
const offshoreByAddress = new Map(
  ARCHIPELAGO_OFFSHORE.map((site) => [key(site.column, site.row), site] as const),
)

export function archipelagoLocalTile(tile: ArchipelagoTile) {
  return {
    column: Math.floor(tile.x / GRID_WIDTH),
    row: Math.floor(tile.y / GRID_HEIGHT),
    x: tile.x % GRID_WIDTH,
    y: tile.y % GRID_HEIGHT,
  }
}

function sectorRegion(island: string, column: number, row: number) {
  if (island !== 'heartlands') return islandRegions[island]!
  const [crownX, crownY] = ARCHIPELAGO_TOWN_ADDRESSES['aureth-crown']
  const [verdantX, verdantY] = ARCHIPELAGO_TOWN_ADDRESSES['verdant-expanse']
  return Math.hypot(column - crownX, row - crownY) < Math.hypot(column - verdantX, row - verdantY)
    ? 'aureth-crown'
    : 'verdant-expanse'
}

function sectorTemplates(legacy: readonly WorldSector[]) {
  const byId = new Map(legacy.map((sector) => [sector.id, sector]))
  const templates = new Map<string, WorldSector>()
  for (const sector of legacy) {
    const townId = sector.townId ?? sector.settlementOutskirtsOf
    if (!townId || !(townId in ARCHIPELAGO_TOWN_ADDRESSES)) continue
    const root = byId.get(townId)!
    const [column, row] =
      ARCHIPELAGO_TOWN_ADDRESSES[townId as keyof typeof ARCHIPELAGO_TOWN_ADDRESSES]
    templates.set(
      key(
        column + sector.atlasColumn! - root.atlasColumn!,
        row + sector.atlasRow! - root.atlasRow!,
      ),
      sector,
    )
  }
  for (const sector of legacy) {
    if (!sector.landscape || !sector.name || !(sector.name in ARCHIPELAGO_LANDMARK_ADDRESSES))
      continue
    const [column, row] =
      ARCHIPELAGO_LANDMARK_ADDRESSES[sector.name as keyof typeof ARCHIPELAGO_LANDMARK_ADDRESSES]
    // A town's existing buildings and streets take precedence at a shared address.
    const address = key(column, row)
    const town = templates.get(address)
    templates.set(
      address,
      town
        ? {
            ...town,
            landmarks: [...town.landmarks, ...sector.landmarks],
            landscape: sector.landscape,
          }
        : sector,
    )
  }
  for (const [id, [column, row]] of Object.entries(ARCHIPELAGO_AUTHORED_SECTORS)) {
    const sector = byId.get(id)
    if (!sector) throw new Error(`No existing authored World sector for ${id}`)
    const previous = templates.get(key(column, row))
    templates.set(
      key(column, row),
      previous?.id === sector.id || !previous?.landscape
        ? sector
        : {
            ...sector,
            landscape: previous.landscape,
            landmarks: [...sector.landmarks, ...previous.landmarks],
          },
    )
  }
  for (const sector of legacy) {
    if (sector.atlasColumn === undefined || sector.atlasRow === undefined) continue
    if (
      sector.id === `atlas:${sector.atlasColumn}:${sector.atlasRow}` &&
      sector.landmarks.some(
        ({ id }) => isFerryTerminalLandmark(id) || id === REMOTE_GRAND_CROSSING.landmarkId,
      )
    ) {
      if (sector.regionId !== 'asterwake')
        templates.set(key(sector.atlasColumn, sector.atlasRow), sector)
    }
  }
  return templates
}

function inlandRows(regionId: string, id: string) {
  const random = seeded(id)
  return Array.from({ length: GRID_HEIGHT }, () =>
    Array.from({ length: GRID_WIDTH }, () => {
      const roll = random()
      if (
        regionId === 'frostmere' ||
        regionId === 'starfall-highlands' ||
        regionId === 'emberreach'
      )
        return roll < 0.18 ? '#' : roll < 0.2 ? 't' : '.'
      return roll < (regionId === 'glasswind-desert' ? 0.025 : 0.16) ? 't' : '.'
    }).join(''),
  )
}

export function archipelagoTerminalName(terminalId: string) {
  if (terminalId === 'lantern-quay-terminal') return FERRY_TERMINAL_NAMES.mainland
  if (terminalId === 'greywake-terminal') return FERRY_TERMINAL_NAMES['north-shore']
  if (terminalId === 'gildtide-terminal') return FERRY_TERMINAL_NAMES.asterwake
  return terminalId.replace(
    /(^|-)([a-z])/g,
    (_, prefix: string, letter: string) => `${prefix ? ' ' : ''}${letter.toUpperCase()}`,
  )
}

export function buildArchipelagoAtlas() {
  const land = buildArchipelagoLand()
  const ferries = buildArchipelagoFerries(land)
  const bridges = buildArchipelagoBridges(land)
  const templates = sectorTemplates(atlasSectors())
  const discoveryTerrain = new Map<number, string>()
  for (const site of archipelagoDiscoveries) {
    const water = new Set(site.water?.map(({ x, y }) => key(x, y)))
    for (let y = 0; y < site.height + 2; y++) {
      for (let x = 0; x < site.width; x++) {
        if (y >= site.height && Math.abs(x - Math.floor(site.width / 2)) > 1) continue
        const index = archipelagoTileIndex({ x: site.left + x, y: site.top + y })
        if (!land[index]) throw new Error(`${site.id} footprint extends into the sea`)
        discoveryTerrain.set(
          index,
          water.has(key(x, y)) ? '~' : grandDiscoveryBarrier(site.id, x, y) ? '#' : '.',
        )
      }
    }
  }
  const terminals = new Map<
    string,
    { landmark: WorldLandmark; dock: NonNullable<WorldSector['ferryDock']> }
  >()
  const jetties = new Map<string, Array<{ x: number; y: number; port: string }>>()
  for (const [id, terminal] of ferries.terminals) {
    const { column, row, x, y } = archipelagoLocalTile(terminal.terminal)
    const address = key(column, row)
    if (terminals.has(address)) throw new Error(`Two archipelago terminals in ${address}`)
    const east = (terminal.sea.x - terminal.shore.x + ARCHIPELAGO_COLUMNS) % ARCHIPELAGO_COLUMNS
    const shoreSide = east
      ? east === 1
        ? 'east'
        : 'west'
      : terminal.sea.y < terminal.shore.y
        ? 'north'
        : 'south'
    terminals.set(address, {
      landmark: {
        id:
          id === 'lantern-quay-terminal'
            ? FERRY_TERMINAL_LANDMARK
            : id === 'greywake-terminal'
              ? 'north-shore:ferry-terminal'
              : id === 'gildtide-terminal'
                ? 'asterwake:ferry-terminal'
                : `isola-port:${id}:ferry-terminal`,
        name: archipelagoTerminalName(id),
        kind: 'waystone',
        x,
        y,
      },
      dock: {
        x,
        y,
        name: archipelagoTerminalName(id),
        ...('keeper' in terminal ? { keeper: terminal.keeper } : {}),
        shoreSide,
      },
    })
    for (const point of ferryJettyTiles(
      terminal.shore,
      shoreSide,
      (tile) =>
        tile.y >= 0 && tile.y < ATLAS_ROWS * GRID_HEIGHT && land[archipelagoTileIndex(tile)] === 0,
    )) {
      const tile = archipelagoLocalTile({
        x: (point.x + ARCHIPELAGO_COLUMNS) % ARCHIPELAGO_COLUMNS,
        y: point.y,
      })
      const id = key(tile.column, tile.row)
      const cells = jetties.get(id) ?? []
      cells.push({ x: tile.x, y: tile.y, port: terminal.island })
      jetties.set(id, cells)
    }
  }
  const decks = new Map<
    string,
    { bridge: (typeof bridges)[number]; tiles: Array<{ x: number; y: number }> }
  >()
  for (const bridge of bridges) {
    for (const step of bridge.deck) {
      const { column, row, x, y } = archipelagoLocalTile(step)
      const address = key(column, row)
      const segment = decks.get(address) ?? { bridge, tiles: [] }
      segment.tiles.push({ x, y })
      decks.set(address, segment)
    }
  }

  const sectors: WorldSector[] = []
  for (let row = 0; row < ATLAS_ROWS; row++) {
    for (let column = 0; column < ATLAS_COLUMNS; column++) {
      const address = key(column, row)
      const offshore = offshoreByAddress.get(address)
      const mask = archipelagoSectorLand(land, column, row)
      const islandIndex = mask.find((surface) => surface !== 0)
      const segment = decks.get(address)
      if (!islandIndex && !segment) continue
      // The painted land mask already includes Asterwake. Avoid constructing every
      // legacy sector while walking thousands of empty Atlas addresses during the
      // first Isola render; only resolve one after the address proves occupied.
      const oceanTiles = mask.includes(0)
        ? Array.from(mask, (cell) => (cell ? '.' : '~')).join('')
        : undefined
      const islandSector = asterwakeSector(column, row)
      if (islandSector) {
        const terminal = terminals.get(address)
        sectors.push({
          ...islandSector,
          oceanTiles,
          ...(terminal
            ? {
                ferryDock: terminal.dock,
                landmarks: [
                  ...islandSector.landmarks.filter(({ id }) => !isFerryTerminalLandmark(id)),
                  terminal.landmark,
                ],
              }
            : {}),
        })
        continue
      }
      const bridge = segment?.bridge
      const island = ARCHIPELAGO_ISLANDS[(islandIndex ?? 0) - 1] ?? bridge?.islands[0]
      const template = templates.get(address)
      const regionId = template?.regionId ?? sectorRegion(island!, column, row)
      const id = template && !template.generated ? template.id : `atlas:${column}:${row}`
      const rows = (
        offshore?.rows ??
        archipelagoSectorRows(
          land,
          column,
          row,
          template ? worldSurfaceRows(template) : inlandRows(regionId, id),
        )
      ).map((line) => [...line])
      const [willowColumn, willowRow] = ARCHIPELAGO_LANDMARK_ADDRESSES['Willow Cascades']
      const willowSide = column === willowColumn && Math.abs(row - willowRow) <= 1
      if (willowSide && !template?.townId)
        for (let y = 0; y < GRID_HEIGHT; y++) {
          const channel = willowWaterColumns(row - willowRow, y)
          for (const x of channel)
            if (mask[y * GRID_WIDTH + x])
              rows[y]![x] = y === 4 && row > willowRow ? '=' : rows[y]![x] === '=' ? '=' : '~'
          if (y === 4 && row === willowRow + 1 && channel.length)
            for (const x of [9, 12]) if (mask[y * GRID_WIDTH + x]) rows[y]![x] = '='
        }
      const feature = (x: number, y: number) =>
        discoveryTerrain.get(
          archipelagoTileIndex({ x: column * GRID_WIDTH + x, y: row * GRID_HEIGHT + y }),
        )
      for (let y = 0; y < GRID_HEIGHT; y++) {
        const worldY = row * GRID_HEIGHT + y
        const reach = vigilRiverReach(worldY, true)
        for (let x = 0; x < GRID_WIDTH; x++) {
          if (reach && !template?.townId && mask[y * GRID_WIDTH + x]) {
            const distance = Math.abs(column * GRID_WIDTH + x - reach.center)
            if (vigilRiverDeck(worldY, true) && distance < reach.radius + 1.5) rows[y]![x] = '='
            else if (distance < reach.radius) rows[y]![x] = '~'
          }
          const surface = feature(x, y)
          if (!surface) continue
          if (template?.townId) throw new Error(`Discovery overlaps ${template.townId}`)
          rows[y]![x] = surface
        }
      }
      for (const step of segment?.tiles ?? []) rows[step.y]![step.x] = '='
      const buildings = template?.buildings?.filter(({ x, y, width, height }) => {
        for (let dy = y; dy < y + height; dy++) {
          for (let dx = x; dx < x + width; dx++) {
            if (rows[dy]?.[dx] !== 'b') return false
          }
        }
        return true
      })
      const landmarks = (template?.landmarks ?? []).filter(
        ({ id, x, y }) =>
          !isFerryTerminalLandmark(id) && !feature(x, y) && terrainWalkable(rows[y]?.[x]),
      )
      if (willowSide && row === willowRow + 1 && rows[4]?.[10] === '=')
        landmarks.push({
          id: `${id}:water-bridge`,
          name: 'Willow Run Bridge',
          kind: 'bridge',
          x: 10,
          y: 4,
        })
      if (!template?.townId && vigilRiverDeck(row * GRID_HEIGHT + 4, true)) {
        const reach = vigilRiverReach(row * GRID_HEIGHT + 4, true)!
        const x = Math.round(reach.center) - column * GRID_WIDTH
        if (x >= 0 && x < GRID_WIDTH && rows[4]?.[x] === '=')
          landmarks.push({
            id: `${id}:vigil-bridge`,
            name: 'Vigil River Bridge',
            kind: 'bridge',
            x,
            y: 4,
          })
      }
      if (offshore)
        landmarks.push({
          ...offshore.landmark,
          name: offshore.landmark.kind === 'bridge' ? 'The Farwater Span' : 'The Lanternward Tower',
        })
      const terminal = terminals.get(address)
      if (terminal) {
        const { x, y } = terminal.dock
        if (!mask[y * GRID_WIDTH + x]) throw new Error(`Ferry terminal in water at ${address}`)
        // Relocated terminals use existing dry terrain without changing signed staff geometry.
        if (terminal.landmark.id.startsWith('isola-port:')) rows[y]![x] = 's'
        else if (!terrainWalkable(rows[y]![x])) throw new Error(`Blocked ferry berth at ${address}`)
        landmarks.push(terminal.landmark)
      }
      if (segment && !islandIndex) {
        const { x, y } = segment.tiles[Math.floor(segment.tiles.length / 2)]!
        landmarks.push({
          id: `${segment.bridge.id}:${address}`,
          name: segment.bridge.name,
          kind: 'bridge',
          x,
          y,
        })
      }
      if (rows.every((line) => line.every((surface) => !terrainWalkable(surface)))) continue
      sectors.push({
        ...template,
        id,
        name:
          landmarks.find(({ id }) => isFerryTerminalLandmark(id))?.name ??
          archipelagoDiscoveries.find((site) => site.sectorId === id)?.name ??
          offshore?.name ??
          (template?.landmarks.some(({ id }) => isFerryTerminalLandmark(id))
            ? undefined
            : template?.name) ??
          (!islandIndex && bridge ? bridge.name : `${regionNames.get(regionId)} Countryside`),
        coordinate: `S${String(column + 1).padStart(2, '0')}-${String(row + 1).padStart(2, '0')}`,
        regionId,
        atlasColumn: column,
        atlasRow: row,
        east: column * GRID_WIDTH,
        north: (ATLAS_ROWS - row) * GRID_HEIGHT,
        art: template?.art ?? null,
        charted: true,
        generated: template?.generated ?? true,
        ...(terminal ? { ferryDock: terminal.dock } : {}),
        rows: rows.map((line) => line.join('')),
        oceanTiles,
        buildings,
        landmarks,
        roads: [],
      })
    }
  }
  // Keep established numbers stable. A jetty-only sector uses its chart coordinates.
  sectors.forEach((sector, index) => {
    sector.sectorNumber = index + 1
  })
  const byAddress = new Map(
    sectors.map((sector) => [key(sector.atlasColumn!, sector.atlasRow!), sector]),
  )
  for (const [address, cells] of jetties) {
    let sector = byAddress.get(address)
    if (!sector) {
      const [column, row] = address.split(':').map(Number) as [number, number]
      sector = {
        id: `atlas:${address}`,
        name: 'Ferry Jetty',
        coordinate: `S${String(column + 1).padStart(2, '0')}-${String(row + 1).padStart(2, '0')}`,
        regionId: islandRegions[cells[0]!.port] ?? 'hollow-coast',
        art: null,
        atlasColumn: column,
        atlasRow: row,
        east: column * GRID_WIDTH,
        north: (ATLAS_ROWS - row) * GRID_HEIGHT,
        charted: true,
        generated: true,
        oceanTiles: '~'.repeat(GRID_WIDTH * GRID_HEIGHT),
        rows: Array<string>(GRID_HEIGHT).fill('~'.repeat(GRID_WIDTH)),
        landmarks: [],
        roads: [],
      }
      sectors.push(sector)
    }
    const rows = sector.rows.map((line) => [...line])
    for (const { x, y } of cells) {
      if (rows[y]?.[x] !== '~') throw new Error(`Jetty conflicts with terrain in ${address}`)
      rows[y]![x] = 'j'
    }
    sector.rows = rows.map((row) => row.join(''))
  }
  connectAtlasSectors([...sectors])
  return { land, sectors, ferries, bridges }
}
