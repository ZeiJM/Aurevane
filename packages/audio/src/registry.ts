import type { RoutedAudioChannel } from './settings'
import { skillFxAudioAssets } from './skill-fx'

export type AudioAssetStatus = 'requested' | 'candidate' | 'approved'
export type AudioAssetKind = 'music' | 'ambience' | 'sfx' | 'ui'
export type AudioPreload = 'none' | 'metadata' | 'auto'

export interface AudioAssetDescriptor {
  id: string
  kind: AudioAssetKind
  channel: RoutedAudioChannel
  status: AudioAssetStatus
  requestId: string
  src?: string
  loop: boolean
  preload: AudioPreload
}

const invocationCues = [
  'salvaged-time',
  'living-script',
  'lifestream',
  'soul-chambers',
  'interpose',
  'sovereigns-blades',
  'titan-form',
  'unending-world',
  'borrowed-time',
  'forbidden-script',
  'final-testament',
  'fractured-mortality',
  'split-moment-heaven',
  'split-moment-earth',
  'executioners-blade',
  'hollow-form',
  'inverted-world',
  'soul-reversal',
] as const

const AUDIO_ASSETS = [
  ...skillFxAudioAssets,
  ...invocationCues.map((cue) => ({
    id: `incarnation.${cue}.audio.v1`,
    kind: 'sfx' as const,
    channel: 'sfx' as const,
    status: 'approved' as const,
    requestId: 'AUDIO-INCARNATIONS-20261210',
    src: `/media/audio/sfx/incarnations/${cue}-v01.ogg`,
    loop: false,
    preload: 'none' as const,
  })),
  {
    id: 'music.foundation.title',
    kind: 'music',
    channel: 'music',
    status: 'requested',
    requestId: 'AUDIO-MUS-001',
    loop: true,
    preload: 'none',
  },
  {
    id: 'music.character-creation',
    kind: 'music',
    channel: 'music',
    status: 'requested',
    requestId: 'AUDIO-MUS-002',
    loop: true,
    preload: 'none',
  },
  {
    id: 'ambience.foundation.world',
    kind: 'ambience',
    channel: 'ambience',
    status: 'requested',
    requestId: 'AUDIO-AMB-001',
    loop: true,
    preload: 'none',
  },
] as const satisfies readonly AudioAssetDescriptor[]

export type AudioAssetId = (typeof AUDIO_ASSETS)[number]['id']

export const audioAssetRegistry: ReadonlyMap<string, AudioAssetDescriptor> = new Map(
  AUDIO_ASSETS.map((asset) => [asset.id, asset]),
)

export function getAudioAsset(id: AudioAssetId): AudioAssetDescriptor {
  const asset = audioAssetRegistry.get(id)
  if (!asset) {
    throw new Error(`Unknown AUREVANE audio asset: ${id}`)
  }

  return asset
}

export function validateAudioRegistry(entries: readonly AudioAssetDescriptor[]): string[] {
  const errors: string[] = []
  const seen = new Set<string>()

  for (const asset of entries) {
    if (seen.has(asset.id)) {
      errors.push(`Duplicate audio asset id: ${asset.id}`)
    }
    seen.add(asset.id)

    if (!asset.requestId.trim()) {
      errors.push(`Audio asset ${asset.id} is missing a request id.`)
    }

    if ((asset.status === 'approved' || asset.status === 'candidate') && !asset.src?.trim()) {
      errors.push(
        `${asset.status === 'approved' ? 'Approved' : 'Candidate'} audio asset ${asset.id} is missing a runtime source.`,
      )
    }

    if (asset.status === 'requested' && asset.src) {
      errors.push(`Requested audio asset ${asset.id} must not pretend to have a runtime source.`)
    }
  }

  return errors
}

export function validateRegisteredAudioAssets(): string[] {
  return validateAudioRegistry(AUDIO_ASSETS)
}
