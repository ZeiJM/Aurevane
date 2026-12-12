import { sectorMapOrigin, WORLD_MAP_WIDTH } from '@/world/topology'
import type { WorldCell, WorldSectorView } from '@/world/types'
import type { BridgeDeck } from './map-bridge-deck'
import { MAP_X, MAP_Y } from './map-projection'
import { mapSceneDomain } from './map-scene-domain'
import { isWaterTerrain } from './map-water'
import type { MapPoint } from './world-motion'

export interface BridgeStrip {
  x: number
  y: number
  width: number
  height: number
  axis: number
}
export function bridgeBounds(strips: readonly BridgeStrip[]) {
  const x = Math.min(...strips.map((strip) => strip.x))
  const y = Math.min(...strips.map((strip) => strip.y))
  return {
    x,
    y,
    width: Math.max(...strips.map((strip) => strip.x + strip.width)) - x,
    height: Math.max(...strips.map((strip) => strip.y + strip.height)) - y,
  }
}
export interface FeaturePlacement {
  point: MapPoint
  width: number
  height: number
  anchorX: number
  anchorY: number
  mirror: boolean
  source?: readonly [number, number, number, number]
  underpass?: 'water' | 'lava'
  span?: number
  deck?: BridgeDeck
  fallMaterial?: 'water' | 'lava'
  bridgeStrips?: BridgeStrip[]
}
export function isBridgeRoad(cell: WorldCell | undefined): boolean {
  return Boolean(cell?.walkable && (cell.terrain === '=' || cell.terrain === 's'))
}
/** Positions are presentation-only and use exclusively supplied, known terrain. */
export function indexFeaturePlacements(sectors: readonly WorldSectorView[]) {
  const fields = new Map<string, Map<string, FeaturePlacement | null>>()
  const known = new Map<string, WorldCell>()
  const namespace = mapSceneDomain
  const address = (sector: WorldSectorView, x: number, y: number) =>
    `${namespace(sector)}:${namespace(sector) === 'atlas' ? ((x % WORLD_MAP_WIDTH) + WORLD_MAP_WIDTH) % WORLD_MAP_WIDTH : x}:${y}`
  const at = (sector: WorldSectorView, x: number, y: number) => known.get(address(sector, x, y))
  const liquid = (cell: WorldCell | undefined) =>
    isWaterTerrain(cell?.terrain) || cell?.terrain === 'l'
  const fallMaterial = (cell: WorldCell | undefined) => {
    if (cell?.walkable) return undefined
    if (cell?.terrain === 'l') return 'lava'
    return isWaterTerrain(cell?.terrain) ? 'water' : undefined
  }
  for (const sector of sectors) {
    const origin = sectorMapOrigin(sector)
    for (const cell of sector.cells)
      known.set(address(sector, origin.x + cell.x, origin.y + cell.y), cell)
  }
  for (const sector of sectors) {
    const placements = new Map<string, FeaturePlacement | null>()
    fields.set(sector.id, placements)
    const origin = sectorMapOrigin(sector)
    for (const landmark of sector.landmarks) {
      const x = origin.x + landmark.x,
        y = origin.y + landmark.y
      if (landmark.kind === 'bridge') {
        placements.set(landmark.id, null)
        if (!isBridgeRoad(at(sector, x, y))) continue
        for (const axis of [0, 1]) {
          const dx = axis === 0 ? 1 : 0,
            dy = axis === 1 ? 1 : 0
          const crossing = (cx: number, cy: number) => {
            const cell = at(sector, cx, cy)
            if (!isBridgeRoad(cell)) return null
            const waterSide = (sign: number) => {
              for (let i = 1; i <= 4; i++) {
                const next = at(sector, cx + dy * sign * i, cy + dx * sign * i)
                if (liquid(next))
                  return { terrain: isWaterTerrain(next!.terrain) ? '~' : 'l', distance: i }
                if (!isBridgeRoad(next)) break
              }
              return null
            }
            const a = waterSide(-1),
              b = waterSide(1)
            return a !== null && b !== null && a.terrain === b.terrain
              ? { terrain: a.terrain, from: a.distance, to: b.distance }
              : null
          }
          if (!crossing(x, y)) continue
          let before = 0,
            after = 0
          while (before < 5 && crossing(x - (before + 1) * dx, y - (before + 1) * dy)) before++
          while (after < 5 && crossing(x + (after + 1) * dx, y + (after + 1) * dy)) after++
          if (before === 5 || after === 5) continue
          const a = at(sector, x - (before + 1) * dx, y - (before + 1) * dy),
            b = at(sector, x + (after + 1) * dx, y + (after + 1) * dy)
          if (!a?.walkable || !b?.walkable || liquid(a) || liquid(b)) continue
          const span = before + after + 2
          const bridgeStrips: BridgeStrip[] = []
          for (let offset = -before; offset <= after; offset++) {
            const cx = x + offset * dx,
              cy = y + offset * dy,
              support = crossing(cx, cy)!
            bridgeStrips.push({
              x: cx - dy * (support.from - 1),
              y: cy - dx * (support.from - 1),
              width: axis === 0 ? 1 : support.from + support.to - 1,
              height: axis === 0 ? support.from + support.to - 1 : 1,
              axis,
            })
          }
          const point = {
            x: x + 0.5 + ((after - before) * dx) / 2,
            y: y + 0.5 + ((after - before) * dy) / 2,
          }
          const bounds = bridgeBounds(bridgeStrips)
          const across = axis === 0 ? 'y' : 'x'
          const left = point[across] - bounds[across]
          placements.set(landmark.id, {
            point,
            width: axis === 0 ? span * MAP_X : bounds.width * MAP_X + 0.5,
            height: (axis === 1 ? span : bounds.height) * MAP_Y + 0.5,
            anchorX: 0.5,
            anchorY: 0.5,
            mirror: false,
            deck: {
              point,
              span,
              profile: 'footbridge',
              along: axis === 0 ? 'x' : 'y',
              left,
              right: bounds[axis === 0 ? 'height' : 'width'] - left,
            },
            source: [950 / 1774, 60 / 887, 460 / 1774, 380 / 887],
            underpass: crossing(x, y)!.terrain === 'l' ? 'lava' : 'water',
            bridgeStrips,
            span,
          })
          break
        }
      } else if (
        landmark.sceneryIndex === 4 ||
        (landmark.sceneryIndex === undefined &&
          (landmark.kind === 'spring' || landmark.kind === 'grove'))
      ) {
        placements.set(landmark.id, null)
        if (!at(sector, x, y)?.walkable) continue
        if (landmark.sceneryIndex === 4) {
          // The art is north-to-south. Use a channel with a real feeder and
          // receiving reach, even when the latter continues under a bridge.
          let best = 3.25
          for (let dy = -3; dy <= 3; dy++)
            for (let dx = -3; dx <= 3; dx++) {
              const distance = Math.hypot(dx, dy)
              if (distance >= best) continue
              const cx = x + dx,
                cy = y + dy
              const material = fallMaterial(at(sector, cx, cy))
              const next = at(sector, cx, cy + 1)
              if (
                !material ||
                fallMaterial(at(sector, cx, cy - 1)) !== material ||
                fallMaterial(at(sector, cx, cy - 2)) !== material ||
                (fallMaterial(next) !== material &&
                  (!isBridgeRoad(next) || fallMaterial(at(sector, cx, cy + 2)) !== material))
              )
                continue
              best = distance
              placements.set(landmark.id, {
                point: { x: cx + 0.5, y: cy + 0.73 },
                width: sector.charted ? 3.35 : 2.85,
                height: sector.charted ? 3.65 : 2.9,
                anchorX: 0.5,
                anchorY: 0.94,
                fallMaterial: material,
                mirror: false,
              })
            }
          continue
        }
        let closest: MapPoint | null = null,
          distance = 3.25
        for (const candidate of sectors) {
          if (namespace(candidate) !== namespace(sector)) continue
          const o = sectorMapOrigin(candidate, namespace(sector) === 'atlas' ? x : undefined)
          for (const cell of candidate.cells) {
            const material = fallMaterial(cell)
            if (material !== 'water') continue
            const wx = o.x + cell.x,
              wy = o.y + cell.y,
              d = Math.hypot(wx - x, wy - y)
            if (d < distance) {
              closest = { x: wx + 0.5, y: wy + 0.5 }
              distance = d
            }
          }
        }
        if (!closest) continue
        placements.set(landmark.id, {
          point: closest,
          width: 1.55,
          height: 1.55,
          anchorX: 0.53,
          anchorY: 0.66,
          source: [975 / 1774, 480 / 887, 453 / 1774, 372 / 887],
          mirror: false,
        })
      }
    }
  }
  return fields
}
