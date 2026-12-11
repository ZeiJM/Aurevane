import { afterEach, expect, it, vi } from 'vitest'
import { getOptionalPublicSupabaseConfig } from '@/lib/supabase/config'
import { incarnationTrialsEnabled } from './incarnation-store'

vi.mock('server-only', () => ({}))
vi.mock('@/lib/supabase/admin', () => ({ createSupabaseAdminClient: vi.fn() }))
vi.mock('@/lib/supabase/config', () => ({ getOptionalPublicSupabaseConfig: vi.fn() }))

afterEach(() => vi.unstubAllEnvs())

it.each([
  ['local', undefined, true],
  ['staging', undefined, true],
  ['production', undefined, false],
  ['production', '0', false],
  ['production', '1', true],
  [null, '1', false],
] as const)('gates %s Incarnation trials with setting %s', (environment, setting, expected) => {
  vi.mocked(getOptionalPublicSupabaseConfig).mockReturnValue(
    environment ? { environment, url: 'https://example.test', publishableKey: 'test-key' } : null,
  )
  vi.stubEnv('AUREVANE_INCARNATION_TRIALS', setting)

  expect(incarnationTrialsEnabled()).toBe(expected)
})
