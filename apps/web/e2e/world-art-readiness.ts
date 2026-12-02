import { impactSite } from '../src/components/world/map-impact'
import { lavaFallSite } from '../src/components/world/map-surface-art'
import { settlementFloorIndex } from '../src/components/world/map-settlement-floor'
import { expect, type Page } from '@playwright/test'
import {
  hamletFamilyIndex,
  naturalDressing,
  regionalScenery,
  sceneryDressing,
} from '../src/components/world/map-dressing'
import { settlementComposition } from '../src/components/world/map-settlement-composition'
import { worldRenderTerrain } from '../src/components/world/map-render-terrain'
import type { WorldView } from '../src/world/types'
import { townArchitectureArt, crownWallArt } from '../src/components/world/map-town-architecture'
import {
  grandDiscoveryPlacements,
  oceanFeaturePlacements,
} from '../src/components/world/map-grand-discoveries'
import { buildPublicCoasts } from '../src/components/world/map-coast'
import { worldMapArtSource } from '../src/components/world/map-art-source'

/** Decode every sheet used by supplied visible/neighbor ground, not only the current sector. */
export async function waitForWorldArt(page: Page, view: WorldView) {
  const sheets = new Set([
    'terrain-v02',
    'buildings-v03',
    'nature-v02',
    'props-v03',
    'biomes-v02',
    'beauties-v03',
    'regional-ground-v05',
    'living-trees-v02',
    'water-materials-v01',
    'rounded-outcrops-v01',
    'painterly-wildlife-v01',
    'painterly-wildlife-extra-v01',
  ])
  const terrain = worldRenderTerrain(view)
  for (const placement of [
    ...grandDiscoveryPlacements(terrain, view.publicGrandDiscoveries),
    ...oceanFeaturePlacements(
      terrain,
      buildPublicCoasts({ sectors: terrain, atlas: view.atlas }),
      view.atlas,
    ),
  ])
    sheets.add(`${placement.sheet}-${placement.sheet === 'ocean-features' ? 'v01' : 'v02'}`)
  for (const sector of terrain) {
    for (const building of sector.buildings ?? []) {
      const art = crownWallArt(building) ?? townArchitectureArt(sector, building)
      if (art) sheets.add(`${art.sheet}-${art.sheet === 'crown-wall-kit' ? 'v01' : 'v02'}`)
    }
    if (settlementFloorIndex(sector) !== undefined) sheets.add('settlement-floors-v02')
    if (sector.regionId === 'verdant-expanse') sheets.add('verdant-meadow-v04')
    if (sector.townId === 'verdant-expanse') sheets.add('verdant-paving-v02')
    if (sector.regionId === 'umbral-march' && sector.buildings?.length)
      sheets.add('umbral-cardinal-buildings-v01')
    if (sector.warpedTheme) sheets.add('void-ground-v01')
    if (impactSite(sector)) sheets.add('impact-basins-v01')
    if (lavaFallSite(sector)) sheets.add('lavafalls-v01')
    if (sector.landmarks.some((l) => l.kind === 'bridge')) sheets.add('grand-bridges-v01')
    if (sector.landmarks.some((l) => l.sceneryIndex === 4)) {
      sheets.add('waterfalls-v01')
      if (sector.cells.some((c) => c.terrain === 'l')) sheets.add('lavafalls-v01')
    }
    for (const prop of [
      ...sceneryDressing(sector),
      ...naturalDressing(sector),
      ...regionalScenery(sector),
      ...settlementComposition(sector),
    ])
      sheets.add(`${prop.sheet}-v01`)
    const hamlet =
      sector.charted &&
      sector.landmarks.some((l) => l.kind === 'hamlet' && hamletFamilyIndex(l.name) !== undefined)
    if (hamlet) sheets.add('hamlet-buildings-v02')
    if (hamlet && sector.regionId === 'frostmere') sheets.add('hamlet-buildings-winter-v02')
    if (sector.regionId === 'frostmere') sheets.add('frostmere-v01')
    if (sector.buildings?.length) sheets.add('regional-settlements-v01')
    if (sector.landmarks.some((l) => l.warpedArt !== undefined && l.warpedArt < 6))
      sheets.add('warped-landmarks-v01')
    if (sector.landmarks.some((l) => l.warpedArt !== undefined && l.warpedArt >= 6))
      sheets.add('warped-refuges-v01')
  }
  await page.evaluate(
    async (sources) => {
      await Promise.all(
        sources.map(async (source) => {
          const image = new Image()
          image.src = source
          await image.decode()
        }),
      )
    },
    [...sheets].map((name) => worldMapArtSource(`${name}.webp`)),
  )
  const canvas = page.locator('canvas[data-world-stage]'),
    frame = await canvas.getAttribute('data-frame-now')
  await expect(canvas).not.toHaveAttribute('data-frame-now', frame ?? '')
}
