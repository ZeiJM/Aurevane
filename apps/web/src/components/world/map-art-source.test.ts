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
    ['verdant-meadow-v04.webp', 'runtime/anime', 512, 512, false],
    ['ocean-swell-v01.webp', 'runtime/anime', 640, 640, false],
    ['inland-liquids-v01.webp', 'runtime/anime', 896, 896, false],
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

  it('anchors each of the eight living tree silhouettes inside its own atlas cell', async () => {
    const atlas = await readFile(new URL('anime/living-trees-v02.webp', art))
    for (let index = 0; index < 8; index++) {
      const mask = await sharp(atlas)
        .extract({
          left: (index % 4) * 384,
          top: Math.floor(index / 4) * 512,
          width: 384,
          height: 512,
        })
        .extractChannel(3)
        .raw()
        .toBuffer()
      const floor = Math.floor(mask.findLastIndex((alpha) => alpha >= 96) / 384)
      expect(floor).toBeGreaterThanOrEqual(480)
      expect(floor).toBeLessThanOrEqual(496)
    }
  })
})
