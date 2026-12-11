import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  selected: vi.fn(),
  read: vi.fn(),
  choose: vi.fn(),
}))
vi.mock('@/server/auth/actor', () => ({ getAuthenticatedActor: mocks.actor }))
vi.mock('@/server/character/selected-character', () => ({ loadSelectedCharacter: mocks.selected }))
vi.mock('@/server/professions/professions-service', () => ({
  readProfessions: mocks.read,
  chooseProfession: mocks.choose,
}))
import { GET, POST } from './route'

const origin = 'https://aurevane.example'
const url = `${origin}/api/character/professions`
const characterId = '11111111-1111-4111-8111-111111111112'
const userId = '11111111-1111-4111-8111-111111111111'
const requestId = '33333333-3333-4333-8333-333333333333'
const command = {
  characterId,
  requestId,
  professionId: 'outfitter',
  expectedApprenticeshipId: null,
  expectedXp: 0,
  confirmSwitch: false,
}
const request = (value: unknown = command, from = origin) =>
  new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: from },
    body: JSON.stringify(value),
  })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.actor.mockResolvedValue({ userId })
  mocks.selected.mockResolvedValue({ id: characterId })
})

it('returns a private view for the selected character', async () => {
  const view = { characterId, options: [], selections: [] }
  mocks.read.mockResolvedValue(view)
  const response = await GET()
  expect(await response.json()).toEqual({ view })
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(mocks.read).toHaveBeenCalledExactlyOnceWith({ userId, characterId })
})

it('passes the exact reviewed selection and XP only for the signed-in owner', async () => {
  const reviewed = {
    ...command,
    expectedApprenticeshipId: requestId,
    expectedXp: 8,
    confirmSwitch: true,
  }
  mocks.choose.mockResolvedValue({ characterId, options: [], selections: [] })
  const response = await POST(request(reviewed))
  expect(response.status).toBe(200)
  expect(mocks.choose).toHaveBeenCalledExactlyOnceWith({ userId, characterId }, reviewed)
})

it('rejects cross-site commands, foreign characters, unknown professions and extra fields', async () => {
  expect((await POST(request(command, 'https://foreign.example'))).status).toBe(403)
  expect((await POST(request({ ...command, characterId: userId }))).status).toBe(409)
  expect((await POST(request({ ...command, professionId: 'merchant' }))).status).toBe(400)
  expect((await POST(request({ ...command, expectedXp: -1 }))).status).toBe(400)
  expect((await POST(request({ ...command, xp: 100000 }))).status).toBe(400)
  expect(mocks.choose).not.toHaveBeenCalled()
})
