import { STEP_MS } from '@/world/catalog'
import {
  directionalStep,
  KEY_LOOKAHEAD_STEPS,
  walkLane,
  walkOffset,
  type WorldWalkDirection,
} from '@/world/directional-walk'
import { samePosition } from '@/world/travel'
import type { WorldPosition, WorldView } from '@/world/types'
import { isLocalVoidWalk, isVoidRealmSectorId } from '@/world/void-realms'
import { mapPoint, type MapPoint, type WorldMotion } from './world-motion'

export type WorldWalk = (
  position: WorldPosition,
  direction?: WorldWalkDirection,
  previewDestination?: WorldPosition,
  input?: 'held' | 'release',
) => void

export function createWorldMapKeyboard({
  canvas,
  motion,
  getView,
  pick,
  isPaused,
  select,
  onStop,
  onHeldMovementChange,
  requestDraw,
}: {
  canvas: HTMLCanvasElement
  motion: WorldMotion
  getView: () => WorldView
  pick: (point: MapPoint, allowChart: boolean) => WorldPosition | null
  isPaused: () => boolean
  select: WorldWalk
  onStop: () => void
  onHeldMovementChange?: (held: boolean) => void
  requestDraw: () => void
}) {
  let disposed = false
  const heldKeys = new Map<string | symbol, WorldWalkDirection>()
  const shifterInput = Symbol('World shifter')
  let keyTimer: ReturnType<typeof setTimeout> | null = null
  let heldDirection: WorldWalkDirection | null = null
  let heldReleaseOrigin: WorldPosition | null = null
  let heldFirstDestination: WorldPosition | null = null
  let requestedKeyDestination: WorldPosition | null = null
  let heldPreviewDestination: WorldPosition | null = null
  let initialKeyStep = false
  let paintedHeldStep: {
    direction: WorldWalkDirection
    landing: WorldPosition
    point: MapPoint
  } | null = null
  function releaseHeldKeys(finishStep = true) {
    const view = getView()
    const direction = heldDirection
    const destination = requestedKeyDestination
    const origin = heldReleaseOrigin
    const first = heldFirstDestination
    const paintedStep = paintedHeldStep
    paintedHeldStep = null
    heldReleaseOrigin = null
    heldFirstDestination = null
    requestedKeyDestination = null
    heldPreviewDestination = null
    heldKeys.clear()
    heldDirection = null
    onHeldMovementChange?.(false)
    requestDraw()
    if (keyTimer !== null) clearTimeout(keyTimer)
    keyTimer = null
    if (finishStep && direction && destination && !view.movementBlocked && !view.battleSessionId) {
      const now = performance.now()
      const landing = motion.nextLanding(now)
      // The movement receipt can arrive after an immediate keyup. In that gap
      // WorldMotion still reports the old origin, which must not overwrite the
      // already-approved route. Finish its first legal step instead.
      let released =
        first && (initialKeyStep || (origin && samePosition(landing, origin))) ? first : landing
      // The motion clock can advance after the painted frame. Cap the release
      // at the landing that frame showed, including an exact tile center.
      if (!initialKeyStep && paintedStep?.direction === direction) {
        const target = mapPoint(released, view.sectors, paintedStep.point)
        const visible = mapPoint(paintedStep.landing, view.sectors, paintedStep.point)
        const offset = walkOffset[direction]
        const advance = (target.x - visible.x) * offset.x + (target.y - visible.y) * offset.y
        if (advance > 1e-7) {
          released = paintedStep.landing
          motion.finishPaintedLanding(released, view.sectors, now)
        }
      }
      if (
        !samePosition(released, destination) ||
        (!initialKeyStep &&
          !samePosition(motion.approvedPosition(now), released) &&
          !view.route.some(({ position }) => samePosition(position, released)))
      ) {
        select(released, direction, undefined, 'release')
        requestDraw()
      } else if (initialKeyStep) {
        // Keydown already requested this one-tile tap. Shorten only its
        // speculative lookahead. If a delayed repeat let the preview pass
        // that edge, reconcile the release through the authority queue.
        if (!motion.endPreviewAt(released, now)) select(released, direction, undefined, 'release')
        requestDraw()
      }
    }
  }
  const keyDirections: Record<string, WorldWalkDirection> = {
    arrowleft: 'west',
    arrowright: 'east',
    arrowup: 'north',
    arrowdown: 'south',
    w: 'north',
    a: 'west',
    s: 'south',
    d: 'east',
  }
  const diagonalHeadings = {
    '-1:-1': 'northwest',
    '1:-1': 'northeast',
    '-1:1': 'southwest',
    '1:1': 'southeast',
  } as const
  function heldHeading(): WorldWalkDirection | undefined {
    let direction: WorldWalkDirection | undefined
    let shifter = false
    let x = 0
    let y = 0
    for (const [input, heading] of heldKeys) {
      direction = heading
      shifter = input === shifterInput
      if (shifter) continue
      const offset = walkOffset[heading]
      // The most recently pressed key on each axis wins an opposing pair.
      if (offset.x) x = offset.x
      if (offset.y) y = offset.y
    }
    if (shifter || !x || !y) return direction
    return diagonalHeadings[`${x}:${y}` as keyof typeof diagonalHeadings]
  }
  function walkHeldKey(initial = false) {
    keyTimer = null
    const view = getView()
    const direction = heldHeading()
    if (!direction || disposed || isPaused() || document.visibilityState !== 'visible') return
    const offset = walkOffset[direction]
    if (view.movementBlocked || view.battleSessionId) {
      releaseHeldKeys(false)
      return
    }
    const now = performance.now(),
      sample = motion.sample(now),
      approved = mapPoint(motion.approvedPosition(now), view.sectors, sample.point),
      pivot = motion.directionalOrigin(direction, view.sectors, now, sample),
      standing = mapPoint(pivot, view.sectors, sample.point)
    const lane = (point: MapPoint) => walkLane(offset, point)
    const sampleOnLane = Math.abs(lane(standing) - lane(sample.point)) < 1e-7
    const landing = mapPoint(motion.nextLanding(now), view.sectors, sample.point)
    const followingCurrentHeading =
      (landing.x - sample.point.x) * offset.x + (landing.y - sample.point.y) * offset.y > 1e-7
    // A fresh reversal starts from the visible tile. An older approval may be
    // ahead in the new direction only because the visual has already passed it.
    const useApproved =
      (!initial || followingCurrentHeading) &&
      Math.abs(lane(approved) - lane(standing)) < 1e-7 &&
      (approved.x - sample.point.x) * offset.x + (approved.y - sample.point.y) * offset.y > 0
    const p = useApproved ? approved : sampleOnLane ? sample.point : standing
    const base = { x: Math.floor(p.x) + 0.5, y: Math.floor(p.y) + 0.5 }
    const localVoid = isVoidRealmSectorId(sample.position.sectorId)
    const pickStep = (point: MapPoint) => pick(point, !localVoid)
    const diagonal = offset.x !== 0 && offset.y !== 0
    const sectorAt = (id: string) => view.sectors.find((sector) => sector.id === id)
    let from = diagonal
      ? useApproved
        ? motion.approvedPosition(now)
        : pivot
      : (pickStep(base) ?? sample.position)
    let position: WorldPosition | null = null
    let first: WorldPosition | null = null
    let firstDuration: number | undefined
    // Keep a known legal route ahead of the key timer instead of exhausting a
    // single tile at every callback. WorldMotion still caps unconfirmed preview.
    for (let distance = 1; distance <= KEY_LOOKAHEAD_STEPS; distance++) {
      if (diagonal) {
        const step = directionalStep(from, offset, sectorAt)
        if (!step) break
        first ??= step.position
        firstDuration ??= step.durationMs
        position = from = step.position
        continue
      }
      const candidate = pickStep({
        x: base.x + offset.x * distance,
        y: base.y + offset.y * distance,
      })
      if (!candidate) break
      const source = view.sectors.find((sector) => sector.id === from.sectorId),
        adjacent =
          from.sectorId === candidate.sectorId &&
          Math.abs(from.x - candidate.x) + Math.abs(from.y - candidate.y) === 1,
        crossing = source?.exits.some(
          (exit) => samePosition(exit.from, from) && samePosition(exit.to, candidate),
        )
      // Void terrain connects across dry cardinal neighbors at sector edges.
      if (
        !adjacent &&
        !crossing &&
        !(localVoid && isLocalVoidWalk(sample.position.sectorId, candidate.sectorId))
      )
        break
      first ??= candidate
      position = candidate
      from = candidate
    }
    let cadence = STEP_MS
    if (position && first) {
      const sector = view.sectors.find((sector) => sector.id === sample.position.sectorId)
      const crossing = sector?.exits.find(
        (exit) => samePosition(exit.from, sample.position) && samePosition(exit.to, first),
      )
      cadence = Math.max(
        STEP_MS,
        firstDuration ?? crossing?.durationMs ?? sector?.stepMs ?? STEP_MS,
      )
      const requested = initial ? first : position
      const sendKeyWalk =
        initial ||
        heldDirection !== direction ||
        !requestedKeyDestination ||
        !samePosition(requestedKeyDestination, requested) ||
        (!sample.moving && !samePosition(sample.position, requested))
      if (sendKeyWalk) {
        initialKeyStep = initial
        heldReleaseOrigin = motion.nextLanding(now)
        heldFirstDestination = first
        requestedKeyDestination = requested
        heldPreviewDestination = position
      }
      heldDirection = direction
      // The release write can queue behind a delayed receipt. A tap must never
      // authorize three steps while it waits. Keep lookahead for interpolation
      // and extend the server route only after a held-key interval elapses.
      if (sendKeyWalk) {
        if (initial && !samePosition(first, position)) select(first, direction, position)
        else if (initial) select(position, direction)
        else select(position, direction, undefined, 'held')
        requestDraw()
      }
    } else if (heldDirection !== direction) {
      // A blocked turn must also cancel the previous click or held heading.
      requestedKeyDestination = null
      heldPreviewDestination = null
      heldDirection = direction
      onStop()
    }
    // Browser key-repeat never owns cadence or creates extra RPCs. The legal
    // terrain/exit duration controls the next intent; the server still commits it.
    // Selection/navigation work is part of this interval, not extra time
    // between steps. Keep the next intent on the captured authored deadline.
    keyTimer = setTimeout(walkHeldKey, Math.max(0, now + cadence - performance.now()))
  }
  const key = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey
    )
      return
    if (event.key === 'Escape') {
      event.preventDefault()
      releaseHeldKeys(false)
      if (!event.repeat) onStop()
      return
    }
    const name = event.key.toLowerCase(),
      direction = keyDirections[name]
    if (!Object.hasOwn(keyDirections, name) || !direction) return
    event.preventDefault()
    if (!event.repeat && !heldKeys.has(name)) holdDirection(name, direction)
  }
  function holdDirection(input: string | symbol, direction: WorldWalkDirection) {
    const view = getView()
    if (
      disposed ||
      isPaused() ||
      document.visibilityState !== 'visible' ||
      navigator.onLine === false ||
      view.movementBlocked ||
      view.battleSessionId ||
      heldKeys.get(input) === direction
    )
      return
    const previous = heldHeading()
    heldKeys.delete(input)
    heldKeys.set(input, direction)
    if (!previous) onHeldMovementChange?.(true)
    if (previous === heldHeading()) return
    paintedHeldStep = null
    if (keyTimer !== null) clearTimeout(keyTimer)
    walkHeldKey(true)
  }
  function releaseDirection(input: string | symbol) {
    const previous = heldHeading()
    if (!heldKeys.delete(input)) return
    const direction = heldHeading()
    if (!direction) releaseHeldKeys()
    else if (direction !== previous) {
      paintedHeldStep = null
      if (keyTimer !== null) clearTimeout(keyTimer)
      walkHeldKey(true)
    }
  }
  const keyUp = (event: KeyboardEvent) => releaseDirection(event.key.toLowerCase())
  const blur = (event: FocusEvent) => {
    // A deliberate Approach/Attack replaces movement itself. Do not start an
    // extra release write immediately before its high-priority action click.
    const target = event.relatedTarget as HTMLElement | null
    releaseHeldKeys(!target?.getAttribute?.('data-world-primary-action'))
  }
  const worldKeyboardTarget = (target: EventTarget | null): target is Element => {
    if (!(target instanceof Element)) return false
    const workspace = canvas.closest('[data-world-workspace]')
    return Boolean(
      workspace &&
      (target === document.body ||
        target === document.documentElement ||
        workspace.contains(target)) &&
      !target.closest(
        'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="combobox"], [role="slider"], [role="menu"], [role="dialog"], dialog',
      ) &&
      !workspace.querySelector('[role="dialog"], dialog[open]') &&
      !document.querySelector('[aria-modal="true"], dialog[open]'),
    )
  }
  const documentKey = (event: KeyboardEvent) => {
    // The World stays keyboard-controlled after opening it or using its sidebar.
    // Keep Escape local, and let controls that handled a key keep it.
    const name = event.key.toLowerCase()
    if (
      event.defaultPrevented ||
      !Object.hasOwn(keyDirections, name) ||
      !worldKeyboardTarget(event.target) ||
      (name.startsWith('arrow') && event.target.closest('[role="tablist"]'))
    )
      return
    key(event)
  }
  const focusChanged = (event: FocusEvent) => {
    if (heldKeys.size && !worldKeyboardTarget(event.target)) releaseHeldKeys()
  }
  const windowBlur = () => releaseHeldKeys()
  const windowOffline = () => {
    if (!heldKeys.size) return
    releaseHeldKeys(false)
    motion.clearPendingTurn()
    motion.hold(performance.now())
    requestDraw()
  }

  document.addEventListener('keydown', documentKey)
  document.addEventListener('keyup', keyUp, true)
  document.addEventListener('focusin', focusChanged)
  canvas.addEventListener('keydown', key)
  canvas.addEventListener('blur', blur)
  window.addEventListener('blur', windowBlur)
  window.addEventListener('offline', windowOffline)
  return {
    get held() {
      return heldKeys.size > 0
    },
    get hasPreview() {
      return heldPreviewDestination !== null
    },
    release: releaseHeldKeys,
    record(sample: ReturnType<WorldMotion['sample']>, now: number) {
      const view = getView(),
        selfPoint = sample.point
      if (heldDirection && sample.moving) {
        const center = mapPoint(sample.position, view.sectors, selfPoint)
        const atCenter = Math.hypot(selfPoint.x - center.x, selfPoint.y - center.y) < 1e-7
        paintedHeldStep = {
          direction: heldDirection,
          landing: atCenter ? sample.position : motion.nextLanding(now),
          point: selfPoint,
        }
      } else paintedHeldStep = null
    },
    setShifterDirection(direction: WorldWalkDirection | null) {
      if (direction) holdDirection(shifterInput, direction)
      else releaseDirection(shifterInput)
    },
    dispose() {
      if (disposed) return
      releaseHeldKeys()
      disposed = true
      document.removeEventListener('keydown', documentKey)
      document.removeEventListener('keyup', keyUp, true)
      document.removeEventListener('focusin', focusChanged)
      canvas.removeEventListener('keydown', key)
      canvas.removeEventListener('blur', blur)
      window.removeEventListener('blur', windowBlur)
      window.removeEventListener('offline', windowOffline)
    },
  }
}
