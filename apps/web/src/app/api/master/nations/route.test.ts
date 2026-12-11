import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  selected: vi.fn(),
  access: vi.fn(),
  sector: vi.fn(),
  publish: vi.fn(),
  campaign: vi.fn(),
}))
vi.mock('@/server/auth/actor', () => ({ getAuthenticatedActor: mocks.actor }))
vi.mock('@/server/character/selected-character', () => ({ loadSelectedCharacter: mocks.selected }))
vi.mock('@/server/master/staff-access-server', () => ({
  createServerMasterPanelStaffAccessService: () => ({ readAccess: mocks.access }),
}))
vi.mock('@/server/world/world-layout', () => ({ worldAtlasSector: mocks.sector }))
vi.mock('@/server/nations/nations-service', () => ({
  publishNation: mocks.publish,
  publishNationCampaign: mocks.campaign,
}))
import { POST } from './route'

const id = '00000000-0000-4000-8000-000000000001'
const request = (body: object) =>
  new Request('https://example.test/api/master/nations', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ characterId: 'selected', ...body }),
  })
const publication = {
  action: 'publish-nation',
  expectedVersion: 0,
  nationId: 'fixture-nation',
  name: 'Fixture Nation',
  values: 'Fixture Values',
  obligations: 'Fixture Obligations',
  representativeId: id,
  sectorId: 'atlas:13:20',
  acceptingPledges: true,
  confirmed: true,
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.actor.mockResolvedValue({ userId: 'owner' })
  mocks.selected.mockResolvedValue({ id: 'selected' })
  mocks.access.mockResolvedValue({ roles: ['game-owner'] })
  mocks.sector.mockReturnValue({
    id: publication.sectorId,
    charted: true,
    name: 'Current public place',
  })
  mocks.publish.mockResolvedValue(1)
  mocks.campaign.mockResolvedValue(id)
})

it('publishes reviewed fields with the current public Atlas identity', async () => {
  expect((await POST(request({ ...publication, place: 'Untrusted label' }))).status).toBe(200)
  expect(mocks.publish).toHaveBeenCalledWith(
    { userId: 'owner', characterId: 'selected' },
    expect.objectContaining({
      place: 'Current public place',
      sectorId: 'atlas:13:20',
      expectedVersion: 0,
    }),
  )
})

it('checks Owner access, approval, selection and chart privacy before any publication', async () => {
  mocks.access.mockResolvedValueOnce({ roles: ['content-editor'] })
  expect((await POST(request(publication))).status).toBe(403)
  expect((await POST(request({ ...publication, confirmed: false }))).status).toBe(400)
  expect((await POST(request({ ...publication, characterId: 'previous' }))).status).toBe(409)
  mocks.sector.mockReturnValueOnce({ ...publication, charted: false })
  expect((await POST(request(publication))).status).toBe(400)
  expect(mocks.publish).not.toHaveBeenCalled()
})

it('links a campaign to a specific scheduled run through the Owner service', async () => {
  const response = await POST(
    request({ action: 'link-world-event', runId: id, goal: 15, confirmed: true }),
  )
  expect(response.status).toBe(200)
  expect(mocks.campaign).toHaveBeenCalledWith({ userId: 'owner', characterId: 'selected' }, id, 15)
})
