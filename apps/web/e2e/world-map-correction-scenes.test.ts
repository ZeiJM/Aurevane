import { expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { atlasSectors } from '../src/world/atlas'
import { findWorldRoute, isWalkable } from '../src/world/travel'
import { worldMapArtSource } from '../src/components/world/map-art-source'
import { canonicalOcclusionWalks, correctionScenes } from './world-map-correction-scenes'

const hasArt = (asset: string) =>
  existsSync(new URL(`../public${worldMapArtSource(asset)}`, import.meta.url))

it('reviews giant landmark detail from a distinct legal viewpoint instead of only the arena floor', () => {
  const sectors = new Map(atlasSectors().map((sector) => [sector.id, sector]))
  for (const id of ['elemental-valley', 'remote-colosseum']) {
    const scene = correctionScenes().discoveries.find((item) => item.id === id)!
    expect(scene.detailPosition).toBeDefined()
    expect(scene.detailPosition).not.toEqual(scene.position)
    const position = scene.detailPosition!
    const sector = sectors.get(position.sectorId)!
    expect(isWalkable(sector, position)).toBe(true)
    const x = sector.atlasColumn! * 13 + position.x
    const y = sector.atlasRow! * 9 + position.y
    expect(x).toBeGreaterThanOrEqual(scene.footprint!.left)
    expect(x).toBeLessThan(scene.footprint!.left + scene.footprint!.width)
    expect(y).toBeGreaterThanOrEqual(scene.footprint!.top)
    expect(y).toBeLessThan(scene.footprint!.top + scene.footprint!.height)
  }
})

it('selects opposite dry banks of the Umbral moat with an authored bridge through them', () => {
  const scene = correctionScenes().landscapes.find((item) => item.moatCrossing)!
  const { arrival, deck, water } = scene.moatCrossing!
  const sector = atlasSectors().find(({ id }) => id === scene.position.sectorId)!
  expect(sector.townId).toBe('umbral-march')
  expect(sector.rows[water.y]?.[water.x]).toBe('~')
  expect(findWorldRoute(scene.position, water, [sector])).toBeNull()
  const route = findWorldRoute(scene.position, arrival, [sector])
  expect(route?.map(({ position }) => position)).toContainEqual(deck)
  expect(route).toHaveLength(arrival.x - scene.position.x)
})
it('selects the bounded correction matrix from actual public terrain and legal review positions', () => {
  const matrix = correctionScenes(),
    sectors = atlasSectors()
  expect(matrix.towns).toHaveLength(8)
  expect(matrix.landscapes).toHaveLength(6)
  expect(matrix.discoveries).toHaveLength(4)
  for (const scene of [...matrix.towns, ...matrix.landscapes, ...matrix.discoveries]) {
    const sector = sectors.find((s) => s.id === scene.position.sectorId)!
    expect(sector.charted).toBe(true)
    expect(isWalkable(sector, scene.position), scene.id).toBe(true)
    expect(scene.assets.length).toBeGreaterThan(0)
    for (const asset of scene.assets) expect(hasArt(asset), asset).toBe(true)
  }
})

it('derives real current Frostmere roof and tree walks without standing inside a building', () => {
  const sectors = atlasSectors()
  const cases = canonicalOcclusionWalks()
  expect(cases.map((c) => c.label)).toEqual(['roof', 'tree'])
  for (const fixture of cases) {
    const sector = sectors.find((s) => s.id === fixture.sectorId)!
    expect(sector.townId).toBe('frostmere')
    expect(isWalkable(sector, fixture.from)).toBe(true)
    expect(isWalkable(sector, fixture.to)).toBe(true)
    expect(Math.abs(fixture.from.x - fixture.to.x) + Math.abs(fixture.from.y - fixture.to.y)).toBe(
      1,
    )
    if (fixture.label === 'tree') expect(sector.rows[fixture.from.y]![fixture.from.x]).toBe('t')
    else
      expect(
        sector.buildings!.some(
          (b) =>
            fixture.from.x >= b.x &&
            fixture.from.x < b.x + b.width &&
            fixture.from.y >= b.y &&
            fixture.from.y < b.y + b.height,
        ),
      ).toBe(false)
  }
})

it('requires painted close-view valley layers before accepting normal-scale scene captures', () => {
  const valley = correctionScenes().discoveries.find((scene) => scene.id === 'elemental-valley')!
  expect(valley.normalAssets).toEqual([
    'valley-cascade-detail-v02.webp',
    'valley-fire-detail-v02.webp',
    'valley-ice-detail-v02.webp',
  ])
})

it('keeps both colosseum seam-review positions on distinct legal public ground with retained detail assets', () => {
  const scene = correctionScenes().discoveries.find(({ id }) => id === 'remote-colosseum')!
  expect(scene.detailSides?.map(({ id }) => id)).toEqual(['left', 'right'])
  for (const side of scene.detailSides!) {
    const sector = atlasSectors().find(({ id }) => id === side.position.sectorId)!
    expect(sector.charted).toBe(true)
    expect(isWalkable(sector, side.position)).toBe(true)
    expect(side.position).not.toEqual(scene.detailPosition)
    expect(hasArt(side.asset), side.asset).toBe(true)
  }
})
