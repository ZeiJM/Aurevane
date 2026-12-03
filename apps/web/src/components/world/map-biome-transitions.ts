import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { seeded } from '@/world/terrain-gen'
import { atlasNeighbor } from '@/world/topology'
import type { WorldAtlasCell, WorldCell, WorldSectorView } from '@/world/types'
import { parseVoidSectorId } from '@/world/void-realms'

export interface BiomeTransitionEdge {
  regionId: string
  side: 0 | 1 | 2 | 3
  /** Half-open tile indices along the shared boundary: [from, to). */
  from: number
  to: number
  width: 4
}

export interface BiomeTransitionCorner {
  horizontalSide: 0 | 2
  verticalSide: 1 | 3
  horizontalRegionId: string
  verticalRegionId: string
  diagonalRegionId: string
  width: 4
}

type BiomeGround = Pick<
  WorldSectorView,
  | 'id'
  | 'atlasColumn'
  | 'atlasRow'
  | 'regionId'
  | 'charted'
  | 'townId'
  | 'landscape'
  | 'cells'
  | 'warpedTheme'
>

function isSnowline(own: BiomeGround, other: BiomeGround) {
  // Keep designed groves and settled districts in their authored art families.
  if (own.townId || other.townId || own.landscape || other.landscape) return false
  return (
    (own.regionId === 'frostmere' && other.regionId === 'starfall-highlands') ||
    (own.regionId === 'starfall-highlands' && other.regionId === 'frostmere')
  )
}

const foreignTreeShare = [0.5, 0.32, 0.13] as const

function mixSnowlineTrees(sector: BiomeGround, edges: readonly BiomeTransitionEdge[]) {
  const treeRegions = new Map<WorldCell, string>()
  for (const cell of sector.cells) {
    if (cell.terrain !== 't') continue
    let nearest: BiomeTransitionEdge | undefined
    let distance = Infinity
    for (const edge of edges) {
      const vertical = edge.side % 2 === 1
      const along = vertical ? cell.y : cell.x
      if (along < edge.from || along >= edge.to) continue
      const across =
        edge.side === 0
          ? cell.y
          : edge.side === 1
            ? GRID_WIDTH - 1 - cell.x
            : edge.side === 2
              ? GRID_HEIGHT - 1 - cell.y
              : cell.x
      if (across < edge.width && across < distance) {
        nearest = edge
        distance = across
      }
    }
    if (
      nearest &&
      seeded(`snowline:${sector.id}:${cell.x}:${cell.y}`)() < foreignTreeShare[distance]!
    )
      treeRegions.set(cell, nearest.regionId)
  }
  return treeRegions
}

export function buildBiomeTransitions(sectors: readonly BiomeGround[]) {
  const publicSectors = sectors.filter(
    (sector) => sector.charted && sector.atlasColumn !== undefined && sector.atlasRow !== undefined,
  )
  const byAddress = new Map(
    publicSectors.map((sector) => [`${sector.atlasColumn}:${sector.atlasRow}`, sector]),
  )
  const voidAddresses = new Map(
    sectors.flatMap((sector) => {
      const address = sector.warpedTheme && parseVoidSectorId(sector.id)
      return address ? [[sector.id, address] as const] : []
    }),
  )
  const byVoidAddress = new Map(
    sectors.flatMap((sector) => {
      const address = voidAddresses.get(sector.id)
      return address
        ? [[`${address.realmId}:${address.column}:${address.row}`, sector] as const]
        : []
    }),
  )
  const boundaries = new Map(
    [...publicSectors, ...byVoidAddress.values()].map((sector) => [
      sector.id,
      new Map(sector.cells.map((cell) => [`${cell.x}:${cell.y}`, cell.terrain])),
    ]),
  )
  const offsets = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ] as const
  return new Map(
    sectors.map((sector) => {
      const edges: BiomeTransitionEdge[] = []
      const corners: BiomeTransitionCorner[] = []
      const snowlineEdges: BiomeTransitionEdge[] = []
      if (boundaries.has(sector.id)) {
        const local = voidAddresses.get(sector.id)
        const material = (ground: BiomeGround) => ground.warpedTheme ?? ground.regionId
        const dryBoundary = (terrain: WorldCell['terrain'] | undefined) =>
          terrain !== undefined &&
          terrain !== '~' &&
          terrain !== 'l' &&
          (!local || (terrain !== '?' && terrain !== 'w' && terrain !== 'j'))
        const neighborAt = (dx: number, dy: number) => {
          if (local)
            return byVoidAddress.get(`${local.realmId}:${local.column + dx}:${local.row + dy}`)
          const address = atlasNeighbor(sector.atlasColumn!, sector.atlasRow!, dx, dy)
          return address && byAddress.get(`${address.column}:${address.row}`)
        }
        for (const [sideIndex, [dx, dy]] of offsets.entries()) {
          const side = sideIndex as BiomeTransitionEdge['side']
          const neighbor = neighborAt(dx, dy)
          if (!neighbor) continue
          const ownCells = boundaries.get(sector.id)!
          const otherCells = boundaries.get(neighbor.id)!
          const mixTrees = !local && isSnowline(sector, neighbor)
          const length = side % 2 === 0 ? GRID_WIDTH : GRID_HEIGHT
          let from: number | null = null
          for (let index = 0; index <= length; index++) {
            let dry = false
            if (index < length) {
              const ownKey =
                side === 0
                  ? `${index}:0`
                  : side === 1
                    ? `${GRID_WIDTH - 1}:${index}`
                    : side === 2
                      ? `${index}:${GRID_HEIGHT - 1}`
                      : `0:${index}`
              const otherKey =
                side === 0
                  ? `${index}:${GRID_HEIGHT - 1}`
                  : side === 1
                    ? `0:${index}`
                    : side === 2
                      ? `${index}:0`
                      : `${GRID_WIDTH - 1}:${index}`
              const pair = [ownCells.get(ownKey), otherCells.get(otherKey)]
              dry = pair.every(dryBoundary)
            }
            if (dry && from === null) from = index
            if (!dry && from !== null) {
              if (material(neighbor) !== material(sector)) {
                const edge = {
                  regionId: material(neighbor),
                  side,
                  from,
                  to: index,
                  width: 4,
                } as const
                edges.push(edge)
                if (mixTrees) snowlineEdges.push(edge)
              }
              from = null
            }
          }
        }
        for (const horizontalSide of [0, 2] as const)
          for (const verticalSide of [1, 3] as const) {
            const dx = verticalSide === 1 ? 1 : -1
            const dy = horizontalSide === 0 ? -1 : 1
            const horizontal = neighborAt(0, dy)
            const vertical = neighborAt(dx, 0)
            const diagonal = neighborAt(dx, dy)
            const ownX = dx > 0 ? GRID_WIDTH - 1 : 0
            const ownY = dy < 0 ? 0 : GRID_HEIGHT - 1
            const otherX = dx > 0 ? 0 : GRID_WIDTH - 1
            const otherY = dy < 0 ? GRID_HEIGHT - 1 : 0
            if (!horizontal || !vertical || !diagonal) continue
            const meeting = [
              boundaries.get(sector.id)!.get(`${ownX}:${ownY}`),
              boundaries.get(horizontal.id)!.get(`${ownX}:${otherY}`),
              boundaries.get(vertical.id)!.get(`${otherX}:${ownY}`),
              boundaries.get(diagonal.id)!.get(`${otherX}:${otherY}`),
            ]
            if (!meeting.every(dryBoundary)) continue
            if (
              [horizontal, vertical, diagonal].every(
                (entry) => material(entry) === material(sector),
              )
            )
              continue
            corners.push({
              horizontalSide,
              verticalSide,
              horizontalRegionId: material(horizontal),
              verticalRegionId: material(vertical),
              diagonalRegionId: material(diagonal),
              width: 4,
            })
          }
      }
      const treeRegions = snowlineEdges.length ? mixSnowlineTrees(sector, snowlineEdges) : undefined
      return [
        sector.id,
        {
          // Supplied neighbors still prove every transition, but an unchanged
          // painted result must retain its raster as the loaded scene advances.
          key: JSON.stringify([
            sector.warpedTheme ?? sector.regionId,
            edges,
            corners,
            [...(treeRegions ?? [])].map(([cell, regionId]) => [cell.x, cell.y, regionId]),
          ]),
          edges,
          corners,
          treeRegions,
        },
      ] as const
    }),
  )
}

/** Match detailed biome edges in the paint-only chart when scenery is out of reach. */
export function publicChartBiomeTransition(
  sector: WorldAtlasCell,
  charted: (column: number, row: number) => WorldAtlasCell | undefined,
) {
  const nearby = [sector]
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue
      const address = atlasNeighbor(sector.column, sector.row, dx, dy)
      const other = address && charted(address.column, address.row)
      if (other?.charted) nearby.push(other)
    }
  if (nearby.every(({ regionId }) => regionId === sector.regionId)) return
  const grounds = nearby.map((entry): BiomeGround => ({
    id: entry.id,
    atlasColumn: entry.column,
    atlasRow: entry.row,
    regionId: entry.regionId,
    charted: true,
    townId: entry.townId,
    cells: Array.from({ length: GRID_WIDTH * GRID_HEIGHT }, (_, index) => ({
      x: index % GRID_WIDTH,
      y: Math.floor(index / GRID_WIDTH),
      terrain: entry.oceanTiles?.[index] === '~' ? '~' : (entry.waterTiles?.[index] ?? '.'),
      walkable: false,
      safe: false,
    })),
  }))
  const transition = buildBiomeTransitions(grounds).get(sector.id)!
  if (transition.edges.length || transition.corners.length)
    return { ...transition, cells: grounds[0]!.cells, oceanTiles: sector.oceanTiles }
}
