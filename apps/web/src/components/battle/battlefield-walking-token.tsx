import { useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import { positionKey, type BattleFacing, type BattleGridPosition } from './battle-geometry'
import { BattlefieldAppearanceToken } from './battlefield-appearance-token'
import type { BattlefieldWalk } from './battlefield-walks'
import { battlefieldTerraceLift } from './battlefield-terrace'

const WALK_STEP_MS = 165
type WalkPlayback = {
  path: readonly BattleGridPosition[]
  startTime: number
  finished?: boolean
}
// A second confirmed Move can reparent the token while its first route is still playing.
// Keep that route's clock without tying it to the departing tile's element.
const playingWalks = new WeakMap<readonly BattleGridPosition[], WalkPlayback>()

interface BattlefieldWalkingTokenProps extends ComponentProps<'span'> {
  children?: ReactNode
  appearance: ComponentProps<typeof BattlefieldAppearanceToken>
  walk?: BattlefieldWalk
}

function center(tile: HTMLElement): BattleGridPosition {
  const cellHeight = tile.offsetHeight
  const lift = tile.parentElement?.hasAttribute('data-battle-terrace')
    ? battlefieldTerraceLift(Number(tile.dataset.terraceHeight ?? 0), cellHeight)
    : 0
  return {
    x: tile.offsetLeft + tile.offsetWidth / 2,
    y: tile.offsetTop + cellHeight / 2 - lift,
  }
}

function stepFacing(from: BattleGridPosition, to: BattleGridPosition): BattleFacing {
  if (from.x !== to.x) return to.x > from.x ? 'east' : 'west'
  return to.y > from.y ? 'south' : 'north'
}

export function BattlefieldWalkingToken({
  appearance,
  walk,
  children,
  ...tokenProps
}: BattlefieldWalkingTokenProps) {
  const tokenRef = useRef<HTMLSpanElement>(null)
  const [walkingFacing, setWalkingFacing] = useState<BattleFacing | null>(null)
  const defeated = appearance.defeated

  useLayoutEffect(() => {
    const token = tokenRef.current
    const tile = token?.parentElement
    const board = tile?.parentElement
    if (!walk || !token || !tile || !board || defeated) return
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (preference.matches) return
    const now = performance.now()
    const previous = walk.previousPath ? playingWalks.get(walk.previousPath) : undefined
    const completed = previous ? Math.floor((now - previous.startTime) / WALK_STEP_MS) : 0
    const playback =
      playingWalks.get(walk.path) ??
      (previous && !previous.finished && completed < previous.path.length - 1
        ? {
            path: [...previous.path.slice(completed), ...walk.path.slice(1)],
            startTime: previous.startTime + completed * WALK_STEP_MS,
          }
        : { path: walk.path, startTime: now })
    if (playback.finished) return
    playingWalks.set(walk.path, playback)
    const { path, startTime } = playback
    const tiles = path.map((point) =>
      board.querySelector<HTMLElement>(`[data-battle-tile="${positionKey(point)}"]`),
    )
    if (tiles.some((step) => !step)) return

    let animation: Animation | undefined
    let facingTimer: ReturnType<typeof setTimeout> | undefined
    let centers: BattleGridPosition[] = []
    let destination = center(tile)
    let facing: BattleFacing | null = null
    function stop() {
      animation?.cancel()
      clearTimeout(facingTimer)
      token!.removeAttribute('data-battle-token-walking')
      resize.disconnect()
      preference.removeEventListener('change', finish)
      if (facing !== null) {
        facing = null
        setWalkingFacing(null)
      }
    }
    function finish() {
      playback.finished = true
      stop()
    }
    function updateFacing() {
      const segment = Math.min(
        path.length - 2,
        Math.floor((performance.now() - startTime) / WALK_STEP_MS),
      )
      const nextFacing = stepFacing(path[segment]!, path[segment + 1]!)
      if (facing !== nextFacing) {
        facing = nextFacing
        setWalkingFacing(nextFacing)
      }
      // Wake only at turns. Straight runs need no JS work for their translation.
      for (let next = segment + 1; next < path.length - 1; next++) {
        if (stepFacing(path[next]!, path[next + 1]!) === nextFacing) continue
        facingTimer = setTimeout(
          updateFacing,
          Math.max(1, startTime + next * WALK_STEP_MS - performance.now()),
        )
        break
      }
    }
    const duration = (path.length - 1) * WALK_STEP_MS
    const animate = () => {
      const nextCenters = tiles.map((step) => center(step!))
      const nextDestination = center(tile)
      if (
        nextDestination.x === destination.x &&
        nextDestination.y === destination.y &&
        nextCenters.every((point, i) => point.x === centers[i]?.x && point.y === centers[i]?.y)
      )
        return
      centers = nextCenters
      destination = nextDestination
      const elapsed = Math.max(0, performance.now() - startTime)
      if (elapsed >= duration) return finish()
      animation?.cancel()
      animation = token.animate(
        centers.map(({ x, y }) => ({ translate: `${x - destination.x}px ${y - destination.y}px` })),
        { duration, easing: 'linear', fill: 'both' },
      )
      animation.currentTime = elapsed
      animation.onfinish = finish
    }
    const resize = new ResizeObserver(animate)
    if (path.length < 2 || performance.now() - startTime >= duration) {
      playback.finished = true
      return
    }
    resize.observe(board)
    preference.addEventListener('change', finish)
    token.setAttribute('data-battle-token-walking', 'true')
    updateFacing()
    animate()
    return stop
  }, [defeated, walk])

  return (
    <span {...tokenProps} ref={tokenRef}>
      <BattlefieldAppearanceToken
        {...appearance}
        facing={walkingFacing ?? appearance.facing}
        walking={walkingFacing !== null}
      />
      {children}
    </span>
  )
}
