import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))
const mocks = vi.hoisted(() => ({ access: vi.fn(), rpc: vi.fn() }))
vi.mock('@/server/master/master-panel-page-access', () => ({
  requireMasterPanelPageAccess: mocks.access,
}))
vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: () => ({ rpc: mocks.rpc }) }))
vi.mock('@/server/battle/ranked-duel-service', () => ({ isRankedDuelPilotEnabled: () => false }))
vi.mock('@/server/world/world-layout', () => ({ isolaGeography: true }))
vi.mock('@/components/master/master-panel-shell', () => ({
  MasterPanelShell: ({ children }: { children: ReactNode }) => createElement('div', {}, children),
}))
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`)
  },
}))
import MasterRolloutPage from './page'

beforeEach(() => {
  vi.resetAllMocks()
  mocks.access.mockResolvedValue({ actor: { userId: 'owner' }, access: { roles: ['game-owner'] } })
  mocks.rpc.mockResolvedValue({
    data: {
      ranked: 'installed',
      workshop: 'installed',
      professions: 'installed',
      guilds: 'missing',
      nations: 'permission-mismatch',
      parties: 'installed',
      surveys: 'installed',
      vowbond: 'installed',
    },
    error: null,
  })
})

it('requires the Owner role before any database probe', async () => {
  mocks.access.mockResolvedValueOnce({
    actor: { userId: 'staff' },
    access: { roles: ['moderator'] },
  })
  await expect(MasterRolloutPage()).rejects.toThrow('redirect:/master')
  expect(mocks.rpc).not.toHaveBeenCalled()
})

it('reports interface and flag status separately from human acceptance links', async () => {
  const html = renderToStaticMarkup(await MasterRolloutPage())
  expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith('read_master_rollout_readiness_v1', {
    p_user_id: 'owner',
  })
  expect(html).toContain('Interface missing')
  expect(html).toContain('Execution permissions differ from policy')
  expect(html).toContain('Disabled')
  expect(html).toContain('Isola Archipelago')
  expect(html).toContain('Human acceptance requires a recorded playtest decision.')
  expect(html).toContain('#16-mature-closed-alpha-entry')
})

it('keeps evidence visible when the readiness probe is unavailable and respects live authority revocation', async () => {
  mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: 'PGRST202' } })
  const html = renderToStaticMarkup(await MasterRolloutPage())
  expect(html).toContain('Interface checks are unavailable in this environment.')
  expect(html).toContain('Closed Alpha evidence')
  mocks.rpc.mockResolvedValueOnce({ data: null, error: { code: '42501' } })
  await expect(MasterRolloutPage()).rejects.toThrow('redirect:/master')
})
