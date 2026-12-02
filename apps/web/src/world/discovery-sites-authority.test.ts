import { expect, it } from 'vitest'
import { atlasSectors } from './atlas'
import { buildArchipelagoAtlas } from './archipelago-atlas'
import { GRAND_DISCOVERY_SITES } from './discovery-sites'
import { grandDiscoveryBarrier } from './discovery-collision'
import { isWalkable } from './travel'

it('feeds Willow Cascades from the upstream sector and carries the water beyond the footbridge', () => {
  const sectors = atlasSectors()
  const water = (row: number, x: number, y: number) =>
    sectors.find((sector) => sector.atlasColumn === 69 && sector.atlasRow === row)?.rows[y]?.[x]

  expect(water(35, 9, 8)).toBe('~')
  expect(water(36, 9, 0)).toBe('~')
  expect(water(36, 9, 3)).toBe('~')
  expect(water(36, 10, 4)).toBe('=')
  expect(water(36, 10, 5)).toBe('~')
  expect(water(37, 10, 0)).toBe('~')
  expect(water(37, 11, 6)).toBe('~')
})

it.each([
  ['mainland', atlasSectors, 929, 238],
  ['archipelago', () => buildArchipelagoAtlas().sectors, 890, 283],
] as const)('carries a major river through the relocated Vigil on the %s', (_, load, x, y) => {
  const sectors = load()
  const terrain = (worldX: number, worldY: number) =>
    sectors.find(
      (sector) =>
        sector.atlasColumn === Math.floor(worldX / 13) &&
        sector.atlasRow === Math.floor(worldY / 9),
    )?.rows[worldY % 9]?.[worldX % 13]

  expect(terrain(x + 2, y - 28)).toBe('~')
  expect(terrain(x, y)).toBe('~')
  expect(terrain(x + 7, y + 9)).toBe('~')
  expect(terrain(x + 7, y + 12)).toBe('~')
  const bridges = new Set(
    sectors.flatMap((sector) =>
      sector.landmarks
        .filter((landmark) => landmark.name === 'Vigil River Bridge')
        .map(({ x, y }) => `${sector.atlasColumn! * 13 + x}:${sector.atlasRow! * 9 + y}`),
    ),
  )
  // Start at the headwater pool and walk the liquid grid. Dry access across
  // the river is registered separately on the two raised crossings.
  const pending: [number, number][] = [[x - 5, y - 44]]
  const connected = new Set<string>()
  while (pending.length) {
    const [cx, cy] = pending.pop()!
    const key = `${cx}:${cy}`
    if (connected.has(key) || Math.abs(cx - x) > 16 || cy < y - 47 || cy > y + 16) continue
    if (terrain(cx, cy) !== '~' && !(cy === y - 36 && terrain(cx, cy) === '=')) continue
    connected.add(key)
    pending.push([cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1])
  }
  expect(connected.has(`${x + 7}:${y + 12}`)).toBe(true)
  expect(bridges.size).toBe(2)

  const named = sectors.find((sector) => sector.name === 'The Shadows’ Vigil')
  expect([named?.atlasColumn, named?.atlasRow]).toEqual([Math.floor(x / 13) - 1, Math.floor(y / 9)])
  expect(isWalkable(named!, { x: 6, y: 4 })).toBe(true)
})

it.each([
  ['atlas:70:26', 'The Shadows’ Vigil'],
  ['atlas:44:37', 'The Thousand Steps'],
])('names the existing public sector %s and keeps the Atlas travel target walkable', (id, name) => {
  const sector = atlasSectors().find((s) => s.id === id)!
  expect(sector).toMatchObject({ name, charted: true })
  expect(isWalkable(sector, { x: 6, y: 4 })).toBe(true)
})

it('keeps the valley wet where surveyed and leaves its flanking approaches dry', () => {
  const site = GRAND_DISCOVERY_SITES.find((s) => s.id === 'elemental-valley')!,
    sectors = atlasSectors()
  for (const cell of site.water) {
    const gx = site.left + cell.x,
      gy = site.top + cell.y
    const sector = sectors.find(
      (s) => s.atlasColumn === Math.floor(gx / 13) && s.atlasRow === Math.floor(gy / 9),
    )!
    const p = { x: gx % 13, y: gy % 9 }
    expect(sector.rows[p.y]![p.x], `${gx}:${gy}`).toBe('~')
    expect(isWalkable(sector, p)).toBe(false)
  }
  let rocky = 0
  let open = 0
  for (let x = site.left; x < site.left + site.width; x++) {
    const y = site.top + ((4 - (site.top % 9) + 9) % 9),
      s = sectors.find(
        (s) => s.atlasColumn === Math.floor(x / 13) && s.atlasRow === Math.floor(y / 9),
      )!
    if (site.water.some((cell) => cell.x === x - site.left && cell.y === y - site.top)) continue
    const barrier = grandDiscoveryBarrier(site.id, x - site.left, y - site.top)
    if (barrier) expect(s.rows[y % 9]![x % 13], `${x}:${y}`).toBe('#')
    else expect(s.rows[y % 9]![x % 13], `${x}:${y}`).toMatch(/^[.=]$/)
    expect(isWalkable(s, { x: x % 13, y: y % 9 })).toBe(true)
    if (barrier) rocky++
    else open++
  }
  expect(rocky).toBeGreaterThan(0)
  expect(open).toBeGreaterThan(9)
  expect(rocky + open).toBeGreaterThan(site.width / 2)
})
it('reserves the entire discovery grounds and southern approach without dense trees or generated POI overlaps', () => {
  const sectors = atlasSectors()
  for (const site of GRAND_DISCOVERY_SITES) {
    const overlaps: string[] = []
    for (let gy = site.top; gy < site.top + site.height + 2; gy++)
      for (let gx = site.left; gx < site.left + site.width; gx++) {
        const s = sectors.find(
          (s) => s.atlasColumn === Math.floor(gx / 13) && s.atlasRow === Math.floor(gy / 9),
        )
        expect(s, `${site.id} ${gx}:${gy}`).toBeDefined()
        if (site.id === 'remote-colosseum')
          expect(isWalkable(s!, { x: gx % 13, y: gy % 9 }), 'arena floor and perimeter').toBe(true)
        if (s!.rows[gy % 9]![gx % 13] === 't') overlaps.push(`${gx}:${gy}:tree`)
        for (const l of s!.landmarks)
          if (s!.atlasColumn! * 13 + l.x === gx && s!.atlasRow! * 9 + l.y === gy)
            overlaps.push(`${gx}:${gy}:${l.id}`)
      }
    expect(overlaps, site.id).toEqual([])
  }
})

it('shrinks the Vigil to 60% in each dimension and retains original deep river collision', () => {
  const valley = GRAND_DISCOVERY_SITES.find((s) => s.id === 'elemental-valley')!,
    arena = GRAND_DISCOVERY_SITES.find((s) => s.id === 'remote-colosseum')!
  expect([valley.width, valley.height]).toEqual([36, 24])
  expect(arena.width * arena.height).toBeGreaterThan(39 * 27)
  for (const cell of valley.deepWater) {
    const x = valley.left + cell.x,
      y = valley.top + cell.y,
      s = atlasSectors().find(
        (s) => s.atlasColumn === Math.floor(x / 13) && s.atlasRow === Math.floor(y / 9),
      )!
    expect(s.rows[y % 9]![x % 13]).toBe('~')
    expect(isWalkable(s, { x: x % 13, y: y % 9 })).toBe(false)
  }
})
