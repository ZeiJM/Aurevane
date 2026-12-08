import { MAP_X, MAP_Y } from './map-projection'
import { drawGroundSurface } from './map-ground-surface'

export type GroundProjectionRequest = {
  id: number
  source: ImageBitmap
  left: number
  top: number
  width: number
  height: number
  ratio: number
  pixelWidth: number
  pixelHeight: number
}
export type GroundProjectionResult = { id: number; image?: ImageBitmap }

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<GroundProjectionRequest>) => void) | null
  postMessage: (message: GroundProjectionResult, transfer?: Transferable[]) => void
}

scope.onmessage = ({ data }) => {
  const { id, source, width, height, ratio, left, top, pixelWidth, pixelHeight } = data
  try {
    const canvas = new OffscreenCanvas(pixelWidth, pixelHeight)
    const context = canvas.getContext('2d')
    if (!context) {
      scope.postMessage({ id })
      return
    }
    context.imageSmoothingQuality = 'high'
    context.setTransform(ratio * MAP_X, 0, 0, ratio * MAP_Y, -left, -top)
    drawGroundSurface(context, source, width, height, ratio)
    const image = canvas.transferToImageBitmap()
    scope.postMessage({ id, image }, [image])
  } catch {
    scope.postMessage({ id })
  } finally {
    source.close()
  }
}
