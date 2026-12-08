import { MAP_X, MAP_Y } from './map-projection'
import {
  createStaticRasterLayer,
  releaseStaticRaster,
  snapshotStaticRaster,
  type StaticMapRaster,
} from './map-static-raster'
import { drawGroundSurface } from './map-ground-surface'
import type {
  GroundProjectionRequest,
  GroundProjectionResult,
} from './map-ground-projection.worker'

interface GroundProjection {
  canvas: StaticMapRaster
  left: number
  top: number
  width: number
  height: number
  ratio: number
  frame: number
}

/** Reuse the costly affine ground raster; camera movement needs only a native-density translation. */
export function createGroundProjectionCache(pixelLimit = 8_000_000, onReady?: () => void) {
  const entries = new Map<StaticMapRaster, GroundProjection>()
  let pixels = 0
  let frame = 0
  const remove = (source: StaticMapRaster) => {
    const entry = entries.get(source)!
    pixels -= entry.canvas.width * entry.canvas.height
    releaseStaticRaster(entry.canvas)
    entries.delete(source)
  }
  const pending = new Map<
    number,
    {
      source: StaticMapRaster
      projection: Omit<GroundProjection, 'canvas' | 'frame'>
      entryLimit: number
      stale?: boolean
      idle?: number
    }
  >()
  let worker: Worker | null | undefined
  let sequence = 0
  let disposed = false
  const canAdmit = (area: number, entryLimit: number) => {
    let available = pixelLimit - pixels
    let count = entries.size
    for (const entry of entries.values()) {
      if (available >= area && count < entryLimit) return true
      if (entry.frame === frame) return false
      available += entry.canvas.width * entry.canvas.height
      count--
    }
    return available >= area && count < entryLimit
  }
  const admit = (area: number, entryLimit: number) => {
    while (entries.size && (pixels + area > pixelLimit || entries.size >= entryLimit)) {
      const oldest = entries.keys().next().value!
      if (entries.get(oldest)!.frame === frame) return false
      remove(oldest)
    }
    return true
  }
  const insert = (source: StaticMapRaster, entry: GroundProjection) => {
    entries.set(source, entry)
    pixels += entry.canvas.width * entry.canvas.height
    return entry
  }
  const invalidate = (id: number) => {
    const job = pending.get(id)!
    if (job.idle !== undefined) {
      cancelIdleCallback(job.idle)
      pending.delete(id)
    } else job.stale = true
  }
  const disableWorker = () => {
    worker?.terminate()
    worker = null
    for (const id of pending.keys()) invalidate(id)
    pending.clear()
    if (!disposed) onReady?.()
  }
  const projectionWorker = () => {
    if (worker !== undefined) return worker
    if (!onReady || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined')
      return (worker = null)
    try {
      worker = new Worker(new URL('./map-ground-projection.worker.ts', import.meta.url), {
        type: 'module',
      })
      worker.onmessage = ({ data }: MessageEvent<GroundProjectionResult>) => {
        const job = pending.get(data.id)
        pending.delete(data.id)
        const image = data.image
        if (!image) {
          disableWorker()
          return
        }
        if (
          !job ||
          job.stale ||
          disposed ||
          entries.has(job.source) ||
          !admit(image.width * image.height, job.entryLimit)
        ) {
          image.close()
          return
        }
        insert(job.source, { ...job.projection, canvas: image, frame: -1 })
        onReady()
      }
      worker.onerror = disableWorker
      worker.onmessageerror = disableWorker
    } catch {
      disableWorker()
    }
    return worker
  }
  return {
    get pixels() {
      return pixels
    },
    get immutableImages() {
      return [...entries.values()].filter(({ canvas }) => 'close' in canvas).length
    },
    beginFrame() {
      frame++
    },
    get(
      source: StaticMapRaster,
      width: number,
      height: number,
      ratio: number,
      entryLimit = 16,
      allowBuild = true,
      workerOnly = false,
    ) {
      if (![width, height, ratio].every((value) => Number.isFinite(value) && value > 0)) return null
      const cached = entries.get(source)
      if (cached?.width === width && cached.height === height && cached.ratio === ratio) {
        if (workerOnly) return cached
        cached.frame = frame
        entries.delete(source)
        entries.set(source, cached)
        return cached
      }
      if (!allowBuild || (cached && workerOnly)) return null
      const haveIdleCallbacks =
        typeof requestIdleCallback === 'function' && typeof cancelIdleCallback === 'function'
      if (workerOnly && !haveIdleCallbacks) return null
      if (cached) remove(source)
      // Keep every projected corner and its filtered edge inside the bitmap.
      const left = -2
      const top = -2
      const right = Math.ceil(width * MAP_X * ratio) + 2
      const bottom = Math.ceil(height * MAP_Y * ratio) + 2
      const area = (right - left) * (bottom - top)
      if (area > pixelLimit || !canAdmit(area, entryLimit)) return null
      // Keep one retained tile surface per source. The worker rasterizes large
      // affine projections while the existing drawable source covers the view.
      const output = { left, top, width, height, ratio }
      const targetWorker = area >= 80_000 ? projectionWorker() : null
      if (targetWorker && 'close' in source) {
        const outstanding = [...pending].find(([, job]) => job.source === source && !job.stale)
        if (outstanding) {
          const [oldId, job] = outstanding
          const prior = job.projection
          if (prior.width === width && prior.height === height && prior.ratio === ratio) return null
          invalidate(oldId)
        }
        if (pending.size >= 2) return null
        const id = ++sequence
        pending.set(id, { source, projection: output, entryLimit })
        const job = pending.get(id)!
        const submit = () => {
          job.idle = undefined
          try {
            targetWorker.postMessage({
              id,
              source,
              ...output,
              pixelWidth: right - left,
              pixelHeight: bottom - top,
            } satisfies GroundProjectionRequest)
          } catch {
            disableWorker()
          }
        }
        // Structured cloning the bitmap can itself kick native raster work.
        // Give that handoff an idle slot so it cannot extend this draw call.
        if (haveIdleCallbacks)
          job.idle = workerOnly
            ? requestIdleCallback(submit)
            : requestIdleCallback(submit, { timeout: 180 })
        else submit()
        return null
      }
      if (workerOnly) return null
      // Never evict a bitmap already used in this frame.
      if (!admit(area, entryLimit)) return null
      const { canvas, context } = createStaticRasterLayer(right - left, bottom - top)
      if (!context) return null
      context.save()
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.setTransform(ratio * MAP_X, 0, 0, ratio * MAP_Y, -left, -top)
      drawGroundSurface(context, source, width, height, ratio)
      context.restore()
      const image = snapshotStaticRaster(canvas)
      return insert(source, { ...output, canvas: image, frame })
    },
    forget(source: StaticMapRaster) {
      if (entries.has(source)) remove(source)
      for (const [id, job] of pending) if (job.source === source) invalidate(id)
    },
    clear() {
      for (const id of pending.keys()) invalidate(id)
      for (const entry of entries.values()) releaseStaticRaster(entry.canvas)
      entries.clear()
      pixels = 0
    },
    dispose() {
      disposed = true
      this.clear()
      disableWorker()
    },
  }
}
