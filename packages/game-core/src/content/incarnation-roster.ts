export const INCARNATION_ROSTER = {
  timevault: {
    name: 'Timevault',
    authority: 'Action economy',
    lore: 'A sealed hourglass holds the moments left unused. Its other face counts the moments still owed.',
    ascension: ['salvaged-time', 'Salvaged Time'],
    severence: ['borrowed-time', 'Borrowed Time'],
  },
  'the-unwritten': {
    name: 'The Unwritten',
    authority: 'Discipline Skill availability',
    lore: 'Each turn reveals a different passage in a script whose ink has never dried.',
    ascension: ['living-script', 'Living Script'],
    severence: ['forbidden-script', 'Forbidden Script'],
  },
  'forsaken-boundary': {
    name: 'Forsaken Boundary',
    authority: 'Life and death',
    lore: 'At the threshold of death, magic can buy one return or hold the crossing open for a final stand.',
    ascension: ['lifestream', 'Lifestream'],
    severence: ['final-testament', 'Final Testament'],
  },
  'fourfold-soul': {
    name: 'Fourfold Soul',
    authority: 'Resource structure',
    lore: 'The soul has four chambers. Each can absorb a shock or close forever behind it.',
    ascension: ['soul-chambers', 'Soul Chambers'],
    severence: ['fractured-mortality', 'Fractured Mortality'],
  },
  'the-interstice': {
    name: 'The Interstice',
    authority: 'Action and effect composition',
    lore: 'A narrow interval separates an action from its consequences. Heaven and Earth cut that interval from either side.',
    ascension: ['interpose', 'Interpose'],
    severence: ['split-moment-heaven', 'Split Moment · Heaven'],
    alternate: ['split-moment-earth', 'Split Moment · Earth'],
  },
  'sovereign-trial': {
    name: 'Sovereign Trial',
    authority: 'Battlefield sovereignty',
    lore: 'Three blades stake a claim to the field. The fourth passes judgement in the hand that raised them.',
    ascension: ['sovereigns-blades', 'Sovereign’s Blades'],
    severence: ['executioners-blade', 'Executioner’s Blade'],
  },
  anima: {
    name: 'Anima',
    authority: 'Physical manifestation',
    lore: 'A single soul can give a body the weight of a mountain or let it slip between the edges of the field.',
    ascension: ['titan-form', 'Titan Form'],
    severence: ['hollow-form', 'Hollow Form'],
  },
  'endless-horizon': {
    name: 'Endless Horizon',
    authority: 'Battlefield interaction laws',
    lore: 'The horizon is a law of distance. Draw it across the field and decide which side of it can reach the other.',
    ascension: ['unending-world', 'Unending World'],
    severence: ['inverted-world', 'Inverted World'],
  },
} as const
export type IncarnationId = keyof typeof INCARNATION_ROSTER
export const INCARNATION_IDS = Object.keys(INCARNATION_ROSTER) as IncarnationId[]

export function isIncarnationId(value: unknown): value is IncarnationId {
  return typeof value === 'string' && Object.hasOwn(INCARNATION_ROSTER, value)
}

export const INCARNATION_ASCENSION_VARIANTS = INCARNATION_IDS.map(
  (id) => INCARNATION_ROSTER[id].ascension,
)
export const INCARNATION_SEVERENCE_VARIANTS = INCARNATION_IDS.flatMap((id) => {
  const row = INCARNATION_ROSTER[id]
  return [row.severence, ...('alternate' in row ? [row.alternate] : [])]
})
export const INCARNATION_PORTRAIT_VARIANTS = [
  ['sovereign-trial', 'Sovereign Trial'],
  ['endless-horizon', 'Endless Horizon'],
  ...INCARNATION_ASCENSION_VARIANTS,
] as const
export const INCARNATION_CUE_VARIANTS = [
  ...INCARNATION_ASCENSION_VARIANTS,
  ...INCARNATION_SEVERENCE_VARIANTS,
  ['soul-reversal', 'Soul Reversal'],
] as const

type VariantSlot = 'ascension' | 'severence' | 'severence-earth' | 'soul-reversal'
export interface AuthoredIncarnationPresentation {
  readonly name?: string
  readonly lore?: string
  readonly portrait?: string
  readonly artwork?: Readonly<Partial<Record<Exclude<VariantSlot, 'soul-reversal'>, string>>>
  readonly sounds?: Readonly<Partial<Record<VariantSlot, string>>>
}

function presentationRecord(value: unknown, keys: string[]): Record<string, unknown> {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw new TypeError('Invalid Incarnation presentation.')
  return value as Record<string, unknown>
}

export function parseAuthoredIncarnationPresentation(
  value: unknown,
  id: IncarnationId,
): AuthoredIncarnationPresentation | undefined {
  if (value === undefined) return undefined
  const row = presentationRecord(value, ['name', 'lore', 'portrait', 'artwork', 'sounds'])
  function readText(field: 'name' | 'lore', maximum: number) {
    const raw = row[field]
    if (raw === undefined) return undefined
    if (typeof raw !== 'string' || !raw.trim() || raw.trim().length > maximum)
      throw new TypeError('Invalid Incarnation name or lore.')
    return raw.trim()
  }
  function asset(raw: unknown, variants: readonly (readonly [string, string])[]) {
    if (typeof raw !== 'string' || !variants.some(([key]) => key === raw))
      throw new TypeError('Choose a registered Incarnation artwork or sound.')
    return raw
  }
  const slots = [
    'ascension',
    'severence',
    ...('alternate' in INCARNATION_ROSTER[id] ? ['severence-earth'] : []),
  ]
  const name = readText('name', 80)
  const lore = readText('lore', 800)
  const artwork =
    row.artwork === undefined
      ? undefined
      : Object.fromEntries(
          Object.entries(presentationRecord(row.artwork, slots)).map(([slot, art]) => [
            slot,
            asset(
              art,
              slot === 'ascension'
                ? INCARNATION_ASCENSION_VARIANTS
                : INCARNATION_SEVERENCE_VARIANTS,
            ),
          ]),
        )
  const sounds =
    row.sounds === undefined
      ? undefined
      : Object.fromEntries(
          Object.entries(presentationRecord(row.sounds, [...slots, 'soul-reversal'])).map(
            ([slot, sound]) => [slot, asset(sound, INCARNATION_CUE_VARIANTS)],
          ),
        )
  const presentation = {
    ...(name ? { name } : {}),
    ...(lore ? { lore } : {}),
    ...(row.portrait === undefined
      ? {}
      : { portrait: asset(row.portrait, INCARNATION_PORTRAIT_VARIANTS) }),
    ...(artwork ? { artwork } : {}),
    ...(sounds ? { sounds } : {}),
  }
  return Object.keys(presentation).length ? presentation : undefined
}

export function incarnationPresentation(
  actionId: string,
  behaviorId: string,
  authored?: AuthoredIncarnationPresentation,
) {
  const id = actionId.startsWith('incarnation.') ? actionId.slice(12) : undefined
  if (!isIncarnationId(id)) return undefined
  const identity = INCARNATION_ROSTER[id]
  const family = behaviorId.startsWith('ascension')
    ? ('ascension' as const)
    : ('severence' as const)
  if (behaviorId === 'soul-reversal')
    return {
      id: 'soul-reversal',
      name: 'Soul Reversal',
      family,
      artId: 'soul-reversal',
      soundId: authored?.sounds?.['soul-reversal'] ?? 'soul-reversal',
    }
  const [variant, name] =
    behaviorId === 'severence-earth' && 'alternate' in identity
      ? identity.alternate
      : identity[family === 'ascension' ? 'ascension' : 'severence']
  const slot = behaviorId === 'severence-earth' ? 'severence-earth' : family
  return {
    id: variant,
    name,
    family,
    artId: authored?.artwork?.[slot] ?? variant,
    soundId: authored?.sounds?.[slot] ?? variant,
  }
}
