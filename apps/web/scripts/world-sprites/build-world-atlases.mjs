import { readdir, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const catalogue = fileURLToPath(
  new URL('../../public/media/art/character-catalogue/', import.meta.url),
)
const filename = 'world-motion-v3.webp'
const width = 96
const height = 128
const facings = 4
const frames = 8
const columns = facings * frames
const stride = columns * width
const tau = Math.PI * 2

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

function blendPixel(source, output, index, x, y, light, detail) {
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
  output[index] = Math.max(0, Math.min(255, Math.round((red / alpha) * light * 1.025 + sharpen(0))))
  output[index + 1] = Math.max(
    0,
    Math.min(255, Math.round((green / alpha) * light * 1.012 + sharpen(1))),
  )
  output[index + 2] = Math.max(
    0,
    Math.min(255, Math.round((blue / alpha) * light * 1.013 + sharpen(2))),
  )
  output[index + 3] = Math.round(alpha)
}

// Four original painted views drive a connected deformation field. The feet
// trade support, the torso counters the stride, and the cloth follows late.
function paintFrame(source, facing, frame) {
  const output = Buffer.alloc(width * height * 4)
  const phase = frame === null ? 0 : (frame / frames) * tau
  const step = frame === null ? 0 : Math.sin(phase)
  const sway = frame === null ? 0 : Math.sin(phase - 0.9)
  const armPhase = frame === null ? 0 : Math.sin(phase - 0.24)
  const shift = frame === null ? 0 : Math.cos(phase)
  const ease = (value) => {
    const weight = Math.max(0, Math.min(1, value))
    return weight * weight * (3 - 2 * weight)
  }
  const stride = frame === null ? 1 : 0.72 + Math.abs(Math.cos(phase)) * 0.28
  const profile = facing % 2 === 1
  const direction = facing === 3 ? -1 : 1
  for (let y = 1; y < height - 1; y++) {
    const leg = Math.max(0, Math.min(1, (y - 72) / 42))
    const cloth = Math.max(0, 1 - Math.abs(y - 85) / 29)
    const torso = Math.max(0, 1 - Math.abs(y - 54) / 50)
    const upperBody = ease((y - 34) / 12) * ease((81 - y) / 17)
    // The shoulder stays attached as the lower arm swings. Taper into the
    // cloak and legs and keep the face and painted hands in the source art.
    const armHeight = ease((y - 41) / 20) * ease((88 - y) / 13)
    for (let x = 1; x < width - 1; x++) {
      const lateral = Math.tanh((x - width / 2) / 7)
      const swing = step * lateral
      const toe = Math.max(0, swing)
      const lift = toe * toe * (3 - 2 * toe) * (profile ? 7 : 11) * leg
      const support = frame === null ? 0 : -Math.cos(phase) * lateral * leg
      const reach = profile ? support * direction * 5.8 : swing * 2.1 * leg
      const armSide = Math.tanh((x - width / 2) / 9)
      const armWeight = armHeight * (profile ? 0.45 + Math.abs(armSide) * 0.55 : Math.abs(armSide))
      const armSwing = profile ? -armPhase * direction * armWeight : -armPhase * armSide * armWeight
      const lean = upperBody * (profile ? shift * direction * 1.2 : step * 1.1)
      const dx =
        reach +
        cloth * sway * lateral * 1.8 -
        torso * step * 0.82 +
        lean +
        armSwing * (profile ? 4 : 1.35)
      const depthStep = profile || frame === null ? 0 : support * (facing === 0 ? 3.2 : -3.2)
      const dy = depthStep - lift - torso * step * step * 1.3 + armSwing * (profile ? 0.9 : 2.7)
      // Close the stride during each passing pose. Compress only the lower
      // body so the hip and face stay registered to the same planted anchor.
      const centre = width / 2
      const widthScale = 1 - (1 - stride) * (profile ? leg : leg * 0.35)
      const sampleX = centre + (x - centre - dx) / widthScale
      const face = facing === 2 ? 0 : Math.max(0, 1 - Math.abs(y - 27) / 17)
      const light = 1.025 + (1 - x / width) * 0.045 + (1 - y / height) * 0.035 + face * 0.06
      blendPixel(source, output, (y * width + x) * 4, sampleX, y - dy, light, face * 0.46)
    }
  }
  return output
}

async function bake(folder) {
  const input = join(folder, 'sprites.webp')
  const output = join(folder, filename)
  const generated = await stat(output).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  const [source, script] = await Promise.all([stat(input), stat(fileURLToPath(import.meta.url))])
  if (generated && generated.mtimeMs > Math.max(source.mtimeMs, script.mtimeMs)) return
  const { data, info } = await sharp(input)
    .extract({ left: 0, top: 0, width: stride, height: 2 * height })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (info.width !== stride || info.height !== 2 * height || info.channels !== 4)
    throw new Error(`Invalid World atlas source in ${folder}`)
  const sheet = Buffer.alloc(data.length)
  for (let facing = 0; facing < facings; facing++) {
    const start = facing * frames
    const idle = paintFrame(frameFrom(data, start, 0), facing, null)
    for (let frame = 0; frame < frames; frame++) {
      // The source has distinct passing and extension silhouettes. Preserve
      // their alternation and layer the foot/cloth motion over those poses.
      const walk = frameFrom(data, start + ((frame + 1) % frames), 1)
      copyFrame(sheet, idle, start + frame, 0)
      copyFrame(sheet, paintFrame(walk, facing, frame), start + frame, 1)
    }
  }
  const temp = `${output}.${process.pid}.tmp`
  await sharp(sheet, { raw: { width: stride, height: 2 * height, channels: 4 } })
    .webp({ quality: 94, effort: 4 })
    .toFile(temp)
  await rename(temp, output)
}

const folders = (await readdir(catalogue, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory() && /-\d{4}$/.test(entry.name))
  .sort((a, b) => a.name.localeCompare(b.name))
  .flatMap(({ name }) => [1, 2].map((variant) => join(catalogue, name, `variant-${variant}`)))
if (!folders.length) throw new Error('The authored appearance source catalogue is missing')
for (const folder of folders) await bake(folder)
console.log(`Prepared ${folders.length} authored World motion atlases`)
