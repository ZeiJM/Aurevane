import type { MapPoint } from './world-motion'

export type LabelBounds = { left: number; top: number; right: number; bottom: number }

export function labelsOverlap(a: LabelBounds, b: LabelBounds) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

const mapLabelPalette = {
  self: { text: '#f9f4ff', border: '#dfd1ed', top: '#6f638c', bottom: '#4f496d' },
  player: { text: '#a5efe2', border: '#5bb4a4', top: '#19383b', bottom: '#102628' },
  npc: { text: '#ffc2a6', border: '#c28069', top: '#3c2822', bottom: '#261a17' },
  location: { text: '#373451', border: '#a69abd', top: '#f1eef8f5', bottom: '#dad5e9ed' },
} as const

export function paintMapLabel(
  ctx: CanvasRenderingContext2D,
  label: string,
  { left, top, right, bottom }: LabelBounds,
  fontSize: number,
  kind: keyof typeof mapLabelPalette,
  ratio: number,
) {
  const palette = mapLabelPalette[kind]
  const background = ctx.createLinearGradient(left, top, left, bottom)
  background.addColorStop(0, palette.top)
  background.addColorStop(1, palette.bottom)
  ctx.fillStyle = background
  ctx.strokeStyle = palette.border
  ctx.lineWidth = Math.max(1 / ratio, 0.85)
  ctx.beginPath()
  ctx.roundRect(left, top, right - left, bottom - top, 4)
  ctx.fill()
  ctx.stroke()
  ctx.font = `600 ${fontSize}px Arial, sans-serif`
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = palette.text
  ctx.fillText(
    label,
    Math.round((left + 6) * ratio) / ratio,
    Math.round((top + fontSize + 2) * ratio) / ratio,
  )
}

export function createNameplateLayout() {
  const nameplateMetrics = new Map<string, { label: string; width: number }>()

  return function nameplateLayout(
    ctx: CanvasRenderingContext2D,
    name: string,
    point: MapPoint,
    tokenScale: number,
    personRatio: number,
  ) {
    // Small serif strokes and Canvas maxWidth condensation soften identity labels.
    // Keep glyphs at a readable whole-pixel size and shorten long names instead.
    const fontSize = Math.max(11, Math.round(12 * tokenScale))
    const labelHeight = fontSize + 6
    ctx.font = `600 ${fontSize}px Arial, sans-serif`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    const maxTextWidth = Math.max(112, 180 * tokenScale) - 12
    const metricKey = `${fontSize}:${maxTextWidth}:${name}`
    let metric = nameplateMetrics.get(metricKey)
    if (!metric) {
      let label = name
      if (ctx.measureText(label).width > maxTextWidth) {
        const letters = Array.from(label)
        let low = 0,
          high = letters.length
        while (low < high) {
          const middle = Math.ceil((low + high) / 2)
          if (ctx.measureText(letters.slice(0, middle).join('') + '…').width <= maxTextWidth)
            low = middle
          else high = middle - 1
        }
        label = letters.slice(0, low).join('') + '…'
      }
      metric = { label, width: ctx.measureText(label).width + 12 }
      if (nameplateMetrics.size >= 256)
        nameplateMetrics.delete(nameplateMetrics.keys().next().value!)
      nameplateMetrics.set(metricKey, metric)
    }
    const nameWidth = Math.ceil(metric.width * personRatio) / personRatio
    const left = Math.round((point.x - nameWidth / 2) * personRatio) / personRatio
    const top = Math.round((point.y + 2 * tokenScale) * personRatio) / personRatio
    const bounds = { left, top, right: left + nameWidth, bottom: top + labelHeight }

    return { metric, bounds, fontSize }
  }
}
