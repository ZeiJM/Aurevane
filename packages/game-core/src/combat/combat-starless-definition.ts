import {
  parseAbilityDefinition,
  type AbilityDefinition,
  type AbilityTargeting,
} from './combat-definition'
import {
  defaultStarlessEffect,
  isStarlessTag,
  STARLESS_TAG_IDS,
  STARLESS_TAGS,
  type StarlessEffect,
} from './combat-exclusive-tags'
import { STARLESS_CROWN, type StarlessEyeId } from '../content/starless-crown'
import type { CapturedCombatAbilitySource } from './combat-behavior-capture'
import type { RuntimeItemDefinition } from '../content/items'

export function starlessAbilityId(eye: StarlessEyeId) {
  return `starless-crown.${eye}`
}

export function defaultStarlessAbility(eye: StarlessEyeId): AbilityDefinition {
  const effect = defaultStarlessEffect(
    STARLESS_TAG_IDS.find((id) => STARLESS_TAGS[id].eye === eye)!,
  )
  const { target, cost } = STARLESS_CROWN[eye]
  const teamPolicy = target === 'ally' || target === 'enemy' ? target : 'any'
  const targeting: AbilityTargeting = {
    kind: target === 'tile' ? 'empty-tile' : 'unit',
    teamPolicy,
    shape: { kind: 'single' },
    friendlyFire: 'all-units',
    minimumRange: effect.type === 'starless-phantom-body' ? 1 : 0,
    maximumRange: effect.type === 'starless-phantom-body' ? 1 : 99,
    maximumSelections: target === 'pair' ? 2 : 1,
    requiresLineOfSight: false,
    maximumElevationDifference: null,
  }
  return {
    schemaVersion: 1,
    behaviors: [
      {
        id: 'cast',
        activation: 'manual',
        mode: 'action',
        classification: 'utility',
        costs: [{ resource: 'ap', amount: cost }],
        requirements: null,
        targeting,
        cooldown: null,
        effects: [{ id: effect.type, payload: effect, timing: 'instant' }],
      },
    ],
  }
}

export function parseStarlessAbility(value: unknown, eye: StarlessEyeId): AbilityDefinition {
  const ability = parseAbilityDefinition(value, {
    kind: 'starless-crown',
    id: starlessAbilityId(eye),
  })
  const behavior = ability.behaviors[0]!
  const payload = behavior.effects[0]!.payload
  const targeting = behavior.targeting
  const baseline = defaultStarlessAbility(eye).behaviors[0]!.targeting!
  if (
    ability.behaviors.length !== 1 ||
    behavior.effects.length !== 1 ||
    !isStarlessTag(payload.type) ||
    behavior.classification !== 'utility' ||
    !targeting ||
    targeting.kind !== baseline.kind ||
    targeting.teamPolicy !== baseline.teamPolicy ||
    targeting.shape.kind !== 'single' ||
    targeting.maximumSelections !== baseline.maximumSelections ||
    targeting.geometryVersion !== undefined ||
    !behavior.costs.some((cost) => cost.resource === 'ap')
  )
    throw new TypeError(
      'An Eye command requires its own Starless tag, target contract and AP cost.',
    )
  return ability
}

export function starlessAbilityEffect(ability: AbilityDefinition): StarlessEffect {
  return ability.behaviors[0]!.effects[0]!.payload as StarlessEffect
}

export function starlessCapturedSource(
  eye: StarlessEyeId,
  item: RuntimeItemDefinition,
  ownerCombatantId: string,
): CapturedCombatAbilitySource {
  return {
    schemaVersion: 1,
    sourceInstanceId: JSON.stringify([
      'starless-crown',
      ownerCombatantId,
      item.id,
      item.contentVersion,
    ]),
    ownerCombatantId,
    abilityId: starlessAbilityId(eye),
    contentVersion: item.contentVersion,
    sourceKind: 'starless-crown',
    tags: ['starless-crown'],
    definition: parseStarlessAbility(item.crownAbility ?? defaultStarlessAbility(eye), eye),
    ...(item.media.artwork ? { media: { artwork: item.media.artwork } } : {}),
  }
}
