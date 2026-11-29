import type { MapPoint } from './world-motion'

/** Shear the painted deck onto its actual walking axis, with vertical stone abutments. */
export function paintArchipelagoBridge(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  start: MapPoint,
  end: MapPoint,
  tile: number,
  deckY: number,
) {
  const [left, right] = start.x < end.x ? [start, end] : [end, start]
  const width = right.x - left.x
  if (width < 1) return
  const height = tile * 13
  ctx.save()
  ctx.transform(1, (right.y - left.y) / width, 0, 1, left.x, left.y)
  ctx.drawImage(image, 0, -height * deckY, width, height)
  ctx.restore()
}
