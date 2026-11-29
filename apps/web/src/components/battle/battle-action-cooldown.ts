import { findBattleBasicAction, battleBasicBehavior } from '@/lib/battle/battle-basic-actions'
import {
  pv1fCooldownForAction,
  pv1fCooldownForMatureSkill,
} from '@aurevane/game-core/combat/pv1f-action-economy'
import {
  readSkillCooldown,
  skillCooldownResourceKey,
  type SkillCooldownDefinition,
} from '@aurevane/game-core/combat/skill-cooldowns'
import type { BattleSessionView } from '@/server/battle/battle-session-service'
import type { BattleRuntime } from './battle-runtime'
import { battleCapturedActionChoices } from './battle-captured-action-cost'

/** Reads the pinned action definition and the server snapshot; never advances cooldowns locally. */
export function battleActionCooldownTurns(
  battle: BattleSessionView,
  runtime: BattleRuntime,
  actorId: string | null,
  actionId: string,
  behaviorId?: string,
): number {
  const actor = battle.snapshot.tactical.battle.combatants.find((row) => row.id === actorId)
  if (!actor) return 0
  const visibleTurns = (definition: SkillCooldownDefinition) => {
    const clock = readSkillCooldown(actor, definition)
    const maximum =
      battle.snapshot.starlessCrownPolicyVersion === 1
        ? actor.temporaryResources.find(
            (resource) => resource.key === skillCooldownResourceKey(definition),
          )?.maximum
        : undefined
    // The admission tick is not a full owner turn. The recorded maximum includes extensions.
    const duration = Math.max(definition.ownerTurns, (maximum ?? 0) - 1)
    return Math.min(duration, clock.ticksRemaining)
  }
  const captured = battleCapturedActionChoices(
    battle.snapshot.manualActionTargets ?? [],
    actionId,
    actorId,
  )
  const chosen = behaviorId ? captured.filter((row) => row.behaviorId === behaviorId) : captured
  if (captured.length && chosen.every((row) => row.cooldown !== undefined)) {
    return chosen.length
      ? Math.min(...chosen.map((row) => (row.cooldown ? visibleTurns(row.cooldown) : 0)))
      : 0
  }
  const basic = findBattleBasicAction(battle.snapshot, actorId, actionId)
  if (basic) {
    const chosen = battleBasicBehavior(basic, behaviorId)
    const choices = chosen ? [chosen] : behaviorId ? [] : basic.behaviors
    return choices.length
      ? Math.min(
          ...choices.map((behavior) => (behavior.cooldown ? visibleTurns(behavior.cooldown) : 0)),
        )
      : 0
  }
  if (
    basic === null &&
    [
      'basic.move',
      'basic.attack.unarmed.basic',
      'basic.guard',
      'basic.recover',
      'basic.recover.mp',
    ].includes(actionId)
  )
    return 0
  const skill = [...(runtime.techniques ?? []), ...(runtime.essence ? [runtime.essence] : [])].find(
    (row) => row.id === actionId,
  )
  const definition =
    pv1fCooldownForAction(actionId) ??
    (skill?.definition
      ? pv1fCooldownForMatureSkill(
          skill.definition,
          battle.snapshot.buildAuthority?.combatContext ?? runtime.kind,
        )
      : null)
  if (!definition) return 0
  return visibleTurns(definition)
}

export function battleCooldownLabel(turns: number): string {
  return turns > 0 ? `, Cooldown: ${turns} ${turns === 1 ? 'turn' : 'turns'} remaining` : ''
}
