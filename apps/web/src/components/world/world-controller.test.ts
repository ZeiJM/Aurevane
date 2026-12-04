import { describe, expect, it, vi } from 'vitest'
import type { WorldView } from '@/world/types'
import type { WorldMovementReceipt } from '@/world/movement-receipt'
import { WorldConflict, WorldController } from './world-controller'
import { WorldMotion } from './world-motion'
const view = { version: 1 } as WorldView
const deferred = <T = WorldView>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => (resolve = r))
  return { promise, resolve }
}

it('retries a lost movement reply with the same command id and authority', async () => {
  const next = { ...view, version: 2 }
  const requests: { version: number; commandId: string }[] = []
  const accept = vi.fn()
  const controller = new WorldController(view, {
    command: async (_intent, source, _signal, commandId) => {
      requests.push({ version: source.version, commandId })
      if (requests.length === 1) throw new TypeError('Failed to fetch')
      return next
    },
    refresh: async () => view,
    accept,
    error: vi.fn(),
    busy: vi.fn(),
  })
  await expect(controller.send({ kind: 'stop' })).resolves.toEqual({ applied: true, view: next })
  expect(requests).toEqual([
    { version: 1, commandId: expect.any(String) },
    { version: 1, commandId: requests[0]!.commandId },
  ])
  expect(accept).toHaveBeenCalledExactlyOnceWith(next, true)
})

it('keeps a held heading responsive through a slow continuation without a disconnect notice', async () => {
  vi.useFakeTimers()
  const connection = vi.fn()
  const command = vi.fn().mockImplementation(
    (_intent, source: WorldView, signal: AbortSignal) =>
      new Promise<WorldView>((resolve, reject) => {
        const timer = setTimeout(() => resolve({ ...source, version: source.version + 1 }), 2800)
        signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timer)
            reject(signal.reason)
          },
          { once: true },
        )
      }),
  )
  const controller = new WorldController(view, {
    command,
    refresh: vi.fn(),
    accept: vi.fn(),
    connection,
    error: vi.fn(),
    busy: vi.fn(),
  })
  const hold = (x: number) =>
    ({ kind: 'walk', direction: 'east', destination: { sectorId: 'a', x, y: 1 } }) as const
  try {
    const first = controller.send(hold(2))
    const next = controller.send(hold(4), { keyboardContinuation: true })
    await vi.advanceTimersByTimeAsync(5300)
    expect(await first).toEqual({ applied: false })
    expect(await next).toMatchObject({ applied: true })
    expect(command).toHaveBeenCalledTimes(2)
    expect(controller.view.version).toBe(2)
    expect(connection).not.toHaveBeenCalled()
  } finally {
    controller.dispose()
    vi.useRealTimers()
  }
})

it('lets a held move through when a background settlement stalls', async () => {
  vi.useFakeTimers()
  const connection = vi.fn()
  const command = vi
    .fn()
    .mockImplementationOnce(
      (_intent, _source, signal: AbortSignal) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true })
        }),
    )
    .mockResolvedValueOnce({ ...view, version: 2 })
  const controller = new WorldController(view, {
    command,
    refresh: vi.fn(),
    accept: vi.fn(),
    connection,
    error: vi.fn(),
    busy: vi.fn(),
  })
  try {
    const tick = controller.send({ kind: 'tick' }, { backgroundTick: true })
    const walk = controller.send({
      kind: 'walk',
      direction: 'east',
      destination: { sectorId: 'a', x: 2, y: 1 },
    })
    await vi.advanceTimersByTimeAsync(1500)
    expect(await tick).toEqual({ applied: false })
    expect(await walk).toMatchObject({ applied: true })
    expect(command.mock.calls.map(([intent]) => intent.kind)).toEqual(['tick', 'walk'])
    expect(connection).not.toHaveBeenCalled()
  } finally {
    controller.dispose()
    vi.useRealTimers()
  }
})

it('keeps the approved route when a background tick loses its response', async () => {
  const current = {
    ...view,
    route: [{ position: { sectorId: 'a', x: 2, y: 4 }, durationMs: 200 }],
  }
  const accept = vi.fn(),
    error = vi.fn()
  const controller = new WorldController(current, {
    command: async () => {
      throw new TypeError('Failed to fetch')
    },
    refresh: async () => current,
    accept,
    error,
    busy: vi.fn(),
  })
  await expect(controller.send({ kind: 'tick' })).resolves.toEqual({ applied: false })
  expect(controller.view).toBe(current)
  expect(accept).not.toHaveBeenCalled()
  expect(error).not.toHaveBeenCalled()
})

it('refreshes after a pending move when the browser reconnects', async () => {
  const initial = { ...view, route: [] }
  const moved = { ...initial, version: 2 }
  const fresh = { ...initial, version: 3 }
  const held = deferred()
  const refresh = vi.fn().mockResolvedValue(fresh)
  const controller = new WorldController(initial, {
    command: () => held.promise,
    refresh,
    accept: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const movement = controller.send({ kind: 'stop' })
  expect(controller.pendingMovementReceipt()).toBe(movement)
  controller.reconnect()
  controller.reconnect()
  expect(refresh).not.toHaveBeenCalled()
  held.resolve(moved)
  await expect(movement).resolves.toEqual({ applied: true, view: moved })
  await vi.waitFor(() => expect(controller.view).toBe(fresh))
  expect(refresh).toHaveBeenCalledOnce()
  controller.dispose()
})

it('clears a temporary connection warning after a successful retry', async () => {
  const current = { ...view, route: [] }
  const refresh = vi
    .fn()
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValue(current)
  const connection = vi.fn()
  const error = vi.fn()
  const controller = new WorldController(current, {
    command: async () => current,
    refresh,
    accept: vi.fn(),
    error,
    connection,
    busy: vi.fn(),
  })
  await controller.refresh()
  await controller.refresh()
  expect(connection.mock.calls).toEqual([[true]])
  await controller.refresh()
  expect(connection.mock.calls).toEqual([[true], [false]])
  expect(error).not.toHaveBeenCalled()
  controller.dispose()
})

it('shares one write for a repeated keyboard target while its reply is outstanding', async () => {
  const pending = deferred()
  const command = vi.fn().mockReturnValue(pending.promise)
  const controller = new WorldController(view, {
    command,
    accept: vi.fn(),
    refresh: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const tap = {
    kind: 'walk',
    direction: 'east',
    destination: { sectorId: 'a', x: 3, y: 1 },
  } as const
  const result = controller.send(tap)
  expect(controller.send({ ...tap, destination: { ...tap.destination } })).toBe(result)
  pending.resolve({ ...view, version: 2 })
  await expect(result).resolves.toMatchObject({ applied: true })
  expect(command).toHaveBeenCalledOnce()
  controller.dispose()
})

it('discards queued key movement and never retries an interrupted key after reconnecting', async () => {
  const initial = { ...view, route: [] }
  const fresh = { ...initial, version: 2 }
  let lost!: (reason: Error) => void
  const command = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          lost = reject
        }),
    )
    .mockResolvedValue({ ...fresh, version: 3 })
  const refresh = vi.fn().mockResolvedValue(fresh)
  const controller = new WorldController(initial, {
    command,
    refresh,
    accept: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const east = {
    kind: 'walk',
    direction: 'east',
    destination: { sectorId: 'a', x: 2, y: 1 },
  } as const
  const south = {
    kind: 'walk',
    direction: 'south',
    destination: { sectorId: 'a', x: 1, y: 2 },
  } as const
  const inFlight = controller.send(east)
  const queued = controller.send(south)
  controller.disconnect()
  await expect(queued).resolves.toEqual({ applied: false })
  await expect(controller.send(south)).resolves.toEqual({ applied: false })
  controller.reconnect()
  lost(new TypeError('Failed to fetch'))
  await expect(inFlight).resolves.toEqual({ applied: false })
  await vi.waitFor(() => expect(controller.view).toBe(fresh))
  expect(command).toHaveBeenCalledOnce()
  await expect(controller.send(south)).resolves.toMatchObject({ applied: true })
  expect(command.mock.calls[1]![1]).toBe(fresh)
  controller.dispose()
})

it('accepts a new press of the same key while an interrupted request unwinds', async () => {
  const initial = { ...view, route: [] }
  const recovered = { ...initial, version: 2 }
  let drop!: (reason: Error) => void
  const command = vi
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise((_resolve, reject) => {
          drop = reject
        }),
    )
    .mockResolvedValue(recovered)
  const controller = new WorldController(initial, {
    command,
    refresh: async () => recovered,
    accept: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const tap = {
    kind: 'walk',
    direction: 'east',
    destination: { sectorId: 'a', x: 2, y: 1 },
  } as const
  const interrupted = controller.send(tap)
  controller.disconnect()
  controller.reconnect()
  const fresh = controller.send(tap)
  expect(fresh).not.toBe(interrupted)
  drop(new TypeError('Failed to fetch'))
  await expect(interrupted).resolves.toEqual({ applied: false })
  await expect(fresh).resolves.toEqual({ applied: true, view: recovered })
  expect(command).toHaveBeenCalledTimes(2)
  expect(command.mock.calls[0]![3]).not.toBe(command.mock.calls[1]![3])
  controller.dispose()
})

it('keeps a ferry reservation pending past the movement deadline and accepts its single receipt', async () => {
  vi.useFakeTimers()
  try {
    const next = { ...view, version: 2 }
    const command = vi.fn(
      (_intent, _source, signal: AbortSignal) =>
        new Promise<WorldView>((resolve, reject) => {
          const timer = setTimeout(() => resolve(next), 6000)
          signal.addEventListener(
            'abort',
            () => {
              clearTimeout(timer)
              reject(signal.reason)
            },
            { once: true },
          )
        }),
    )
    const controller = new WorldController(view, {
      command,
      refresh: async () => view,
      accept: vi.fn(),
      error: vi.fn(),
      busy: vi.fn(),
    })
    const booking = controller.send({ kind: 'buy-ferry-boarding', departureAt: 10000 })
    await vi.advanceTimersByTimeAsync(5001)
    expect(controller.pending).toBe(true)
    await vi.advanceTimersByTimeAsync(999)
    await expect(booking).resolves.toEqual({ applied: true, view: next })
    expect(command).toHaveBeenCalledOnce()
    controller.dispose()
  } finally {
    vi.useRealTimers()
  }
})

it('clears a timed-out background read and accepts the next poll without a dialogue error', async () => {
  vi.useFakeTimers()
  try {
    const next = { ...view, version: 2 }
    const error = vi.fn()
    const refresh = vi
      .fn()
      .mockImplementationOnce(
        (signal: AbortSignal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason), { once: true })
          }),
      )
      .mockResolvedValueOnce(next)
    const controller = new WorldController(view, {
      command: async () => view,
      refresh,
      accept: vi.fn(),
      error,
      busy: vi.fn(),
    })
    const poll = controller.refresh(false, { quietTimeout: true })
    await vi.advanceTimersByTimeAsync(12000)
    await poll
    expect(controller.pending).toBe(false)
    expect(error).not.toHaveBeenCalled()
    await controller.refresh(false, { quietTimeout: true })
    expect(controller.view).toBe(next)
    controller.dispose()
  } finally {
    vi.useRealTimers()
  }
})
it('confirms a hydrated pending route without replaying its approved clock', async () => {
  const initial = {
    version: 1,
    characterId: 'owner',
    serverNow: 1000,
    position: { sectorId: 'a', x: 1, y: 4 },
    route: [],
    nextStepAt: null,
    players: [],
    sectors: [
      {
        id: 'a',
        atlasColumn: 0,
        atlasRow: 0,
        exits: [],
        cells: Array.from({ length: 117 }, (_, i) => ({
          x: i % 13,
          y: Math.floor(i / 13),
          walkable: true,
        })),
      },
    ],
  } as unknown as WorldView
  const route = [2, 3, 4, 5, 6, 7, 8, 9].map((x) => ({
    position: { ...initial.position, x },
    durationMs: 200,
  }))
  const hydrated = { ...initial, version: 2, serverNow: 1200, route, nextStepAt: 1200 }
  const motion = new WorldMotion(initial)
  motion.plan(route, initial.sectors, 0)
  let now = 200
  const held = deferred<WorldMovementReceipt>()
  const accept = vi.fn((next: WorldView, reconcile: boolean) => {
    if (reconcile) motion.reconcile(next, now)
    else motion.approveReceipt(next, now)
  })
  const controller = new WorldController(initial, {
    command: () => held.promise,
    refresh: async () => hydrated,
    accept,
    presentation: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
    confirmMovement: (next: WorldView) => motion.confirmApproved(next, now),
  })
  const moving = controller.send({ kind: 'walk', destination: route.at(-1)!.position })
  await controller.hydrate()
  expect(accept).toHaveBeenLastCalledWith(hydrated, false)
  now = 300
  const deadline = motion.nextApprovedTransitionDelay(now)
  held.resolve({ ...hydrated, kind: 'movement', serverNow: 1100 })
  await moving
  expect(accept).toHaveBeenCalledOnce()
  expect(motion.nextApprovedTransitionDelay(now)).toBe(deadline)
  expect(motion.sample(700).moving).toBe(true)
  expect(motion.sample(716).point).not.toEqual(motion.sample(700).point)
  controller.dispose()
})
it('retains scene hydration and peer clocks accepted during a pending compact command', async () => {
  const position = { sectorId: 'a', x: 1, y: 1 }
  const initial = {
    ...view,
    characterId: 'owner',
    serverNow: 100,
    position,
    route: [],
    sectors: [{ id: 'a', cells: [{ x: 1, y: 1, walkable: true }], exits: [] }],
    atlas: [],
    scenery: [],
    players: [],
  } as unknown as WorldView
  let scene: WorldView = {
    ...initial,
    atlasToken: 'a'.repeat(64),
    publicGrandDiscoveries: ['elemental-valley'] as const,
    scenery: [['new']] as unknown as WorldView['scenery'],
    players: [
      { characterId: 'peer', attackable: true, movement: { version: 4 } },
    ] as WorldView['players'],
  }
  const held = deferred<WorldMovementReceipt>()
  const controller = new WorldController(initial, {
    command: () => held.promise,
    refresh: async () => scene,
    accept: vi.fn(),
    presentation: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const pending = controller.send({ kind: 'tick' })
  await controller.hydrate()
  expect(controller.view.scenery).toBe(scene.scenery)
  expect(controller.view.atlasToken).toBe(scene.atlasToken)
  expect(controller.view.publicGrandDiscoveries).toBe(scene.publicGrandDiscoveries)
  held.resolve({
    kind: 'movement',
    characterId: 'owner',
    version: 2,
    serverNow: 200,
    position,
    route: [],
    nextStepAt: null,
    movementBlocked: null,
    battleSessionId: null,
  })
  await pending
  expect(controller.view.version).toBe(2)
  expect(controller.view.scenery).toBe(scene.scenery)
  expect(controller.view.atlasToken).toBe(scene.atlasToken)
  expect(controller.view.players[0]?.movement).toEqual({ version: 4 })
  expect(controller.view.players[0]?.attackable).toBe(false)
  expect(controller.view.publicGrandDiscoveries).toBe(scene.publicGrandDiscoveries)
  scene = { ...scene, version: 2, serverNow: 300, publicGrandDiscoveries: undefined }
  await controller.hydrate()
  expect(controller.view.publicGrandDiscoveries).toBeUndefined()
  controller.dispose()
})
it.each([
  { version: 2, serverNow: 200 },
  { version: 2, serverNow: 300 },
  { version: 3, serverNow: 300 },
])(
  'does not replay accepted blocking authority v$version at clock $serverNow for a delayed compact command',
  async ({ version, serverNow }) => {
    const position = { sectorId: 'a', x: 1, y: 1 }
    const initial = {
      ...view,
      characterId: 'owner',
      serverNow: 100,
      position,
      route: [],
      sectors: [],
      atlas: [],
      players: [],
    } as WorldView
    const held = deferred<WorldMovementReceipt>()
    const blocked = {
      ...initial,
      version,
      serverNow,
      movementBlocked: 'Stop Passive Training to travel.',
    }
    const accept = vi.fn()
    const controller = new WorldController(initial, {
      command: () => held.promise,
      refresh: async () => blocked,
      accept,
      presentation: vi.fn(),
      error: vi.fn(),
      busy: vi.fn(),
    })
    const pending = controller.send({ kind: 'tick' })
    await controller.hydrate()
    held.resolve({
      kind: 'movement',
      characterId: 'owner',
      version: 2,
      serverNow: 200,
      position,
      route: [],
      nextStepAt: null,
      movementBlocked: null,
      battleSessionId: null,
    })
    await pending
    expect(controller.view.movementBlocked).toBe(blocked.movementBlocked)
    expect(controller.view.serverNow).toBe(serverNow)
    expect(accept).toHaveBeenCalledOnce()
    controller.dispose()
  },
)
it.each(['arrival', 'arrival and viewport', 'disposed'] as const)(
  'coalesces arrival hydration behind an obsolete scene request: %s',
  async (outcome) => {
    const initial = {
      ...view,
      characterId: 'owner',
      position: { sectorId: 'a', x: 1, y: 1 },
      route: [],
      sectors: [{ id: 'a', cells: [{ x: 1, y: 1 }] }],
      atlas: [],
      scenery: [],
      players: [],
    } as unknown as WorldView
    const landed = {
      ...initial,
      version: 2,
      position: { sectorId: 'b', x: 1, y: 1 },
      sectors: [{ id: 'b', cells: [{ x: 1, y: 1 }] }] as WorldView['sectors'],
    }
    const fresh = { ...landed, scenery: [['arrival']] as unknown as WorldView['scenery'] }
    const oldScene = deferred(),
      refresh = vi
        .fn()
        .mockImplementationOnce(() => oldScene.promise)
        .mockResolvedValueOnce(fresh)
    const controller = new WorldController(initial, {
      command: async () => landed,
      refresh,
      accept: vi.fn(),
      presentation: vi.fn(),
      sceneCovered: () => true,
      error: vi.fn(),
      busy: vi.fn(),
    })
    const first = controller.hydrate()
    await controller.send({ kind: 'tick' })
    await controller.hydrate({ movement: true })
    await controller.hydrate({ movement: true, viewport: outcome === 'arrival and viewport' })
    if (outcome === 'disposed') controller.dispose()
    oldScene.resolve(initial)
    await first
    if (outcome === 'disposed') {
      expect(controller.view.scenery).toBe(initial.scenery)
      expect(refresh).toHaveBeenCalledTimes(1)
    } else {
      await vi.waitFor(() => expect(controller.view.scenery).toBe(fresh.scenery))
      expect(refresh).toHaveBeenCalledTimes(2)
    }
    controller.dispose()
  },
)
it('accepts nearer route ground when only disconnected future terrain would be omitted', async () => {
  const position = { sectorId: 'a', x: 12, y: 4 },
    next = { sectorId: 'b', x: 0, y: 4 },
    future = { sectorId: 'd', x: 0, y: 4 }
  const a = {
    id: 'a',
    cells: [{ x: 12, y: 4, walkable: true }],
    exits: [{ from: position, to: next, durationMs: 200 }],
  }
  const b = { id: 'b', cells: [{ x: 0, y: 4, walkable: true }], exits: [] }
  const d = { id: 'd', cells: [{ x: 0, y: 4, walkable: true }], exits: [] }
  const initial = {
    ...view,
    version: 2,
    characterId: 'owner',
    position,
    sectors: [a, d],
    atlas: [],
    scenery: [],
    players: [],
    route: [next, { sectorId: 'c', x: 0, y: 4 }, future].map((position) => ({
      position,
      durationMs: 200,
    })),
  } as unknown as WorldView
  const fresh = {
    ...initial,
    version: 1,
    sectors: [a, b] as WorldView['sectors'],
    scenery: [['nearer']] as unknown as WorldView['scenery'],
  }
  const controller = new WorldController(initial, {
    command: vi.fn(),
    refresh: async () => fresh,
    accept: vi.fn(),
    presentation: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  await controller.hydrate()
  expect(controller.view.sectors.map((s) => s.id)).toEqual(['a', 'b'])
  expect(controller.view.scenery).toBe(fresh.scenery)
  expect(controller.view.version).toBe(2)
  controller.dispose()
})
it('settles approved walking before refreshing its presentation on tab return', async () => {
  const start = {
    ...view,
    characterId: 'owner',
    position: { sectorId: 'a', x: 1, y: 4 },
    route: [{ position: { sectorId: 'a', x: 2, y: 4 }, durationMs: 200 }],
    sectors: [],
    players: [],
  } as WorldView
  const landed = { ...start, version: 2, position: start.route[0]!.position, route: [] }
  let settled = false
  const controller = new WorldController(start, {
    command: async () => {
      settled = true
      return landed
    },
    refresh: async () => (settled ? landed : start),
    accept: vi.fn(),
    presentation: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  await controller.refresh(true)
  expect(controller.view.position).toEqual({ sectorId: 'a', x: 2, y: 4 })
  expect(controller.view.version).toBe(2)
  expect(controller.view.route).toEqual([])
  controller.dispose()
})
it('ignores a pre-return idle read after due movement resumes through the command queue', async () => {
  const start = {
    ...view,
    characterId: 'owner',
    position: { sectorId: 'a', x: 1, y: 4 },
    route: [{ position: { sectorId: 'a', x: 2, y: 4 }, durationMs: 200 }],
  } as WorldView
  const stale = deferred(),
    tick = deferred()
  let signal: AbortSignal | undefined
  const controller = new WorldController(start, {
    command: () => tick.promise,
    refresh: (received) => {
      signal = received
      return stale.promise
    },
    accept: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const previousRead = controller.refresh()
  const returning = controller.refresh(true)
  expect(signal?.aborted).toBe(true)
  stale.resolve({ ...start, version: 999 })
  await previousRead
  expect(controller.pending).toBe(true)
  tick.resolve({ ...start, version: 2, position: start.route[0]!.position, route: [] })
  await returning
  expect(controller.view.position).toEqual({ sectorId: 'a', x: 2, y: 4 })
  expect(controller.view.version).toBe(2)
  expect(controller.pending).toBe(false)
  controller.dispose()
})
it('refreshes a blocked tab return without advancing its saved route', async () => {
  const start = {
    ...view,
    characterId: 'owner',
    position: { sectorId: 'a', x: 1, y: 4 },
    route: [{ position: { sectorId: 'a', x: 2, y: 4 }, durationMs: 200 }],
    movementBlocked: 'Stop Passive Training to travel.',
  } as WorldView
  const controller = new WorldController(start, {
    command: async () => ({ ...start, position: start.route[0]!.position, version: 3 }),
    refresh: async () => ({ ...start, version: 2 }),
    accept: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  await controller.refresh(true)
  expect(controller.view.position).toEqual(start.position)
  expect(controller.view.version).toBe(2)
  expect(controller.view.movementBlocked).toBe('Stop Passive Training to travel.')
  controller.dispose()
})
it('updates peers during a pending command without resetting owned movement or invoking reconciliation', async () => {
  const current = {
    ...view,
    characterId: 'owner',
    serverNow: 1000,
    nextStepAt: 1200,
    sectors: [],
    players: [],
    route: [{ position: { sectorId: 'a', x: 2, y: 2 }, durationMs: 200 }],
  } as WorldView
  const held = deferred(),
    accept = vi.fn()
  const controller = new WorldController(current, {
    command: () => held.promise,
    refresh: vi.fn(),
    accept,
    error: vi.fn(),
    busy: vi.fn(),
  })
  const pending = controller.send({ kind: 'tick' })
  const players = [{ characterId: 'peer' }] as WorldView['players']
  expect(controller.acceptPlayers(current, players)).toBe(true)
  expect(controller.view).toEqual({ ...current, players })
  expect(controller.pending).toBe(true)
  expect(accept).not.toHaveBeenCalled()
  expect(controller.acceptPlayers({ ...current, version: 2 }, [])).toBe(false)
  expect(controller.acceptPlayers({ ...current, characterId: 'other' }, [])).toBe(false)
  expect(controller.acceptPlayers({ ...current, sectors: [...current.sectors] }, [])).toBe(false)
  held.resolve({ ...current, version: 2 })
  await pending
  expect(controller.acceptPlayers(current, players)).toBe(true)
  controller.dispose()
})
describe('world command ordering', () => {
  it.each(['walk', 'attack'] as const)(
    'dispatches %s immediately ahead of an idle read and ignores its late receipt',
    async (kind) => {
      const read = deferred(),
        result = deferred(),
        accept = vi.fn(),
        error = vi.fn()
      let signal: AbortSignal | undefined
      const command = vi.fn().mockReturnValue(result.promise)
      const controller = new WorldController(view, {
        command,
        refresh: (receivedSignal) => {
          signal = receivedSignal
          return read.promise
        },
        accept,
        error,
        busy: vi.fn(),
      })
      const refreshing = controller.refresh()
      const intent =
        kind === 'walk'
          ? { kind, destination: { sectorId: 'a', x: 2, y: 2 } }
          : { kind, targetId: 'one' }
      const submitted = controller.send(intent)
      expect(command).toHaveBeenCalledWith(
        intent,
        view,
        expect.any(AbortSignal),
        expect.any(String),
      )
      expect(signal?.aborted).toBe(true)
      read.resolve({ ...view, version: 999 })
      await refreshing
      expect(accept).not.toHaveBeenCalled()
      expect(controller.pending).toBe(true)
      expect(error).not.toHaveBeenCalled()
      result.resolve({ ...view, version: 2 })
      expect(await submitted).toMatchObject({ applied: true })
      expect(controller.view.version).toBe(2)
      expect(accept).toHaveBeenCalledOnce()
      controller.dispose()
    },
  )
  it('gives a queued Stop priority over an automatic route continuation', async () => {
    const tick = deferred()
    const destination = { sectorId: 'far', x: 6, y: 4 }
    const segment = {
      ...view,
      version: 2,
      route: Array(128).fill({ position: destination, durationMs: 200 }),
      routeDestination: destination,
    } as WorldView
    const command = vi
      .fn()
      .mockReturnValueOnce(tick.promise)
      .mockResolvedValue({ ...segment, version: 3, route: [], routeDestination: null })
    const controller = new WorldController(view, {
      command,
      refresh: vi.fn(),
      accept: vi.fn(),
      busy: vi.fn(),
      error: vi.fn(),
    })
    const pending = controller.send({ kind: 'tick' })
    const stopped = controller.send({ kind: 'stop' })
    tick.resolve(segment)
    await pending
    await stopped
    expect(command.mock.calls.map(([intent]) => intent.kind)).toEqual(['tick', 'stop'])
    expect(controller.view.route).toEqual([])
    controller.dispose()
  })
  it('replenishes a long journey before the saved segment runs out', async () => {
    const destination = { sectorId: 'far', x: 6, y: 4 }
    const segment = {
      ...view,
      version: 2,
      route: Array(128).fill({ position: destination, durationMs: 200 }),
      routeDestination: destination,
      routeObjectiveId: 'last-survey',
      movementBlocked: null,
      battleSessionId: null,
    } as WorldView
    const command = vi
      .fn()
      .mockResolvedValue({ ...segment, version: 3, route: Array(256).fill(segment.route[0]) })
    const controller = new WorldController(view, {
      command,
      refresh: async () => segment,
      accept: vi.fn(),
      busy: vi.fn(),
      error: vi.fn(),
    })
    await controller.refresh()
    await vi.waitFor(() =>
      expect(command).toHaveBeenCalledWith(
        { kind: 'autopath', objectiveId: 'last-survey' },
        segment,
        expect.any(AbortSignal),
        expect.any(String),
      ),
    )
    await vi.waitFor(() => expect(controller.view.route.length).toBe(256))
    controller.dispose()
  })
  it('never resumes an interrupted, blocked or stopped journey from old destination metadata', async () => {
    for (const patch of [
      { route: [] },
      { movementBlocked: 'Stop Passive Training to travel.' },
      { battleSessionId: 'battle' },
    ]) {
      const command = vi.fn()
      const segment = {
        ...view,
        route: [{ position: { sectorId: 'a', x: 1, y: 1 }, durationMs: 200 }],
        routeDestination: { sectorId: 'far', x: 6, y: 4 },
        ...patch,
      } as WorldView
      const controller = new WorldController(view, {
        command,
        refresh: async () => segment,
        accept: vi.fn(),
        busy: vi.fn(),
        error: vi.fn(),
      })
      await controller.refresh()
      expect(command).not.toHaveBeenCalled()
      controller.dispose()
    }
  })
  it('does not rewind a new preview when an earlier idle refresh finishes', async () => {
    const read = deferred(),
      accept = vi.fn(),
      controller = new WorldController(view, {
        refresh: () => read.promise,
        command: async () => ({ ...view, version: 3 }),
        accept,
        busy: vi.fn(),
        error: vi.fn(),
      })
    const refreshing = controller.refresh(),
      walking = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 2, y: 2 } })
    read.resolve({ ...view, version: 2 })
    await refreshing
    await walking
    expect(accept.mock.calls.map((call) => call[1])).toEqual([true])
  })
  it('coalesces an attack that is already in flight', async () => {
    const result = deferred(),
      command = vi.fn().mockReturnValue(result.promise)
    const controller = new WorldController(view, {
      command,
      refresh: vi.fn(),
      accept: vi.fn(),
      busy: vi.fn(),
      error: vi.fn(),
    })
    const a = controller.send({ kind: 'attack', targetId: 'one' }),
      b = controller.send({ kind: 'attack', targetId: 'one' })
    expect(a).toBe(b)
    result.resolve({ ...view, version: 2 })
    await a
    expect(command).toHaveBeenCalledTimes(1)
  })
  it('acknowledges a queued attack immediately and coalesces repeated clicks on that target', async () => {
    const tick = deferred(),
      busy = vi.fn(),
      command = vi
        .fn()
        .mockReturnValueOnce(tick.promise)
        .mockResolvedValue({ ...view, version: 3, battleSessionId: 'battle' })
    const controller = new WorldController(view, {
      command,
      busy,
      refresh: vi.fn(),
      accept: vi.fn(),
      error: vi.fn(),
    })
    const pendingTick = controller.send({ kind: 'tick' })
    const a = controller.send({ kind: 'attack', targetId: 'one' })
    const b = controller.send({ kind: 'attack', targetId: 'one' })
    const movement = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 2, y: 2 } })
    expect(busy.mock.calls[1]![0]).toEqual({ kind: 'attack', targetId: 'one' })
    tick.resolve({ ...view, version: 2 })
    await pendingTick
    await a
    await b
    expect(await movement).toEqual({ applied: false })
    expect(command).toHaveBeenCalledTimes(2)
  })
  it('keeps the latest click, suppresses stale motion and resolves superseded receipts', async () => {
    const first = deferred(),
      accept = vi.fn(),
      command = vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockResolvedValue({ ...view, version: 3 })
    const controller = new WorldController(view, {
      command,
      accept,
      refresh: vi.fn(),
      error: vi.fn(),
      busy: vi.fn(),
    })
    const a = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 1, y: 1 } })
    const b = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 2, y: 1 } })
    const c = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 3, y: 1 } })
    expect(await b).toEqual({ applied: false })
    expect(await controller.send({ kind: 'tick' })).toEqual({ applied: false })
    first.resolve({ ...view, version: 2 })
    await a
    await c
    expect(command).toHaveBeenCalledTimes(2)
    expect(command.mock.calls[1]![1].version).toBe(2)
    expect(accept.mock.calls.map((call) => call[1])).toEqual([false, true])
  })
  it('refreshes a conflict once and retries against the returned version', async () => {
    const command = vi
        .fn()
        .mockRejectedValueOnce(new WorldConflict())
        .mockResolvedValue({ ...view, version: 5 }),
      refresh = vi.fn().mockResolvedValue({ ...view, version: 4 })
    const controller = new WorldController(view, {
      command,
      refresh,
      accept: vi.fn(),
      error: vi.fn(),
      busy: vi.fn(),
    })
    expect((await controller.send({ kind: 'stop' })).applied).toBe(true)
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(command.mock.calls[1]![1].version).toBe(4)
  })
  it('unblocks the last keyboard direction when an earlier movement response stalls', async () => {
    vi.useFakeTimers()
    const command = vi
      .fn()
      .mockImplementationOnce(
        (_intent, _current, signal: AbortSignal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () => reject(signal.reason), { once: true })
          }),
      )
      .mockResolvedValueOnce({ ...view, version: 2 })
    const error = vi.fn()
    const controller = new WorldController(view, {
      command,
      refresh: vi.fn(),
      accept: vi.fn(),
      error,
      busy: vi.fn(),
    })
    try {
      const stalled = controller.send({
        kind: 'walk',
        destination: { sectorId: 'a', x: 2, y: 1 },
        direction: 'east',
      })
      const turn = {
        kind: 'walk',
        destination: { sectorId: 'a', x: 1, y: 2 },
        direction: 'south',
      } as const
      const latest = controller.send(turn)
      await vi.advanceTimersByTimeAsync(2499)
      expect(command).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(await stalled).toEqual({ applied: false })
      expect((await latest).applied).toBe(true)
      expect(command.mock.calls.map(([intent]) => intent.direction)).toEqual(['east', 'south'])
      expect(error).not.toHaveBeenCalled()
      expect(controller.pending).toBe(false)
    } finally {
      controller.dispose()
      vi.useRealTimers()
    }
  })
  it('does not overwrite or discard an encounter with a newer movement request', async () => {
    const first = deferred(),
      command = vi
        .fn()
        .mockReturnValueOnce(first.promise)
        .mockResolvedValue({ ...view, version: 3 })
    const controller = new WorldController(view, {
      command,
      refresh: vi.fn(),
      accept: vi.fn(),
      error: vi.fn(),
      busy: vi.fn(),
    })
    const attack = controller.send({ kind: 'attack', targetId: 'target-a' }),
      walk = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 3, y: 1 } })
    first.resolve({ ...view, version: 2 })
    await attack
    await walk
    expect(command.mock.calls[0]![0]).toEqual({ kind: 'attack', targetId: 'target-a' })
  })
})

it('merges delayed authorized peers into newer owned authority and clears old-position attackability', () => {
  const source = {
    characterId: 'owner',
    version: 1,
    position: { sectorId: 'a', x: 1, y: 1 },
    sectors: [{ id: 'a' }],
    atlas: [],
    players: [],
    serverNow: 1000,
    route: [],
    nextStepAt: null,
  } as unknown as WorldView
  const owned = {
    ...source,
    version: 3,
    position: { ...source.position, x: 3 },
    serverNow: 1400,
    nextStepAt: 1600,
    route: [{ position: { ...source.position, x: 4 }, durationMs: 200 }],
  }
  const accept = vi.fn()
  const controller = new WorldController(owned, {
    command: vi.fn(),
    refresh: vi.fn(),
    accept,
    error: vi.fn(),
    busy: vi.fn(),
  })
  const players = [
    { characterId: 'peer', attackable: true, attackEligible: true },
    { characterId: 'ineligible', attackable: false },
  ] as unknown as WorldView['players']
  expect(controller.acceptPlayers(source, players)).toBe(true)
  expect(controller.view).toMatchObject({
    ...owned,
    players: [{ ...players[0], attackable: false }, players[1]],
  })
  expect(controller.view.route).toBe(owned.route)
  expect(controller.view.position).toBe(owned.position)
  expect(accept).not.toHaveBeenCalled()
  expect(controller.acceptPlayers({ ...source, atlas: [] }, players)).toBe(false)
  expect(
    controller.acceptPlayers(
      { ...source, sectors: [{ id: 'a' }] as WorldView['sectors'] },
      players,
    ),
  ).toBe(false)
  controller.dispose()
  expect(controller.acceptPlayers(source, players)).toBe(false)
})

it.each(['larger scene', 'covered before stale scene', 'already covered', 'disposed'] as const)(
  'rechecks a resized viewport after an active scene request: %s',
  async (outcome) => {
    const initial = {
      ...view,
      characterId: 'owner',
      serverNow: 1000,
      position: { sectorId: 'a', x: 1, y: 1 },
      sectors: [{ id: 'a', cells: [{ x: 1, y: 1 }] }],
      atlas: [],
      players: [],
      route: [],
    } as unknown as WorldView
    const smallScene: WorldView['scenery'] = [['atlas:1:1', 'g'.repeat(96), null, [], []]]
    const largeScene: WorldView['scenery'] = [
      ...smallScene,
      ['atlas:2:1', 'g'.repeat(96), null, [], []],
    ]
    const first = deferred(),
      second = deferred(),
      presentation = vi.fn()
    let viewportWidth = 1920
    const requestedWidths: number[] = []
    const refresh = vi.fn(() => {
      requestedWidths.push(viewportWidth)
      return requestedWidths.length === 1 ? first.promise : second.promise
    })
    const controller = new WorldController(
      outcome === 'covered before stale scene' ? { ...initial, scenery: largeScene } : initial,
      {
        command: vi.fn(),
        refresh,
        accept: vi.fn(),
        presentation,
        sceneCovered: (current) => current.scenery?.length === 2,
        error: vi.fn(),
        busy: vi.fn(),
      },
    )
    const hydrating = controller.hydrate(
      outcome === 'covered before stale scene' ? {} : { viewport: true },
    )
    viewportWidth = 2560
    await controller.hydrate({ viewport: true })
    await controller.hydrate({ viewport: true })
    if (outcome === 'disposed') controller.dispose()
    first.resolve({
      ...initial,
      scenery: outcome === 'already covered' ? largeScene : smallScene,
    })
    await hydrating
    if (outcome === 'larger scene' || outcome === 'covered before stale scene') {
      expect(requestedWidths).toEqual([1920, 2560])
      second.resolve({ ...initial, scenery: largeScene })
      await vi.waitFor(() => expect(controller.view.scenery).toEqual(largeScene))
      expect(presentation).toHaveBeenCalledTimes(2)
    } else {
      expect(requestedWidths).toEqual([1920])
      expect(presentation).toHaveBeenCalledTimes(outcome === 'disposed' ? 0 : 1)
    }
    controller.dispose()
  },
)

it('hydrates presentation during a command without replacing newer owned movement', async () => {
  const initial = {
    ...view,
    characterId: 'owner',
    position: { sectorId: 'a', x: 1, y: 1 },
    sectors: [
      {
        id: 'a',
        cells: [
          { x: 1, y: 1 },
          { x: 2, y: 1 },
        ],
      },
    ],
    atlas: [],
    players: [],
    route: [],
  } as unknown as WorldView
  const held = deferred(),
    scene = deferred(),
    presentation = vi.fn()
  const controller = new WorldController(initial, {
    command: () => held.promise,
    refresh: () => scene.promise,
    accept: vi.fn(),
    presentation,
    error: vi.fn(),
    busy: vi.fn(),
  })
  const hydrating = controller.hydrate()
  const moving = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 2, y: 1 } })
  held.resolve({ ...initial, version: 2, position: { sectorId: 'a', x: 2, y: 1 }, serverNow: 200 })
  await moving
  scene.resolve({
    ...initial,
    players: [{ characterId: 'peer', attackable: true }] as WorldView['players'],
  })
  await hydrating
  expect(controller.view.version).toBe(2)
  expect(controller.view.position.x).toBe(2)
  expect(controller.view.serverNow).toBe(200)
  expect(controller.view.players[0]?.attackable).toBe(false)
  expect(presentation).toHaveBeenCalledOnce()
  controller.dispose()
})
it('does not reconcile a hydration over a newer pending movement plan', async () => {
  const initial = {
    ...view,
    characterId: 'owner',
    position: { sectorId: 'a', x: 1, y: 1 },
    sectors: [],
    atlas: [],
    players: [],
    route: [],
  } as WorldView
  const scene = deferred(),
    command = deferred(),
    accept = vi.fn()
  const controller = new WorldController(initial, {
    command: () => command.promise,
    refresh: () => scene.promise,
    accept,
    presentation: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const hydrating = controller.hydrate()
  const moving = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 2, y: 1 } })
  scene.resolve({ ...initial, version: 2 })
  await hydrating
  expect(accept).toHaveBeenCalledWith(expect.objectContaining({ version: 2 }), false)
  command.resolve({ ...initial, version: 3 })
  await moving
  controller.dispose()
})
it('does not roll peer movement or action eligibility back when a slow scene arrives', async () => {
  const position = { sectorId: 'a', x: 1, y: 1 }
  const newer = {
    characterId: 'peer',
    name: 'Peer',
    level: 1,
    portraitRef: '',
    imageUrl: null,
    position,
    attackable: false,
    attackEligible: false,
    movement: { version: 5, serverNow: 1500, nextStepAt: null, route: [] },
  }
  const initial = {
    ...view,
    characterId: 'owner',
    position,
    sectors: [{ id: 'a', cells: [{ x: 1, y: 1 }] }],
    atlas: [],
    players: [newer],
    route: [],
  } as unknown as WorldView
  const older = {
    ...newer,
    attackable: true,
    attackEligible: true,
    movement: { ...newer.movement, version: 4, serverNow: 1000 },
  }
  const controller = new WorldController(initial, {
    command: vi.fn(),
    refresh: async () => ({ ...initial, players: [older] }),
    accept: vi.fn(),
    presentation: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  await controller.hydrate()
  expect(controller.view.players[0]).toBe(newer)
  controller.dispose()
})
it('accepts newer same-version blocking authority but ignores an older unblock', async () => {
  const position = { sectorId: 'a', x: 1, y: 1 }
  const initial = {
    ...view,
    characterId: 'owner',
    serverNow: 1000,
    position,
    sectors: [{ id: 'a', cells: [{ x: 1, y: 1 }] }],
    atlas: [],
    players: [],
    route: [],
    movementBlocked: null,
    battleSessionId: null,
  } as unknown as WorldView
  const accept = vi.fn(),
    refresh = vi
      .fn()
      .mockResolvedValueOnce({
        ...initial,
        serverNow: 1500,
        movementBlocked: 'Stop Passive Training to travel.',
      })
      .mockResolvedValueOnce({ ...initial, serverNow: 1200 })
  const controller = new WorldController(initial, {
    command: vi.fn(),
    refresh,
    accept,
    presentation: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  await controller.hydrate()
  expect(controller.view.movementBlocked).toBe('Stop Passive Training to travel.')
  expect(accept).toHaveBeenCalledWith(
    expect.objectContaining({ movementBlocked: 'Stop Passive Training to travel.' }),
    true,
  )
  await controller.hydrate()
  expect(controller.view.movementBlocked).toBe('Stop Passive Training to travel.')
  controller.dispose()
})
it('does not withdraw loaded approved route terrain when an older scene reply arrives', async () => {
  const position = { sectorId: 'a', x: 12, y: 4 },
    next = { sectorId: 'b', x: 0, y: 4 }
  const a = {
      id: 'a',
      cells: [{ x: 12, y: 4, walkable: true }],
      exits: [{ from: position, to: next, durationMs: 200 }],
    },
    b = { id: 'b', cells: [{ x: 0, y: 4, walkable: true }], exits: [] }
  const current = {
    ...view,
    version: 2,
    characterId: 'owner',
    serverNow: 1000,
    position,
    sectors: [a, b],
    atlas: [],
    players: [],
    route: [{ position: next, durationMs: 200 }],
  } as unknown as WorldView
  const presentation = vi.fn(),
    controller = new WorldController(current, {
      command: vi.fn(),
      refresh: async () => ({ ...current, version: 1, sectors: [a] as WorldView['sectors'] }),
      accept: vi.fn(),
      presentation,
      error: vi.fn(),
      busy: vi.fn(),
    })
  await controller.hydrate()
  expect(controller.view.sectors).toBe(current.sectors)
  expect(presentation).not.toHaveBeenCalled()
  controller.dispose()
})
it('redirects a committed narrow attack receipt after hydration advances the owned version', async () => {
  let finish!: (value: { characterId: string; battleSessionId: string }) => void
  const result = new Promise<{ characterId: string; battleSessionId: string }>((resolve) => {
    finish = resolve
  })
  const initial = {
    ...view,
    version: 2,
    characterId: 'owner',
    players: [],
    route: [],
    position: { sectorId: 'a', x: 1, y: 1 },
    sectors: [],
    atlas: [],
  } as unknown as WorldView
  const accept = vi.fn(),
    controller = new WorldController(initial, {
      command: () => result,
      refresh: async () => ({ ...initial, version: 3 }),
      accept,
      presentation: vi.fn(),
      error: vi.fn(),
      busy: vi.fn(),
    })
  const pending = controller.send({ kind: 'attack', targetId: 'peer' })
  await controller.hydrate()
  finish({ characterId: 'owner', battleSessionId: 'committed-battle' })
  expect(await pending).toMatchObject({ applied: true })
  expect(controller.view.version).toBe(3)
  expect(controller.view.battleSessionId).toBe('committed-battle')
  expect(accept).toHaveBeenLastCalledWith(
    expect.objectContaining({ version: 3, battleSessionId: 'committed-battle' }),
    true,
  )
  controller.dispose()
})
it('dispatches an attack before unsent walking while preserving an in-flight authority write', async () => {
  const held = deferred(),
    initial = { ...view, characterId: 'owner', route: [], players: [] } as WorldView
  const command = vi
    .fn()
    .mockImplementation((intent) =>
      command.mock.calls.length === 1
        ? held.promise
        : Promise.resolve(
            intent.kind === 'attack'
              ? { characterId: 'owner', battleSessionId: 'battle' }
              : { ...initial, version: 3 },
          ),
    )
  const controller = new WorldController(initial, {
    command,
    refresh: vi.fn(),
    accept: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const first = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 1, y: 1 } })
  const queued = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 2, y: 1 } })
  const attack = controller.send({ kind: 'attack', targetId: 'peer' })
  expect(command).toHaveBeenCalledOnce()
  held.resolve({ ...initial, version: 2 })
  await first
  await attack
  expect(await queued).toEqual({ applied: false })
  expect(command.mock.calls.map(([intent]) => intent.kind)).toEqual(['walk', 'attack'])
  expect(controller.view.battleSessionId).toBe('battle')
  controller.dispose()
})
it('preserves an explicit queued Stop before an attack', async () => {
  const held = deferred(),
    initial = { ...view, characterId: 'owner', route: [], players: [] } as WorldView
  const command = vi
    .fn()
    .mockImplementation((intent) =>
      command.mock.calls.length === 1
        ? held.promise
        : Promise.resolve(
            intent.kind === 'attack'
              ? { characterId: 'owner', battleSessionId: 'battle' }
              : { ...initial, version: 3 },
          ),
    )
  const controller = new WorldController(initial, {
    command,
    refresh: vi.fn(),
    accept: vi.fn(),
    error: vi.fn(),
    busy: vi.fn(),
  })
  const first = controller.send({ kind: 'walk', destination: { sectorId: 'a', x: 1, y: 1 } })
  const stopped = controller.send({ kind: 'stop' }),
    attack = controller.send({ kind: 'attack', targetId: 'peer' })
  held.resolve({ ...initial, version: 2 })
  await first
  expect(await stopped).toMatchObject({ applied: true })
  await attack
  expect(command.mock.calls.map(([intent]) => intent.kind)).toEqual(['walk', 'stop', 'attack'])
  controller.dispose()
})
it('keeps receipt clocks without restarting a held preview while an attack waits for an in-flight tick', async () => {
  const held = deferred(),
    initial = { ...view, characterId: 'owner', route: [], players: [] } as WorldView,
    accept = vi.fn()
  const command = vi
    .fn()
    .mockReturnValueOnce(held.promise)
    .mockResolvedValue({ characterId: 'owner', battleSessionId: 'battle' })
  const controller = new WorldController(initial, {
    command,
    refresh: vi.fn(),
    accept,
    error: vi.fn(),
    busy: vi.fn(),
  })
  const tick = controller.send({ kind: 'tick' }),
    attack = controller.send({ kind: 'attack', targetId: 'peer' })
  expect(controller.attackPending).toBe(true)
  held.resolve({ ...initial, version: 2 })
  await tick
  await attack
  expect(accept.mock.calls[0]).toEqual([{ ...initial, version: 2 }, false])
  expect(accept).toHaveBeenLastCalledWith(
    expect.objectContaining({ battleSessionId: 'battle' }),
    true,
  )
  controller.dispose()
})
