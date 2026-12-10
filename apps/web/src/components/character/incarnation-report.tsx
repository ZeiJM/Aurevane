import Image from 'next/image'
import type { AbilityDefinition } from '@aurevane/game-core/combat/combat-definition'
import {
  INCARNATION_ROSTER,
  incarnationPresentation,
  type AuthoredIncarnationPresentation,
  type IncarnationId,
} from '@aurevane/game-core/content/incarnation-roster'
import { incarnationAbilityArt } from '@/media/incarnation-art'
import { abilityBehaviorInformation } from './ability-detail-presentation'
import { AbilityParameters } from './ability-parameters'
import styles from './incarnation-report.module.css'

export function IncarnationReport({
  incarnationId,
  definition,
  presentation,
  compact = false,
}: {
  incarnationId: IncarnationId
  definition: AbilityDefinition
  presentation?: AuthoredIncarnationPresentation
  compact?: boolean
}) {
  const identity = INCARNATION_ROSTER[incarnationId]
  const portrait = incarnationAbilityArt(presentation?.portrait ?? incarnationId)
  return (
    <section aria-label="Incarnation" className={compact ? styles.compactReport : styles.report}>
      {compact ? null : (
        <header className={styles.identity}>
          {portrait ? <Image src={portrait} width={80} height={80} alt="" /> : null}
          <div>
            <h2>{presentation?.name || identity.name}</h2>
            <p>{presentation?.lore || identity.lore}</p>
            <p>
              {identity.authority}. Activate below 90% HP. Soul Reversal costs 10 AP and opens
              Severence on a later turn.
            </p>
          </div>
        </header>
      )}
      {definition.behaviors
        .filter((row) => ['ascension', 'severence', 'severence-earth'].includes(row.id))
        .map((behavior) => {
          const state = behavior.id === 'ascension' ? 'ascension' : 'severence'
          const display = incarnationPresentation(
            `incarnation.${incarnationId}`,
            behavior.id,
            presentation,
          )!
          const { name } = display
          const src = incarnationAbilityArt(display.artId)
          return (
            <details key={behavior.id} className={styles.state} data-soul-state={state}>
              <summary>
                {state === 'ascension' ? 'Ascension' : 'Severence'} · {name}
              </summary>
              {src ? <Image src={src} width={160} height={160} alt={name} /> : null}
              <AbilityParameters report={abilityBehaviorInformation(behavior)} />
            </details>
          )
        })}
    </section>
  )
}
