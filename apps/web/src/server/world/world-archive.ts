import 'server-only'
import { FRONTIER_APPROACH } from '@/world/catalog'
import type { WorldArchiveEntry, WorldArchiveFragmentSet, WorldState } from '@/world/types'
import { resolveSector, SURVEY_SECTOR } from './world-content'
import { warpedFieldObservations } from './warped-continent'

const firstObservation = SURVEY_SECTOR.landmarks[0]!
export const FIRST_FIELD_OBSERVATION_ID = firstObservation.id
const surveySector = resolveSector(FRONTIER_APPROACH.sectorId)!
const lastSurvey = surveySector.landmarks.find((landmark) => landmark.id === 'last-survey')!
const observatoryEntryId = `field-observation-${FIRST_FIELD_OBSERVATION_ID}`
const surveyEntryId = `field-observation-${lastSurvey.id}`

/** Authored comparisons of existing evidence. Undiscovered links stay on the server. */
const fragmentSets = [
  {
    id: 'beyond-the-last-map',
    version: 1,
    title: SURVEY_SECTOR.name,
    entryIds: [surveyEntryId, observatoryEntryId],
    reconstruction:
      'The survey marks the end of reliable cartography in the Umbral March. Direct field observation confirms the Weathered Observatory beyond it.',
  },
  {
    id: 'expedition-reflections',
    version: 1,
    title: 'Expedition Reflections',
    entryIds: ['warped-observation-tarn', 'warped-observation-mirrors'],
    reconstruction:
      'One record describes a reflection of an earlier shore. The other describes two halves of a pool reflecting one another. The relationship between these observations remains unresolved.',
  },
] as const

export function projectWorldArchive(state: WorldState): {
  archive: WorldArchiveEntry[]
  archiveFragmentSets: WorldArchiveFragmentSet[]
} {
  const archive = warpedFieldObservations(state)
  if (state.completedObjectives.includes(lastSurvey.id)) {
    archive.unshift({
      id: surveyEntryId,
      kind: 'field-observation',
      title: lastSurvey.name,
      location: surveySector.name,
      summary: 'The last reliable survey was located at the frontier in the Umbral March.',
      provenance: 'Field survey',
    })
  }
  if (state.completedObjectives.includes(FIRST_FIELD_OBSERVATION_ID)) {
    archive.unshift({
      id: observatoryEntryId,
      kind: 'field-observation',
      title: firstObservation.name,
      location: SURVEY_SECTOR.name,
      summary: 'The site was verified by direct field observation beyond the last reliable map.',
      provenance: 'Direct field observation',
    })
  }

  const recorded = new Set(archive.map((entry) => entry.id))
  const archiveFragmentSets = fragmentSets.flatMap<WorldArchiveFragmentSet>((set) => {
    const recordedEntryIds = set.entryIds.filter((id) => recorded.has(id))
    if (!recordedEntryIds.length) return []
    return [
      {
        id: set.id,
        version: set.version,
        title: set.title,
        recordedEntryIds,
        totalSources: set.entryIds.length,
        ...(recordedEntryIds.length === set.entryIds.length
          ? { reconstruction: set.reconstruction }
          : {}),
      },
    ]
  })
  return { archive, archiveFragmentSets }
}
