import { afterEach, describe, expect, it, vi } from 'vitest'
import { isBattleShortcutBlocked } from './battle-keyboard-scope'

// Node has no DOM. The document adapter contains only the open reading surface being tested.
function openSurface(selector: string) {
  vi.stubGlobal('HTMLElement', class {})
  vi.stubGlobal('document', {
    querySelector: (query: string) =>
      query.split(',').some((part) => part.trim() === selector) ? {} : null,
  })
}
afterEach(() => vi.unstubAllGlobals())
describe('combat shortcuts while reading', () => {
  it.each([
    '[role="dialog"][aria-modal="true"]',
    'dialog[open]',
    '[data-battle-info-panel]',
    '[data-battle-preview-info][open]',
    '[data-battle-chronicle-detail-open]',
    '[data-battle-terrain-view]',
    '[data-battle-mobile-workspace="chat"]',
    '[data-battle-mobile-workspace="log"]',
  ])('blocks actions with %s open even when focus stays on the battlefield', (surface) => {
    openSurface(surface)
    expect(isBattleShortcutBlocked(null)).toBe(true)
  })
})

describe('closed information trigger focus', () => {
  it.each(['Digit4', 'KeyW', 'ArrowRight', 'Escape'])(
    'does not trap %s on a closed effect trigger',
    (code) => {
      class Trigger {
        isContentEditable = false
        closest(selector: string) {
          return selector.includes('[data-battle-effect-trigger]') ? this : null
        }
      }
      vi.stubGlobal('document', { querySelector: () => null })
      vi.stubGlobal('HTMLElement', Trigger)
      vi.stubGlobal('HTMLInputElement', class {})
      vi.stubGlobal('HTMLTextAreaElement', class {})
      vi.stubGlobal('HTMLSelectElement', class {})
      expect(isBattleShortcutBlocked(new Trigger() as unknown as EventTarget, code)).toBe(false)
    },
  )
  it('allows numbered commands after closing information while retaining native Space activation', () => {
    class Trigger {
      isContentEditable = false
      closest(selector: string) {
        return selector.includes('[data-battle-info-trigger]') ||
          selector.includes('[data-battle-preview-info]')
          ? this
          : null
      }
    }
    vi.stubGlobal('document', { querySelector: () => null })
    vi.stubGlobal('HTMLElement', Trigger)
    vi.stubGlobal('HTMLInputElement', class {})
    vi.stubGlobal('HTMLTextAreaElement', class {})
    vi.stubGlobal('HTMLSelectElement', class {})
    const trigger = new Trigger() as unknown as EventTarget
    expect(isBattleShortcutBlocked(trigger, 'Digit9')).toBe(false)
    expect(isBattleShortcutBlocked(trigger, 'Space')).toBe(true)
    expect(isBattleShortcutBlocked(trigger, 'Enter')).toBe(true)
  })
})

it('lets the facing buttons use directional hotkeys without dismissing the preview lane', () => {
  class FacingControl {
    isContentEditable = false
    closest(selector: string) {
      return ['[data-battle-preview-lane]', '[data-battle-facing-choice]'].includes(selector)
        ? this
        : null
    }
  }
  vi.stubGlobal('document', { querySelector: () => null })
  vi.stubGlobal('HTMLElement', FacingControl)
  vi.stubGlobal('HTMLInputElement', class {})
  vi.stubGlobal('HTMLTextAreaElement', class {})
  vi.stubGlobal('HTMLSelectElement', class {})
  expect(isBattleShortcutBlocked(new FacingControl() as unknown as EventTarget, 'KeyD')).toBe(false)
})

describe('forecast lane focus', () => {
  it.each(['ArrowRight', 'ArrowLeft', 'KeyD', 'Space', 'Digit4'])(
    'keeps %s inside a scrollable reading lane',
    (code) => {
      class ForecastLane {
        isContentEditable = false
        closest(selector: string) {
          return selector.includes('[data-battle-preview-lane]') ? this : null
        }
      }
      vi.stubGlobal('document', { querySelector: () => null })
      vi.stubGlobal('HTMLElement', ForecastLane)
      vi.stubGlobal('HTMLInputElement', class {})
      vi.stubGlobal('HTMLTextAreaElement', class {})
      vi.stubGlobal('HTMLSelectElement', class {})
      expect(isBattleShortcutBlocked(new ForecastLane() as unknown as EventTarget, code)).toBe(true)
    },
  )
})

describe.each(['[data-battle-log-reader]', '[data-battle-inline-log]'])(
  'inline Battle Log focus within %s',
  (surface) => {
    it.each(['ArrowRight', 'KeyW', 'Space', 'Enter', 'Digit4'])(
      'keeps %s within log reading controls instead of dispatching combat',
      (code) => {
        class LogControl {
          isContentEditable = false
          closest(selector: string) {
            return selector.includes(surface) ? this : null
          }
        }
        vi.stubGlobal('document', { querySelector: () => null })
        vi.stubGlobal('HTMLElement', LogControl)
        vi.stubGlobal('HTMLInputElement', class {})
        vi.stubGlobal('HTMLTextAreaElement', class {})
        vi.stubGlobal('HTMLSelectElement', class {})
        expect(isBattleShortcutBlocked(new LogControl() as unknown as EventTarget, code)).toBe(true)
      },
    )
  },
)
