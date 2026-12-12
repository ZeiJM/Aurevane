import { isAurevaneError } from '@aurevane/game-core/errors'
import { redirect } from 'next/navigation'

import { MasterPanelShell } from '@/components/master/master-panel-shell'
import { isRankedDuelPilotEnabled } from '@/server/battle/ranked-duel-service'
import { requireMasterPanelPageAccess } from '@/server/master/master-panel-page-access'
import { readRolloutReadiness, rolloutFeatures } from '@/server/master/rollout-readiness'
import { isolaGeography } from '@/server/world/world-layout'

import styles from '../master.module.css'

export const dynamic = 'force-dynamic'

const interfaceLabels = {
  installed: 'Installed',
  missing: 'Interface missing',
  'permission-mismatch': 'Execution permissions differ from policy',
}

const repository = 'https://github.com/ZeiJM/Aurevane'

export default async function MasterRolloutPage() {
  const { actor, access } = await requireMasterPanelPageAccess('activity.read')
  if (!access.roles.includes('game-owner')) redirect('/master')

  let readiness
  try {
    readiness = await readRolloutReadiness(actor.userId)
  } catch (error) {
    if (isAurevaneError(error) && error.code === 'FORBIDDEN') redirect('/master')
    throw error
  }

  return (
    <MasterPanelShell
      access={access}
      activeSection="activity"
      title="Rollout readiness"
      description="Review environment checks and human acceptance evidence."
    >
      <section className={styles.moduleStage} aria-labelledby="rollout-database">
        <h2 id="rollout-database">Database interfaces</h2>
        <p>
          The check reads which gameplay interfaces are installed and which roles can call them.
        </p>
        {readiness.status === 'unavailable' ? (
          <p role="status">Interface checks are unavailable in this environment.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {readiness.features.map(({ id, status }) => (
                <tr key={id}>
                  <th scope="row">{rolloutFeatures[id]}</th>
                  <td>{interfaceLabels[status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      <section className={styles.moduleStage} aria-labelledby="rollout-flags">
        <h2 id="rollout-flags">Application settings</h2>
        <dl>
          <dt>Ranked Arena Queue pilot</dt>
          <dd>{isRankedDuelPilotEnabled() ? 'Enabled' : 'Disabled'}</dd>
          <dt>World geography</dt>
          <dd>{isolaGeography ? 'Isola Archipelago' : 'Standard chart'}</dd>
        </dl>
      </section>
      <section className={styles.moduleStage} aria-labelledby="rollout-human-evidence">
        <h2 id="rollout-human-evidence">Closed Alpha evidence</h2>
        <p>
          Human acceptance requires a recorded playtest decision. Review the evidence before
          deciding whether to open Closed Alpha.
        </p>
        <ul>
          <li>
            <a
              href={`${repository}/blob/main/docs/ROADMAP_PRODUCT_VALIDATION.md#16-mature-closed-alpha-entry`}
            >
              Closed Alpha entry criteria
            </a>
          </li>
          <li>
            <a href={`${repository}/tree/main/docs/verification`}>
              Recorded playtests and verification
            </a>
          </li>
          <li>
            <a href={`${repository}/pull/1082`}>PR #1082 candidate and checks</a>
          </li>
        </ul>
      </section>
    </MasterPanelShell>
  )
}
