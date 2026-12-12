import { AurevaneError } from '@aurevane/game-core/errors'
import { beforeEach, expect, it, vi } from 'vitest'

const authority = vi.hoisted(() => ({
  actor: vi.fn(),
  selected: vi.fn(),
  read: vi.fn(),
  change: vi.fn(),
}))
vi.mock('@/server/auth/actor', () => ({ getAuthenticatedActor: authority.actor }))
vi.mock('@/server/character/selected-character', () => ({
  loadSelectedCharacter: authority.selected,
}))
vi.mock('@/server/social/guild-service', () => ({
  loadGuildState: authority.read,
  updateGuildState: authority.change,
}))

import { GET, POST } from './route'

const selected = '00000000-0000-4000-8000-000000000001'
const alternate = '00000000-0000-4000-8000-000000000002'
const guildId = '00000000-0000-4000-8000-000000000003'
const emptyState = { guild: null, incoming: [], outgoing: [] }
const url = 'https://aurevane.test/api/guilds'

beforeEach(() => {
  vi.resetAllMocks()
  authority.actor.mockResolvedValue({ userId: 'verified-account' })
  authority.selected.mockResolvedValue({ id: selected })
  authority.read.mockResolvedValue(emptyState)
  authority.change.mockResolvedValue(emptyState)
})

function post(command: object, contentType = 'application/json') {
  return POST(
    new Request(url, {
      method: 'POST',
      headers: { 'content-type': contentType },
      body: JSON.stringify(command),
    }),
  )
}

it('serves current selected-character state without caching', async () => {
  const response = await GET(new Request(`${url}?characterId=${selected}`))
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(await response.json()).toEqual(emptyState)
  expect(authority.read).toHaveBeenCalledExactlyOnceWith('verified-account', selected)
})

it('rejects stale pages and unsigned sessions before reading or mutating guilds', async () => {
  const staleRead = await GET(new Request(`${url}?characterId=${alternate}`))
  const staleWrite = await post({ action: 'create', characterId: alternate, value: 'River Ward' })
  expect(staleRead.status).toBe(409)
  expect(staleWrite.status).toBe(409)
  authority.actor.mockRejectedValue(
    new AurevaneError('UNAUTHENTICATED', 'Authentication required.'),
  )
  expect(
    (await post({ action: 'create', characterId: selected, value: 'River Ward' })).status,
  ).toBe(401)
  expect(authority.read).not.toHaveBeenCalled()
  expect(authority.change).not.toHaveBeenCalled()
})

it('passes only parsed command fields under trusted identity', async () => {
  const response = await post({
    characterId: selected,
    userId: 'spoofed',
    action: 'invite',
    guildId,
    value: '  River Walker  ',
    role: 'owner',
  })
  expect(response.status).toBe(200)
  expect(authority.change).toHaveBeenCalledExactlyOnceWith('verified-account', selected, {
    action: 'invite',
    guildId,
    value: 'River Walker',
  })
})

it('rejects non-JSON and invalid ids before calling the guild domain', async () => {
  expect(
    (await post({ characterId: selected, action: 'accept', subjectId: 'spoofed' })).status,
  ).toBe(400)
  expect(
    (await post({ characterId: selected, action: 'create', value: 'River Ward' }, 'text/plain'))
      .status,
  ).toBe(400)
  expect(authority.change).not.toHaveBeenCalled()
})
