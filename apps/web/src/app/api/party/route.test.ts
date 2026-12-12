import { beforeEach, expect, it, vi } from 'vitest'
import { AurevaneError } from '@aurevane/game-core/errors'

vi.mock('server-only', () => ({}))
const { actor, selected, rpc } = vi.hoisted(() => ({
  actor: vi.fn(),
  selected: vi.fn(),
  rpc: vi.fn(),
}))
vi.mock('@/server/auth/actor', () => ({ getAuthenticatedActor: actor }))
vi.mock('@/server/character/selected-character', () => ({ loadSelectedCharacter: selected }))
vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => ({ rpc }) }))

import { GET, POST } from './route'

const characterId = '00000000-0000-4000-8000-000000000001'
const otherId = '00000000-0000-4000-8000-000000000002'
const partyId = '00000000-0000-4000-8000-000000000003'
const view = { party: null, otherCharacterName: null, otherCharacterPartyId: null, invitations: [] }

function request(character: string, body?: object) {
  return new Request('https://example.test/api/party', {
    method: body ? 'POST' : 'GET',
    headers: { 'X-Aurevane-Party-Character': character },
    body: body ? JSON.stringify(body) : undefined,
  })
}

beforeEach(() => {
  actor.mockReset().mockResolvedValue({ userId: 'owner' })
  selected.mockReset().mockResolvedValue({ id: characterId })
  rpc.mockReset().mockResolvedValue({ data: view, error: null })
})

it('reads a private board with identity from the verified actor and selected character', async () => {
  const response = await GET(request(characterId))
  expect(response.status).toBe(200)
  expect(response.headers.get('Cache-Control')).toBe('private, no-store')
  expect(await response.json()).toEqual(view)
  expect(rpc).toHaveBeenCalledExactlyOnceWith('read_party_v1', {
    p_user_id: 'owner',
    p_character_id: characterId,
  })
})

it('blocks stale tabs and signed-out users before reading or applying commands', async () => {
  expect((await GET(request(otherId))).status).toBe(409)
  expect((await POST(request(otherId, { action: 'create' }))).status).toBe(409)
  actor.mockRejectedValueOnce(new AurevaneError('UNAUTHENTICATED', 'Sign in.'))
  expect((await GET(request(characterId))).status).toBe(401)
  expect(rpc).not.toHaveBeenCalled()
})

it('normalizes an exact friend name and ignores unsolicited browser actor fields', async () => {
  const response = await POST(
    request(characterId, {
      action: 'invite',
      partyId,
      name: '  Edda  O’Vale  ',
      characterId: otherId,
      userId: 'forged',
    }),
  )
  expect(response.status).toBe(200)
  expect(rpc).toHaveBeenCalledExactlyOnceWith(
    'update_party_v1',
    expect.objectContaining({
      p_user_id: 'owner',
      p_character_id: characterId,
      p_target_name_key: 'eddaovale',
    }),
  )
})

it('rejects malformed and launch actions at the boundary and maps stale check errors', async () => {
  expect((await POST(request(characterId, { action: 'launch', partyId }))).status).toBe(400)
  expect(
    (
      await POST(
        request(characterId, { action: 'ready', partyId, checkId: otherId, ready: 'true' }),
      )
    ).status,
  ).toBe(400)
  expect(rpc).not.toHaveBeenCalled()
  rpc.mockResolvedValueOnce({ data: null, error: { message: 'PARTY_READY_CHANGED' } })
  const response = await POST(
    request(characterId, { action: 'ready', partyId, checkId: otherId, ready: true }),
  )
  expect(response.status).toBe(409)
  expect(await response.json()).toMatchObject({ error: { code: 'STALE_VERSION' } })
})
