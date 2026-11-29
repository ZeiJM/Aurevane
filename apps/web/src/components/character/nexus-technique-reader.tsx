'use client'

import { contentArtworkKey } from '@aurevane/game-core/combat/content-media'
import type { MatureSkillDefinition } from '@aurevane/game-core/combat/mature-skills'
import Image from 'next/image'
import { useState } from 'react'

import { battleSkillArtwork } from '@/components/battle/battle-skill-presentation'
import { InterfaceIcon } from '@/components/interface-icon'

import { skillDisplayName } from './skill-detail-presentation'
import { SkillParameters } from './skill-parameters'
import styles from './character-arsenal-shell.module.css'

export function NexusTechniqueReader({
  skills,
  capacity,
}: {
  skills: readonly MatureSkillDefinition[]
  capacity: number
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const selected = skills.find((skill) => skill.id === selectedId)
  const art = (skill: MatureSkillDefinition) =>
    battleSkillArtwork(skill.id, contentArtworkKey(skill.media))

  return (
    <div className={styles.techniqueReader} data-nexus-technique-lane="true">
      <div className={styles.techniqueSlots} aria-label="Equipped Discipline Skills">
        {Array.from({ length: Math.max(capacity, skills.length) }, (_, index) => {
          const skill = skills[index]
          return skill ? (
            <button
              type="button"
              className={styles.overviewTechnique}
              key={skill.id}
              data-arsenal-technique-row="true"
              data-equipped="true"
              aria-pressed={skill.id === selectedId}
              onClick={() => setSelectedId(skill.id === selectedId ? null : skill.id)}
            >
              <span className={styles.overviewTechniqueArt} data-arsenal-media="true">
                <Image src={art(skill)} width={160} height={160} unoptimized alt="" />
              </span>
              <strong>{skillDisplayName(skill)}</strong>
            </button>
          ) : (
            <div
              className={styles.emptyTechniqueSlot}
              key={index}
              data-arsenal-technique-row="true"
              data-empty-technique-slot="true"
              data-equipped="false"
              aria-label={`Skill slot ${index + 1} empty`}
            >
              <span aria-hidden="true">+</span>
            </div>
          )
        })}
      </div>
      {selected ? (
        <aside className={styles.techniqueReport} aria-labelledby="nexus-selected-technique">
          <header>
            <h3 id="nexus-selected-technique">{skillDisplayName(selected)}</h3>
            <button
              type="button"
              onClick={() => setSelectedId(null)}
              aria-label="Close technique reader"
            >
              <InterfaceIcon name="close" />
            </button>
          </header>
          <Image src={art(selected)} alt="" width={400} height={400} unoptimized />
          <SkillParameters skill={selected} />
        </aside>
      ) : null}
    </div>
  )
}
