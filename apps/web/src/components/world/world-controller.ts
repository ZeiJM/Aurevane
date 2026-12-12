import { mergeWorldAttackReceipt, type WorldAttackReceipt } from '@/world/attack-receipt'
import { STEP_MS } from '@/world/catalog'
import { retainWorldSceneReferences } from '@/world/presence'
import { mergeWorldMovement, type WorldMovementReceipt } from '@/world/movement-receipt'
import { samePosition } from '@/world/travel'
import type { WorldIntent, WorldView } from '@/world/types'

export class WorldConflict extends Error {}
export class WorldTemporaryUnavailable extends Error {}
class WorldRequestTimeout extends Error {}
type Receipt = { applied: boolean; view?: WorldView }
type Job = {
  intent: WorldIntent
  sequence: number
  resolve: (receipt: Receipt) => void
  promise: Promise<Receipt>
  interrupted?: boolean
  keyboardContinuation?: boolean
  backgroundTick?: boolean
}
const movement = (intent: WorldIntent) => ['walk', 'autopath', 'stop'].includes(intent.kind)
const keyboardWalk = (intent: WorldIntent): intent is Extract<WorldIntent, { kind: 'walk' }> =>
  intent.kind === 'walk' && intent.direction !== undefined
const WORLD_KEYBOARD_TIMEOUT_MS = 2500
const WORLD_BACKGROUND_TICK_TIMEOUT_MS = 1500
const WORLD_REQUEST_TIMEOUT_MS = 5000
const WORLD_READ_TIMEOUT_MS = 12000
const WORLD_ACTION_TIMEOUT_MS = 15000
const isTransient = (error: unknown) =>
  error instanceof WorldRequestTimeout ||
  error instanceof WorldTemporaryUnavailable ||
  error instanceof TypeError

async function requestWithDeadline<T>(
  request: (signal: AbortSignal) => Promise<T>,
  cancellation?: AbortSignal,
  timeout = WORLD_REQUEST_TIMEOUT_MS,
): Promise<T> {
  const deadline = new AbortController()
  const timer = setTimeout(
    () => deadline.abort(new WorldRequestTimeout('The world connection timed out.')),
    timeout,
  )
  const signal = cancellation ? AbortSignal.any([cancellation, deadline.signal]) : deadline.signal
  try {
    return await request(signal)
  } finally {
    clearTimeout(timer)
  }
}

/** One authority channel. New movement replaces queued movement, never an action. */
export class WorldController {
  private queue: Job[] = []
  private running = false
  private disposed = false
  private sequence = 0
  private latestMovement = 0
  private currentJob: Job | null = null
  private idleRead: AbortController | null = null
  private sceneRead: AbortController | null = null
  private pendingViewport = false
  private pendingMovementScene = false
  private lastSceneAt = -Infinity
  private lastSceneSector: string | null = null
  private reconnectPending = false
  private connectionDegraded = false
  private offline = false
  constructor(
    public view: WorldView,
    private transport: {
      command: (
        intent: WorldIntent,
        view: WorldView,
        signal: AbortSignal,
        commandId: string,
      ) => Promise<WorldView | WorldAttackReceipt | WorldMovementReceipt>
      refresh: (signal?: AbortSignal, fullScene?: boolean) => Promise<WorldView>
      accept: (view: WorldView, reconcile: boolean) => void
      confirmMovement?: (view: WorldView) => void
      presentation?: (view: WorldView) => void
      sceneCovered?: (view: WorldView) => boolean
      error: (message: string) => void
      connection?: (degraded: boolean) => void
      busy: (intent: WorldIntent | null) => void
    },
  ) {}
  get attackPending() {
    return [this.currentJob, ...this.queue].some((job) => job?.intent.kind === 'attack')
  }
  get movementPending() {
    return [this.currentJob, ...this.queue].some((job) => job && movement(job.intent))
  }
  pendingMovementReceipt() {
    return (
      this.queue.findLast((job) => movement(job.intent)) ??
      (this.currentJob && movement(this.currentJob.intent) ? this.currentJob : null)
    )?.promise
  }
  reconnect() {
    if (this.disposed) return
    this.offline = false
    this.reconnectPending = true
    this.cancelIdleRead()
    void this.drain()
  }
  disconnect() {
    if (this.disposed || this.offline) return
    this.offline = true
    this.reconnectPending = false
    this.cancelIdleRead()
    if (this.currentJob && keyboardWalk(this.currentJob.intent)) this.currentJob.interrupted = true
    this.queue = this.queue.filter((job) => {
      if (!keyboardWalk(job.intent)) return true
      job.resolve({ applied: false })
      return false
    })
    this.setConnectionDegraded(true)
  }
  private setConnectionDegraded(degraded: boolean) {
    degraded ||= this.offline
    if (this.disposed || this.connectionDegraded === degraded) return
    this.connectionDegraded = degraded
    this.transport.connection?.(degraded)
  }
  settleArrival() {
    if (this.currentJob?.intent.kind === 'tick') return this.currentJob.promise
    this.cancelIdleRead()
    return this.send({ kind: 'tick' })
  }
  private cancelIdleRead() {
    const read = this.idleRead
    if (!read) return
    this.idleRead = null
    this.running = false
    read.abort()
  }
  get pending() {
    return this.running || this.queue.length > 0
  }
  /** A peer-only read cannot replace owned authority or reset its visual clock. */
  acceptPlayers(source: WorldView, players: WorldView['players']) {
    if (
      this.disposed ||
      source.characterId !== this.view.characterId ||
      source.version > this.view.version ||
      source.sectors !== this.view.sectors ||
      source.atlas !== this.view.atlas
    )
      return false
    const moved =
      source.position?.sectorId !== this.view.position?.sectorId ||
      source.position?.x !== this.view.position?.x ||
      source.position?.y !== this.view.position?.y
    this.view = {
      ...this.view,
      players: moved ? players.map((player) => ({ ...player, attackable: false })) : players,
    }
    return true
  }
  send(
    intent: WorldIntent,
    options: Pick<Job, 'keyboardContinuation' | 'backgroundTick'> = {},
  ): Promise<Receipt> {
    if (this.disposed || this.view.battleSessionId || (intent.kind === 'tick' && this.pending))
      return Promise.resolve({ applied: false })
    if (keyboardWalk(intent)) {
      if (this.offline) return Promise.resolve({ applied: false })
      const latest = this.queue.at(-1) ?? this.currentJob
      if (
        latest &&
        !latest.interrupted &&
        keyboardWalk(latest.intent) &&
        latest.intent.direction === intent.direction &&
        latest.intent.finishLanding === intent.finishLanding &&
        samePosition(latest.intent.destination, intent.destination)
      )
        return latest.promise
    }
    if (!movement(intent) && intent.kind !== 'tick') {
      const duplicate = [this.currentJob, ...this.queue].find(
        (job) => job && JSON.stringify(job.intent) === JSON.stringify(intent),
      )
      if (duplicate) return duplicate.promise
    }
    if (intent.kind !== 'tick') this.cancelIdleRead()
    if (intent.kind === 'attack') {
      // A new encounter intent supersedes unsent walking, but never a write
      // already in flight, an explicit Stop, or another action.
      this.queue = this.queue.filter((job) => {
        if (!['walk', 'autopath'].includes(job.intent.kind)) return true
        job.resolve({ applied: false })
        return false
      })
    }
    const sequence = ++this.sequence
    if (movement(intent)) {
      this.latestMovement = sequence
      this.queue = this.queue.filter((job) => {
        if (!movement(job.intent)) return true
        job.resolve({ applied: false })
        return false
      })
    }
    let resolve!: (receipt: Receipt) => void
    const promise = new Promise<Receipt>((accept) => {
      resolve = accept
    })
    this.queue.push({ intent, sequence, resolve, promise, ...options })
    if (intent.kind !== 'tick') {
      const action = [this.currentJob, ...this.queue].find(
        (job) => job && !movement(job.intent) && job.intent.kind !== 'tick',
      )
      this.transport.busy(action?.intent ?? intent)
    }
    void this.drain()
    return promise
  }
  private accept(view: WorldView, reconcile: boolean) {
    if (this.disposed || view.version < this.view.version) return
    this.setConnectionDegraded(false)
    this.view = view
    this.transport.accept(
      view,
      (reconcile && !this.attackPending) || Boolean(view.movementBlocked || view.battleSessionId),
    )
    if (view.battleSessionId) {
      for (const job of this.queue) job.resolve({ applied: false })
      this.queue = []
    }
    // Replan well before the 256-step persistence window ends. All steps still
    // use the normal command channel/deadline; newer clicks and actions win.
    if (
      view.routeDestination &&
      view.route.length > 0 &&
      view.route.length <= 128 &&
      !view.movementBlocked &&
      !view.battleSessionId &&
      (!this.currentJob || this.currentJob.intent.kind === 'tick') &&
      this.queue.length === 0
    ) {
      void this.send(
        view.routeObjectiveId
          ? { kind: 'autopath', objectiveId: view.routeObjectiveId }
          : { kind: 'walk', destination: view.routeDestination },
      )
    }
  }
  /** Scene presentation never occupies or aborts the authority command queue. */
  async hydrate(options: { movement?: boolean; viewport?: boolean } = {}) {
    if (this.disposed || !this.transport.presentation) return
    if (this.sceneRead) {
      if (options.viewport) this.pendingViewport = true
      if (options.movement) this.pendingMovementScene = true
      return
    }
    if (options.viewport && !options.movement && this.transport.sceneCovered?.(this.view) === true)
      return
    // Ordinary movement already carries owned authority and peers have a
    // separate live channel. Avoid repeatedly downloading/indexing the full
    // atlas while this approved public route is still supplied. Explicit reads,
    // crossings, private discovery, missing terrain and arrival bypass pacing.
    if (
      options.movement &&
      this.view.route.length &&
      this.lastSceneSector === this.view.position.sectorId &&
      Date.now() - this.lastSceneAt < 750 &&
      this.view.sectors.find((sector) => sector.id === this.view.position.sectorId)?.charted &&
      this.transport.sceneCovered?.(this.view) === true &&
      this.view.route
        .slice(0, 8)
        .every((step) =>
          this.view.sectors
            .find((sector) => sector.id === step.position.sectorId)
            ?.cells.some(
              (cell) => cell.x === step.position.x && cell.y === step.position.y && cell.walkable,
            ),
        )
    )
      return
    const read = new AbortController(),
      source = this.view
    this.sceneRead = read
    try {
      const incoming = await requestWithDeadline(
        (signal) => this.transport.refresh(signal, true),
        read.signal,
      )
      if (
        this.disposed ||
        read.signal.aborted ||
        incoming.characterId !== this.view.characterId ||
        incoming.characterId !== source.characterId
      )
        return
      const newerBlocking =
        incoming.version === this.view.version &&
        incoming.serverNow >= this.view.serverNow &&
        (incoming.movementBlocked !== this.view.movementBlocked ||
          incoming.battleSessionId !== this.view.battleSessionId)
      if (incoming.version > this.view.version || newerBlocking) {
        const pendingMovement = [this.currentJob, ...this.queue].some(
          (job) => job && movement(job.intent),
        )
        this.accept(
          incoming,
          Boolean(incoming.movementBlocked || incoming.battleSessionId) || !pendingMovement,
        )
        return
      }
      const position = this.view.position
      if (
        !incoming.sectors.some(
          (sector) =>
            sector.id === position.sectorId &&
            sector.cells.some((cell) => cell.x === position.x && cell.y === position.y),
        )
      )
        return
      if (incoming.version < this.view.version) {
        const previous = new Map(this.view.sectors.map((sector) => [sector.id, sector]))
        const supplied = new Map(incoming.sectors.map((sector) => [sector.id, sector]))
        const walkable = (scene: typeof previous, point: WorldView['position']) =>
          scene
            .get(point.sectorId)
            ?.cells.some((cell) => cell.x === point.x && cell.y === point.y && cell.walkable)
        let from = this.view.position
        for (const step of this.view.route) {
          // Only the contiguous supplied prefix can currently animate. A known
          // far-future tile beyond a gap must not reject nearer scene ground.
          if (!walkable(previous, from) || !walkable(previous, step.position)) break
          if (walkable(previous, step.position) && !walkable(supplied, step.position)) return
          const oldSector = previous.get(from.sectorId),
            newSector = supplied.get(from.sectorId)
          const road = oldSector?.exits.find(
            (exit) =>
              exit.from.x === from.x &&
              exit.from.y === from.y &&
              exit.to.sectorId === step.position.sectorId &&
              exit.to.x === step.position.x &&
              exit.to.y === step.position.y &&
              exit.durationMs === step.durationMs,
          )
          if (
            road &&
            !newSector?.exits.some(
              (exit) =>
                exit.from.sectorId === road.from.sectorId &&
                exit.from.x === road.from.x &&
                exit.from.y === road.from.y &&
                exit.to.sectorId === road.to.sectorId &&
                exit.to.x === road.to.x &&
                exit.to.y === road.to.y &&
                exit.durationMs === road.durationMs,
            )
          )
            return
          if (
            from.sectorId === step.position.sectorId &&
            walkable(previous, from) &&
            walkable(previous, step.position) &&
            (oldSector?.stepMs ?? STEP_MS) !== (newSector?.stepMs ?? STEP_MS)
          )
            return
          from = step.position
        }
      }
      // Route cells alone do not cover the surrounding camera. This includes
      // resize races where owned authority is unchanged but a later scene has
      // already supplied the larger viewport.
      const staleScene =
        incoming.version < this.view.version ||
        (incoming.version === this.view.version && incoming.serverNow < this.view.serverNow)
      if (
        staleScene &&
        this.transport.sceneCovered?.(this.view) === true &&
        this.transport.sceneCovered({
          ...this.view,
          sectors: incoming.sectors,
          scenery: incoming.scenery,
          unchartedTerrain: incoming.unchartedTerrain,
          atlas: incoming.atlas,
        }) === false
      )
        return
      const sameVersion = incoming.version === this.view.version
      const peers = new Map(this.view.players.map((player) => [player.characterId, player]))
      const known = (position: WorldView['position']) =>
        incoming.sectors.some(
          (sector) =>
            sector.id === position.sectorId &&
            sector.cells.some((cell) => cell.x === position.x && cell.y === position.y),
        )
      const players = incoming.players.map((player) => {
        const previous = peers.get(player.characterId),
          old = previous?.movement,
          next = player.movement
        const older =
          old &&
          next &&
          (next.version < old.version ||
            (next.version === old.version && next.serverNow < old.serverNow))
        if (
          older &&
          previous &&
          known(previous.position) &&
          old.route.every((step) => known(step.position))
        )
          return sameVersion || !previous.attackable ? previous : { ...previous, attackable: false }
        return { ...player, attackable: sameVersion && player.attackable }
      })
      this.view = retainWorldSceneReferences(this.view, {
        ...this.view,
        sectors: incoming.sectors,
        scenery: incoming.scenery,
        unchartedTerrain: incoming.unchartedTerrain,
        geography: incoming.geography,
        isolaFerryLanes: incoming.isolaFerryLanes,
        publicGrandDiscoveries: incoming.publicGrandDiscoveries,
        atlas: incoming.atlas,
        atlasToken: incoming.atlasToken,
        players,
        environment: incoming.environment,
        ...(sameVersion
          ? {
              ...(incoming.serverNow >= this.view.serverNow ? { ferry: incoming.ferry } : {}),
              npcs: incoming.npcs,
              objectives: incoming.objectives,
              interactions: incoming.interactions,
              anchors: incoming.anchors,
              archive: incoming.archive,
              archiveFragmentSets: incoming.archiveFragmentSets,
              livePresence: incoming.livePresence,
            }
          : {}),
      })
      this.lastSceneAt = Date.now()
      this.lastSceneSector = incoming.position.sectorId
      this.transport.presentation(this.view)
    } catch {
      // Approved movement remains usable; the regular schedule retries presentation.
    } finally {
      if (this.sceneRead === read) this.sceneRead = null
      if (this.pendingViewport || this.pendingMovementScene) {
        const viewport = this.pendingViewport,
          movement = this.pendingMovementScene
        this.pendingViewport = false
        this.pendingMovementScene = false
        void this.hydrate({ viewport, movement })
      }
    }
  }
  async refresh(resumeMovement = false, { quietTimeout = false } = {}) {
    if (this.disposed || this.offline) return
    if (resumeMovement) this.cancelIdleRead()
    if (this.pending || this.disposed) return
    if (
      resumeMovement &&
      this.view.route.length &&
      !this.view.movementBlocked &&
      !this.view.battleSessionId
    ) {
      // A read alone retains the old saved tile while its approved route is due.
      // Settle through the serialized command channel before loading presentation.
      const receipt = await this.send({ kind: 'tick' })
      if (receipt.applied) await this.hydrate()
      return
    }
    const read = new AbortController()
    this.idleRead = read
    this.running = true
    try {
      const view = await requestWithDeadline(
        (signal) => this.transport.refresh(signal),
        read.signal,
        WORLD_READ_TIMEOUT_MS,
      )
      if (this.idleRead === read && !read.signal.aborted) this.accept(view, true)
    } catch (error) {
      if (this.disposed || this.idleRead !== read || read.signal.aborted) return
      const transient = isTransient(error)
      if (transient) this.setConnectionDegraded(true)
      if (!transient || (!quietTimeout && !this.transport.connection))
        this.transport.error(
          error instanceof Error ? error.message : 'The world could not be refreshed.',
        )
    } finally {
      if (this.idleRead === read) {
        this.idleRead = null
        this.running = false
        this.currentJob = null
        void this.drain()
      }
    }
  }
  private async drain() {
    if (this.running || this.disposed) return
    const job = this.queue.shift()
    if (!job) {
      this.transport.busy(null)
      if (this.reconnectPending) {
        this.reconnectPending = false
        void this.refresh(true, { quietTimeout: true })
      }
      return
    }
    this.running = true
    this.currentJob = job
    this.transport.busy(job.intent)
    // Keyboard goals expire quickly because the player may already be holding
    // a different heading. Explicit travel, bookings and other actions keep
    // their existing request budgets.
    const { intent } = job
    const directional = keyboardWalk(intent)
    const timeout = job.backgroundTick
      ? WORLD_BACKGROUND_TICK_TIMEOUT_MS
      : directional && !job.keyboardContinuation && !intent.finishLanding
        ? WORLD_KEYBOARD_TIMEOUT_MS
        : movement(job.intent) || job.intent.kind === 'tick'
          ? WORLD_REQUEST_TIMEOUT_MS
          : WORLD_ACTION_TIMEOUT_MS
    const execute = async (source: WorldView) => {
      const commandId = crypto.randomUUID()
      const dispatch = () =>
        requestWithDeadline(
          (signal) => this.transport.command(job.intent, source, signal, commandId),
          undefined,
          timeout,
        )
      try {
        return await dispatch()
      } catch (error) {
        // A lost reply may already have committed. Retry this same movement
        // receipt once with the same id and expected version.
        if (
          !movement(job.intent) ||
          !isTransient(error) ||
          this.offline ||
          job.interrupted ||
          this.disposed ||
          this.queue.length ||
          job.sequence !== this.latestMovement
        )
          throw error
        return dispatch()
      }
    }
    try {
      let receipt: WorldView | WorldAttackReceipt | WorldMovementReceipt,
        source = this.view
      try {
        receipt = await execute(source)
      } catch (error) {
        if (!(error instanceof WorldConflict)) throw error
        if (job.interrupted || (job.backgroundTick && this.queue.length)) {
          job.resolve({ applied: false })
          return
        }
        this.accept(
          await requestWithDeadline(
            (signal) => this.transport.refresh(signal),
            undefined,
            directional ? WORLD_KEYBOARD_TIMEOUT_MS : WORLD_READ_TIMEOUT_MS,
          ),
          false,
        )
        if (movement(job.intent) && (job.sequence < this.latestMovement || job.interrupted)) {
          job.resolve({ applied: false })
          return
        }
        source = this.view
        receipt = await execute(source)
      }
      let view: WorldView,
        acceptReceipt = true
      if (job.intent.kind === 'attack' && !('version' in receipt))
        view = mergeWorldAttackReceipt(this.view, receipt, source.characterId)
      else if ('kind' in receipt && receipt.kind === 'movement') {
        // Validate against the dispatch authority, but retain scene/peer data
        // delivered independently while this command was awaiting approval.
        const validated = mergeWorldMovement(source, receipt),
          current = this.view
        const superseded =
          current.version > receipt.version ||
          (current !== source &&
            current.version === receipt.version &&
            current.serverNow >= receipt.serverNow)
        if (superseded) {
          view = current
          // Re-accepting saved authority would restart its client clock at
          // this delayed reply's arrival and insert another movement pause.
          acceptReceipt = false
        } else view = current === source ? validated : mergeWorldMovement(current, receipt)
      } else view = receipt as WorldView
      this.setConnectionDegraded(false)
      const reconcile = !movement(job.intent) || job.sequence === this.latestMovement
      if (acceptReceipt)
        this.accept(view, reconcile && !this.queue.some((next) => movement(next.intent)))
      else if (
        !this.disposed &&
        reconcile &&
        !this.attackPending &&
        !this.queue.some((next) => movement(next.intent))
      )
        this.transport.confirmMovement?.(view)
      job.resolve({ applied: true, view })
    } catch (error) {
      const transient = isTransient(error)
      const stalledDirection = keyboardWalk(job.intent) ? job.intent.direction : undefined
      const hasNextDirectional =
        stalledDirection !== undefined &&
        this.queue.some(
          (next) => keyboardWalk(next.intent) && next.intent.direction === stalledDirection,
        )
      // A late intermediate response does not mean a held heading is disconnected.
      // The newer intent still has to pass the versioned authority channel.
      if (transient && !job.backgroundTick && !hasNextDirectional) this.setConnectionDegraded(true)
      if (
        !this.disposed &&
        !(job.intent.kind === 'tick' && transient) &&
        (!movement(job.intent) || job.sequence === this.latestMovement)
      ) {
        if (!transient) this.transport.accept(this.view, true)
        if (!transient || !this.transport.connection)
          this.transport.error(
            error instanceof Error ? error.message : 'Travel is briefly unavailable.',
          )
      }
      job.resolve({ applied: false })
    } finally {
      this.running = false
      this.currentJob = null
      void this.drain()
    }
  }
  dispose() {
    this.disposed = true
    this.pendingViewport = false
    this.pendingMovementScene = false
    this.sceneRead?.abort()
    this.sceneRead = null
    this.idleRead?.abort()
    this.idleRead = null
    for (const job of this.queue) job.resolve({ applied: false })
    this.queue = []
  }
}
