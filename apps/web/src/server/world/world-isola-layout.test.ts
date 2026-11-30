import { afterAll, beforeAll, expect, it, vi } from 'vitest'
import { atlasSectors } from '@/world/atlas'
import { newWorldState, isWalkable } from '@/world/travel'
import { canWalkPublicAtlas } from '@/world/atlas-walking'
import {
  nextFerryDepartureAtOffset,
  projectIsolaVessel,
  REGULAR_FERRY_TIMETABLE,
} from '@/world/ferry'
import { archipelagoTileIndex } from '@/world/archipelago-geography'

vi.mock('server-only', () => ({}))

beforeAll(() => {
  vi.stubEnv('AUREVANE_WORLD_GEOGRAPHY', 'isola-archipelago-v1')
  vi.resetModules()
})
afterAll(() => vi.unstubAllEnvs())

it('projects only public navigation and numbers the same chart used by the server', async () => {
  const { projectWorld } = await import('./world-service')
  const { worldAtlasSector } = await import('./world-layout')
  const { mainlandTeleportSector, parseMasterTeleportDestination } =
    await import('../master/player-teleport')
  const view = projectWorld(newWorldState(), [], 1_800_000_000_000)
  expect(view.geography).toBe('isola-archipelago-v1')
  const chart = view.atlas!
  const starfall = chart.find(({ id }) => id === 'starfall-highlands')!
  expect(starfall).toMatchObject({
    column: 32,
    row: 19,
    navigationMask: expect.stringMatching(/^[0-9a-f]{30}$/),
  })
  expect(mainlandTeleportSector(starfall.sectorNumber!)).toBe(worldAtlasSector(starfall.id))
  const destination = { map: 'mainland', sectorNumber: starfall.sectorNumber!, x: 6, y: 4 }
  expect(
    parseMasterTeleportDestination({
      ...destination,
      geometryVersion: '2026-11-29-v8',
    }),
  ).toMatchObject(destination)
  expect(() =>
    parseMasterTeleportDestination({
      ...destination,
      geometryVersion: '2026-11-24-v7',
    }),
  ).toThrow('Map coordinates changed')
  expect(chart.every(({ id }) => !id.startsWith('void:') && !id.startsWith('uncharted-'))).toBe(
    true,
  )
  const center = (sectorId: string) => ({ sectorId, x: 6, y: 4 })
  expect(canWalkPublicAtlas(center('starfall-highlands'), center('verdant-expanse'), chart)).toBe(
    true,
  )
  expect(canWalkPublicAtlas(center('hollow-coast'), center('umbral-march'), chart)).toBe(true)
  expect(canWalkPublicAtlas(center('frostmere'), center('verdant-expanse'), chart)).toBe(false)
})

it('recovers retired public positions while preserving characters on land and in private worlds', async () => {
  const { savedWorldGeometryRecovery } = await import('./world-geometry-recovery')
  const { worldAtlasSector } = await import('./world-layout')
  const retired = atlasSectors().find(
    ({ id, regionId }) =>
      regionId === 'frostmere' && id.startsWith('atlas:') && !worldAtlasSector(id),
  )!
  expect(retired).toBeTruthy()
  const recovered = savedWorldGeometryRecovery({ sectorId: retired.id, x: 6, y: 4 })
  expect(recovered).toMatchObject({ sectorId: 'frostmere' })
  expect(isWalkable(worldAtlasSector(recovered!.sectorId)!, recovered!)).toBe(true)
  expect(savedWorldGeometryRecovery(recovered!)).toBeNull()
  for (const id of ['void:ivory-veil:0:0', 'uncharted-landing', 'ferry:outbound:1800000000000'])
    expect(savedWorldGeometryRecovery({ sectorId: id, x: 6, y: 4 })).toBeNull()
})

it('shows the terminal and sails the published water lane in both directions', async () => {
  const { projectWorldFerry, publicIsolaFerryLanes, ferryDeckSector } =
    await import('./world-ferry')
  const { isolaAtlas } = await import('./world-layout')
  const clock = 1_800_000_000_000
  const state = { ...newWorldState(), position: { sectorId: 'atlas:42:30', x: 10, y: 3 } }
  const view = projectWorldFerry(state, clock)
  expect(view?.isolaTerminal).toMatchObject({ name: 'Aureth Quay', keeper: 'Caro Vale' })
  expect(
    view?.isolaServices?.find(({ serviceId }) => serviceId === 'crown-to-starfall'),
  ).toMatchObject({
    direction: 'isola:crown-to-starfall:forward',
    destination: 'Wisteria Quay',
  })
  expect(
    projectWorldFerry({ ...state, position: { ...state.position, x: 8 } }, clock),
  ).toBeUndefined()
  const lane = publicIsolaFerryLanes()?.find(({ id }) => id === 'starfall-to-frostmere')
  if (!lane) throw new Error('The Starfall–Frostmere ferry lane is missing')
  const departure = nextFerryDepartureAtOffset(clock, lane.offset)
  const crossingMidpoint = REGULAR_FERRY_TIMETABLE.durationMs / 2
  const outward = projectIsolaVessel(lane, departure + crossingMidpoint)!
  const inward = projectIsolaVessel(
    lane,
    departure +
      REGULAR_FERRY_TIMETABLE.durationMs +
      REGULAR_FERRY_TIMETABLE.boardingMs +
      crossingMidpoint,
  )!
  expect([outward.x, outward.y]).toEqual([inward.x, inward.y])
  expect(
    isolaAtlas()?.land[
      archipelagoTileIndex({ x: Math.floor(outward.x), y: Math.floor(outward.y) })
    ],
  ).toBe(0)
  expect(ferryDeckSector(outward.trip)?.name).toBe('Ferry Deck')
})
