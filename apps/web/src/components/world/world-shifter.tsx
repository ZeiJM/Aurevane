'use client'

import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react'
import { isWorldWalkDirection, type WorldWalkDirection } from '@/world/directional-walk'
import { worldShifterDirection, worldShifterDirections } from './world-shifter-direction'
import styles from './workspace.module.css'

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
  const drag = useRef<{
    id: number
    x: number
    y: number
    direction: WorldWalkDirection | null
  } | null>(null)
  useEffect(() => {
    const cancel = () => {
      if (!drag.current) return
      drag.current = null
      onDirection(null)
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

  const end = ({ pointerId }: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== pointerId) return
    drag.current = null
    onDirection(null)
  }

  return (
    <div
      className={styles.worldShifter}
      role="group"
      aria-label="World movement pad"
      onPointerDown={(event) => {
        if (disabled || event.button !== 0 || drag.current || !(event.target instanceof Element))
          return
        const target = event.target.closest('button')
        const heading = target?.dataset.direction
        // Quick actions and the cycle button keep their own touch gestures.
        if (target && !isWorldWalkDirection(heading)) return
        const pad = event.currentTarget
        const bounds = pad.getBoundingClientRect()
        const x = bounds.left + bounds.width / 2
        const y = bounds.top + bounds.height / 2
        const direction = isWorldWalkDirection(heading)
          ? heading
          : worldShifterDirection(event.clientX - x, event.clientY - y, null)
        event.preventDefault()
        drag.current = { id: event.pointerId, x, y, direction }
        pad.setPointerCapture(event.pointerId)
        if (direction) onDirection(direction)
      }}
      onPointerMove={(event) => {
        const gesture = drag.current
        if (gesture?.id !== event.pointerId) return
        const direction = disabled
          ? null
          : worldShifterDirection(
              event.clientX - gesture.x,
              event.clientY - gesture.y,
              gesture.direction,
            )
        if (direction === gesture.direction) return
        gesture.direction = direction
        onDirection(direction)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(event) => event.preventDefault()}
    >
      {worldShifterDirections.map((direction) => (
        <button
          key={direction}
          className={styles.shifterDirection}
          data-direction={direction}
          type="button"
          aria-label={`Walk ${direction}`}
          disabled={disabled}
          onClick={(event) => {
            // Keyboard and assistive technology activation take one legal step.
            if (event.detail !== 0) return
            onDirection(direction)
            onDirection(null)
          }}
        >
          <span aria-hidden="true" />
        </button>
      ))}
      <div className={styles.shifterCenter}>{action ?? <span aria-hidden="true">◆</span>}</div>
      {cycle && <div className={styles.shifterCycle}>{cycle}</div>}
    </div>
  )
}
