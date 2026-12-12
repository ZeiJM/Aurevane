'use client'
import type { WorldWalkDirection } from '@/world/directional-walk'
import { useEffect, useRef, type RefObject } from 'react'
import type { WorldPosition, WorldView } from '@/world/types'
import { createTravelScene } from './new-engine/travel-scene'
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
    renderer = useRef<ReturnType<typeof createTravelScene> | null>(null)
  const latest = useRef(view)
  const settings = useRef({ animate, quality, zoom, paused, zoomLocked, showLocationLabels })
  const aboard = view.position.sectorId.startsWith('ferry:')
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
    latest.current = view
    renderer.current?.update(view)
  }, [view])
  useEffect(() => {
    settings.current = { animate, quality, zoom, paused, zoomLocked, showLocationLabels }
    renderer.current?.settings(settings.current)
  }, [animate, quality, zoom, paused, zoomLocked, showLocationLabels, characterName, portrait])
  useEffect(() => {
    const stage = canvas.current,
      identity = identityCanvas.current,
      ground = groundPlane.current
    if (!stage || !identity || !ground) return
    let active = true
    const ferryman = () => callbacks.current.onFerryman?.(stage)
    const held = (active: boolean) => callbacks.current.onHeldMovementChange?.(active)
    const mount = (map: ReturnType<typeof createTravelScene> | null) => {
      if (!map) return
      if (!active) {
        map.dispose()
        return
      }
      renderer.current = map
      map.settings(settings.current)
      if (shifterRef) shifterRef.current = map.setShifterDirection
    }
    if (aboard) {
      void import('./map-renderer')
        .then(({ createMapRenderer }) => {
          if (!active) return
          mount(
            createMapRenderer(
              stage,
              motion,
              latest.current,
              (...args) => callbacks.current.onWalk(...args),
              (id) => callbacks.current.onPlayer(id),
              (next) => callbacks.current.onZoom(next),
              (ids) => callbacks.current.onVisiblePlayers(ids),
              () => callbacks.current.onStop(),
              identity,
              ferryman,
              held,
              ground,
              terrainMeshes.current ?? undefined,
            ),
          )
        })
        .catch((error: unknown) => {
          if (active) console.error('The ferry deck could not be rendered.', error)
        })
    } else {
      mount(
        createTravelScene({
          canvas: stage,
          identityCanvas: identity,
          plane: ground,
          motion,
          initial: latest.current,
          select: (...args) => callbacks.current.onWalk(...args),
          selectPlayer: (id) => callbacks.current.onPlayer(id),
          onZoom: (next) => callbacks.current.onZoom(next),
          onVisiblePlayers: (ids) => callbacks.current.onVisiblePlayers(ids),
          onStop: () => callbacks.current.onStop(),
          selectFerryman: ferryman,
          onHeldMovementChange: held,
          allowSoftwareWebGL: process.env.NEXT_PUBLIC_AUREVANE_WORLD_SOFTWARE_WEBGL_TEST === '1',
        }),
      )
    }
    return () => {
      active = false
      if (shifterRef) shifterRef.current = null
      renderer.current?.dispose()
      renderer.current = null
    }
  }, [aboard, motion, shifterRef])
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
