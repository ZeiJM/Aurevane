import { globeFallbackPixels } from '@/components/world/globe-fallback'
import { loadGlobeImage, readGlobePainting } from '@/components/world/globe-atlas'
import { createMapRenderer } from '@/components/world/map-renderer'
import { createSphericalRenderer } from '@/components/world/spherical-renderer'
import { localRoute, WorldMotion } from '@/components/world/world-motion'
import { buildArchipelagoAtlas } from '@/world/archipelago-atlas'
import { archipelagoTileIndex } from '@/world/archipelago-geography'
import {
  REGULAR_FERRY_TIMETABLE,
  isolaFerryOffset,
  nextFerryDepartureAtOffset,
} from '@/world/ferry'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { DEFAULT_WORLD_ENVIRONMENT_SETTINGS, resolveWorldEnvironment } from '@/world/environment'
import { isSafe, isWalkable } from '@/world/travel'
import { ATLAS_COLUMNS, ATLAS_ROWS, wrappedColumnDistance } from '@/world/topology'
import type { WorldSectorView, WorldView } from '@/world/types'

const canvas = document.querySelector('canvas')!
const query = new URLSearchParams(location.search)
const mode = query.get('scene')
const artwork = '/media/art/world/archipelago/isola-globe-v04.webp'
if (mode === 'globe' || mode === 'uncharted') {
  const camera =
    mode === 'globe' ? { longitude: 3, latitude: 6 } : { longitude: 148, latitude: -48 }
  const view = { ...camera, zoom: 0.94, panorama: false, grid: false }
  const fallback = async () => {
    const image = await loadGlobeImage(artwork)
    const painting = readGlobePainting(image)
    const size = 560
    canvas.width = canvas.height = size
    canvas.getContext('2d')!.putImageData(
      new ImageData(
        globeFallbackPixels(
          {
            ...painting,
            pixels: new Uint8Array(painting.pixels.buffer),
          },
          camera,
          view.zoom,
          ATLAS_COLUMNS,
          ATLAS_ROWS,
          size,
        ),
        size,
        size,
      ),
      0,
      0,
    )
    document.body.dataset.ready = 'true'
  }
  const renderer = createSphericalRenderer(canvas, artwork, () => void fallback(), {
    columns: ATLAS_COLUMNS,
    rows: ATLAS_ROWS,
  })
  if (renderer) {
    renderer.draw(view)
    void loadGlobeImage(artwork).then(() => {
      document.body.dataset.ready = 'true'
    })
  }
} else {
  const { sectors, ferries, bridges } = buildArchipelagoAtlas()
  const bridge =
    mode === 'bridge'
      ? bridges[0]
      : mode === 'moontide'
        ? bridges.find(({ id }) => id === 'moontide-crossing')
        : undefined
  const land = sectors.find(
    ({ name, id }) =>
      (mode === 'river' && name === 'Willow Cascades') ||
      (mode === 'lava' && id === 'emberreach') ||
      (mode === 'coast' && id === 'atlas:2:5'),
  )
  const tile = land
    ? {
        x: land.atlasColumn! * GRID_WIDTH + (mode === 'river' ? 8 : 9),
        y: land.atlasRow! * GRID_HEIGHT + (mode === 'coast' ? 0 : 4),
      }
    : (bridge?.underpass ?? ferries.terminals.get('hollow-quay')!.terminal)
  const column = Math.floor(tile.x / GRID_WIDTH),
    row = Math.floor(tile.y / GRID_HEIGHT)
  const center = sectors.find((sector) => sector.atlasColumn === column && sector.atlasRow === row)!
  const worldSectors = sectors.filter(
    (sector) =>
      wrappedColumnDistance(sector.atlasColumn!, column) <= 4 &&
      Math.abs(sector.atlasRow! - row) <= 4,
  )
  const position = { sectorId: center.id, x: tile.x % GRID_WIDTH, y: tile.y % GRID_HEIGHT }
  const serviceIndex = ferries.crossings.findIndex(
    ({ id }) => id === (bridge?.ferryService ?? 'hollow-to-umbral'),
  )
  const crossing = land ? undefined : ferries.crossings[serviceIndex]
  const offset = isolaFerryOffset(serviceIndex)
  const sample = bridge
    ? (crossing?.lane.findIndex(({ x, y }) => tile.x === x && tile.y === y) ?? -1)
    : 0
  const now =
    crossing && sample >= 0
      ? nextFerryDepartureAtOffset(Date.now(), offset) +
        (sample * REGULAR_FERRY_TIMETABLE.durationMs) / (crossing.lane.length - 1) +
        1
      : Date.now()
  const view: WorldView = {
    geography: 'isola-archipelago-v1',
    characterId: 'isola-rehearsal',
    ...(crossing
      ? {
          isolaFerryLanes: [
            {
              id: crossing.id,
              skipper: crossing.skipper,
              offset,
              approachTiles: crossing.approachTiles,
              tiles: crossing.lane
                .map((tile) => archipelagoTileIndex(tile).toString(36).padStart(4, '0'))
                .join(''),
            },
          ],
        }
      : {}),
    version: 1,
    serverNow: now,
    position,
    route: [],
    nextStepAt: null,
    sectors: worldSectors.map((sector): WorldSectorView => {
      const { rows, roads, ...facts } = sector
      return {
        ...facts,
        exits: [...roads],
        cells: rows.flatMap((line, y) =>
          Array.from(line, (terrain, x) => ({
            x,
            y,
            terrain,
            walkable: isWalkable(sector, { x, y }),
            safe: isSafe(sector, { x, y }),
          })),
        ),
      }
    }),
    atlas: sectors.map((sector) => ({
      id: sector.id,
      name: sector.name,
      coordinate: sector.coordinate,
      regionId: sector.regionId,
      column: sector.atlasColumn!,
      row: sector.atlasRow!,
      charted: true,
      waterTiles: sector.rows.join('').replace(/[^~lw]/g, '.'),
      oceanTiles: sector.oceanTiles,
    })),
    players: [],
    objectives: [],
    interactions: [],
    anchors: [],
    archive: [],
    battleSessionId: null,
    movementBlocked: null,
    environment: resolveWorldEnvironment(now, {
      ...DEFAULT_WORLD_ENVIRONMENT_SETTINGS,
      frozenMinuteOfDay: 720,
      weatherOverride: 'clear',
    }),
  }
  const ground = document.querySelector<HTMLDivElement>('[data-fixture-ground]') ?? undefined
  const motion = new WorldMotion(view, performance.now())
  const renderer = createMapRenderer(
    canvas,
    motion,
    view,
    (position) => {
      canvas.dataset.destination = JSON.stringify(position)
      if (ground) {
        const now = performance.now()
        const route = localRoute(view, motion.sample(now).position, position)
        if (route?.length) motion.plan(route, view.sectors, now, 'destination')
      }
    },
    () => {},
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    ground,
    undefined,
    false,
    query.get('renderer') === 'sector',
  )
  if (!renderer) throw new Error('World canvas unavailable')
  document.body.dataset.ready = 'true'
}
