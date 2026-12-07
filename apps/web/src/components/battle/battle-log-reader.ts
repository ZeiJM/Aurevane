import type { BattleLogView } from '@/server/battle/battle-log-service'

const pendingLogs = new Map<string, Promise<BattleLogView>>()

/** Simultaneous cockpit surfaces can share a request for the same battle revision. */
export function readBattleLog(battleSessionId: string, battleVersion?: number) {
  const key = `${battleSessionId}:${battleVersion ?? ''}`
  const pending = pendingLogs.get(key)
  if (pending) return pending

  const read = fetch(`/api/battles/${battleSessionId}/events`, { cache: 'no-store' })
    .then(async (response) => {
      const body = (await response.json()) as {
        battleLog?: BattleLogView
        error?: { message?: string }
      }
      if (!response.ok || !body.battleLog || body.battleLog.battleSessionId !== battleSessionId) {
        throw new Error(body.error?.message ?? 'Battle history is temporarily unavailable.')
      }
      return body.battleLog
    })
    .finally(() => pendingLogs.delete(key))
  pendingLogs.set(key, read)
  return read
}
