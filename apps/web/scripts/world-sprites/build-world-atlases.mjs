import { readdir, rename, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import {
  AUTHORED_WORLD_MOTION,
  WORLD_DIAGONAL_FACINGS,
  WORLD_DIAGONAL_MOTION_FILENAME,
} from '../../src/appearance/appearance-world-motion-layout.ts'
import { turnPaintedSprite } from './world-diagonal-art.mjs'

const catalogue = fileURLToPath(
  new URL('../../public/media/art/character-catalogue/', import.meta.url),
)
const { filename, width, height, frames, facings } = AUTHORED_WORLD_MOTION
const sourceFrames = 8
const sourceStride = facings * sourceFrames * width
const stride = (frames + 1) * width
const channelTint = [1.025, 1.012, 1.013]

function frameFrom(source, column, row) {
  const frame = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) {
    const start = ((row * height + y) * sourceStride + column * width) * 4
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

// The authored profile stride contains separate, painted boots. Find their
// contact positions independently of the cape, then animate them back toward
// the hips. The front and back views use their own standing left/right legs.
function profileFeet(stride, centre) {
  const extents = [[], []]
  for (let y = 105; y <= 113; y++)
    for (let x = 1; x < width - 1; x++)
      if (stride[(y * width + x) * 4 + 3] >= 128) extents[Number(x > centre)].push(x)
  if (extents.some((pixels) => pixels.length < 8)) return null
  const anchors = extents.map((pixels) => pixels.reduce((sum, x) => sum + x, 0) / pixels.length)
  return anchors[1] - anchors[0] >= 9 ? anchors : null
}

function paintFrame(source, stride, facing, frame, centre, anchors, turn = 0) {
  const output = Buffer.alloc(width * height * 4)
  const walking = frame !== null
  const time = walking ? frame / frames + 0.11 : 0
  const first = footAt(time)
  const second = footAt(time + 0.5)
  const profile = !turn && facing % 2 === 1
  const forward = facing === 3 ? -1 : 1
  const weight = walking ? Math.cos(time * Math.PI * 2) : 0
  // The torso rises through the passing pose while planted feet stay fixed.
  const rise = walking ? 0.65 * Math.sin(time * Math.PI * 2) ** 2 : 0
  const profileLayers = [
    { pose: second, sign: -forward, stride: 7, lift: 5, shade: 0.82 },
    { pose: first, sign: forward, stride: 9, lift: 6, shade: 1 },
  ]
  for (let y = 1; y < height - 1; y++) {
    const leg = walking ? ease((y - 76) / 33) : 0
    const lift = walking ? ease((y - 90) / 18) : 0
    const shin = walking ? ease((y - 85) / 17) : 0
    const torsoY = y + rise * (1 - ease((y - 69) / 28))
    const arm = walking ? ease((y - 43) / 17) * (1 - ease((y - 67) / 14)) : 0
    const hem = walking ? ease((y - 71) / 18) * (1 - shin) * weight : 0
    const face = facing === 2 ? 0 : Math.max(0, 1 - Math.abs(y - 27) / 17)
    for (let x = 1; x < width - 1; x++) {
      const index = (y * width + x) * 4
      const light = 1.025 + (1 - x / width) * 0.045 + (1 - y / height) * 0.035 + face * 0.06
      const sleeve = profile ? 1 - ease((Math.abs(x - centre) - 8) / 11) : 0
      if (profile && anchors && shin > 0) {
        // Paint far then near using each boot's own ink. A planted foot
        // remains on the ground while the other clears it and passes it.
        paintPixel(source, output, index, x - hem, torsoY, light, 0, 1 - shin)
        for (const layer of profileLayers) {
          const anchor = anchors[Number(layer.sign > 0)]
          const sampleX =
            x - forward * layer.stride * layer.pose.reach * leg + (anchor - centre) * leg
          const opacity = shin * ease((layer.sign * (sampleX - centre) + 2) / 4)
          if (opacity > 0)
            paintPixel(
              stride,
              output,
              index,
              sampleX,
              y + layer.lift * layer.pose.lift * lift,
              light * layer.shade,
              0,
              opacity,
            )
        }
      } else if (profile && walking) {
        // Swing the sleeve against the stride. If the source has no separable
        // boot ink, move the whole shin under its original garment.
        paintPixel(
          source,
          output,
          index,
          x -
            forward *
              ((anchors ? 0 : 6 * first.reach * leg) + hem - 3.2 * first.reach * sleeve * arm),
          torsoY + (anchors ? 0 : 4 * first.lift * lift),
          light,
          0,
        )
      } else {
        // Keep the shoulders, head and costume proportions fixed. In the
        // axial views opposing knees and ankles pass with a small weight shift.
        const right = ease((x - centre + 3) / 6)
        const reach = first.reach + (second.reach - first.reach) * right
        const stepLift = first.lift + (second.lift - first.lift) * right
        const dx = ((right * 2 - 1) * 1.45 + turn * 3.5) * reach * leg + hem
        const armSwing = (2 * right - 1) * weight * arm * ease((Math.abs(x - centre) - 8) / 9)
        const armAcross = turn * armSwing * 1.35
        paintPixel(
          source,
          output,
          index,
          x - dx + armAcross,
          torsoY + stepLift * 5.5 * lift + armSwing * 1.6,
          light,
          face * 0.46,
        )
      }
    }
  }
  return output
}

async function readMotionSource(input) {
  const { data, info } = await sharp(input)
    .extract({ left: 0, top: 0, width: sourceStride, height: 2 * height })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (info.width !== sourceStride || info.height !== 2 * height || info.channels !== 4)
    throw new Error(`Invalid World atlas source ${input}`)
  return data
}

function renderMotionSheet(data, diagonal) {
  const count = diagonal ? WORLD_DIAGONAL_FACINGS.length : facings
  const sheet = Buffer.alloc(stride * height * count * 4)
  for (let row = 0; row < count; row++) {
    const heading = WORLD_DIAGONAL_FACINGS[row]
    const facing = diagonal ? (heading.startsWith('north') ? 2 : 0) : row
    const start = facing * sourceFrames
    const axial = frameFrom(data, start, 0)
    const profile = diagonal
      ? frameFrom(data, (heading.endsWith('east') ? 1 : 3) * sourceFrames, 0)
      : null
    const turn = diagonal ? (heading.endsWith('east') ? 1 : -1) : 0
    const registered = profile
      ? turnPaintedSprite(
          axial,
          profile,
          width,
          height,
          turn,
          bootCentre(axial),
          bootCentre(profile),
        )
      : axial
    const centre = bootCentre(registered)
    const stridePose = frameFrom(data, start + 1, 1)
    const anchors = facing % 2 === 1 ? profileFeet(stridePose, centre) : null
    const idle = paintFrame(registered, stridePose, facing, null, centre, anchors, turn)
    copyFrame(sheet, idle, 0, row)
    for (let frame = 0; frame < frames; frame++) {
      copyFrame(
        sheet,
        paintFrame(registered, stridePose, facing, frame, centre, anchors, turn),
        frame + 1,
        row,
      )
    }
  }
  return sharp(sheet, { raw: { width: stride, height: count * height, channels: 4 } })
    .webp({ quality: 94, effort: 4 })
    .toBuffer()
}

export async function renderWorldMotionAtlas(input, diagonal = false) {
  return renderMotionSheet(await readMotionSource(input), diagonal)
}

async function bake(folder) {
  const input = join(folder, 'sprites.webp')
  const dependencies = await Promise.all([
    stat(input),
    stat(fileURLToPath(import.meta.url)),
    stat(new URL('./world-diagonal-art.mjs', import.meta.url)),
    stat(new URL('../../src/appearance/appearance-world-motion-layout.ts', import.meta.url)),
  ])
  let data
  for (const [name, diagonal] of [
    [filename, false],
    [WORLD_DIAGONAL_MOTION_FILENAME, true],
  ]) {
    const output = join(folder, name)
    const generated = await stat(output).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    if (generated && dependencies.every((dependency) => generated.mtimeMs > dependency.mtimeMs))
      continue
    data ??= await readMotionSource(input)
    const temp = `${output}.${process.pid}.tmp`
    await writeFile(temp, await renderMotionSheet(data, diagonal))
    await rename(temp, output)
  }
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
