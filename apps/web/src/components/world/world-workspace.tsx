'use client'
import { ferryBoardingOpens, FERRY_CONVERSATION_ID, FERRY_TERMINAL_NAMES } from '@/world/ferry'
import { WORLD_PEER_VERSIONS_HEADER } from '@/world/live-presence'
import type { WorldWalkDirection } from '@/world/directional-walk'
import {
  WorldAtlasTravelActions,
  WorldDestinationCard,
  WorldKeyLocationPicker,
} from './world-destination-card'
import { worldTimeLabel, worldDayPhase, WORLD_DAY_REAL_MS } from '@/world/environment'
import { InterfaceIcon } from '@/components/interface-icon'
import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { useRouter } from 'next/navigation'
import { WORLD_LAND_NAME } from '@/world/atlas'
import { WORLD_REGIONS } from '@/world/catalog'
import { mainlandSectorIdAtNumber, readSectorNumber } from '@/world/sector-index'
import { positionLabel, sectorLabel } from '@/world/coordinate-label'
import { parseVoidSectorId, VOID_REALMS } from '@/world/void-realms'
import { regionalWeatherLabel } from './map-weather'
import {
  canAutoPath,
  remainingTravelMs,
  samePosition,
  worldInteractionRange,
  worldSyncDelayMs,
} from '@/world/travel'
import type { WorldAttackReceipt } from '@/world/attack-receipt'
import type { WorldMovementReceipt } from '@/world/movement-receipt'
import { WorldNearbyPlayer } from './world-nearby-player'
import { WorldPlacePortrait } from './world-place-portrait'
import {
  mergeWorldRefresh,
  readWorldSceneRefresh,
  WORLD_ATLAS_HEADER,
  worldRefreshUrl,
} from '@/world/presence'
import type {
  TravelStep,
  WorldIntent,
  WorldInteraction,
  WorldInteractionActionId,
  WorldPosition,
  WorldView,
} from '@/world/types'
import { WorldConflict, WorldController, WorldTemporaryUnavailable } from './world-controller'
import { worldSceneCoversViewport } from './world-scene-coverage'
import { WorldLivePresence } from './world-live-presence'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import {
  clickWalkPreview,
  localRoute,
  mapPoint,
  worldApproachRoute,
  WorldMotion,
} from './world-motion'
import { UNCHARTED_FERRY_CHART_ID } from './globe-ferry'
import { WorldMap } from './world-map'
import { WorldShifter } from './world-shifter'
import { GLOBE_FOCUS_EVENT } from './world-globe-focus'
import { worldKeyLocations, worldReachableTravelDestination } from './world-travel-points'
import { worldHeaderScenery } from './world-header-scenery'
import { WorldNearbyNpc } from './world-nearby-npc'
import { WorldMissions } from './world-missions'
import { dialogueSpeakerId, WorldDialogue, type NarrativeReply } from './world-dialogue'
import {
  FerryDialogueAction,
  WorldFerryStation,
  ferrymanTopic,
  worldViewWithFerryman,
} from './world-ferry'
import dialogueStyles from './world-dialogue.module.css'
import {
  WORLD_MIN_ZOOM,
  GLOBE_MAX_ZOOM,
  WORLD_MAX_ZOOM,
  worldZoomFromPercent,
  worldZoomPercent,
} from './world-zoom'
import { chatApi, type ChatInbox } from '@/components/social/chat/chat-api'
import { startVisibleChatPolling } from '@/components/social/chat/chat-polling'
import { battleSessionHref } from '@/components/battle/battle-return-navigation'
import styles from './workspace.module.css'

const loadWorldGlobe = () => import('./world-globe')
const WorldGlobe = lazy(() => loadWorldGlobe().then((module) => ({ default: module.WorldGlobe })))
const warmWorldGlobeArtwork = (geography: WorldView['geography']) => {
  void loadWorldGlobe()
    .then((module) => module.warmWorldGlobeArtwork(geography))
    .catch(() => {})
}

const ChatPanel = lazy(() =>
  import('@/components/social/chat/chat-panel').then(({ ChatPanel }) => ({ default: ChatPanel })),
)
function canAttackNearby(
  player: WorldView['players'][number],
  ownerCell: WorldView['sectors'][number]['cells'][number] | undefined,
  targetSector: WorldView['sectors'][number] | undefined,
) {
  return (
    Boolean(player.attackEligible ?? player.attackable) &&
    ownerCell?.safe === false &&
    targetSector?.cells.find((cell) => cell.x === player.position.x && cell.y === player.position.y)
      ?.safe === false
  )
}
async function waitForInteractionLanding(motion: WorldMotion, target: WorldPosition) {
  const ready = () => {
    const now = performance.now()
    const visible = motion.interactionPosition(now)
    const approved = motion.approvedPosition(now)
    return visible &&
      worldInteractionRange(visible, target) &&
      worldInteractionRange(approved, target)
      ? approved
      : null
  }
  const now = performance.now()
  const eligible = motion.interactionPosition(now)
  if (!eligible || !worldInteractionRange(eligible, target)) return null
  const landed = ready()
  if (landed) return landed
  const delay = motion.nextApprovedTransitionDelay(now)
  if (delay === null) return null
  await new Promise<void>((resolve) => window.setTimeout(resolve, Math.ceil(delay)))
  return ready()
}

const WORLD_FAVORITE_EVENT = 'aurevane-world-favorite'
const subscribeWorldFavorite = (changed: () => void) => {
  window.addEventListener('storage', changed)
  window.addEventListener(WORLD_FAVORITE_EVENT, changed)
  return () => {
    window.removeEventListener('storage', changed)
    window.removeEventListener(WORLD_FAVORITE_EVENT, changed)
  }
}
const noWorldFavorite = () => null

function centerGlobeOn(id: string) {
  window.dispatchEvent(new CustomEvent<string>(GLOBE_FOCUS_EVENT, { detail: id }))
}

let fallbackZoomLock: boolean | null = null
const readZoomLock = () => {
  if (fallbackZoomLock !== null) return fallbackZoomLock
  try {
    return localStorage.getItem('aurevane.zoomLock') === 'on'
  } catch {
    return false
  }
}
const subscribeZoomLock = (changed: () => void) => {
  window.addEventListener('storage', changed)
  window.addEventListener('aurevane-zoom-lock', changed)
  return () => {
    window.removeEventListener('storage', changed)
    window.removeEventListener('aurevane-zoom-lock', changed)
  }
}
type WorldDetailsTab = 'nearby' | 'places' | 'missions'
type WorldDrawer = 'details' | 'activity' | 'activity-expanded'

const WORLD_DRAWER_QUERY = '(max-width: 760px), (max-height: 500px) and (pointer: coarse)'
const readWorldDrawerLayout = () => window.matchMedia(WORLD_DRAWER_QUERY).matches
const subscribeWorldDrawerLayout = (changed: () => void) => {
  const query = window.matchMedia(WORLD_DRAWER_QUERY)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}

const WORLD_SHIFTER_QUERY = '(pointer: coarse)'
const readWorldShifterLayout = () => window.matchMedia(WORLD_SHIFTER_QUERY).matches
const subscribeWorldShifterLayout = (changed: () => void) => {
  const query = window.matchMedia(WORLD_SHIFTER_QUERY)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}

export function WorldWorkspace({
  initialView,
  character,
}: {
  initialView: WorldView
  character: { name: string; portrait: string }
}) {
  const router = useRouter(),
    [view, setView] = useState(initialView),
    [mode, setMode] = useState<'local' | 'global'>('local')
  const [tab, setTab] = useState<WorldDetailsTab>('nearby')
  const [detailsExpanded, setDetailsExpanded] = useState(false)
  const [desktopActivityExpanded, setDesktopActivityExpanded] = useState(false)
  const [worldExpanded, setWorldExpanded] = useState(false)
  const [drawer, setDrawer] = useState<WorldDrawer | null>(null)
  const [openedChat, setOpenedChat] = useState(false)
  const [whisper, setWhisper] = useState<{ characterId: string; name: string } | null>(null)
  const [message, setMessage] = useState('')
  const [connectionDegraded, setConnectionDegraded] = useState(false)
  const drawerLayout = useSyncExternalStore(
    subscribeWorldDrawerLayout,
    readWorldDrawerLayout,
    () => true,
  )
  const shifterLayout = useSyncExternalStore(
    subscribeWorldShifterLayout,
    readWorldShifterLayout,
    () => false,
  )
  const canExpandWorld = drawerLayout && shifterLayout
  const expandedWorld = canExpandWorld && worldExpanded
  const worldSizeLabel = expandedWorld ? 'Minimize World map' : 'Maximize World map'
  const shifterRef = useRef<((direction: WorldWalkDirection | null) => void) | null>(null)
  const shift = useCallback(
    (direction: WorldWalkDirection | null) => shifterRef.current?.(direction),
    [],
  )
  const [chatInbox, setChatInbox] = useState<ChatInbox | null>(null)
  const inboxSequence = useRef(0)
  const refreshChatInbox = useCallback(async () => {
    const sequence = ++inboxSequence.current
    const inbox = await chatApi.inbox()
    if (sequence === inboxSequence.current) startTransition(() => setChatInbox(inbox))
  }, [])
  useEffect(() => {
    if (mode !== 'local') return
    return startVisibleChatPolling(refreshChatInbox, 10_000)
  }, [mode, refreshChatInbox])
  const chatUnread = (chatInbox?.unreadTotal ?? 0) + (chatInbox?.publicUnread ?? 0)
  const activityDrawer = drawer === 'activity' || drawer === 'activity-expanded'
  const activityVisible = drawerLayout ? mode === 'local' && activityDrawer : !detailsExpanded
  const expandedMobileActivity = drawerLayout && activityVisible && drawer === 'activity-expanded'
  const expandedActivity =
    expandedMobileActivity || (!drawerLayout && activityVisible && desktopActivityExpanded)

  function selectDetails(next: WorldDetailsTab) {
    setTab(next)
    if (drawerLayout)
      setDrawer((current) => (current === 'details' && tab === next ? null : 'details'))
  }
  const [conversation, setConversation] = useState<{
    topic: WorldInteraction
    opener: HTMLElement
  } | null>(null)
  const openingConversation = useRef(false)
  const locationButton = useRef<HTMLButtonElement>(null)
  const quickGesture = useRef<{ pointerId: number; x: number; y: number } | null>(null)
  const pressedQuickChoice = useRef<string | null>(null)
  const [quickChoiceId, setQuickChoiceId] = useState<string | null>(null)
  const [active, setActive] = useState<WorldIntent | null>(null),
    [selectedPlayer, setSelectedPlayer] = useState<string | null>(null),
    [settings, setSettings] = useState(false),
    [visiblePlayerIds, setVisiblePlayerIds] = useState<string[] | null>(null),
    [destinationId, setDestinationId] = useState<string | null>(null),
    [globeFocus, setGlobeFocus] = useState<string | null>(null),
    [confirmDestinationId, setConfirmDestinationId] = useState<string | null>(null),
    [sectorJump, setSectorJump] = useState('')
  const [animate, setAnimate] = useState(true),
    [showLocationLabels, setShowLocationLabels] = useState(true),
    [zoom, setZoom] = useState(1),
    [globeZoom, setGlobeZoom] = useState(0.94)
  const [motion] = useState(() => new WorldMotion(initialView, performance.now()))
  const [approvedPosition, setApprovedPosition] = useState(initialView.position)
  const [npcInteractionPosition, setNpcInteractionPosition] = useState(initialView.position)
  const updateLanding = useRef<(() => void) | null>(null)
  const zoomLocked = useSyncExternalStore(subscribeZoomLock, readZoomLock, () => false)
  const maxZoom = mode === 'global' ? GLOBE_MAX_ZOOM : WORLD_MAX_ZOOM
  const zoomPercent = worldZoomPercent(mode === 'global' ? globeZoom : zoom, maxZoom)
  const changeZoom = (value: number) => (mode === 'global' ? setGlobeZoom : setZoom)(value)
  const controller = useRef<WorldController | null>(null),
    livePresence = useRef<WorldLivePresence | null>(null),
    acceptedAt = useRef(0),
    localViewActive = useRef(true),
    keyboardHeld = useRef(false)
  const sceneCovered = useCallback(
    (current: WorldView) => {
      if (!localViewActive.current) return true
      const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-world-stage]')
      if (!canvas) return false
      const point = motion.sample(performance.now()).point
      return worldSceneCoversViewport(
        current,
        [
          point,
          ...current.route
            .slice(0, 4)
            .map((step) => mapPoint(step.position, current.sectors, point)),
        ],
        {
          width: canvas.clientWidth,
          height: canvas.clientHeight,
          // Prefetch for the smallest allowed zoom before a zoom-out exposes it.
          tile: (canvas.clientWidth < 600 ? 48 : 64) * WORLD_MIN_ZOOM,
        },
      )
    },
    [motion],
  )
  useEffect(() => {
    if (!drawerLayout || !drawer || settings || conversation) return
    const closeOnOutside = (event: PointerEvent) => {
      const target = event.target
      if (!(target instanceof Element)) return
      if (
        target.closest(
          '#world-panel, #world-chat, [data-world-map-actions], [aria-controls="world-panel"], [aria-controls="world-chat"], [data-world-dialogue]',
        )
      )
        return
      setDrawer(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      if (drawer === 'activity-expanded') {
        setDrawer('activity')
        return
      }
      const tabId =
        drawer === 'activity' ? 'activity-tab' : mode === 'global' ? 'atlas-tab' : `${tab}-tab`
      setDrawer(null)
      document.getElementById(tabId)?.focus()
    }
    document.addEventListener('pointerdown', closeOnOutside, true)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside, true)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [conversation, drawer, drawerLayout, mode, settings, tab])
  useEffect(() => {
    localViewActive.current = mode === 'local'
    if (controller.current)
      livePresence.current?.update(
        controller.current.view,
        mode === 'local' && document.visibilityState === 'visible',
      )
    if (mode === 'local') void controller.current?.refresh()
  }, [mode])
  useEffect(() => {
    acceptedAt.current = Date.now()
    motion.reconcile(initialView, performance.now())
    let mounted = true,
      timer: number | null = null,
      arrivalTimer: number | null = null,
      sceneTimer: number | null = null
    const scheduleArrival = () => {
      if (arrivalTimer !== null) clearTimeout(arrivalTimer)
      if (!mounted) return
      const now = performance.now()
      const position = motion.approvedPosition(now)
      setApprovedPosition((previous) => (samePosition(previous, position) ? previous : position))
      const painted = motion.sample(now).position
      setNpcInteractionPosition((previous) =>
        samePosition(previous, painted) ? previous : painted,
      )
      const delay = motion.nextInteractionTransitionDelay(now)
      if (delay !== null) arrivalTimer = window.setTimeout(scheduleArrival, Math.max(1, delay))
    }
    updateLanding.current = scheduleArrival
    const accept = (next: WorldView, reconcile: boolean) => {
      if (!mounted) return
      if (next.battleSessionId) {
        setView(next)
        router.replace(battleSessionHref(next.battleSessionId, 'world'))
        return
      }
      if (next.characterId !== initialView.characterId) {
        setConversation(null)
        router.refresh()
        return
      }
      acceptedAt.current = Date.now()
      if (reconcile) motion.reconcile(next, performance.now(), keyboardHeld.current)
      else motion.approveReceipt(next, performance.now())
      scheduleArrival()
      // The controller and motion authority are already current. Keep the
      // receipt's React presentation interruptible so a sector-transition
      // commit cannot monopolize the main thread between movement frames.
      startTransition(() => setView(next))
      live.update(next, localViewActive.current && document.visibilityState === 'visible')
      schedule()
    }
    const instance: WorldController = new WorldController(initialView, {
      command: async (intent, current, signal, commandId) => {
        const response = await fetch('/api/world', {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json', 'x-world-response': 'movement' },
          body: JSON.stringify({
            intent,
            characterId: current.characterId,
            expectedVersion: current.version,
            commandId,
          }),
        })
        if (response.status >= 500)
          throw new WorldTemporaryUnavailable('World travel is temporarily unavailable.')
        const body = await response.json()
        if (response.status === 409) throw new WorldConflict(body.error?.message)
        if (!response.ok) throw new Error(body.error?.message ?? 'The world could not respond.')
        if (intent.kind === 'attack') {
          if (
            body.characterId !== current.characterId ||
            typeof body.battleSessionId !== 'string' ||
            !body.battleSessionId.trim()
          )
            throw new Error('The encounter could not be opened safely.')
          return body as WorldAttackReceipt
        }
        return body.kind === 'movement'
          ? (body as WorldMovementReceipt)
          : mergeWorldRefresh(current, body as WorldView)
      },
      refresh: async (signal, fullScene) => {
        const previous = instance.view
        const canvas = fullScene
          ? document.querySelector<HTMLCanvasElement>('canvas[data-world-stage]')
          : null
        const viewport =
          canvas && canvas.clientWidth > 0 && canvas.clientHeight > 0
            ? { width: canvas.clientWidth, height: canvas.clientHeight }
            : undefined
        const url = fullScene && !viewport ? '/api/world' : worldRefreshUrl(previous, viewport)
        const read = async (knownAtlas?: string) => {
          const response = await fetch(url, {
            cache: 'no-store',
            signal,
            ...(knownAtlas ? { headers: { [WORLD_ATLAS_HEADER]: knownAtlas } } : {}),
          })
          if (response.status >= 500)
            throw new WorldTemporaryUnavailable('The world could not be refreshed.')
          const body = await response.json()
          if (!response.ok)
            throw new Error(body.error?.message ?? 'The world could not be refreshed.')
          return body
        }
        return fullScene
          ? readWorldSceneRefresh(previous, () => instance.view, read)
          : mergeWorldRefresh(previous, await read())
      },
      accept,
      confirmMovement: (next) => {
        if (!mounted) return
        motion.confirmApproved(next, performance.now(), keyboardHeld.current)
        scheduleArrival()
        schedule()
      },
      sceneCovered,
      presentation: (next) => {
        if (!mounted) return
        motion.updateScene(next.sectors, performance.now())
        scheduleArrival()
        scheduleScene()
        // Scene hydration can replace hundreds of kilobytes of terrain while
        // held movement is already running. Keep the authority/motion update
        // immediate, but let React split the presentation render across frames.
        startTransition(() => setView(next))
        live.update(next, localViewActive.current && document.visibilityState === 'visible')
      },
      error: (text) => {
        if (mounted) setMessage(text)
      },
      connection: (degraded) => {
        if (mounted) setConnectionDegraded(degraded)
      },
      busy: (intent) => {
        if (!mounted) return
        setActive(
          intent && intent.kind !== 'tick' && intent.kind !== 'walk' && intent.kind !== 'autopath'
            ? intent
            : null,
        )
      },
    })
    controller.current = instance
    let client: ReturnType<typeof createSupabaseBrowserClient> | null = null
    const live = new WorldLivePresence({
      getView: () => instance.view,
      subscribe: (topic, changed) => {
        client ??= createSupabaseBrowserClient()
        const connection = client
        const channel = connection
          .channel(topic, { config: { private: true } })
          .on('broadcast', { event: 'changed' }, changed)
        let alive = true
        void connection.auth
          .getSession()
          .then(async ({ data }) => {
            if (!alive || !data.session) return
            await connection.realtime.setAuth(data.session.access_token)
            if (alive)
              channel.subscribe((status) => {
                if (status === 'SUBSCRIBED') changed()
              })
          })
          .catch(() => {
            /* Owned polling remains available. */
          })
        return () => {
          alive = false
          void connection.removeChannel(channel)
        }
      },
      read: async (current, signal, peerVersions) => {
        const query = new URLSearchParams({
          version: String(current.version),
          characterId: current.characterId,
        })
        const response = await fetch(`/api/world/presence?${query}`, {
          cache: 'no-store',
          headers: { [WORLD_PEER_VERSIONS_HEADER]: peerVersions },
          signal,
        })
        if (!response.ok) throw new Error('World presence is temporarily unavailable.')
        return response.json()
      },
      accept: (source, receipt) => {
        if (mounted && instance.acceptPlayers(source, receipt.players))
          startTransition(() => setView(instance.view))
      },
    })
    livePresence.current = live
    live.update(initialView, localViewActive.current && document.visibilityState === 'visible')
    const scheduleScene = () => {
      if (sceneTimer !== null) clearTimeout(sceneTimer)
      if (!mounted || !instance.view.route.length || instance.view.movementBlocked) return
      const current = instance.view,
        now = current.serverNow + Math.max(0, Date.now() - acceptedAt.current)
      const loaded = motion.loadedHorizonMs(performance.now()),
        remaining = remainingTravelMs(current, now)
      if (loaded >= remaining - 1) return
      sceneTimer = window.setTimeout(
        async () => {
          if (document.visibilityState === 'visible') await instance.hydrate()
          scheduleScene()
        },
        Math.max(250, loaded - 1800),
      )
    }
    const schedule = () => {
      if (!mounted) return
      if (timer) clearTimeout(timer)
      scheduleScene()
      const current = instance.view,
        now = current.serverNow + Math.max(0, Date.now() - acceptedAt.current)
      const syncDelay = worldSyncDelayMs({
        routeLength: current.route.length,
        movementBlocked: Boolean(current.movementBlocked),
        nextStepAt: current.nextStepAt,
        serverNow: now,
        remainingMs: remainingTravelMs(current, now),
        observePlayers: localViewActive.current,
        onlinePlayers: current.players.filter((player) => player.online !== false).length,
      })
      const passage = current.ferry?.passage
      const ferryTransition = passage
        ? now < passage.departureAt
          ? passage.departureAt
          : passage.arrivalAt
        : current.ferry?.ticket &&
            now <
              ferryBoardingOpens(current.ferry.ticket.departureAt, current.ferry.ticket.direction)
          ? ferryBoardingOpens(current.ferry.ticket.departureAt, current.ferry.ticket.direction)
          : (current.ferry?.ticket?.departureAt ?? current.ferry?.nextDepartureAt)
      const delay =
        ferryTransition && ferryTransition > now
          ? Math.min(syncDelay, ferryTransition - now + 50)
          : syncDelay
      timer = window.setTimeout(
        async () => {
          if (
            document.visibilityState === 'visible' &&
            !instance.pending &&
            !keyboardHeld.current
          ) {
            if (instance.view.route.length && !instance.view.movementBlocked) {
              await instance.send({ kind: 'tick' }, { backgroundTick: true })
              void instance.hydrate({ movement: true })
            } else await instance.refresh(false, { quietTimeout: true })
          }
          schedule()
        },
        Math.max(100, delay),
      )
    }
    schedule()
    scheduleArrival()
    const visible = () => {
      live.update(instance.view, localViewActive.current && document.visibilityState === 'visible')
      if (document.visibilityState === 'visible') {
        scheduleArrival()
        void instance.refresh(true)
      }
    }
    document.addEventListener('visibilitychange', visible)
    const reconnect = () => {
      instance.reconnect()
      live.reconnect()
    }
    const disconnect = () => instance.disconnect()
    window.addEventListener('online', reconnect)
    window.addEventListener('offline', disconnect)
    return () => {
      mounted = false
      live.dispose()
      livePresence.current = null
      instance.dispose()
      if (timer) clearTimeout(timer)
      if (arrivalTimer !== null) clearTimeout(arrivalTimer)
      if (sceneTimer !== null) clearTimeout(sceneTimer)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('online', reconnect)
      window.removeEventListener('offline', disconnect)
      updateLanding.current = null
      controller.current = null
    }
  }, [initialView, router, motion, sceneCovered])
  useEffect(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas[data-world-stage]')
    if (!canvas) return
    const supplyViewport = () => {
      const instance = controller.current
      if (instance && document.visibilityState === 'visible')
        void instance.hydrate({ viewport: true })
    }
    const observer = new ResizeObserver(supplyViewport)
    observer.observe(canvas)
    supplyViewport()
    return () => observer.disconnect()
  }, [zoom, mode, sceneCovered])
  const send = useCallback(
    (
      intent: WorldIntent,
      previewRoute?: readonly TravelStep[],
      previewDestination?: WorldPosition,
      continuing = false,
    ) => {
      setMessage('')
      const now = performance.now()
      const instance = controller.current
      if (intent.kind !== 'walk' || !intent.direction) motion.clearPendingTurn()
      if (intent.kind === 'stop') motion.stop(now)
      else if (intent.kind === 'attack') motion.hold(now)
      if (!instance) return
      const current = instance.view
      const walking = intent.kind === 'walk' || intent.kind === 'autopath'
      const origin =
        walking && !current.movementBlocked && !current.battleSessionId && !instance.attackPending
          ? motion.sample(now).position
          : null
      let turn: ReturnType<WorldMotion['planDirectional']>
      const previousWritePending = instance.movementPending
      const objective =
        intent.kind === 'autopath'
          ? current.objectives.find((item) => item.id === intent.objectiveId && canAutoPath(item))
          : undefined
      const destination = intent.kind === 'walk' ? intent.destination : objective?.destination
      if (origin && intent.kind === 'walk' && intent.direction) {
        turn = motion.planDirectional(
          previewDestination ?? intent.destination,
          intent.direction,
          current.sectors,
          now,
          previousWritePending,
          continuing,
        )
      } else if (origin && destination) {
        let route =
          previewRoute && !samePosition(origin, motion.approvedPosition(now))
            ? localRoute(current, origin, destination)
            : (previewRoute ?? clickWalkPreview(current, origin, destination))
        if (intent.kind === 'walk' && !samePosition(origin, destination)) {
          const landing = motion.nextLanding(now)
          const { point } = motion.sample(now)
          const center = mapPoint(origin, current.sectors, point)
          if (
            !samePosition(landing, origin) &&
            Math.hypot(point.x - center.x, point.y - center.y) > 1e-7 &&
            (!route?.[0] || !samePosition(route[0].position, landing))
          ) {
            const edge = localRoute(current, origin, landing)
            const onward = clickWalkPreview(current, landing, destination)
            if (edge?.length === 1 && onward) route = [...edge, ...onward]
          }
        }
        if (route)
          motion.plan(route, current.sectors, now, previewRoute ? 'bounded' : 'destination')
      }
      if (walking || intent.kind === 'stop' || intent.kind === 'attack') updateLanding.current?.()
      const command = instance.send(intent, { keyboardContinuation: continuing })
      // Warm the view while the authorized encounter is being created. The
      // server receipt still supplies the only session ID used for navigation.
      if (intent.kind === 'attack' && instance.attackPending)
        void import('@/components/battle/battle-client-boundary').catch(() => {})
      void command.then((receipt) => {
        if (receipt.applied && receipt.view && turn && controller.current === instance) {
          motion.confirmDirectional(receipt.view, turn, performance.now())
          updateLanding.current?.()
        }
        if (receipt.applied && (walking || intent.kind === 'stop'))
          void instance.hydrate({ movement: true })
      })
    },
    [motion],
  )
  const walk = useCallback(
    (
      destination: WorldPosition,
      direction?: WorldWalkDirection,
      previewDestination?: WorldPosition,
      keyboard?: 'held' | 'release',
    ) => {
      const instance = controller.current
      if (
        !instance ||
        instance.view.movementBlocked ||
        instance.view.battleSessionId ||
        instance.attackPending
      )
        return
      send(
        direction
          ? {
              kind: 'walk',
              destination,
              direction,
              ...(keyboard === 'release' ? { finishLanding: true } : {}),
            }
          : { kind: 'walk', destination },
        undefined,
        previewDestination,
        keyboard === 'held',
      )
    },
    [send],
  )
  const stopMoving = () => send({ kind: 'stop' })
  const attackNearby = async (targetId: string) => {
    const instance = controller.current
    const player = instance?.view.players.find(({ characterId }) => characterId === targetId)
    if (!instance || !player) return
    let position = await waitForInteractionLanding(motion, player.position)
    if (!position) {
      const pending = instance.pendingMovementReceipt()
      if (!pending || !(await pending).applied) return
      position = await waitForInteractionLanding(motion, player.position)
    }
    if (!position) return
    const current = instance.view
    const latest = current.players.find(({ characterId }) => characterId === targetId)
    const owner = current.sectors.find(({ id }) => id === position.sectorId)
    if (
      controller.current === instance &&
      latest &&
      worldInteractionRange(position, latest.position) &&
      canAttackNearby(
        latest,
        owner?.cells.find(({ x, y }) => x === position.x && y === position.y),
        current.sectors.find(({ id }) => id === latest.position.sectorId),
      )
    )
      send({ kind: 'attack', targetId })
  }
  const startWhisper = async (characterId: string) => {
    const instance = controller.current
    const target = instance?.view.players.find((player) => player.characterId === characterId)
    if (!instance || !target || target.entityKind === 'ai') return
    let position = await waitForInteractionLanding(motion, target.position)
    if (!position) {
      const pending = instance.pendingMovementReceipt()
      if (!pending || !(await pending).applied) return
      position = await waitForInteractionLanding(motion, target.position)
    }
    const latest = instance.view.players.find((player) => player.characterId === characterId)
    if (
      !position ||
      !latest ||
      controller.current !== instance ||
      !worldInteractionRange(position, latest.position)
    )
      return
    setWhisper({ characterId, name: latest.name })
    setOpenedChat(true)
    if (drawerLayout) setDrawer('activity')
  }
  const openConversation = async (speakerId: string, opener: HTMLElement, topicId?: string) => {
    const instance = controller.current
    if (!instance || instance.attackPending || openingConversation.current) return
    openingConversation.current = true
    setMessage('')
    try {
      const ferryman = speakerId === FERRY_CONVERSATION_ID
      const starting = instance.view
      const speakerAtClick = (
        ferryman
          ? worldViewWithFerryman(starting, motion.sample(performance.now()).position.sectorId)
          : starting
      ).npcs?.find(({ id }) => id === speakerId)
      const target = speakerAtClick?.position
      if (target) {
        const paintedLanding = motion.sample(performance.now()).position
        if (!worldInteractionRange(paintedLanding, target)) return
        const ownedLanding = motion.approvedPosition(performance.now())
        const movementReceipt = worldInteractionRange(ownedLanding, target)
          ? undefined
          : instance.pendingMovementReceipt()
        if (movementReceipt && !(await movementReceipt).applied) return
        if (controller.current !== instance) return
        const approvedLanding = movementReceipt && motion.interactionPosition(performance.now())
        if (
          movementReceipt &&
          (!approvedLanding || !worldInteractionRange(approvedLanding, target)) &&
          !instance.movementPending &&
          instance.view.route.some(({ position }) => samePosition(position, paintedLanding))
        ) {
          // A delayed walk reply can still describe the start of the route.
          // Ask the server to settle it before checking the clicked landing again.
          const settled = await instance.settleArrival()
          if (!settled.applied || controller.current !== instance || instance.movementPending)
            return
        }
      }
      if (target && !(await waitForInteractionLanding(motion, target))) return
      const findTopic = (current: WorldView) =>
        ferryman
          ? ferrymanTopic(current.ferry, current.serverNow)
          : current.interactions.find((entry) =>
              topicId ? entry.id === topicId : dialogueSpeakerId(entry) === speakerId,
            )
      if (
        instance.view.route.length &&
        !instance.movementPending &&
        (!target || !worldInteractionRange(instance.view.position, target))
      ) {
        const settled = await instance.settleArrival()
        if (!settled.applied) return
        if (
          target &&
          instance.view.route.length &&
          !worldInteractionRange(instance.view.position, target)
        ) {
          // A tick already in flight can have sampled an earlier tile. Settle
          // the newly due landing before asking Stop to clear the remaining route.
          if (!(await instance.settleArrival()).applied) return
        }
      }
      if (target && !worldInteractionRange(instance.view.position, target)) return
      if (instance.view.route.length || instance.movementPending) {
        motion.stop(performance.now())
        if (!(await instance.send({ kind: 'stop' })).applied) return
      }
      // The nearby action follows the approved arrival without waiting for scene hydration.
      // Load the authoritative topic only when the player opens the conversation.
      if (!findTopic(instance.view)) await instance.refresh(true)
      const current = instance.view
      if (
        controller.current !== instance ||
        current.battleSessionId ||
        (current.movementBlocked && !(ferryman && current.ferry?.passage))
      )
        return
      const localTopic = findTopic(current)
      const speaker = (ferryman ? worldViewWithFerryman(current) : current).npcs?.find(
        ({ id }) => id === speakerId,
      )
      if (
        !localTopic ||
        current.route.length ||
        (speaker
          ? !worldInteractionRange(current.position, speaker.position)
          : ferryman || !topicId)
      ) {
        setMessage('This speaker is no longer within reach.')
        return
      }
      const focusReturn =
        drawerLayout && drawer
          ? (document.getElementById(drawer === 'details' ? `${tab}-tab` : 'activity-tab') ??
            opener)
          : opener.dataset.worldQuickAction
            ? (locationButton.current ?? opener)
            : opener
      // Open with the same confirmed topics even if the map's receipt transition is still pending.
      setView(current)
      setDrawer(null)
      setConversation({ topic: localTopic, opener: focusReturn })
    } finally {
      openingConversation.current = false
    }
  }
  const replyToConversation = async (interactionId: string, actionId: WorldInteractionActionId) => {
    setMessage('')
    const receipt = await controller.current?.send({ kind: 'interact', interactionId, actionId })
    return receipt?.applied === true
  }
  const replyToNarrative: NarrativeReply = async (topic, path) => {
    const instance = controller.current
    if (!instance || !topic.speakerId || !topic.narrative) return null
    const response = await fetch('/api/world/conversation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        characterId: instance.view.characterId,
        npcId: topic.speakerId,
        revision: topic.narrative.revision,
        path,
      }),
    })
    const body = await response.json()
    if (!response.ok) throw new Error(body.error?.message ?? 'The speaker could not reply.')
    const { parseNpcDialoguePage } = await import('@aurevane/validation/combat/npc-design')
    return parseNpcDialoguePage(body)
  }
  const mapView = useMemo(
    () => worldViewWithFerryman(view, npcInteractionPosition.sectorId),
    [view, npcInteractionPosition.sectorId],
  )
  const inReach = (target: WorldPosition) => worldInteractionRange(npcInteractionPosition, target)
  // Advertise available actions as the actor arrives. Each handler still
  // waits for the approved landing before opening or committing an action.
  const inTalkReach = (npc: NonNullable<WorldView['npcs']>[number]) => inReach(npc.position)
  const ferry = view.ferry
  const ferryman = ferrymanTopic(ferry, view.serverNow)
  const ferrymanInReach = mapView.npcs?.some(
    (npc) => npc.id === FERRY_CONVERSATION_ID && inReach(npc.position),
  )
  const isFerryConversation = conversation?.topic.id === FERRY_CONVERSATION_ID
  const ferryBusy =
    active?.kind === 'buy-ferry-boarding' ||
    active?.kind === 'board-ferry' ||
    active?.kind === 'leave-ferry' ||
    active?.kind === 'cancel-ferry-booking'
  const currentMessage =
    message ||
    (connectionDegraded ? 'World travel is temporarily unavailable. Reconnecting…' : null) ||
    (ferry?.passage ? null : view.movementBlocked)
  const sectorsById = useMemo(() => new Map(view.sectors.map((s) => [s.id, s])), [view.sectors])
  const currentSector = sectorsById.get(approvedPosition.sectorId)
  const local = currentSector ?? view.sectors[0]!
  const currentCell = currentSector?.cells.find(
    (cell) => cell.x === approvedPosition.x && cell.y === approvedPosition.y,
  )
  const zone = currentCell?.safe === true ? 'safe' : currentCell?.safe === false ? 'pvp' : 'unknown'
  const region = WORLD_REGIONS.find((r) => r.id === local.regionId),
    voidAddress = parseVoidSectorId(approvedPosition.sectorId),
    voidRealm = voidAddress && VOID_REALMS.find((realm) => realm.id === voidAddress.realmId),
    localName = voidRealm
      ? `${voidRealm.name} · ${local.name}`
      : local.townId
        ? (region?.name ?? local.name)
        : local.name
  const actionBusy = Boolean(active && ['attack', 'interact', 'cross'].includes(active.kind)),
    disabled = actionBusy || Boolean(view.movementBlocked)
  const nearby = useMemo(() => {
    const visibleIds = visiblePlayerIds && new Set(visiblePlayerIds)
    const origin = mapPoint(approvedPosition, view.sectors)
    return view.players
      .filter((player) => !visibleIds || visibleIds.has(player.characterId))
      .map((player) => {
        const point = mapPoint(player.position, view.sectors, origin)
        return { player, distance: (point.x - origin.x) ** 2 + (point.y - origin.y) ** 2 }
      })
      .sort((a, b) => a.distance - b.distance)
      .map(({ player }) => player)
  }, [approvedPosition, view.players, view.sectors, visiblePlayerIds])
  const nearbyNpcs = mapView.npcs ?? []
  const interactionCell = sectorsById
    .get(npcInteractionPosition.sectorId)
    ?.cells.find(
      (cell) => cell.x === npcInteractionPosition.x && cell.y === npcInteractionPosition.y,
    )
  const quickTalk = nearbyNpcs.filter(inTalkReach)
  const quickAttack = nearby.filter(
    (player) =>
      inReach(player.position) &&
      canAttackNearby(player, interactionCell, sectorsById.get(player.position.sectorId)),
  )
  const quickChoices = [
    ...quickTalk.map((npc) => ({
      key: `talk:${npc.id}`,
      kind: 'talk' as const,
      id: npc.id,
      name: npc.name,
    })),
    ...nearby
      .filter((player) => player.entityKind !== 'ai' && inReach(player.position))
      .map((player) => ({
        key: `whisper:${player.characterId}`,
        kind: 'whisper' as const,
        id: player.characterId,
        name: player.name,
      })),
    ...quickAttack.map((player) => ({
      key: `attack:${player.characterId}`,
      kind: 'attack' as const,
      id: player.characterId,
      name: player.name,
    })),
  ]
  const mobileApproachTargets =
    shifterLayout && !quickChoices.length
      ? [
          ...nearbyNpcs.map((npc) => ({ ...npc, entity: 'npc' as const })),
          ...nearby.map((player) => ({
            ...player,
            id: player.characterId,
            entity: 'player' as const,
          })),
        ]
      : []
  // Only offer an automatic approach to a nearby, locally known target.
  const approachTarget = mobileApproachTargets
    .filter(({ position }) => position.sectorId === npcInteractionPosition.sectorId)
    .map((target) => ({
      target,
      distance:
        Math.abs(target.position.x - npcInteractionPosition.x) +
        Math.abs(target.position.y - npcInteractionPosition.y),
    }))
    .sort((a, b) => a.distance - b.distance)
    .find(({ distance }) => distance <= 6)?.target
  const quickIndex = Math.max(
    0,
    quickChoices.findIndex((choice) => choice.key === quickChoiceId),
  )
  const quickChoice =
    quickChoices.at(quickIndex) ??
    (approachTarget && {
      key: `approach:${approachTarget.entity}:${approachTarget.id}`,
      kind: 'approach' as const,
      id: approachTarget.id,
      name: approachTarget.name,
    })
  const cycleQuickChoice = (step: -1 | 1) => {
    const next = quickChoices[(quickIndex + step + quickChoices.length) % quickChoices.length]
    if (next) setQuickChoiceId(next.key)
  }
  const nearbyCount = nearby.length + nearbyNpcs.length
  const detailsLabel =
    mode === 'global'
      ? 'Locations'
      : tab === 'nearby'
        ? 'Nearby'
        : tab === 'places'
          ? 'Places'
          : 'Missions'
  const detailsResizeLabel = (detailsExpanded ? 'Minimize ' : 'Maximize ') + detailsLabel
  const destination = view.atlas?.find((cell) => cell.id === destinationId && cell.charted)
  const favoriteKey = 'aurevane.worldFavorite.' + view.characterId
  const readWorldFavorite = useCallback(() => {
    try {
      return localStorage.getItem(favoriteKey)
    } catch {
      return null
    }
  }, [favoriteKey])
  const favoriteSectorId = useSyncExternalStore(
    subscribeWorldFavorite,
    readWorldFavorite,
    noWorldFavorite,
  )
  const assignFavorite = (id: string | null) => {
    try {
      if (id) localStorage.setItem(favoriteKey, id)
      else localStorage.removeItem(favoriteKey)
      window.dispatchEvent(new Event(WORLD_FAVORITE_EVENT))
    } catch {}
  }
  const removeFavorite = ({ name }: { name: string }) => {
    if (!window.confirm(`Remove ${name} from your favorites?`)) return false
    assignFavorite(null)
    return true
  }
  const focusGlobalSector = (id: string | null) => {
    setConfirmDestinationId(null)
    setDestinationId(id)
    setGlobeFocus(id)
    if (id) centerGlobeOn(id)
  }
  const keyLocations = useMemo(
    () =>
      [
        ...worldKeyLocations(
          { atlas: view.atlas, anchors: view.anchors, geography: view.geography },
          favoriteSectorId,
        ).map((cell) => ({
          id: cell.id,
          name: cell.name,
          label: `${sectorLabel(cell)} · ${cell.name}`,
        })),
        {
          id: UNCHARTED_FERRY_CHART_ID,
          name: FERRY_TERMINAL_NAMES.uncharted,
          label: `Uncharted Lands · ${FERRY_TERMINAL_NAMES.uncharted}`,
        },
      ].sort((a, b) => a.name.localeCompare(b.name, 'en')),
    [view.atlas, view.anchors, view.geography, favoriteSectorId],
  )
  const typedNumber = readSectorNumber(sectorJump)
  const regionalChart = view.geography === 'isola-archipelago-v1' ? view.atlas : undefined
  const typedSectorId =
    typedNumber === null
      ? undefined
      : regionalChart
        ? regionalChart.find((sector) => sector.sectorNumber === typedNumber)?.id
        : mainlandSectorIdAtNumber(typedNumber)
  const typedSector =
    typedSectorId && view.atlas?.find((cell) => cell.charted && cell.id === typedSectorId)
  const typedSectorAvailable =
    Boolean(typedSector) &&
    !disabled &&
    Boolean(worldReachableTravelDestination(approvedPosition, typedSectorId!, regionalChart))
  const destinationArrival = destination
    ? worldReachableTravelDestination(approvedPosition, destination.id, regionalChart)
    : null
  const confirmDestination = view.atlas?.find(
    (cell) => cell.id === confirmDestinationId && cell.charted,
  )
  const canTravel =
    !disabled && destinationArrival !== null && !samePosition(approvedPosition, destinationArrival)
  const reviewingTravel = Boolean(destination && confirmDestination?.id === destination.id)
  function confirmTravel() {
    if (!canTravel || !destinationArrival || !reviewingTravel) return
    walk(destinationArrival)
    setConfirmDestinationId(null)
    setMode('local')
    setDetailsExpanded(false)
    setDestinationId(null)
    setDrawer(null)
  }
  useEffect(() => {
    if (!confirmDestinationId) return
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) setConfirmDestinationId(null)
    }
    document.addEventListener('keydown', cancel)
    return () => document.removeEventListener('keydown', cancel)
  }, [confirmDestinationId])

  const approach = useCallback(
    (position: WorldPosition) => {
      const instance = controller.current
      const current = instance?.view
      if (!current || current.movementBlocked || current.battleSessionId || instance.attackPending)
        return
      const now = performance.now()
      const from = motion.approvedPosition(now)
      const target = worldApproachRoute(current, from, position)
      if (!target) {
        setMessage('There is no known route into interaction range.')
        return
      }
      if (
        !target.route.length &&
        samePosition(motion.approvedPosition(now), target.destination) &&
        !instance.movementPending
      ) {
        if (current.route.length) send({ kind: 'stop' })
        else void instance.hydrate({ movement: true })
        return
      }
      send({ kind: 'walk', destination: target.destination }, target.route)
    },
    [motion, send],
  )
  const quickLabel =
    quickChoice?.kind === 'attack'
      ? 'Attack'
      : quickChoice?.kind === 'approach'
        ? 'Approach'
        : 'Talk'
  const quickAction =
    !disabled && quickChoice ? (
      <button
        type="button"
        data-world-quick-action="true"
        aria-label={`${quickLabel === 'Talk' ? 'Talk to' : quickLabel} ${quickChoice.name}`}
        aria-description={
          quickChoices.length > 1 ? 'Swipe or use the arrow keys to change target.' : undefined
        }
        onPointerDown={(event) => {
          if (shifterLayout || !event.isPrimary || event.button !== 0) return
          pressedQuickChoice.current = quickChoice.key
          quickGesture.current = {
            pointerId: event.pointerId,
            x: event.clientX,
            y: event.clientY,
          }
          if (quickChoices.length > 1) event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerCancel={() => {
          quickGesture.current = null
          pressedQuickChoice.current = null
        }}
        onPointerUp={(event) => {
          const start = quickGesture.current
          quickGesture.current = null
          if (start?.pointerId !== event.pointerId || quickChoices.length < 2) return
          const dx = event.clientX - start.x
          const dy = event.clientY - start.y
          if (Math.abs(dx) < 24 || Math.abs(dx) <= Math.abs(dy)) return
          pressedQuickChoice.current = null
          cycleQuickChoice(dx < 0 ? 1 : -1)
        }}
        onKeyDown={(event) => {
          if (quickChoices.length < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight'))
            return
          event.preventDefault()
          event.stopPropagation()
          cycleQuickChoice(event.key === 'ArrowRight' ? 1 : -1)
        }}
        onClick={(event) => {
          if (event.detail && pressedQuickChoice.current !== quickChoice.key) return
          pressedQuickChoice.current = null
          if (quickChoice.kind === 'talk')
            void openConversation(quickChoice.id, event.currentTarget)
          else if (quickChoice.kind === 'whisper') void startWhisper(quickChoice.id)
          else if (quickChoice.kind === 'attack') void attackNearby(quickChoice.id)
          else if (approachTarget) {
            const latest = controller.current?.view
            if (!latest) return
            const position =
              approachTarget.entity === 'npc'
                ? worldViewWithFerryman(latest, latest.position.sectorId).npcs?.find(
                    ({ id }) => id === approachTarget.id,
                  )?.position
                : latest.players.find(({ characterId }) => characterId === approachTarget.id)
                    ?.position
            if (position) approach(position)
          }
        }}
      >
        <InterfaceIcon
          name={
            quickChoice.kind === 'attack'
              ? 'nearby'
              : quickChoice.kind === 'approach'
                ? 'atlas'
                : 'tavern'
          }
        />
        <span>
          <strong>{quickLabel}</strong>
          <small>{quickChoice.name}</small>
        </span>
      </button>
    ) : null
  const quickCycle =
    !disabled && quickChoices.length > 1 ? (
      <button
        type="button"
        className={styles.quickCycle}
        aria-label="Next nearby interaction"
        onClick={() => cycleQuickChoice(1)}
      >
        <span aria-hidden="true">›</span>
        <small>
          {quickIndex + 1}/{quickChoices.length}
        </small>
      </button>
    ) : null
  const time = worldTimeLabel(view.environment.minuteOfDay)
  const dayPhase = worldDayPhase(view.environment.minuteOfDay)
  const weatherLabel = regionalWeatherLabel(view.environment.weather, local.regionId)
  const headerScenery = worldHeaderScenery(mode, local, approvedPosition.sectorId)
  const headerLight =
    dayPhase === 'Night' || dayPhase === 'Dusk'
      ? 'twilight'
      : weatherLabel.toLowerCase() === 'clear'
        ? 'day'
        : 'weather'
  const currentPositionFacts = (
    <p
      className={styles.currentCoordinates}
      data-world-coordinates
      aria-label="Current sector and coordinates"
    >
      <span className={styles.coordinateHeader}>
        <span>{positionLabel(currentSector, approvedPosition)}</span>
        <span className={styles.zoneStatus} data-world-zone={zone} role="status">
          {zone === 'safe' ? 'Safe Zone' : zone === 'pvp' ? 'PvP Zone' : 'Zone unavailable'}
        </span>
      </span>
    </p>
  )
  return (
    <section
      className={styles.workspace}
      data-world-workspace
      data-world-view={mode === 'local' ? 'sector' : 'globe'}
      data-world-drawer-layout={drawerLayout || undefined}
      data-world-mobile-size={canExpandWorld ? (expandedWorld ? 'expanded' : 'normal') : undefined}
      data-world-activity-overlay={expandedMobileActivity || undefined}
      data-av-surface="moonstone"
    >
      <header className={styles.header} inert={expandedMobileActivity} data-world-map-header>
        <span
          key={`${headerScenery.scene}:${headerScenery.place}`}
          className={styles.headerScenery}
          data-world-scene={headerScenery.scene}
          data-world-place={headerScenery.place}
          data-world-light={headerLight}
          data-world-day-phase={dayPhase.toLowerCase()}
          data-world-weather={view.environment.weather}
          aria-hidden="true"
        />
        <div className={styles.headerLocation}>
          <button
            ref={locationButton}
            className={styles.location}
            onPointerEnter={() => warmWorldGlobeArtwork(view.geography)}
            onFocus={() => warmWorldGlobeArtwork(view.geography)}
            title={mode === 'local' ? 'Open world atlas' : 'Return to local map'}
            aria-label={
              mode === 'local'
                ? `${localName} · Open world atlas`
                : `${WORLD_LAND_NAME} · Return to local map`
            }
            onClick={() => {
              setDrawer(null)
              setSettings(false)
              setConfirmDestinationId(null)
              setDetailsExpanded(false)
              setDesktopActivityExpanded(false)
              setGlobeFocus(null)
              setMode(mode === 'local' ? 'global' : 'local')
            }}
          >
            <span className={styles.locationIcon}>
              <InterfaceIcon name={mode === 'local' ? 'places' : 'atlas'} />
            </span>
            <span className={styles.locationCopy}>
              <strong className={styles.locationName}>
                {mode === 'local' ? localName : WORLD_LAND_NAME}
              </strong>
            </span>
            <span className={styles.mapSwitch} data-world-map-switch aria-hidden="true">
              <InterfaceIcon name={mode === 'local' ? 'atlas' : 'swap'} />
              <span>{mode === 'local' ? 'Atlas' : 'Local map'}</span>
            </span>
            <small className={styles.headerCoordinates} data-world-header-coordinates>
              {approvedPosition.sectorId.startsWith('ferry:')
                ? 'At sea'
                : sectorLabel(currentSector)}
            </small>
          </button>
        </div>
        {canExpandWorld && (
          <button
            type="button"
            className={styles.worldSizeToggle}
            aria-label={worldSizeLabel}
            title={worldSizeLabel}
            aria-controls="world-map-content"
            aria-expanded={expandedWorld}
            onClick={() => setWorldExpanded((current) => !current)}
          >
            <InterfaceIcon name={expandedWorld ? 'minimize' : 'maximize'} />
          </button>
        )}
        {mode === 'global' && drawerLayout ? (
          <div role="tablist" aria-label="Atlas details">
            <button
              id="atlas-tab"
              type="button"
              role="tab"
              className={styles.headerControl}
              aria-label="Locations"
              title="Atlas locations"
              aria-selected={drawer === 'details'}
              aria-controls="world-panel"
              onClick={() => setDrawer((current) => (current === 'details' ? null : 'details'))}
            >
              <InterfaceIcon name="places" />
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className={styles.headerControl}
          aria-label="Map settings"
          title="Map settings"
          aria-expanded={settings}
          aria-controls="world-settings"
          data-world-map-actions
          onClick={() => setSettings((open) => !open)}
        >
          <InterfaceIcon name="settings" />
        </button>
        <div className={styles.environment} data-world-environment>
          <span>
            <InterfaceIcon name="clock" />
            {time}
            {view.environment.dayLengthMs === WORLD_DAY_REAL_MS ? ' UTC' : ' World'}
          </span>
          {mode === 'local' ? (
            <span>
              <InterfaceIcon name="weather" /> {weatherLabel}
            </span>
          ) : null}
          <small className={styles.dayPhase} data-world-day-phase>
            {dayPhase}
          </small>
        </div>
      </header>
      <div
        className={styles.body}
        data-world-drawer={drawer ?? undefined}
        data-world-details-expanded={detailsExpanded || undefined}
      >
        <div className={styles.detailsRail} hidden={expandedActivity}>
          {mode === 'local' ? (
            <div
              className={styles.tabs}
              role="tablist"
              aria-label="World details"
              data-world-map-actions
            >
              <button
                id="nearby-tab"
                role="tab"
                aria-selected={tab === 'nearby' && (!drawerLayout || drawer === 'details')}
                aria-controls="nearby-content"
                onClick={() => selectDetails('nearby')}
              >
                <span className={styles.tabIcon}>
                  <InterfaceIcon name="nearby" />
                </span>
                <span>Nearby</span>
                <i aria-label={`${nearbyCount} visible characters`}>{nearbyCount}</i>
              </button>
              <button
                id="places-tab"
                role="tab"
                aria-selected={tab === 'places' && (!drawerLayout || drawer === 'details')}
                aria-controls="places-content"
                onClick={() => selectDetails('places')}
              >
                <span className={styles.tabIcon}>
                  <InterfaceIcon name="places" />
                </span>
                <span>Places</span>
              </button>
              <button
                id="missions-tab"
                className={styles.missionTab}
                role="tab"
                aria-selected={tab === 'missions' && (!drawerLayout || drawer === 'details')}
                aria-controls="missions-content"
                onClick={() => selectDetails('missions')}
              >
                <span className={styles.tabIcon}>
                  <InterfaceIcon name="missions" />
                </span>
                <span>Missions</span>
                {view.objectives.filter((o) => !o.completed).length ? (
                  <i>{view.objectives.filter((o) => !o.completed).length}</i>
                ) : null}
              </button>
              <button
                id="activity-tab"
                role="tab"
                className={styles.mobileChatTab}
                aria-selected={activityDrawer}
                aria-controls="world-chat"
                onClick={() => {
                  if (!activityDrawer) setWhisper(null)
                  setOpenedChat(true)
                  setDrawer(activityDrawer ? null : 'activity')
                }}
              >
                <span className={styles.tabIcon}>
                  <InterfaceIcon name="activity" />
                </span>
                <span>Activity</span>
                {chatUnread > 0 ? (
                  <i className={styles.chatUnread} aria-label={`${chatUnread} unread messages`}>
                    {chatUnread > 99 ? '99+' : chatUnread}
                  </i>
                ) : null}
              </button>
            </div>
          ) : null}
          <aside
            id="world-panel"
            className={`${styles.sidebar} ${drawer === 'details' ? styles.open : ''} ${conversation ? dialogueStyles.mapObstruction : ''}`}
            aria-label="World details"
          >
            <div className={styles.conditions}>
              {mode === 'local' ? (
                <span aria-label="World conditions">
                  {time} · {dayPhase} · {weatherLabel}
                  {view.environment.frozen ? ' · Frozen' : ''}
                </span>
              ) : (
                <h2>World Atlas</h2>
              )}
              <button
                type="button"
                className={styles.detailsResize}
                aria-label={detailsResizeLabel}
                title={detailsResizeLabel}
                aria-controls="world-panel-content"
                aria-expanded={detailsExpanded}
                onClick={() => setDetailsExpanded(!detailsExpanded)}
              >
                <InterfaceIcon name={detailsExpanded ? 'minimize' : 'maximize'} />
              </button>
            </div>
            <div className={styles.panelScroll} id="world-panel-content">
              {mode === 'global' ? (
                <>
                  <section className={styles.atlasTools} aria-label="World Atlas controls">
                    <WorldKeyLocationPicker
                      locations={keyLocations}
                      selected={destinationId}
                      favorite={favoriteSectorId}
                      onSelect={focusGlobalSector}
                      onRemoveFavorite={removeFavorite}
                    />
                    <form
                      onSubmit={(event) => {
                        event.preventDefault()
                        if (!typedSector || !typedSectorAvailable) {
                          setMessage('That sector is unavailable for walking travel.')
                          return
                        }
                        setMessage('')
                        focusGlobalSector(typedSector.id)
                      }}
                    >
                      <input
                        type="text"
                        inputMode="numeric"
                        aria-label="Sector number"
                        placeholder="Sector number"
                        title={
                          sectorJump
                            ? typedSectorAvailable
                              ? 'Available for walking travel'
                              : 'Unavailable for walking travel'
                            : 'Enter a sector number and press Enter'
                        }
                        aria-invalid={sectorJump.length > 0 && !typedSectorAvailable}
                        data-sector-valid={sectorJump.length ? typedSectorAvailable : undefined}
                        value={sectorJump}
                        onChange={(event) => setSectorJump(event.target.value)}
                      />
                    </form>
                  </section>
                  <section
                    className={styles.position}
                    data-world-position
                    aria-label="Your position"
                  >
                    <div>
                      <h2>{localName}</h2>
                      {currentPositionFacts}
                    </div>
                    <button
                      type="button"
                      className={styles.positionFocus}
                      aria-label="Center on your position"
                      title="Center on your position"
                      onClick={() => centerGlobeOn(view.position.sectorId)}
                    >
                      <span aria-hidden="true">◉</span>
                    </button>
                  </section>
                </>
              ) : null}
              {mode === 'local' && tab === 'missions' ? (
                <div id="missions-content" role="tabpanel" aria-labelledby="missions-tab">
                  <WorldMissions
                    view={view}
                    disabled={disabled}
                    send={send}
                    stopMoving={stopMoving}
                    openConversation={(topic, opener) =>
                      void openConversation(dialogueSpeakerId(topic), opener, topic.id)
                    }
                  />
                </div>
              ) : mode === 'local' && tab === 'places' ? (
                <div
                  id="places-content"
                  role="tabpanel"
                  aria-labelledby="places-tab"
                  className={styles.landmarks}
                >
                  <h2>Places nearby</h2>
                  {view.sectors
                    .flatMap((sector) =>
                      sector.landmarks
                        .filter((p) => p.kind !== 'frontier' && !sector.id.startsWith('ferry:'))
                        .map((p) => ({ p, sector })),
                    )
                    .sort((a, b) => {
                      const here = mapPoint(view.position, view.sectors),
                        aa = mapPoint({ ...a.p, sectorId: a.sector.id }, view.sectors),
                        bb = mapPoint({ ...b.p, sectorId: b.sector.id }, view.sectors)
                      return (
                        Math.hypot(aa.x - here.x, aa.y - here.y) -
                        Math.hypot(bb.x - here.x, bb.y - here.y)
                      )
                    })
                    .map(({ p, sector }) => (
                      <button
                        key={p.id}
                        disabled={disabled}
                        onClick={() => walk({ sectorId: sector.id, x: p.x, y: p.y })}
                      >
                        <WorldPlacePortrait place={p} />
                        <div>
                          {p.name}
                          <small>{sector.name}</small>
                        </div>
                        <InterfaceIcon name="open" />
                      </button>
                    ))}
                </div>
              ) : (
                <div
                  id="nearby-content"
                  role={mode === 'local' ? 'tabpanel' : 'region'}
                  aria-labelledby={mode === 'local' ? 'nearby-tab' : undefined}
                  aria-label={mode === 'global' ? 'World overview' : undefined}
                >
                  {mode === 'local' ? (
                    <section className={styles.characters}>
                      {nearbyNpcs.length === 0 && nearby.length === 0 ? (
                        <p className={styles.emptyPeople}>No characters nearby.</p>
                      ) : null}
                      {nearbyNpcs.map((npc) => {
                        const target = npc.position
                        const ready = inTalkReach(npc)
                        return (
                          <WorldNearbyNpc
                            key={npc.id}
                            npc={npc}
                            disabled={disabled}
                            onTalk={
                              ready ? (opener) => void openConversation(npc.id, opener) : undefined
                            }
                            onApproach={() => approach(target)}
                          />
                        )
                      })}
                      {nearby.length
                        ? nearby.map((player) => {
                            return (
                              <WorldNearbyPlayer
                                key={player.characterId}
                                player={{
                                  ...player,
                                  attackEligible: canAttackNearby(
                                    player,
                                    interactionCell,
                                    sectorsById.get(player.position.sectorId),
                                  ),
                                }}
                                ownerPosition={npcInteractionPosition}
                                disabled={disabled}
                                attacking={
                                  active?.kind === 'attack' &&
                                  active.targetId === player.characterId
                                }
                                selected={selectedPlayer === player.characterId}
                                onApproach={() => approach(player.position)}
                                onAttack={() => void attackNearby(player.characterId)}
                                onTalk={() => void startWhisper(player.characterId)}
                              />
                            )
                          })
                        : null}
                    </section>
                  ) : null}
                </div>
              )}
            </div>
            {mode === 'local' ? (
              <div className={styles.panelFoot} data-world-panel-foot>
                {currentPositionFacts}
              </div>
            ) : null}
          </aside>
        </div>
        <div className={styles.stageArea} id="world-map-content" inert={expandedMobileActivity}>
          {mode === 'local' ? (
            <WorldMap
              view={mapView}
              motion={motion}
              portrait={character.portrait}
              characterName={character.name}
              animate={animate && !settings}
              showLocationLabels={showLocationLabels}
              quality="high"
              paused={expandedMobileActivity}
              zoom={zoom}
              zoomLocked={zoomLocked}
              onZoom={setZoom}
              onVisiblePlayers={setVisiblePlayerIds}
              onWalk={walk}
              shifterRef={shifterRef}
              onHeldMovementChange={(held) => {
                keyboardHeld.current = held
              }}
              onStop={stopMoving}
              onFerryman={(opener) => {
                if (ferrymanInReach) void openConversation(FERRY_CONVERSATION_ID, opener)
              }}
              onPlayer={(id) => {
                setSelectedPlayer(id)
                setTab('nearby')
                setDrawer('details')
              }}
            />
          ) : (
            <Suspense
              fallback={
                <div className={styles.atlasLoading} role="status">
                  Opening world atlas…
                </div>
              }
            >
              <WorldGlobe
                view={{ ...view, position: approvedPosition }}
                showLocationLabels={showLocationLabels}
                zoom={globeZoom}
                zoomLocked={zoomLocked}
                onZoom={setGlobeZoom}
                selected={destinationId}
                initialFocus={globeFocus}
                selectedArrival={destinationArrival ?? undefined}
                onSelect={(id) => {
                  setConfirmDestinationId(null)
                  setDestinationId(id)
                }}
              />
            </Suspense>
          )}
          {ferry ? (
            <WorldFerryStation
              ferry={ferry}
              showPort={mode === 'local'}
              serverNow={view.serverNow}
              disabled={Boolean(
                active || !ferrymanInReach || (!ferry.passage && view.movementBlocked),
              )}
              onTalk={(event) => {
                if (ferryman) void openConversation(FERRY_CONVERSATION_ID, event.currentTarget)
              }}
            />
          ) : null}
          {mode === 'global' ? (
            <div
              className={styles.atlasDock}
              role="group"
              aria-label="World map controls"
              data-world-map-actions
              data-world-panel-foot
            >
              {destination ? (
                <WorldDestinationCard
                  destination={destination}
                  arrival={destinationArrival ?? undefined}
                  favorite={favoriteSectorId === destination.id}
                  onToggleFavorite={() => {
                    if (favoriteSectorId === destination.id) removeFavorite(destination)
                    else assignFavorite(destination.id)
                  }}
                  onClear={() => focusGlobalSector(null)}
                />
              ) : null}
              <WorldAtlasTravelActions
                destination={destination}
                disabled={!canTravel}
                reviewing={reviewingTravel}
                replacesRoute={view.route.length > 0}
                onReview={() => setConfirmDestinationId(destination?.id ?? null)}
                onConfirm={confirmTravel}
                onCancel={() => setConfirmDestinationId(null)}
              />
            </div>
          ) : null}
          <div className={styles.stageNotices} data-world-map-actions>
            {currentMessage ? (
              <div className={styles.errorNotice} role="alert">
                <span>{currentMessage}</span>
                {message ? (
                  <button type="button" aria-label="Dismiss message" onClick={() => setMessage('')}>
                    ×
                  </button>
                ) : null}
              </div>
            ) : null}
            {mode === 'local' &&
            !drawer &&
            !conversation &&
            !settings &&
            !shifterLayout &&
            quickAction ? (
              <div className={styles.quickInteract} role="group" aria-label="Nearby interactions">
                {quickAction}
                {quickCycle}
              </div>
            ) : null}
          </div>
          {mode === 'local' && !drawer && !conversation && !settings && shifterLayout && (
            <WorldShifter
              disabled={disabled}
              onDirection={shift}
              action={quickAction}
              cycle={quickCycle}
            />
          )}
        </div>
        <section
          id="world-chat"
          className={styles.chatHost}
          data-world-chat
          data-world-chat-expanded={expandedActivity || undefined}
          role={drawerLayout && !expandedActivity ? 'tabpanel' : 'region'}
          aria-labelledby={drawerLayout && !expandedActivity ? 'activity-tab' : undefined}
          aria-label={drawerLayout && !expandedActivity ? undefined : 'World activity'}
          hidden={!activityVisible}
        >
          {(!drawerLayout || openedChat) && (
            <Suspense
              fallback={
                <p className={styles.chatLoading} role="status">
                  Opening activity…
                </p>
              }
            >
              <ChatPanel
                key={whisper?.characterId ?? 'world-tavern'}
                selfName={character.name}
                initialWhisper={whisper ?? undefined}
                active={activityVisible}
                sharedInbox={chatInbox}
                refreshSharedInbox={refreshChatInbox}
                sizeControl={{
                  label: 'Activity',
                  expanded: expandedActivity,
                  controls: 'world-chat',
                  onToggle: () => {
                    if (drawerLayout)
                      setDrawer((current) =>
                        current === 'activity-expanded' ? 'activity' : 'activity-expanded',
                      )
                    else setDesktopActivityExpanded((current) => !current)
                  },
                }}
                docked
              />
            </Suspense>
          )}
        </section>
      </div>
      {conversation ? (
        <WorldDialogue
          initialTopic={conversation.topic}
          showHistory={false}
          opener={conversation.opener}
          topics={
            isFerryConversation
              ? ferryman
                ? [ferryman]
                : []
              : view.interactions.filter(
                  (topic) => dialogueSpeakerId(topic) === dialogueSpeakerId(conversation.topic),
                )
          }
          objectives={view.objectives}
          interruption={
            view.battleSessionId
              ? 'Battle started. Your conversation ended.'
              : isFerryConversation
                ? ferryman
                  ? null
                  : 'The Ferryman is no longer within reach.'
                : view.movementBlocked ||
                  (view.route.length ? 'Travel interrupted the conversation.' : null)
          }
          error={message}
          busy={active?.kind === 'interact' || ferryBusy}
          onReply={replyToConversation}
          onNarrativeReply={replyToNarrative}
          extraResponses={
            isFerryConversation && ferry ? (
              <FerryDialogueAction
                ferry={ferry}
                serverNow={view.serverNow}
                busy={Boolean(ferryBusy || view.battleSessionId)}
                onCommand={send}
              />
            ) : undefined
          }
          onClose={() => {
            setConversation(null)
            setMessage('')
          }}
        />
      ) : null}
      {settings ? (
        <>
          <button
            className={styles.settingsBackdrop}
            aria-label="Close map settings"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setSettings(false)}
            onWheel={(event) => event.stopPropagation()}
          />
          <div
            id="world-settings"
            className={styles.settings}
            role="dialog"
            aria-label="Map settings"
            onKeyDown={(event) => {
              if (event.key === 'Escape') setSettings(false)
            }}
          >
            <h3>Map settings</h3>
            <label className={styles.zoomSetting}>
              Zoom
              <input
                autoFocus
                aria-label="Zoom level"
                type="range"
                min={0}
                max={100}
                step="1"
                value={zoomPercent}
                aria-valuetext={`${zoomPercent}%`}
                onChange={(event) =>
                  changeZoom(worldZoomFromPercent(Number(event.target.value), maxZoom))
                }
              />
              <output>{zoomPercent}%</output>
            </label>
            <div className={styles.zoomButtons}>
              <button
                aria-pressed={zoomLocked}
                onClick={() => {
                  fallbackZoomLock = !zoomLocked
                  try {
                    localStorage.setItem('aurevane.zoomLock', !zoomLocked ? 'on' : 'off')
                    fallbackZoomLock = null
                  } catch {}
                  window.dispatchEvent(new Event('aurevane-zoom-lock'))
                }}
              >
                Zoom lock {zoomLocked ? 'On' : 'Off'}
              </button>
            </div>
            <label>
              <input
                type="checkbox"
                checked={showLocationLabels}
                onChange={(event) => setShowLocationLabels(event.target.checked)}
              />{' '}
              Map location labels
            </label>
            <label>
              <input
                type="checkbox"
                checked={animate}
                onChange={(event) => setAnimate(event.target.checked)}
              />{' '}
              Ambient animation
            </label>
            <p>Reduced motion follows your device preference.</p>
            <button onClick={() => setSettings(false)}>Done</button>
          </div>
        </>
      ) : null}
    </section>
  )
}
