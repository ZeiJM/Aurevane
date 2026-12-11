import type { GlobeRenderRequest } from './globe-render.worker'

/** Allow either renderer to cancel an obsolete texture or frame. Each request
 * owns its worker and transfers the completed pixels back to the browser. */
export function renderGlobeInWorker<Result>(
  request: GlobeRenderRequest,
  accept: (result: Result) => void,
  fallback: () => Result,
) {
  let worker: Worker | undefined
  const dispose = () => {
    worker?.terminate()
    worker = undefined
  }
  const renderLocally = () => {
    dispose()
    accept(fallback())
  }
  if (typeof Worker === 'undefined') {
    renderLocally()
    return dispose
  }
  try {
    const active = new Worker(new URL('./globe-render.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker = active
    active.onmessage = ({ data }: MessageEvent<Result>) => {
      if (worker !== active) return
      dispose()
      accept(data)
    }
    active.onerror = () => {
      if (worker === active) renderLocally()
    }
    active.postMessage(request)
  } catch {
    renderLocally()
  }
  return dispose
}
