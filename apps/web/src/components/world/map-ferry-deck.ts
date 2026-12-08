import type { FerryPassage } from '@/world/ferry'
import fleet from '@/world/ferry-fleet.json'
import { hashString, seeded } from '@/world/terrain-gen'
import type { WorldWind } from './map-weather'

type ProjectDeckPoint = (x: number, y: number) => { x: number; y: number }

export function ferryWaterFrame(
  passage: FerryPassage | undefined,
  serverNow: number,
  now: number,
  wind: WorldWind,
  animate: boolean,
) {
  const underway = Boolean(
    passage && serverNow >= passage.departureAt && serverNow < passage.arrivalAt,
  )
  const elapsed = passage ? Math.max(0, serverNow - passage.departureAt) / 1_000 : 0
  const remaining = passage ? Math.max(0, passage.arrivalAt - serverNow) / 1_000 : Infinity
  const mainlandOrigin =
    passage?.direction === 'outbound' || passage?.direction === 'asterwake-outbound'
  const shore = !passage
    ? null
    : serverNow < passage.arrivalAt && elapsed < 22
      ? ({
          coast: mainlandOrigin ? 'pine' : 'cliff',
          arriving: false,
          offset: animate ? elapsed / 22 : 0,
        } as const)
      : remaining < 24
        ? ({
            coast: mainlandOrigin ? 'cliff' : 'pine',
            arriving: true,
            offset: animate ? remaining / 24 : 0,
          } as const)
        : null
  return {
    underway,
    sighting: passage && underway && animate ? ferrySeaSighting(passage, elapsed) : null,
    advance: underway && animate ? elapsed * 24 : 0,
    shore,
    chop: Math.min(1, Math.abs(wind.speed) / 0.055),
    phase: animate ? now / 1_000 : 0,
    drift: animate ? wind.offset : 0,
    wind: wind.speed,
  }
}

const ferryVesselVersions = ['v05', 'v06', 'v07'] as const
export const SAILING_FERRY_WIDTH_TILES = 5.3

export function ferryVesselVersion(sectorId: string) {
  const [, crossing, service] = sectorId.split(':')
  const livery =
    crossing === 'isola'
      ? service
      : crossing === 'outbound' || crossing === 'return'
        ? 'uncharted'
        : crossing === 'asterwake-outbound' || crossing === 'asterwake-return'
          ? 'asterwake'
          : undefined
  if (livery && Object.hasOwn(fleet, livery)) return `${livery}-v01`
  return ferryVesselVersions[hashString(sectorId) % ferryVesselVersions.length]!
}

export function ferryTravelSprite({ x, y }: { x: number; y: number }) {
  if (Math.abs(x) >= Math.abs(y)) return x < 0 ? 1 : 0
  return y < 0 ? 2 : 3
}

type FerryWaterFrame = ReturnType<typeof ferryWaterFrame>

const sightingKinds = ['dolphins', 'gulls', 'shoal', 'whale'] as const

/** Derive sightings from the sailing clock so deckmates see the same crossing. */
export function ferrySeaSighting(passage: FerryPassage, elapsed: number) {
  const openWater = elapsed - 25
  if (openWater < 0 || elapsed > (passage.arrivalAt - passage.departureAt) / 1_000 - 30) return null
  const slot = Math.floor(openWater / 38)
  const random = seeded(`${passage.direction}:${passage.departureAt}:${slot}`)
  const duration = 8 + Math.floor(random() * 5)
  const age = (openWater % 38) - (3 + Math.floor(random() * 13))
  if (age < 0 || age >= duration) return null
  return {
    kind: sightingKinds[Math.floor(random() * sightingKinds.length)]!,
    progress: age / duration,
    lane: random() < 0.5 ? 0.19 : 0.81,
    count: 2 + Math.floor(random() * 3),
  }
}

type SeaArt = {
  pine?: HTMLImageElement
  cliff?: HTMLImageElement
  wildlife?: HTMLImageElement
  water?: HTMLImageElement
  wake?: HTMLImageElement
}

function ready(image: HTMLImageElement | undefined): image is HTMLImageElement {
  return Boolean(image?.complete && image.naturalWidth)
}

export function paintTravelingFerry(
  context: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  hull: { x: number; y: number; width: number; height: number },
  heading: { x: number; y: number },
  screenHeading: { x: number; y: number },
  progress: number,
  phase: number,
  wake?: HTMLImageElement,
) {
  const { x, y, width, height } = hull
  const frame = ferryTravelSprite(heading)
  const sw = sheet.naturalWidth / 2
  const sh = sheet.naturalHeight / 2
  const wakeStrength = Math.min(1, progress * 55, (1 - progress) * 55)
  if (wakeStrength > 0 && ready(wake)) {
    const stern = width * (frame < 2 ? 0.36 : 0.1)
    const swell = Math.sin(phase * 0.002)
    const washLength = width * (0.42 + swell * 0.04)
    const washWidth = width * (0.24 + swell * 0.015)
    context.save()
    context.translate(x + width * 0.5, y + height * 0.84)
    context.rotate(Math.atan2(screenHeading.y, screenHeading.x))
    context.globalAlpha *= wakeStrength * (0.62 + swell * 0.07)
    context.drawImage(
      wake,
      0,
      0,
      wake.naturalWidth / 2,
      wake.naturalHeight,
      -stern - washLength,
      -washWidth * 0.58,
      washLength,
      washWidth,
    )
    context.restore()
  }
  context.drawImage(
    sheet,
    (frame % 2) * sw,
    Math.floor(frame / 2) * sh,
    sw,
    sh,
    x,
    y,
    width,
    height,
  )
}

function paintFerryCreature(
  context: CanvasRenderingContext2D,
  sheet: HTMLImageElement,
  index: number,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const sw = sheet.naturalWidth / 4
  const sh = sheet.naturalHeight / 2
  context.drawImage(
    sheet,
    (index % 4) * sw,
    Math.floor(index / 4) * sh,
    sw,
    sh,
    x - width / 2,
    y - height / 2,
    width,
    height,
  )
}

function paintFerrySighting(
  context: CanvasRenderingContext2D,
  deck: { x: number; y: number },
  tile: number,
  sighting: NonNullable<FerryWaterFrame['sighting']>,
  wildlife?: HTMLImageElement,
) {
  if (!ready(wildlife)) return
  const { kind, progress, lane, count } = sighting
  const scale = tile / 36
  const forward = kind === 'gulls' ? 1 : -1
  const x = deck.x + forward * (progress - 0.5) * 31 * tile
  const y = deck.y + ((lane - 0.5) * 18 + (progress - 0.5)) * tile
  context.save()
  context.translate(x, y)
  context.scale(scale, scale)
  if (kind === 'dolphins') {
    for (let i = 0; i < count; i++) {
      const phase = (progress * 2.4 + i * 0.31) % 1
      const leap = Math.sin(phase * Math.PI)
      const dx = i * 28
      const dy = (i % 2) * 16
      context.save()
      context.translate(dx, dy - 23 * leap)
      context.rotate((phase - 0.4) * -0.95)
      context.scale(-1, 1)
      context.globalAlpha = Math.min(1, 0.2 + leap * 1.7)
      paintFerryCreature(context, wildlife, leap > 0.46 ? 0 : 6, 0, 0, 49, 38)
      context.restore()
      context.strokeStyle = `rgba(194,226,218,${(1 - leap) * 0.48})`
      context.beginPath()
      context.ellipse(dx, dy + 5, 10 + phase * 10, 3 + phase * 2, 0, 0, Math.PI * 2)
      context.stroke()
    }
  } else if (kind === 'gulls') {
    for (let i = 0; i < count; i++) {
      const wing = Math.sin(progress * 41 + i * 1.7)
      const frame = wing > 0.36 ? 2 : wing < -0.36 ? 3 : 1
      paintFerryCreature(context, wildlife, frame, -i * 25, (i % 3) * 11 - wing * 4, 32, 28)
    }
  } else if (kind === 'whale') {
    const surface = Math.sin(progress * Math.PI)
    context.globalAlpha = surface * 0.84
    paintFerryCreature(context, wildlife, progress > 0.76 ? 7 : 4, 0, 0, 120, 62)
    if (progress < 0.7) {
      const mist = context.createRadialGradient(-28, -14, 1, -28, -14, 14)
      mist.addColorStop(0, 'rgba(223,240,230,.65)')
      mist.addColorStop(1, 'rgba(223,240,230,0)')
      context.fillStyle = mist
      context.fillRect(-42, -28, 28, 28)
    }
  } else {
    for (let i = 0; i < 2; i++) {
      const glint = 0.64 + Math.sin(progress * 24 + i * 2.4) * 0.16
      context.globalAlpha = Math.sin(progress * Math.PI) * glint
      paintFerryCreature(context, wildlife, 5, i * 38, i * 12, 74, 44)
    }
  }
  context.restore()
}

const seaPaints = new WeakMap<
  CanvasRenderingContext2D,
  {
    width: number
    height: number
    depth: CanvasGradient
    water?: HTMLImageElement
    pattern?: CanvasPattern | null
  }
>()

export function paintFerrySea(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  deck: { x: number; y: number },
  tile: number,
  frame: FerryWaterFrame,
  lowDetail: boolean,
  art: SeaArt,
) {
  context.save()
  context.imageSmoothingQuality = 'low'
  let paint = seaPaints.get(context)
  if (!paint || paint.width !== width || paint.height !== height) {
    const depth = context.createLinearGradient(0, 0, width * 0.2, height)
    depth.addColorStop(0, '#427d8b')
    depth.addColorStop(0.55, '#28687a')
    depth.addColorStop(1, '#17465c')
    paint = { width, height, depth }
    seaPaints.set(context, paint)
  }
  context.fillStyle = paint.depth
  context.fillRect(0, 0, width, height)

  const wrap = (value: number, span: number) => ((value % span) + span) % span
  const water = art.water
  const sceneScale = tile / 36
  if (ready(water)) {
    const size = 32 * tile
    const x = wrap(deck.x + (-frame.advance * 0.42 + frame.drift * 0.12) * sceneScale, size) - size
    const y = wrap(deck.y - frame.advance * 0.12 * sceneScale, size) - size
    if (paint.water !== water) {
      paint.water = water
      paint.pattern = context.createPattern?.(water, 'repeat')
    }
    context.globalAlpha = 0.88
    if (paint.pattern && typeof DOMMatrix !== 'undefined') {
      paint.pattern.setTransform(
        new DOMMatrix([size / water.naturalWidth, 0, 0, size / water.naturalHeight, x, y]),
      )
      context.fillStyle = paint.pattern
      context.fillRect(0, 0, width, height)
    } else {
      for (let py = y; py < height; py += size)
        for (let px = x; px < width; px += size) context.drawImage(water, px, py, size, size)
    }
    context.globalAlpha = 1
  }
  // Relative motion follows the passage clock even when weather is completely calm.
  const waveCount = lowDetail ? 10 : 22
  context.lineWidth = Math.max(0.65, 0.8 * sceneScale)
  for (let i = 0; i < waveCount; i++) {
    const depth = ((i * 43) % 97) / 97
    const speed = 0.42 + depth * 0.58
    const x =
      deck.x +
      (wrap(i * 173.17 + frame.drift * 0.2 - frame.advance * speed, 1700) - 850) * sceneScale
    const y = deck.y + (wrap(i * 103.63 - frame.advance * speed * 0.24, 1500) - 750) * sceneScale
    const length = (12 + depth * 48) * sceneScale
    if (x < -length || x > width || y < -12 || y > height + 12) continue
    const lift = Math.sin(frame.phase * (1.4 + depth) + i) * (2 + frame.chop * 3) * sceneScale
    const alpha = (0.11 + depth * 0.1) * (0.65 + frame.chop * 0.65)
    if (ready(art.wake) && i % 5 === 0) {
      const size = art.wake.naturalWidth / 2
      context.save()
      context.globalAlpha = alpha * (0.7 + 0.3 * Math.sin(frame.phase + i))
      context.drawImage(
        art.wake,
        size,
        0,
        size,
        art.wake.naturalHeight,
        x,
        y + lift,
        length * 1.5,
        length * 0.42,
      )
      context.restore()
    }
    context.strokeStyle = `rgba(164,213,210,${alpha})`
    context.beginPath()
    context.moveTo(x, y)
    context.quadraticCurveTo(x + length * 0.42, y - 4 + lift, x + length, y + lift * 0.6)
    context.stroke()
  }
  const coast = frame.shore ? art[frame.shore.coast] : undefined
  if (frame.shore && ready(coast)) {
    const { arriving, offset } = frame.shore
    const coastWidth = (frame.shore.coast === 'pine' ? 57 : 46) * tile
    const coastHeight = 10 * tile
    const x = deck.x - coastWidth / 2 + (arriving ? 1.5 : -1.5) * tile
    const y = deck.y - coastHeight * 0.66 - (1.3 + offset * 8) * tile
    context.save()
    context.globalAlpha *= Math.min(1, (1 - offset) * 4)
    context.drawImage(coast, x, y, coastWidth, coastHeight)
    context.restore()
  }
  if (frame.sighting) paintFerrySighting(context, deck, tile, frame.sighting, art.wildlife)
  context.restore()
}

export function paintFerryHull(
  context: CanvasRenderingContext2D,
  project: ProjectDeckPoint,
  tile: number,
  frame: FerryWaterFrame,
  lowDetail: boolean,
  hull?: HTMLImageElement,
  wake?: HTMLImageElement,
) {
  const stern = project(1.25, 4.5)
  const bow = project(11.75, 4.5)
  const hullDepth = Math.max(6, tile * 0.58)
  context.save()
  context.translate(stern.x, stern.y + hullDepth * 0.7)
  context.rotate(Math.atan2(bow.y - stern.y, bow.x - stern.x))
  if (frame.underway) {
    if (ready(wake)) {
      const source = wake.naturalWidth / 2
      const phase = Math.sin(frame.phase * 1.15)
      const width = tile * (5.9 + phase * 0.26)
      const height = tile * (2.8 + phase * 0.17 + frame.chop * 0.24)
      context.save()
      context.globalAlpha = 0.66 + phase * 0.08
      context.drawImage(
        wake,
        0,
        0,
        source,
        wake.naturalHeight,
        -width + tile * 0.7,
        -height / 2,
        width,
        height,
      )
      context.restore()
    }
    const wash = lowDetail ? 2 : 4
    for (const side of [-1, 1]) {
      for (let i = 0; i < wash; i++) {
        const length = tile * (2.1 + i * 0.76)
        const spread = tile * side * (0.32 + i * 0.19)
        const drift = Math.sin(frame.phase * 2.4 - i * 1.7) * tile * (0.07 + frame.chop * 0.08)
        context.strokeStyle = `rgba(199,233,222,${0.53 - i * 0.09})`
        context.lineWidth = Math.max(1, tile * (0.035 - i * 0.004))
        context.beginPath()
        context.moveTo(tile * 0.42, spread * 0.5)
        context.bezierCurveTo(
          -length * 0.24,
          spread * 0.25 + drift,
          -length * 0.72,
          spread * 1.6 - drift,
          -length,
          spread * 2 + drift,
        )
        context.stroke()
      }
    }
  }
  context.restore()

  const center = project(6.5, 4.5)
  const bowStep = project(7.5, 4.5)
  const nearStep = project(6.5, 5.5)
  if (ready(hull)) {
    // Source floor anchors in the 1536 × 1024 painting. The same world-space
    // grid projects avatars, wake, coast and pointer coordinates.
    const sourceBow = { x: 111, y: 44 }
    const sourceNear = { x: -34, y: 18 }
    const determinant = sourceBow.x * sourceNear.y - sourceNear.x * sourceBow.y
    const a =
      ((bowStep.x - center.x) * sourceNear.y - (nearStep.x - center.x) * sourceBow.y) / determinant
    const b =
      ((bowStep.y - center.y) * sourceNear.y - (nearStep.y - center.y) * sourceBow.y) / determinant
    const c =
      ((nearStep.x - center.x) * sourceBow.x - (bowStep.x - center.x) * sourceNear.x) / determinant
    const d =
      ((nearStep.y - center.y) * sourceBow.x - (bowStep.y - center.y) * sourceNear.x) / determinant
    const hinge = sourceBow.y / sourceBow.x
    const paintPlane = (aboveDeck: boolean) => {
      context.save()
      // The floor is projected onto the narrow deck grid. The rigging instead
      // pivots about that floor's centerline and keeps its height axis upright.
      context.transform(aboveDeck ? a + c * hinge : a, b, aboveDeck ? 0 : c, d, center.x, center.y)
      const left = -700
      const right = 836
      const edge = aboveDeck ? -648 : 376
      const overlap = aboveDeck ? 1.5 : 0
      context.beginPath()
      context.moveTo(left, edge)
      context.lineTo(right, edge)
      context.lineTo(right, right * hinge + overlap)
      context.lineTo(left, left * hinge + overlap)
      context.closePath()
      context.clip()
      context.drawImage(hull, left, -648, 1536, 1024)
      context.restore()
    }
    paintPlane(false)
    paintPlane(true)
    return
  }

  // Keep the deck legible while the painting downloads.
  context.save()
  context.translate(center.x, center.y)
  context.rotate(Math.atan2(bow.y - stern.y, bow.x - stern.x))
  context.fillStyle = '#785538'
  context.strokeStyle = '#443531'
  context.lineWidth = tile * 0.12
  context.beginPath()
  context.ellipse(0, 0, tile * 6, tile * 2.8, 0, 0, Math.PI * 2)
  context.fill()
  context.stroke()
  context.restore()
}
