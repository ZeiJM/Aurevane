import 'server-only'
import { abilityBehaviorInformation } from '@/components/character/ability-detail-presentation'
import {
  skillEffectDescription,
  skillParameterRows,
} from '@/components/character/skill-detail-presentation'
import { skillInformationRows } from '@/components/character/skill-information-contract'
import { imageAssetRegistry } from '@/media/registry'

import {
  findStarlessSource,
  isCanonicalStarlessPhantom,
  starlessAppraisalBonus,
  starlessCommand,
} from '@aurevane/game-core/combat/starless-crown'
import { defaultStarlessAbility } from '@aurevane/game-core/combat/combat-starless-definition'
import type { CapturedCombatAbilitySource } from '@aurevane/game-core/combat/combat-behavior-capture'
import type { StatDrivenCombatEncounterState } from '@aurevane/game-core/combat/stat-driven-combat'
import { starlessEyeId } from '@aurevane/game-core/content/starless-crown'
import {
  battleBuildAuthorityForCombatant,
  type BattleBuildAuthoritySnapshot,
} from './battle-build-authority'
import type { BattleViewerEntitlement } from './battle-viewer-entitlement'

type StarlessBattle = StatDrivenCombatEncounterState & {
  buildAuthority?: BattleBuildAuthoritySnapshot
}

function equippedEye(state: StarlessBattle, combatantId: string) {
  return battleBuildAuthorityForCombatant(
    state.buildAuthority,
    combatantId,
  )?.extensions.equipmentSkills?.[0]?.equipment.find(
    ({ item, position }) =>
      starlessEyeId(item.id) !== null &&
      ((position === 'eye' && item.itemClass === 'eye') ||
        (position === 'off-hand' && item.itemClass === 'hand-armor')),
  )?.item
}

export function battleStarlessEye(state: StarlessBattle, combatantId: string) {
  const item = equippedEye(state, combatantId)
  return item ? starlessEyeId(item.id) : null
}

function projectCrownInformation(
  state: StarlessBattle,
  combatantId: string,
  command: ReturnType<typeof starlessCommand>,
) {
  const echo = command.target === 'echo' ? state.starlessCrown?.echoes?.[combatantId] : undefined
  const timingPolicy = state.effectTimingPolicy ?? null
  if (echo) {
    const { effects, tags, cooldown, requirements } = echo.action
    const target = command.targetSpec ?? echo.action.target
    const skill = {
      effects,
      tags,
      cooldown: cooldown ?? null,
      requirements,
      target,
      apCost: echo.ap,
      mpCost: echo.mp,
      hpCost: echo.hp,
    }
    return {
      kind: 'echo' as const,
      rows: skillParameterRows(skill, skill, timingPolicy, {
        groundContactPolicyVersion: state.groundContactPolicyVersion ?? null,
      }),
      explanations: effects.map((effect) =>
        skillEffectDescription(effect, {
          timingPolicy,
          skillEffects: effects,
          groundContactPolicyVersion: state.groundContactPolicyVersion ?? null,
        }),
      ),
    }
  }
  if (command.eye) {
    const source = findStarlessSource(state, combatantId, command.eye)
    // Uncaptured Eyes still execute the original built-in effects.
    const definition = source?.definition ?? defaultStarlessAbility(command.eye)
    return {
      kind: 'ability' as const,
      report: abilityBehaviorInformation(definition.behaviors[0]!, {
        timingPolicy,
        tagPresentation: definition.tagPresentation,
      }),
    }
  }
  return {
    kind: 'inspect' as const,
    rows: skillInformationRows({
      'Skill Type': 'Utility',
      Cost: `${command.cost} AP`,
      Cooldown: 'None',
      Requirements: 'Your active turn',
      Effects: command.description,
      'Target Method': 'Single enemy',
      'Target Elevation': 'N/A',
      'Line of Sight': 'Required',
    }),
  }
}

export function projectBattleStarlessCrown(state: StarlessBattle, viewer: BattleViewerEntitlement) {
  if (state.starlessCrownPolicyVersion !== 1 || viewer.kind !== 'participant') return undefined
  const round = state.tactical.battle.round
  return [...viewer.controlledCombatantIds].map((combatantId) => {
    const item = equippedEye(state, combatantId)
    const eye = item ? starlessEyeId(item.id) : null
    const projected = starlessCommand(state, combatantId, eye)
    const command = {
      ...projected,
      information: projectCrownInformation(state, combatantId, projected),
      artwork: item && eye ? (imageAssetRegistry.get(`item.${item.id}.art.v1`)?.src ?? null) : null,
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
