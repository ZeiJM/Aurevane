import { expect, it, vi } from 'vitest'
import { createMapBitmapCache } from './map-bitmap-cache'

const bitmap = (width: number, height: number) => ({ width, height, close: vi.fn() })

it('reuses a decoded public map sheet when returning from the globe', () => {
  const cache = createMapBitmapCache(20)
  const initial = bitmap(4, 4)
  cache.publish('/ground', initial).release()
  const reopened = cache.acquire('/ground')!
  expect(reopened.bitmap).toBe(initial)
  expect(initial.close).not.toHaveBeenCalled()
  reopened.release()
  const extra = bitmap(3, 3)
  cache.publish('/road', extra).release()
  expect(initial.close).toHaveBeenCalledOnce()
  expect(extra.close).not.toHaveBeenCalled()
})

it('never disposes a bitmap another mounted scene can still draw', () => {
  const cache = createMapBitmapCache(0)
  const initial = bitmap(4, 4)
  const first = cache.publish('/ground', initial)
  const duplicate = bitmap(4, 4)
  const second = cache.publish('/ground', duplicate)
  expect(duplicate.close).toHaveBeenCalledOnce()
  first.release()
  first.release()
  expect(second.bitmap).toBe(initial)
  expect(initial.close).not.toHaveBeenCalled()
  second.release()
  expect(initial.close).toHaveBeenCalledOnce()
  expect(cache.acquire('/ground')).toBeUndefined()
})
