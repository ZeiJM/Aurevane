import { createHash } from 'node:crypto'
import { mkdir, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import sharp from 'sharp'

// The World renderer reads idle and walk from the first two motion-atlas rows.
// Authored appearance frames use the 2x version of the 48×64 logical frame.
const FACINGS = ['south', 'east', 'north', 'west']
const WIDTH = 96
const HEIGHT = 128
const FRAMES = 8
const WALK_FILE = Array.from({ length: FRAMES }, (_, frame) => frame)

async function verifyFrame(frameFile) {
  const { info, data } = await sharp(frameFile)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  if (info.width !== WIDTH || info.height !== HEIGHT)
    throw new Error(`${frameFile} must be ${WIDTH}×${HEIGHT}`)
  let visible = 0
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const alpha = data[(y * WIDTH + x) * 4 + 3]
      if (alpha < 32) continue
      if (x === 0 || x === WIDTH - 1 || y === 0 || y === HEIGHT - 1)
        throw new Error(`${frameFile} touches the frame edge at ${x},${y}`)
      visible++
    }
  }
  if (visible < WIDTH * HEIGHT * 0.05) throw new Error(`${frameFile} is empty or too small`)
  return createHash('sha256').update(data).digest('hex')
}

async function packAtlas(inputDir, atlasFile) {
  const layers = []
  for (const [direction, facing] of FACINGS.entries()) {
    const idle = join(inputDir, `${facing}-idle.png`)
    await verifyFrame(idle)
    const walkHashes = new Set()
    for (const frame of WALK_FILE) {
      const walk = join(inputDir, `${facing}-${frame}.png`)
      walkHashes.add(await verifyFrame(walk))
      const left = (direction * FRAMES + frame) * WIDTH
      layers.push({ input: idle, top: 0, left }, { input: walk, top: HEIGHT, left })
    }
    if (walkHashes.size !== FRAMES) throw new Error(`${facing} has duplicate walk frames`)
  }
  const width = FACINGS.length * FRAMES * WIDTH
  const height = 2 * HEIGHT
  await mkdir(dirname(atlasFile), { recursive: true })
  await sharp({ create: { width, height, channels: 4, background: 'transparent' } })
    .composite(layers)
    .webp({ quality: 86, alphaQuality: 100, effort: 6 })
    .toFile(atlasFile)
  const { size } = await stat(atlasFile)
  console.log(
    JSON.stringify(
      {
        width,
        height,
        facings: FACINGS,
        idlePoses: FACINGS.length,
        walkFrames: FACINGS.length * FRAMES,
        encodedBytes: size,
        decodedRgbaBytes: width * height * 4,
      },
      null,
      2,
    ),
  )
}

const [inputDir, atlasFile] = process.argv.slice(2)
if (!inputDir || !atlasFile) throw new Error('Usage: node pack-atlas.mjs FRAME_DIR ATLAS.webp')
await packAtlas(inputDir, atlasFile)
