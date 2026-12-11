import { expect, it, vi } from 'vitest'
import { createSceneFrameQueue } from './scene-frames'

it('shares a refresh across scenes and keeps callbacks requested during a frame for the next one', () => {
  const native: FrameRequestCallback[] = []
  const schedule = vi.fn((callback: FrameRequestCallback) => native.push(callback))
  const queue = createSceneFrameQueue(schedule, vi.fn())
  const globe = vi.fn(),
    next = vi.fn()
  queue.request(() => queue.request(next))
  queue.request(globe)
  expect(schedule).toHaveBeenCalledTimes(1)
  native[0]!(16)
  expect(globe).toHaveBeenCalledWith(16)
  expect(next).not.toHaveBeenCalled()
  expect(schedule).toHaveBeenCalledTimes(2)
  native[1]!(32)
  expect(next).toHaveBeenCalledWith(32)
})

it('cancels a detached scene and isolates an exception in another scene', () => {
  const native: FrameRequestCallback[] = []
  const abort = vi.fn(),
    error = vi.fn(),
    detached = vi.fn(),
    intact = vi.fn()
  const queue = createSceneFrameQueue((callback) => native.push(callback), abort, error)
  queue.cancel(queue.request(detached))
  expect(abort).toHaveBeenCalledWith(1)
  queue.request(() => {
    throw new Error('scene failed')
  })
  queue.request(intact)
  native[1]!(42)
  expect(error).toHaveBeenCalledOnce()
  expect(intact).toHaveBeenCalledWith(42)
  expect(detached).not.toHaveBeenCalled()
})
