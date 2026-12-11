import type { GlobeLocation } from '@/world/globe-math'
import type { WorldAtlasCell } from '@/world/types'
import { globeAtlasDetailPixels, type GlobePainting } from './globe-atlas'
import { globeFallbackPixels, type GlobeFallbackTexture } from './globe-fallback'

export type GlobeRenderRequest =
  | {
      kind: 'atlas'
      cells: readonly WorldAtlasCell[]
      columns: number
      rows: number
      painting?: GlobePainting
    }
  | {
      kind: 'frame'
      texture: GlobeFallbackTexture
      camera: GlobeLocation
      zoom: number
      columns: number
      rows: number
      size: number
      grid: boolean
    }
export type GlobeAtlasDetail = ReturnType<typeof globeAtlasDetailPixels>

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<GlobeRenderRequest>) => void) | null
  postMessage: (result: ImageData | GlobeAtlasDetail, transfer: Transferable[]) => void
}

scope.onmessage = ({ data }) => {
  if (data.kind === 'atlas') {
    const detail = globeAtlasDetailPixels(data.cells, data.columns, data.rows, data.painting)
    scope.postMessage(detail, [
      detail.pixels.buffer as ArrayBuffer,
      detail.ocean.pixels.buffer as ArrayBuffer,
      detail.veil.pixels.buffer as ArrayBuffer,
    ])
    return
  }
  const { texture, camera, zoom, columns, rows, size, grid } = data
  const pixels = globeFallbackPixels(texture, camera, zoom, columns, rows, size, grid)
  scope.postMessage(new ImageData(pixels, size, size), [pixels.buffer])
}
