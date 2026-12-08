import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { ASTERWAKE_GOLDEN_TREE, asterwakeCoastAt, asterwakeSector } from './asterwake'
import { archipelagoLocalTile, buildArchipelagoAtlas } from './archipelago-atlas'
import { archipelagoFerryUnderpass, buildArchipelagoBridges } from './archipelago-bridges'
import { buildArchipelagoFerries } from './archipelago-crossings'
import {
  ARCHIPELAGO_AUTHORED_SECTORS,
  ARCHIPELAGO_COLUMNS,
  ARCHIPELAGO_ISLANDS,
  ARCHIPELAGO_LANDMARK_ADDRESSES,
  ARCHIPELAGO_ROWS,
  ARCHIPELAGO_TOWN_ADDRESSES,
  archipelagoCoastCoverage,
  archipelagoIslandAt,
  archipelagoSectorLand,
  archipelagoSectorRows,
  archipelagoTile,
  archipelagoTileIndex,
  buildArchipelagoLand,
  type ArchipelagoTile,
} from './archipelago-geography'
import { CHARTED_SECTORS, GRID_HEIGHT, GRID_WIDTH, WORLD_REGIONS } from './catalog'
import {
  FERRY_ASTERWAKE_DOCK,
  FERRY_MAINLAND_DOCK,
  FERRY_NORTH_DOCK,
  publicFerryTerminals,
} from './ferry'
import { terrainWalkable } from './terrain'
import { ATLAS_COLUMNS, ATLAS_ROWS } from './topology'
import { findWorldRoute } from './travel'

describe('Isola archipelago migration candidate', () => {
  let land: Uint8Array
  let ferries: ReturnType<typeof buildArchipelagoFerries>

  beforeAll(() => {
    land = buildArchipelagoLand()
    ferries = buildArchipelagoFerries(land)
  })

  it('reassembles the Atlas exactly from local sectors, including coasts and east–west wrapping', () => {
    const rebuilt = new Uint8Array(land.length)
    let mixedSectors = 0
    for (let row = 0; row < ATLAS_ROWS; row++) {
      for (let column = 0; column < ATLAS_COLUMNS; column++) {
        const sector = archipelagoSectorLand(land, column, row)
        if (sector.includes(0) && sector.some(Boolean)) mixedSectors++
        for (let y = 0; y < GRID_HEIGHT; y++) {
          const first = archipelagoTileIndex({ x: column * GRID_WIDTH, y: row * GRID_HEIGHT + y })
          rebuilt.set(sector.subarray(y * GRID_WIDTH, (y + 1) * GRID_WIDTH), first)
        }
      }
    }
    expect(rebuilt.every((tile, index) => tile === land[index])).toBe(true)
    expect(mixedSectors).toBeGreaterThan(0)
    expect(archipelagoSectorLand(land, -1, 30)).toEqual(
      archipelagoSectorLand(land, ATLAS_COLUMNS - 1, 30),
    )
    expect(archipelagoSectorLand(land, 0, -1).some(Boolean)).toBe(false)
    expect(archipelagoSectorLand(land, 0, ATLAS_ROWS).some(Boolean)).toBe(false)
  })

  it('rounds only the space between tiles and joins the coastline through the map seam', () => {
    let centerMismatches = 0
    for (let y = 0; y < ARCHIPELAGO_ROWS; y++)
      for (let x = 0; x < ARCHIPELAGO_COLUMNS; x++)
        if (
          archipelagoCoastCoverage(land, x + 0.5, y + 0.5) !==
          Number(Boolean(land[y * ARCHIPELAGO_COLUMNS + x]))
        )
          centerMismatches++
    expect(centerMismatches).toBe(0)
    const edge = ferries.terminals.get('gildtide-terminal')!
    expect(
      archipelagoCoastCoverage(
        land,
        (edge.shore.x + edge.sea.x + 1) / 2,
        (edge.shore.y + edge.sea.y + 1) / 2,
      ),
    ).toBe(0.5)
    const seam = 80.25
    expect(archipelagoCoastCoverage(land, -0.25, seam)).toBe(
      archipelagoCoastCoverage(land, ARCHIPELAGO_COLUMNS - 0.25, seam),
    )
  })

  it('projects authored water and coastlines into the same local terrain used for walking', () => {
    const port = ferries.terminals.get('hollow-quay')!
    const column = Math.floor(port.shore.x / GRID_WIDTH)
    const row = Math.floor(port.shore.y / GRID_HEIGHT)
    const mask = archipelagoSectorLand(land, column, row)
    const authored = ['s=~..........', ...Array<string>(GRID_HEIGHT - 1).fill('=============')]
    expect(archipelagoSectorRows(land, column, row, authored).join('')).toBe(
      Array.from(mask, (tile, index) => (tile ? authored.join('')[index] : '~')).join(''),
    )
    expect(archipelagoSectorRows(land, 64, 62)).toEqual(
      Array<string>(GRID_HEIGHT).fill('~'.repeat(GRID_WIDTH)),
    )
  })

  it('builds canonical walking sectors with stable authored IDs and open bridge channels', () => {
    const atlas = buildArchipelagoAtlas()
    const sectors = new Map(atlas.sectors.map((sector) => [sector.id, sector]))
    const addresses = new Map(
      atlas.sectors.map((sector) => [`${sector.atlasColumn}:${sector.atlasRow}`, sector]),
    )
    expect(sectors.size).toBe(atlas.sectors.length)
    expect(addresses.size).toBe(atlas.sectors.length)
    for (const [id, [column, row]] of Object.entries(ARCHIPELAGO_AUTHORED_SECTORS)) {
      const original = CHARTED_SECTORS.find((sector) => sector.id === id)!
      const moved = sectors.get(id)!
      expect(moved, id).toMatchObject({ atlasColumn: column, atlasRow: row })
      for (const landmark of original.landmarks) {
        expect(moved.landmarks, `${id}: ${landmark.name}`).toContainEqual(landmark)
      }
    }
    for (const { underpass } of atlas.bridges) {
      const { x, y } = underpass
      const address = `${Math.floor(x / GRID_WIDTH)}:${Math.floor(y / GRID_HEIGHT)}`
      const deck = addresses.get(address)!
      expect(deck.rows[y % GRID_HEIGHT]?.[x % GRID_WIDTH]).toBe('=')
      expect(atlas.land[archipelagoTileIndex(underpass)]).toBe(0)
    }
    for (const sector of atlas.sectors) {
      for (const road of sector.roads) {
        const target = sectors.get(road.to.sectorId)!
        expect(terrainWalkable(sector.rows[road.from.y]?.[road.from.x])).toBe(true)
        expect(terrainWalkable(target.rows[road.to.y]?.[road.to.x])).toBe(true)
      }
    }
  }, 15_000) // competes for CPU in CI; interactive map rendering uses the cached chart. // Isola charts. It remains bounded, but needs headroom while the full suite // This cold-build assertion intentionally constructs the complete legacy and

  function walkFrom(tile: ArchipelagoTile) {
    const start = archipelagoTileIndex(tile)
    const terrain = land[start]
    const asterwakeShelf = ['asterwake', 'morrow', 'kestrel', 'copperwake']
    const sharesAsterwakeShelf = asterwakeShelf.includes(ARCHIPELAGO_ISLANDS[terrain! - 1]!)
    const reached = new Set([start])
    const queue = [start]
    expect(terrain).toBeGreaterThan(0)
    for (let i = 0; i < queue.length; i++) {
      const index = queue[i]!
      const x = index % ARCHIPELAGO_COLUMNS
      const y = Math.floor(index / ARCHIPELAGO_COLUMNS)
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const next = archipelagoTileIndex({ x: x + dx, y: y + dy })
        if (!land[next] || reached.has(next)) continue
        if (
          land[next] !== terrain &&
          !(sharesAsterwakeShelf && asterwakeShelf.includes(ARCHIPELAGO_ISLANDS[land[next]! - 1]!))
        )
          throw new Error('Two regional islands touch on walkable land')
        reached.add(next)
        queue.push(next)
      }
    }
    return reached
  }

  it('places all eight existing towns on dry islands with walkable port approaches', () => {
    expect(Object.keys(ARCHIPELAGO_TOWN_ADDRESSES).sort()).toEqual(
      WORLD_REGIONS.map((region) => region.id).sort(),
    )
    const reached = new Set<string>()
    for (const address of Object.values(ARCHIPELAGO_TOWN_ADDRESSES)) {
      const town = archipelagoTile(address)
      const island = archipelagoIslandAt(land, town)
      const reachable = walkFrom(town)
      expect(island).toBeDefined()
      reached.add(island!)
      const ports = [...ferries.terminals.values()].filter((port) => port.island === island)
      expect(ports.length).toBeGreaterThan(0)
      for (const port of ports)
        expect(reachable.has(archipelagoTileIndex(port.terminal))).toBe(true)
    }
    expect(reached.size).toBe(7)
  })

  it('provides dry, distinct approaches for the relocated discoveries', () => {
    const reserved: Record<string, string> = {
      'Wisteria Hollow': 'starfall',
      'The Thousand Steps': 'glasswind',
      'Farwater Span approach': 'umbral',
    }
    const cells = new Set<number>()
    for (const [name, address] of Object.entries(ARCHIPELAGO_LANDMARK_ADDRESSES)) {
      const approach = archipelagoTile(address)
      expect(archipelagoIslandAt(land, approach), name).toBe(reserved[name] ?? 'heartlands')
      expect(cells.has(archipelagoTileIndex(approach))).toBe(false)
      cells.add(archipelagoTileIndex(approach))
    }
  })

  it('keeps a distinct dry address for each currently authored public sector', () => {
    expect(Object.keys(ARCHIPELAGO_AUTHORED_SECTORS).sort()).toEqual(
      CHARTED_SECTORS.map(({ id }) => id).sort(),
    )
    const addressKeys = Object.values(ARCHIPELAGO_AUTHORED_SECTORS).map((point) => point.join(':'))
    expect(new Set(addressKeys).size).toBe(addressKeys.length)
    for (const [id, address] of Object.entries(ARCHIPELAGO_AUTHORED_SECTORS))
      expect(archipelagoIslandAt(land, archipelagoTile(address)), id).toBeDefined()
  })

  it('keeps Asterwake terrain and the old boarding pads dry for in-flight passengers', () => {
    for (const [dock, island] of [
      [FERRY_ASTERWAKE_DOCK, 'asterwake'],
      [FERRY_MAINLAND_DOCK, 'lantern-quay'],
      [FERRY_NORTH_DOCK, 'lantern-quay'],
    ] as const) {
      const [, column, row] = dock.sectorId.split(':')
      const tile = {
        x: Number(column) * GRID_WIDTH + dock.x,
        y: Number(row) * GRID_HEIGHT + dock.y,
      }
      expect(archipelagoIslandAt(land, tile)).toBe(island)
    }
    const gildtide = ferries.terminals.get('gildtide-terminal')!
    const greywake = ferries.terminals.get('greywake-terminal')!
    const lantern = ferries.terminals.get('lantern-quay-terminal')!
    expect(walkFrom(greywake.terminal).has(archipelagoTileIndex(lantern.terminal))).toBe(true)
    const oakSector = ASTERWAKE_GOLDEN_TREE.sectorId.split(':').slice(1).map(Number)
    const [column, row] = oakSector as [number, number]
    const oak = asterwakeSector(column, row)!
    for (const [y, line] of oak.rows.entries())
      for (const [x, terrain] of [...line].entries())
        expect(
          Boolean(
            land[archipelagoTileIndex({ x: column * GRID_WIDTH + x, y: row * GRID_HEIGHT + y })],
          ),
        ).toBe(terrainWalkable(terrain))
    expect(
      walkFrom(gildtide.terminal).has(archipelagoTileIndex(archipelagoTile([column, row]))),
    ).toBe(true)
  })

  it('puts every active ferry on the shore with a walkable jetty over blocked sea', () => {
    const { sectors } = buildArchipelagoAtlas()
    const byAddress = new Map(
      sectors.map((sector) => [`${sector.atlasColumn}:${sector.atlasRow}`, sector]),
    )
    const activePublicDocks = publicFerryTerminals(true)
    for (const [id, terminal] of ferries.terminals) {
      expect(terminal.terminal).toEqual(terminal.shore)
      const origin = archipelagoLocalTile(terminal.shore)
      const coast = byAddress.get(`${origin.column}:${origin.row}`)!
      const pier = archipelagoLocalTile(terminal.sea)
      const deck = byAddress.get(`${pier.column}:${pier.row}`)!
      expect(coast.ferryDock, id).toMatchObject({ x: origin.x, y: origin.y })
      if ('dock' in terminal) {
        expect(activePublicDocks.map(({ dock }) => dock)).toContainEqual({
          sectorId: coast.id,
          x: origin.x,
          y: origin.y,
        })
      }
      expect(deck.oceanTiles?.[pier.y * GRID_WIDTH + pier.x], id).toBe('~')
      expect(deck.rows[pier.y]?.[pier.x], id).toBe('j')
      expect(
        findWorldRoute(
          { sectorId: coast.id, x: origin.x, y: origin.y },
          { sectorId: deck.id, x: pier.x, y: pier.y },
          coast === deck ? [coast] : [coast, deck],
        ),
        id,
      ).toHaveLength(1)
      const openWater = deck.rows.flatMap((line, y) =>
        [...line].flatMap((tile, x) => (tile === '~' ? [{ x, y }] : [])),
      )[0]!
      expect(
        findWorldRoute(
          { sectorId: deck.id, x: pier.x, y: pier.y },
          { sectorId: deck.id, ...openWater },
          [deck],
        ),
        id,
      ).toBeNull()
    }
  })

  it('gives every named island a served dock, including the outer Asterwake islands and tower island', () => {
    const { terminals, crossings } = ferries
    expect(new Set(Array.from(terminals.values(), ({ island }) => island))).toEqual(
      new Set(ARCHIPELAGO_ISLANDS),
    )
    for (const [port, island] of [
      ['morrow-quay', 'Morrow Isle'],
      ['kestrel-quay', 'The Kestrel Skerries'],
      ['copperwake-quay', 'Copperwake Island'],
    ] as const) {
      const { column, row } = archipelagoLocalTile(terminals.get(port)!.shore)
      expect(asterwakeCoastAt(column, row)?.name).toBe(island)
      expect(crossings.some(({ ports }) => ports.some((id) => id === port))).toBe(true)
    }
    expect(archipelagoLocalTile(terminals.get('lanternward-quay')!.shore)).toMatchObject({
      column: 112,
      row: 44,
    })
    expect(crossings.some(({ ports }) => ports.some((id) => id === 'lanternward-quay'))).toBe(true)
  })

  it('has three charted bridge connections with dry decks and unobstructed sailing lanes below', () => {
    const bridges = buildArchipelagoBridges(land)
    expect(bridges.map(({ islands }) => islands)).toEqual([
      ['starfall', 'heartlands'],
      ['glasswind', 'hollow'],
      ['hollow', 'umbral'],
    ])
    for (const bridge of bridges) {
      expect(bridge.waterSpan).toBeGreaterThanOrEqual(30)
      expect(bridge.deck).toContainEqual(bridge.underpass)
      expect(land[archipelagoTileIndex(bridge.underpass)]).toBe(0)
      const lane = ferries.crossings.find(({ id }) => id === bridge.ferryService)?.lane
      expect(lane).toBeDefined()
      for (const waypoint of archipelagoFerryUnderpass(bridge)) {
        expect(lane).toContainEqual(waypoint)
        expect(land[archipelagoTileIndex(waypoint)]).toBe(0)
      }
      expect(existsSync(resolve('public', `.${bridge.art}`))).toBe(true)
    }
  })

  it('joins all inhabited island groups via scheduled-route candidates with continuous water lanes', () => {
    const links = new Map<string, Set<string>>()
    const crews = new Set<string>()
    const connect = (from: string, to: string) => {
      if (!links.has(from)) links.set(from, new Set())
      links.get(from)!.add(to)
    }
    for (const crossing of ferries.crossings) {
      const [from, to] = crossing.ports.map((port) => ferries.terminals.get(port)!)
      expect(from!.island).not.toBe(to!.island)
      expect(crossing.lane[0]).toEqual(from!.sea)
      expect(crossing.lane.at(-1)).toEqual(to!.sea)
      expect(
        crossing.lane.every(
          (tile) =>
            tile.y >= 0 && tile.y < ARCHIPELAGO_ROWS && land[archipelagoTileIndex(tile)] === 0,
        ),
      ).toBe(true)
      for (let i = 1; i < crossing.lane.length; i++) {
        const a = crossing.lane[i - 1]!
        const b = crossing.lane[i]!
        const dx = Math.abs(a.x - b.x)
        expect(Math.min(dx, ARCHIPELAGO_COLUMNS - dx) + Math.abs(a.y - b.y)).toBe(1)
      }
      connect(from!.island, to!.island)
      connect(to!.island, from!.island)
      crews.add(crossing.skipper)
    }
    expect(crews.size).toBe(ferries.crossings.length)
    const reached = new Set(['heartlands'])
    for (const island of reached)
      for (const neighbor of links.get(island) ?? []) reached.add(neighbor)
    expect(reached).toEqual(new Set([...ferries.terminals.values()].map((port) => port.island)))
  })

  it('leaves room around the larger sailing hull outside the two harbor approaches', () => {
    for (const crossing of ferries.crossings) {
      const [departure, arrival] = crossing.approachTiles
      const openWater = crossing.lane.slice(departure, crossing.lane.length - arrival)
      expect(openWater.length, crossing.id).toBeGreaterThan(1)
      for (const { x, y } of openWater) {
        for (let dy = -4; dy <= 4; dy++) {
          if (y + dy < 0 || y + dy >= ARCHIPELAGO_ROWS) continue
          for (let dx = -4; dx <= 4; dx++) {
            if (land[archipelagoTileIndex({ x: x + dx, y: y + dy })] !== 0)
              throw new Error(`${crossing.id} hugs the shore at ${x},${y}`)
          }
        }
      }
    }
  })
})
