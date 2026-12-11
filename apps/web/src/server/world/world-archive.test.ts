import { expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { FRONTIER_APPROACH } from '@/world/catalog'
import { newWorldState } from '@/world/travel'
import type { WorldState } from '@/world/types'
import { projectWorld, resolveWorldIntent } from './world-service'
import { SURVEY_SECTOR } from './world-content'

it('unlocks the frontier Fragment Set through the actual survey and observation receipts', () => {
  const atSurvey = { ...newWorldState(), position: FRONTIER_APPROACH }
  const initial = projectWorld(atSurvey, [], 0)
  expect(initial.archive).toEqual([])
  expect(initial.archiveFragmentSets).toEqual([])

  const surveyed = resolveWorldIntent(atSurvey, { kind: 'tick' }, 1000)
  const partial = projectWorld(surveyed, [], 1000)
  expect(partial.archive).toMatchObject([
    {
      id: 'field-observation-last-survey',
      title: 'Last reliable survey',
      location: 'Umbral March',
    },
  ])
  expect(partial.archiveFragmentSets).toEqual([
    {
      id: 'beyond-the-last-map',
      version: 1,
      title: 'Beyond the Last Map',
      recordedEntryIds: ['field-observation-last-survey'],
      totalSources: 2,
    },
  ])
  expect(JSON.stringify(partial)).not.toMatch(
    /Weathered Observatory|field-observation-first-observation/,
  )

  const crossed = resolveWorldIntent(surveyed, { kind: 'cross' }, 2000)
  const { x, y } = SURVEY_SECTOR.landmarks[0]!
  const atObservatory = { ...crossed, position: { sectorId: SURVEY_SECTOR.id, x, y } }
  expect(projectWorld(atObservatory, [], 2000).archiveFragmentSets).toEqual(
    partial.archiveFragmentSets,
  )
  const recorded = resolveWorldIntent(atObservatory, { kind: 'tick' }, 3000)
  const returned = JSON.parse(
    JSON.stringify({ ...recorded, position: FRONTIER_APPROACH }),
  ) as WorldState
  const complete = projectWorld(returned, [], 4000)
  expect(complete.archiveFragmentSets).toEqual([
    expect.objectContaining({
      recordedEntryIds: ['field-observation-last-survey', 'field-observation-first-observation'],
      totalSources: 2,
      reconstruction: expect.stringContaining('Weathered Observatory'),
    }),
  ])
  expect(complete.archive).toContainEqual(
    expect.objectContaining({
      title: 'Weathered Observatory',
      provenance: 'Direct field observation',
    }),
  )
  expect(
    projectWorld(resolveWorldIntent(returned, { kind: 'tick' }, 5000), [], 5000).archive,
  ).toEqual(complete.archive)
})

it('reuses only authored legacy expedition observations and hides the unknown source', () => {
  const first = { ...newWorldState(), warpedDiscoveries: ['warped-observation-tarn', 'forged'] }
  const partial = projectWorld(first, [], 0)
  expect(partial.archiveFragmentSets).toEqual([
    {
      id: 'expedition-reflections',
      version: 1,
      title: 'Expedition Reflections',
      recordedEntryIds: ['warped-observation-tarn'],
      totalSources: 2,
    },
  ])
  expect(JSON.stringify(partial)).not.toMatch(/Twin Glass|warped-observation-mirrors|forged/)

  const state = {
    ...first,
    warpedDiscoveries: [
      ...first.warpedDiscoveries,
      'warped-observation-mirrors',
      'warped-observation-tarn',
    ],
  }
  const completed = projectWorld(state, [], 0)
  expect(completed.archive).toHaveLength(2)
  expect(completed.archiveFragmentSets).toEqual([
    expect.objectContaining({
      recordedEntryIds: ['warped-observation-tarn', 'warped-observation-mirrors'],
      reconstruction: expect.stringContaining('remains unresolved'),
    }),
  ])
})
