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

export function incarnationPresentation(actionId: string, behaviorId: string) {
  const id = actionId.startsWith('incarnation.') ? actionId.slice(12) : undefined
  if (!isIncarnationId(id)) return undefined
  const identity = INCARNATION_ROSTER[id]
  if (behaviorId === 'soul-reversal')
    return { id: 'soul-reversal', name: 'Soul Reversal', family: 'severence' as const }
  const family = behaviorId.startsWith('ascension')
    ? ('ascension' as const)
    : ('severance' as const)
  const [variant, name] =
    behaviorId === 'severence-earth' && 'alternate' in identity
      ? identity.alternate
      : identity[family === 'ascension' ? 'ascension' : 'severence']
  return { id: variant, name, family }
}
