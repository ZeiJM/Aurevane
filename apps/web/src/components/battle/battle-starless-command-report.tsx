import { AbilityParameters } from '@/components/character/ability-parameters'
import { SkillCharacteristicRows } from '@/components/character/skill-characteristic-rows'
import type { BattleSessionView } from '@/server/battle/battle-session-service'

type StarlessCommand = NonNullable<
  BattleSessionView['snapshot']['starlessCommands']
>[number]['command']

export function BattleStarlessCommandReport({
  information,
}: {
  information: StarlessCommand['information']
}) {
  return (
    <>
      <strong>Parameters</strong>
      {information.kind === 'ability' ? (
        <AbilityParameters report={information.report} />
      ) : (
        <>
          <dl>
            <SkillCharacteristicRows rows={information.rows} />
          </dl>
          {information.kind === 'echo' ? (
            <>
              <p>This stored echo can be cast once.</p>
              <ul aria-label="Effect explanations">
                {information.explanations.map((explanation, index) => (
                  <li key={index}>{explanation}</li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
    </>
  )
}
