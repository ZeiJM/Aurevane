import { afterEach, expect, it, vi } from 'vitest'

const hooks = vi.hoisted(() => ({ effects: [] as (() => unknown)[] }))
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useEffect: (callback: () => unknown) => hooks.effects.push(callback),
}))

import { BattleFeedbackAssist } from './battle-feedback-assist'

afterEach(() => {
  hooks.effects.length = 0
  vi.unstubAllGlobals()
})

it('leaves refined battlefield target and portrait rendering to its native owner', () => {
  const owner = { dataset: { battleLayout: 'refined' } }
  const battlefield = {
    querySelectorAll: vi.fn(() => []),
    closest: (selector: string) => (selector === '[data-battle-layout="refined"]' ? owner : null),
  }
  const querySelectorAll = vi.fn(() => [])
  vi.stubGlobal('HTMLElement', class {})
  vi.stubGlobal(
    'MutationObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  vi.stubGlobal('document', {
    body: {},
    querySelector: (selector: string) => (selector === '#battlefield' ? battlefield : null),
    querySelectorAll,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })

  BattleFeedbackAssist({ playerName: 'Rook' })
  const dispose = hooks.effects[0]!() as () => void
  expect(battlefield.querySelectorAll).not.toHaveBeenCalled()
  expect(querySelectorAll.mock.calls.flat()).not.toContain(
    '#battlefield button[aria-label^="Tile "]',
  )
  dispose()
})
