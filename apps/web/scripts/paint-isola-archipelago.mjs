import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'

// Bundle TypeScript with the same transformer used by this workspace's Vitest.
const web = resolve(import.meta.dirname, '..')
const require = createRequire(resolve(web, '../../node_modules/.pnpm/node_modules/entry.cjs'))
const { rolldown } = await import(pathToFileURL(require.resolve('rolldown')))
const entry = 'isola-art-inputs'
const modules = [
  'world/archipelago-geography.ts',
  'components/world/globe-terrain.ts',
  'components/world/globe-veil.ts',
]
const bundle = await rolldown({
  input: entry,
  plugins: [
    {
      name: entry,
      resolveId(id) {
        if (id === entry) return `\0${id}`
      },
      load(id) {
        if (id === `\0${entry}`)
          return modules.map((path) => `export * from '${resolve(web, 'src', path)}'`).join('\n')
      },
    },
  ],
})
const { output } = await bundle.generate({ format: 'es' })
await bundle.close()
const geo = await import(
  `data:text/javascript;base64,${Buffer.from(output[0].code).toString('base64')}`
)

const art = resolve(web, 'public/media/art/world')
const land = geo.buildArchipelagoLand()
const width = geo.ARCHIPELAGO_COLUMNS
const height = geo.ARCHIPELAGO_ROWS
const scale = 2
const textureWidth = width * scale
const textureHeight = height * scale
const { data: materials, info } = await sharp(
  resolve(art, 'runtime/anime/globe-materials-v02.webp'),
)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
const material = geo.globeMaterials({ pixels: materials, width: info.width, height: info.height })
const veil = geo.globeVeilTexture(undefined, true)
const { data: uncharted, info: unchartedInfo } = await sharp(
  resolve(art, 'archipelago/uncharted-slate-plateaus-v01.webp'),
)
  .resize(1024, 512, { fit: 'cover' })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })

function coastDistance(seekLand) {
  const distance = Float32Array.from(land, (tile) => (Boolean(tile) === seekLand ? 0 : 1e5))
  const at = (x, y) => (y >= 0 && y < height ? distance[y * width + ((x + width) % width)] : 1e5)
  for (const reverse of [false, true]) {
    const step = reverse ? -1 : 1
    for (let row = 0; row < height; row++) {
      const y = reverse ? height - row - 1 : row
      for (let column = 0; column < width; column++) {
        const x = reverse ? width - column - 1 : column
        const index = y * width + x
        distance[index] = Math.min(
          distance[index],
          at(x - step, y) + 1,
          at(x, y - step) + 1,
          at(x - step, y - step) + Math.SQRT2,
          at(x + step, y - step) + Math.SQRT2,
        )
      }
    }
  }
  return distance
}

const regions = {
  asterwake: ['verdant-expanse', 22, 10, 410, 190],
  starfall: ['starfall-highlands', 17, 8, 30, 20],
  frostmere: ['frostmere', 41, 1, 38, 22],
  emberreach: ['emberreach', 76, 9, 30, 22],
  heartlands: ['verdant-expanse', 39, 23, 39, 22],
  glasswind: ['glasswind-desert', 15, 28, 28, 27],
  hollow: ['hollow-coast', 51, 42, 36, 18],
  umbral: ['umbral-march', 81, 30, 34, 23],
  'lantern-quay': ['hollow-coast', 0, 0, 210, 95],
}
const toLand = coastDistance(true)
const toWater = coastDistance(false)
const rgb = [0, 0, 0]
const crown = [0, 0, 0]
const raw = Buffer.alloc(textureWidth * textureHeight * 3)
const sand = [196, 189, 153]
const clampImageCoordinate = (value, size) => Math.max(0, Math.min(size - 1, Math.floor(value)))
const clamp = (value) => Math.max(0, Math.min(255, Math.round(value)))
for (let py = 0; py < textureHeight; py++) {
  const y = (py + 0.5) / scale
  for (let px = 0; px < textureWidth; px++) {
    const x = (px + 0.5) / scale
    const index = Math.floor(y) * width + Math.floor(x)
    const coast = geo.archipelagoCoastCoverage(land, x, y)
    let island = geo.ARCHIPELAGO_ISLANDS[land[index] - 1]
    if (coast && !island) {
      const left = Math.floor(x - 0.5)
      const top = Math.floor(y - 0.5)
      island =
        geo.archipelagoIslandAt(land, { x: left, y: top }) ??
        geo.archipelagoIslandAt(land, { x: left + 1, y: top }) ??
        geo.archipelagoIslandAt(land, { x: left, y: top + 1 }) ??
        geo.archipelagoIslandAt(land, { x: left + 1, y: top + 1 })
    }
    if (island) {
      const [biome, left, top, spanX, spanY] = regions[island]
      const seam = island === 'asterwake' || island === 'lantern-quay'
      const unwrapped = x > width / 2 ? x - width : x
      const u = seam ? 0.5 + unwrapped / spanX : (x / 13 - left) / spanX
      const v = seam
        ? 0.5 + (y - (island === 'asterwake' ? 105 : 284)) / spanY
        : (y / 9 - top) / spanY
      material(biome, u, v, rgb, false)
      if (island === 'heartlands') {
        material('aureth-crown', u, v, crown, false)
        const west = 1 - geo.globeSmooth(690, 785, x)
        for (let channel = 0; channel < 3; channel++)
          rgb[channel] += west * (crown[channel] - rgb[channel])
      }
      const beach = (0.65 + geo.globeNoise(x / 5, y / 5) * 0.25) * Math.exp(-toWater[index] / 2.3)
      const light = geo.globeNoise(x / 31, y / 19) * 0.12 + 0.96
      for (let channel = 0; channel < 3; channel++)
        rgb[channel] = rgb[channel] * light * (1 - beach) + sand[channel] * beach
    }
    const bank = Math.exp(-toLand[index] / 8)
    const shelf = Math.exp(-toLand[index] / 25)
    const currents = geo.globeNoise(x / 23 + Math.cos(y / 24), y / 9)
    const ripple = geo.globeNoise(x / 4, y / 1.9)
    const swell = Math.sin(x * 0.25 + y * 0.7 + currents * 4)
    const foam = toLand[index] < 3.5 ? Math.max(0, swell) ** 3 * (1 - toLand[index] / 4) * 46 : 0
    const detail = (currents - 0.5) * 18 + (ripple - 0.5) * 7 + swell * 2.5 + foam
    const water = [
      13 + shelf * 13 + bank * 24 + detail,
      43 + shelf * 38 + bank * 47 + detail,
      71 + shelf * 46 + bank * 41 + detail,
    ]
    // The Uncharted image is the cartographer's illustration from the public veil.
    // The private traversable map and discovery data are never read by this script.
    const sx = Math.floor((px * veil.width) / textureWidth)
    const sy = Math.floor((py * veil.height) / textureHeight)
    const illustration =
      (veil.pixels[(sy * veil.width + sx) * 4 + 3] / 255) * geo.globeSmooth(8, 14, toLand[index])
    const ux = clampImageCoordinate(
      unchartedInfo.width * (0.5 + (((sx + 512) % 1024) - 512) / 255),
      unchartedInfo.width,
    )
    const uy = clampImageCoordinate(
      unchartedInfo.height * (0.5 + (sy - 429) / 114),
      unchartedInfo.height,
    )
    for (let channel = 0; channel < 3; channel++) {
      const paintedSea =
        water[channel] * (1 - illustration) +
        uncharted[(uy * unchartedInfo.width + ux) * 3 + channel] * illustration
      raw[(py * textureWidth + px) * 3 + channel] = clamp(
        rgb[channel] * coast + paintedSea * (1 - coast),
      )
    }
  }
}
await sharp(raw, { raw: { width: textureWidth, height: textureHeight, channels: 3 } })
  .webp({ quality: 86 })
  .toFile(resolve(art, 'archipelago/isola-globe-v03.webp'))
