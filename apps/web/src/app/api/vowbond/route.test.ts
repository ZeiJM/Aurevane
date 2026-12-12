import { beforeEach, expect, it, vi } from 'vitest'

const authority = vi.hoisted(() => ({
  read: vi.fn(),
  update: vi.fn(),
  profile: vi.fn(),
}))
vi.mock('@/server/auth/actor', () => ({
  getAuthenticatedActor: async () => ({ userId: 'verified-account' }),
}))
vi.mock('@/server/character/selected-character', () => ({
  loadSelectedCharacter: async () => ({ id: selected }),
}))
vi.mock('@/server/social/vowbond-service', () => ({
  loadVowbond: authority.read,
  updateVowbond: authority.update,
  loadVowbondProfileLink: authority.profile,
}))

import { GET as profileGET } from './profile/[characterId]/route'
import { GET, POST } from './route'

const selected = '00000000-0000-4000-8000-000000000001'
const secondary = '00000000-0000-4000-8000-000000000002'
const proposal = '00000000-0000-4000-8000-000000000003'
const empty = { bond: null, friends: [], proposals: [] }
const url = 'https://aurevane.test/api/vowbond'

beforeEach(() => {
  vi.resetAllMocks()
  authority.read.mockResolvedValue(empty)
  authority.update.mockResolvedValue(empty)
})

function request(input: object, contentType = 'application/json') {
  return new Request(url, {
    method: 'POST',
    headers: { 'content-type': contentType },
    body: JSON.stringify(input),
  })
}

it('guards the selected character on both reader and mutation routes', async () => {
  const wrongView = await GET(new Request(`${url}?characterId=${secondary}`))
  const wrongActor = await POST(
    request({ characterId: secondary, action: 'dissolve', subjectId: proposal }),
  )
  expect(wrongView.status).toBe(409)
  expect(wrongActor.status).toBe(409)
  expect(authority.read).not.toHaveBeenCalled()
  expect(authority.update).not.toHaveBeenCalled()

  const current = await GET(new Request(`${url}?characterId=${selected}`))
  expect(current.headers.get('cache-control')).toBe('private, no-store')
  expect(authority.read).toHaveBeenCalledExactlyOnceWith('verified-account', selected)
})

it('requires a real visibility choice and forwards only the authorized intent', async () => {
  const inbound = { characterId: selected, action: 'accept', subjectId: proposal }
  expect((await POST(request(inbound))).status).toBe(400)
  expect((await POST(request({ ...inbound, visible: 'false' }))).status).toBe(400)
  expect((await POST(request({ ...inbound, visible: false }, 'text/plain'))).status).toBe(400)
  const response = await POST(request({ ...inbound, visible: false, userId: 'spoofed' }))
  expect(response.status).toBe(200)
  expect(authority.update).toHaveBeenCalledExactlyOnceWith('verified-account', selected, {
    action: 'accept',
    subjectId: proposal,
    visible: false,
  })
})

it('uses the current viewer to request a single subject’s public relationship', async () => {
  authority.profile.mockResolvedValue(null)
  const response = await profileGET(new Request(`${url}/profile/${secondary}`), {
    params: Promise.resolve({ characterId: secondary }),
  })
  expect(response.status).toBe(200)
  expect(response.headers.get('cache-control')).toBe('private, no-store')
  expect(await response.json()).toEqual({ partner: null })
  expect(authority.profile).toHaveBeenCalledExactlyOnceWith('verified-account', selected, secondary)
})
