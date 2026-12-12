/** The new engine shares one browser frame between scene subscribers. Aurevane’s existing
 * renderers keep their own cadence and request the frames they actually need. */
export function createSceneFrameQueue(
  schedule: (callback: FrameRequestCallback) => number,
  abort: (handle: number) => void,
  onError: (error: unknown) => void = (error) => globalThis.reportError(error),
) {
  let nextHandle = 0
  let pending: number | undefined
  const callbacks = new Map<number, FrameRequestCallback>()

  function flush(timestamp: number) {
    pending = undefined
    for (const handle of [...callbacks.keys()]) {
      const callback = callbacks.get(handle)
      if (!callback) continue
      callbacks.delete(handle)
      try {
        callback(timestamp)
      } catch (error) {
        onError(error)
      }
    }
    if (!callbacks.size && pending !== undefined) {
      abort(pending)
      pending = undefined
    }
  }

  return {
    request(callback: FrameRequestCallback) {
      const handle = ++nextHandle
      callbacks.set(handle, callback)
      pending ??= schedule(flush)
      return handle
    },
    cancel(handle: number) {
      if (callbacks.delete(handle) && !callbacks.size && pending !== undefined) {
        abort(pending)
        pending = undefined
      }
    },
  }
}

const windows = new WeakMap<Window, ReturnType<typeof createSceneFrameQueue>>()

function currentQueue() {
  let queue = windows.get(window)
  if (!queue) {
    queue = createSceneFrameQueue(
      (callback) => requestAnimationFrame(callback),
      (handle) => cancelAnimationFrame(handle),
    )
    windows.set(window, queue)
  }
  return queue
}

export const sceneFrames = {
  request: (callback: FrameRequestCallback) => currentQueue().request(callback),
  cancel: (handle: number) => currentQueue().cancel(handle),
}
