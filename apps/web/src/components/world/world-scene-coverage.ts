import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { VOID_REALM_COLUMNS, VOID_REALM_ROWS } from '@/world/void-realms'
import { mapSceneDomain } from './map-scene-domain'
import { ATLAS_COLUMNS, ATLAS_ROWS, wrapAtlasColumn, wrappedMapX } from '@/world/topology'
import type { WorldView } from '@/world/types'
import { MAP_X, MAP_Y } from './map-projection'
import type { MapPoint } from './world-motion'
import { worldRenderTerrain } from './map-render-terrain'

type AtlasCells = NonNullable<WorldView['atlas']>
const chartedCells = new WeakMap<AtlasCells, Map<number, AtlasCells[number]>>()

function chartedCellsByCoordinate(atlas: AtlasCells) {
  let cells = chartedCells.get(atlas)
  if (!cells) {
    cells = new Map(
      atlas
        .filter((sector) => sector.charted)
        .map((sector) => [sector.row * ATLAS_COLUMNS + sector.column, sector]),
    )
    chartedCells.set(atlas, cells)
  }
  return cells
}

/** Presentation coverage never grants navigation or player-presence authority. */
export function worldSceneCoversViewport(
  view: WorldView,
  points: readonly MapPoint[],
  viewport: { width: number; height: number; tile: number },
): boolean {
  if (!viewport.width || !viewport.height || !Number.isFinite(viewport.tile) || viewport.tile <= 0)
    return false
  const current = view.sectors.find((sector) => sector.id === view.position.sectorId)
  if (!current) return false
  const halfWidth = viewport.width / viewport.tile / 2
  const halfHeight = viewport.height / viewport.tile / 2
  const extent = (halfWidth / MAP_X + halfHeight / MAP_Y) / 2
  if (!Number.isFinite(extent)) return false
  const intersects = (dx: number, dy: number) => {
    const x = (dx - dy) * MAP_X,
      y = (dx + dy) * MAP_Y
    return (
      x - GRID_HEIGHT * MAP_X <= halfWidth &&
      x + GRID_WIDTH * MAP_X >= -halfWidth &&
      y <= halfHeight &&
      y + (GRID_WIDTH + GRID_HEIGHT) * MAP_Y >= -halfHeight
    )
  }
  const terrain = worldRenderTerrain(view).filter(
    (sector) => sector.cells.length === GRID_WIDTH * GRID_HEIGHT,
  )
  if (!current.charted) {
    const domain = mapSceneDomain(current)
    if (!current.warpedTheme || !(domain.startsWith('void:') || domain === 'uncharted:legacy'))
      return true
    // Only check coverage of supplied ground within this realm. A private
    // sector at a matching public coordinate can never complete the public map.
    const supplied = new Set(
      terrain
        .filter((sector) => mapSceneDomain(sector) === domain)
        .map((sector) => `${sector.sceneColumn}:${sector.sceneRow}`),
    )
    for (const point of points) {
      const minColumn = Math.max(0, Math.floor((point.x - extent) / GRID_WIDTH))
      const maxColumn = Math.min(
        VOID_REALM_COLUMNS - 1,
        Math.floor((point.x + extent) / GRID_WIDTH),
      )
      const minRow = Math.max(0, Math.floor((point.y - extent) / GRID_HEIGHT))
      const maxRow = Math.min(VOID_REALM_ROWS - 1, Math.floor((point.y + extent) / GRID_HEIGHT))
      for (let row = minRow; row <= maxRow; row++)
        for (let column = minColumn; column <= maxColumn; column++)
          if (
            !supplied.has(`${column}:${row}`) &&
            intersects(column * GRID_WIDTH - point.x, row * GRID_HEIGHT - point.y)
          )
            return false
    }
    return true
  }
  if (!view.atlas?.length) return false
  const supplied = new Set(terrain.filter((sector) => sector.charted).map((sector) => sector.id))
  const charted = chartedCellsByCoordinate(view.atlas)
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue
    // Include each projected sector's own footprint before applying the exact
    // intersection test. Longitude wraps and latitude ends at the chart edge.
    const minColumn = Math.floor((point.x - extent - GRID_WIDTH - GRID_HEIGHT / 2) / GRID_WIDTH)
    const maxColumn = Math.ceil((point.x + extent + GRID_HEIGHT / 2) / GRID_WIDTH)
    const columns = Math.min(ATLAS_COLUMNS, maxColumn - minColumn + 1)
    const minRow = Math.max(
      0,
      Math.floor((point.y - extent - GRID_HEIGHT - GRID_WIDTH / 2) / GRID_HEIGHT),
    )
    const maxRow = Math.min(
      ATLAS_ROWS - 1,
      Math.ceil((point.y + extent + GRID_WIDTH / 2) / GRID_HEIGHT),
    )
    for (let row = minRow; row <= maxRow; row++) {
      for (let offset = 0; offset < columns; offset++) {
        const sector = charted.get(row * ATLAS_COLUMNS + wrapAtlasColumn(minColumn + offset))
        if (!sector || supplied.has(sector.id)) continue
        const dx = wrappedMapX(sector.column * GRID_WIDTH, point.x) - point.x
        if (intersects(dx, sector.row * GRID_HEIGHT - point.y)) return false
      }
    }
  }
  return true
}
