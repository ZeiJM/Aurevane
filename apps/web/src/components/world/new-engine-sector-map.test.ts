import { createHash } from 'node:crypto'
import { afterEach, expect, it, vi } from 'vitest'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import type { WorldSectorView } from '@/world/types'
import { MAP_Y } from './map-projection'
import { createNewEngineSectorMap } from './new-engine-sector-map'

function sector(row: number, terrain = '.') {
  return {
    id: `atlas:0:${row}`,
    charted: true,
    atlasColumn: 0,
    atlasRow: row,
    regionId: 'starfall-highlands',
    cells: Array.from({ length: GRID_WIDTH * GRID_HEIGHT }, (_, index) => ({
      x: index % GRID_WIDTH,
      y: Math.floor(index / GRID_WIDTH),
      terrain: index % 7 === 0 ? '~' : terrain,
    })),
  } as WorldSectorView
}

function fixture() {
  const uploads: string[] = []
  const children: HTMLCanvasElement[] = []
  const plane = {
    style: {},
    append: (canvas: HTMLCanvasElement) => children.push(canvas),
  } as unknown as HTMLDivElement
  const context = {
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: ({ data }: ImageData) =>
      uploads.push(createHash('sha256').update(data).digest('hex')),
    drawImage: vi.fn(),
    getImageData: (_x: number, _y: number, width: number, height: number) => ({
      width,
      height,
      data: new Uint8ClampedArray(width * height * 4).fill(183),
    }),
    fillRect: vi.fn(),
    clearRect: vi.fn(),
  }
  vi.stubGlobal('window', { devicePixelRatio: 1 })
  vi.stubGlobal('document', {
    createElement: () => ({ style: {}, getContext: () => context, remove: vi.fn() }),
  })
  let time = 0
  const clock = vi.spyOn(performance, 'now').mockImplementation(() => (time += 5))
  const map = createNewEngineSectorMap(plane)
  const current = sector(0)
  const frame = {
    sectors: [current, sector(1)],
    current,
    atlas: new Map(),
    origin: (s: WorldSectorView) => ({ x: 0, y: s.atlasRow! * GRID_HEIGHT }),
    screen: (point: { x: number; y: number }) => ({ x: 0, y: point.y * MAP_Y * 64 }),
    width: 420,
    height: 360,
    tile: 64,
    direction: { x: 0, y: 0 },
  }
  return { map, frame, uploads, children, context, clock }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

// Reference hashes from the original uninterrupted painter for these same cells.
it('yields inside a slow sector, keeps its fallback visible and publishes only complete pixels', () => {
  const { map, frame, uploads, context } = fixture()
  const first = map.present(frame)
  expect(first.waiting).toBe(true)
  expect(context.fillRect).toHaveBeenCalled()
  expect(uploads).toHaveLength(0)
  for (let i = 0; i < 60 && !uploads.length; i++) map.present(frame)
  expect(uploads).toEqual(['773276cf95681dcf196b28f38b6af96af02b1f9daf10a8bc501dae77486b1c19'])
  expect(map.present(frame).builds).toBe(0)
})

it('discards partially painted pixels after terrain changes', () => {
  const { map, frame, uploads, clock } = fixture()
  map.present(frame)
  const replacement = sector(0, 'm')
  clock.mockReturnValue(200)
  map.present({ ...frame, current: replacement, sectors: [replacement, frame.sectors[1]!] })
  expect(uploads).toEqual(['ca32e77c9efcdfe8b9ce5f52ac162def3e26e61d86223727c36ac09be0a03057'])
})

it('restarts a partial sector when its ground and water artwork arrives', () => {
  const { map, frame, uploads, clock } = fixture()
  map.present(frame)
  clock.mockReturnValue(200)
  const image = { naturalWidth: 1024, naturalHeight: 512 } as HTMLImageElement
  const textured = map.present({ ...frame, landTexture: image, liquidTexture: image })
  expect(textured.textured).toBe(true)
  expect(uploads).toEqual(['ac906cd51b2c7659f46abacfff5f4043bc4ef05fbbb7dbe7dfa3531364e1cf31'])
})

it('warms the next southward row without counting it as visible or rebuilding at entry', () => {
  const { map, frame, children, uploads, clock } = fixture()
  clock.mockReturnValue(0)
  const ahead = map.present({ ...frame, direction: { x: 0, y: 1 } })
  expect(ahead.paintedSectors).toEqual(new Set([frame.current.id]))
  expect(children.map((child) => child.hidden)).toEqual([false, true])
  expect(uploads).toHaveLength(2)
  const entered = map.present({ ...frame, height: 510 })
  expect(entered.builds).toBe(0)
  expect(children.every((child) => !child.hidden)).toBe(true)
})

it('spends the frame budget on visible cells before preparing the next row', () => {
  const { map, frame, children, uploads } = fixture()
  const first = map.present({ ...frame, direction: { x: 0, y: 1 } })
  expect(first.waiting).toBe(true)
  expect(children).toHaveLength(1)
  expect(uploads).toHaveLength(0)
  map.clear()
  expect(children[0]!.remove).toHaveBeenCalledOnce()
})
