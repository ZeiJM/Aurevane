'use client'

import { type CombatBoardTopology } from '@aurevane/game-core/combat/combat-space'

import { useEffect, useMemo, useState } from 'react'
import type { BattleIntent } from '@aurevane/validation/combat/battle-session'
import type { BattleActionPreview } from '@/server/battle/battle-preview-service'
import {
  battleRangePreviewIntents,
  requestBattleRangePreviews,
  splitBattleRangePreviews,
  type BattleRangePreviewCombatant,
  type BattleRangePreviewSkill,
} from './battle-range-previews'
import { battleSkillTargetSpec } from './battle-preview-selection'

/** Independent read-only forecasts never arm, select or authorize a battle command. */
export function useBattleRangePreviews({
  battleSessionId,
  battleVersion,
  actorId,
  skill,
  combatants,
  topology,
  enabled,
  selectedIntent,
  selectedPreview,
}: {
  battleSessionId: string
  battleVersion: number
  actorId: string | null
  skill: BattleRangePreviewSkill | null
  combatants: readonly BattleRangePreviewCombatant[]
  topology?: CombatBoardTopology
  enabled: boolean
  selectedIntent: BattleIntent | null
  selectedPreview: BattleActionPreview | null
}) {
  const id = skill?.id
  const targetKind = skill?.targetKind
  const targetTeamPolicy = skill?.targetTeamPolicy
  const minimumRange = skill?.minimumRange
  const maximumRange = skill?.maximumRange
  const behaviorId = skill?.behaviorId
  const unavailable = skill?.unavailable
  const move = skill?.move
  const movementPath = skill?.movementPath
  const manualModifierKey = JSON.stringify(skill?.manualModifiers)
  const target = skill ? battleSkillTargetSpec(skill) : undefined
  const selectedKey = selectedIntent ? JSON.stringify(selectedIntent) : null
  const request = useMemo(() => {
    const descriptor =
      id &&
      targetKind &&
      targetTeamPolicy &&
      minimumRange !== undefined &&
      maximumRange !== undefined
        ? {
            id,
            targetKind,
            targetTeamPolicy,
            minimumRange,
            maximumRange,
            target,
            behaviorId,
            unavailable,
            move,
            movementPath,
            manualModifiers: manualModifierKey
              ? (JSON.parse(manualModifierKey) as BattleRangePreviewSkill['manualModifiers'])
              : undefined,
          }
        : null
    const { intents, usesSelected } = splitBattleRangePreviews(
      enabled ? battleRangePreviewIntents(descriptor, actorId, combatants, topology) : [],
      selectedKey,
    )
    return {
      key: JSON.stringify([battleSessionId, battleVersion, actorId, id, target, enabled, intents]),
      intents,
      usesSelected,
      battleSessionId,
      battleVersion,
      actorId,
    }
  }, [
    actorId,
    battleSessionId,
    battleVersion,
    combatants,
    enabled,
    id,
    maximumRange,
    behaviorId,
    unavailable,
    move,
    movementPath,
    manualModifierKey,
    minimumRange,
    selectedKey,
    targetKind,
    targetTeamPolicy,
    topology,
    target,
  ])
  const [result, setResult] = useState<{
    key: string
    previews: BattleActionPreview[]
  } | null>(null)

  useEffect(() => {
    if (request.intents.length === 0) return
    let current = true
    const controller = new AbortController()
    // Quick selects and commits should not be paired with a burst of speculative RPCs.
    const delay = window.setTimeout(() => {
      void requestBattleRangePreviews({ ...request, signal: controller.signal }).then(
        (previews) => {
          if (current && !controller.signal.aborted) setResult({ key: request.key, previews })
        },
      )
    }, 140)
    return () => {
      current = false
      window.clearTimeout(delay)
      controller.abort()
    }
  }, [request])

  const current = result?.key === request.key ? result : null
  const rangePreviews = enabled ? (current?.previews ?? []) : []
  return {
    rangePreviews:
      request.usesSelected && selectedPreview?.legal
        ? [selectedPreview, ...rangePreviews]
        : rangePreviews,
    rangePreviewsPending: request.intents.length > 0 && current === null,
    rangePreviewActionId: enabled ? (id ?? null) : null,
  }
}
