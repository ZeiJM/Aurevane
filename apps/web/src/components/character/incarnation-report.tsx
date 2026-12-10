import Image from 'next/image'
import type { AbilityDefinition } from '@aurevane/game-core/combat/combat-definition'
import {
  INCARNATION_ROSTER,
  type IncarnationId,
} from '@aurevane/game-core/content/incarnation-roster'
import { incarnationAbilityArt } from '@/media/incarnation-art'
import { abilityBehaviorInformation } from './ability-detail-presentation'
import { AbilityParameters } from './ability-parameters'
import styles from './incarnation-report.module.css'

export function IncarnationReport({
  incarnationId,
  definition,
}: {
  incarnationId: IncarnationId
  definition: AbilityDefinition
}) {
  const identity = INCARNATION_ROSTER[incarnationId]
  const portrait = incarnationAbilityArt(incarnationId)
  return (
    <section aria-label="Incarnation" className={styles.report}>
      <header className={styles.identity}>
        {portrait ? <Image src={portrait} width={80} height={80} alt="" /> : null}
        <div>
          <h2>{identity.name}</h2>
          <p>{identity.lore}</p>
          <p>
            {identity.authority}. Activate below 90% HP. Soul Reversal costs 10 AP and opens
            Severence on a later turn.
          </p>
        </div>
      </header>
      {definition.behaviors
        .filter((row) => ['ascension', 'severence', 'severence-earth'].includes(row.id))
        .map((behavior) => {
          const state = behavior.id === 'ascension' ? 'ascension' : 'severence'
          const [artId, name] =
            behavior.id === 'severence-earth' && 'alternate' in identity
              ? identity.alternate
              : identity[state]
          const src = incarnationAbilityArt(artId)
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
