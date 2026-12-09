import { DISCIPLINE_ATLAS } from '../character/discipline-atlas'
import { validateEssenceDefinition, type EssenceDefinition } from '../combat/essence'
import { validateResonanceDefinitionV2 } from '../combat/resonance-v2'
import { assertDisciplinePublicationReady, type AuthoredDiscipline } from './authored-content'
import { FIRMAMENT_ID, prepareFirmamentRevision } from './discipline-roster-firmament'
import { DISCIPLINE_ROSTER_LORE } from './discipline-roster-lore'
import { DISCIPLINE_ROSTER_RESONANCES, rosterPairKey } from './discipline-roster-resonance'
import {
  prepareRosterTechniqueBalance,
  type CurrentRosterTechnique,
} from './discipline-roster-technique-balance'

interface CurrentDiscipline {
  readonly definition: AuthoredDiscipline
  readonly revision: number
  readonly publishedVersion: number | null
  readonly hasDraft: boolean
  readonly effectiveEssenceId: string
}

interface CurrentPair {
  readonly a: string
  readonly b: string
  readonly id: string
  readonly version: number
}

export interface DisciplineRosterSnapshot {
  readonly disciplines: readonly CurrentDiscipline[]
  readonly resolvedResonances: readonly CurrentPair[]
  /** Includes archived and draft records, which also reserve their keys. */
  readonly existingResonanceKeys: readonly string[]
  readonly techniques: readonly CurrentRosterTechnique[]
  readonly firmament: {
    readonly definition: EssenceDefinition
    readonly revision: number
    readonly hasDraft: boolean
  }
}

function assertCatalogEntry(condition: unknown, identity: string): asserts condition {
  if (!condition) throw new Error(`Content changed or cannot be safely prepared: ${identity}.`)
}

/** The output is a review plan for the ordinary Master Panel save/publish path. */
export function prepareDisciplineRosterPublication(snapshot: DisciplineRosterSnapshot) {
  const lore = new Map<string, { name: string; description: string }>(
    Object.entries(DISCIPLINE_ROSTER_LORE),
  )
  const ids = [...lore.keys()].sort()
  const rows = new Map(snapshot.disciplines.map((row) => [row.definition.id, row]))
  assertCatalogEntry(
    rows.size === ids.length && snapshot.disciplines.length === ids.length,
    'roster',
  )

  const retained = new Map(
    snapshot.resolvedResonances.map((row) => [rosterPairKey(row.a, row.b), row]),
  )
  assertCatalogEntry(retained.size === snapshot.resolvedResonances.length, 'duplicate relationship')
  const newPairs = new Map(
    DISCIPLINE_ROSTER_RESONANCES.map((row) => [rosterPairKey(...row.disciplinePair), row]),
  )
  const reserved = new Set(snapshot.existingResonanceKeys)
  const selections = new Map(ids.map((id) => [id, new Map<string, string>()]))
  for (const [index, first] of ids.entries()) {
    for (const second of ids.slice(index + 1)) {
      const key = rosterPairKey(first, second)
      const live = retained.get(key)
      const addition = newPairs.get(key)
      assertCatalogEntry(Boolean(live) !== Boolean(addition), key)
      if (live) {
        assertCatalogEntry(reserved.has(live.id) && live.version > 0, live.id)
      }
      if (addition) {
        assertCatalogEntry(!reserved.has(addition.id), addition.id)
        assertCatalogEntry(validateResonanceDefinitionV2(addition).length === 0, addition.id)
      }
      const resonanceId = live?.id ?? addition!.id
      selections.get(first)!.set(second, resonanceId)
      selections.get(second)!.set(first, resonanceId)
    }
  }
  assertCatalogEntry(
    retained.size + newPairs.size === (ids.length * (ids.length - 1)) / 2,
    'relationship inventory',
  )

  const disciplines = ids.map((id) => {
    const row = rows.get(id)
    assertCatalogEntry(row && !row.hasDraft && row.revision > 0, id)
    const { definition } = row
    assertCatalogEntry(
      definition.enabled &&
        definition.enabledForPrimary &&
        definition.enabledForSecondary &&
        definition.essenceId &&
        definition.essenceId === row.effectiveEssenceId &&
        (row.publishedVersion === null || definition.contentVersion === row.publishedVersion),
      id,
    )
    const atlas = DISCIPLINE_ATLAS.find((entry) => entry.id === id)
    assertCatalogEntry(definition.atlas ?? atlas, id)
    const { family, band, disclosure, power } = (definition.atlas ?? atlas)!
    const pairs = selections.get(id)!
    // Retain protected or otherwise out-of-scope partner links exactly as captured.
    for (const selection of definition.resonanceSelections ?? []) {
      const partner = selection.withDisciplineId
      if (lore.has(partner)) {
        assertCatalogEntry(pairs.get(partner) === selection.resonanceId, rosterPairKey(id, partner))
      } else {
        pairs.set(partner, selection.resonanceId)
      }
    }
    const next: AuthoredDiscipline = {
      ...definition,
      ...lore.get(id)!,
      atlas: { family, band, disclosure, power },
      contentVersion: definition.contentVersion + 1,
      resonanceSelections: [...pairs].map(([withDisciplineId, resonanceId]) => ({
        withDisciplineId,
        resonanceId,
      })),
    }
    assertDisciplinePublicationReady(next)
    return {
      contentKey: id,
      contentKind: 'discipline' as const,
      definition: next,
      baseVersion: row.publishedVersion,
      expectedRevision: row.revision,
    }
  })

  const { firmament } = snapshot
  assertCatalogEntry(!firmament.hasDraft && firmament.revision > 0, FIRMAMENT_ID)
  const essence = prepareFirmamentRevision(firmament.definition)
  assertCatalogEntry(validateEssenceDefinition(essence).length === 0, FIRMAMENT_ID)

  return {
    techniques: prepareRosterTechniqueBalance(snapshot.techniques),
    // Publish Resonance definitions before Discipline versions reference them.
    resonances: DISCIPLINE_ROSTER_RESONANCES.map((definition) => ({
      contentKey: definition.id,
      contentKind: 'resonance' as const,
      definition,
      baseVersion: null,
      expectedRevision: null,
    })),
    disciplines,
    firmament: {
      contentKey: FIRMAMENT_ID,
      contentKind: 'essence' as const,
      definition: essence,
      baseVersion: firmament.definition.contentVersion,
      expectedRevision: firmament.revision,
    },
  }
}
