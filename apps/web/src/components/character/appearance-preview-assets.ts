import { authoredAppearanceSource } from '@/appearance/appearance-authored-catalog'
import {
  APPEARANCE_EXPRESSIONS,
  compileAppearanceManifest,
  type AppearanceBlueprint,
  type AppearanceManifest,
  type AppearanceExpression,
} from '@/appearance/appearance-manifest'

/** Like the Core 4 character media cache, reuse pending and completed requests
 * for identical immutable assets. A load failure must never poison the cache. */
export function createAppearancePreviewCache(load: (src: string) => Promise<void>, limit = 28) {
  const assets = new Map<string, Promise<void>>()
  return (src: string) => {
    const pending = assets.get(src)
    if (pending) {
      assets.delete(src)
      assets.set(src, pending)
      return pending
    }
    const request = load(src)
    assets.set(src, request)
    if (assets.size > limit) assets.delete(assets.keys().next().value!)
    void request.catch(() => {
      if (assets.get(src) === request) assets.delete(src)
    })
    return request
  }
}

const loadPreviewAsset = createAppearancePreviewCache(
  (src) =>
    new Promise<void>((resolve, reject) => {
      const image = new Image()
      image.onload = () => {
        image.onload = image.onerror = null
        if (typeof image.decode === 'function') void image.decode().then(resolve, reject)
        else resolve()
      }
      image.onerror = () => {
        image.onload = image.onerror = null
        reject(new Error('The preview is incomplete. Try again.'))
      }
      image.src = src
    }),
)

export function appearancePreviewAsset(
  manifest: AppearanceManifest,
  asset: AppearanceExpression | 'icon',
) {
  // Use the same immutable file that the canonical portrait URL redirects to.
  if (manifest.blueprint.v === 7)
    return `${authoredAppearanceSource(manifest.blueprint)}/${asset}.webp`
  return asset === 'icon' ? manifest.icon : manifest.portraits[asset]
}

export async function loadAppearanceCandidate(blueprint: AppearanceBlueprint) {
  const manifest = compileAppearanceManifest(blueprint)
  if (blueprint.v === 6 && blueprint.modular) {
    await Promise.all([manifest.neutralUrl, manifest.motionAtlas].map(loadPreviewAsset))
    return manifest
  }
  const images = new Set([
    ...APPEARANCE_EXPRESSIONS.map((asset) => appearancePreviewAsset(manifest, asset)),
    appearancePreviewAsset(manifest, 'icon'),
    manifest.atlas,
    manifest.motionAtlas,
  ])
  await Promise.all([...images].map(loadPreviewAsset))
  return manifest
}
