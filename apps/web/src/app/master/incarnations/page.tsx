import { redirect } from 'next/navigation'
import { MasterPanelShell } from '@/components/master/master-panel-shell'
import { IncarnationEditor } from '@/components/master/incarnation-editor'
import { requireMasterPanelPageAccess } from '@/server/master/master-panel-page-access'
import {
  listIncarnationDrafts,
  listIncarnationPublications,
} from '@/server/character/incarnation-store'

export const dynamic = 'force-dynamic'

export default async function MasterIncarnationsPage() {
  const { actor, access } = await requireMasterPanelPageAccess('content.production_publish')
  if (!access.roles.includes('game-owner')) redirect('/master')
  const [versions, drafts] = await Promise.all([
    listIncarnationPublications(),
    listIncarnationDrafts(actor.userId),
  ])
  return (
    <MasterPanelShell
      access={access}
      activeSection="combat"
      title="Incarnations"
      description="Author Soul States and bind published versions to test characters."
    >
      <IncarnationEditor initialVersions={versions} initialDrafts={drafts} />
    </MasterPanelShell>
  )
}
