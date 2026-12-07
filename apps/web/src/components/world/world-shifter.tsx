'use client'

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { MapDirection } from '@/world/wild-ids'
import styles from './workspace.module.css'

const directions = [
  ['north', '↑'],
  ['west', '←'],
  ['east', '→'],
  ['south', '↓'],
] as const

export function WorldShifter({
  disabled,
  onDirection,
  action,
  cycle,
}: {
  disabled: boolean
  onDirection: (value: MapDirection | null) => void
  action?: ReactNode
  cycle?: ReactNode
}) {
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const [active, setActive] = useState<MapDirection | null>(null)
  useEffect(() => {
    const cancel = () => {
      if (!drag.current) return
      drag.current = null
      setActive(null)
      onDirection(null)
    }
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
      if (drag.current) onDirection(null)
    }
  }, [onDirection])

  const change = (direction: MapDirection | null) => {
    setActive(direction)
    onDirection(direction)
  }
  const end = ({ pointerId }: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== pointerId) return
    drag.current = null
    change(null)
  }

  return (
    <div
      className={styles.worldShifter}
      role="group"
      aria-label="World movement pad"
      onPointerMove={(event) => {
        const gesture = drag.current
        if (gesture?.id !== event.pointerId) return
        const x = event.clientX - gesture.x
        const y = event.clientY - gesture.y
        if (disabled || Math.hypot(x, y) < 16) change(null)
        else if (Math.abs(x) > Math.abs(y)) change(x < 0 ? 'west' : 'east')
        else change(y < 0 ? 'north' : 'south')
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onContextMenu={(event) => event.preventDefault()}
    >
      {directions.map(([direction, arrow]) => (
        <button
          key={direction}
          className={styles.shifterDirection}
          data-direction={direction}
          data-held={active === direction && !disabled ? '' : undefined}
          type="button"
          aria-label={`Walk ${direction}`}
          disabled={disabled}
          onPointerDown={(event) => {
            if (event.button !== 0 || drag.current) return
            event.preventDefault()
            const pad = event.currentTarget.parentElement!
            const bounds = pad.getBoundingClientRect()
            drag.current = {
              id: event.pointerId,
              x: bounds.left + bounds.width / 2,
              y: bounds.top + bounds.height / 2,
            }
            pad.setPointerCapture(event.pointerId)
            change(direction)
          }}
          onClick={(event) => {
            // Keyboard and assistive technology activation take one legal step.
            if (event.detail !== 0) return
            onDirection(direction)
            onDirection(null)
          }}
        >
          <span aria-hidden="true">{arrow}</span>
        </button>
      ))}
      <div className={styles.shifterCenter}>{action ?? <span aria-hidden="true">◆</span>}</div>
      {cycle && <div className={styles.shifterCycle}>{cycle}</div>}
    </div>
  )
}
