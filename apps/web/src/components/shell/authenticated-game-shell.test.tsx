import { createElement, type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@aurevane/ui', () => ({ Kicker: () => null, Surface: () => null }))
vi.mock('@/components/character/character-identity-card', () => ({
  CharacterIdentityCard: ({ imageUrl }: { imageUrl?: string }) =>
    createElement('img', { src: imageUrl ?? 'built-in-portrait.webp', alt: '' }),
}))
vi.mock('@/components/character/character-portrait-image', () => ({
  CharacterPortraitImage: ({ imageUrl }: { imageUrl?: string }) =>
    createElement('img', { src: imageUrl ?? 'built-in-portrait.webp', alt: '' }),
}))
vi.mock('@/media/character', () => ({ getStarterPortraitImageAssetId: () => 'starter' }))
vi.mock('@/server/auth/actor', () => ({
  getAuthenticatedActor: async () => ({ userId: 'user-1' }),
}))
vi.mock('@/server/account/active-game-session', () => ({
  getActiveBattleForUser: vi.fn(async () => null),
  getActiveSpectatingForUser: async () => null,
}))
vi.mock('@/server/character/selected-character', () => ({
  loadSelectedCharacter: async () => ({
    id: 'character-1',
    name: 'Zei',
    level: 3,
    portraitRef: 'starter',
  }),
}))
vi.mock('@/server/character/character-profile-display-service', () => ({
  loadCharacterProfileDisplay: vi.fn(),
}))
vi.mock('@/server/character/character-identity-rail-context', () => ({
  loadCharacterIdentityRailContext: vi.fn(),
}))
vi.mock('./authenticated-shell-presentation', () => ({
  AuthenticatedShellPresentation: () => null,
}))

import { AuthenticatedShellFrame } from './authenticated-game-shell'
import { getActiveBattleForUser } from '@/server/account/active-game-session'
import { loadCharacterProfileDisplay } from '@/server/character/character-profile-display-service'

import { loadCharacterIdentityRailContext } from '@/server/character/character-identity-rail-context'

describe('portrait loading in the authenticated shell', () => {
  beforeEach(() => {
    vi.mocked(loadCharacterProfileDisplay).mockReset().mockResolvedValue({ imageUrl: null })
    vi.mocked(loadCharacterIdentityRailContext)
      .mockReset()
      .mockResolvedValue(null as never)
  })

  it('waits for the shared identity read and reuses its portrait on navigation or refresh', async () => {
    const imageUrl = 'https://portraits.example/zei.gif'
    let resolveIdentity!: (
      value: Awaited<ReturnType<typeof loadCharacterIdentityRailContext>>,
    ) => void
    vi.mocked(loadCharacterIdentityRailContext).mockReturnValueOnce(
      new Promise((resolve) => {
        resolveIdentity = resolve
      }),
    )
    let settled = false
    const pendingShell = AuthenticatedShellFrame({ children: null }).then((shell) => {
      settled = true
      return shell
    })
    await vi.waitFor(() => {
      expect(loadCharacterIdentityRailContext).toHaveBeenCalled()
    })
    expect(settled).toBe(false)
    expect(loadCharacterProfileDisplay).not.toHaveBeenCalled()
    resolveIdentity({ imageUrl } as Awaited<ReturnType<typeof loadCharacterIdentityRailContext>>)
    const shell = await pendingShell
    expect(shell.props.character).toMatchObject({ id: 'character-1', name: 'Zei' })
    const portrait = renderToStaticMarkup(shell.props.characterPortrait as ReactElement)
    expect(portrait).toContain(imageUrl)
    expect(portrait).not.toContain('data-portrait-pending')
    expect(portrait).not.toContain('built-in-portrait.webp')
  })

  it('keeps the resolved custom portrait if the character summary cannot load', async () => {
    vi.mocked(loadCharacterProfileDisplay).mockResolvedValueOnce({
      imageUrl: 'https://portraits.example/zei.webp',
    })
    vi.mocked(loadCharacterIdentityRailContext).mockRejectedValueOnce(new Error('unavailable'))
    const shell = await AuthenticatedShellFrame({ children: null })
    expect(renderToStaticMarkup(shell.props.characterPortrait as ReactElement)).toContain(
      'https://portraits.example/zei.webp',
    )
  })

  it('overlaps the character identity read with the active session lookup', async () => {
    vi.useFakeTimers()
    try {
      vi.mocked(getActiveBattleForUser).mockImplementationOnce(async () => {
        await new Promise((resolve) => setTimeout(resolve, 120))
        return {
          battleSessionId: 'session-1',
          battleId: 'battle-1',
          lifecycle: 'active',
          updatedAt: '2026-12-08T00:00:00Z',
          isPvp: false,
        }
      })
      vi.mocked(loadCharacterIdentityRailContext).mockImplementationOnce(async () => {
        await new Promise((resolve) => setTimeout(resolve, 80))
        return {
          imageUrl: 'https://portraits.example/zei.webp',
          maxHp: 103,
          maxMp: 73,
        } as Awaited<ReturnType<typeof loadCharacterIdentityRailContext>>
      })

      let rendered: Awaited<ReturnType<typeof AuthenticatedShellFrame>> | undefined
      const render = AuthenticatedShellFrame({ children: null }).then((frame) => {
        rendered = frame
      })
      try {
        await vi.advanceTimersByTimeAsync(119)
        expect(rendered).toBeUndefined()
        await vi.advanceTimersByTimeAsync(1)
        expect(rendered?.props).toMatchObject({
          activeSessionHref: '/game/battle/session-1',
          activeSessionLabel: 'Return to Active Battle',
          characterResources: { maxHp: 103, maxMp: 73 },
        })
      } finally {
        await vi.runAllTimersAsync()
        await render
      }
    } finally {
      vi.useRealTimers()
    }
  })

  it('uses the authored starter portrait after cosmetic data is unavailable', async () => {
    vi.mocked(loadCharacterProfileDisplay).mockRejectedValueOnce(new Error('unavailable'))
    const shell = await AuthenticatedShellFrame({ children: null })
    expect(renderToStaticMarkup(shell.props.characterPortrait as ReactElement)).toContain(
      '/api/media/appearance/7/human-f-0001.v1/neutral.svg',
    )
  })

  it('does not load the unused roaming rail on the battlefield', async () => {
    const shell = await AuthenticatedShellFrame({ children: null, layout: 'battlefield' })
    expect(shell.props.characterResources).toBeNull()
    expect(loadCharacterIdentityRailContext).not.toHaveBeenCalled()
  })
})
