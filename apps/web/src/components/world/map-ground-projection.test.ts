import { afterEach, expect, it, vi } from 'vitest'
import { MAP_X, MAP_Y } from './map-projection'
import { createGroundProjectionCache } from './map-ground-projection'

const source = () => ({ width: 100, height: 100 }) as HTMLCanvasElement
function fixture(limit?: number) {
  const transforms: number[][] = []
  const draws: unknown[][] = []
  vi.stubGlobal('document', {
    createElement: () => ({
      width: 0,
      height: 0,
      getContext: () => ({
        save() {},
        restore() {},
        setTransform(...values: number[]) {
          transforms.push(values)
        },
        drawImage(...values: unknown[]) {
          draws.push(values)
        },
      }),
    }),
  })
  return { cache: createGroundProjectionCache(limit), transforms, draws }
}
afterEach(() => vi.unstubAllGlobals())

it('reuses the projected bitmap across camera changes without replaying its affine source draw', () => {
  const { cache, transforms, draws } = fixture()
  const ground = source()
  const first = cache.get(ground, 832, 576, 1.5)!
  expect(first).not.toBeNull()
  expect(cache.get(ground, 832, 576, 1.5)).toBe(first)
  expect(transforms).toEqual([[1.5 * MAP_X, 0, 0, 1.5 * MAP_Y, -first.left, -first.top]])
  expect(draws).toHaveLength(9)
  expect(draws.at(-1)).toEqual([ground, 0, 0, 832, 576])
  expect(first.left).toBe(-2)
  expect(first.top).toBe(-2)
  expect(first.canvas.width + first.left).toBeGreaterThanOrEqual(832 * MAP_X * 1.5 + 1)
  expect(first.canvas.height + first.top).toBeGreaterThanOrEqual(576 * MAP_Y * 1.5 + 1)
})

it('rebuilds for native density, settled zoom and changed source, and releases on clear', () => {
  const { cache } = fixture()
  const ground = source()
  const first = cache.get(ground, 100, 100, 1)
  expect(cache.get(ground, 100, 100, 2)).not.toBe(first)
  const zoomed = cache.get(ground, 120, 120, 2)
  expect(zoomed).not.toBe(first)
  expect(cache.get(source(), 120, 120, 2)).not.toBe(zoomed)
  cache.clear()
  expect(cache.get(ground, 120, 120, 2)).not.toBe(zoomed)
})

it('evicts old projections within the pixel budget and leaves oversized ground on the direct path', () => {
  const { cache, draws } = fixture(500)
  const ground = source()
  const first = cache.get(ground, 10, 10, 1)
  cache.beginFrame()
  cache.get(source(), 10, 10, 1)
  cache.beginFrame()
  cache.get(source(), 10, 10, 1)
  cache.beginFrame()
  expect(cache.get(ground, 10, 10, 1)).not.toBe(first)
  const count = draws.length
  expect(cache.get(source(), 100, 100, 1)).toBeNull()
  expect(draws).toHaveLength(count)
})

it('retains a warmed visible subset instead of rebuilding every frame when ground exceeds the budget', () => {
  const { cache, draws } = fixture(500)
  const grounds = [source(), source(), source()]
  const first = cache.get(grounds[0]!, 10, 10, 1)
  const second = cache.get(grounds[1]!, 10, 10, 1)
  for (let frame = 0; frame < 80; frame++) {
    cache.beginFrame()
    expect(cache.get(grounds[0]!, 10, 10, 1)).toBe(first)
    expect(cache.get(grounds[1]!, 10, 10, 1)).toBe(second)
    expect(cache.get(grounds[2]!, 10, 10, 1)).toBeNull()
    expect(cache.pixels).toBeLessThanOrEqual(500)
  }
  // Two cached projections, each built once with8 border copies and its interior.
  expect(draws).toHaveLength(18)
})

it('extends only source border texels through the projected subpixel seam without scaling ground', () => {
  const { cache, draws } = fixture()
  const ground = source()
  cache.get(ground, 832, 576, 2)
  expect(draws).toHaveLength(9)
  expect(draws.at(-1)).toEqual([ground, 0, 0, 832, 576])
  const borders = draws.slice(0, -1)
  expect(borders).toContainEqual([ground, 0, 0, 100, 1, 0, -0.625, 832, 0.625])
  expect(borders).toContainEqual([ground, 0, 99, 100, 1, 0, 576, 832, 0.625])
  expect(borders).toContainEqual([ground, 0, 0, 1, 100, -0.625, 0, 0.625, 576])
  expect(borders).toContainEqual([ground, 99, 0, 1, 100, 832, 0, 0.625, 576])
  for (const draw of borders) {
    expect(draw.slice(1, 5).every((value) => typeof value === 'number' && value >= 0)).toBe(true)
    expect(Number(draw[1]) + Number(draw[3])).toBeLessThanOrEqual(100)
    expect(Number(draw[2]) + Number(draw[4])).toBeLessThanOrEqual(100)
  }
})

it('queues bounded projection work and publishes only the current source at settled zoom', () => {
  const send = vi.fn()
  const terminate = vi.fn()
  let receive: ((message: { data: { id: number; image: ImageBitmap } }) => void) | undefined
  vi.stubGlobal('OffscreenCanvas', class {})
  vi.stubGlobal(
    'Worker',
    class {
      postMessage = send
      terminate = terminate
      set onmessage(handler: typeof receive) {
        receive = handler
      }
    },
  )
  const ready = vi.fn()
  const cache = createGroundProjectionCache(4_000_000, ready)
  const image = () => ({ width: 550, height: 360, close: vi.fn() }) as unknown as ImageBitmap
  const a = image()
  const b = image()
  expect(cache.get(a, 500, 350, 1)).toBeNull()
  expect(cache.get(a, 500, 350, 1)).toBeNull()
  expect(cache.get(a, 600, 350, 1)).toBeNull()
  expect(cache.get(b, 500, 350, 1)).toBeNull()
  expect(send).toHaveBeenCalledTimes(2)
  const old = image()
  receive?.({ data: { id: send.mock.calls[0]![0].id, image: old } })
  expect(old.close).toHaveBeenCalledOnce()
  expect(ready).not.toHaveBeenCalled()
  const current = image()
  receive?.({ data: { id: send.mock.calls[1]![0].id, image: current } })
  expect(cache.get(a, 600, 350, 1)?.canvas).toBe(current)
  expect(ready).toHaveBeenCalledOnce()
  cache.dispose()
  expect(current.close).toHaveBeenCalledOnce()
  expect(terminate).toHaveBeenCalledOnce()
})

it('submits large bitmap copies outside the draw and cancels obsolete work before dispatch', () => {
  const send = vi.fn()
  const idle = new Map<number, () => void>()
  let nextId = 0
  vi.stubGlobal('OffscreenCanvas', class {})
  vi.stubGlobal(
    'Worker',
    class {
      postMessage = send
      terminate = vi.fn()
    },
  )
  vi.stubGlobal('requestIdleCallback', (run: () => void) => {
    const id = ++nextId
    idle.set(id, run)
    return id
  })
  vi.stubGlobal('cancelIdleCallback', (id: number) => idle.delete(id))
  const cache = createGroundProjectionCache(4_000_000, vi.fn())
  const source = { width: 550, height: 360, close: vi.fn() } as unknown as ImageBitmap
  expect(cache.get(source, 500, 350, 1)).toBeNull()
  expect(cache.get(source, 600, 350, 1)).toBeNull()
  expect(send).not.toHaveBeenCalled()
  expect([...idle.keys()]).toEqual([2])
  idle.get(2)?.()
  expect(send).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ source, width: 600 }))
  expect(source.close).not.toHaveBeenCalled()
  cache.dispose()
})

it('does not prepare an offscreen raster synchronously when idle worker work is unavailable', () => {
  const { cache, draws } = fixture()
  const ground = source()
  expect(cache.get(ground, 800, 600, 1, 16, true, true)).toBeNull()
  expect(draws).toHaveLength(0)
  expect(cache.get(ground, 800, 600, 1)).not.toBeNull()
})
