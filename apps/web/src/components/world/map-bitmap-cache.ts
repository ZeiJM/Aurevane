type Bitmap = Pick<ImageBitmap, 'width' | 'height' | 'close'>

export function createMapBitmapCache<T extends Bitmap>(maximumIdlePixels: number) {
  const entries = new Map<string, { bitmap: T; references: number }>()
  let idlePixels = 0
  const pixels = (bitmap: Bitmap) => bitmap.width * bitmap.height

  // The new engine leases shared scene resources. Keep a small idle budget for returning
  // from the globe, and release only resources that no mounted scene can paint.
  function lease(url: string, entry: { bitmap: T; references: number }) {
    let active = true
    return {
      bitmap: entry.bitmap,
      release() {
        if (!active) return
        active = false
        if (--entry.references !== 0) return
        idlePixels += pixels(entry.bitmap)
        entries.delete(url)
        entries.set(url, entry)
        for (const [key, cached] of entries) {
          if (idlePixels <= maximumIdlePixels) break
          if (cached.references > 0) continue
          entries.delete(key)
          idlePixels -= pixels(cached.bitmap)
          cached.bitmap.close()
        }
      },
    }
  }
  function acquire(url: string) {
    const entry = entries.get(url)
    if (!entry) return undefined
    if (entry.references++ === 0) idlePixels -= pixels(entry.bitmap)
    return lease(url, entry)
  }
  return {
    acquire,
    publish(url: string, bitmap: T) {
      const existing = acquire(url)
      if (existing) {
        if (bitmap !== existing.bitmap) bitmap.close()
        return existing
      }
      const entry = { bitmap, references: 1 }
      entries.set(url, entry)
      return lease(url, entry)
    },
  }
}

const windows = new WeakMap<Window, ReturnType<typeof createMapBitmapCache<ImageBitmap>>>()
export function worldMapBitmapCache(owner: Window) {
  let cache = windows.get(owner)
  if (!cache) {
    cache = createMapBitmapCache<ImageBitmap>(4_194_304)
    windows.set(owner, cache)
  }
  return cache
}
