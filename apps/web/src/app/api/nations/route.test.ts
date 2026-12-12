import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  selected: vi.fn(),
  gameplay: vi.fn(),
  commit: vi.fn(),
}))
vi.mock('@/server/auth/actor', () => ({ getAuthenticatedActor: mocks.actor }))
vi.mock('@/server/character/selected-character', () => ({ loadSelectedCharacter: mocks.selected }))
vi.mock('@/server/account/active-game-session', () => ({
  assertGameplayMutationAllowed: mocks.gameplay,
}))
vi.mock('@/server/nations/nations-service', () => ({ commitNationChoice: mocks.commit }))
import { POST } from './route'

const request = (body: object, contentType = 'application/json') =>
  new Request('https://example.test/api/nations', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: JSON.stringify(body),
  })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.actor.mockResolvedValue({ userId: 'account' })
  mocks.selected.mockResolvedValue({ id: 'selected' })
  mocks.commit.mockResolvedValue({ version: 1, status: 'pledged' })
})

it('uses account and character from the authenticated session, with both optimistic versions', async () => {
  const result = await POST(
    request({
      characterId: 'selected',
      userId: 'untrusted-account',
      action: 'pledge',
      expectedVersion: 0,
      nationId: 'fixture-nation',
      nationVersion: 3,
    }),
  )
  expect(result.status).toBe(200)
  expect(result.headers.get('cache-control')).toBe('private, no-store')
  expect(mocks.gameplay).toHaveBeenCalledWith('account')
  expect(mocks.commit).toHaveBeenCalledWith({ userId: 'account', characterId: 'selected' }, 0, {
    action: 'pledge',
    nationId: 'fixture-nation',
    nationVersion: 3,
  })
})

it('refuses a stale tab for a different character and never sends its mutation', async () => {
  expect(
    (await POST(request({ characterId: 'previous', action: 'defer', expectedVersion: 0 }))).status,
  ).toBe(409)
  expect(mocks.gameplay).not.toHaveBeenCalled()
  expect(mocks.commit).not.toHaveBeenCalled()
})

it('rejects invalid, non-JSON, or unselected requests', async () => {
  const defer = { characterId: 'selected', action: 'defer', expectedVersion: 0 }
  expect((await POST(request({ ...defer, nationId: 'fixture-nation' }))).status).toBe(400)
  expect((await POST(request(defer, 'text/plain'))).status).toBe(400)
  mocks.selected.mockResolvedValueOnce(null)
  expect((await POST(request(defer))).status).toBe(403)
  expect(mocks.commit).not.toHaveBeenCalled()
})
