import { redirect } from 'next/navigation'

import { MasterPanelShell } from '@/components/master/master-panel-shell'
import { NationPublicationForm } from '@/components/nations/nation-publication-form'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { requireMasterPanelPageAccess } from '@/server/master/master-panel-page-access'
import { loadNations } from '@/server/nations/nations-service'

export const dynamic = 'force-dynamic'

export default async function MasterNationsPage() {
  const { actor, access } = await requireMasterPanelPageAccess('events.production_publish')
  if (!access.roles.includes('game-owner')) redirect('/master')
  const character = await loadSelectedCharacter(actor)
  if (!character) redirect('/game/select')
  const view = await loadNations({ userId: actor.userId, characterId: character.id })
  return (
    <MasterPanelShell
      access={access}
      activeSection="events"
      title="Nations"
      description="Publish nation introductions and World Event campaigns."
    >
      <NationPublicationForm
        key={character.id}
        characterId={character.id}
        publications={view.nations}
      />
    </MasterPanelShell>
  )
}
