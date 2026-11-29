import 'server-only'
import { imageAssetRegistry } from '@/media/registry'
import { contentMediaSource } from '@aurevane/game-core/combat/content-media'

import {
  isCanonicalStarlessPhantom,
  starlessAppraisalBonus,
  starlessCommand,
} from '@aurevane/game-core/combat/starless-crown'
import type { CapturedCombatAbilitySource } from '@aurevane/game-core/combat/combat-behavior-capture'
import type { StatDrivenCombatEncounterState } from '@aurevane/game-core/combat/stat-driven-combat'
import { starlessEyeId } from '@aurevane/game-core/content/starless-crown'
import {
  battleBuildAuthorityForCombatant,
  type BattleBuildAuthoritySnapshot,
} from './battle-build-authority'
import type { BattlePresentedStatus } from '@/lib/battle/battle-elevation-effects'
import type { BattleViewerEntitlement } from './battle-viewer-entitlement'

type StarlessBattle = StatDrivenCombatEncounterState & {
  buildAuthority?: BattleBuildAuthoritySnapshot
}

function equippedEye(state: StarlessBattle, combatantId: string) {
  return battleBuildAuthorityForCombatant(
    state.buildAuthority,
    combatantId,
  )?.extensions.equipmentSkills?.[0]?.equipment.find((entry) => entry.position === 'eye')?.item
}

export function battleStarlessEye(state: StarlessBattle, combatantId: string) {
  const item = equippedEye(state, combatantId)
  return item?.itemClass === 'eye' ? starlessEyeId(item.id) : null
}

export function projectBattleStarlessCrown(state: StarlessBattle, viewer: BattleViewerEntitlement) {
  if (state.starlessCrownPolicyVersion !== 1 || viewer.kind !== 'participant') return undefined
  const round = state.tactical.battle.round
  return [...viewer.controlledCombatantIds].map((combatantId) => {
    const eye = battleStarlessEye(state, combatantId)
    const item = equippedEye(state, combatantId)
    const command = {
      ...starlessCommand(state, combatantId, eye),
      artwork:
        !eye || !item
          ? null
          : item.media.artwork
            ? contentMediaSource(item.media.artwork)
            : (imageAssetRegistry.get(item.media.artworkId ?? '')?.src ?? null),
    }
    const targetIds = new Set(
      (state.starlessCrown?.inspections ?? [])
        .filter((row) => row.observerId === combatantId && row.activatesOnRound <= round)
        .map((row) => row.targetId),
    )
    return {
      combatantId,
      command,
      readings: [...targetIds].map((targetId) => {
        const build = battleBuildAuthorityForCombatant(state.buildAuthority, targetId)
        const equipment = build?.extensions.equipmentSkills?.[0]?.equipment ?? []
        const sources = (state.capturedAbilitySources ?? []).filter(
          (source) =>
            source.ownerCombatantId === targetId &&
            ['discipline-skill', 'essence', 'resonance', 'basic'].includes(source.sourceKind),
        )
        return {
          targetId,
          appraisalBasisPoints: starlessAppraisalBonus(state, combatantId, targetId),
          techniques: [...new Set(sources.map(skillName))],
          items: equipment.map((entry) => entry.item.name),
        }
      }),
    }
  })
}

function skillName(source: CapturedCombatAbilitySource): string {
  return (
    source.basic?.name ??
    source.abilityId
      .split('.')
      .at(-1)!
      .split('-')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ')
  )
}

export function projectBattlePhantomSkills(state: StarlessBattle, viewer: BattleViewerEntitlement) {
  const visible = (state.effectState?.summons ?? []).filter(
    (summon) =>
      isCanonicalStarlessPhantom(summon) &&
      viewer.controlledCombatantIds.has(summon.ownerCombatantId),
  )
  if (!visible.length) return undefined

  const active = new Set(state.abilityRuntime?.activeSourceIds)
  return visible.map((summon) => ({
    combatantId: summon.combatantId,
    names: [
      ...new Set(
        (state.capturedAbilitySources ?? [])
          .filter(
            (source) =>
              source.ownerCombatantId === summon.combatantId && active.has(source.sourceInstanceId),
          )
          .map(skillName),
      ),
    ],
  }))
}

export function projectBattleStarlessStatuses(
  state: Pick<StarlessBattle, 'starlessCrown' | 'tactical' | 'effectState'>,
  combatantId: string,
  friendly: boolean,
): readonly BattlePresentedStatus[] {
  const round = state.tactical.battle.round
  const statuses: BattlePresentedStatus[] = []
  const base = {
    statusVersion: 1,
    stacks: 1,
    sourceCombatantId: combatantId,
    remainingOwnerTurnStarts: 0,
  }
  for (const effect of state.starlessCrown?.effects ?? []) {
    if (effect.combatantId !== combatantId || (effect.expiresBeforeRound ?? Infinity) <= round)
      continue
    const pending = effect.activatesOnRound !== undefined && effect.activatesOnRound > round
    if (pending && !friendly) continue
    statuses.push({
      ...base,
      statusId: effect.status,
      timingState: pending ? 'pending' : 'active',
      ...(effect.expiresBeforeRound !== undefined
        ? {
            durationScope: 'rounds',
            remainingRoundBoundaries: pending
              ? effect.remainingTurns
              : effect.expiresBeforeRound - round,
          }
        : { remainingOwnerTurnEnds: effect.remainingTurns }),
      ...(pending ? { activationRound: effect.activatesOnRound } : {}),
    })
  }

  const replica = state.effectState?.summons?.find((summon) => summon.combatantId === combatantId)
  if (replica && isCanonicalStarlessPhantom(replica))
    statuses.push({
      ...base,
      statusId: 'phantom-body',
      timingState: 'active',
      remainingOwnerTurnEnds: replica.profile.lifetimeTurns - replica.turnsCompleted,
    })

  const bond = state.starlessCrown?.bonds?.find(
    (row) => row.expiresRound > round && (row.first === combatantId || row.second === combatantId),
  )
  if (
    bond &&
    state.tactical.battle.combatants.some(
      (row) => row.id === (bond.first === combatantId ? bond.second : bond.first) && row.hp > 0,
    )
  )
    statuses.push({
      ...base,
      statusId: 'soul-binding',
      timingState: 'active',
      durationScope: 'rounds',
      remainingRoundBoundaries: bond.expiresRound - round,
    })
  return statuses
}
