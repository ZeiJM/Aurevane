import { rename, stat, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import fleet from '../../src/world/ferry-fleet.json' with { type: 'json' }

const art = new URL('../../public/media/art/world/runtime/anime/', import.meta.url)
const manifest = new URL('../../src/world/ferry-fleet.json', import.meta.url)
const accent = {
  v05: { hue: 174, tolerance: 50, saturation: 0.28 },
  v06: { hue: 7, tolerance: 19, saturation: 0.53 },
  v07: { hue: 222, tolerance: 42, saturation: 0.3 },
}

function paintLivery(pixels, width, height, livery, traveling) {
  const source = accent[livery.hull]
  const frameWidth = traveling ? width / 2 : width
  const frameHeight = traveling ? height / 2 : height
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue
    const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]]
    const value = Math.max(r, g, b)
    const chroma = value - Math.min(r, g, b)
    if (!chroma || chroma / value <= source.saturation) continue
    const hue =
      60 *
      (value === r ? (g - b) / chroma : value === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma)
    const offset = ((hue - source.hue + 540) % 360) - 180
    if (Math.abs(offset) >= source.tolerance) continue

    const pixel = i / 4
    const row = Math.floor(pixel / width) % frameHeight
    const column = (pixel % width) % frameWidth
    const pennant = traveling
      ? row < frameHeight * 0.205
      : row < frameHeight * 0.16 && column >= frameWidth * 0.66
    const target = ((pennant ? livery.pennant : livery.sail) + offset * 0.45 + 360) / 60
    // Dye the colored fabric and trim without losing creases, painted
    // highlights or the warm brass and wood of the source illustrations.
    const weight = Math.min(1, (source.tolerance - Math.abs(offset)) / 12)
    for (let channel = 0; channel < 3; channel++) {
      const huePosition = (target + [5, 3, 1][channel]) % 6
      const relative = Math.max(0, Math.min(huePosition, 4 - huePosition, 1))
      const shaded = value - chroma * relative
      pixels[i + channel] = Math.round(
        pixels[i + channel] + weight * (shaded - pixels[i + channel]),
      )
    }
  }
}

export async function bakeFerryFleet() {
  const dependencies = await Promise.all([stat(fileURLToPath(import.meta.url)), stat(manifest)])
  const sources = new Map()
  for (const [service, livery] of Object.entries(fleet)) {
    for (const artType of ['passenger', 'travel']) {
      const name = `ferry-${artType}-hull`
      const input = new URL(`${name}-${livery.hull}.webp`, art)
      const output = new URL(`${name}-${service}-v01.webp`, art)
      const [source, generated] = await Promise.all([
        stat(input),
        stat(output).catch((error) => {
          if (error.code !== 'ENOENT') throw error
        }),
      ])
      if (
        generated &&
        [source, ...dependencies].every((dependency) => generated.mtimeMs > dependency.mtimeMs)
      )
        continue
      if (!sources.has(input.href))
        sources.set(
          input.href,
          await sharp(fileURLToPath(input))
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true }),
        )
      const { data, info } = sources.get(input.href)
      const pixels = Buffer.from(data)
      paintLivery(pixels, info.width, info.height, livery, artType === 'travel')
      const temp = new URL(`./${name}-${service}-v01.${process.pid}.tmp`, art)
      await writeFile(
        temp,
        await sharp(pixels, { raw: info }).webp({ quality: 92, effort: 4 }).toBuffer(),
      )
      await rename(temp, output)
    }
  }
}

if (import.meta.main) await bakeFerryFleet()
