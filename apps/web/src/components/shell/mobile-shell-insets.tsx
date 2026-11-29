'use client'

import { useLayoutEffect, useRef } from 'react'

/** Reserve the actual dock height, including the active-session shortcut. */
export function MobileShellInsets() {
  const anchor = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const shell = anchor.current?.closest<HTMLElement>('[data-av-layout="standard"]')
    const dock = shell?.querySelector<HTMLElement>('[data-av-game-rail]')
    if (!shell || !dock) return

    const mobile = window.matchMedia('(max-width: 760px)')
    const property = '--av-mobile-dock-height'
    const clear = () => shell.style.removeProperty(property)
    const sync = () => {
      if (!mobile.matches) {
        clear()
        return
      }
      const value = `${dock.getBoundingClientRect().height}px`
      if (shell.style.getPropertyValue(property) !== value) shell.style.setProperty(property, value)
    }

    sync()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(sync)
    observer?.observe(dock, { box: 'border-box' })
    mobile.addEventListener('change', sync)
    if (!observer) window.addEventListener('resize', sync)
    return () => {
      observer?.disconnect()
      mobile.removeEventListener('change', sync)
      if (!observer) window.removeEventListener('resize', sync)
      clear()
    }
  }, [])

  return <span ref={anchor} hidden aria-hidden="true" />
}
