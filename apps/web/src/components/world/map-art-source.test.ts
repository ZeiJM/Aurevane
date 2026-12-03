import { readFile } from 'node:fs/promises'
import sharp from 'sharp'
import { describe, expect, it } from 'vitest'
import animeAssets from './map-anime-assets.json'
import { worldMapArtSource } from './map-art-source'

const art = new URL('../../../public/media/art/world/runtime/', import.meta.url)

describe('repainted World art', () => {
  it.each(animeAssets)('keeps the dimensions and sprite masks of %s', async (name) => {
    const original = await readFile(new URL(name, art))
    const repaint = await readFile(new URL(`anime/${name}`, art))
    const [originalImage, repaintedImage] = await Promise.all([
      sharp(original).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true }),
      sharp(repaint).ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true }),
    ])
    expect(repaint.equals(original)).toBe(false)
    expect(repaintedImage.info.width).toBe(originalImage.info.width)
    expect(repaintedImage.info.height).toBe(originalImage.info.height)
    expect(repaintedImage.data.equals(originalImage.data)).toBe(true)
    expect(worldMapArtSource(name)).toBe(`/media/art/world/runtime/anime/${name}`)
  })

  it('keeps the normal runtime URL for assets outside the repaint', () => {
    expect(worldMapArtSource('ferryman-portrait-v02.webp')).toBe(
      '/media/art/world/runtime/ferryman-portrait-v02.webp',
    )
  })
})

describe('new World source artwork', () => {
  const world = new URL('../', art)

  it.each([
    ['asterwake-ferry-terminal-v03.webp', 'runtime/anime', 640, 616, true],
    ['ferry-terminal-v03.webp', 'runtime/anime', 634, 640, true],
    ['isola-ferry-terminal-v02.webp', 'archipelago', 635, 640, true],
    ['living-trees-v02.webp', 'runtime/anime', 1536, 1024, true],
    ['regional-ground-v04.webp', 'runtime/anime', 1792, 896, false],
    ['verdant-meadow-v03.webp', 'runtime/anime', 448, 448, false],
    ['regional-ground-v05.webp', 'runtime/anime', 2048, 1024, false],
    ['regional-ground-v06.webp', 'runtime/anime', 1536, 768, false],
    ['regional-ground-v07.webp', 'runtime/anime', 1536, 768, false],
    ['verdant-meadow-v04.webp', 'runtime/anime', 512, 512, false],
    ['ocean-swell-v01.webp', 'runtime/anime', 640, 640, false],
    ['ocean-swell-v02.webp', 'runtime/anime', 640, 640, false],
    ['inland-liquids-v01.webp', 'runtime/anime', 896, 896, false],
    ['inland-liquids-v02.webp', 'runtime/anime', 768, 768, false],
    ['inland-liquids-v03.webp', 'runtime/anime', 640, 640, false],
    ['regional-trails-v01.webp', 'runtime/anime', 1280, 640, false],
    ['regional-trails-v02.webp', 'runtime/anime', 1024, 512, false],
    ['void-ground-v02.webp', 'runtime/anime', 1536, 1024, false],
    ['void-ground-v03.webp', 'runtime/anime', 1152, 768, false],
    ['void-water-v01.webp', 'runtime/anime', 1536, 1024, false],
    ['void-water-v02.webp', 'runtime/anime', 960, 640, false],
    ['void-bridge-treads-v01.webp', 'runtime/anime', 1536, 1024, false],
    ['ferry-water-v01.webp', 'runtime/anime', 800, 800, false],
    ['ferry-deck-planks-v02.webp', 'runtime/anime', 768, 768, false],
    ['ferry-deck-planks-v03.webp', 'runtime/anime', 768, 768, false],
  ])(
    'decodes %s at its registered size with the expected transparency',
    async (name, folder, width, height, hasAlpha) => {
      expect(worldMapArtSource(name)).toBe(`/media/art/world/${folder}/${name}`)
      const image = sharp(await readFile(new URL(`${folder}/${name}`, world)))
      expect(await image.metadata()).toMatchObject({ format: 'webp', width, height, hasAlpha })
      if (hasAlpha) {
        const mask = await image.extractChannel(3).raw().toBuffer()
        expect(mask.filter((alpha) => alpha === 0).length).toBeGreaterThan(width * height * 0.25)
        expect(mask.filter((alpha) => alpha >= 192).length).toBeGreaterThan(width * height * 0.33)
      }
    },
  )

  it.each(['pine', 'cliff'])(
    'keeps painted colour and transparent air in the ferry %s coast',
    async (coast) => {
      const name = `ferry-${coast}-coast-v03.webp`
      expect(worldMapArtSource(name)).toBe(`/media/art/world/runtime/anime/${name}`)
      const { data } = await sharp(await readFile(new URL(`anime/${name}`, art)))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      let painted = 0
      let transparent = 0
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3]! === 0) transparent++
        if (data[i + 3]! > 192 && data[i]! + data[i + 1]! + data[i + 2]! > 150) painted++
      }
      expect(painted).toBeGreaterThan(data.length / 20)
      expect(transparent).toBeGreaterThan(data.length / 10)
    },
  )

  it.each([
    ['v02', 384],
    ['v03', 512],
  ] as const)(
    'anchors each of the eight living tree silhouettes inside its own %s atlas cell',
    async (version, width) => {
      const atlas = await readFile(new URL(`anime/living-trees-${version}.webp`, art))
      for (let index = 0; index < 8; index++) {
        const mask = await sharp(atlas)
          .extract({
            left: (index % 4) * width,
            top: Math.floor(index / 4) * 512,
            width,
            height: 512,
          })
          .extractChannel(3)
          .raw()
          .toBuffer()
        const floor = Math.floor(mask.findLastIndex((alpha) => alpha >= 96) / width)
        expect(floor).toBeGreaterThanOrEqual(480)
        expect(floor).toBeLessThanOrEqual(496)
      }
    },
  )
})
