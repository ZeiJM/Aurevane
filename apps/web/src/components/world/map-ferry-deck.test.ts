import { projectIsolaVessel, REGULAR_FERRY_TIMETABLE, type FerryPassage } from '@/world/ferry'
import { ARCHIPELAGO_CROSSINGS } from '@/world/archipelago-crossings'
import { WORLD_MAP_WIDTH } from '@/world/topology'
import { expect, it, vi } from 'vitest'
import {
  ferrySeaSighting,
  ferryTravelSprite,
  ferryVesselVersion,
  ferryWaterFrame,
  paintFerrySea,
  paintTravelingFerry,
} from './map-ferry-deck'

const passage = { direction: 'outbound', departureAt: 10_000, arrivalAt: 310_000 } as const

it('looks along the crossing, including return trips and lanes that wrap the map', () => {
  const lane = (points: [number, number][]) => ({
    id: 'test-to-harbor',
    skipper: 'Test skipper',
    offset: 0,
    tiles: points.map(([x, y]) => (y * WORLD_MAP_WIDTH + x).toString(36).padStart(4, '0')).join(''),
  })
  const horizontal = lane([
    [WORLD_MAP_WIDTH - 1, 40],
    [0, 40],
    [1, 40],
  ])
  const vertical = lane([
    [25, 40],
    [25, 41],
    [25, 42],
  ])
  const { durationMs, boardingMs } = REGULAR_FERRY_TIMETABLE
  const outbound = durationMs / 2
  const inbound = durationMs + boardingMs + outbound
  expect(ferryTravelSprite(projectIsolaVessel(horizontal, 0)!.heading)).toBe(0)
  expect(ferryTravelSprite(projectIsolaVessel(horizontal, outbound)!.heading)).toBe(0)
  expect(ferryTravelSprite(projectIsolaVessel(horizontal, inbound)!.heading)).toBe(1)
  expect(ferryTravelSprite(projectIsolaVessel(vertical, outbound)!.heading)).toBe(3)
  expect(ferryTravelSprite(projectIsolaVessel(vertical, inbound)!.heading)).toBe(2)
  expect(projectIsolaVessel(horizontal, durationMs)).toBeUndefined()
})

it('limits harbor adjustments to the surveyed approaches in either direction', () => {
  const lane = {
    id: 'test-to-harbor',
    skipper: 'Test skipper',
    offset: 0,
    tiles: Array.from({ length: 11 }, (_, i) =>
      (40 * WORLD_MAP_WIDTH + 20 + i).toString(36).padStart(4, '0'),
    ).join(''),
    approachTiles: [2, 3] as const,
  }
  const { durationMs, boardingMs } = REGULAR_FERRY_TIMETABLE
  const at = (progress: number, returnTrip = false) =>
    projectIsolaVessel(lane, durationMs * progress + (returnTrip ? durationMs + boardingMs : 0))
      ?.berthing

  expect([at(0.1), at(0.2), at(0.65), at(0.75)]).toEqual([true, false, false, true])
  expect([at(0.25, true), at(0.35, true), at(0.75, true), at(0.9, true)]).toEqual([
    true,
    false,
    false,
    true,
  ])
})

it('draws the selected facing and sends the wake behind the vessel', () => {
  const drawImage = vi.fn()
  const rotate = vi.fn()
  const context = {
    drawImage,
    rotate,
    globalAlpha: 1,
    save() {},
    translate() {},
    restore() {},
  } as unknown as CanvasRenderingContext2D
  const image = { naturalWidth: 768, naturalHeight: 512 } as HTMLImageElement
  const wake = { complete: true, naturalWidth: 880, naturalHeight: 430 } as HTMLImageElement
  const heading = { x: 0, y: -1 }
  paintTravelingFerry(
    context,
    image,
    { x: 10, y: 15, width: 100, height: 200 / 3 },
    heading,
    heading,
    0.5,
    0,
    wake,
  )
  expect(drawImage).toHaveBeenCalledWith(image, 0, 256, 384, 256, 10, 15, 100, 200 / 3)
  expect(rotate).toHaveBeenCalledWith(-Math.PI / 2)
  expect(drawImage.mock.calls[0]!.slice(0, 5)).toEqual([wake, 0, 0, 440, 430])
  expect(drawImage.mock.calls[0]![5]).toBeCloseTo(-52)
})

it('shows a wake only during a confirmed crossing and responds to wind', () => {
  const calm = { speed: 0.008, offset: 40 }
  const wind = { speed: 0.05, offset: 80 }
  const moored = ferryWaterFrame(passage, 9_999, 500, calm, true)
  const sailing = ferryWaterFrame(passage, 10_000, 500, calm, true)
  expect(moored.underway).toBe(false)
  expect(sailing.underway).toBe(true)
  expect(ferryWaterFrame(passage, 309_999, 500, calm, true).underway).toBe(true)
  expect(ferryWaterFrame(passage, 310_000, 500, calm, true).underway).toBe(false)
  expect(ferryWaterFrame(undefined, 10_000, 500, calm, true).underway).toBe(false)
  expect(ferryWaterFrame(passage, 10_000, 750, wind, true).chop).toBeGreaterThan(sailing.chop)
  expect(ferryWaterFrame(passage, 10_000, 750, wind, true).phase).not.toBe(sailing.phase)
})

it('keeps the crossing readable without advancing cosmetic motion when reduced', () => {
  const fixed = ferryWaterFrame(passage, 10_000, 500, { speed: 0.01, offset: 20 }, false)
  expect(fixed.underway).toBe(true)
  expect(ferryWaterFrame(passage, 10_000, 750, { speed: 0.01, offset: 90 }, false)).toEqual(fixed)
})

it('moves even in still weather, leaves the departure shore and approaches the destination shore', () => {
  const calm = { speed: 0, offset: 0 }
  const frame = (serverNow: number) => ferryWaterFrame(passage, serverNow, 500, calm, true)
  expect(frame(9_999)).toMatchObject({
    advance: 0,
    shore: { coast: 'pine', arriving: false, offset: 0 },
  })
  expect(frame(21_000)).toMatchObject({
    advance: 264,
    shore: { coast: 'pine', arriving: false, offset: 0.5 },
  })
  expect(frame(32_000)).toMatchObject({ advance: 528, shore: null })
  expect(frame(298_000).shore).toEqual({ coast: 'cliff', arriving: true, offset: 0.5 })
  expect(ferryWaterFrame(passage, 298_000, 500, calm, false)).toMatchObject({
    advance: 0,
    shore: { coast: 'cliff', arriving: true, offset: 0 },
  })
})

it('selects stable but varied wildlife per sailing and leaves both coasts clear', () => {
  const sightings = (trip: FerryPassage) =>
    Array.from({ length: 300 }, (_, second) => ferrySeaSighting(trip, second))
  const first = sightings(passage)
  expect(first).toEqual(sightings(passage))
  expect(first).not.toEqual(sightings({ ...passage, departureAt: passage.departureAt + 3_600_000 }))
  expect(
    new Set(first.flatMap((sighting) => (sighting ? [sighting.kind] : []))).size,
  ).toBeGreaterThan(1)
  expect(first.slice(0, 25).every((sighting) => sighting === null)).toBe(true)
  expect(first.slice(271).every((sighting) => sighting === null)).toBe(true)
})

it('keeps distinct ferry liveries by service across directions and sailings', () => {
  const regional = ARCHIPELAGO_CROSSINGS.map(({ id }) => {
    const outward = ferryVesselVersion(`ferry:isola:${id}:forward:1800000000000`)
    const inward = ferryVesselVersion(`ferry:isola:${id}:reverse:1800000300000`)
    expect(inward).toBe(outward)
    expect(outward).toBe(`${id}-v01`)
    return outward
  })
  const asterwake = ferryVesselVersion('ferry:asterwake-outbound:1800000000000')
  const uncharted = ferryVesselVersion('ferry:outbound:1800000000000')
  expect(asterwake).toBe(ferryVesselVersion('ferry:asterwake-return:1800000300000'))
  expect(uncharted).toBe(ferryVesselVersion('ferry:return:1800000300000'))
  expect(new Set([...regional, asterwake, uncharted]).size).toBe(regional.length + 2)
})

it('scales the coast and its deck-relative offset with the same zoom', () => {
  const drawImage = vi.fn()
  const context = {
    drawImage,
    globalAlpha: 1,
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
    beginPath() {},
    moveTo() {},
    quadraticCurveTo() {},
    stroke() {},
    save() {},
    restore() {},
  } as unknown as CanvasRenderingContext2D
  const frame = ferryWaterFrame(passage, 0, 0, { speed: 0, offset: 0 }, false)
  const pine = { complete: true, naturalWidth: 2172, naturalHeight: 724 } as HTMLImageElement
  const center = { x: 500, y: 350 }
  paintFerrySea(context, 1000, 700, center, 40, frame, false, { pine })
  paintFerrySea(context, 1000, 700, center, 25.6, frame, false, { pine })
  const [, x, y, width, height] = drawImage.mock.calls[0]!
  const [, wideX, wideY, wideWidth, wideHeight] = drawImage.mock.calls[1]!
  expect(wideWidth).toBeCloseTo(width * 0.64)
  expect(wideHeight).toBeCloseTo(height * 0.64)
  expect(wideX - center.x).toBeCloseTo((x - center.x) * 0.64)
  expect(wideY - center.y).toBeCloseTo((y - center.y) * 0.64)
})
