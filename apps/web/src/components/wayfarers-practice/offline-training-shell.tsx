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

      <section
        className={styles.sheet}
        data-training-sheet="true"
        data-faded-workspace="true"
        aria-labelledby="passive-training-title"
      >
        <h1 className="av-workspace-title" id="passive-training-title">
          Passive Training
        </h1>
        <div className={styles.workspace} data-training-workspace="true">
          <PracticePlanCard practice={practicePlan} trainingReport={trainingReport} />
        </div>
      </section>
    </CharacterRailSynchronizedLayout>
  )
}
