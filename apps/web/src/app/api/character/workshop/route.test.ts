import { beforeEach, expect, it, vi } from 'vitest'
import { AurevaneError } from '@aurevane/game-core/errors'

const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  selected: vi.fn(),
  read: vi.fn(),
  craft: vi.fn(),
}))
vi.mock('@/server/auth/actor', () => ({ getAuthenticatedActor: mocks.actor }))
vi.mock('@/server/character/selected-character', () => ({ loadSelectedCharacter: mocks.selected }))
vi.mock('@/server/workshop/workshop-service', () => ({
  readCharacterWorkshop: mocks.read,
  craftCharacterWorkshopRecipe: mocks.craft,
}))
import { GET, POST } from './route'

const origin = 'https://aurevane.example'
const url = `${origin}/api/character/workshop`
const characterId = '11111111-1111-4111-8111-111111111112'
const other = '22222222-2222-4222-8222-222222222222'
const userId = '11111111-1111-4111-8111-111111111111'
const command = {
  characterId,
  requestId: '33333333-3333-4333-8333-333333333333',
  recipeId: 'field-mender-salve',
  recipeVersion: 1,
  quote: '0'.repeat(32),
  expectedRevision: 6,
}
const request = (value: unknown = command, source = origin, contentType = 'application/json') =>
  new Request(url, {
    method: 'POST',
    headers: { 'Content-Type': contentType, Origin: source },
    body: JSON.stringify(value),
  })

beforeEach(() => {
  vi.resetAllMocks()
  mocks.actor.mockResolvedValue({ userId })
  mocks.selected.mockResolvedValue({ id: characterId })
})

it('reads the selected character recipe view with private response headers', async () => {
  const view = { revision: 6, characterId, recipes: [] }
  mocks.read.mockResolvedValue(view)
  const response = await GET(new Request(url))
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(await response.json()).toEqual({ view })
  expect(mocks.read).toHaveBeenCalledExactlyOnceWith({ userId, characterId })
})

it('passes one reviewed intent to the server-owned character scope and returns the receipt', async () => {
  const result = {
    receipt: {
      requestId: command.requestId,
      outputName: 'Mender Salve',
      quantity: 3,
      replayed: true,
    },
  }
  mocks.craft.mockResolvedValue(result)
  const response = await POST(request())
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(await response.json()).toEqual(result)
  expect(mocks.craft).toHaveBeenCalledExactlyOnceWith({ userId, characterId }, command)
})

it('rejects foreign origins and cross-site form content before touching character state', async () => {
  expect((await POST(request(command, 'https://foreign.example'))).status).toBe(403)
  expect((await POST(request(command, origin, 'text/plain'))).status).toBe(400)
  expect(mocks.actor).not.toHaveBeenCalled()
  expect(mocks.craft).not.toHaveBeenCalled()
})

it('rejects forged quantities, output identities, invalid revisions, and substituted characters', async () => {
  expect((await POST(request({ ...command, userId: other }))).status).toBe(400)
  expect((await POST(request({ ...command, outputItemId: 'sunsplitter' }))).status).toBe(400)
  expect((await POST(request({ ...command, outputQuantity: 9999 }))).status).toBe(400)
  expect((await POST(request({ ...command, expectedRevision: -1 }))).status).toBe(400)
  expect((await POST(request({ ...command, characterId: other }))).status).toBe(409)
  expect(mocks.craft).not.toHaveBeenCalled()
})

it('keeps unauthenticated and stale requests out of settlement', async () => {
  mocks.actor.mockRejectedValueOnce(new AurevaneError('UNAUTHENTICATED', 'Sign in.'))
  expect((await POST(request())).status).toBe(401)
  expect(mocks.craft).not.toHaveBeenCalled()
  mocks.craft.mockRejectedValueOnce(new AurevaneError('STALE_VERSION', 'Review the latest recipe.'))
  const response = await POST(request())
  expect(response.status).toBe(409)
  expect(await response.json()).toEqual({
    error: { code: 'STALE_VERSION', message: 'Review the latest recipe.' },
  })
})
