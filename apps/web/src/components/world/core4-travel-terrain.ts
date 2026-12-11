import { Container, ImageSource, Mesh, MeshGeometry, Sprite, Texture, WebGLRenderer } from 'pixi.js'
import type { RetainedGroundTile } from './map-retained-ground'
import type { StaticMapRaster } from './map-static-raster'
import { projectMapPoint } from './map-projection'
import type { MapPoint } from './world-motion'

interface Viewport {
  width: number
  height: number
  ratio: number
  chunkWidth: number
  chunkHeight: number
}

interface PaintedLayer {
  canvas: HTMLCanvasElement
  x: number
  y: number
  width: number
  height: number
  changed: boolean
}

function createPaintedLayer() {
  const sprite = new Sprite(Texture.EMPTY)
  let source: ImageSource | undefined
  return {
    sprite,
    update(layer: PaintedLayer | undefined) {
      sprite.visible = Boolean(layer)
      if (!layer) return
      if (source?.resource !== layer.canvas) {
        if (source) sprite.texture.destroy(true)
        source = new ImageSource({ resource: layer.canvas, scaleMode: 'linear' })
        sprite.texture = new Texture({ source })
      } else if (layer.changed) source.update()
      sprite.position.set(layer.x, layer.y)
      sprite.width = layer.width
      sprite.height = layer.height
    },
    dispose() {
      sprite.destroy({ texture: Boolean(source), textureSource: Boolean(source) })
    },
  }
}

/** Core 4 travel.ts and primitives/terrain.ts retain terrain meshes in a world container
 * and add the next sector separately from rendering. The same scene presents the
 * painted foreground and any native-density identities above the retained terrain. */
export async function createCore4TravelTerrain(
  mount: HTMLDivElement,
  context: WebGLRenderingContext,
  pixelLimit: number,
  onContextLost: () => void,
) {
  const renderer = new WebGLRenderer<HTMLCanvasElement>()
  try {
    await renderer.init({
      canvas: context.canvas as HTMLCanvasElement,
      width: 1,
      height: 1,
      preferWebGLVersion: 1,
      antialias: false,
      backgroundAlpha: 0,
      preserveDrawingBuffer: false,
    })
  } catch (error) {
    // Pixi can fail before the renderer has initialized all its systems.
    try {
      renderer.destroy()
    } catch {
      // Keep the original initialization error for the fallback path.
    }
    throw error
  }

  const background = document.createElement('canvas')
  const backdrop = background.getContext('2d', { alpha: false })!
  const oceanMargin = 56
  let oceanFrame: { camera: MapPoint; tile: number; key: string; at: number | null } | undefined
  renderer.canvas.dataset.worldTerrainMesh = ''
  Object.assign(renderer.canvas.style, {
    position: 'absolute',
    inset: '0',
    width: '100%',
    height: '100%',
  })
  mount.append(renderer.canvas)
  const scene = new Container({ eventMode: 'none' })
  const terrain = new Container()
  const ocean = createPaintedLayer()
  const foreground = createPaintedLayer()
  const identity = createPaintedLayer()
  scene.addChild(ocean.sprite, terrain, foreground.sprite, identity.sprite)
  const chunks = new Map<StaticMapRaster, { mesh: Mesh; pixels: number }>()
  let pixels = 0
  let geometry: MeshGeometry | null = null
  let viewport: Viewport | undefined
  let disposed = false
  let previous: readonly RetainedGroundTile[] = []
  let lost = false

  function hide() {
    if (!mount.hidden) mount.hidden = true
  }

  function remove(raster: StaticMapRaster) {
    const entry = chunks.get(raster)
    if (!entry) return
    chunks.delete(raster)
    pixels -= entry.pixels
    terrain.removeChild(entry.mesh)
    entry.mesh.destroy({ texture: true, textureSource: true })
    previous = []
  }

  function clear() {
    for (const raster of chunks.keys()) remove(raster)
  }

  function lose(event: Event) {
    event.preventDefault()
    if (disposed || lost) return
    lost = true
    hide()
    onContextLost()
  }
  renderer.canvas.addEventListener('webglcontextlost', lose)

  return {
    clear,
    remove,
    has: (raster: StaticMapRaster) => chunks.has(raster),
    prepare(tiles: readonly RetainedGroundTile[], next: Viewport, warm: boolean) {
      terrain.visible = false
      if (lost) return { visible: false, waiting: false }
      if (
        viewport?.chunkWidth !== next.chunkWidth ||
        viewport.chunkHeight !== next.chunkHeight ||
        viewport.ratio !== next.ratio
      ) {
        clear()
        geometry?.destroy(true)
        geometry = terrainMeshGeometry(next.chunkWidth, next.chunkHeight, 1.25 / next.ratio)
      }
      if (
        viewport?.width !== next.width ||
        viewport.height !== next.height ||
        viewport.ratio !== next.ratio
      ) {
        renderer.resize(next.width, next.height, next.ratio)
        oceanFrame = undefined
        previous = []
      }
      viewport = next
      if (!tiles.length) return { visible: false, waiting: false }

      const active = new Set(tiles.map(({ raster }) => raster))
      for (const raster of chunks.keys()) if (!active.has(raster)) remove(raster)

      const required = tiles.filter(({ required }) => required)
      const requiredPixels = required.reduce(
        (sum, { raster }) => sum + raster.width * raster.height,
        0,
      )
      if (!required.length || requiredPixels > pixelLimit) return { visible: false, waiting: false }

      // Keep the ready neighborhood through a crossing. Upload at most one new
      // terrain resource per warm slice, with the viewport consuming the first slot.
      const missing = required.find(({ raster }) => !chunks.has(raster))
      const candidate = missing ?? tiles.find(({ raster }) => !chunks.has(raster))
      if (warm && candidate) {
        const { raster } = candidate
        const area = raster.width * raster.height
        if (missing && pixels + area > pixelLimit) {
          const visible = new Set(required.map(({ raster }) => raster))
          for (const key of chunks.keys()) {
            if (!visible.has(key)) remove(key)
            if (pixels + area <= pixelLimit) break
          }
        }
        if (pixels + area <= pixelLimit) {
          const source = new ImageSource({ resource: raster, scaleMode: 'linear' })
          const mesh = new Mesh({ geometry: geometry!, texture: new Texture({ source }) })
          terrain.addChild(mesh)
          chunks.set(raster, { mesh, pixels: area })
          pixels += area
          renderer.texture.initSource(source)
        }
      }

      const ready = required.filter(({ raster }) => chunks.has(raster))
      const waiting = ready.length < required.length
      if (!ready.length) return { visible: false, waiting }

      if (!sameTerrainFrame(previous, ready)) {
        for (const { mesh } of chunks.values()) mesh.visible = false
        // The shared scene transform moves the ground under the same world camera
        // as actors and picking. Chunk meshes keep their relative positions.
        const origin = ready[0]!
        terrain.position.set(origin.x, origin.y)
        for (const tile of ready) {
          const { mesh } = chunks.get(tile.raster)!
          mesh.position.set(tile.x - origin.x, tile.y - origin.y)
          mesh.visible = true
        }
        previous = ready
      }
      terrain.visible = true
      return { visible: true, waiting }
    },
    paintOcean(
      camera: MapPoint,
      tile: number,
      key: string,
      at: number | null,
      paint: (context: CanvasRenderingContext2D, width: number, height: number) => void,
    ): PaintedLayer | undefined {
      if (!viewport) return
      const width = viewport.width + oceanMargin * 2
      const height = viewport.height + oceanMargin * 2
      const shift =
        oceanFrame && projectMapPoint(oceanFrame.camera, camera, { x: 0, y: 0 }, tile, 0, 0)
      // The moving coast has continuous camera motion. Reposition the same sea
      // texture through the intervening frames and refresh it at the swell pace.
      if (
        oceanFrame &&
        shift &&
        oceanFrame.tile === tile &&
        oceanFrame.key === key &&
        Math.abs(shift.x) < oceanMargin &&
        Math.abs(shift.y) < oceanMargin &&
        (at === null || (oceanFrame.at !== null && at - oceanFrame.at < 110))
      ) {
        return {
          canvas: background,
          x: shift.x - oceanMargin,
          y: shift.y - oceanMargin,
          width,
          height,
          changed: false,
        }
      }
      const ratio = Math.min(0.72, viewport.ratio)
      const pixelWidth = Math.ceil(width * ratio),
        pixelHeight = Math.ceil(height * ratio)
      if (background.width !== pixelWidth) background.width = pixelWidth
      if (background.height !== pixelHeight) background.height = pixelHeight
      backdrop.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0)
      paint(backdrop, width, height)
      oceanFrame = { camera, tile, key, at }
      return { canvas: background, x: -oceanMargin, y: -oceanMargin, width, height, changed: true }
    },
    present(stage: HTMLCanvasElement, sea?: PaintedLayer, identities?: PaintedLayer) {
      if (lost || !viewport) return false
      const { width, height } = viewport
      const fullLayer = { x: 0, y: 0, width, height, changed: true }
      ocean.update(sea)
      foreground.update({ ...fullLayer, canvas: stage })
      identity.update(identities)
      renderer.render(scene)
      if (mount.hidden) mount.hidden = false
      return true
    },
    dispose() {
      if (disposed) return
      disposed = true
      renderer.canvas.removeEventListener('webglcontextlost', lose)
      hide()
      clear()
      geometry?.destroy(true)
      ocean.dispose()
      foreground.dispose()
      identity.dispose()
      terrain.destroy()
      scene.destroy()
      renderer.canvas.remove()
      renderer.destroy()
    },
  }
}

function sameTerrainFrame(
  previous: readonly RetainedGroundTile[],
  next: readonly RetainedGroundTile[],
) {
  return (
    previous.length === next.length &&
    next.every((tile, index) => {
      const old = previous[index]!
      return old.raster === tile.raster && old.x === tile.x && old.y === tile.y
    })
  )
}

/** A textured Core 4 terrain mesh with duplicated edge UVs. The additional
 * vertices carry only a subpixel bleed so neighboring chunks have no seam. */
function terrainMeshGeometry(width: number, height: number, bleed: number) {
  const positions: number[] = []
  const uvs: number[] = []
  const indices: number[] = []
  const edgeUv = [0, 0, 1, 1]
  const xs = [-bleed, 0, width, width + bleed]
  const ys = [-bleed, 0, height, height + bleed]
  for (const [row, y] of ys.entries()) {
    for (const [column, x] of xs.entries()) {
      positions.push(x, y)
      uvs.push(edgeUv[column]!, edgeUv[row]!)
      if (row === 3 || column === 3) continue
      const start = row * 4 + column
      indices.push(start, start + 1, start + 4, start + 1, start + 5, start + 4)
    }
  }
  return new MeshGeometry({
    positions: Float32Array.from(positions),
    uvs: Float32Array.from(uvs),
    indices: Uint32Array.from(indices),
  })
}
