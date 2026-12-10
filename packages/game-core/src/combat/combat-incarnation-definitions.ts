import { defaultInvokedEffect, type InvokedTagId } from './combat-exclusive-tags'
import {
  parseAbilityDefinition,
  type AbilityDefinition,
  type AbilityTargeting,
} from './combat-definition'
import {
  isIncarnationId,
  type IncarnationId,
  type AuthoredIncarnationPresentation,
} from '../content/incarnation-roster'
import type { CapturedCombatAbilitySource } from './combat-behavior-capture'

export const SOUL_ACTIVATION_AP = 100
export const SOUL_REVERSAL_AP = 10

const SELF: AbilityTargeting = {
  kind: 'self',
  teamPolicy: 'self',
  friendlyFire: 'allies-only',
  shape: { kind: 'single' },
  minimumRange: 0,
  maximumRange: 0,
  maximumSelections: 1,
  requiresLineOfSight: false,
  maximumElevationDifference: null,
}
const ENEMY: AbilityTargeting = {
  kind: 'unit',
  teamPolicy: 'enemy',
  friendlyFire: 'enemies-only',
  shape: { kind: 'single' },
  minimumRange: 1,
  maximumRange: 6,
  maximumSelections: 1,
  requiresLineOfSight: true,
  maximumElevationDifference: null,
}
type SoulSpec = {
  readonly tags: readonly InvokedTagId[]
  readonly duration: number
  readonly cooldown: number
  readonly targeting?: AbilityTargeting
  readonly followUpStrike?: true
}
const HORIZON_ASCENSION: SoulSpec = {
  tags: ['invoked-world-division', 'invoked-horizon-recovery'],
  duration: 99,
  cooldown: 99,
}
const HORIZON_SEVERENCE: SoulSpec = {
  tags: ['invoked-world-inversion', 'invoked-horizon-drain'],
  duration: 99,
  cooldown: 99,
}
const SOUL_BEHAVIORS = [
  'ascension',
  'severence',
  'severence-earth',
  'ascension-vertical',
  'severence-vertical',
  'severence-strike',
] as const
type SoulTemplate = Record<'ascension' | 'severence', SoulSpec> &
  Partial<Record<(typeof SOUL_BEHAVIORS)[number], SoulSpec>>
const sources = {
  timevault: {
    ascension: { tags: ['invoked-ap-reserve'], duration: 99, cooldown: 99 },
    severence: { tags: ['invoked-ap-refresh', 'invoked-ap-debt'], duration: 2, cooldown: 10 },
  },
  'the-unwritten': {
    ascension: {
      tags: ['invoked-random-technique', 'invoked-cooldown-reset'],
      duration: 99,
      cooldown: 99,
    },
    severence: {
      tags: ['invoked-random-technique', 'invoked-cooldown-nullification'],
      duration: 99,
      cooldown: 99,
    },
  },
  'forsaken-boundary': {
    ascension: {
      tags: ['invoked-death-prevention', 'invoked-mp-conversion'],
      duration: 99,
      cooldown: 99,
    },
    severence: {
      tags: ['invoked-deathless', 'invoked-absolute-demise'],
      duration: 3,
      cooldown: 99,
    },
  },
  'fourfold-soul': {
    ascension: {
      tags: ['invoked-hp-partition', 'invoked-mp-partition', 'invoked-threshold-protection'],
      duration: 99,
      cooldown: 99,
    },
    severence: {
      tags: [
        'invoked-hp-partition',
        'invoked-mp-partition',
        'invoked-hp-recovery-seal',
        'invoked-mp-recovery-seal',
        'invoked-hp-loss',
        'invoked-mp-loss',
      ],
      duration: 99,
      cooldown: 99,
      targeting: ENEMY,
    },
  },
  'the-interstice': {
    ascension: { tags: ['invoked-interpose'], duration: 3, cooldown: 5, targeting: ENEMY },
    severence: {
      tags: ['invoked-heavenly-seal', 'invoked-skill-rotation'],
      duration: 1,
      cooldown: 3,
      targeting: ENEMY,
    },
    'severence-earth': {
      tags: ['invoked-earthly-seal', 'invoked-skill-rotation'],
      duration: 1,
      cooldown: 3,
      targeting: ENEMY,
    },
  },
  'endless-horizon': {
    ascension: HORIZON_ASCENSION,
    severence: HORIZON_SEVERENCE,
    'ascension-vertical': HORIZON_ASCENSION,
    'severence-vertical': HORIZON_SEVERENCE,
  },
  'sovereign-trial': {
    ascension: {
      tags: ['invoked-manifest-sword', 'invoked-claim', 'invoked-sovereign-suppression'],
      duration: 99,
      cooldown: 99,
      targeting: ENEMY,
    },
    severence: { tags: ['invoked-executioners-stance'], duration: 99, cooldown: 99 },
    'severence-strike': {
      tags: ['invoked-judgement', 'invoked-execution'],
      duration: 99,
      cooldown: 1,
      targeting: ENEMY,
      followUpStrike: true,
    },
  },
  anima: {
    ascension: {
      tags: [
        'invoked-resize',
        'invoked-hp-multiplier',
        'invoked-mp-multiplier',
        'invoked-maximum-jump',
        'invoked-multiple-origins',
        'invoked-ignore-line-of-sight',
      ],
      duration: 99,
      cooldown: 99,
    },
    severence: {
      tags: [
        'invoked-boundary-traversal',
        'invoked-intangible-traversal',
        'invoked-elevation-bypass',
        'invoked-ground-bypass',
      ],
      duration: 99,
      cooldown: 99,
    },
  },
} satisfies Partial<Record<IncarnationId, SoulTemplate>>

export type ImplementedIncarnationId = keyof typeof sources
export const IMPLEMENTED_INCARNATIONS = Object.keys(sources) as ImplementedIncarnationId[]
export function isImplementedIncarnationId(value: unknown): value is ImplementedIncarnationId {
  return isIncarnationId(value) && Object.hasOwn(sources, value)
}

export function defaultIncarnationAbility(id: ImplementedIncarnationId): AbilityDefinition {
  const spec: SoulTemplate = sources[id]
  return {
    schemaVersion: 1,
    behaviors: [
      ...SOUL_BEHAVIORS.flatMap((state) => {
        const soul = spec[state]
        if (!soul) return []
        const targeting = soul.targeting ?? SELF
        return [
          {
            id: state,
            activation: 'manual' as const,
            mode: 'action' as const,
            classification: soul.followUpStrike ? ('attack' as const) : ('utility' as const),
            ...(soul.followUpStrike
              ? { attackFamily: 'physical' as const, accuracy: { kind: 'standard' as const } }
              : {}),
            costs: [
              { resource: 'ap' as const, amount: soul.followUpStrike ? 50 : SOUL_ACTIVATION_AP },
            ],
            cooldown: {
              key: soul.followUpStrike
                ? state
                : state.startsWith('severence')
                  ? 'severence'
                  : 'ascension',
              ownerTurns: soul.cooldown,
            },
            requirements: null,
            targeting,
            effects: [
              ...(soul.followUpStrike
                ? [
                    {
                      id: 'damage',
                      timing: 'instant' as const,
                      payload: {
                        type: 'damage' as const,
                        recipient: 'primary-unit' as const,
                        amount: 1,
                      },
                    },
                  ]
                : []),
              ...soul.tags.map((tag) => ({
                id: tag,
                timing: 'instant' as const,
                payload: defaultInvokedEffect(
                  tag,
                  targeting.kind === 'self' ? 'actor' : 'primary-unit',
                ),
              })),
              {
                id: 'invoked-steady-state',
                timing: 'instant' as const,
                payload: {
                  type: 'invoked-steady-state' as const,
                  recipient:
                    targeting.kind === 'self' ? ('actor' as const) : ('primary-unit' as const),
                  durationTurns: soul.duration,
                  minimumDurationTurns: 0,
                },
              },
            ],
          },
        ]
      }),
      {
        id: 'soul-reversal',
        activation: 'manual',
        mode: 'action',
        classification: 'utility',
        costs: [{ resource: 'ap', amount: SOUL_REVERSAL_AP }],
        cooldown: null,
        requirements: null,
        targeting: SELF,
        effects: [
          {
            id: 'invoked-soul-reversal',
            timing: 'instant',
            payload: defaultInvokedEffect('invoked-soul-reversal'),
          },
        ],
      },
    ],
  }
}

export function parseIncarnationAbility(value: unknown, abilityId: string): AbilityDefinition {
  const id = abilityId.startsWith('incarnation.') ? abilityId.slice(12) : null
  if (!isImplementedIncarnationId(id)) throw new TypeError('Unsupported Incarnation identity.')
  const definition = parseAbilityDefinition(value, { kind: 'incarnation', id: abilityId })
  const contract = defaultIncarnationAbility(id)
  if (definition.behaviors.length !== contract.behaviors.length)
    throw new TypeError('An Incarnation requires both Soul States and Soul Reversal.')
  for (const behavior of definition.behaviors) {
    const expected = contract.behaviors.find((row) => row.id === behavior.id)
    if (
      !expected ||
      behavior.effects.length !== expected.effects.length ||
      behavior.effects.some(
        (effect, index) =>
          effect.payload.type !== expected.effects[index]?.payload.type ||
          effect.payload.recipient !== expected.effects[index]?.payload.recipient ||
          effect.requirements != null ||
          (effect.timing !== undefined && effect.timing !== 'instant'),
      ) ||
      behavior.costs.find((entry) => entry.resource === 'ap')?.amount !==
        expected.costs[0]?.amount ||
      behavior.costs.length !== expected.costs.length ||
      behavior.cooldown?.key !== expected.cooldown?.key ||
      behavior.targeting?.kind !== expected.targeting?.kind ||
      behavior.targeting?.teamPolicy !== expected.targeting?.teamPolicy ||
      behavior.targeting?.shape.kind !== 'single' ||
      behavior.targeting.maximumSelections !== 1 ||
      behavior.groundArea ||
      behavior.classification !== expected.classification ||
      (behavior.id === 'severence-strike' &&
        (behavior.accuracy?.kind !== 'standard' ||
          behavior.effects[0]?.payload.type !== 'damage' ||
          behavior.effects[0].payload.amount !== 1)) ||
      (behavior.id === 'soul-reversal' &&
        (behavior.costs.length !== 1 || behavior.requirements || behavior.cooldown))
    )
      throw new TypeError('Invalid Incarnation Soul State or activation contract.')
  }
  const heaven = definition.behaviors.find((row) => row.id === 'severence')
  const earth = definition.behaviors.find((row) => row.id === 'severence-earth')
  if (earth && heaven?.cooldown?.ownerTurns !== earth.cooldown?.ownerTurns)
    throw new TypeError('Split Moment shares one cooldown between Heaven and Earth.')
  for (const state of ['ascension', 'severence'] as const) {
    const vertical = definition.behaviors.find((row) => row.id === `${state}-vertical`)
    const horizontal = definition.behaviors.find((row) => row.id === state)
    if (vertical && JSON.stringify({ ...vertical, id: state }) !== JSON.stringify(horizontal))
      throw new TypeError('Both orientations of a horizon must share one definition.')
  }
  return definition
}

export function captureIncarnation(
  id: ImplementedIncarnationId,
  ownerCombatantId: string,
  contentVersion = 1,
  definition = defaultIncarnationAbility(id),
  incarnationPresentation?: AuthoredIncarnationPresentation,
): CapturedCombatAbilitySource {
  const abilityId = `incarnation.${id}`
  return {
    schemaVersion: 1,
    sourceInstanceId: JSON.stringify([abilityId, ownerCombatantId, contentVersion]),
    ownerCombatantId,
    abilityId,
    contentVersion,
    sourceKind: 'incarnation',
    tags: ['incarnation'],
    definition: parseIncarnationAbility(definition, abilityId),
    ...(incarnationPresentation === undefined ? {} : { incarnationPresentation }),
  }
}
