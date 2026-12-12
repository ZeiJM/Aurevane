'use client'

import { sceneFrames } from '@/lib/scene-frames'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react'
import { unprojectGlobePoint, type GlobeLocation } from '@/world/globe-math'
import { createSphericalRenderer } from './spherical-renderer'
import styles from './world.module.css'
import type { WorldAtlasCell } from '@/world/types'
import {
  globeAtlasDetailKey,
  globeAtlasDetailPixels,
  globeAtlasPixels,
  loadGlobeImage,
  readGlobePainting,
  type GlobePainting,
} from './globe-atlas'
import { globeFallbackPixels } from './globe-fallback'
import { renderGlobeInWorker } from './globe-render'
import type { GlobeAtlasDetail } from './globe-render.worker'
import { clampWorldZoom, WORLD_MAX_ZOOM } from './world-zoom'

interface Props {
  src: string
  camera: GlobeLocation
  zoom: number
  maxZoom?: number
  zoomLocked?: boolean
  panorama?: boolean
  grid?: boolean
  gridColumns?: number
  gridRows?: number
  onCamera: (camera: GlobeLocation) => void
  onZoom: (zoom: number) => void
  onActivate?: (location: GlobeLocation) => void
  children?: ReactNode
  atlas?: readonly WorldAtlasCell[]
  /** Prepainted public geography with contextual labels supplied separately. */
  bakedAtlas?: boolean
}
export function SphericalView({
  src,
  camera,
  zoom,
  maxZoom = WORLD_MAX_ZOOM,
  zoomLocked = false,
  panorama = false,
  grid = true,
  gridColumns = 32,
  gridRows = 16,
  onCamera,
  onZoom,
  onActivate,
  children,
  atlas,
  bakedAtlas = false,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null),
    renderer = useRef<ReturnType<typeof createSphericalRenderer>>(null)
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = host.current
    if (!element) return
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      if (!zoomLocked)
        onZoom(clampWorldZoom(zoom - event.deltaY * (event.ctrlKey ? 0.006 : 0.0008), maxZoom))
    }
    element.addEventListener('wheel', wheel, { passive: false })
    return () => element.removeEventListener('wheel', wheel)
  }, [zoomLocked, zoom, maxZoom, onZoom])
  const drag = useRef<{ x: number; y: number; camera: GlobeLocation } | null>(null)
  const consumedDrag = useRef(false)
  const touchPoints = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const gestured = useRef(false)
  const touchDistance = () => {
    const [a, b] = [...touchPoints.current.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const endTouch = (id: number) => {
    touchPoints.current.delete(id)
    if (touchPoints.current.size < 2) pinch.current = null
    if (!touchPoints.current.size) gestured.current = false
  }
  const cameraFrame = useRef<number | null>(null)
  const pendingCamera = useRef<GlobeLocation | null>(null)
  const [failed, setFailed] = useState(false)
  const fallbackCanvas = useRef<HTMLCanvasElement>(null)
  const hasAtlas = Boolean(atlas)
  const [painting, setPainting] = useState<GlobePainting | null>()
  const [prepared, setPrepared] = useState<{
    key: string
    painting: GlobePainting | null
    detail: GlobeAtlasDetail
  }>()
  useEffect(() => {
    if (!failed || !hasAtlas) return
    let cancelled = false
    void loadGlobeImage(src)
      .then((image) => {
        if (!cancelled) setPainting(readGlobePainting(image))
      })
      .catch(() => {
        if (!cancelled) setPainting(null)
      })
    return () => {
      cancelled = true
    }
  }, [failed, src, hasAtlas])
  // An equivalent server confirmation must not cancel the atlas worker.
  // Use the same public terrain identity as the pixel cache, including grid size.
  const detailKey = useMemo(
    () =>
      failed && atlas && !bakedAtlas
        ? globeAtlasDetailKey(atlas, gridColumns, gridRows)
        : undefined,
    [failed, atlas, bakedAtlas, gridColumns, gridRows],
  )
  const readAtlas = useEffectEvent(() => atlas)
  useEffect(() => {
    if (!detailKey || painting === undefined) return
    const cells = readAtlas()
    if (!cells) return
    return renderGlobeInWorker<GlobeAtlasDetail>(
      {
        kind: 'atlas',
        cells,
        columns: gridColumns,
        rows: gridRows,
        painting: painting ?? undefined,
      },
      (detail) => setPrepared({ key: detailKey, painting, detail }),
      () => globeAtlasDetailPixels(cells, gridColumns, gridRows, painting ?? undefined),
    )
  }, [detailKey, gridColumns, gridRows, painting])
  const preparedAtlas =
    prepared && prepared.key === detailKey && prepared.painting === painting
      ? prepared.detail
      : undefined
  const detailReady = bakedAtlas ? Boolean(painting) : Boolean(preparedAtlas)
  const detail = useMemo(() => {
    if (!failed || !atlas) return null
    if (!bakedAtlas && preparedAtlas) return preparedAtlas
    if (!bakedAtlas || !painting)
      return {
        pixels: globeAtlasPixels(atlas, gridColumns, gridRows),
        width: gridColumns,
        height: gridRows,
      }
    const { pixels, width, height } = painting
    return {
      pixels: new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength),
      width,
      height,
    }
  }, [failed, atlas, bakedAtlas, gridColumns, gridRows, painting, preparedAtlas])
  useEffect(() => {
    const canvas = fallbackCanvas.current,
      ctx = canvas?.getContext('2d')
    if (!ctx || !detail || !canvas) return
    const paint = (image: ImageData) => {
      canvas.width = image.width
      canvas.height = image.height
      ctx.putImageData(image, 0, 0)
    }
    const frameImage = (size: number) => {
      const pixels = globeFallbackPixels(detail, camera, zoom, gridColumns, gridRows, size, grid)
      return new ImageData(pixels, size, size)
    }
    const resolution = () =>
      Math.max(
        420,
        Math.min(
          768,
          Math.ceil((canvas.clientWidth || 420) * Math.min(window.devicePixelRatio || 1, 1.5)),
        ),
      )
    let settled = resolution()
    let refine: ReturnType<typeof setTimeout>
    let cancelFrame: (() => void) | undefined
    const cancelRefinement = () => {
      clearTimeout(refine)
      cancelFrame?.()
      cancelFrame = undefined
    }
    const draw = () => {
      cancelRefinement()
      // Keep a quick preview during dragging. Only a settled camera asks the
      // worker for a detailed frame, so refinement cannot lock the controls.
      paint(frameImage(Math.min(240, Math.ceil((canvas.clientWidth || 420) / 2))))
      if (!detailReady) return
      refine = setTimeout(() => {
        cancelFrame = renderGlobeInWorker<ImageData>(
          {
            kind: 'frame',
            texture: detail,
            camera,
            zoom,
            columns: gridColumns,
            rows: gridRows,
            size: settled,
            grid,
          },
          paint,
          () => frameImage(settled),
        )
      }, 120)
    }
    draw()
    const observer = new ResizeObserver(() => {
      const size = resolution()
      if (size !== settled) {
        settled = size
        draw()
      }
    })
    observer.observe(canvas)
    return () => {
      cancelRefinement()
      observer.disconnect()
    }
  }, [detail, detailReady, camera, zoom, gridColumns, gridRows, grid])
  useEffect(() => {
    if (!canvas.current) return
    renderer.current = createSphericalRenderer(canvas.current, src, () => setFailed(true), {
      columns: gridColumns,
      rows: gridRows,
    })
    return () => renderer.current?.dispose()
  }, [src, gridColumns, gridRows])
  useEffect(() => {
    renderer.current?.draw({ ...camera, zoom, panorama, grid })
  }, [camera, zoom, panorama, grid, src])
  useEffect(() => {
    if (atlas && !bakedAtlas) renderer.current?.updateAtlas(atlas)
  }, [atlas, bakedAtlas, src])
  useEffect(() => {
    if (failed) renderer.current?.dispose()
  }, [failed])
  useEffect(
    () => () => {
      if (cameraFrame.current !== null) sceneFrames.cancel(cameraFrame.current)
    },
    [],
  )
  const scheduleCamera = (next: GlobeLocation) => {
    pendingCamera.current = next
    if (cameraFrame.current !== null) return
    cameraFrame.current = sceneFrames.request(() => {
      cameraFrame.current = null
      const scheduled = pendingCamera.current
      pendingCamera.current = null
      if (scheduled) onCamera(scheduled)
    })
  }
  return (
    <div
      ref={host}
      className={panorama ? styles.panoramaScene : styles.sphere}
      role="group"
      data-globe-zoom={panorama ? undefined : zoom}
      aria-label={
        panorama
          ? '360 degree surroundings. Drag or use arrow keys to look around.'
          : 'World globe. Drag or use arrow keys to rotate.'
      }
      tabIndex={0}
      onClickCapture={(event) => {
        if (consumedDrag.current && event.detail > 0) {
          event.preventDefault()
          event.stopPropagation()
        }
        consumedDrag.current = false
      }}
      onPointerDown={(e) => {
        consumedDrag.current = false
        const button = (e.target as HTMLElement).closest('button')
        if (
          button &&
          !button.hasAttribute('data-globe-marker') &&
          !button.hasAttribute('data-globe-town')
        )
          return
        // Towns support click selection and drag rotation. Capture only after a
        // real drag starts, so an ordinary button click still reaches its target.
        if (!button) e.currentTarget.setPointerCapture(e.pointerId)
        if (e.pointerType === 'touch') {
          touchPoints.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (touchPoints.current.size === 2) {
            pinch.current = { distance: touchDistance(), zoom }
            gestured.current = true
            drag.current = null
            return
          }
        }
        drag.current = { x: e.clientX, y: e.clientY, camera }
      }}
      onPointerMove={(e) => {
        if (touchPoints.current.has(e.pointerId))
          touchPoints.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pinch.current && touchPoints.current.size >= 2) {
          if (!zoomLocked && pinch.current.distance > 0)
            onZoom(
              clampWorldZoom(
                (pinch.current.zoom * touchDistance()) / pinch.current.distance,
                maxZoom,
              ),
            )
          return
        }
        if (gestured.current) return
        if (!drag.current) return
        if (Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) > 6) {
          consumedDrag.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
        }
        scheduleCamera({
          longitude: drag.current.camera.longitude - (e.clientX - drag.current.x) * 0.25,
          latitude: Math.max(
            -75,
            Math.min(75, drag.current.camera.latitude + (e.clientY - drag.current.y) * 0.2),
          ),
        })
      }}
      onPointerUp={(e) => {
        if (gestured.current) {
          consumedDrag.current = true
          endTouch(e.pointerId)
          drag.current = null
          return
        }
        endTouch(e.pointerId)
        const start = drag.current
        drag.current = null
        if (!start || !onActivate || panorama || consumedDrag.current) return
        const dx = e.clientX - start.x,
          dy = e.clientY - start.y
        if (dx * dx + dy * dy > 36) return
        const target = e.target as HTMLElement
        if (target.closest('[data-globe-marker]') || target.closest('[data-globe-town]')) return
        const bounds = e.currentTarget.getBoundingClientRect(),
          x = (((e.clientX - bounds.left) / bounds.width) * 2 - 1) / zoom,
          y = (1 - ((e.clientY - bounds.top) / bounds.height) * 2) / zoom
        if (Math.hypot(x, y) > 1 / Math.max(1, zoom)) return
        const location = unprojectGlobePoint(x, y, start.camera)
        if (location) onActivate(location)
      }}
      onPointerCancel={(e) => {
        endTouch(e.pointerId)
        drag.current = null
      }}
      onKeyDown={(e) => {
        const amount = panorama ? 8 : 10
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
          e.preventDefault()
          onCamera({
            longitude:
              camera.longitude +
              (e.key === 'ArrowLeft' ? -amount : e.key === 'ArrowRight' ? amount : 0),
            latitude: Math.max(
              -75,
              Math.min(
                75,
                camera.latitude +
                  (e.key === 'ArrowUp' ? amount : e.key === 'ArrowDown' ? -amount : 0),
              ),
            ),
          })
        }
        if (e.key === '+' || e.key === '=') onZoom(clampWorldZoom(zoom + 0.1))
        if (e.key === '-') onZoom(clampWorldZoom(zoom - 0.1))
      }}
    >
      {failed ? (
        <div
          className={styles.sphereFallback}
          style={
            atlas
              ? undefined
              : {
                  backgroundImage: `url(${src})`,
                  backgroundPosition: `${50 - camera.longitude / 3.6}% ${50 + camera.latitude / 1.8}%`,
                }
          }
        >
          {atlas ? (
            <canvas
              ref={fallbackCanvas}
              role="img"
              aria-label="Charted world atlas"
              data-globe-fallback
            />
          ) : (
            <span>Drag to look around · choose a region from the list</span>
          )}
        </div>
      ) : (
        <canvas ref={canvas} aria-hidden="true" />
      )}
      {!failed || atlas ? children : null}
    </div>
  )
}
