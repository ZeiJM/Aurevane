import { describe, expect, it } from 'vitest'

import {
  isRegisteredSkillAudioCueHook,
  isRegisteredSkillIconHook,
  registeredSkillArtworkSource,
  resolveSkillAudioCueHook,
  resolveSkillIconHook,
  skillAudioCueHookOptions,
  skillIconHookOptions,
} from './skill-media-hooks'

describe('Skill media hook registry', () => {
  it('resolves approved icon hooks to real current Skill artwork', () => {
    const icon = resolveSkillIconHook('skill.lifebinder.mend.icon')
    expect(icon).toEqual(
      expect.objectContaining({
        key: 'skill.lifebinder.mend.icon',
        skillId: 'lifebinder.mend',
      }),
    )
    expect(icon?.previewSrc).toBe('/media/art/discipline-skills/lifebinder-mend-painted-v02.webp')
    expect(registeredSkillArtworkSource('lifebinder.mend')).toBe(icon?.previewSrc)
    expect(registeredSkillArtworkSource('lifebinder.vital-sever')).toBe(
      '/media/art/discipline-skills/lifebinder-vital-sever-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('ironfist.rising-fist')).toBe(
      '/media/art/discipline-skills/ironfist-rising-fist-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('aetherist.arc-bolt')).toBe(
      '/media/art/discipline-skills/aetherist-arc-bolt-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('chronist.temporal-bolt')).toBe(
      '/media/art/discipline-skills/chronist-temporal-bolt-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('chronist.stolen-moment')).toBe(
      '/media/art/discipline-skills/chronist-stolen-moment-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('bastion.shield-bash')).toBe(
      '/media/art/discipline-skills/bastion-shield-bash-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('bastion.steady-footing')).toBe(
      '/media/art/discipline-skills/bastion-steady-footing-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('ravager.frenzy')).toBe(
      '/media/art/discipline-skills/ravager-frenzy-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('edgedancer.lunge')).toBe(
      '/media/art/discipline-skills/edgedancer-lunge-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('edgedancer.finishing-thrust')).toBe(
      '/media/art/discipline-skills/edgedancer-finishing-thrust-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('wildwarden.snare')).toBe(
      '/media/art/discipline-skills/wildwarden-snare-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('wildwarden.close-quarry')).toBe(
      '/media/art/discipline-skills/wildwarden-close-quarry-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('runeblade.aether-cut')).toBe(
      '/media/art/discipline-skills/runeblade-aether-cut-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('runeblade.rune-mending')).toBe(
      '/media/art/discipline-skills/runeblade-rune-mending-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('dawnshield.radiant-strike')).toBe(
      '/media/art/discipline-skills/dawnshield-radiant-strike-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('cinderweaver.cinder-bolt')).toBe(
      '/media/art/discipline-skills/cinderweaver-cinder-bolt-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('frostweaver.ice-lance')).toBe(
      '/media/art/discipline-skills/frostweaver-ice-lance-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('stormsinger.arc-spark')).toBe(
      '/media/art/discipline-skills/stormsinger-arc-spark-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('tidecaller.water-lance')).toBe(
      '/media/art/discipline-skills/tidecaller-water-lance-painted-v02.webp',
    )
    expect(registeredSkillArtworkSource('tidecaller.crushing-wave')).toBe(
      '/media/art/discipline-skills/tidecaller-crushing-wave-painted-v02.webp',
    )
    const essence = resolveSkillIconHook('essence.aetherist.aether-nova.icon')
    expect(essence).toEqual(
      expect.objectContaining({
        key: 'essence.aetherist.aether-nova.icon',
        skillId: 'essence.aetherist.aether-nova',
      }),
    )
    expect(essence?.previewSrc).toBe(
      '/media/art/essence-skills/aetherist-aether-nova-anime-v01.webp',
    )
    expect(
      skillIconHookOptions.filter((option) => option.skillId.startsWith('essence.')),
    ).toHaveLength(17)
    expect(isRegisteredSkillIconHook('essence.aetherist.aether-nova.icon')).toBe(true)
    expect(skillIconHookOptions.length).toBeGreaterThan(10)
    expect(isRegisteredSkillIconHook('skill.lifebinder.mend.icon')).toBe(true)
    expect(isRegisteredSkillIconHook('skill.unknown.icon')).toBe(false)
  })

  it('keeps canonical audio hooks registered while distinguishing available runtime audio', () => {
    const ironfist = resolveSkillAudioCueHook('skill.ironfist.breakfall.audio')
    expect(ironfist).toEqual(
      expect.objectContaining({
        key: 'skill.ironfist.breakfall.audio',
        skillId: 'ironfist.breakfall',
        available: true,
        audioFamily: null,
        sampleAssetId: 'audio.skill-fx.v01.082-1',
      }),
    )
    const vanguard = resolveSkillAudioCueHook('skill.vanguard.forceful-strike.audio')
    expect(vanguard).toEqual(
      expect.objectContaining({
        skillId: 'vanguard.forceful-strike',
        available: true,
        audioFamily: null,
        sampleAssetId: 'audio.skill-fx.v01.140-1',
      }),
    )
    expect(skillAudioCueHookOptions).toHaveLength(153)
    expect(skillAudioCueHookOptions.every((option) => option.available)).toBe(true)
    const aetherNova = resolveSkillAudioCueHook('essence.aetherist.aether-nova.audio')
    expect(aetherNova).toEqual(
      expect.objectContaining({
        available: true,
        audioFamily: null,
        sampleAssetId: 'audio.skill-fx.v01.049-1',
      }),
    )
    expect(skillAudioCueHookOptions.length).toBeGreaterThan(10)
    expect(isRegisteredSkillAudioCueHook('skill.vanguard.forceful-strike.audio')).toBe(true)
    expect(isRegisteredSkillAudioCueHook('essence.aetherist.aether-nova.audio')).toBe(true)
    expect(isRegisteredSkillAudioCueHook('skill.unknown.audio')).toBe(false)
  })
})
