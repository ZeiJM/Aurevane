'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'

export function ProfileStickySummary({
  className,
  children,
}: {
  className: string
  children: ReactNode
}) {
  const summary = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const element = summary.current
    const profile = element?.parentElement
    if (!element || !profile) return

    const property = '--profile-summary-height'
    const sync = () => {
      const height = `${Math.ceil(element.getBoundingClientRect().height)}px`
      if (profile.style.getPropertyValue(property) !== height)
        profile.style.setProperty(property, height)
    }

    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(element, { box: 'border-box' })
    return () => {
      observer.disconnect()
      profile.style.removeProperty(property)
    }
  }, [])

  return (
    <div ref={summary} className={className} data-profile-summary>
      {children}
    </div>
  )
}
