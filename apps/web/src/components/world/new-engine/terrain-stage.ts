import { Container, ImageSource, Texture, UniformGroup, WebGLRenderer } from 'pixi.js'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { ATLAS_ROWS } from '@/world/topology'
import { worldCanvasImage, worldMapArtSource, type WorldMapImage } from '../map-art-source'
import { MAP_X, MAP_Y } from '../map-projection'
import { mapSceneDomain } from '../map-scene-domain'
import type { createNewEngineSectorMap } from '../new-engine-sector-map'
import {
  createTravelGroundMesh,
  terrainChartAddress,
  travelGroundBatches,
  worldTerrainUnit,
  type TravelGroundSource,
} from './terrain-mesh'
import { createNoiseTexture, createReliefTexture } from './terrain-shader'

export type TravelGroundPainter = ReturnType<typeof createNewEngineSectorMap>

type GroundFrame = Parameters<TravelGroundPainter['present']>[0] & {
  ratio?: number
  clock?: number
  rain?: number
}

const ocean = `linear-gradient(#183b4e68,#183b4e68), center / 480px auto repeat url(${worldMapArtSource('ocean-swell-v02.webp')}) #245465`
const tileWidth = GRID_WIDTH * worldTerrainUnit
const tileHeight = GRID_HEIGHT * worldTerrainUnit
const maximumMeshPixels = 900_000

/** Retains terrain under one scene transform and reconciles the visible sectors
 * in the order used by the supplied travel engine. Each sector owns its mesh. */
export async function createTravelTerrainStage(
  plane: HTMLDivElement,
  signal: AbortSignal,
  onUnavailable: () => void,
  testSoftwareRenderer = false,
) {
  const renderer = new WebGLRenderer<HTMLCanvasElement>()
  const canvas = document.createElement('canvas')
  try {
    await renderer.init({
      canvas,
      width: 1,
      height: 1,
      preferWebGLVersion: 1,
      antialias: false,
      backgroundAlpha: 0,
      preserveDrawingBuffer: false,
      powerPreference: 'low-power',
      failIfMajorPerformanceCaveat: !testSoftwareRenderer,
    })
    if (signal.aborted) throw new DOMException('Travel scene closed', 'AbortError')
    const gl = renderer.gl
    const debug = gl.getExtension('WEBGL_debug_renderer_info')
    if (
      !testSoftwareRenderer &&
      debug &&
      /swiftshader|llvmpipe|software rasterizer/i.test(
        String(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)),
      )
    )
      throw new Error('Software WebGL')
  } catch (error) {
    try {
      renderer.destroy()
    } catch {
      /* Preserve the initialization error. */
    }
    throw error
  }
  const stage = new Container({ eventMode: 'none' })
  const world = new Container({ isRenderGroup: true, eventMode: 'none' })
  stage.addChild(world)
  const animation = new UniformGroup({ uTime: { value: 0, type: 'f32' } })
  const weather = new UniformGroup({ uRain: { value: 0, type: 'f32' } })
  const noise = createNoiseTexture()
  const relief = createReliefTexture()
  const materials = new Map<number, Texture>()
  let sheet: WorldMapImage | undefined
  const resources = {
    animation,
    weather,
    noise,
    relief,
    material: (slot: number) => materials.get(slot) ?? Texture.WHITE,
  }
  type Chunk = {
    column: number
    row: number
    sources: (TravelGroundSource | undefined)[]
    mesh: ReturnType<typeof createTravelGroundMesh>
  }
  const loaded = new Map<string, Chunk>()
  const retiring: Chunk[] = []
  let retireTimer: ReturnType<typeof setTimeout> | undefined
  let width = 0,
    height = 0,
    density = 0
  let domain: string | undefined
  let scene: GroundFrame['sectors'] | undefined
  let sectorIndex = new Map<string, TravelGroundSource>()
  let lost = false
  let disposed = false
  let showing = false
  let lastStaticFrame: readonly unknown[] | undefined

  canvas.dataset.worldTerrainMesh = ''
  Object.assign(canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
    pointerEvents: 'none',
  })
  plane.before(canvas)
  plane.hidden = true
  canvas.hidden = true

  function finishRetiring() {
    retireTimer = undefined
    retiring.shift()?.mesh.dispose()
    if (retiring.length) retireTimer = setTimeout(finishRetiring, 0)
  }

  function retire(chunk: Chunk) {
    world.removeChild(chunk.mesh.container)
    retiring.push(chunk)
    retireTimer ??= setTimeout(finishRetiring, 0)
  }

  function clear() {
    if (retireTimer !== undefined) clearTimeout(retireTimer)
    retireTimer = undefined
    for (const chunk of retiring) chunk.mesh.dispose()
    retiring.length = 0
    for (const chunk of loaded.values()) chunk.mesh.dispose()
    loaded.clear()
    canvas.hidden = true
    lastStaticFrame = undefined
  }

  function paintBackdrop() {
    if (plane.parentElement)
      plane.parentElement.style.background = domain === 'atlas' ? ocean : '#282d35'
  }

  function loadMaterials(next: WorldMapImage | undefined) {
    if (!next?.naturalWidth || next === sheet) return false
    sheet = next
    const previous = [...materials.values()]
    const w = next.naturalWidth / 4,
      h = next.naturalHeight / 2
    for (let slot = 0; slot < 8; slot++) {
      const part = document.createElement('canvas')
      part.width = part.height = 128
      const context = part.getContext('2d')!
      context.drawImage(
        worldCanvasImage(next),
        (slot % 4) * w + 2,
        Math.floor(slot / 4) * h + 2,
        w - 4,
        h - 4,
        0,
        0,
        128,
        128,
      )
      materials.set(
        slot + 1,
        new Texture({
          source: new ImageSource({ resource: part, scaleMode: 'linear' }),
        }),
      )
    }
    for (const { mesh } of loaded.values()) mesh.updateMaterials()
    for (const texture of previous) texture.destroy(true)
    return true
  }

  function lose(event: Event) {
    event.preventDefault()
    if (lost || disposed) return
    lost = true
    canvas.hidden = true
    onUnavailable()
  }
  canvas.addEventListener('webglcontextlost', lose)

  function present(frame: GroundFrame): ReturnType<TravelGroundPainter['present']> {
    const currentDomain = mapSceneDomain(frame.current)
    if (currentDomain !== domain) {
      clear()
      domain = currentDomain
      scene = undefined
      if (showing) paintBackdrop()
    }
    const charted = domain === 'atlas'
    const address = (column: number, row: number) => terrainChartAddress(column, row, charted)
    if (scene !== frame.sectors) {
      scene = frame.sectors
      sectorIndex = new Map()
      for (const sector of scene) {
        if (mapSceneDomain(sector) !== domain) continue
        const point = frame.origin(sector)
        sectorIndex.set(address(point.x / GRID_WIDTH, point.y / GRID_HEIGHT), sector)
      }
    }
    const sourceAt = (column: number, row: number) => {
      const key = address(column, row)
      return (
        sectorIndex.get(key) ??
        (charted && row >= 0 && row < ATLAS_ROWS ? frame.atlas.get(key) : undefined)
      )
    }
    const resolution = Math.min(
      frame.ratio ?? 1,
      Math.sqrt(maximumMeshPixels / Math.max(frame.width * frame.height, 1)),
    )
    const resized = width !== frame.width || height !== frame.height || density !== resolution
    if (resized) {
      width = frame.width
      height = frame.height
      density = resolution
      renderer.resize(width, height, density)
      canvas.style.width = '100%'
      canvas.style.height = '100%'
    }
    const materialUpdated = loadMaterials(frame.landTexture)
    const base = frame.origin(frame.current),
      at = frame.screen(base)
    const spanX = GRID_WIDTH * frame.tile * MAP_X,
      spanY = GRID_HEIGHT * frame.tile * MAP_Y
    const centerColumn = base.x / GRID_WIDTH,
      centerRow = base.y / GRID_HEIGHT
    const left = centerColumn + Math.floor(-at.x / spanX)
    const right = centerColumn + Math.floor((width - at.x) / spanX)
    const top = centerRow + Math.floor(-at.y / spanY)
    const bottom = centerRow + Math.floor((height - at.y) / spanY)
    const visible: { column: number; row: number; source: TravelGroundSource }[] = []
    for (let row = top - 1; row <= bottom + 1; row++) {
      for (let column = left - 1; column <= right + 1; column++) {
        const source = sourceAt(column, row)
        if (source) visible.push({ column, row, source })
      }
    }
    const inViewport = ({ column, row }: (typeof visible)[number]) =>
      column >= left && column <= right && row >= top && row <= bottom
    visible.sort(
      (a, b) =>
        Number(inViewport(b)) - Number(inViewport(a)) ||
        Math.abs(a.column - centerColumn) +
          Math.abs(a.row - centerRow) -
          (Math.abs(b.column - centerColumn) + Math.abs(b.row - centerRow)),
    )
    const desired = new Set(visible.map(({ column, row }) => `${column}:${row}`))
    let dirty = resized || materialUpdated
    for (const [key, chunk] of loaded) {
      if (desired.has(key)) continue
      loaded.delete(key)
      retire(chunk)
      dirty = true
    }
    let builds = 0,
      waiting = false
    const started = performance.now()
    const paintedSectors = new Set<string>(),
      chartedSectors = new Set<string>()
    for (const entry of visible) {
      const { column, row, source } = entry,
        key = `${column}:${row}`
      const neighbor = [
        source,
        sourceAt(column - 1, row),
        sourceAt(column + 1, row),
        sourceAt(column, row - 1),
        sourceAt(column, row + 1),
      ]
      let current = loaded.get(key)
      if (!current || !current.sources.every((value, index) => value === neighbor[index])) {
        if (builds === 0 || (resized && performance.now() - started < 4)) {
          const mesh = createTravelGroundMesh(
            travelGroundBatches({ ...entry, charted, sourceAt }),
            resources,
            column * tileWidth,
            row * tileHeight,
          )
          world.addChild(mesh.container)
          if (current) retire(current)
          current = { column, row, sources: neighbor, mesh }
          loaded.set(key, current)
          builds++
          dirty = true
        } else if (inViewport(entry)) waiting = true
      }
      if (current && inViewport(entry)) {
        paintedSectors.add(source.id)
        if ('row' in source) chartedSectors.add(source.id)
      }
    }
    const origin = frame.screen({ x: 0, y: 0 })
    const staticFrame = [origin.x, origin.y, frame.tile, frame.clock, frame.rain]
    if (
      !lost &&
      (dirty || !lastStaticFrame || staticFrame.some((value, i) => lastStaticFrame?.[i] !== value))
    ) {
      world.position.set(origin.x, origin.y)
      world.scale.set(
        (frame.tile * MAP_X) / worldTerrainUnit,
        (frame.tile * MAP_Y) / worldTerrainUnit,
      )
      animation.uniforms.uTime = frame.clock ?? 0
      weather.uniforms.uRain = frame.rain ?? 0
      animation.update()
      weather.update()
      renderer.render(stage)
      lastStaticFrame = staticFrame
    }
    canvas.hidden = lost || !showing
    return {
      charted: chartedSectors,
      paintedSectors,
      chunks: loaded.size,
      pixels: Math.round(width * height * density ** 2),
      painted: paintedSectors.size,
      builds,
      buildMs: performance.now() - started,
      waiting,
      textured: Boolean(sheet) && !waiting,
    }
  }

  return {
    clear,
    present,
    show() {
      showing = true
      paintBackdrop()
      canvas.hidden = lost
    },
    dispose() {
      if (disposed) return
      disposed = true
      canvas.removeEventListener('webglcontextlost', lose)
      clear()
      stage.destroy({ children: true })
      for (const texture of materials.values()) texture.destroy(true)
      relief.destroy(true)
      noise.destroy(true)
      // Pixi normally loses a healthy context as part of teardown.
      if (renderer.context.isLost) delete renderer.context.extensions.loseContext
      renderer.destroy()
      canvas.remove()
    },
  }
}
