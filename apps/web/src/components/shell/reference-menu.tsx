'use client'

import { useEffect, useRef, type ReactNode } from 'react'

import { InterfaceIcon } from '../interface-icon'
import styles from '../public-information/public-header-rail.module.css'

export function ReferenceMenu({ children }: { children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null)

  useEffect(() => {
    const element = menu.current
    if (!element) return
    const dismissOutside = (event: PointerEvent) => {
      if (element.open && !event.composedPath().includes(element)) element.open = false
    }
    const dismissWithEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !element.open) return
      element.open = false
      if (element.contains(document.activeElement)) element.querySelector('summary')?.focus()
    }
    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('keydown', dismissWithEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside, true)
      document.removeEventListener('keydown', dismissWithEscape)
    }
  }, [])

  return (
    <details
      ref={menu}
      className={styles.reference}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('a'))
          event.currentTarget.open = false
      }}
    >
      <summary aria-label="Reference">
        <InterfaceIcon name="book" />
        <span>Reference</span>
      </summary>
      {children}
    </details>
  )
}
