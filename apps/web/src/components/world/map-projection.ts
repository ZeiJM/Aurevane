import type { AppearanceFacing } from '@/appearance/appearance-manifest'
import type { MapPoint } from './world-motion'
// The local ground plane is north-up. A shorter row retains the overhead pitch;
// sprites keep their height above their surveyed ground contacts.
export const MAP_X = 0.96,
  MAP_Y = 0.82

// Contact measurements in existing illustrated sprites use their original asset plane.
export const ART_MAP_X = 0.85,
  ART_MAP_Y = 0.44

// The ferry has a long, narrow deck. Its painting and input use this same projection.
export const FERRY_ROW_SCALE = 0.42
export function projectMapPoint(
  point: MapPoint,
  camera: MapPoint,
  pan: MapPoint,
  tile: number,
  width: number,
  height: number,
  rowScale = 1,
) {
  const x = point.x - camera.x - pan.x,
    y = (point.y - camera.y - pan.y) * rowScale
  return { x: width / 2 + x * tile * MAP_X, y: height / 2 + y * tile * MAP_Y }
}
/** Faces along the avatar's movement in the rendered view, independent of camera motion. */
export function mapWalkFacing(dx: number, dy: number): AppearanceFacing {
  const across = dx * MAP_X
  const depth = dy * MAP_Y
  if (Math.abs(across) >= Math.abs(depth)) return across > 0 ? 'east' : 'west'
  return depth > 0 ? 'south' : 'north'
}
export function unprojectMapPoint(
  point: MapPoint,
  camera: MapPoint,
  pan: MapPoint,
  tile: number,
  width: number,
  height: number,
  rowScale = 1,
) {
  const x = (point.x - width / 2) / (tile * MAP_X),
    y = (point.y - height / 2) / (tile * MAP_Y)
  return { x: x + camera.x + pan.x, y: y / rowScale + camera.y + pan.y }
}
