import { isAurevaneError } from '@aurevane/game-core/errors'
import { PartySurveyBoard } from '@/components/expeditions/party-survey-board'
import { requireRoamingCharacter } from '@/server/character/require-roaming-character'
import { updatePartySurvey } from '@/server/expeditions/party-survey-service'

export const dynamic = 'force-dynamic'

export default async function ExpeditionsPage() {
  const { actor, character } = await requireRoamingCharacter()
  const survey = await updatePartySurvey(actor.userId, character.id, { action: 'view' }).catch(
    (error: unknown) => {
      if (isAurevaneError(error) && error.code === 'PERSISTENCE_UNAVAILABLE') return null
      throw error
    },
  )
  return <PartySurveyBoard key={character.id} initialSurvey={survey} />
}
