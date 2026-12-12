import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createSceneJoinAuthorization, WorldLivePresence } from './world-live-presence'
import type { WorldLivePlayersResponse } from '@/world/live-presence'
import type { WorldView } from '@/world/types'

const initial = {
  characterId: 'owner',
  version: 4,
  livePresence: true,
  sectors: [{ id: 'scene-a' }],
  players: [],
  serverNow: 1000,
} as unknown as WorldView
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
it('shares only in-flight scene authorization and retries after an expired or failed session', async () => {
  const first = deferred<boolean>()
  const read = vi
    .fn<() => Promise<boolean>>()
    .mockReturnValueOnce(first.promise)
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(true)
  const authorize = createSceneJoinAuthorization(read)
  const joins = Array.from({ length: 25 }, () => authorize())
  expect(read).toHaveBeenCalledTimes(1)
  first.resolve(false)
  expect(await Promise.all(joins)).toEqual(Array(25).fill(false))
  await expect(authorize()).rejects.toThrow('offline')
  await expect(authorize()).resolves.toBe(true)
  expect(read).toHaveBeenCalledTimes(3)
})
function fixture() {
  let current = initial
  const events = new Map<string, () => void>()
  const removed: string[] = []
  const accept = vi.fn()
  const read = vi.fn<
    (
      view: WorldView,
      signal: AbortSignal,
      peerVersions: string,
    ) => Promise<WorldLivePlayersResponse>
  >(async (view, signal) => {
    signal.throwIfAborted()
    return {
      characterId: view.characterId,
      version: view.version,
      serverNow: 1200,
      sceneSectorIds: view.sectors.map((s) => s.id),
      players: [],
      registered: true,
    }
  })
  const live = new WorldLivePresence({
    getView: () => current,
    read,
    accept,
    subscribe: (topic, changed) => {
      events.set(topic, changed)
      return () => {
        removed.push(topic)
        events.delete(topic)
      }
    },
  })
  return {
    live,
    events,
    removed,
    accept,
    read,
    setView: (v: WorldView) => {
      current = v
      live.update(v)
    },
  }
}
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())
it('coalesces 100 scene invalidations into one independent read', async () => {
  const f = fixture()
  f.live.update(initial)
  expect([...f.events.keys()]).toEqual(['world-scene:scene-a'])
  for (let i = 0; i < 100; i++) f.events.get('world-scene:scene-a')!()
  expect(f.read).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(100)
  expect(f.read).toHaveBeenCalledTimes(1)
  expect(f.accept).toHaveBeenCalledTimes(1)
  f.live.dispose()
})
it('aborts an old scene/version read and never accepts it after the owner moves', async () => {
  const f = fixture(),
    held = deferred<Awaited<ReturnType<typeof f.read>>>()
  f.read.mockImplementationOnce(async () => held.promise)
  f.live.update(initial)
  f.events.get('world-scene:scene-a')!()
  await vi.advanceTimersByTimeAsync(100)
  const signal = f.read.mock.calls[0]![1]
  f.setView({ ...initial, version: 5, sectors: [{ id: 'scene-b' }] as WorldView['sectors'] })
  expect(signal.aborted).toBe(true)
  expect(f.removed).toContain('world-scene:scene-a')
  held.resolve({
    characterId: 'owner',
    version: 4,
    serverNow: 1200,
    sceneSectorIds: ['scene-a'],
    players: [],
    registered: true,
  })
  await vi.advanceTimersByTimeAsync(100)
  expect(f.accept).not.toHaveBeenCalled()
  f.live.dispose()
})
it('allows one in-flight read and retains one follow-up for newer changes', async () => {
  const f = fixture(),
    held = deferred<Awaited<ReturnType<typeof f.read>>>()
  f.read.mockImplementationOnce(async () => held.promise)
  f.live.update(initial)
  f.events.get('world-scene:scene-a')!()
  await vi.advanceTimersByTimeAsync(100)
  for (let i = 0; i < 100; i++) f.events.get('world-scene:scene-a')!()
  await vi.advanceTimersByTimeAsync(500)
  expect(f.read).toHaveBeenCalledTimes(1)
  held.resolve({
    characterId: 'owner',
    version: 4,
    serverNow: 1200,
    sceneSectorIds: ['scene-a'],
    players: [],
    registered: true,
  })
  await vi.advanceTimersByTimeAsync(100)
  expect(f.read).toHaveBeenCalledTimes(2)
  f.live.dispose()
})
it('accepts a 400ms authorized read while owned versions advance every 200ms', async () => {
  const f = fixture()
  f.read.mockImplementation(async (source) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    return {
      characterId: source.characterId,
      version: source.version,
      serverNow: 1200,
      sceneSectorIds: ['scene-a'],
      players: [],
      registered: true,
    }
  })
  f.live.update(initial)
  f.events.get('world-scene:scene-a')!()
  await vi.advanceTimersByTimeAsync(200)
  f.setView({ ...initial, version: 5 })
  await vi.advanceTimersByTimeAsync(200)
  f.setView({ ...initial, version: 6 })
  await vi.advanceTimersByTimeAsync(100)
  expect(f.read).toHaveBeenCalledTimes(1)
  expect(f.read.mock.calls[0]![1].aborted).toBe(false)
  expect(f.accept).toHaveBeenCalledOnce()
  expect(f.accept.mock.calls[0]![0].version).toBe(4)
  f.live.dispose()
})
it('preserves the peer clock watermark across owned version advances', async () => {
  const f = fixture()
  f.live.update(initial)
  f.events.get('world-scene:scene-a')!()
  await vi.advanceTimersByTimeAsync(100)
  f.setView({ ...initial, version: 5 })
  f.read.mockResolvedValueOnce({
    characterId: 'owner',
    version: 5,
    serverNow: 1100,
    sceneSectorIds: ['scene-a'],
    players: [],
    registered: true,
  })
  f.events.get('world-scene:scene-a')!()
  await vi.advanceTimersByTimeAsync(100)
  expect(f.accept).toHaveBeenCalledTimes(1)
  f.live.dispose()
})
it.each(['character', 'geometry', 'atlas', 'inactive'] as const)(
  'aborts an authorized old read after %s context changes',
  async (kind) => {
    const f = fixture(),
      held = deferred<Awaited<ReturnType<typeof f.read>>>()
    f.read.mockImplementationOnce(async () => held.promise)
    f.live.update(initial)
    f.events.get('world-scene:scene-a')!()
    await vi.advanceTimersByTimeAsync(100)
    if (kind === 'inactive') f.live.update(initial, false)
    else
      f.setView({
        ...initial,
        ...(kind === 'character'
          ? { characterId: 'other' }
          : kind === 'atlas'
            ? { atlas: [] }
            : { sectors: [{ id: 'scene-a', cells: [] }] as unknown as WorldView['sectors'] }),
      })
    expect(f.read.mock.calls[0]![1].aborted).toBe(true)
    held.resolve({
      characterId: 'owner',
      version: 4,
      serverNow: 1200,
      sceneSectorIds: ['scene-a'],
      players: [],
      registered: true,
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(f.accept).not.toHaveBeenCalled()
    f.live.dispose()
  },
)
it.each(['character', 'version', 'scene', 'unregistered'] as const)(
  'rejects mismatched %s receipts',
  async (kind) => {
    const f = fixture()
    f.read.mockResolvedValueOnce({
      characterId: kind === 'character' ? 'other' : 'owner',
      version: kind === 'version' ? 3 : 4,
      serverNow: 1200,
      sceneSectorIds: kind === 'scene' ? ['hidden'] : ['scene-a'],
      players: [],
      registered: kind !== 'unregistered',
    })
    f.live.update(initial)
    f.events.get('world-scene:scene-a')!()
    await vi.advanceTimersByTimeAsync(100)
    expect(f.accept).not.toHaveBeenCalled()
    f.live.dispose()
  },
)
it('does not subscribe without capability, on inactive views or after disposal', async () => {
  const f = fixture()
  f.live.update({ ...initial, livePresence: false })
  expect(f.events.size).toBe(0)
  f.live.update(initial)
  f.live.update(initial, false)
  expect(f.events.size).toBe(0)
  f.live.update(initial)
  f.events.get('world-scene:scene-a')!()
  f.live.dispose()
  await vi.advanceTimersByTimeAsync(40000)
  expect(f.events.size).toBe(0)
  expect(f.read).not.toHaveBeenCalled()
})
it('renews the authorized subscription through a bounded background read', async () => {
  const f = fixture()
  f.live.update(initial)
  await vi.advanceTimersByTimeAsync(35000)
  expect(f.read).toHaveBeenCalledTimes(1)
  f.live.dispose()
})

it('frees a stalled presence request and reads the queued invalidation', async () => {
  const f = fixture()
  f.read.mockImplementationOnce(
    (_view, signal) =>
      new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      }),
  )
  f.live.update(initial)
  const changed = f.events.get('world-scene:scene-a')!
  changed()
  await vi.advanceTimersByTimeAsync(100)
  changed()
  await vi.advanceTimersByTimeAsync(5100)
  expect(f.read.mock.calls[0]![1].aborted).toBe(true)
  expect(f.read).toHaveBeenCalledTimes(2)
  expect(f.accept).toHaveBeenCalledOnce()
  f.live.dispose()
})

it('refreshes peer presence immediately when the connection returns', async () => {
  const f = fixture()
  const held = deferred<Awaited<ReturnType<typeof f.read>>>()
  f.read.mockImplementationOnce(() => held.promise)
  f.live.update(initial)
  f.events.get('world-scene:scene-a')!()
  await vi.advanceTimersByTimeAsync(100)
  f.live.reconnect()
  expect(f.read.mock.calls[0]![1].aborted).toBe(true)
  expect(f.read).toHaveBeenCalledTimes(2)
  held.resolve({
    characterId: 'owner',
    version: 4,
    serverNow: 1300,
    sceneSectorIds: ['scene-a'],
    players: [],
    registered: true,
  })
  await vi.advanceTimersByTimeAsync(0)
  expect(f.accept).toHaveBeenCalledOnce()
  expect(f.accept.mock.calls[0]![1].serverNow).toBe(1200)
  f.live.dispose()
})

it('continues accepting peer changes throughout sustained 200ms movement with 400ms replies', async () => {
  const f = fixture()
  f.read.mockImplementation(async (source) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    return {
      characterId: source.characterId,
      version: source.version,
      serverNow: Date.now(),
      sceneSectorIds: ['scene-a'],
      players: [],
      registered: true,
    }
  })
  f.live.update(initial)
  f.events.get('world-scene:scene-a')!()
  for (let version = 5; version <= 14; version++) {
    await vi.advanceTimersByTimeAsync(200)
    f.setView({ ...initial, version })
    f.events.get('world-scene:scene-a')!()
  }
  expect(f.accept.mock.calls.length).toBeGreaterThanOrEqual(3)
  expect(f.read.mock.calls.every(([, signal]) => !signal.aborted)).toBe(true)
  expect(f.read.mock.calls.length).toBeLessThanOrEqual(5)
  f.live.dispose()
})

it('reuses known peer data only in its authorized scene and drops absent peers', async () => {
  const f = fixture()
  const version = 'abcdefghijklmnopqrstuv'
  const player = {
    characterId: 'peer',
    name: 'Wayfarer',
    level: 1,
    portraitRef: 'portrait',
    imageUrl: null,
    position: { sectorId: 'scene-a', x: 1, y: 1 },
    attackable: true,
    movement: { version: 5, serverNow: 1200, nextStepAt: null, route: [] },
  }
  const receipt = {
    characterId: initial.characterId,
    version: initial.version,
    serverNow: 1200,
    sceneSectorIds: ['scene-a'],
    registered: true,
  }
  f.read
    .mockResolvedValueOnce({ ...receipt, peers: [{ version, player }] })
    .mockResolvedValueOnce({ ...receipt, serverNow: 1300, peers: [{ version }] })
    .mockResolvedValueOnce({ ...receipt, serverNow: 1400, peers: [] })
  f.live.update(initial)
  for (let i = 0; i < 3; i++) {
    f.events.get('world-scene:scene-a')!()
    await vi.advanceTimersByTimeAsync(100)
  }
  expect(f.read.mock.calls.map(([, , versions]) => versions)).toEqual(['', version, version])
  expect(f.accept.mock.calls[1]![1].players[0]).toEqual({
    ...player,
    movement: { ...player.movement, serverNow: 1300 },
  })
  expect(f.accept.mock.calls[2]![1].players).toEqual([])
  f.live.dispose()
})
