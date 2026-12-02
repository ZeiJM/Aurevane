import type { RuntimeItemDefinition } from './items'

export const STARLESS_AP_COMMAND = 'starless-crown.command'

export const STARLESS_CROWN_LORE =
  'Before her fall, Aurevane perceived all moments as one. Past, present, future, and every possibility beyond them existed within her divine gaze. When her corrupted form was violated, eight fragments of that sight were stolen. Each fragment became a forbidden eye, granting its bearer dominion over one broken law of creation. Together, they became known as THE STARLESS CROWN.'

export const STARLESS_CROWN = {
  vorathiel: {
    name: 'Vorathiel',
    title: 'The Devouring Aeon',
    color: 'Crimson',
    technique: 'Technique Echo',
    cost: 50,
    target: 'enemy',
    description:
      'Take the last eligible Skill an enemy used. Cast it once at half cost and potency with its original durations. The echo occupies this command until cast and cannot be cleared.',
  },
  ythara: {
    name: 'Ythara',
    title: 'The Unborn Reflection',
    color: 'Azure',
    technique: 'Phantom Body',
    cost: 50,
    target: 'tile',
    description:
      'Summon a replica of yourself with your Skills on an adjacent empty tile. Both bodies have half their combat stats for 99 turns, with HP and MP unaffected. The debuff cannot be cleansed or copied.',
  },
  morvaelis: {
    name: 'Morvaelis',
    title: 'The Twin Cataclysm',
    color: 'Emerald',
    technique: 'Soul Binding',
    cost: 50,
    target: 'pair',
    description:
      'Bind two living combatants. They share damage equally until both have ended a turn or the link expires at the second round boundary. The link cannot be removed or copied.',
  },
  xaeroth: {
    name: 'Xaeroth',
    title: 'The Severed Horizon',
    color: 'Violet',
    technique: 'Heavenly Exchange',
    cost: 50,
    target: 'any',
    description:
      'Exchange positions with another combatant anywhere on the battlefield, bypassing intervening terrain.',
  },
  azhrael: {
    name: 'Azhrael',
    title: 'The Silenced Epoch',
    color: 'Gold',
    technique: 'Celestial Seal',
    cost: 50,
    target: 'enemy',
    description:
      'Add one turn to the enemy’s current and newly started Skill cooldowns for four of their turns. The debuff cannot be cleansed.',
  },
  vaelthos: {
    name: 'Vaelthos',
    title: 'The Borrowed Apocalypse',
    color: 'Silver',
    technique: 'Time Debt',
    cost: 50,
    target: 'enemy',
    description:
      'For four of the enemy’s turns, their instant and normal Skill effects use Delayed timing. The debuff cannot be cleansed.',
  },
  serakiel: {
    name: 'Serakiel',
    title: 'The Inverted Omen',
    color: 'Rose',
    technique: 'Karmic Reversal',
    cost: 50,
    target: 'ally',
    description:
      'Protect an ally for two of their turns. The next eligible hostile status is reflected once to its caster. The protection cannot be dispelled.',
  },
  nytharoth: {
    name: 'Nytharoth',
    title: 'The Unwritten Abyss',
    color: 'Obsidian',
    technique: 'Void Fracture',
    cost: 50,
    target: 'tile',
    description:
      'Fracture an unoccupied battlefield tile for three rounds. Movement and attacks that require line of sight cannot pass through it.',
  },
} as const

/** Crown clocks are read-only battle effects, outside ordinary Cleanse, Dispel and Copy. */
const starlessStatusDetails = {
  'celestial-seal': {
    label: 'Celestial Seal',
    kind: 'Debuff',
    identifier: 'CEL',
    description: STARLESS_CROWN.azhrael.description,
  },
  'time-debt': {
    label: 'Time Debt',
    kind: 'Debuff',
    identifier: 'TDB',
    description: STARLESS_CROWN.vaelthos.description,
  },
  'karmic-reversal': {
    label: 'Karmic Reversal',
    kind: 'Buff',
    identifier: 'KAR',
    description: STARLESS_CROWN.serakiel.description,
  },
  'phantom-body': {
    label: 'Phantom Body',
    kind: 'Debuff',
    identifier: 'PHB',
    description:
      'Combat stats are halved. HP and MP are unaffected. This effect cannot be cleansed or copied.',
  },
  'soul-binding': {
    label: 'Soul Binding',
    kind: 'Effect',
    identifier: 'SLB',
    description: STARLESS_CROWN.morvaelis.description,
  },
  anticipation: {
    label: 'Anticipation',
    kind: 'Buff',
    identifier: 'ANT',
    description:
      'Basic Attacks and weapon strikes targeting this combatant miss. This effect cannot be dispelled or copied.',
  },
} as const

export function starlessStatusPresentation(id: string, version: number = 1) {
  return version === 1 && Object.hasOwn(starlessStatusDetails, id)
    ? starlessStatusDetails[id as keyof typeof starlessStatusDetails]
    : undefined
}

export type StarlessEyeId = keyof typeof STARLESS_CROWN
export const STARLESS_EYE_IDS = Object.keys(STARLESS_CROWN) as StarlessEyeId[]
const itemPrefix = 'starless-eye-'

export function starlessEyeId(itemId: string): StarlessEyeId | null {
  const eye = itemId.startsWith(itemPrefix) ? itemId.slice(itemPrefix.length) : ''
  return Object.hasOwn(STARLESS_CROWN, eye) ? (eye as StarlessEyeId) : null
}

const starlessRelicNames: Record<StarlessEyeId, string> = {
  azhrael: 'Azhrael’s Hushed Seal',
  morvaelis: 'Morvaelis’s Soul Knot',
  nytharoth: 'Nytharoth’s Abyssal Shard',
  serakiel: 'Serakiel’s Omen Mirror',
  vaelthos: 'Vaelthos’s Borrowed Hourglass',
  vorathiel: 'Vorathiel’s Echo Fang',
  xaeroth: 'Xaeroth’s Horizon Prism',
  ythara: 'Ythara’s Unborn Mirror',
}

export function starlessEyeItems(contentVersion: 1 | 2 | 3 = 3): RuntimeItemDefinition[] {
  return STARLESS_EYE_IDS.map((id, sortOrder) => {
    const eye = STARLESS_CROWN[id]
    const itemId = itemPrefix + id
    const technique = `${eye.technique} · ${eye.cost} AP. ${eye.description}`
    return {
      schemaVersion: 2,
      id: itemId,
      contentVersion,
      name: contentVersion === 1 ? eye.name : starlessRelicNames[id],
      description:
        contentVersion === 1
          ? `${eye.title}. ${technique} Equipping this Eye replaces Inspect.`
          : `Grants the Eye of ${eye.name}, ${eye.title}. ${technique} Equipping this relic replaces Inspect.`,
      enabled: true,
      sortOrder: 500 + sortOrder,
      media: { artworkId: `item.${itemId}.art.v${contentVersion === 3 ? 2 : 1}` },
      inventoryCategory: 'gear',
      // The published relic uses the existing one-hand Off Hand item contract.
      itemClass: contentVersion === 3 ? 'hand-armor' : 'eye',
      tier: 'S',
      qualityPoints: 15,
      equipment: { slot: contentVersion === 3 ? 'hand' : 'eye', hands: 1 },
      maximumStack: 1,
      requirements: null,
      ability: null,
      battleUses: null,
      consumeOnUse: false,
      tags: ['starless-crown'],
    }
  })
}

export const SCOUT_INSPECT = {
  name: 'Inspect',
  cost: 30,
  description:
    'Reveal a visible enemy’s loadout, techniques and items after two rounds. Appraisal adds 1 percentage point to your chance to Pilfer their secret loot at Delayed timing. Anticipation makes Basic Attacks and weapon strikes miss for two rounds at Normal timing.',
} as const
