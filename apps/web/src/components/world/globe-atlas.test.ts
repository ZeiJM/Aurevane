import { expect, it, vi } from 'vitest'
import * as terrain from './globe-terrain'
import {
  atlasSectors,
  ATLAS_COLUMNS,
  ATLAS_ROWS,
  longitudeCountrysideLatitude,
} from '@/world/atlas'
import { globeSectorCenter, globeSectorCoordinate } from '@/world/globe-math'
import {
  globeAtlasPixels,
  globeAtlasDetailPixels,
  globeAtlasDetailKey,
  GLOBE_DETAIL_SCALE,
} from './globe-atlas'
it('renders continuous public settlement fabric without changing coast alpha or liquid identity', () => {
  const plain = Array.from({ length: 9 }, (_, i) => ({
    id: `land-${i}`,
    name: 'Land',
    coordinate: '',
    regionId: 'aureth-crown',
    column: (i % 3) + 1,
    row: Math.floor(i / 3) + 1,
    charted: true,
  }))
  const original = globeAtlasDetailPixels(plain, 5, 5)
  const built: import('@/world/types').WorldAtlasCell[] = plain.map((cell, i) =>
    i === 4 ? { ...cell, settlementOutskirtsOf: 'aureth-crown' } : cell,
  )
  const urban = globeAtlasDetailPixels(built, 5, 5)
  expect(urban).not.toBe(original)
  expect(urban.pixels).not.toEqual(original.pixels)
  expect(urban.pixels.filter((_, i) => i % 4 === 3)).toEqual(
    original.pixels.filter((_, i) => i % 4 === 3),
  )
  expect(globeAtlasDetailPixels(JSON.parse(JSON.stringify(built)), 5, 5)).toBe(urban)
  const wet = built.map((cell) => ({ ...cell, waterTiles: 'w'.repeat(117) }))
  const wetPlain = globeAtlasDetailPixels(
    wet.map((cell) => ({ ...cell, settlementOutskirtsOf: undefined })),
    5,
    5,
  )
  expect(globeAtlasDetailPixels(wet, 5, 5).pixels).toEqual(wetPlain.pixels)
  const hidden = built.map((cell) => ({ ...cell, charted: false }))
  expect(globeAtlasDetailPixels(hidden, 5, 5).pixels.every((value) => value === 0)).toBe(true)
})
it('gives charted land regional relief and coastal detail without leaking private cells', () => {
  const cell = {
    id: 'frostmere',
    name: 'Frostmere',
    coordinate: 'S02-02',
    regionId: 'frostmere',
    column: 1,
    row: 1,
    charted: true,
  }
  const image = globeAtlasDetailPixels([cell], 4, 4)
  expect(image.width).toBeGreaterThan(4)
  const colours = new Set<string>()
  for (let y = 0; y < image.height; y++)
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4
      if (image.pixels[i + 3]) {
        expect(Math.floor(x / (image.width / 4))).toBe(1)
        expect(Math.floor(y / (image.height / 4))).toBe(1)
        colours.add([...image.pixels.slice(i, i + 3)].join(','))
      }
    }
  expect(colours.size).toBeGreaterThan(20)
  expect(image.pixels[(16 * image.width + 16) * 4 + 3]).toBeLessThan(30)
  expect(image.pixels[(24 * image.width + 24) * 4 + 3]).toBe(255)
  expect(
    globeAtlasDetailPixels([{ ...cell, charted: false }], 4, 4).pixels.every((p) => p === 0),
  ).toBe(true)
})
it('paints exactly the charted land cells used by movement, with no invented coastline', () => {
  const atlas = atlasSectors().map((s) => ({
    id: s.id,
    name: s.name,
    coordinate: s.coordinate,
    regionId: s.regionId,
    column: s.atlasColumn!,
    row: s.atlasRow!,
    charted: s.charted,
  }))
  const pixels = globeAtlasPixels(atlas, ATLAS_COLUMNS, ATLAS_ROWS)
  expect(pixels.length).toBe(ATLAS_COLUMNS * ATLAS_ROWS * 4)
  for (const cell of atlas) {
    expect(pixels[(cell.row * ATLAS_COLUMNS + cell.column) * 4 + 3]).toBe(255)
    expect(
      globeSectorCoordinate(
        globeSectorCenter(cell.coordinate, ATLAS_COLUMNS, ATLAS_ROWS)!,
        ATLAS_COLUMNS,
        ATLAS_ROWS,
      ),
    ).toBe(cell.coordinate)
  }
  expect(pixels[3]).toBe(0)
  expect(
    globeAtlasPixels([{ ...atlas[0]!, charted: false }], ATLAS_COLUMNS, ATLAS_ROWS).every(
      (p) => p === 0,
    ),
  ).toBe(true)
})

it('normalizes material exposure without letting arbitrary blue imagery recolor dry ground', () => {
  const cell = {
    id: 'dry',
    name: 'Dry ground',
    coordinate: 'S02-02',
    regionId: 'verdant-expanse',
    column: 1,
    row: 1,
    charted: true,
  }
  const image = globeAtlasDetailPixels([cell], 4, 4, {
    width: 1,
    height: 1,
    pixels: new Uint8Array([40, 150, 125, 255]),
  })
  const other = globeAtlasDetailPixels([cell], 4, 4, {
    width: 1,
    height: 1,
    pixels: new Uint8Array([0, 0, 255, 255]),
  })
  expect(image.pixels).toEqual(other.pixels)
  const center = (24 * image.width + 24) * 4
  expect(image.pixels[center + 1]).toBeGreaterThan(image.pixels[center + 2]!)
})

it('renders authoritative water and lava while leaving a bridge as dry ground', () => {
  const tiles = Array.from({ length: 117 }, () => '.')
  tiles[3 * 13 + 10] = '~'
  tiles[2 * 13 + 2] = 'l'
  tiles[5 * 13 + 6] = 'w'
  const cell = {
    id: 'terrain',
    name: 'Terrain',
    coordinate: 'S02-02',
    regionId: 'verdant-expanse',
    column: 1,
    row: 1,
    charted: true,
    waterTiles: tiles.join(''),
  }
  const image = globeAtlasDetailPixels([cell], 4, 4)
  const pixel = (x: number, y: number) => {
    const sx = 16 + Math.floor(((x + 0.5) * 16) / 13),
      sy = 16 + Math.floor(((y + 0.5) * 16) / 9)
    return image.pixels.slice((sy * image.width + sx) * 4, (sy * image.width + sx) * 4 + 4)
  }
  const river = pixel(10, 3),
    bridge = pixel(10, 4),
    lava = pixel(2, 2),
    shallow = pixel(6, 5)
  expect(river[2]).toBeGreaterThan(river[0]! * 1.6)
  expect(bridge[2]).toBeLessThan(Math.max(bridge[0]!, bridge[1]!))
  expect(lava[0]).toBeGreaterThan(lava[2]! * 2)
  expect(shallow[2]).toBeGreaterThan(shallow[0]! * 1.6)
  expect(
    globeAtlasDetailPixels([{ ...cell, charted: false }], 4, 4).pixels.every((p) => p === 0),
  ).toBe(true)
})

it('projects only canonical charted towns and their public built-up extents', async () => {
  const { globeTowns, projectGlobeTowns } = await import('./globe-atlas')
  const atlas = atlasSectors().map((s) => ({
    id: s.id,
    name: s.name,
    coordinate: s.coordinate,
    regionId: s.regionId,
    column: s.atlasColumn!,
    row: s.atlasRow!,
    charted: s.charted,
    townId: s.townId,
    settlementOutskirtsOf: s.settlementOutskirtsOf,
  }))
  const towns = globeTowns(atlas)
  expect(towns).toHaveLength(8)
  expect(
    towns.every(
      (t) => t.districts.length >= 9 && t.districts.length <= 14 && t.sector.id === t.sector.townId,
    ),
  ).toBe(true)
  expect(new Set(towns.map((t) => t.districts.length)).size).toBe(6)
  const town = towns.find((t) => t.sector.id === 'verdant-expanse')!
  const camera = globeSectorCenter(town.sector.coordinate, ATLAS_COLUMNS, ATLAS_ROWS)!
  const projected = projectGlobeTowns(atlas, camera, 1)
  expect(projected.find((t) => t.sector.id === town.sector.id)).toMatchObject({ left: 50, top: 50 })
  expect(
    projectGlobeTowns(
      atlas.map((c) => ({ ...c, charted: false })),
      camera,
      1,
    ),
  ).toEqual([])
  expect(
    projectGlobeTowns(atlas, camera, 1.4).every(
      (t) => Math.hypot((t.left - 50) / 50, (t.top - 50) / 50) < 0.95,
    ),
  ).toBe(true)
})

it('rounds exposed charted corners inward without painting unknown ground', () => {
  const cell = {
    id: 'coast',
    name: 'Coast',
    coordinate: 'S02-02',
    regionId: 'verdant-expanse',
    column: 1,
    row: 1,
    charted: true,
  }
  const image = globeAtlasDetailPixels([cell], 4, 4)
  const alpha = (x: number, y: number) => image.pixels[(y * image.width + x) * 4 + 3]!
  expect(alpha(16, 16)).toBeLessThan(30)
  expect(alpha(24, 24)).toBe(255)
  const fractional = Array.from({ length: 256 }, (_, n) =>
    alpha(16 + (n % 16), 16 + Math.floor(n / 16)),
  ).filter((a) => a > 0 && a < 255)
  expect(fractional.length).toBeGreaterThan(20)
  expect(alpha(15, 24)).toBe(0)
  expect(alpha(32, 24)).toBe(0)
})

it('blends neighbouring public biomes continuously without rectangular district borders', () => {
  const cell = {
    id: 'woods',
    name: 'Woods',
    coordinate: 'S02-02',
    regionId: 'verdant-expanse',
    column: 1,
    row: 1,
    charted: true,
  }
  const image = globeAtlasDetailPixels(
    [cell, { ...cell, id: 'dunes', regionId: 'glasswind-desert', column: 2 }],
    4,
    4,
  )
  const left = (24 * image.width + 31) * 4,
    right = left + 4
  expect(Math.abs(image.pixels[left]! - image.pixels[right]!)).toBeLessThan(25)
  expect(image.pixels[left + 3]).toBe(255)
  expect(image.pixels[right + 3]).toBe(255)
})

it('reuses unchanged public surface across server confirmations and invalidates genuine terrain changes', () => {
  const cell = {
    id: 'stable',
    name: 'Stable',
    coordinate: 'S02-02',
    regionId: 'verdant-expanse',
    column: 1,
    row: 1,
    charted: true,
  }
  const key = globeAtlasDetailKey([cell], 4, 4)
  expect(globeAtlasDetailKey([{ ...cell }, { ...cell, id: 'private', charted: false }], 4, 4)).toBe(
    key,
  )
  expect(globeAtlasDetailKey([{ ...cell, waterTiles: '~'.repeat(117) }], 4, 4)).not.toBe(key)
  expect(globeAtlasDetailKey([cell], 8, 4)).not.toBe(key)
  const first = globeAtlasDetailPixels([cell], 4, 4)
  expect(globeAtlasDetailPixels([{ ...cell }], 4, 4)).toBe(first)
  expect(globeAtlasDetailPixels([{ ...cell, waterTiles: '~'.repeat(117) }], 4, 4)).not.toBe(first)
})

it('rounds a broad rectangular inlet over several known coastal pixels while withholding its unknown interior', () => {
  const atlas = Array.from({ length: 100 }, (_, n) => ({
    id: `land-${n}`,
    name: 'Land',
    coordinate: '',
    regionId: 'verdant-expanse',
    column: n % 10,
    row: Math.floor(n / 10),
    charted: true,
  })).filter((c) => !(c.column >= 5 && c.row >= 3 && c.row <= 6))
  const image = globeAtlasDetailPixels(atlas, 10, 10)
  const alpha = (x: number, y: number) => image.pixels[(y * image.width + x) * 4 + 3]!
  let removed = 0
  for (let y = 50; y < 110; y++) for (let x = 74; x < 80; x++) if (alpha(x, y) < 128) removed++
  // Six-pixel-wide known coastal strip: most becomes a curved inset shore,
  // rather than retaining a straight rectangular wall with one-pixel corners.
  expect(removed).toBeGreaterThan(280)
  expect(alpha(80, 70)).toBe(0)
  expect(alpha(88, 70)).toBe(0)
  expect(alpha(40, 70)).toBe(255)
})

it('breaks a broad public shore into unequal headlands and bays without revealing missing sectors', () => {
  const atlas = Array.from({ length: 16 * 12 }, (_, n) => ({
    id: `shore-${n}`,
    name: 'Shore',
    coordinate: '',
    regionId: 'verdant-expanse',
    column: n % 16,
    row: Math.floor(n / 16),
    charted: true,
  })).filter((cell) => cell.column < 8)
  const image = globeAtlasDetailPixels(atlas, 16, 12)
  const alpha = (x: number, y: number) => image.pixels[(y * image.width + x) * 4 + 3]!
  const shore = Array.from({ length: 128 }, (_, n) => {
    const y = n + 32
    for (let x = 127; x >= 64; x--) if (alpha(x, y) >= 128) return x
    throw new Error('Lost public land support')
  })
  // Broad smoothing alone gives an almost straight wall. Actual contour relief,
  // rather than interior colour noise, must make differently sized inlets.
  expect(Math.max(...shore) - Math.min(...shore)).toBeGreaterThan(4)
  expect(new Set(shore).size).toBeGreaterThan(5)
  for (let y = 0; y < image.height; y++)
    for (let x = 128; x < image.width; x++) expect(alpha(x, y)).toBe(0)
  for (let y = 32; y < 160; y++) expect(alpha(64, y)).toBe(255)
})

it('cuts visible unequal bays into broad coastlines at globe scale', () => {
  const atlas = Array.from({ length: 32 * 24 }, (_, n) => ({
    id: `coast-${n}`,
    name: 'Coast',
    coordinate: '',
    regionId: 'verdant-expanse',
    column: n % 32,
    row: Math.floor(n / 32),
    charted: true,
  })).filter((cell) => cell.column < 16)
  const image = globeAtlasDetailPixels(atlas, 32, 24)
  const edge = Array.from({ length: 256 }, (_, n) => {
    const y = n + 64
    for (let x = 255; x >= 160; x--)
      if (image.pixels[(y * image.width + x) * 4 + 3]! >= 128) return x
    throw new Error('Lost broad public land support')
  })
  // One coarse district spans16 texels. Sub-district ripples alone leave the
  // same bulbous silhouette at the real320px mobile globe size.
  expect(Math.max(...edge) - Math.min(...edge)).toBeGreaterThan(16)
  for (let y = 64; y < 320; y++) {
    expect(image.pixels[(y * image.width + 160) * 4 + 3]).toBe(255)
    expect(image.pixels[(y * image.width + 256) * 4 + 3]).toBe(0)
  }
})

it('retains solid land under all canonical public town markers after coastal inlets', () => {
  const atlas = atlasSectors().map((sector) => ({
    id: sector.id,
    name: sector.name,
    coordinate: sector.coordinate,
    regionId: sector.regionId,
    column: sector.atlasColumn!,
    row: sector.atlasRow!,
    charted: sector.charted,
    townId: sector.townId,
    settlementOutskirtsOf: sector.settlementOutskirtsOf,
  }))
  const image = globeAtlasDetailPixels(atlas, ATLAS_COLUMNS, ATLAS_ROWS)
  const towns = atlas.filter((cell) => cell.charted && cell.id === cell.townId)
  expect(towns).toHaveLength(8)
  for (const town of towns) {
    const x = town.column * 16 + 8,
      y = town.row * 16 + 8
    expect(image.pixels[(y * image.width + x) * 4 + 3], town.name).toBe(255)
  }
})

it('retains thin public land across longitude zero and keeps hidden neighbours transparent', () => {
  const atlas = Array.from({ length: 16 }, (_, column) => ({
    id: `strip-${column}`,
    name: 'Strip',
    coordinate: '',
    regionId: 'verdant-expanse',
    column,
    row: 4,
    charted: true,
  }))
  const image = globeAtlasDetailPixels(atlas, 16, 12)
  const alpha = (x: number, y: number) => image.pixels[(y * image.width + x) * 4 + 3]!
  for (let x = 0; x < image.width; x++) {
    expect(alpha(x, 72)).toBe(255)
    expect(alpha(x, 63)).toBe(0)
    expect(alpha(x, 80)).toBe(0)
  }
  for (let y = 64; y < 80; y++)
    expect(Math.abs(alpha(0, y) - alpha(image.width - 1, y))).toBeLessThan(32)
})

it('keeps the authored land band connected across every longitude on the actual atlas', () => {
  const atlas = atlasSectors().map((sector) => ({
    id: sector.id,
    name: sector.name,
    coordinate: sector.coordinate,
    regionId: sector.regionId,
    column: sector.atlasColumn!,
    row: sector.atlasRow!,
    charted: sector.charted,
  }))
  const image = globeAtlasDetailPixels(atlas, ATLAS_COLUMNS, ATLAS_ROWS)
  const holes: number[] = []
  for (let x = 0; x < image.width; x++) {
    const latitude = longitudeCountrysideLatitude((x + 0.5) / GLOBE_DETAIL_SCALE - 0.5)
    const y = Math.floor((latitude + 0.5) * GLOBE_DETAIL_SCALE)
    if ([y - 4, y, y + 4].some((row) => image.pixels[(row * image.width + x) * 4 + 3] !== 255))
      holes.push(x)
  }
  expect(holes).toEqual([])
})

it('forms coherent mountain ranges with stronger relief across the range than along it', () => {
  const atlas = Array.from({ length: 400 }, (_, n) => ({
    id: n === 210 ? 'frostmere' : `mountain-${n}`,
    name: 'Highlands',
    coordinate: '',
    regionId: 'frostmere',
    column: n % 20,
    row: Math.floor(n / 20),
    charted: true,
  }))
  const image = globeAtlasDetailPixels(atlas, 20, 20)
  const light = (x: number, y: number) => image.pixels[(y * image.width + x) * 4]!
  let across = 0,
    along = 0
  for (let y = 40; y < 280; y++)
    for (let x = 40; x < 280; x++) {
      across += Math.abs(light(x + 2, y + 3) - light(x - 2, y - 3))
      along += Math.abs(light(x + 3, y - 2) - light(x - 3, y + 2))
    }
  expect(across / along).toBeGreaterThan(1.35)
})

it('keeps narrow public island shores continuous across internal district boundaries', () => {
  const atlas = Array.from({ length: 8 }, (_, n) => ({
    id: `islet-${n}`,
    name: 'Islet',
    coordinate: '',
    regionId: 'verdant-expanse',
    column: n < 6 ? n + 2 : n - 4,
    row: n < 6 ? 4 : 5,
    charted: true,
  }))
  const image = globeAtlasDetailPixels(atlas, 12, 10)
  const edge = (x: number) => {
    for (let y = 64; y < 96; y++) if (image.pixels[(y * image.width + x) * 4 + 3]! >= 128) return y
    throw new Error(`Lost narrow public island support at ${x}`)
  }
  const jumps = [3, 4, 5, 6, 7].map((column) => Math.abs(edge(column * 16) - edge(column * 16 - 1)))
  expect(Math.max(...jumps)).toBeLessThanOrEqual(2)
  for (const x of [72, 88, 104])
    expect(image.pixels[(72 * image.width + x) * 4 + 3]!).toBeGreaterThan(128)
  for (let x = 0; x < image.width; x++) expect(image.pixels[(63 * image.width + x) * 4 + 3]).toBe(0)
})

it('skips displaced procedural relief when the painted globe supplies the surface', () => {
  const cell = {
    id: 'painted',
    name: 'Painted range',
    coordinate: 'S02-02',
    regionId: 'frostmere',
    column: 1,
    row: 1,
    charted: true,
  }
  const relief = vi.spyOn(terrain, 'globeRangeHeight')
  try {
    const painted = globeAtlasDetailPixels([cell], 4, 4, {
      width: 1,
      height: 1,
      pixels: new Uint8Array([80, 120, 160, 255]),
    })
    expect(painted.pixels.some((value) => value > 0)).toBe(true)
    expect(relief).not.toHaveBeenCalled()
    globeAtlasDetailPixels([cell], 4, 4)
    expect(relief).toHaveBeenCalled()
  } finally {
    relief.mockRestore()
  }
})
