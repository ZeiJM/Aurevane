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
import { bakeFerryFleet } from './build-ferry-fleet.mjs'
import { cardinalGait, diagonalGait, worldBootPose } from './world-walk-gait.mjs'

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

function paintPixel(source, output, index, x, y, light) {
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
  // Composite the nearer painted pixels over the shaded boot behind them.
  const background = output[index + 3] * (1 - alpha / 255)
  const combined = alpha + background
  const samples = [red, green, blue]
  for (let channel = 0; channel < samples.length; channel++) {
    const shaded = Math.min(255, (samples[channel] / alpha) * light * channelTint[channel])
    output[index + channel] = Math.round(
      (shaded * alpha + output[index + channel] * background) / combined,
    )
  }
  output[index + 3] = Math.round(combined)
}

function luminance(frame, index) {
  return frame[index] * 0.2126 + frame[index + 1] * 0.7152 + frame[index + 2] * 0.0722
}

function restorePaintedDetails(frame) {
  const output = Buffer.from(frame)
  const row = width * 4
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * row + x * 4
      // Leave coverage and translucent edges alone so outlines blend at any zoom.
      if (
        frame[i + 3] < 248 ||
        frame[i - 1] < 248 ||
        frame[i + 7] < 248 ||
        frame[i - row + 3] < 248 ||
        frame[i + row + 3] < 248
      )
        continue
      const average =
        (luminance(frame, i - 4) +
          luminance(frame, i + 4) +
          luminance(frame, i - row) +
          luminance(frame, i + row)) /
        4
      const detail = Math.round(Math.max(-12, Math.min(12, (luminance(frame, i) - average) * 0.52)))
      for (let channel = 0; channel < 3; channel++) {
        output[i + channel] = Math.max(0, Math.min(255, frame[i + channel] + detail))
      }
    }
  }
  return output
}

function ease(value) {
  const amount = Math.max(0, Math.min(1, value))
  return amount * amount * (3 - 2 * amount)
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

// Read each shin from the standing art. Track upward from the ankle until
// the boot joins the hem. This works for open trousers, robes and digitigrade
// feet without slicing through the cape or flattening their silhouettes.
function readBoot(source, low, high, profile = false) {
  const sole = 113
  const rows = []
  let centre = (low + high) / 2
  const getRun = (y, pivot, radius) => {
    const first = Math.max(1, low, Math.round(pivot - radius))
    const last = Math.min(width - 2, high, Math.round(pivot + radius))
    let left = last + 1
    let right = first - 1
    for (let x = first; x <= last; x++) {
      if (source[(y * width + x) * 4 + 3] < 96) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
    }
    return right >= left ? [left, right] : null
  }
  const ankle = getRun(105, centre, 12) ?? getRun(109, centre, 12)
  if (!ankle) return null
  centre = (ankle[0] + ankle[1]) / 2
  const ankleWidth = ankle[1] - ankle[0] + 1
  let top = 105
  rows[top] = ankle
  const limit = profile
    ? Math.min(13, Math.max(8, ankleWidth * 1.26))
    : Math.max(9, ankleWidth * 1.65)
  for (let y = 104; y >= 87; y--) {
    const pixels = getRun(y, centre, Math.max(7, ankleWidth))
    if (!pixels || pixels[1] - pixels[0] + 1 > limit) break
    rows[y] = pixels
    centre = (pixels[0] + pixels[1]) / 2
    top = y
  }
  const ankleX = (ankle[0] + ankle[1]) / 2
  for (let y = 106; y < sole; y++) rows[y] = getRun(y, ankleX, 14)
  return { rows, top, ankleX, rootX: centre, sole }
}

function gaitRig(source, centre, profile) {
  const mid = Math.round(centre)
  let feet = profile
    ? [readBoot(source, mid - 14, mid + 14, true)]
    : [readBoot(source, mid - 23, mid - 1), readBoot(source, mid + 1, mid + 23)]
  // A profile often contains only the nearer boot. Both feet keep the same
  // silhouette from that view. Their depth and swing separate at playback.
  feet = feet.filter(Boolean)
  if (!feet.length) return null
  const [left, right = left] = feet
  const body = Buffer.from(source)
  for (const foot of feet) {
    for (let y = foot.top; y < foot.sole; y++) {
      const bounds = foot.rows[y]
      if (!bounds) continue
      for (let x = bounds[0] - 1; x <= bounds[1] + 1; x++) {
        const i = (y * width + x) * 4 + 3
        body[i] = Math.round(body[i] * (1 - ease((y - foot.top) / 3)))
      }
    }
  }
  return { body, feet: [left, right] }
}

function moveBoot(foot, pose, side, forwardX, forwardY, bounce, profile) {
  const shin = 105 - foot.top
  const reach = Math.min(profile ? 7 : 8, (foot.sole - foot.top) * 0.58)
  const horizontal = pose.reach * reach * forwardX
  const depth = pose.reach * 3.1 * forwardY
  const lift =
    pose.lift * (profile ? Math.min(3.4, 1.7 + shin * 0.19) : Math.min(5.5, 2 + shin * 0.26))
  const track = profile ? side * 0.6 : side * 0.45
  const rootX = foot.rootX + track + horizontal * 0.12
  const rootY = foot.top - bounce
  const kneeX =
    foot.rootX + track + horizontal * 0.43 + forwardX * pose.bend * (profile ? 1.25 : 1.75)
  const ankleX = foot.ankleX + track + horizontal
  // A short exposed shin can run out of room under a long coat. Keep the
  // ankle below its root and the knee between them throughout the swing.
  const ankleY = Math.max(rootY + 0.5, 105 + depth - lift)
  const restKneeY = foot.top + shin * 0.48
  const kneeY = rootY + (ankleY - rootY) * (0.48 - pose.bend * 0.12)
  const toeRoll = forwardX * pose.roll * 0.16
  return { foot, rootX, rootY, kneeX, kneeY, restKneeY, ankleX, ankleY, depth, toeRoll }
}

function paintBoot(source, output, leg, light, widthScale = 1) {
  const { foot, rootX, rootY, kneeX, kneeY, restKneeY, ankleX, ankleY, toeRoll } = leg
  for (let y = Math.max(1, Math.floor(rootY)); y < Math.min(height - 1, ankleY + 9); y++) {
    let ySrc
    let xShift
    if (y >= ankleY) {
      // Keep the sole attached to the ankle. The swing rolls around that ankle.
      ySrc = y - ankleY + 105
      xShift = ankleX - foot.ankleX
    } else if (y >= kneeY && ankleY > kneeY) {
      const amount = (y - kneeY) / (ankleY - kneeY)
      ySrc = restKneeY + (105 - restKneeY) * amount
      xShift =
        kneeX + (ankleX - kneeX) * amount - (foot.rootX + (foot.ankleX - foot.rootX) * amount)
    } else {
      const amount = Math.max(0, (y - rootY) / Math.max(1, kneeY - rootY))
      ySrc = foot.top + (restKneeY - foot.top) * amount
      xShift = rootX + (kneeX - rootX) * amount - foot.rootX
    }
    const row = foot.rows[Math.round(ySrc)]
    if (!row) continue
    const centre = (row[0] + row[1]) / 2
    const half = ((row[1] - row[0]) / 2 + 1) * widthScale
    const left = Math.max(1, Math.floor(centre + xShift - half))
    const right = Math.min(width - 2, Math.ceil(centre + xShift + half))
    for (let x = left; x <= right; x++)
      paintPixel(
        source,
        output,
        (y * width + x) * 4,
        centre + (x - xShift - centre) / widthScale,
        ySrc - toeRoll * (x - ankleX) * ease((y - ankleY) / 4),
        light,
      )
  }
}

function paintFrame(source, facing, frame, centre, rig, forwardX, forwardY) {
  const output = Buffer.alloc(width * height * 4)
  const time = frame === null ? 0 : frame / frames + 0.14
  const walking = frame !== null
  const profile = forwardY === 0
  const gait = walking ? Math.cos(time * Math.PI * 2) : 0
  // A small rise on each passing step. The head, shoulder width, and costume
  // retain their proportions. Only the lower hem and sleeves follow the legs.
  const bounce = walking && !profile ? 0.54 * Math.sin(time * Math.PI * 2) ** 2 : 0
  if (walking && rig) {
    const legs = rig.feet.map((foot, i) =>
      moveBoot(
        foot,
        worldBootPose(time + i / 2, profile),
        i ? 1 : -1,
        forwardX,
        forwardY,
        bounce,
        profile,
      ),
    )
    // Feet heading toward the camera can pass in front of their companions.
    // In profile the visible side stays near instead of exchanging boot ink.
    if (forwardY !== 0) legs.sort((a, b) => a.depth - b.depth)
    paintBoot(source, output, legs[0], profile ? 0.78 : 0.88, profile ? 0.86 : 1)
    paintBoot(source, output, legs[1], 1.03)
  }
  const body = walking && rig ? rig.body : source
  for (let y = 1; y < height - 1; y++) {
    const torsoY = y + bounce * (1 - ease((y - 80) / 23))
    // The profile's central chest stays registered. Give the lower sleeve
    // room to follow the cadence without stretching the shoulder or face.
    const sleeve = walking
      ? profile
        ? 0.28 * ease((y - 62) / 9) * (1 - ease((y - 74) / 8))
        : ease((y - 43) / 15) * (1 - ease((y - 68) / 12))
      : 0
    const hem = walking ? ease((y - 76) / 16) * (1 - ease((y - 94) / 9)) : 0
    const face = facing === 2 ? 0 : Math.max(0, 1 - Math.abs(y - 27) / 17)
    for (let x = 1; x < width - 1; x++) {
      const light = 1.025 + (1 - x / width) * 0.045 + (1 - y / height) * 0.035 + face * 0.06
      const outer = ease((Math.abs(x - centre) - 7) / 9)
      const side = x < centre ? -1 : 1
      const armSwing = sleeve * gait * (profile ? 1 - outer : side * outer)
      paintPixel(
        body,
        output,
        (y * width + x) * 4,
        x + forwardX * (2.4 * armSwing - 1.15 * gait * hem) - forwardY * 0.65 * gait * hem,
        torsoY + armSwing * forwardY * 1.25,
        light,
      )
    }
  }
  return restorePaintedDetails(output)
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
    const [forwardX, forwardY] = (diagonal ? diagonalGait : cardinalGait)[row]
    const rig = gaitRig(registered, centre, forwardY === 0)
    const idle = paintFrame(registered, facing, null, centre, rig, forwardX, forwardY)
    copyFrame(sheet, idle, 0, row)
    for (let frame = 0; frame < frames; frame++) {
      copyFrame(
        sheet,
        paintFrame(registered, facing, frame, centre, rig, forwardX, forwardY),
        frame + 1,
        row,
      )
    }
  }
  return sharp(sheet, { raw: { width: stride, height: count * height, channels: 4 } })
    .webp({ quality: 95, alphaQuality: 100, smartSubsample: true, effort: 4 })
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
    stat(new URL('./world-walk-gait.mjs', import.meta.url)),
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
  await bakeFerryFleet()
  console.log(`Prepared ${folders.length} authored World motion atlases`)
}
