import type { CSSProperties } from 'react'

const scenes = {
  'arcane-lake': '/media/art/battle/arcane-lake-terrace-v01.webp',
  'spellwater-flats': '/media/art/battle/spellwater-flats-arena-v01.webp',
  'frostmere-shelf': '/media/art/battle/frostmere-shelf-arena-v01.webp',
  'emberreach-shelf': '/media/art/battle/emberreach-shelf-arena-v01.webp',
  'hollow-coast': '/media/art/battle/hollow-coast-estuary-arena-v01.webp',
  'glasswind-flats': '/media/art/battle/glasswind-dunes-arena-v01.webp',
  'starfall-pass': '/media/art/battle/starfall-heath-arena-v01.webp',
  'umbral-march': '/media/art/battle/umbral-shale-arena-v01.webp',
  asterwake: '/media/art/battle/asterwake-goldshore-arena-v01.webp',
} as const

export type BattlefieldSceneryId = keyof typeof scenes

const worldScenes: Readonly<Record<string, BattlefieldSceneryId>> = {
  'aureth-crown': 'arcane-lake',
  'verdant-expanse': 'spellwater-flats',
  frostmere: 'frostmere-shelf',
  emberreach: 'emberreach-shelf',
  'hollow-coast': 'hollow-coast',
  'glasswind-desert': 'glasswind-flats',
  'starfall-highlands': 'starfall-pass',
  'umbral-march': 'umbral-march',
  asterwake: 'asterwake',
}

const hallScenes = [
  'arcane-lake',
  'spellwater-flats',
  'frostmere-shelf',
  'emberreach-shelf',
] as const satisfies readonly BattlefieldSceneryId[]

/** Store a public art key at encounter creation. Private regions share one scene. */
export function worldBattlefieldScenery(
  sector: { regionId: string; warpedTheme?: string } | null,
): BattlefieldSceneryId {
  if (sector?.warpedTheme) return 'umbral-march'
  if (sector && Object.hasOwn(worldScenes, sector.regionId)) return worldScenes[sector.regionId]!
  return 'arcane-lake'
}

/** The session ID gives each new Hall fight a stable draw shared by every viewer. */
export function battlefieldSceneryId(
  sessionId: string,
  choice?: BattlefieldSceneryId,
  worldOrigin?: 'npc' | 'realm',
): BattlefieldSceneryId {
  if (choice && Object.hasOwn(scenes, choice)) return choice
  if (worldOrigin) return worldOrigin === 'realm' ? 'umbral-march' : 'arcane-lake'
  let seed = 2166136261
  for (let i = 0; i < sessionId.length; i++) {
    seed = Math.imul(seed ^ sessionId.charCodeAt(i), 16777619)
  }
  return hallScenes[(seed >>> 0) % hallScenes.length]!
}

export function battlefieldSceneryStyle(id: BattlefieldSceneryId): CSSProperties {
  return { '--av-current-battlefield': `url("${scenes[id]}")` } as CSSProperties
}
