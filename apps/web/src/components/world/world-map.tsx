'use client'
import type { WorldWalkDirection } from '@/world/directional-walk'
import { useEffect, useRef, type RefObject } from 'react'
import type { WorldPosition, WorldView } from '@/world/types'
import { createMapRenderer } from './map-renderer'
import { WorldMotion } from './world-motion'
import type { MapQuality } from './map-quality'
import styles from './workspace.module.css'
export function WorldMap({
  view,
  motion,
  portrait,
  characterName,
  animate,
  showLocationLabels = true,
  quality,
  paused,
  zoom,
  zoomLocked,
  onZoom,
  onWalk,
  onHeldMovementChange,
  shifterRef,
  onStop,
  onPlayer,
  onFerryman,
  onVisiblePlayers,
}: {
  view: WorldView
  motion: WorldMotion
  portrait: string
  characterName: string
  animate: boolean
  showLocationLabels?: boolean
  quality?: MapQuality
  paused: boolean
  zoom: number
  zoomLocked: boolean
  onZoom: (zoom: number) => void
  onWalk: (
    position: WorldPosition,
    direction?: WorldWalkDirection,
    previewDestination?: WorldPosition,
    keyboard?: 'held' | 'release',
  ) => void
  onHeldMovementChange?: (held: boolean) => void
  shifterRef?: RefObject<((direction: WorldWalkDirection | null) => void) | null>
  onStop: () => void
  onPlayer: (id: string) => void
  onFerryman?: (opener: HTMLElement) => void
  onVisiblePlayers: (ids: string[]) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null),
    identityCanvas = useRef<HTMLCanvasElement>(null),
    groundPlane = useRef<HTMLDivElement>(null),
    terrainMeshes = useRef<HTMLDivElement>(null),
    renderer = useRef<ReturnType<typeof createMapRenderer>>(null)
  const initial = useRef(view)
  const callbacks = useRef({
    onWalk,
    onHeldMovementChange,
    onStop,
    onPlayer,
    onFerryman,
    onZoom,
    onVisiblePlayers,
  })
  useEffect(() => {
    callbacks.current = {
      onWalk,
      onHeldMovementChange,
      onStop,
      onPlayer,
      onFerryman,
      onZoom,
      onVisiblePlayers,
    }
  }, [onWalk, onHeldMovementChange, onStop, onPlayer, onFerryman, onZoom, onVisiblePlayers])
  useEffect(() => {
    if (!canvas.current) return
    const map = createMapRenderer(
      canvas.current,
      motion,
      initial.current,
      (...args) => callbacks.current.onWalk(...args),
      (id) => callbacks.current.onPlayer(id),
      (zoom) => callbacks.current.onZoom(zoom),
      (ids) => callbacks.current.onVisiblePlayers(ids),
      () => callbacks.current.onStop(),
      identityCanvas.current ?? undefined,
      () => {
        if (canvas.current) callbacks.current.onFerryman?.(canvas.current)
      },
      (held) => callbacks.current.onHeldMovementChange?.(held),
      groundPlane.current ?? undefined,
      terrainMeshes.current ?? undefined,
      process.env.NEXT_PUBLIC_AUREVANE_WORLD_SOFTWARE_WEBGL_TEST === '1',
      process.env.NEXT_PUBLIC_AUREVANE_WORLD_CLASSIC_MAP !== '1' &&
        process.env.NEXT_PUBLIC_AUREVANE_WORLD_SOFTWARE_WEBGL_TEST !== '1',
    )
    if (!map) return
    renderer.current = map
    if (shifterRef) shifterRef.current = map.setShifterDirection
    return () => {
      if (shifterRef) shifterRef.current = null
      map.dispose()
    }
  }, [motion, shifterRef]) // Initial snapshot is replaced below without recreating the renderer.
  useEffect(() => {
    renderer.current?.update(view)
  }, [view])
  useEffect(() => {
    renderer.current?.settings({ animate, quality, zoom, paused, zoomLocked, showLocationLabels })
  }, [animate, quality, zoom, paused, zoomLocked, showLocationLabels, characterName])
  return (
    <>
      <div className={styles.groundLayer} aria-hidden="true">
        <div ref={groundPlane} className={styles.groundPlane} data-world-ground-plane hidden />
        <div ref={terrainMeshes} hidden />
      </div>
      <canvas
        ref={canvas}
        className={styles.canvas}
        data-world-stage
        data-portrait={portrait}
        data-character-name={characterName}
        tabIndex={0}
        role="application"
        aria-label="World map. Click ground or hold WASD and arrow keys to walk. Press Escape to stop travel. Use the mouse wheel or pinch to zoom."
      />
      <canvas
        ref={identityCanvas}
        className={styles.canvas}
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
        data-world-identity
        aria-hidden="true"
      />
    </>
  )
}
