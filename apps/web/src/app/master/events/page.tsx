import Link from 'next/link'

import { MasterPanelShell } from '@/components/master/master-panel-shell'
import { EventWorkspaceClient } from '@/components/master/events/event-workspace-client'
import { requireMasterPanelPageAccess } from '@/server/master/master-panel-page-access'
import { hasMasterPanelCapability } from '@/server/master/staff-access'

export const dynamic = 'force-dynamic'

export default async function MasterEventsPage() {
  const { access } = await requireMasterPanelPageAccess('events.author')

  return (
    <MasterPanelShell
      access={access}
      activeSection="events"
      title="Events"
      description="Draft, validate, preview, publish, and schedule persistent Events through typed authoritative content."
    >
      {access.roles.includes('game-owner') ? (
        <Link href="/master/nations">Nation publications</Link>
      ) : null}
      <EventWorkspaceClient
        canManageNpcs={hasMasterPanelCapability(access, 'npc.manage')}
        canPublish={hasMasterPanelCapability(access, 'events.production_publish')}
        canUseGlobalScope={hasMasterPanelCapability(access, 'events.global_scope')}
        canEmergencyStop={hasMasterPanelCapability(access, 'events.emergency_stop')}
      />
    </MasterPanelShell>
  )
}
