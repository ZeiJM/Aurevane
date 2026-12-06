import { readdir, rename, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const catalogue = fileURLToPath(
  new URL('../../public/media/art/character-catalogue/', import.meta.url),
)
const filename = 'world-motion-v5.webp'
const width = 96
const height = 128
const facings = 4
const frames = 8
const columns = facings * frames
const stride = columns * width
const channelTint = [1.025, 1.012, 1.013]

function frameFrom(source, column, row) {
  const frame = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) {
    const start = ((row * height + y) * stride + column * width) * 4
    source.copy(frame, y * width * 4, start, start + width * 4)
  }
  return frame
}

function copyFrame(sheet, input, column, row) {
  for (let y = 0; y < height; y++) {
    const start = y * width * 4
    input.copy(sheet, ((row * height + y) * stride + column * width) * 4, start, start + width * 4)
  }
}

function paintPixel(source, output, index, x, y, light, detail, opacity = 1) {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  if (ix < 0 || ix + 1 >= width || iy < 0 || iy + 1 >= height) return
  const tx = x - ix
  const ty = y - iy
  const a = (iy * width + ix) * 4
  const corners = [a, a + 4, a + width * 4, a + (width + 1) * 4]
  const weights = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty]
  let alpha = 0
  let red = 0
  let green = 0
  let blue = 0
  for (let i = 0; i < corners.length; i++) {
    const base = corners[i]
    const weight = weights[i] * source[base + 3]
    alpha += weight
    red += source[base] * weight
    green += source[base + 1] * weight
    blue += source[base + 2] * weight
  }
  if (alpha < 1) return
  const center = (Math.round(y) * width + Math.round(x)) * 4
  const neighbours = [center - 4, center + 4, center - width * 4, center + width * 4]
  const sharpen = (channel) => {
    if (!detail || neighbours.some((pixel) => source[pixel + 3] < 238)) return 0
    return (
      detail *
      (source[center + channel] -
        neighbours.reduce((sum, pixel) => sum + source[pixel + channel], 0) / 4)
    )
  }
  // Composite the nearer painted pixels over the shaded boot behind them.
  const coverage = alpha * opacity
  const background = output[index + 3] * (1 - coverage / 255)
  const combined = coverage + background
  const samples = [red, green, blue]
  for (let channel = 0; channel < samples.length; channel++) {
    const shade = (samples[channel] / alpha) * light * channelTint[channel] + sharpen(channel)
    const shaded = Math.max(0, Math.min(255, shade))
    output[index + channel] = Math.round(
      (shaded * coverage + output[index + channel] * background) / combined,
    )
  }
  output[index + 3] = Math.round(combined)
}

function ease(value) {
  const amount = Math.max(0, Math.min(1, value))
  return amount * amount * (3 - 2 * amount)
}

/** Each boot passes backward on the ground, then clears it on the way forward. */
function footAt(phase) {
  const stance = 0.56
  const time = phase % 1
  if (time < stance) return { reach: 1 - (2 * time) / stance, lift: 0 }
  const swing = (time - stance) / (1 - stance)
  return { reach: 2 * ease(swing) - 1, lift: Math.sin(Math.PI * swing) ** 1.5 }
}

function bootCentre(source) {
  // Authored sprites share the y=113 ground anchor. Read the painted shins
  // above it, since capes and tails can make the whole silhouette asymmetric.
  let left = width
  let right = -1
  for (let y = 101; y < 112; y++)
    for (let x = 0; x < width; x++) {
      if (source[(y * width + x) * 4 + 3] < 128) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
    }
  return right < left ? width / 2 : (left + right) / 2
}

// Keep the portrait, shoulders and torso registered across the whole cycle.
// The profile's far boot is restricted to the shin and foot. The coat and
// upper leg remain a single painting. In the other views the two ankles
// trade lift in their respective halves of the registered painting.
function paintFrame(source, facing, frame, centre) {
  const output = Buffer.alloc(width * height * 4)
  const time = frame === null ? 0 : frame / frames + 0.22
  const near = footAt(time)
  const far = footAt(time + 0.5)
  const side = facing % 2 === 1
  const direction = facing === 3 ? -1 : 1
  for (let y = 1; y < height - 1; y++) {
    const shin = frame === null ? 0 : ease((y - 77) / 35)
    const ankle = frame === null ? 0 : ease((y - 93) / 19)
    const farBoot = side && frame !== null ? 0.85 * ease((y - 96) / 10) : 0
    const face = facing === 2 ? 0 : Math.max(0, 1 - Math.abs(y - 27) / 17)
    for (let x = 1; x < width - 1; x++) {
      const index = (y * width + x) * 4
      const light = 1.025 + (1 - x / width) * 0.045 + (1 - y / height) * 0.035 + face * 0.06
      const otherLeg = ease((x - centre + 4) / 8)
      const reach = near.reach + (far.reach - near.reach) * otherLeg
      const lift = near.lift + (far.lift - near.lift) * otherLeg
      if (farBoot > 0) {
        const farX = x - direction * 9 * far.reach * shin
        const opacity = farBoot * ease((13 - Math.abs(farX - centre)) / 5)
        if (opacity > 0)
          paintPixel(
            source,
            output,
            index,
            farX,
            y + 4 * far.lift * ankle,
            light * 0.76,
            0,
            opacity,
          )
      }
      const dx = side ? direction * 9 * near.reach * shin : 1.5 * reach * shin * (2 * otherLeg - 1)
      const dy = (side ? 4 * near.lift : 3.5 * lift) * ankle
      paintPixel(source, output, index, x - dx, y + dy, light, face * 0.46)
    }
  }
  return output
}

export async function renderWorldMotionAtlas(input) {
  const { data, info } = await sharp(input)
    .extract({ left: 0, top: 0, width: stride, height })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (info.width !== stride || info.height !== height || info.channels !== 4)
    throw new Error(`Invalid World atlas source ${input}`)
  const sheet = Buffer.alloc(data.length * 2)
  for (let facing = 0; facing < facings; facing++) {
    const start = facing * frames
    const registered = frameFrom(data, start, 0)
    const centre = bootCentre(registered)
    const idle = paintFrame(registered, facing, null, centre)
    for (let frame = 0; frame < frames; frame++) {
      copyFrame(sheet, idle, start + frame, 0)
      copyFrame(sheet, paintFrame(registered, facing, frame, centre), start + frame, 1)
    }
  }
  return sharp(sheet, { raw: { width: stride, height: 2 * height, channels: 4 } })
    .webp({ quality: 94, effort: 4 })
    .toBuffer()
}

async function bake(folder) {
  const input = join(folder, 'sprites.webp')
  const output = join(folder, filename)
  const generated = await stat(output).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  const [source, script] = await Promise.all([stat(input), stat(fileURLToPath(import.meta.url))])
  if (generated && generated.mtimeMs > Math.max(source.mtimeMs, script.mtimeMs)) return
  const temp = `${output}.${process.pid}.tmp`
  await writeFile(temp, await renderWorldMotionAtlas(input))
  await rename(temp, output)
}

if (import.meta.main) {
  const folders = (await readdir(catalogue, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && /-\d{4}$/.test(entry.name))
    .sort((a, b) => a.name.localeCompare(b.name))
    .flatMap(({ name }) => [1, 2].map((variant) => join(catalogue, name, `variant-${variant}`)))
  if (!folders.length) throw new Error('The authored appearance source catalogue is missing')
  for (const folder of folders) await bake(folder)
  console.log(`Prepared ${folders.length} authored World motion atlases`)
}
