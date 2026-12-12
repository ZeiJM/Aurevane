import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import {
  hashWorldBackingPixels,
  installWorldRenderTiming,
  installWorldPeerDrawCapture,
  readWorldMotionDiagnostics,
  readWorldPeerDrawCapture,
  readWorldRenderTiming,
  startWorldFrameCounting,
} from './world-render-diagnostics'

describe('precise native frame count startup', () => {
  it('waits for a newly completed count instead of returning the old statistics batch', async () => {
    let notify!: () => void
    const disconnect = vi.fn()
    const observe = vi.fn()
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(callback: () => void) {
          notify = callback
        }
        observe = observe
        disconnect = disconnect
      },
    )
    try {
      const canvas = { dataset: { renderFrames: '120' } } as unknown as HTMLCanvasElement
      const ready = startWorldFrameCounting(canvas)
      let resolved = false
      void ready.then(() => {
        resolved = true
      })
      await Promise.resolve()
      expect(resolved).toBe(false)
      expect(canvas.dataset.renderDiagnostics).toBe('frames')
      expect(observe).toHaveBeenCalledWith(canvas, {
        attributes: true,
        attributeFilter: ['data-render-frames'],
      })
      canvas.dataset.renderFrames = '137'
      notify()
      await expect(ready).resolves.toBe(137)
      expect(disconnect).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it.each(['0', '-1', 'NaN', '1.5'])('rejects malformed completed counts (%s)', async (value) => {
    let notify!: () => void
    const disconnect = vi.fn()
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor(callback: () => void) {
          notify = callback
        }
        observe() {}
        disconnect = disconnect
      },
    )
    try {
      const canvas = { dataset: {} } as HTMLCanvasElement
      const ready = startWorldFrameCounting(canvas)
      canvas.dataset.renderFrames = value
      notify()
      await expect(ready).rejects.toThrow('Invalid completed frame count')
      expect(disconnect).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

function observedDataset() {
  const observers: { callback: () => void; attributes: string[] }[] = []
  vi.stubGlobal(
    'MutationObserver',
    class {
      constructor(private callback: () => void) {}
      observe(_target: unknown, options: MutationObserverInit) {
        observers.push({ callback: this.callback, attributes: options.attributeFilter ?? [] })
      }
    },
  )
  const queued = new Set<() => void>()
  return new Proxy({} as Record<string, string>, {
    set(target, key: string, value: string) {
      target[key] = value
      const attribute = `data-${key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`
      for (const observer of observers) {
        if (!observer.attributes.includes(attribute) || queued.has(observer.callback)) continue
        queued.add(observer.callback)
        queueMicrotask(() => {
          queued.delete(observer.callback)
          observer.callback()
        })
      }
      return true
    },
  })
}

function capture() {
  const draw = vi.fn()
  const context = { fillText: draw }
  const canvas = { dataset: observedDataset() } as HTMLCanvasElement
  vi.stubGlobal('document', { querySelector: () => ({ getContext: () => context }) })
  installWorldRenderTiming(canvas)
  return { canvas, context, draw }
}
const frame = (frameAt: number) => ({
  frameAt,
  rafAt: frameAt - 60,
  startedAt: frameAt + 60,
  callbackDelayMs: 60,
  completedAt: frameAt + 100,
  updates: 1,
  updateMs: 19,
  peerUpdateMs: 0,
  lastPeerUpdateAt: frameAt - 10,
  terrainIndexes: 1,
  terrainIndexMs: 19,
  groundBuilds: 1,
  groundBuildMs: 7,
  groundResamples: 0,
  groundResampleMs: 0,
  biomeRasterBuilds: 3,
  biomeRasters: 12,
  biomeRasterPixels: 600_000,
  prepareMs: 0,
  terrainMs: 7,
  sceneryMs: 22,
  weatherVeilBuilds: 1,
  weatherVeilPixels: 1_175_056,
  atmosphereMs: 0,
  identityMs: 11,
})

describe('native renderer timing capture', () => {
  it('reuses one timing observer when a later movement phase resets capture', () => {
    let observers = 0
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor() {}
        observe() {
          observers++
        }
      },
    )
    const canvas = { dataset: {} } as HTMLCanvasElement
    try {
      installWorldRenderTiming(canvas)
      installWorldRenderTiming(canvas)
      expect(observers).toBe(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('captures completed frames while the identity surface is retained without fillText', async () => {
    const { canvas } = capture()
    try {
      canvas.dataset.renderTiming = JSON.stringify(frame(10))
      await Promise.resolve()
      canvas.dataset.renderTiming = JSON.stringify(frame(20))
      await Promise.resolve()
      expect(readWorldRenderTiming(canvas)).toEqual([frame(10), frame(20)])
      expect(canvas.dataset.testRenderTimings).toBeUndefined()
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('captures completed frame work after the original identity draw and omits raw fields', async () => {
    const { canvas, context, draw } = capture()
    try {
      expect(canvas.dataset.renderDiagnostics).toBe('timing')
      canvas.dataset.renderTiming = JSON.stringify(frame(10))
      context.fillText('private-name', 4, 5)
      context.fillText('private-name', 4, 5, 100)
      expect(draw.mock.calls).toEqual([
        ['private-name', 4, 5],
        ['private-name', 4, 5, 100],
      ])
      expect(canvas.dataset.testRenderTimings).toBeUndefined()
      // The renderer publishes its total only after all identity drawing returns.
      canvas.dataset.renderTiming = JSON.stringify({
        ...frame(20),
        id: 'private-id',
        url: 'secret-url',
      })
      await Promise.resolve()
      const rows = readWorldRenderTiming(canvas)
      expect(rows).toEqual([frame(20)])
      const raw = JSON.stringify(rows)
      for (const forbidden of ['private-name', 'private-id', 'secret-url'])
        expect(raw).not.toContain(forbidden)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('retains at most 1500 complete frames and drops invalid timing records', async () => {
    const { canvas, context } = capture()
    try {
      for (let i = 0; i < 1502; i++) {
        context.fillText('peer', 4, 5)
        canvas.dataset.renderTiming = JSON.stringify(frame(i))
        await Promise.resolve()
      }
      expect(canvas.dataset.testRenderTimings).toBeUndefined()
      const rows = readWorldRenderTiming(canvas)
      expect(rows).toHaveLength(1500)
      expect(rows[0]).toEqual(frame(2))
      expect(rows.at(-1)).toEqual(frame(1501))
      for (const invalid of [
        '{broken',
        '{}',
        JSON.stringify({ ...frame(1502), identityMs: null }),
      ]) {
        canvas.dataset.renderTiming = invalid
        context.fillText('peer', 4, 5)
        await Promise.resolve()
      }
      expect(readWorldRenderTiming(canvas)).toEqual(rows)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('native peer draw capture', () => {
  it('reuses both patched contexts and one observer when a later phase resets capture', () => {
    let observers = 0
    vi.stubGlobal(
      'MutationObserver',
      class {
        constructor() {}
        observe() {
          observers++
        }
      },
    )
    const context = { fillText: vi.fn(), clearRect: vi.fn() }
    const identity = { getContext: () => context }
    const terrain = { fillText: vi.fn() }
    const canvas = { dataset: {}, getContext: () => terrain } as unknown as HTMLCanvasElement
    vi.stubGlobal('document', { querySelector: () => identity })
    try {
      installWorldPeerDrawCapture(canvas, {
        name: 'First peer',
        sampleKey: 'testRemoteDraws',
        limit: 20,
      })
      const fillText = context.fillText
      const clearRect = context.clearRect
      const terrainText = terrain.fillText
      installWorldPeerDrawCapture(canvas, {
        name: 'Second peer',
        sampleKey: 'testMovingObserverDraws',
        limit: 20,
      })
      expect(observers).toBe(1)
      expect(context.fillText).toBe(fillText)
      expect(context.clearRect).toBe(clearRect)
      expect(terrain.fillText).toBe(terrainText)
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('samples a retained real nameplate as its moving camera advances, then drops cleared labels', async () => {
    const context = { fillText: vi.fn(), clearRect: vi.fn() }
    const identity = {
      clientWidth: 800,
      clientHeight: 600,
      width: 800,
      style: { visibility: '' },
      getContext: () => context,
    }
    const canvas = {
      dataset: observedDataset(),
      getContext: () => ({ fillText: vi.fn() }),
    } as unknown as HTMLCanvasElement
    Object.assign(canvas.dataset, {
      tileSize: '64',
      mapScaleX: '0.96',
      mapScaleY: '0.82',
      frameNow: '100',
      frameStarted: '100',
      cameraX: '10',
      cameraY: '20',
    })
    vi.stubGlobal('document', { querySelector: () => identity })
    const clock = vi.spyOn(performance, 'now').mockReturnValue(110)
    try {
      installWorldPeerDrawCapture(canvas, { name: 'Peer', sampleKey: 'testRemoteDraws', limit: 20 })
      context.fillText('Peer', 461.44, 300)
      await Promise.resolve()
      // Identical relative positions retain the actual painted label. World x
      // still advances with the camera, even though fillText is never repeated.
      clock.mockReturnValue(130)
      canvas.dataset.cameraX = '10.1'
      canvas.dataset.frameNow = '120'
      await Promise.resolve()
      const samples = readWorldPeerDrawCapture(canvas)
      expect(readWorldMotionDiagnostics(canvas)).toEqual({
        remote: samples,
        moving: [],
        renderTimings: [],
        longTasks: [],
      })
      expect(canvas.dataset.testRemoteDraws).toBeUndefined()
      expect(samples).toHaveLength(2)
      expect(samples[1].x - samples[0].x).toBeCloseTo(0.1)
      expect(samples[1].screenX).toBe(samples[0].screenX)
      expect(samples.map((sample) => sample.frameAt)).toEqual([100, 120])
      canvas.dataset.frameNow = '120'
      await Promise.resolve()
      expect(readWorldPeerDrawCapture(canvas)).toEqual(samples)
      // A frame that removes or occludes the peer must not reuse its old label.
      context.clearRect(0, 0, 800, 600)
      canvas.dataset.frameNow = '140'
      await Promise.resolve()
      expect(readWorldPeerDrawCapture(canvas)).toEqual(samples)
    } finally {
      clock.mockRestore()
      vi.unstubAllGlobals()
    }
  })
  it('reads both presentation surfaces and never carries a stage label into a new frame', async () => {
    const terrain = { fillText: vi.fn() }
    const context = { fillText: vi.fn(), clearRect: vi.fn() }
    const identity = {
      clientWidth: 800,
      clientHeight: 600,
      width: 1600,
      style: { visibility: '' },
      getContext: () => context,
    }
    const canvas = {
      clientWidth: 800,
      clientHeight: 600,
      width: 800,
      getContext: () => terrain,
      dataset: observedDataset(),
    } as unknown as HTMLCanvasElement
    Object.assign(canvas.dataset, {
      tileSize: '64',
      mapScaleX: '0.96',
      mapScaleY: '0.82',
      frameNow: '100',
      frameStarted: '100',
      cameraX: '10',
      cameraY: '20',
    })
    vi.stubGlobal('document', { querySelector: () => identity })
    try {
      installWorldPeerDrawCapture(canvas, { name: 'Peer', sampleKey: 'testRemoteDraws', limit: 20 })
      context.fillText('Peer', 461.44, 300)
      await Promise.resolve()
      canvas.dataset.frameNow = '120'
      identity.style.visibility = 'hidden'
      await Promise.resolve()
      canvas.dataset.frameNow = '140'
      terrain.fillText('Peer', 461.44, 300)
      await Promise.resolve()
      canvas.dataset.frameNow = '160'
      await Promise.resolve()
      canvas.dataset.frameNow = '180'
      identity.style.visibility = ''
      context.fillText('Peer', 461.44, 300)
      await Promise.resolve()
      expect(
        readWorldPeerDrawCapture(canvas).map(({ frameAt, identityRatio }) => [
          frameAt,
          identityRatio,
        ]),
      ).toEqual([
        [100, 2],
        [140, 1],
        [180, 2],
      ])
    } finally {
      vi.unstubAllGlobals()
    }
  })
  it('removes camera settling from a stationary peer while retaining actual frame/paint clocks', () => {
    const draw = vi.fn()
    const context = { fillText: draw, clearRect: vi.fn() }
    const identity = {
      clientWidth: 800,
      clientHeight: 600,
      width: 800,
      style: { visibility: '' },
      getContext: () => context,
    }
    const canvas = {
      getContext: () => ({ fillText: vi.fn() }),
      dataset: Object.assign(observedDataset(), {
        tileSize: '64',
        mapScaleX: '0.96',
        mapScaleY: '0.82',
        frameNow: '100',
        frameStarted: '190',
        cameraX: '10',
        cameraY: '20',
      }),
    } as unknown as HTMLCanvasElement
    vi.stubGlobal('document', { querySelector: () => identity })
    const clock = vi.spyOn(performance, 'now').mockReturnValue(200)
    try {
      installWorldPeerDrawCapture(canvas, { name: 'Peer', sampleKey: 'testRemoteDraws', limit: 2 })
      context.fillText('Peer', 461.44, 300)
      canvas.dataset.frameNow = '116.7'
      canvas.dataset.cameraX = '10.5'
      clock.mockReturnValue(210)
      context.fillText('Peer', 430.72, 300, 100)
      const samples = readWorldPeerDrawCapture(canvas)
      expect(samples).toHaveLength(2)
      for (const sample of samples) {
        expect(sample.x).toBeCloseTo(11)
        expect(sample.y).toBeCloseTo(20)
        expect(sample.tileSize).toBe(64)
        expect(sample.identityRatio).toBe(1)
      }
      expect(samples.map((sample) => sample.frameAt)).toEqual([100, 116.7])
      expect(samples.map((sample) => sample.at)).toEqual([200, 210])
      expect(draw.mock.calls).toEqual([
        ['Peer', 461.44, 300],
        ['Peer', 430.72, 300, 100],
      ])
      context.fillText('Other', 1, 2)
      expect(readWorldPeerDrawCapture(canvas)).toHaveLength(2)
      context.fillText('Peer', 430.72, 300)
      expect(readWorldPeerDrawCapture(canvas)).toHaveLength(2)
      expect(JSON.stringify(readWorldPeerDrawCapture(canvas))).not.toContain('Peer')
      installWorldPeerDrawCapture(canvas, {
        name: 'Moving traveller',
        sampleKey: 'testMovingObserverDraws',
        limit: 2,
      })
      canvas.dataset.frameNow = '211'
      context.fillText('Moving traveller', 430.72, 300)
      const renderTimings = [frame(211)]
      const longTasks = [{ at: 155, durationMs: 53 }]
      Object.assign(canvas, {
        __worldRenderTimingRecords: renderTimings,
        __worldMovingObserverLongTasks: longTasks,
      })
      const evidence = readWorldMotionDiagnostics(canvas)
      expect(evidence).toEqual({
        remote: [],
        moving: [expect.objectContaining({ frameAt: 211, at: 210 })],
        renderTimings,
        longTasks,
      })
      expect(JSON.stringify(evidence)).not.toContain('Moving traveller')
    } finally {
      clock.mockRestore()
      vi.unstubAllGlobals()
    }
  })
})

describe('non-destructive exact backing pixel hashing', () => {
  it('hashes every native pixel through a readback-only copy without reading the live drawing context', async () => {
    const pixels = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255])
    const getLiveContext = vi.fn(() => {
      throw new Error('Live canvas readback changes its rendering backend')
    })
    const bitmap = {
      width: 2,
      height: 1,
      clientWidth: 800,
      getContext: getLiveContext,
    } as unknown as HTMLCanvasElement
    const drawImage = vi.fn()
    const getImageData = vi.fn(() => ({ data: pixels }))
    const getContext = vi.fn(() => ({ drawImage, getImageData, globalCompositeOperation: '' }))
    const copy = { width: 0, height: 0, getContext }
    vi.stubGlobal('document', { createElement: () => copy })
    try {
      const first = await hashWorldBackingPixels(bitmap)
      expect(first).toBe(createHash('sha256').update(pixels).digest('hex'))
      expect(copy.width).toBe(2)
      expect(copy.height).toBe(1)
      expect(getContext).toHaveBeenCalledWith('2d', { alpha: false, willReadFrequently: true })
      expect(drawImage).toHaveBeenCalledWith(bitmap, 0, 0)
      expect(getImageData).toHaveBeenCalledWith(0, 0, 2, 1)
      expect(getLiveContext).not.toHaveBeenCalled()
      pixels[0]++
      expect(await hashWorldBackingPixels(bitmap)).not.toBe(first)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
