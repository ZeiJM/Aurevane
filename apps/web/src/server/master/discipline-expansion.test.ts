import { readFile } from 'node:fs/promises'
import { describe, expect, it } from 'vitest'
import { DISCIPLINE_EXPANSION } from '@aurevane/game-core/content/discipline-expansion'
import { parseNoncombatContentDefinition } from '@aurevane/game-core/content/authored-content'
import { disciplineExpansionArtwork } from '@/media/discipline-expansion-art'
import { disciplineSigilArtwork } from '@/media/discipline-sigil-art'
import {
  battleResonanceArtwork,
  battleSkillArtwork,
} from '@/components/battle/battle-skill-presentation'
import {
  validateEssenceAuthoringDefinition,
  validateResonanceAuthoringDefinition,
  validateSkillDefinition,
} from './current-combat-content-authoring-validation'

const expectedIds = new Set<string>()

describe('Master Discipline expansion catalog', () => {
  it.each(DISCIPLINE_EXPANSION)('accepts the $discipline.name roster and powers', async (pack) => {
    const { discipline, skills, essence, resonance } = pack
    expect(parseNoncombatContentDefinition('discipline', discipline)).toEqual(discipline)
    expect(discipline.essenceId).toBe(essence.essenceId)
    expect(essence.sourceDisciplineId).toBe(discipline.id)
    expect(discipline.resonanceSelections).toEqual([
      {
        withDisciplineId: resonance.disciplinePair.find((id) => id !== discipline.id),
        resonanceId: resonance.id,
      },
    ])
    for (const skill of skills) expect(validateSkillDefinition(skill).issues, skill.id).toEqual([])
    expect(validateEssenceAuthoringDefinition(essence).issues, essence.essenceId).toEqual([])
    expect(validateResonanceAuthoringDefinition(resonance).issues, resonance.id).toEqual([])
    expect(disciplineSigilArtwork(discipline.id)).toBe(disciplineExpansionArtwork(discipline.id))
    expect(battleSkillArtwork(essence.essenceId)).toBe(
      disciplineExpansionArtwork(essence.essenceId),
    )
    expect(battleResonanceArtwork(resonance.id)).toBe(disciplineExpansionArtwork(resonance.id))
    for (const skill of skills) {
      const artwork = disciplineExpansionArtwork(skill.id)
      expect(artwork).toMatch(/-painted-v02\.webp$/u)
      expect(battleSkillArtwork(skill.id, skill.media.iconKey)).toBe(artwork)
    }
    for (const id of [discipline.id, ...discipline.linkedSkills, essence.essenceId, resonance.id]) {
      expect(expectedIds.has(id)).toBe(false)
      expectedIds.add(id)
      const artwork = disciplineExpansionArtwork(id)
      expect(artwork).toContain('/media/art/discipline-expansion/')
      const image = await readFile(new URL(`../../../public${artwork}`, import.meta.url))
      expect(image.toString('utf8', 8, 12)).toBe('WEBP')
    }
  })
})
