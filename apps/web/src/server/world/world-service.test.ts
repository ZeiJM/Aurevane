import { MAP_X, MAP_Y } from '@/components/world/map-projection'
import { describe, expect, it, vi } from 'vitest'
vi.mock('server-only', () => ({}))
import {
  advanceWorldRoute,
  isCurrentWorldRoute,
  isWalkable,
  newWorldState,
  revealNearby,
} from '@/world/travel'
import { mapPoint, WorldMotion } from '@/components/world/world-motion'
import { WORLD_MIN_ZOOM } from '@/components/world/world-zoom'
import { isKnownCell, resolveSector, visibleSectors } from './world-content'
import { resolveWarpedContinentSector, warpedContinentSectors } from './warped-continent'
import { GRAND_DISCOVERY_SITES } from '@/world/discovery-sites'
import { FRONTIER_APPROACH, STEP_MS } from '@/world/catalog'
import { wrapAtlasColumn } from '@/world/topology'
import {
  assertEncounterRange,
  projectWorld,
  projectWorldPlayers,
  resolveWorldIntent,
} from './world-service'
import {
  AURETH_SETTLEMENT,
  CROWN_HINTERLAND_PATROL,
  CROWN_HINTERLAND_PATROL_INTERACTION_ID,
  CROWN_HINTERLAND_PATROL_OBJECTIVE_ID,
  EASTERN_WATCH,
  EASTERN_WATCH_INTERACTION_ID,
  VERDANT_SETTLEMENT,
} from './world-objectives'

describe('world authority and spoiler projection', () => {
  it('supplies cached full public discovery footprint proof without adding private geography', () => {
    const first = projectWorld(newWorldState(), [], 1000)
    expect(first.publicGrandDiscoveries).toEqual(GRAND_DISCOVERY_SITES.map((site) => site.id))
    const next = projectWorld(
      { ...newWorldState(), position: { sectorId: 'frostmere', x: 6, y: 4 } },
      [],
      1000,
    )
    expect(next.publicGrandDiscoveries).toBe(first.publicGrandDiscoveries)
    const privateView = projectWorld(
      { ...newWorldState(), position: { sectorId: 'survey-01', x: 6, y: 8 } },
      [],
      1000,
    )
    expect(privateView.publicGrandDiscoveries).toBeUndefined()
    expect(JSON.stringify(privateView)).not.toContain('publicGrandDiscoveries')
  })
  it('resolves only discovered Uncharted extension ground while the character is there', () => {
    const interior = resolveWarpedContinentSector('uncharted-expanse:32:24')!
    expect(resolveSector(interior.id)).toBe(interior)
    const state = {
      ...newWorldState(),
      position: { sectorId: interior.id, x: 6, y: 4 },
      discoveries: { [interior.id]: [58] },
    }
    expect(
      visibleSectors(state, { sceneOnly: true }).some((sector) => sector.id === interior.id),
    ).toBe(true)
    const view = projectWorld(state, [], 1000)
    expect(view.sectors.find((sector) => sector.id === interior.id)?.cells).toHaveLength(1)
    expect(view.scenery).toEqual([])
    const mainland = { ...state, position: newWorldState().position }
    expect(visibleSectors(mainland).some((sector) => sector.id === interior.id)).toBe(false)
    expect(JSON.stringify(projectWorld(mainland, [], 1000))).not.toContain(interior.id)
  })
  it('keeps nearby surveyed Uncharted ground when legacy districts fill the scene budget', () => {
    const nearby = Array.from(
      { length: 25 },
      (_, index) => `uncharted-expanse:${32 + (index % 5) - 2}:${24 + Math.floor(index / 5) - 2}`,
    )
    const state = {
      ...newWorldState(),
      position: { sectorId: 'uncharted-expanse:32:24', x: 6, y: 4 },
      discoveries: Object.fromEntries(
        [...nearby, ...warpedContinentSectors.map((sector) => sector.id)].map((id) => [id, [58]]),
      ),
    }
    const view = projectWorld(state, [], 1000)
    expect(view.sectors).toHaveLength(25)
    expect(new Set(view.sectors.map((sector) => sector.id))).toEqual(new Set(nearby))
    expect(view.scenery).toEqual([])
    expect(
      JSON.stringify(projectWorld({ ...state, position: newWorldState().position }, [], 1000)),
    ).not.toContain('uncharted-expanse:32:24')
  })
  it('keeps delayed keyboard targets on the authoritative lane and never reverses a late release', () => {
    const state = newWorldState()
    const { position } = state
    const east = (x: number, y: number) => ({
      kind: 'walk' as const,
      destination: { ...position, x, y },
      direction: 'east' as const,
    })
    const held = resolveWorldIntent(state, east(position.x + 5, position.y - 1), 1000)
    expect(held.route.map((step) => step.position)).toEqual(
      [1, 2, 3].map((dx) => ({ ...position, x: position.x + dx })),
    )
    const released = resolveWorldIntent(held, east(position.x + 1, position.y), 1550)
    expect(released.position).toEqual({ ...position, x: position.x + 2 })
    expect(released.route).toEqual([])
    expect(released.nextStepAt).toBeNull()
  })

  it('finishes a delayed key release beyond the rolling window at its exact painted landing', () => {
    const state = {
      ...newWorldState(),
      position: { sectorId: 'atlas:42:31', x: 0, y: 4 },
    }
    const press = resolveWorldIntent(
      state,
      {
        kind: 'walk',
        direction: 'east',
        destination: { ...state.position, x: 1 },
      },
      1000,
    )
    const release = resolveWorldIntent(
      press,
      {
        kind: 'walk',
        direction: 'east',
        finishLanding: true,
        destination: { ...state.position, x: 6 },
      },
      2800,
    )
    expect(release.position).toEqual({ ...state.position, x: 1 })
    expect(release.route.map((step) => step.position.x)).toEqual([2, 3, 4, 5, 6])
    expect(release.route.every(({ durationMs }) => durationMs === STEP_MS)).toBe(true)
    expect(release.nextStepAt).toBe(2800 + STEP_MS)
  })

  it('preserves only the in-flight tile when turning from east to north between landings', () => {
    const state = newWorldState()
    const { position } = state
    const east = resolveWorldIntent(
      state,
      {
        kind: 'walk',
        direction: 'east',
        destination: { ...position, x: position.x + 3 },
      },
      1000,
    )
    const corner = { ...position, x: position.x + 1 }
    const north = resolveWorldIntent(
      east,
      {
        kind: 'walk',
        direction: 'north',
        destination: { ...corner, y: position.y - 1 },
      },
      1099,
    )
    expect(north.route.map((step) => step.position)).toEqual([
      corner,
      { ...corner, y: corner.y - 1 },
    ])
    const initialView = projectWorld(state, [], 1000)
    const motion = new WorldMotion(initialView, 0)
    const eastDestination = { ...position, x: position.x + 3 }
    const northDestination = { ...corner, y: corner.y - 1 }
    motion.planDirectional(eastDestination, 'east', initialView.sectors, 0)
    const northView = projectWorld(north, [], 1099)
    motion.planDirectional(northDestination, 'north', initialView.sectors, 99)
    const atReceipt = motion.sample(153).point
    motion.reconcile(northView, 153)
    expect(motion.sample(153).point).toEqual(atReceipt)
    const startPoint = mapPoint(position, initialView.sectors)
    for (const now of [160, 180, 200, 240, 320, 400]) {
      const { point } = motion.sample(now)
      expect(point.x).toBeCloseTo(startPoint.x + Math.min(1, now / 200), 8)
      expect(point.y).toBeCloseTo(startPoint.y - Math.max(0, now / 200 - 1), 8)
    }
    expect(north.nextStepAt).toBe(east.nextStepAt)
    expect(advanceWorldRoute(north, 1400).position).toEqual({ ...corner, y: corner.y - 1 })
  })

  it.each(['east', 'west'] as const)('keeps an approved diagonal before a %s turn', (direction) => {
    const state = newWorldState()
    const start = { ...state, position: { sectorId: 'atlas:58:28', x: 6, y: 4 } }
    const corner = { ...start.position, x: 7, y: 3 }
    const diagonal = resolveWorldIntent(
      start,
      { kind: 'walk', direction: 'northeast', destination: corner },
      1000,
    )
    const interval = Math.ceil(STEP_MS * Math.SQRT2)
    expect(diagonal.route).toEqual([{ position: corner, durationMs: interval }])
    expect(diagonal.nextStepAt).toBe(1000 + interval)
    const pending = resolveWorldIntent(diagonal, { kind: 'tick' }, 1000 + interval - 1)
    expect(pending.position).toEqual(start.position)
    expect(pending.route).toEqual(diagonal.route)

    const arrival = { ...corner, x: direction === 'east' ? 8 : 6 }
    const turned = resolveWorldIntent(
      pending,
      { kind: 'walk', direction, destination: arrival },
      1000 + interval - 1,
    )
    expect(turned.nextStepAt).toBe(diagonal.nextStepAt)
    expect(turned.route).toEqual([...diagonal.route, { position: arrival, durationMs: STEP_MS }])
    expect(resolveWorldIntent(turned, { kind: 'tick' }, 1000 + interval).position).toEqual(corner)
    expect(
      resolveWorldIntent(turned, { kind: 'tick' }, 1000 + interval + STEP_MS).position,
    ).toEqual(arrival)

    const motion = new WorldMotion(projectWorld(diagonal, [], 1000), 0)
    const receipt = projectWorld(turned, [], 1000 + interval - 1)
    const turnAt = interval - 1
    const before = motion.sample(turnAt).point
    motion.planDirectional(arrival, direction, receipt.sectors, turnAt)
    motion.reconcile(receipt, turnAt)
    motion.updateScene(receipt.sectors, turnAt)
    expect(motion.sample(turnAt).point).toEqual(before)
    expect(motion.sample(interval).position).toEqual(corner)
    expect(motion.sample(interval + STEP_MS).position).toEqual(arrival)
  })

  it('retains authored deadlines and private approved peer routes when held replacements arrive late', () => {
    const walk = (state: ReturnType<typeof newWorldState>, x: number, now: number) =>
      resolveWorldIntent(
        state,
        { kind: 'walk', destination: { sectorId: 'verdant-expanse', x, y: 4 } },
        now,
      )
    let buffered = walk(newWorldState(), 8, 1000)
    let single = walk(newWorldState(), 6, 1000)
    const bufferedDeadlines = [buffered.nextStepAt],
      singleDeadlines = [single.nextStepAt]
    for (const [now, target, landed] of [
      [1250, 9, 6],
      [1500, 10, 7],
      [1750, 11, 8],
    ] as const) {
      buffered = walk(buffered, target, now)
      single = walk(single, landed + 1, now)
      expect(buffered.position.x).toBe(landed)
      expect(buffered.route.length).toBeGreaterThanOrEqual(3)
      expect(buffered.route.every((step) => step.durationMs === 200)).toBe(true)
      expect(
        isCurrentWorldRoute(
          buffered.position,
          buffered.route,
          visibleSectors(buffered),
          (position) => isKnownCell(buffered, position),
        ),
      ).toBe(true)
      const view = projectWorld(buffered, [], now)
      for (const step of buffered.route)
        expect(
          view.sectors
            .find((sector) => sector.id === step.position.sectorId)
            ?.cells.some(
              (cell) => cell.x === step.position.x && cell.y === step.position.y && cell.walkable,
            ),
        ).toBe(true)
      bufferedDeadlines.push(buffered.nextStepAt)
      singleDeadlines.push(single.nextStepAt)
    }
    expect(bufferedDeadlines).toEqual([1200, 1400, 1600, 1800])
    expect(singleDeadlines).toEqual([1200, 1450, 1700, 1950])
    expect(advanceWorldRoute(buffered, 1800).position.x).toBe(9)
    expect(advanceWorldRoute(single, 1800).position.x).toBe(8)
    const peers = projectWorldPlayers(
      newWorldState(),
      [
        {
          characterId: 'peer',
          name: 'Peer',
          level: 1,
          portraitRef: 'starter',
          imageUrl: null,
          position: buffered.position,
          online: true,
          attackable: true,
          movement: {
            version: 4,
            serverNow: 1750,
            nextStepAt: buffered.nextStepAt,
            route: buffered.route,
          },
        },
      ],
      ['verdant-expanse'],
    )
    expect(peers).toHaveLength(1)
    expect(peers[0]!.movement).toMatchObject({
      version: 4,
      serverNow: 1750,
      nextStepAt: 1800,
      route: buffered.route,
    })
  })
  it('fills the public map viewport at minimum zoom without wasting scene slots on distant corners', () => {
    const state = newWorldState(),
      view = projectWorld(state, [], 1000),
      current = view.sectors.find((s) => s.id === state.position.sectorId)!,
      ids = new Set(view.sectors.map((s) => s.id)),
      atlas = new Map(view.atlas!.map((s) => [`${s.column}:${s.row}`, s]))
    const width = 1296,
      height = 944,
      tile = 64 * WORLD_MIN_ZOOM,
      cx = current.atlasColumn! * 13 + state.position.x + 0.5,
      cy = current.atlasRow! * 9 + state.position.y + 0.5
    for (const px of [0, width / 4, width / 2, (width * 3) / 4, width])
      for (const py of [0, height / 4, height / 2, (height * 3) / 4, height]) {
        const a = (px - width / 2) / (tile * MAP_X),
          b = (py - height / 2) / (tile * MAP_Y),
          column = wrapAtlasColumn(Math.floor((cx + a) / 13)),
          row = Math.floor((cy + b) / 9),
          sector = atlas.get(`${column}:${row}`)
        if (sector?.charted) expect(ids.has(sector.id), `${px},${py} needs ${sector.id}`).toBe(true)
      }
    expect(view.sectors.length).toBeLessThanOrEqual(25)
  })
  it.each([
    { width: 1296, height: 944, tile: 64 * WORLD_MIN_ZOOM },
    { width: 1218, height: 753, tile: 64 * WORLD_MIN_ZOOM },
    { width: 375, height: 667, tile: 48 * WORLD_MIN_ZOOM },
    { width: 915, height: 412, tile: 64 * WORLD_MIN_ZOOM },
  ])(
    'supplies public scenery at minimum zoom across $width by $height while an approved camera advances',
    ({ width, height, tile }) => {
      const state = { ...newWorldState(), position: { sectorId: 'atlas:62:28', x: 6, y: 4 } }
      const moving = resolveWorldIntent(
        state,
        {
          kind: 'walk',
          destination: { sectorId: 'atlas:65:28', x: 6, y: 4 },
        },
        1000,
      )
      const view = projectWorld(moving, [], 1000)
      const scenery = view.scenery ?? []
      const supplied = new Set([
        ...view.sectors.map((sector) => sector.id),
        ...scenery.map((sector) => sector[0]),
      ])
      const atlas = new Map(view.atlas!.map((sector) => [`${sector.column}:${sector.row}`, sector]))
      for (const elapsed of [0, 800, 1200, 2600]) {
        const position = advanceWorldRoute(moving, 1000 + elapsed).position
        const sector = view.atlas!.find((sector) => sector.id === position.sectorId)!
        const cx = sector.column * 13 + position.x + 0.5,
          cy = sector.row * 9 + position.y + 0.5
        for (let ix = 0; ix <= 8; ix++)
          for (let iy = 0; iy <= 8; iy++) {
            const a = ((width * ix) / 8 - width / 2) / (tile * MAP_X)
            const b = ((height * iy) / 8 - height / 2) / (tile * MAP_Y)
            const column = wrapAtlasColumn(Math.floor((cx + a) / 13))
            const row = Math.floor((cy + b) / 9)
            const needed = atlas.get(`${column}:${row}`)
            if (needed?.charted)
              expect(supplied.has(needed.id), `${elapsed}ms ${ix},${iy} needs ${needed.id}`).toBe(
                true,
              )
          }
      }
      expect(view.sectors.length).toBeLessThanOrEqual(25)
      expect(
        scenery.every(
          (sector) => view.atlas!.find((metadata) => metadata.id === sector[0])?.charted,
        ),
      ).toBe(true)
      expect(scenery.length).toBeLessThanOrEqual(165)
      expect(JSON.stringify(view).length).toBeLessThan(700000)
    },
  )
  it('projects actual public water and town footprints without exposing private terrain', () => {
    const waterDistrict = visibleSectors(newWorldState()).find(
      (sector) =>
        sector.townId === 'verdant-expanse' && sector.rows.some((row) => /[~lw]/.test(row)),
    )!
    expect(waterDistrict).toBeDefined()
    const view = projectWorld(
        {
          ...newWorldState(),
          position: { sectorId: waterDistrict.id, x: 6, y: 4 },
        },
        [],
        1000,
      ),
      local = view.sectors.find(
        (sector) =>
          sector.townId &&
          sector.cells.some(
            (cell) => cell.terrain === '~' || cell.terrain === 'l' || cell.terrain === 'w',
          ),
      )!,
      overview = view.atlas!.find((cell) => cell.id === local.id)!
    expect(overview.townId).toBe(local.townId)
    expect(overview.waterTiles).toHaveLength(117)
    for (const cell of local.cells)
      expect(overview.waterTiles![cell.y * 13 + cell.x]).toBe(
        cell.terrain === '~' || cell.terrain === 'l' || cell.terrain === 'w' ? cell.terrain : '.',
      )
    const drySector = visibleSectors(newWorldState()).find(
      (sector) => !sector.rows.some((row) => /[~lw]/.test(row)),
    )!
    const dry = view.atlas!.find((cell) => cell.id === drySector.id)!
    expect(dry.waterTiles).toBeUndefined()
    const privateView = projectWorld(
      revealNearby({ ...newWorldState(), position: { sectorId: 'survey-01', x: 6, y: 8 } }),
      [],
      1000,
    )
    for (const cell of privateView.atlas!.filter((cell) => !cell.charted)) {
      expect(cell.waterTiles).toBeUndefined()
      expect(cell.townId).toBeUndefined()
    }
    expect(JSON.stringify(view).length).toBeLessThan(700000)
  })
  it.each([
    {
      from: { sectorId: 'aureth-crown', x: 12, y: 4 },
      to: { sectorId: 'verdant-expanse', x: 0, y: 4 },
      durationMs: 45000,
    },
    {
      from: { sectorId: 'verdant-expanse', x: 0, y: 4 },
      to: { sectorId: 'aureth-crown', x: 12, y: 4 },
      durationMs: 45000,
    },
    {
      from: { sectorId: 'verdant-expanse', x: 12, y: 4 },
      to: { sectorId: 'hollow-coast', x: 0, y: 4 },
      durationMs: 60000,
    },
    {
      from: { sectorId: 'hollow-coast', x: 0, y: 4 },
      to: { sectorId: 'verdant-expanse', x: 12, y: 4 },
      durationMs: 60000,
    },
    ...[
      ['verdant-expanse', 'emberreach'],
      ['aureth-crown', 'glasswind-desert'],
    ].flatMap(([a, b]) => {
      const from = { sectorId: a!, x: 12, y: 4 },
        to = { sectorId: b!, x: 0, y: 4 }
      return [
        { from, to, durationMs: 70000 },
        { from: to, to: from, durationMs: 70000 },
      ]
    }),
    ...[
      { a: 'emberreach', b: 'umbral-march', durationMs: 85000 },
      { a: 'hollow-coast', b: 'umbral-march', durationMs: 80000 },
      { a: 'aureth-crown', b: 'starfall-highlands', durationMs: 65000 },
      { a: 'starfall-highlands', b: 'frostmere', durationMs: 75000 },
    ].flatMap(({ a, b, durationMs }) => {
      const from = { sectorId: a, x: 12, y: 4 },
        to = { sectorId: b, x: 0, y: 4 }
      return [
        { from, to, durationMs },
        { from: to, to: from, durationMs },
      ]
    }),
  ])(
    'stops a saved direct road from $from.sectorId after its edge is replaced',
    ({ from, to, durationMs }) => {
      const state = {
        ...newWorldState(),
        position: from,
        route: [{ position: to, durationMs }],
        nextStepAt: 1000,
      }
      const next = resolveWorldIntent(state, { kind: 'tick' }, 2000)
      expect(next.position).toEqual(from)
      expect(next.route).toEqual([])
      expect(next.nextStepAt).toBeNull()
    },
  )
  it('stops an old speed or broken later step before consuming a saved route', () => {
    const position = { sectorId: 'crown-road', x: 5, y: 4 }
    for (const route of [
      [{ position: { ...position, x: 6 }, durationMs: 4000 }],
      [{ position: { ...position, x: 6 }, durationMs: 1100 }],
      [
        { position: { ...position, x: 6 }, durationMs: STEP_MS },
        { position: { ...position, x: 8 }, durationMs: STEP_MS },
      ],
    ]) {
      const state = { ...newWorldState(), position, route, nextStepAt: 1000 }
      const next = resolveWorldIntent(state, { kind: 'tick' }, 2000)
      expect(next.position).toEqual(position)
      expect(next.route).toEqual([])
    }
  })
  it('does not send unknown frontier names, cells or exits', () => {
    const view = projectWorld(newWorldState(), [], 1000)
    expect(new Set(view.atlas!.map((s) => s.regionId)).size).toBe(9)
    expect(JSON.stringify(view)).not.toContain('survey-01')
    expect(JSON.stringify(view)).not.toContain('Weathered Observatory')
  })
  it('projects Crown Hinterland as charted wilderness with only authored reciprocal exits', () => {
    const state = {
      ...newWorldState(),
      position: { sectorId: 'crown-hinterland', x: 6, y: 4 },
    }
    const view = projectWorld(state, [], 1000)
    const hinterland = view.sectors.find((sector) => sector.id === 'crown-hinterland')!

    expect(hinterland).toMatchObject({
      name: 'Crown Hinterland',
      coordinate: 'S57-29',
      regionId: 'aureth-crown',
      charted: true,
    })
    expect(
      hinterland.cells.filter((cell) => cell.y === 4).every((cell) => cell.walkable && !cell.safe),
    ).toBe(true)
    expect(hinterland.exits.length).toBeGreaterThan(3)
    expect(hinterland.exits.every((exit) => exit.durationMs === STEP_MS)).toBe(true)
    expect(view.sectors.some((sector) => sector.coordinate === 'S17-08')).toBe(false)
  })

  it('projects the rest of the Crown wilderness cluster as open authored land', () => {
    const expected = [
      {
        id: 'crown-northfields',
        coordinate: 'S53-25',
        exits: ['aureth-crown', 'crown-uplands'],
      },
      {
        id: 'crown-uplands',
        coordinate: 'S57-25',
        exits: ['crown-hinterland', 'crown-northfields'],
      },
    ]

    for (const item of expected) {
      const view = projectWorld(
        { ...newWorldState(), position: { sectorId: item.id, x: 6, y: 4 } },
        [],
        1000,
      )
      const sector = view.sectors.find((candidate) => candidate.id === item.id)!
      expect(sector).toMatchObject({
        id: item.id,
        coordinate: item.coordinate,
        regionId: 'aureth-crown',
        art: null,
        charted: true,
      })
      expect(sector.cells.some((cell) => cell.walkable)).toBe(true)
      expect(sector.cells.some((cell) => cell.safe)).toBe(false)
      expect(sector.exits.length).toBeGreaterThan(2)
      expect(sector.exits.every((exit) => exit.durationMs === STEP_MS)).toBe(true)
    }
  })

  it('exposes Crown Road as its own open territory and keeps nearby encounters local', () => {
    const state = { ...newWorldState(), position: { sectorId: 'crown-road', x: 5, y: 4 } }
    const view = projectWorld(state, [], 1000)
    const road = view.sectors.find((s) => s.id === 'crown-road')!
    expect(road).toBeDefined()
    expect(road.cells.filter((c) => c.y === 4).every((c) => c.walkable && !c.safe)).toBe(true)
    expect(road.exits.length).toBeGreaterThan(2)
    expect(road.exits.every((exit) => exit.durationMs === STEP_MS)).toBe(true)
    expect(() =>
      assertEncounterRange(state, { ...state, position: { ...state.position, x: 6 } }),
    ).not.toThrow()
    expect(() =>
      assertEncounterRange(state, { ...state, position: { ...state.position, x: 7 } }),
    ).toThrow()
    expect(() =>
      assertEncounterRange(state, { ...state, position: { sectorId: 'aureth-crown', x: 5, y: 4 } }),
    ).toThrow()
  })
  it('projects Coastal Road terrain, exits and nearby encounter eligibility', () => {
    const state = { ...newWorldState(), position: { sectorId: 'coastal-road', x: 5, y: 3 } }
    const road = projectWorld(state, [], 1000).sectors.find((s) => s.id === 'coastal-road')!
    expect(road).toBeDefined()
    expect(road.coordinate).toBe('S69-37')
    expect(
      road.cells.filter((cell) => cell.y === 3).every((cell) => cell.walkable && !cell.safe),
    ).toBe(true)
    expect(road.cells.filter((cell) => cell.y >= 5).every((cell) => !cell.walkable)).toBe(true)
    expect(road.exits.length).toBeGreaterThan(2)
    expect(road.exits.every((exit) => exit.durationMs === STEP_MS)).toBe(true)
    expect(road.panorama).toBe('/media/art/world/coastal-road-panorama-v01.webp')
    expect(() =>
      assertEncounterRange(state, { ...state, position: { ...state.position, x: 6 } }),
    ).not.toThrow()
    expect(() =>
      assertEncounterRange(state, { ...state, position: { sectorId: 'hollow-coast', x: 5, y: 3 } }),
    ).toThrow()
  })
  it.each([
    {
      id: 'eastern-march-road',
      coordinate: 'S85-29',
      panoramaVersion: 'v01',
      exits: ['emberreach', 'umbral-march'],
    },
    {
      id: 'old-coast-road',
      coordinate: 'S77-41',
      panoramaVersion: 'v01',
      exits: ['hollow-coast', 'umbral-march'],
    },
    {
      id: 'highland-road',
      coordinate: 'S53-21',
      panoramaVersion: 'v01',
      exits: ['aureth-crown', 'starfall-highlands'],
    },
    {
      id: 'northern-pass',
      coordinate: 'S57-13',
      panoramaVersion: 'v01',
      exits: ['frostmere', 'starfall-highlands'],
    },
    {
      id: 'ember-road',
      coordinate: 'S77-25',
      panoramaVersion: 'v02',
      exits: ['emberreach', 'verdant-expanse'],
    },
    {
      id: 'southern-caravan-road',
      coordinate: 'S53-37',
      panoramaVersion: 'v02',
      exits: ['aureth-crown', 'glasswind-desert'],
    },
  ])('projects $id as distinct open territory', ({ id, coordinate, exits, panoramaVersion }) => {
    const state = { ...newWorldState(), position: { sectorId: id, x: 6, y: 4 } }
    const road = projectWorld(state, [], 1000).sectors.find((sector) => sector.id === id)!
    expect(road).toBeDefined()
    expect(road.coordinate).toBe(coordinate)
    expect(road.art).toBe(`/media/art/world/${id}-v01.webp`)
    expect(road.panorama).toBe(`/media/art/world/${id}-panorama-${panoramaVersion}.webp`)
    expect(
      road.cells.filter((cell) => cell.y === 4).every((cell) => cell.walkable && !cell.safe),
    ).toBe(true)
    expect(road.cells.some((cell) => cell.safe)).toBe(false)
    // Expanded terrain crosses directly into adjacent geographic sectors.
    expect(road.exits.length).toBeGreaterThan(2)
    expect(
      road.exits.every(
        (exit) => exit.durationMs === STEP_MS && !exit.to.sectorId.startsWith('trail:'),
      ),
    ).toBe(true)
    expect(() =>
      assertEncounterRange(state, { ...state, position: { ...state.position, x: 7 } }),
    ).not.toThrow()
    expect(() =>
      assertEncounterRange(state, { ...state, position: { ...state.position, x: 8 } }),
    ).toThrow()
    expect(() =>
      assertEncounterRange(state, { ...state, position: { sectorId: exits[0]!, x: 6, y: 4 } }),
    ).toThrow()
  })
  it('requires a deliberate crossing from the frontier approach', () => {
    expect(() => resolveWorldIntent(newWorldState(), { kind: 'cross' }, 1000)).toThrow()
    const state = resolveWorldIntent(
      { ...newWorldState(), position: FRONTIER_APPROACH },
      { kind: 'cross' },
      1000,
    )
    expect(state.position.sectorId).toBe('survey-01')
    const view = projectWorld(state, [], 1000)
    const survey = view.sectors.find((s) => s.id === 'survey-01')!
    expect(survey.cells.length).toBeLessThan(117)
    expect(survey.landmarks).not.toContainEqual(
      expect.objectContaining({ name: 'Weathered Observatory' }),
    )
  })
  it('refuses auto-path across unsurveyed territory', () => {
    const state = revealNearby({
      ...newWorldState(),
      position: { sectorId: 'survey-01', x: 6, y: 8 },
    })
    expect(() =>
      resolveWorldIntent(
        state,
        { kind: 'walk', destination: { sectorId: 'survey-01', x: 11, y: 1 } },
        1000,
      ),
    ).toThrow()
  })
  it('filters players in remote sectors and unrevealed cells', () => {
    const state = revealNearby({
      ...newWorldState(),
      position: { sectorId: 'survey-01', x: 6, y: 8 },
    })
    const players = [
      {
        characterId: 'a',
        name: 'Hidden',
        level: 1,
        portraitRef: '',
        imageUrl: null,
        position: { sectorId: 'survey-01', x: 11, y: 1 },
        attackable: true,
      },
      {
        characterId: 'b',
        name: 'Remote',
        level: 1,
        portraitRef: '',
        imageUrl: null,
        position: { sectorId: 'aureth-crown', x: 6, y: 4 },
        attackable: true,
      },
    ]
    expect(projectWorld(state, players, 1000).players).toEqual([])
  })
  it('persists discovery and completes an arrival objective once', () => {
    const state = { ...newWorldState(), position: FRONTIER_APPROACH }
    const next = resolveWorldIntent(state, { kind: 'tick' }, 1000)
    expect(next.completedObjectives).toEqual(['last-survey'])
    expect(resolveWorldIntent(next, { kind: 'tick' }, 2000).completedObjectives).toEqual([
      'last-survey',
    ])
  })

  it('requires accept, inspect and return before completing the Eastern Watch objective', () => {
    const remote = newWorldState()
    expect(() =>
      resolveWorldIntent(
        remote,
        { kind: 'interact', interactionId: EASTERN_WATCH_INTERACTION_ID },
        1000,
      ),
    ).toThrow()

    let state = { ...newWorldState(), position: VERDANT_SETTLEMENT }
    let view = projectWorld(state, [], 1000)
    expect(view.objectives.find((objective) => objective.id === 'eastern-watch')).toMatchObject({
      progress: 'available',
      destination: null,
      completed: false,
    })
    expect(view.interactions).toEqual([
      expect.objectContaining({
        id: EASTERN_WATCH_INTERACTION_ID,
        speaker: 'Tamsin Reed (Watch Officer)',
        actionLabel: 'Accept objective',
      }),
    ])

    state = resolveWorldIntent(
      state,
      { kind: 'interact', interactionId: EASTERN_WATCH_INTERACTION_ID },
      1100,
    )
    view = projectWorld(state, [], 1100)
    expect(view.objectives.find((objective) => objective.id === 'eastern-watch')).toMatchObject({
      progress: 'active',
      destination: EASTERN_WATCH,
      completed: false,
    })

    state = resolveWorldIntent({ ...state, position: EASTERN_WATCH }, { kind: 'tick' }, 1200)
    view = projectWorld(state, [], 1200)
    expect(view.objectives.find((objective) => objective.id === 'eastern-watch')).toMatchObject({
      progress: 'ready',
      destination: VERDANT_SETTLEMENT,
      completed: false,
    })
    expect(view.interactions).toEqual([])

    state = resolveWorldIntent(
      { ...state, position: VERDANT_SETTLEMENT },
      { kind: 'interact', interactionId: EASTERN_WATCH_INTERACTION_ID },
      1300,
    )
    view = projectWorld(state, [], 1300)
    expect(state.completedObjectives).toEqual(['eastern-watch'])
    expect(view.objectives.find((objective) => objective.id === 'eastern-watch')).toMatchObject({
      progress: 'completed',
      destination: null,
      completed: true,
    })
    expect(view.interactions[0]).toMatchObject({
      actionLabel: null,
      progress: 'completed',
    })
    expect(() =>
      resolveWorldIntent(
        state,
        { kind: 'interact', interactionId: EASTERN_WATCH_INTERACTION_ID },
        1400,
      ),
    ).toThrow()
  })

  it('requires accept, patrol and return before completing the Crown Hinterland objective', () => {
    const remote = newWorldState()
    expect(() =>
      resolveWorldIntent(
        remote,
        { kind: 'interact', interactionId: CROWN_HINTERLAND_PATROL_INTERACTION_ID },
        1000,
      ),
    ).toThrow()

    let state = { ...newWorldState(), position: AURETH_SETTLEMENT }
    let view = projectWorld(state, [], 1000)
    expect(
      view.objectives.find((objective) => objective.id === CROWN_HINTERLAND_PATROL_OBJECTIVE_ID),
    ).toMatchObject({
      progress: 'available',
      destination: null,
      completed: false,
    })
    expect(view.interactions).toEqual([
      expect.objectContaining({
        id: CROWN_HINTERLAND_PATROL_INTERACTION_ID,
        speaker: 'Oren Vale (Watch Officer)',
        actionLabel: 'Accept objective',
      }),
    ])

    state = resolveWorldIntent(
      state,
      { kind: 'interact', interactionId: CROWN_HINTERLAND_PATROL_INTERACTION_ID },
      1100,
    )
    view = projectWorld(state, [], 1100)
    expect(
      view.objectives.find((objective) => objective.id === CROWN_HINTERLAND_PATROL_OBJECTIVE_ID),
    ).toMatchObject({
      progress: 'active',
      destination: CROWN_HINTERLAND_PATROL,
      completed: false,
    })

    state = resolveWorldIntent(
      { ...state, position: CROWN_HINTERLAND_PATROL },
      { kind: 'tick' },
      1200,
    )
    view = projectWorld(state, [], 1200)
    expect(state.completedObjectives).toEqual([])
    expect(
      view.objectives.find((objective) => objective.id === CROWN_HINTERLAND_PATROL_OBJECTIVE_ID),
    ).toMatchObject({
      progress: 'ready',
      destination: AURETH_SETTLEMENT,
      completed: false,
    })
    expect(view.interactions).toEqual([])

    state = resolveWorldIntent(
      { ...state, position: AURETH_SETTLEMENT },
      { kind: 'interact', interactionId: CROWN_HINTERLAND_PATROL_INTERACTION_ID },
      1300,
    )
    view = projectWorld(state, [], 1300)
    expect(state.completedObjectives).toEqual([CROWN_HINTERLAND_PATROL_OBJECTIVE_ID])
    expect(
      view.objectives.find((objective) => objective.id === CROWN_HINTERLAND_PATROL_OBJECTIVE_ID),
    ).toMatchObject({
      progress: 'completed',
      destination: null,
      completed: true,
    })
    expect(view.interactions[0]).toMatchObject({
      id: CROWN_HINTERLAND_PATROL_INTERACTION_ID,
      actionLabel: null,
      progress: 'completed',
    })
    expect(() =>
      resolveWorldIntent(
        state,
        { kind: 'interact', interactionId: CROWN_HINTERLAND_PATROL_INTERACTION_ID },
        1400,
      ),
    ).toThrow()
  })
})

it('stops an event route when its live objective is withdrawn, leaving quest policy intact', () => {
  const state = {
    ...newWorldState(),
    routeObjectiveId: 'event-disabled',
    route: [{ position: { sectorId: 'verdant-expanse', x: 6, y: 4 }, durationMs: 1100 }],
    nextStepAt: 0,
  }
  const next = resolveWorldIntent(state, { kind: 'tick' }, 2000, [])
  expect(next.position).toEqual(state.position)
  expect(next.route).toEqual([])
})

describe('offline characters in the shared world', () => {
  it('keeps offline characters at their saved spot in the starting town and never attackable', () => {
    const state = newWorldState()
    const view = projectWorld(
      state,
      [
        {
          characterId: 'sleeper',
          name: 'Sleeper',
          level: 4,
          portraitRef: 'p',
          imageUrl: null,
          position: state.position,
          online: false,
          attackable: false,
        },
      ],
      1000,
    )
    expect(view.players).toHaveLength(1)
    expect(view.players[0]).toMatchObject({ name: 'Sleeper', online: false, attackable: false })
  })
})

describe('endless generated wilds', () => {
  const walkTo = (
    state: ReturnType<typeof newWorldState>,
    destination: { sectorId: string; x: number; y: number },
    t0: number,
  ) => {
    let now = t0
    let next = resolveWorldIntent(state, { kind: 'walk', destination }, now)
    for (let i = 0; i < 400 && next.route.length; i++) {
      now = next.nextStepAt!
      next = resolveWorldIntent(next, { kind: 'tick' }, now)
    }
    return { state: next, now }
  }
  it('lets a character leave a region through its open edge and keep exploring outward', () => {
    const start = { ...newWorldState(), position: { sectorId: 'verdant-expanse', x: 6, y: 1 } }
    const first = walkTo(start, { sectorId: 'wild:verdant-expanse:north:1:0', x: 6, y: 8 }, 1000)
    expect(first.state.position).toEqual({ sectorId: 'wild:verdant-expanse:north:1:0', x: 6, y: 8 })
    const view = projectWorld(first.state, [], first.now)
    const wild = view.sectors.find((s) => s.id === 'wild:verdant-expanse:north:1:0')!
    expect(wild.regionId).toBe('verdant-expanse')
    expect(wild.cells).toHaveLength(117)
    expect(wild.exits.some((e) => e.to.sectorId === 'verdant-expanse')).toBe(true)
    const farther = walkTo(
      first.state,
      { sectorId: 'wild:verdant-expanse:north:2:0', x: 6, y: 8 },
      first.now,
    )
    expect(farther.state.position.sectorId).toBe('wild:verdant-expanse:north:2:0')
    expect(farther.state.discoveries['wild:verdant-expanse:north:1:0']).toHaveLength(117)
    // Unvisited generated ground stays unknown.
    expect(() =>
      resolveWorldIntent(
        first.state,
        { kind: 'walk', destination: { sectorId: 'wild:verdant-expanse:north:4:0', x: 6, y: 4 } },
        first.now,
      ),
    ).toThrow()
  })
})

describe('starting a walk', () => {
  it('paces every authoritative step while the client can preview the start immediately', () => {
    const start = newWorldState()
    const next = resolveWorldIntent(
      start,
      {
        kind: 'walk',
        destination: {
          sectorId: start.position.sectorId,
          x: start.position.x + 3,
          y: start.position.y,
        },
      },
      10_000,
    )
    // The immediate visual preview does not move authoritative position early.
    expect(next.position).toEqual(start.position)
    expect(next.route).toHaveLength(3)
    expect(next.nextStepAt).toBe(10_000 + STEP_MS)
    // Shortly before +2*STEP_MS only the first full interval has completed.
    const tick = resolveWorldIntent(next, { kind: 'tick' }, 10_000 + STEP_MS * 2 - 1)
    expect(tick.position.x).toBe(start.position.x + 1)
    expect(tick.nextStepAt).toBe(10_000 + STEP_MS * 2)
  })
})

describe('replanning mid-walk', () => {
  const sec = 'aureth-crown'
  it('plans from the tile already reached and keeps the step under way', () => {
    const start = newWorldState()
    const first = resolveWorldIntent(
      start,
      {
        kind: 'walk',
        destination: { sectorId: sec, x: start.position.x + 3, y: start.position.y },
      },
      10_000,
    )
    expect(first.route.length).toBeGreaterThan(2)
    const due = first.nextStepAt!
    // Two steps are due on the authored clock but no tick has been processed yet.
    const now = due + STEP_MS + 10
    const second = resolveWorldIntent(
      first,
      { kind: 'walk', destination: { sectorId: sec, x: start.position.x, y: start.position.y } },
      now,
    )
    expect(second.position).toEqual(first.route[1]!.position)
    expect(second.nextStepAt).toBeLessThanOrEqual(now + STEP_MS)
    expect(second.nextStepAt).toBeGreaterThan(now)
  })
  it('finishes the current edge before turning toward a new click', () => {
    const start = newWorldState()
    const next = { ...start.position, x: start.position.x + 1 }
    const first = resolveWorldIntent(start, { kind: 'walk', destination: next }, 1000)
    const destination = { ...start.position, y: start.position.y - 1 }
    const turned = resolveWorldIntent(first, { kind: 'walk', destination }, 1050)
    expect(turned.route[0]?.position).toEqual(next)
    expect(turned.route.at(-1)?.position).toEqual(destination)
    expect(turned.nextStepAt).toBe(first.nextStepAt)
    expect(resolveWorldIntent(turned, { kind: 'tick' }, 1200).position).toEqual(next)
  })
})

describe('review regressions for authoritative walking', () => {
  it('cannot gain speed by repeatedly plotting adjacent one-step destinations', () => {
    let state = newWorldState()
    for (let i = 0; i < 4; i++)
      state = resolveWorldIntent(
        state,
        { kind: 'walk', destination: { sectorId: 'verdant-expanse', x: 6 + i, y: 4 } },
        1000 + i * 10,
      )
    expect(resolveWorldIntent(state, { kind: 'tick' }, 1040).position).toEqual(
      newWorldState().position,
    )
    expect(resolveWorldIntent(state, { kind: 'tick' }, 1200).position.x).toBe(6)
  })
  it.each([
    ['atlas:48:7', '#'],
    ['aureth-crown', 'b'],
    ['void:hollow-orchard:47:12', '#'],
  ])('walks straight onto %s dry scenery from all four sides', (sectorId, terrain) => {
    const sector = resolveSector(sectorId!)!
    const neighbors = (x: number, y: number) => [
      { sectorId: sector.id, x: x + 1, y },
      { sectorId: sector.id, x: x - 1, y },
      { sectorId: sector.id, x, y: y + 1 },
      { sectorId: sector.id, x, y: y - 1 },
    ]
    const target = sector.rows.flatMap((row, y) =>
      [...row].flatMap((cell, x) =>
        cell === terrain && neighbors(x, y).every((point) => isWalkable(sector, point))
          ? [{ sectorId: sector.id, x, y }]
          : [],
      ),
    )[0]
    expect(target).toBeDefined()
    for (const position of neighbors(target!.x, target!.y)) {
      const state = { ...newWorldState(), position }
      const next = resolveWorldIntent(state, { kind: 'walk', destination: target! }, 1000)
      expect(next.route).toEqual([{ position: target, durationMs: STEP_MS }])
      expect(resolveWorldIntent(next, { kind: 'tick' }, 1000 + STEP_MS).position).toEqual(target)
    }
  })
  it('cancels an obsolete saved route before a walk can advance into lava', () => {
    const sector = resolveSector('emberreach')!
    const blocked = sector.rows
      .flatMap((row, y) => [...row].flatMap((terrain, x) => (terrain === 'l' ? [{ x, y }] : [])))
      .map((target) => ({
        target,
        origin: [
          { x: target.x - 1, y: target.y },
          { x: target.x + 1, y: target.y },
          { x: target.x, y: target.y - 1 },
          { x: target.x, y: target.y + 1 },
        ].find(
          (point) =>
            point.x >= 0 &&
            point.x < 13 &&
            point.y >= 0 &&
            point.y < 9 &&
            isWalkable(sector, point),
        ),
      }))
      .find(({ origin, target }) => origin && !isWalkable(sector, target))!
    expect(blocked).toBeDefined()
    const state = {
      ...newWorldState(),
      position: { sectorId: sector.id, ...blocked.origin! },
      route: [{ position: { sectorId: sector.id, ...blocked.target }, durationMs: 200 }],
      nextStepAt: 1000,
    }
    const replanned = resolveWorldIntent(state, { kind: 'walk', destination: state.position }, 1100)
    expect(replanned.position).toEqual(state.position)
    expect(replanned.route).toEqual([])
  })
})

it('admits local movement inside an owned realm without making it discoverable from the open World', () => {
  const realm = { sectorId: 'sealed-realm:77777777-7777-4777-8777-777777777777', x: 6, y: 4 }
  const foreign = { ...realm, sectorId: 'sealed-realm:88888888-8888-4888-8888-888888888888' }
  const outside = { ...newWorldState(), discoveries: { [realm.sectorId]: [58] } }
  expect(isKnownCell(outside, realm)).toBe(false)
  expect(visibleSectors(outside).some((sector) => sector.id === realm.sectorId)).toBe(false)
  expect(() => resolveWorldIntent(outside, { kind: 'walk', destination: realm }, 1000)).toThrow()

  const inside = { ...newWorldState(), position: realm }
  expect(isKnownCell(inside, foreign)).toBe(false)
  const view = projectWorld(inside, [], 1000)
  expect(view.sectors.map(({ id }) => id)).toEqual([realm.sectorId])
  expect(
    resolveWorldIntent(inside, { kind: 'walk', destination: { ...realm, x: 7 } }, 1000).route,
  ).toContainEqual(expect.objectContaining({ position: { ...realm, x: 7 } }))
})
