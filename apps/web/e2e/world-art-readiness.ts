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
import { worldDressingArtVersion, worldMapArtSource } from '../src/components/world/map-art-source'

/** Decode every sheet used by supplied visible/neighbor ground, not only the current sector. */
export async function waitForWorldArt(page: Page, view: WorldView) {
  const sheets = new Set([
    'buildings-v03',
    'props-v03',
    'painterly-landmarks-v01',
    'regional-ground-v07',
    'living-trees-v03',
    'rounded-outcrops-v01',
    'painterly-wildlife-v01',
    'painterly-wildlife-extra-v01',
    'ocean-swell-v02',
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
      if (art) sheets.add(`${art.sheet}-v02`)
    }
    if (settlementFloorIndex(sector) !== undefined) sheets.add('settlement-floors-v03')
    if (
      sector.charted &&
      sector.cells.some(({ terrain, walkable }) => walkable && (terrain === '=' || terrain === 's'))
    )
      sheets.add('regional-trails-v02')
    if (sector.townId === 'verdant-expanse') sheets.add('verdant-paving-v03')
    if (sector.regionId === 'umbral-march' && sector.buildings?.length)
      sheets.add('umbral-cardinal-buildings-v01')
    if (sector.warpedTheme) {
      sheets.add('void-ground-v03')
      if (sector.cells.some(({ terrain }) => terrain === '~' || terrain === 'w' || terrain === 'j'))
        sheets.add('void-water-v02')
    }
    if (sector.cells.some(({ terrain }) => ['~', 'w', 'j', 'l'].includes(terrain)))
      sheets.add('inland-liquids-v03')
    if (sector.cells.some((cell) => cell.terrain === '#')) {
      sheets.add('mountains-v02')
      if (
        sector.warpedTheme ||
        ['frostmere', 'emberreach', 'glasswind-desert'].includes(sector.regionId)
      )
        sheets.add('regional-outcrops-v01')
    }
    if (impactSite(sector)) sheets.add('impact-basins-v02')
    if (lavaFallSite(sector)) sheets.add('lavafalls-v02')
    if (sector.landmarks.some((l) => l.kind === 'bridge'))
      sheets.add(sector.warpedTheme ? 'void-bridge-treads-v01' : 'grand-bridges-v02')
    if (sector.landmarks.some((l) => l.sceneryIndex === 4)) {
      sheets.add('waterfalls-v02')
      if (sector.warpedTheme) sheets.add('void-waterfalls-v01')
      if (sector.cells.some((c) => c.terrain === 'l')) sheets.add('lavafalls-v02')
    }
    for (const prop of [
      ...sceneryDressing(sector),
      ...naturalDressing(sector),
      ...regionalScenery(sector),
      ...settlementComposition(sector),
    ])
      sheets.add(`${prop.sheet}-${worldDressingArtVersion(prop.sheet)}`)
    const hamlet =
      sector.charted &&
      sector.landmarks.some((l) => l.kind === 'hamlet' && hamletFamilyIndex(l.name) !== undefined)
    if (hamlet) sheets.add('hamlet-buildings-v02')
    if (hamlet && sector.regionId === 'frostmere') sheets.add('hamlet-buildings-winter-v02')
    if (sector.regionId === 'frostmere') sheets.add('frostmere-v02')
    if (sector.buildings?.length) sheets.add('regional-settlements-v02')
    if (sector.landmarks.some((l) => l.warpedArt !== undefined && l.warpedArt < 6))
      sheets.add('warped-landmarks-v02')
    if (sector.landmarks.some((l) => l.warpedArt !== undefined && l.warpedArt >= 6))
      sheets.add('warped-refuges-v02')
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
