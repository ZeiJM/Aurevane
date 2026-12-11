import { AccountBannedError, isAurevaneError } from '@aurevane/game-core/errors'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { NationsWorkspace } from '@/components/nations/nations-workspace'
import { AuthenticatedGameRecoveryContent } from '@/components/shell/authenticated-game-shell'
import { getOptionalPublicSupabaseConfig } from '@/lib/supabase/config'
import { getCurrentAccountServicesReadiness } from '@/server/account/account-services-readiness'
import {
  getActiveBattleForUser,
  getActiveSpectatingForUser,
} from '@/server/account/active-game-session'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { loadNations } from '@/server/nations/nations-service'

export const dynamic = 'force-dynamic'

export default async function NationsPage() {
  const readiness = getCurrentAccountServicesReadiness(
    getOptionalPublicSupabaseConfig(),
    (await headers()).get('host'),
  )
  if (!readiness.available) redirect('/')
  let context
  try {
    const actor = await getAuthenticatedActor()
    const [battle, spectating, character] = await Promise.all([
      getActiveBattleForUser(actor.userId),
      getActiveSpectatingForUser(actor.userId),
      loadSelectedCharacter(actor),
    ])
    if (battle) redirect(`/game/battle/${battle.battleSessionId}`)
    if (spectating) redirect(`/game/battle/spectate/${spectating.battleKey}`)
    if (!character) redirect('/game')
    const view = await loadNations({ userId: actor.userId, characterId: character.id })
    context = { characterId: character.id, characterName: character.name, initialView: view }
  } catch (error) {
    if (error instanceof AccountBannedError) redirect('/account/banned')
    if (isAurevaneError(error) && error.code === 'UNAUTHENTICATED') redirect('/')
    if (isAurevaneError(error) && error.code === 'PERSISTENCE_UNAVAILABLE') {
      return <AuthenticatedGameRecoveryContent />
    }
    throw error
  }
  return <NationsWorkspace key={context.characterId} {...context} />
}
