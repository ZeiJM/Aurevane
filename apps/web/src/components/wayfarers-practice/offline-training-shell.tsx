import {
  CharacterIdentityCard,
  type CharacterIdentityCardProps,
} from '@/components/character/character-identity-card'
import { CharacterRailSynchronizedLayout } from '@/components/character/character-rail-synchronized-layout'

import { PracticePlanCard, type PracticePlanCardData } from './practice-plan-card'
import type { TrainingReportCardData } from './training-report-card'
import styles from './offline-training-shell.module.css'

interface OfflineTrainingShellProps {
  identity: CharacterIdentityCardProps
  practicePlan: PracticePlanCardData
  trainingReport: TrainingReportCardData | null
}

export function OfflineTrainingShell({
  identity,
  practicePlan,
  trainingReport,
}: OfflineTrainingShellProps) {
  return (
    <CharacterRailSynchronizedLayout className={styles.layout} data-training-concept="true">
      <CharacterIdentityCard {...identity} />

      <section className={styles.sheet} data-training-sheet="true">
        <section className={styles.hero} data-training-scene="true">
          <header className={styles.heroCopy}>
            <h1>Passive Training</h1>
          </header>
        </section>

        <div className={styles.workspace} data-training-workspace="true">
          <PracticePlanCard practice={practicePlan} trainingReport={trainingReport} />
        </div>
      </section>
    </CharacterRailSynchronizedLayout>
  )
}
