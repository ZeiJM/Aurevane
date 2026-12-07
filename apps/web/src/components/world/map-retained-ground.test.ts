import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRetainedGround } from './map-retained-ground'

const groundTile = (x: number, required = true) => {
  const raster = document.createElement('canvas')
  raster.width = raster.height = 24
  return { raster, x, y: 0, required }
}

function fakePlane(drawImage = vi.fn()) {
  const children: Array<HTMLCanvasElement> = []
  const plane = {
    hidden: true,
    children,
    style: { transform: '' },
    append(child: HTMLCanvasElement) {
      children.push(child)
      Object.assign(child, { parentNode: plane })
    },
  } as unknown as HTMLDivElement
  vi.stubGlobal('document', {
    createElement: () => {
      const child = {
        width: 0,
        height: 0,
        style: { height: '', width: '', left: '', top: '' },
        getContext: () => ({ drawImage, setTransform: vi.fn() }),
        remove() {
          const index = children.indexOf(child as unknown as HTMLCanvasElement)
          if (index >= 0) children.splice(index, 1)
        },
      }
      return child
    },
  })
  return plane
}

afterEach(() => vi.unstubAllGlobals())

describe('retained World ground surface', () => {
  it('keeps paints on the stage until coverage is ready and moves the prepared tiles together', () => {
    const drawImage = vi.fn()
    const plane = fakePlane(drawImage)
    const layer = createRetainedGround(plane, 3_000)
    const west = groundTile(0)
    const east = groundTile(24)
    expect(layer.present([west, east], 24, 24, 1, true)).toEqual({
      visible: false,
      waiting: true,
    })
    expect(plane.hidden).toBe(true)
    expect(layer.present([west, east], 24, 24, 1, true)).toEqual({
      visible: true,
      waiting: false,
    })
    const children = Array.from(plane.children)
    expect(children).toHaveLength(2)
    const draws = drawImage.mock.calls.length
    layer.present(
      [
        { ...west, x: -7 },
        { ...east, x: 17 },
      ],
      24,
      24,
      1,
      false,
    )
    expect(plane.hidden).toBe(false)
    expect(plane.style.transform).toBe('translate3d(-7px, 0px, 0)')
    expect(Array.from(plane.children)).toEqual(children)
    expect(drawImage).toHaveBeenCalledTimes(draws)
    const newEast = groundTile(17)
    expect(layer.present([{ ...west, x: -7 }, newEast], 24, 24, 1, false).visible).toBe(false)
    expect(plane.hidden).toBe(true)
    expect((children[1] as HTMLCanvasElement).width).toBe(0)
    layer.clear()
    expect(plane.children).toHaveLength(0)
    expect((children[0] as HTMLCanvasElement).height).toBe(0)
  })

  it('bounds the warm apron and evicts an offscreen raster for newly visible terrain', () => {
    const plane = fakePlane()
    const layer = createRetainedGround(plane, 2 * 28 * 28)
    const west = groundTile(0)
    const east = groundTile(24, false)
    const north = { ...groundTile(0, false), y: -24 }
    layer.present([west, east, north], 24, 24, 1, true)
    layer.present([west, east, north], 24, 24, 1, true)
    expect(plane.children).toHaveLength(2)
    const result = layer.present([west, east, { ...north, required: true }], 24, 24, 1, true)
    expect(result.visible).toBe(true)
    expect(plane.children).toHaveLength(2)
    expect(layer.present([west, { ...east, required: true }, north], 24, 24, 2, true)).toEqual({
      visible: false,
      waiting: false,
    })
    expect(plane.hidden).toBe(true)
    expect(plane.children).toHaveLength(0)
  })
})
