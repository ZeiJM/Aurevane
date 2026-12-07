'use client'

import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import type { WorldWalkDirection } from '@/world/directional-walk'
import { worldShifterDirection, worldShifterDirections } from './world-shifter-direction'
import styles from './workspace.module.css'

const layoutKey = 'aurevane.world.thumbstick.v1'
const defaultLayout = { x: 1, y: 1, size: 100 }
const resizeHoldMs = 420
const tapSlop = 8
const bound = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
type Layout = typeof defaultLayout

type Gesture = {
  id: number
  kind: 'steer' | 'move' | 'resize'
  x: number
  y: number
  start: Layout
  width: number
  height: number
  size: number
  direction: WorldWalkDirection | null
  moved: boolean
  armed: boolean
  action: HTMLButtonElement | null
  actionLabel: string | null
  hold?: ReturnType<typeof setTimeout>
}

function readLayout(): Layout {
  try {
    const saved = JSON.parse(localStorage.getItem(layoutKey) ?? 'null')
    if (saved && [saved.x, saved.y, saved.size].every(Number.isFinite))
      return { x: bound(saved.x, 0, 1), y: bound(saved.y, 0, 1), size: bound(saved.size, 76, 148) }
  } catch {
    // The default also covers browsers with storage disabled.
  }
  return defaultLayout
}

export function WorldShifter({
  disabled,
  onDirection,
  action,
  cycle,
}: {
  disabled: boolean
  onDirection: (value: WorldWalkDirection | null) => void
  action?: ReactNode
  cycle?: ReactNode
}) {
  const layer = useRef<HTMLDivElement>(null)
  const pad = useRef<HTMLDivElement>(null)
  const layout = useRef(defaultLayout)
  const gesture = useRef<Gesture | null>(null)
  const forwardingAction = useRef(false)
  const suppressPointerClickUntil = useRef(0)

  function apply(next: Layout) {
    layout.current = next
    const style = pad.current?.style
    style?.setProperty('--stick-size', `${next.size}px`)
    style?.setProperty('--stick-left', String(next.x))
    style?.setProperty('--stick-top', String(next.y))
  }

  function save() {
    try {
      localStorage.setItem(layoutKey, JSON.stringify(layout.current))
    } catch {
      // Layout changes are still usable for this session.
    }
  }

  useEffect(() => {
    apply(readLayout())
  }, [])

  useEffect(() => {
    const element = pad.current
    const cancel = () => {
      const active = gesture.current
      if (!active) return
      gesture.current = null
      clearTimeout(active.hold)
      if (active.kind !== 'steer') apply(active.start)
      if (active.direction) onDirection(null)
      if (element?.hasPointerCapture(active.id)) element.releasePointerCapture(active.id)
      element?.style.removeProperty('--stick-x')
      element?.style.removeProperty('--stick-y')
      element?.removeAttribute('data-resizing')
    }
    if (disabled) cancel()
    const visibility = () => {
      if (document.visibilityState !== 'visible') cancel()
    }
    window.addEventListener('blur', cancel)
    window.addEventListener('offline', cancel)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('blur', cancel)
      window.removeEventListener('offline', cancel)
      document.removeEventListener('visibilitychange', visibility)
      cancel()
    }
  }, [disabled, onDirection])

  function begin(event: PointerEvent, kind: Gesture['kind']) {
    const element = pad.current
    if (!element || disabled || !event.isPrimary || event.button !== 0 || gesture.current) return
    const bounds = layer.current!.getBoundingClientRect()
    const size = element.getBoundingClientRect().width
    const quickAction =
      kind === 'steer'
        ? element.querySelector<HTMLButtonElement>('[data-world-quick-action]')
        : null
    const active: Gesture = {
      id: event.pointerId,
      kind,
      x: event.clientX,
      y: event.clientY,
      start: layout.current,
      width: bounds.width,
      height: bounds.height,
      size,
      direction: null,
      moved: false,
      armed: false,
      action: quickAction,
      actionLabel: quickAction?.getAttribute('aria-label') ?? null,
    }
    if (kind === 'resize') {
      active.hold = setTimeout(() => {
        active.armed = true
        element.setAttribute('data-resizing', '')
      }, resizeHoldMs)
    }
    event.preventDefault()
    event.stopPropagation()
    gesture.current = active
    element.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (active?.id !== event.pointerId) return
    const dx = event.clientX - active.x
    const dy = event.clientY - active.y
    const distance = Math.hypot(dx, dy)
    active.moved ||= distance >= tapSlop
    if (active.kind === 'steer') {
      const reach = active.size * 0.25
      const scale = distance > reach ? reach / distance : 1
      event.currentTarget.style.setProperty('--stick-x', `${dx * scale}px`)
      event.currentTarget.style.setProperty('--stick-y', `${dy * scale}px`)
      const direction = worldShifterDirection(dx, dy, active.direction)
      if (direction !== active.direction) {
        active.direction = direction
        onDirection(direction)
      }
      return
    }
    if (active.kind === 'resize' && !active.armed) {
      if (active.moved) clearTimeout(active.hold)
      return
    }
    const resizing = active.kind === 'resize'
    const plate = event.currentTarget
    const centerX = (active.width - active.size) * active.start.x + active.size / 2
    const centerY = (active.height - active.size) * active.start.y + active.size / 2
    const area = layer.current!.getBoundingClientRect()
    const radialDelta =
      Math.hypot(event.clientX - area.left - centerX, event.clientY - area.top - centerY) -
      Math.hypot(active.x - area.left - centerX, active.y - area.top - centerY)
    const size = resizing
      ? bound(
          active.size + radialDelta * 2,
          76,
          Math.max(76, Math.min(148, active.width, active.height)),
        )
      : active.start.size
    const renderedSize = resizing ? size : active.size
    const travelX = active.width - renderedSize
    const travelY = active.height - renderedSize
    apply({
      x:
        travelX > 0
          ? bound((centerX - renderedSize / 2 + (resizing ? 0 : dx)) / travelX, 0, 1)
          : layout.current.x,
      y:
        travelY > 0
          ? bound((centerY - renderedSize / 2 + (resizing ? 0 : dy)) / travelY, 0, 1)
          : layout.current.y,
      size,
    })
    if (resizing) plate.setAttribute('data-resizing', '')
  }

  function end(event: PointerEvent<HTMLDivElement>, commit = false) {
    const active = gesture.current
    if (active?.id !== event.pointerId) return
    gesture.current = null
    clearTimeout(active.hold)
    event.currentTarget.style.removeProperty('--stick-x')
    event.currentTarget.style.removeProperty('--stick-y')
    event.currentTarget.removeAttribute('data-resizing')
    if (active.kind === 'steer') {
      if (active.direction) onDirection(null)
      // Some touch browsers synthesize a second, zero-detail click after up.
      suppressPointerClickUntil.current = performance.now() + 500
      if (
        commit &&
        !active.moved &&
        Math.hypot(event.clientX - active.x, event.clientY - active.y) < tapSlop &&
        active.action?.isConnected &&
        active.action.getAttribute('aria-label') === active.actionLabel
      ) {
        forwardingAction.current = true
        try {
          active.action.click()
        } finally {
          forwardingAction.current = false
        }
      }
    } else if (commit) save()
    else apply(active.start)
  }

  return (
    <div className={styles.shifterLayer} ref={layer} data-world-map-actions>
      <div
        ref={pad}
        className={styles.worldShifter}
        role="group"
        aria-label="World movement pad"
        onPointerMove={move}
        onPointerUp={(event) => end(event, true)}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onContextMenu={(event) => event.preventDefault()}
      >
        <button
          type="button"
          className={styles.shifterRim}
          aria-label="Resize movement stick"
          title="Hold and drag to resize"
          disabled={disabled}
          onPointerDown={(event) => begin(event, 'resize')}
          onKeyDown={(event) => {
            if (event.key !== '+' && event.key !== '-') return
            event.preventDefault()
            event.stopPropagation()
            apply({
              ...layout.current,
              size: bound(layout.current.size + (event.key === '+' ? 8 : -8), 76, 148),
            })
            save()
          }}
        />
        <div
          className={styles.shifterCenter}
          data-world-thumbstick
          onPointerDown={(event) => begin(event, 'steer')}
          onKeyDownCapture={() => {
            suppressPointerClickUntil.current = 0
          }}
          onClickCapture={(event) => {
            if (
              forwardingAction.current ||
              (event.detail === 0 && performance.now() > suppressPointerClickUntil.current)
            )
              return
            event.preventDefault()
            event.stopPropagation()
          }}
        >
          {action ?? <span aria-hidden="true" />}
        </div>
        <button
          type="button"
          className={styles.shifterGrip}
          aria-label="Move movement stick"
          title="Drag to move"
          disabled={disabled}
          onPointerDown={(event) => begin(event, 'move')}
          onKeyDown={(event) => {
            const offset = (
              {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              } as Record<string, readonly [number, number]>
            )[event.key]
            if (!offset) return
            event.preventDefault()
            event.stopPropagation()
            apply({
              ...layout.current,
              x: bound(layout.current.x + offset[0] / 12, 0, 1),
              y: bound(layout.current.y + offset[1] / 12, 0, 1),
            })
            save()
          }}
        >
          <span aria-hidden="true" />
        </button>
        {worldShifterDirections.map((direction) => (
          <button
            key={direction}
            className={styles.shifterDirection}
            type="button"
            aria-label={`Walk ${direction}`}
            disabled={disabled}
            onClick={() => {
              onDirection(direction)
              onDirection(null)
            }}
          >
            {direction}
          </button>
        ))}
        {cycle && <div className={styles.shifterCycle}>{cycle}</div>}
      </div>
    </div>
  )
}
