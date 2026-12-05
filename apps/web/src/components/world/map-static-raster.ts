type StaticMapCanvas = HTMLCanvasElement | OffscreenCanvas
export type StaticMapRaster = StaticMapCanvas | ImageBitmap

/** Paint a static layer directly on the backing that will become its snapshot. */
export function createStaticRasterLayer(
  width: number,
  height: number,
): { canvas: StaticMapCanvas; context: CanvasRenderingContext2D } {
  if (
    typeof OffscreenCanvas !== 'undefined' &&
    typeof OffscreenCanvasRenderingContext2D !== 'undefined'
  ) {
    try {
      const canvas = new OffscreenCanvas(width, height)
      const context = canvas.getContext('2d')
      if (context) {
        // The painters use only the common 2D drawing API.
        return { canvas, context: context as unknown as CanvasRenderingContext2D }
      }
    } catch {
      // Fall back to a detached canvas when offscreen 2D cannot be created.
    }
  }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, context: canvas.getContext('2d')! }
}

export function snapshotStaticRaster(source: StaticMapCanvas): StaticMapRaster {
  if ('transferToImageBitmap' in source) {
    try {
      const image = source.transferToImageBitmap()
      source.width = source.height = 0
      return image
    } catch {
      return source
    }
  }
  if (typeof OffscreenCanvas === 'undefined') return source
  let scratch: OffscreenCanvas | undefined
  try {
    scratch = new OffscreenCanvas(source.width, source.height)
    const context = scratch.getContext('2d')
    if (!context) return source
    context.drawImage(source, 0, 0)
    const image = scratch.transferToImageBitmap()
    source.width = source.height = 0
    return image
  } catch {
    return source
  } finally {
    if (scratch) scratch.width = scratch.height = 0
  }
}

export function releaseStaticRaster(raster: StaticMapRaster) {
  if ('close' in raster) raster.close()
  else raster.width = raster.height = 0
}
