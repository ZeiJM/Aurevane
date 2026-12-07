import { drawGroundSurface } from './map-ground-surface'
import type { StaticMapRaster } from './map-static-raster'

export interface RetainedGroundTile {
  raster: StaticMapRaster
  x: number
  y: number
  required: boolean
}

/**
 * Keep the finished paving in ordinary browser layers. Only the parent
 * transform changes as the camera moves. The stage above still paints effects,
 * actors and depth-sorted scenery.
 */
export function createRetainedGround(plane: HTMLDivElement, pixelLimit: number) {
  const chunks = new Map<StaticMapRaster, HTMLCanvasElement>()
  let pixels = 0
  let signature = ''
  let anchor: RetainedGroundTile | null = null
  let translation = ''

  function hide() {
    if (!plane.hidden) plane.hidden = true
  }

  function remove(raster: StaticMapRaster, chunk: HTMLCanvasElement) {
    pixels -= chunk.width * chunk.height
    chunks.delete(raster)
    chunk.remove()
    chunk.width = chunk.height = 0
  }

  function clear() {
    hide()
    for (const [raster, chunk] of chunks) remove(raster, chunk)
    anchor = null
    translation = ''
  }

  return {
    hide,
    clear,
    present(
      tiles: readonly RetainedGroundTile[],
      width: number,
      height: number,
      ratio: number,
      warm: boolean,
    ) {
      const dimensions = `${width}:${height}:${ratio}`
      if (dimensions !== signature) {
        clear()
        signature = dimensions
      }
      const active = new Set(tiles.map(({ raster }) => raster))
      for (const [raster, chunk] of chunks) if (!active.has(raster)) remove(raster, chunk)

      const chunkWidth = Math.ceil(width * ratio) + 4
      const chunkHeight = Math.ceil(height * ratio) + 4
      const area = chunkWidth * chunkHeight
      const required = tiles.filter((tile) => tile.required)
      if (required.length * area > pixelLimit) {
        hide()
        return { visible: false, waiting: false }
      }
      const missingRequired = required.find(({ raster }) => !chunks.has(raster))
      const candidate = missingRequired ?? tiles.find(({ raster }) => !chunks.has(raster))
      if (warm && candidate) {
        const requiredRasters = new Set(required.map(({ raster }) => raster))
        if (missingRequired && pixels + area > pixelLimit)
          for (const [raster, chunk] of chunks) {
            if (!requiredRasters.has(raster)) remove(raster, chunk)
            if (pixels + area <= pixelLimit) break
          }
        if (pixels + area <= pixelLimit) {
          const chunk = document.createElement('canvas')
          chunk.width = chunkWidth
          chunk.height = chunkHeight
          const context = chunk.getContext('2d')
          if (context) {
            context.imageSmoothingQuality = 'low'
            context.setTransform(ratio, 0, 0, ratio, 2, 2)
            drawGroundSurface(context, candidate.raster, width, height, ratio)
            chunk.style.width = `${chunkWidth / ratio}px`
            chunk.style.height = `${chunkHeight / ratio}px`
            chunks.set(candidate.raster, chunk)
            pixels += area
          }
        }
      }
      const waiting = required.some(({ raster }) => !chunks.has(raster))
      if (!required.length || waiting) {
        hide()
        return { visible: false, waiting }
      }
      const oldAnchor = anchor && tiles.find(({ raster }) => raster === anchor?.raster)
      if (!oldAnchor) anchor = required[0]!
      const origin = oldAnchor ?? anchor!
      const dx = origin.x - anchor!.x
      const dy = origin.y - anchor!.y
      for (const { raster, x, y } of tiles) {
        const chunk = chunks.get(raster)
        if (!chunk) continue
        const left = `${Math.round((x - dx) * ratio) / ratio - 2 / ratio}px`
        const top = `${Math.round((y - dy) * ratio) / ratio - 2 / ratio}px`
        if (chunk.style.left !== left) chunk.style.left = left
        if (chunk.style.top !== top) chunk.style.top = top
        if (chunk.parentNode !== plane) plane.append(chunk)
      }
      const next = `translate3d(${Math.round(dx * ratio) / ratio}px, ${Math.round(dy * ratio) / ratio}px, 0)`
      if (next !== translation) {
        translation = next
        plane.style.transform = next
      }
      if (plane.hidden) plane.hidden = false
      return { visible: true, waiting: false }
    },
  }
}
