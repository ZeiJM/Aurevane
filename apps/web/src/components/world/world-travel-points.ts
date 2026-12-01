import { ASTERWAKE_GOLDEN_TREE } from '@/world/asterwake'
import { canWalkPublicAtlas, reachableAtlasArrival } from '@/world/atlas-walking'
import { grandDiscoverySectorName } from '@/world/discovery-sites'
import { publicFerryTerminals } from '@/world/ferry'
import type { WorldAtlasCell, WorldPosition, WorldView } from '@/world/types'

export function worldTravelDestination(sectorId: string, isola = false): WorldPosition {
  if (sectorId === ASTERWAKE_GOLDEN_TREE.sectorId) return { sectorId, x: 6, y: 6 }
  return (
    publicFerryTerminals(isola).find(({ dock }) => dock.sectorId === sectorId)?.dock ?? {
      sectorId,
      x: 6,
      y: 4,
    }
  )
}

export function worldReachableTravelDestination(
  from: WorldPosition,
  sectorId: string,
  chart?: readonly WorldAtlasCell[],
) {
  const regionalDock = chart?.find(({ id }) => id === sectorId)?.terminal
  const isola = Boolean(chart)
  const port = publicFerryTerminals(isola).some(({ dock }) => dock.sectorId === sectorId)
  const preferred = regionalDock
    ? { sectorId, ...regionalDock }
    : worldTravelDestination(sectorId, isola)
  if (regionalDock || sectorId === ASTERWAKE_GOLDEN_TREE.sectorId || port) {
    return canWalkPublicAtlas(from, preferred, chart) ? preferred : null
  }
  return reachableAtlasArrival(from, preferred, chart)
}

export function worldKeyLocations(
  { atlas, anchors, geography }: Pick<WorldView, 'atlas' | 'anchors' | 'geography'>,
  favorite: string | null,
) {
  const named = new Set([
    ...anchors.map((anchor) => anchor.sectorId),
    ...publicFerryTerminals(geography === 'isola-archipelago-v1').map(({ dock }) => dock.sectorId),
    ASTERWAKE_GOLDEN_TREE.sectorId,
    favorite,
  ])
  return (atlas ?? [])
    .filter(
      (cell) =>
        cell.charted &&
        (cell.townId === cell.id ||
          cell.terminal ||
          named.has(cell.id) ||
          grandDiscoverySectorName(cell.id) !== undefined),
    )
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.row - b.row || a.column - b.column)
}
