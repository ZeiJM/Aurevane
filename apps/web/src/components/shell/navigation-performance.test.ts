import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'

function source(path: string) {
  return readFileSync(resolve(process.cwd(), path), 'utf8')
}

describe('authenticated navigation performance contracts', () => {
  it('keeps Master Panel access off the normal shell render path', () => {
    const shell = source('src/components/shell/authenticated-game-shell.tsx')
    const roster = source('src/app/game/page.tsx')
    const accountMenu = source('src/components/shell/account-menu.tsx')

    expect(shell).not.toContain('createServerMasterPanelStaffAccessService')
    expect(roster).not.toContain('createServerMasterPanelStaffAccessService')
    expect(accountMenu).toContain("fetch('/api/master/access'")
  })

  it('limits current Skill resolution to Nexus and overlaps its independent reads', () => {
    const profile = source('src/app/game/(roaming)/character/page.tsx')
    const nexus = source('src/app/game/(roaming)/nexus/page.tsx')
    for (const page of [profile, nexus]) {
      expect(page).toContain('const disciplineBuildPromise = loadCharacterBuildContext(')
      expect(page).not.toContain('isPv2BuildcraftTestKitEnabled')
      expect(page).not.toContain('pv2TestKitEnabled=')
    }
    expect(profile).not.toContain('resolveCurrentCharacterSkillDetails')
    expect(profile).not.toContain('readCombatEffectTimingPolicy')
    expect(nexus).toMatch(
      /Promise\.allSettled\(\[\s*readCombatEffectTimingPolicy\(\),\s*readCharacterIncarnation\(character\.id\),\s*disciplineBuildPromise,\s*disciplineBuildPromise\.then\(\(build\) =>\s*resolveCurrentCharacterSkillDetails\(build\.disciplineSkills, contentResolver\),\s*\),\s*resolveCurrentSupportActionPresentation\(contentResolver\)/,
    )
  })

  it('disables automatic Link prefetch across the authenticated shell', () => {
    for (const path of [
      'src/components/shell/authenticated-shell-presentation.tsx',
      'src/components/shell/online-presence-link.tsx',
      'src/components/shell/account-menu.tsx',
    ]) {
      const file = source(path)
      const linkCount = file.match(/<Link\b/g)?.length ?? 0
      const disabledPrefetchCount = file.match(/prefetch={false}/g)?.length ?? 0

      expect(linkCount).toBeGreaterThan(0)
      expect(disabledPrefetchCount).toBe(linkCount)
    }
  })

  it('warms only the intended rail destination and exposes immediate navigation feedback', () => {
    const rail = source('src/components/shell/game-rail.tsx')
    expect(rail).toContain('prefetch={!active && warmHref === item.href}')
    expect(rail).toContain('onPointerLeave={clearIntent}')
    expect(rail).toContain('onBlur={clearIntent}')
    expect(rail).toContain('onFocus=')
    expect(rail).toContain('useLinkStatus()')
    expect(rail).toContain('data-nav-pending={pending || undefined}')
  })

  it('uses the scalar online count instead of loading directory rows for the footer', () => {
    const presenceService = source('src/server/presence/character-presence-service.ts')

    expect(presenceService).toContain("supabase.rpc('count_online_characters_v1')")
  })

  it('keeps World inside the persistent roaming shell without nesting another shell', () => {
    const layout = source('src/app/game/(roaming)/layout.tsx')
    const world = source('src/app/game/(roaming)/world/page.tsx')

    expect(layout).toContain('<AuthenticatedShellFrame>')
    expect(world).not.toContain('AuthenticatedShellFrame')
    expect(world).toContain('AuthenticatedGameRecoveryContent')
  })

  it('schedules Atlas travel from authoritative step deadlines instead of fixed polling', () => {
    const workspace = source('src/components/world/world-workspace.tsx')
    const travel = source('src/world/travel.ts')

    expect(workspace).toContain('worldSyncDelayMs')
    expect(workspace).toContain('window.setTimeout')
    expect(workspace).not.toContain('window.setInterval')
    expect(travel).toContain('state.nextStepAt - state.serverNow')
  })

  it('keeps route-only site music changes from broadcasting a new audio context value', () => {
    const audio = source('src/components/audio/audio-provider.tsx')

    expect(audio).toContain('const contextValue = useMemo<AudioContextValue>(')
    expect(audio).toContain('<AudioRuntimeContext.Provider value={contextValue}>')
  })

  it('bounds repeated Atlas client render work', () => {
    const sphere = source('src/components/world/spherical-view.tsx')
    const frames = source('src/lib/scene-frames.ts')

    expect(sphere).toContain('sceneFrames.request(')
    expect(sphere).toContain('sceneFrames.cancel(')
    expect(frames).toContain('requestAnimationFrame(')
    expect(frames).toContain('cancelAnimationFrame(')
  })
})
