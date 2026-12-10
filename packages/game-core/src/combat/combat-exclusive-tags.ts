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
    return (
      source?.kind === 'incarnation' &&
      (INVOKED_TAGS[type].owner === '*' || source.id === `incarnation.${INVOKED_TAGS[type].owner}`)
    )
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
    owner: '*',
    recipient: 'actor',
    label: 'Invoked Soul Reversal',
    description: 'Commit to Severence for this battle. Activate it on a subsequent owner turn.',
    parameters: {},
  },
  'invoked-steady-state': {
    owner: '*',
    recipient: 'both',
    label: 'Invoked Steady State',
    description:
      'Protect Incarnation and Starless Crown effects from Cleanse and Dispel during their active lifetime.',
    parameters: { durationTurns: 99, minimumDurationTurns: 0 },
  },
  'invoked-ap-reserve': {
    owner: 'timevault',
    recipient: 'actor',
    label: 'Invoked AP Reserve',
    description: 'Carry unused base AP into the next owner turn, spending the carried AP first.',
    parameters: { durationTurns: 99, maximumReserve: 40 },
  },
  'invoked-ap-refresh': {
    owner: 'timevault',
    recipient: 'actor',
    label: 'Invoked AP Refresh',
    description: 'Set available AP to the authored allowance after paying activation.',
    parameters: { availableAp: 180 },
  },
  'invoked-ap-debt': {
    owner: 'timevault',
    recipient: 'actor',
    label: 'Invoked AP Debt',
    description: 'Set the next owner turn’s AP allowance to the authored repayment amount.',
    parameters: { availableAp: 20 },
  },
  'invoked-death-prevention': {
    owner: 'forsaken-boundary',
    recipient: 'actor',
    label: 'Invoked Death Prevention',
    description: 'Intercept the first qualifying lethal outcome.',
    parameters: { durationTurns: 99 },
  },
  'invoked-mp-conversion': {
    owner: 'forsaken-boundary',
    recipient: 'actor',
    label: 'Invoked MP Conversion',
    description: 'Spend all remaining MP to restore HP after a lethal outcome.',
    parameters: { conversionBasisPoints: 10000 },
  },
  'invoked-deathless': {
    owner: 'forsaken-boundary',
    recipient: 'actor',
    label: 'Invoked Deathless',
    description: 'Hold at one HP through lethal outcomes while Final Testament is active.',
    parameters: { durationTurns: 3 },
  },
  'invoked-absolute-demise': {
    owner: 'forsaken-boundary',
    recipient: 'actor',
    label: 'Invoked Absolute Demise',
    description: 'Die when Final Testament expires.',
    parameters: {},
  },
  'invoked-hp-partition': {
    owner: 'fourfold-soul',
    recipient: 'both',
    label: 'Invoked HP Partition',
    description: 'Divide maximum HP into structural chambers.',
    parameters: { chambers: 4 },
  },
  'invoked-mp-partition': {
    owner: 'fourfold-soul',
    recipient: 'both',
    label: 'Invoked MP Partition',
    description: 'Divide maximum MP into structural chambers.',
    parameters: { chambers: 4 },
  },
  'invoked-threshold-protection': {
    owner: 'fourfold-soul',
    recipient: 'actor',
    label: 'Invoked Threshold Protection',
    description: 'Limit qualifying hostile loss to the first boundary crossed.',
    parameters: { durationTurns: 99 },
  },
  'invoked-hp-recovery-seal': {
    owner: 'fourfold-soul',
    recipient: 'primary-unit',
    label: 'Invoked HP Recovery Seal',
    description: 'Seal HP recovery above the lowest chamber reached.',
    parameters: { durationTurns: 99 },
  },
  'invoked-mp-recovery-seal': {
    owner: 'fourfold-soul',
    recipient: 'primary-unit',
    label: 'Invoked MP Recovery Seal',
    description: 'Seal MP recovery above the lowest chamber reached.',
    parameters: { durationTurns: 99 },
  },
  'invoked-hp-loss': {
    owner: 'fourfold-soul',
    recipient: 'primary-unit',
    label: 'Invoked HP Loss',
    description: 'Lose a share of maximum HP at the end of each affected turn.',
    parameters: { percentageBasisPoints: 500 },
  },
  'invoked-mp-loss': {
    owner: 'fourfold-soul',
    recipient: 'primary-unit',
    label: 'Invoked MP Loss',
    description: 'Lose a share of maximum MP at the end of each affected turn.',
    parameters: { percentageBasisPoints: 500 },
  },
  'invoked-interpose': {
    owner: 'the-interstice',
    recipient: 'primary-unit',
    label: 'Invoked Interpose',
    description: 'Complete a Basic Skill before each Discipline Skill during the affected turn.',
    parameters: { durationTurns: 3 },
  },
  'invoked-random-technique': {
    owner: 'the-unwritten',
    recipient: 'actor',
    label: 'Invoked Random Technique',
    description:
      'Offer a different eligible Discipline Skill in the Incarnation slot on each owner turn.',
    parameters: { durationTurns: 99 },
  },
  'invoked-cooldown-reset': {
    owner: 'the-unwritten',
    recipient: 'actor',
    label: 'Invoked Cooldown Reset',
    description: 'Reset the generated Skill’s cooldown when it appears.',
    parameters: {},
  },
  'invoked-cooldown-nullification': {
    owner: 'the-unwritten',
    recipient: 'actor',
    label: 'Invoked Cooldown Nullification',
    description: 'The generated Skill has no cooldown while in the Incarnation slot.',
    parameters: {},
  },
  'invoked-heavenly-seal': {
    owner: 'the-interstice',
    recipient: 'primary-unit',
    label: 'Invoked Heavenly Seal',
    description: 'Discipline Skills retain direct Damage and Pierce packets.',
    parameters: { durationTurns: 1 },
  },
  'invoked-earthly-seal': {
    owner: 'the-interstice',
    recipient: 'primary-unit',
    label: 'Invoked Earthly Seal',
    description: 'Discipline Skills lose direct damage and effects that require a damage event.',
    parameters: { durationTurns: 1 },
  },
  'invoked-skill-rotation': {
    owner: 'the-interstice',
    recipient: 'actor',
    label: 'Invoked Skill Rotation',
    description: 'Alternate between Heaven and Earth on each owner turn after Soul Reversal.',
    parameters: {},
  },
  'invoked-world-division': {
    owner: 'endless-horizon',
    recipient: 'actor',
    label: 'Invoked World Division',
    description: 'Discipline Skills affect other units on the same side of the boundary.',
    parameters: { durationTurns: 99 },
  },
  'invoked-manifest-sword': {
    owner: 'sovereign-trial',
    recipient: 'primary-unit',
    label: 'Invoked Manifest Sword',
    description: 'Manifest three traversable sword objectives tied to the selected enemy.',
    parameters: { durationTurns: 99, swords: 3 },
  },
  'invoked-claim': {
    owner: 'sovereign-trial',
    recipient: 'primary-unit',
    label: 'Invoked Claim',
    description: 'Pay AP while standing on a sword tile to claim it for your team.',
    parameters: { actionPoints: 30 },
  },
  'invoked-sovereign-suppression': {
    owner: 'sovereign-trial',
    recipient: 'primary-unit',
    label: 'Invoked Sovereign Suppression',
    description: 'Each sword held by the caster’s team reduces the marked enemy’s outgoing damage.',
    parameters: { percentageBasisPoints: 3000 },
  },
  'invoked-judgement': {
    owner: 'sovereign-trial',
    recipient: 'primary-unit',
    label: 'Invoked Judgement',
    description: 'A successful Executioner’s Blade strike adds one stack to the target.',
    parameters: { durationTurns: 99 },
  },
  'invoked-execution': {
    owner: 'sovereign-trial',
    recipient: 'primary-unit',
    label: 'Invoked Execution',
    description: 'Defeat the individual opponent when their Judgement reaches the threshold.',
    parameters: { stacks: 3 },
  },
  'invoked-executioners-stance': {
    owner: 'sovereign-trial',
    recipient: 'actor',
    label: 'Invoked Executioner’s Stance',
    description: 'The Incarnation slot becomes Executioner’s Blade after activation.',
    parameters: { durationTurns: 99 },
  },
  'invoked-resize': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked Resize',
    description: 'Use a legal square battlefield footprint of the authored width.',
    parameters: { durationTurns: 99, footprintWidth: 2 },
  },
  'invoked-hp-multiplier': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked HP Multiplier',
    description: 'Scale maximum HP while preserving the current percentage.',
    parameters: { multiplierBasisPoints: 20000 },
  },
  'invoked-mp-multiplier': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked MP Multiplier',
    description: 'Scale maximum MP while preserving the current percentage.',
    parameters: { multiplierBasisPoints: 5000 },
  },
  'invoked-maximum-jump': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked Maximum Jump',
    description: 'Use the maximum supported Jump while Titan Form is active.',
    parameters: {},
  },
  'invoked-multiple-origins': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked Multiple Origins',
    description: 'Aim Skills from every occupied tile.',
    parameters: {},
  },
  'invoked-ignore-line-of-sight': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked Ignore Line of Sight',
    description: 'Use Skills through ordinary line-of-sight blockers.',
    parameters: {},
  },
  'invoked-boundary-traversal': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked Boundary Traversal',
    description: 'Wrap ordinary movement at open battlefield edges.',
    parameters: { durationTurns: 99 },
  },
  'invoked-intangible-traversal': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked Intangible Traversal',
    description: 'Traverse units on intermediate tiles.',
    parameters: {},
  },
  'invoked-elevation-bypass': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked Elevation Bypass',
    description: 'Traverse inaccessible intermediate elevations.',
    parameters: {},
  },
  'invoked-ground-bypass': {
    owner: 'anima',
    recipient: 'actor',
    label: 'Invoked Ground Bypass',
    description:
      'Skip adverse intermediate Ground contact. The final tile keeps its normal effects.',
    parameters: {},
  },
  'invoked-world-inversion': {
    owner: 'endless-horizon',
    recipient: 'actor',
    label: 'Invoked World Inversion',
    description: 'Discipline Skills affect other units on the opposite side of the boundary.',
    parameters: { durationTurns: 99 },
  },
  'invoked-horizon-recovery': {
    owner: 'endless-horizon',
    recipient: 'actor',
    label: 'Invoked Horizon Recovery',
    description: 'Recover a share of maximum MP when crossing the boundary.',
    parameters: { percentageBasisPoints: 1000, crossingsPerOwnerTurn: 1 },
  },
  'invoked-horizon-drain': {
    owner: 'endless-horizon',
    recipient: 'actor',
    label: 'Invoked Horizon Drain',
    description: 'An enemy crossing the boundary loses a share of maximum MP.',
    parameters: { percentageBasisPoints: 1000, crossingsPerOwnerTurn: 1 },
  },
} as const

export type InvokedTagId = keyof typeof INVOKED_TAGS
export type InvokedEffect = {
  [Id in InvokedTagId]: {
    readonly type: Id
    readonly recipient: (typeof INVOKED_TAGS)[Id]['recipient'] extends 'both'
      ? 'actor' | 'primary-unit'
      : (typeof INVOKED_TAGS)[Id]['recipient']
  } & { readonly [Parameter in keyof (typeof INVOKED_TAGS)[Id]['parameters']]: number }
}[InvokedTagId]

export const INVOKED_TAG_IDS = Object.keys(INVOKED_TAGS) as InvokedTagId[]

export function isInvokedTag(type: unknown): type is InvokedTagId {
  return typeof type === 'string' && Object.hasOwn(INVOKED_TAGS, type)
}

export function isInvokedEffect(payload: { readonly type: string }): payload is InvokedEffect {
  return isInvokedTag(payload.type)
}

export function defaultInvokedEffect(
  type: InvokedTagId,
  delivery?: 'actor' | 'primary-unit',
): InvokedEffect {
  const { recipient, parameters } = INVOKED_TAGS[type]
  return {
    type,
    recipient: recipient === 'both' ? (delivery ?? 'actor') : recipient,
    ...parameters,
  } as InvokedEffect
}

const durationOwners: Partial<Record<InvokedTagId, InvokedTagId>> = {
  'invoked-mp-conversion': 'invoked-death-prevention',
  'invoked-absolute-demise': 'invoked-deathless',
  'invoked-hp-loss': 'invoked-hp-recovery-seal',
  'invoked-mp-loss': 'invoked-mp-recovery-seal',
  'invoked-cooldown-reset': 'invoked-random-technique',
  'invoked-cooldown-nullification': 'invoked-random-technique',
  'invoked-claim': 'invoked-manifest-sword',
  'invoked-sovereign-suppression': 'invoked-manifest-sword',
  'invoked-execution': 'invoked-judgement',
  'invoked-hp-multiplier': 'invoked-resize',
  'invoked-mp-multiplier': 'invoked-resize',
  'invoked-maximum-jump': 'invoked-resize',
  'invoked-multiple-origins': 'invoked-resize',
  'invoked-ignore-line-of-sight': 'invoked-resize',
  'invoked-intangible-traversal': 'invoked-boundary-traversal',
  'invoked-elevation-bypass': 'invoked-boundary-traversal',
  'invoked-ground-bypass': 'invoked-boundary-traversal',
  'invoked-horizon-recovery': 'invoked-world-division',
  'invoked-horizon-drain': 'invoked-world-inversion',
}

export function invokedEffectDuration(
  payload: InvokedEffect,
  packets: readonly InvokedEffect[],
): number {
  const durationOf = (type: InvokedTagId | undefined) => {
    const owner = packets.find((candidate) => candidate.type === type)
    return owner && 'durationTurns' in owner ? owner.durationTurns : 0
  }
  switch (payload.type) {
    case 'invoked-steady-state':
      return packets.reduce(
        (longest, other) =>
          other.type !== 'invoked-steady-state' && other.recipient === payload.recipient
            ? Math.max(longest, invokedEffectDuration(other, packets))
            : longest,
        payload.minimumDurationTurns ?? 0,
      )
    case 'invoked-ap-debt':
      return 1
    case 'invoked-hp-partition':
      return durationOf('invoked-threshold-protection') || durationOf('invoked-hp-recovery-seal')
    case 'invoked-mp-partition':
      return durationOf('invoked-threshold-protection') || durationOf('invoked-mp-recovery-seal')
    default:
      return 'durationTurns' in payload
        ? payload.durationTurns
        : durationOf(durationOwners[payload.type])
  }
}

export function validateInvokedEffect(payload: Record<string, unknown>, type: InvokedTagId) {
  for (const parameter of Object.keys(INVOKED_TAGS[type].parameters)) {
    const value = payload[parameter]
    if (parameter === 'minimumDurationTurns' && value === undefined) continue
    // Earlier captures resolve Titan Form at its original two-tile width.
    if (parameter === 'footprintWidth' && value === undefined) continue
    if (parameter === 'footprintWidth') {
      if (value !== 2 && value !== 3) throw new TypeError('Titan footprint width must be 2 or 3.')
      continue
    }
    const maximum =
      parameter === 'multiplierBasisPoints'
        ? 30000
        : parameter.endsWith('BasisPoints')
          ? 10000
          : parameter === 'chambers'
            ? 8
            : parameter === 'availableAp' && type === 'invoked-ap-refresh'
              ? 200
              : 99
    const minimum =
      parameter === 'chambers'
        ? 2
        : parameter === 'minimumDurationTurns' ||
            (parameter === 'availableAp' && type === 'invoked-ap-debt')
          ? 0
          : 1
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
