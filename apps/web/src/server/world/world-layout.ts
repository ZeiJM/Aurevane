import 'server-only'

import { buildArchipelagoAtlas } from '@/world/archipelago-atlas'
import { atlasSectors } from '@/world/atlas'

// Activate only after the versioned geometry and ferry migrations are installed
// in the same environment. Existing deployments retain their published chart.
export const isolaGeography = process.env.AUREVANE_WORLD_GEOGRAPHY === 'isola-archipelago-v1'

let archipelago: ReturnType<typeof buildArchipelagoAtlas> | undefined
export function isolaAtlas() {
  if (!isolaGeography) return
  return (archipelago ??= buildArchipelagoAtlas())
}

export function worldAtlasSectors() {
  return isolaAtlas()?.sectors ?? atlasSectors()
}

let byId: Map<string, ReturnType<typeof worldAtlasSectors>[number]> | undefined
export function worldAtlasSector(id: string) {
  byId ??= new Map(worldAtlasSectors().map((sector) => [sector.id, sector]))
  return byId.get(id)
}
