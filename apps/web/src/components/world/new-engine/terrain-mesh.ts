// The supplied travel engine's retained, painter-ordered terrain batches.
// Aurevane supplies its own grid dimensions, coastline and terrain materials.
import { Container, Geometry, Mesh, Shader, State, Texture, UniformGroup } from 'pixi.js'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import type { WorldAtlasCell, WorldSectorView } from '@/world/types'
import { WORLD_MAP_WIDTH, wrapAtlasColumn } from '@/world/topology'
import { hashString } from '@/world/terrain-gen'
import { travelMaterialAt } from '../new-engine-sector-map'
import { regionalGround } from '../map-art-source'
import { linearRenderColor, terrainFragment, terrainVertex, textureRanges } from './terrain-shader'

export type TravelGroundSource = WorldSectorView | WorldAtlasCell
export const worldTerrainUnit = 32
const unit = worldTerrainUnit
const tileCorners = [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]
const materialKinds = { noise: 1, image: 2, water: 3, seabed: 4, grain: 6 } as const
const colors = new Map<number, ReturnType<typeof linearRenderColor>>()
function linearPalette(color: number) {
  const saved = colors.get(color)
  if (saved) return saved
  const rgb = linearRenderColor(color)
  colors.set(color, rgb)
  return rgb
}

export function terrainChartAddress(column: number, row: number, charted: boolean) {
  return `${charted ? wrapAtlasColumn(column) : column}:${row}`
}

export function travelGroundBatches({
  source,
  column,
  row,
  charted,
  sourceAt,
}: {
  source: TravelGroundSource
  column: number
  row: number
  charted: boolean
  sourceAt: (column: number, row: number) => TravelGroundSource | undefined
}) {
  const make = () => ({
    positions: [] as number[],
    uvs: [] as number[],
    colors: [] as number[],
    kinds: [] as number[],
    slots: [] as number[],
    waves: [] as number[],
    relief: [] as number[],
  })
  const bed = make(),
    surface = make(),
    land = make()
  const water = (kind: string) => kind === '~' || kind === 'w' || kind === 'i'
  const at = (x: number, y: number) => {
    const dx = Math.floor(x / GRID_WIDTH),
      dy = Math.floor(y / GRID_HEIGHT)
    const neighbor = dx || dy ? sourceAt(column + dx, row + dy) : source
    if (!neighbor) return
    const localX = x - dx * GRID_WIDTH,
      localY = y - dy * GRID_HEIGHT
    if (
      'cells' in neighbor &&
      !neighbor.charted &&
      !neighbor.cells.some((cell) => cell.x === localX && cell.y === localY)
    )
      return
    return travelMaterialAt(neighbor, localX, localY, charted)
  }
  const sampleWidth = GRID_WIDTH + 2
  const samples = Array.from({ length: sampleWidth * (GRID_HEIGHT + 2) }, (_, index) =>
    at((index % sampleWidth) - 1, Math.floor(index / sampleWidth) - 1),
  )
  const sample = (x: number, y: number) => samples[(y + 1) * sampleWidth + x + 1]
  const flat = (kind: string) => kind === '=' || kind === 'b' || kind === 'j'
  const organic = (kind: string) => !water(kind) && !flat(kind) && kind !== 'l'
  const contact = (cells: (string | undefined)[]) =>
    cells.some((kind) => kind !== undefined && water(kind)) &&
    cells.some((kind) => kind !== undefined && organic(kind)) &&
    cells.every((kind) => kind === undefined || !flat(kind))
  const worldX = (charted ? wrapAtlasColumn(column) : column) * GRID_WIDTH
  const worldY = row * GRID_HEIGHT
  const coastOffset = (x: number, y: number, axis: 'x' | 'y') => {
    const east = charted ? (worldX + x) % WORLD_MAP_WIDTH : worldX + x
    return (hashString(`bank:${east}:${worldY + y}:${axis}`) % 100) / 100 - 0.5
  }

  function tileOutline(x: number, y: number) {
    const ring = [
      [x, y],
      [x + 0.5, y],
      [x + 1, y],
      [x + 1, y + 0.5],
      [x + 1, y + 1],
      [x + 0.5, y + 1],
      [x, y + 1],
      [x, y + 0.5],
    ] as const
    return ring.map(([px, py]) => {
      const col = Math.floor(px),
        row = Math.floor(py)
      if (px !== col && contact([sample(col, row - 1)?.kind, sample(col, row)?.kind]))
        return [px, py + coastOffset(px, py, 'y') * 0.42] as const
      if (py !== row && contact([sample(col - 1, row)?.kind, sample(col, row)?.kind]))
        return [px + coastOffset(px, py, 'x') * 0.42, py] as const
      return [px, py] as const
    })
  }
  // Matching corner colors across tiles keep trees and outcrops from sitting
  // on square swatches. The art and legal terrain remain separate.
  const corners = Array.from({ length: (GRID_WIDTH + 1) * (GRID_HEIGHT + 1) }, (_, index) => {
    const x = index % (GRID_WIDTH + 1),
      y = Math.floor(index / (GRID_WIDTH + 1))
    const colors = [sample(x - 1, y - 1), sample(x, y - 1), sample(x - 1, y), sample(x, y)]
      .filter((cell) => cell && organic(cell.kind))
      .map((cell) => linearPalette(cell!.color))
    if (!colors.length) return
    return {
      r: colors.reduce((sum, cell) => sum + cell.r, 0) / colors.length,
      g: colors.reduce((sum, cell) => sum + cell.g, 0) / colors.length,
      b: colors.reduce((sum, cell) => sum + cell.b, 0) / colors.length,
    }
  })
  const tile = (
    batch: ReturnType<typeof make>,
    x: number,
    y: number,
    color: number,
    kind: number,
    slot: number,
    depth: number,
    frozen: number,
    blend = false,
    bank = false,
  ) => {
    const base = linearPalette(color)
    const add = (px: number, py: number, rgb = base) => {
      batch.positions.push(px * unit, py * unit)
      batch.uvs.push((worldX + px) / 8, -(worldY + py) / 8)
      batch.colors.push(rgb.r, rgb.g, rgb.b, 1)
      batch.kinds.push(kind)
      batch.slots.push(slot)
      batch.waves.push(-1)
      batch.relief.push(depth, frozen)
    }
    if (bank) {
      const outline = tileOutline(x, y)
      for (let edge = 0; edge < outline.length; edge++) {
        add(x + 0.5, y + 0.5)
        add(...outline[edge]!)
        add(...outline[(edge + 1) % outline.length]!)
      }
    } else {
      for (let corner = 0; corner < tileCorners.length; corner += 2) {
        const px = x + tileCorners[corner]!,
          py = y + tileCorners[corner + 1]!
        add(px, py, blend ? corners[py * (GRID_WIDTH + 1) + px] : undefined)
      }
    }
  }
  const known =
    'cells' in source && !source.charted
      ? new Set(source.cells.map(({ x, y }) => y * GRID_WIDTH + x))
      : null
  for (let y = 0; y < GRID_HEIGHT; y++) {
    for (let x = 0; x < GRID_WIDTH; x++) {
      if (known && !known.has(y * GRID_WIDTH + x)) continue
      const { kind, region, color } = travelMaterialAt(source, x, y, charted)
      const adjacent = [sample(x - 1, y), sample(x + 1, y), sample(x, y - 1), sample(x, y + 1)].map(
        (cell) => cell?.kind,
      )
      const bank = adjacent.some((value) => contact([kind, value]))
      const shore = adjacent.some((value) => !water(value ?? '~')) ? 0.15 : 0.7
      if (water(kind)) {
        // Keep open ocean on the shared backdrop. Coastal cells retain the
        // actual terrain engine's shaded bed and animated water surface.
        if (kind === '~' && shore > 0.5 && adjacent.every((value) => value === '~' || !value))
          continue
        const frozen = kind === 'i' || region === 'frostmere' ? 1 : 0
        tile(bed, x, y, color, materialKinds.seabed, 0, shore, frozen, false, bank)
        tile(surface, x, y, color, materialKinds.water, 0, shore, frozen, false, bank)
      } else {
        const regional = regionalGround[region]
        const layer =
          flat(kind) || kind === 'l'
            ? materialKinds.grain
            : regional === undefined
              ? materialKinds.noise
              : materialKinds.image
        tile(
          land,
          x,
          y,
          color,
          layer,
          layer === materialKinds.image ? regional! + 1 : 0,
          0,
          0,
          organic(kind),
          bank,
        )
      }
    }
  }
  const typed = (batch: ReturnType<typeof make>) => ({
    positions: Float32Array.from(batch.positions),
    uvs: Float32Array.from(batch.uvs),
    colors: Float32Array.from(batch.colors),
    kinds: Float32Array.from(batch.kinds),
    slots: Float32Array.from(batch.slots),
    waves: Float32Array.from(batch.waves),
    relief: Float32Array.from(batch.relief),
  })
  return [typed(bed), typed(surface), typed(land)]
}

export function createTravelGroundMesh(
  batches: ReturnType<typeof travelGroundBatches>,
  resources: {
    animation: UniformGroup<{ uTime: { value: number; type: 'f32' } }>
    weather: UniformGroup<{ uRain: { value: number; type: 'f32' } }>
    noise: Texture
    relief: Texture
    material: (slot: number) => Texture
  },
  x: number,
  y: number,
) {
  const container = new Container({ eventMode: 'none' })
  const geometries: Geometry[] = [],
    shaders: Shader[] = []
  const samplers: { shader: Shader; name: string; slot: number }[] = []
  const ambient = new UniformGroup({
    uAmbient: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
  })
  const origin = new UniformGroup({
    uOrigin: { value: new Float32Array([x, y]), type: 'vec2<f32>' },
  })
  container.position.set(x, y)
  const imageUniforms = ['uImage1', 'uImage2', 'uImage3', 'uImage4'] as const
  for (const segment of batches) {
    for (const range of textureRanges(segment.slots, imageUniforms.length)) {
      const slice = (values: Float32Array, size: number) =>
        values.slice(range.start * size, range.end * size)
      const geometry = new Geometry({
        attributes: {
          aPosition: { buffer: slice(segment.positions, 2), format: 'float32x2', stride: 8 },
          aUV: { buffer: slice(segment.uvs, 2), format: 'float32x2', stride: 8 },
          aColor: { buffer: slice(segment.colors, 4), format: 'float32x4', stride: 16 },
          aKind: { buffer: slice(segment.kinds, 1), format: 'float32', stride: 4 },
          aSlot: {
            buffer: slice(segment.slots, 1).map((slot) =>
              slot ? range.slots.indexOf(slot) + 1 : 0,
            ),
            format: 'float32',
            stride: 4,
          },
          aWave: { buffer: slice(segment.waves, 1), format: 'float32', stride: 4 },
          aRelief: { buffer: slice(segment.relief, 2), format: 'float32x2', stride: 8 },
        },
      })
      const shader = Shader.from({
        gl: { vertex: terrainVertex, fragment: terrainFragment },
        resources: {
          ambient,
          origin,
          weather: resources.weather,
          animation: resources.animation,
          uNoise: resources.noise.source,
          uRelief: resources.relief.source,
          ...Object.fromEntries(
            imageUniforms.map((name, index) => [
              name,
              resources.material(range.slots[index] ?? 0).source,
            ]),
          ),
        },
      })
      imageUniforms.forEach((name, index) => {
        const slot = range.slots[index]
        if (slot) samplers.push({ shader, name, slot })
      })
      geometries.push(geometry)
      shaders.push(shader)
      container.addChild(new Mesh({ geometry, shader, state: State.for2d() }))
    }
  }
  return {
    container,
    updateMaterials() {
      for (const { shader, name, slot } of samplers)
        shader.resources[name] = resources.material(slot).source
    },
    dispose() {
      container.destroy({ children: true })
      for (const geometry of geometries) geometry.destroy(true)
      for (const shader of shaders) shader.destroy()
    },
  }
}
