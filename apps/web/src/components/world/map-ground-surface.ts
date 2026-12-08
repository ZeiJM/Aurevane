import type { StaticMapRaster } from './map-static-raster'

/** Cover only the subpixel gap and resampling footprint between adjacent rasters.
 * Interior pixels keep their exact projection; no grid or texture rescaling. */
export function drawGroundSurface(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  source: StaticMapRaster,
  width: number,
  height: number,
  ratio: number,
) {
  const bleed = 1.25 / ratio,
    sw = source.width,
    sh = source.height
  for (const [sx, sy, sourceWidth, sourceHeight, x, y, w, h] of [
    [0, 0, sw, 1, 0, -bleed, width, bleed],
    [0, sh - 1, sw, 1, 0, height, width, bleed],
    [0, 0, 1, sh, -bleed, 0, bleed, height],
    [sw - 1, 0, 1, sh, width, 0, bleed, height],
    [0, 0, 1, 1, -bleed, -bleed, bleed, bleed],
    [sw - 1, 0, 1, 1, width, -bleed, bleed, bleed],
    [0, sh - 1, 1, 1, -bleed, height, bleed, bleed],
    [sw - 1, sh - 1, 1, 1, width, height, bleed, bleed],
  ])
    context.drawImage(source, sx!, sy!, sourceWidth!, sourceHeight!, x!, y!, w!, h!)
  context.drawImage(source, 0, 0, width, height)
}
