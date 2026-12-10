/** These identifiers belong to exact executable sources, never to an editable display name. */
export const STARLESS_TAGS = {
  'starless-technique-echo': {
    eye: 'vorathiel',
    label: 'Starless Technique Echo',
    recipient: 'primary-unit',
    description: 'Store the enemy’s last eligible Skill for one use with its original durations.',
    parameters: { potencyBasisPoints: 5000, costBasisPoints: 5000 },
  },
  'starless-phantom-body': {
    eye: 'ythara',
    label: 'Starless Phantom Body',
    recipient: 'selected-tile',
    description:
      'Manifest a replica with the owner’s captured Skills. Split combat stats while preserving HP and MP.',
    parameters: { durationTurns: 99, statBasisPoints: 5000 },
  },
  'starless-soul-binding': {
    eye: 'morvaelis',
    label: 'Starless Soul Binding',
    recipient: 'affected-units',
    description:
      'Share damage between two living targets until both have ended a turn or the round limit is reached.',
    parameters: { durationRounds: 2 },
  },
  'starless-position-exchange': {
    eye: 'xaeroth',
    label: 'Starless Position Exchange',
    recipient: 'primary-unit',
    description: 'Swap positions with another living combatant if both destinations are legal.',
    parameters: {},
  },
  'starless-cooldown-extension': {
    eye: 'azhrael',
    label: 'Starless Cooldown Extension',
    recipient: 'primary-unit',
    description: 'Extend the target’s current and newly started Skill cooldowns.',
    parameters: { durationTurns: 4, extraTurns: 1 },
  },
  'starless-timing-override': {
    eye: 'vaelthos',
    label: 'Starless Timing Override',
    recipient: 'primary-unit',
    description:
      'Change eligible Instant and Normal Skill effects to Delayed timing. Controlled release keeps its timing.',
    parameters: { durationTurns: 4 },
  },
  'starless-status-reflection': {
    eye: 'serakiel',
    label: 'Starless Status Reflection',
    recipient: 'primary-unit',
    description:
      'Reflect the next eligible hostile status to its source, consuming this protection.',
    parameters: { durationTurns: 2 },
  },
  'starless-terrain-fracture': {
    eye: 'nytharoth',
    label: 'Starless Terrain Fracture',
    recipient: 'selected-tile',
    description: 'Block movement and line of sight through an empty battlefield tile.',
    parameters: { durationRounds: 3 },
  },
} as const

export type StarlessTagId = keyof typeof STARLESS_TAGS
export type StarlessEffect = {
  [Id in StarlessTagId]: {
    readonly type: Id
    readonly recipient: (typeof STARLESS_TAGS)[Id]['recipient']
  } & { readonly [Parameter in keyof (typeof STARLESS_TAGS)[Id]['parameters']]: number }
}[StarlessTagId]

export const STARLESS_TAG_IDS = Object.keys(STARLESS_TAGS) as StarlessTagId[]

export function isStarlessTag(type: unknown): type is StarlessTagId {
  return typeof type === 'string' && Object.hasOwn(STARLESS_TAGS, type)
}

export function defaultStarlessEffect(type: StarlessTagId): StarlessEffect {
  const { recipient, parameters } = STARLESS_TAGS[type]
  return { type, recipient, ...parameters } as StarlessEffect
}

export function starlessParameterMaximum(parameter: string): number {
  if (parameter.endsWith('BasisPoints')) return 10_000
  return 99
}

export function validateStarlessEffect(payload: Record<string, unknown>, type: StarlessTagId) {
  for (const parameter of Object.keys(STARLESS_TAGS[type].parameters)) {
    const value = payload[parameter]
    const maximum = starlessParameterMaximum(parameter)
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > maximum)
      throw new TypeError(`${parameter} must be an integer between 1 and ${maximum}.`)
  }
}

export interface ExclusiveTagSource {
  readonly kind: 'starless-crown' | 'incarnation'
  readonly id: string
}

export function exclusiveCombatTagSourceAllowed(
  type: string,
  source?: ExclusiveTagSource,
): boolean {
  if (isStarlessTag(type))
    return (
      source?.kind === 'starless-crown' && source.id === `starless-crown.${STARLESS_TAGS[type].eye}`
    )
  if (isInvokedTag(type))
    return source?.kind === 'incarnation' && source.id === 'incarnation.timevault'
  return !type.startsWith('starless-') && !type.startsWith('invoked-')
}

export const STARLESS_PARAMETER_LABELS: Readonly<Record<string, string>> = {
  potencyBasisPoints: 'Echo potency (%)',
  costBasisPoints: 'Echo cost (%)',
  statBasisPoints: 'Retained combat stats (%)',
  extraTurns: 'Extra cooldown turns',
  durationTurns: 'Duration (turns)',
  durationRounds: 'Duration (rounds)',
}

export function isStarlessEffect(payload: { readonly type: string }): payload is StarlessEffect {
  return isStarlessTag(payload.type)
}

export function starlessEffectDescription(effect: StarlessEffect): string {
  const details = STARLESS_TAGS[effect.type]
  const values = effect as unknown as Readonly<Record<string, number>>
  const parameters = Object.keys(details.parameters).map((name) =>
    name.endsWith('BasisPoints')
      ? `${STARLESS_PARAMETER_LABELS[name]!.replace(' (%)', '')} ${values[name]! / 100}%`
      : `${STARLESS_PARAMETER_LABELS[name]} ${values[name]}`,
  )
  return [details.description, parameters.length ? `${parameters.join(' · ')}.` : '']
    .filter(Boolean)
    .join(' ')
}

export const INVOKED_TAGS = {
  'invoked-soul-reversal': {
    label: 'Invoked Soul Reversal',
    description: 'Commit to Severence for this battle. Activate it on a subsequent owner turn.',
    parameters: {},
  },
  'invoked-steady-state': {
    label: 'Invoked Steady State',
    description:
      'Protect Incarnation and Starless Crown effects from Cleanse and Dispel during their active lifetime.',
    parameters: { durationTurns: 99 },
  },
  'invoked-ap-reserve': {
    label: 'Invoked AP Reserve',
    description: 'Carry unused base AP into the next owner turn, spending the carried AP first.',
    parameters: { durationTurns: 99, maximumReserve: 40 },
  },
  'invoked-ap-refresh': {
    label: 'Invoked AP Refresh',
    description: 'Set available AP to the authored allowance after paying activation.',
    parameters: { availableAp: 180 },
  },
  'invoked-ap-debt': {
    label: 'Invoked AP Debt',
    description: 'Set the next owner turn’s AP allowance to the authored repayment amount.',
    parameters: { availableAp: 20 },
  },
} as const

export type InvokedTagId = keyof typeof INVOKED_TAGS
export type InvokedEffect = {
  [Id in InvokedTagId]: {
    readonly type: Id
    readonly recipient: 'actor'
  } & { readonly [Parameter in keyof (typeof INVOKED_TAGS)[Id]['parameters']]: number }
}[InvokedTagId]

export const INVOKED_TAG_IDS = Object.keys(INVOKED_TAGS) as InvokedTagId[]

export function isInvokedTag(type: unknown): type is InvokedTagId {
  return typeof type === 'string' && Object.hasOwn(INVOKED_TAGS, type)
}

export function isInvokedEffect(payload: { readonly type: string }): payload is InvokedEffect {
  return isInvokedTag(payload.type)
}

export function defaultInvokedEffect(type: InvokedTagId): InvokedEffect {
  return { type, recipient: 'actor', ...INVOKED_TAGS[type].parameters } as InvokedEffect
}

export function validateInvokedEffect(payload: Record<string, unknown>, type: InvokedTagId) {
  for (const parameter of Object.keys(INVOKED_TAGS[type].parameters)) {
    const value = payload[parameter]
    const maximum = parameter === 'availableAp' && type === 'invoked-ap-refresh' ? 200 : 99
    const minimum = parameter === 'availableAp' && type === 'invoked-ap-debt' ? 0 : 1
    if (
      typeof value !== 'number' ||
      !Number.isSafeInteger(value) ||
      value < minimum ||
      value > maximum
    )
      throw new TypeError(`${parameter} must be an integer between ${minimum} and ${maximum}.`)
  }
}

export function isExclusiveCombatTag(type: unknown): boolean {
  return isStarlessTag(type) || isInvokedTag(type)
}
