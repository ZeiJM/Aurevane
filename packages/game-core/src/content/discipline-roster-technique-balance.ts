import { validateMatureSkillDefinition, type MatureSkillDefinition } from '../combat/mature-skills'
import type { CombatTagPayload } from '../combat/combat-tag-registry'

const CRIPPLING_CUT = 'shadehand.crippling-cut'
const cutReach = {
  type: 'apply-status',
  statusId: 'range-down',
  stacks: 1,
  recipient: 'primary-unit',
  durationTurns: 1,
  rangeTiles: 1,
} as const satisfies CombatTagPayload

type Budget = 'ap' | 'mp' | 'hp' | 'cooldown'
type Adjustment = readonly [
  version: number,
  budget: Budget,
  before: number,
  after: number,
  reason: string,
]

export const DISCIPLINE_TECHNIQUE_ADJUSTMENTS = {
  'aetherist.ward-pierce': [
    7,
    'mp',
    5,
    4,
    'Narrower and lower base damage than Arc Bolt. Keep a modest MP premium for dispelling.',
  ],
  'azureblade.arctic-draw': [
    1,
    'ap',
    50,
    45,
    'Give the no-damage parry setup more room in a turn while retaining its four-turn cooldown.',
  ],
  'bastion.steady-footing': [
    7,
    'mp',
    3,
    2,
    'Make the short self-only answer to displacement pressure easier to fund than a full recovery.',
  ],
  'chronist.time-lock': [
    6,
    'mp',
    6,
    5,
    'Keep the single-target lock a full 50 AP commitment and ease its cost relative to other utility.',
  ],
  'cinderweaver.blistering-heat': [
    9,
    'hp',
    20,
    15,
    'Keep a nonlethal ritual payment on top of substantial AP and MP, with a lower HP entry threshold.',
  ],
  'crownless.firmament-mirror': [
    1,
    'ap',
    50,
    45,
    'Raise access to a one-turn counter with a situational cleanse and unchanged cooldown.',
  ],
  'dawnshield.consecrated-light': [
    8,
    'ap',
    50,
    40,
    'Give the 6% immediate heal a lower AP price than 8% Sacred Guard plus mitigation.',
  ],
  'edgedancer.severing-cut': [
    8,
    'ap',
    50,
    45,
    'Price the low immediate damage and short line for an attrition action. Keep its three-turn cooldown.',
  ],
  'farstrider.fieldcraft': [
    7,
    'cooldown',
    4,
    3,
    'Let the small heal and retreat answer close pursuit more often than once every four turns.',
  ],
  'faultsmith.seam-ward': [
    1,
    'ap',
    45,
    35,
    'Trade the ally-targeted single-turn Barrier against the stronger self-only Bedrock Stance.',
  ],
  'frostweaver.chilling-mist': [
    9,
    'mp',
    0,
    4,
    'Price a persistent Slow and Chilled footprint in the same resource as the rest of the cold control kit.',
  ],
  'highrunner.traverse': [
    1,
    'ap',
    40,
    35,
    'Leave more AP after using the dedicated mobility tool. Keep legal destination and its limited reach.',
  ],
  'hourblade.broken-mirror': [
    1,
    'cooldown',
    4,
    3,
    'Keep the 55 AP price for a Pierce with only one turn to capitalize on reflection.',
  ],
  'ironfist.focus-breath': [
    8,
    'ap',
    45,
    40,
    'Below 70% HP, leave more AP to use the recovery window. Keep the threshold and cooldown.',
  ],
  'ivoryweaver.earthburst': [
    1,
    'ap',
    55,
    50,
    'The Range Down setup already takes a Technique. Reduce the follow-up cost while keeping its three-tile sequence limits.',
  ],
  'lifebinder.renew': [
    7,
    'cooldown',
    4,
    3,
    'Allow the slow heal to come back when its three planned ticks finish. Keep its upfront AP and MP.',
  ],
  'mirrorwrit.folded-parchment': [
    1,
    'ap',
    40,
    35,
    'Match the small self-shield and specified cleanse to the reactive utility budget.',
  ],
  'ravager.blood-siphon': [
    7,
    'mp',
    4,
    3,
    'Reduce the MP surcharge on close-range sustain and preserve Gash versus Open Wound’s immediate-AP tradeoff.',
  ],
  'runeblade.sigil-brand': [
    7,
    'mp',
    5,
    4,
    'Keep a two-turn anti-heal and low immediate damage a useful alternate opener to Arc Edge.',
  ],
  'sablevein.reapers-due': [
    1,
    'cooldown',
    4,
    3,
    'The small ranged sustain packet can share the three-turn cadence of this kit’s other paid attacks.',
  ],
  'saltvow.seal-the-stores': [
    1,
    'ap',
    55,
    50,
    'Make the short-range recovery seal easier to time into a healing window. Keep one-turn duration and four-turn cooldown.',
  ],
  [CRIPPLING_CUT]: [
    6,
    'ap',
    45,
    40,
    'Give the skirmisher a way to constrain ranged retaliation, alongside Feint’s longer vulnerability for damage setups.',
  ],
  'skyknife.kite-rise': [
    1,
    'ap',
    45,
    40,
    'Leave an extra movement margin after the self-only Airborne and Haste setup.',
  ],
  'slagfang.rivet-shear': [
    1,
    'ap',
    40,
    35,
    'Make the close, damage-free vulnerability setup cheaper than a direct hammer strike.',
  ],
  'starbinder.astral-intent': [
    1,
    'hp',
    14,
    10,
    'Keep a nonlethal HP cost on the pressure setup; its first damage packet is smaller than Astral Rift.',
  ],
  'stormsinger.static-burst': [
    10,
    'mp',
    7,
    6,
    'Bring a low-damage multihit setup closer to Lightning Line’s cost while keeping its larger AP commitment.',
  ],
  'tidecaller.springwater': [
    7,
    'cooldown',
    4,
    3,
    'Give the three-tick treatment the cadence of other slow heals. Keep its 45 AP and 5 MP.',
  ],
  'vanguard.guard-break': [
    6,
    'cooldown',
    3,
    2,
    'Give the close, paid anti-Guard answer the cadence of the other single-target Vanguard strikes.',
  ],
  'wildwarden.venom-shot': [
    9,
    'mp',
    0,
    4,
    'Price the persistent four-turn Poison option separately from immediate pressure.',
  ],
} as const satisfies Record<string, Adjustment>

export interface CurrentRosterTechnique {
  readonly definition: MatureSkillDefinition
  readonly revision: number
  readonly hasDraft: boolean
}

export function prepareRosterTechniqueBalance(rows: readonly CurrentRosterTechnique[]) {
  const current = new Map(rows.map((row) => [row.definition.id, row]))
  const entries = Object.entries(DISCIPLINE_TECHNIQUE_ADJUSTMENTS)
  if (current.size !== entries.length || rows.length !== entries.length)
    throw new Error('The review requires one exact current Technique for each adjustment.')
  return entries.map(([id, [version, budget, before, after, reason]]) => {
    const row = current.get(id)
    const skill = row?.definition
    const ability = skill?.ability
    const behavior = ability?.behaviors[0]
    const actual =
      budget === 'cooldown'
        ? behavior?.cooldown?.ownerTurns
        : behavior?.costs.find(({ resource }) => resource === budget)?.amount
    if (
      !row ||
      row.hasDraft ||
      row.revision < 1 ||
      !skill ||
      !skill.enabled ||
      skill.contentVersion !== version ||
      skill.sourceDisciplineId !== id.split('.')[0] ||
      !ability ||
      ability.behaviors.length !== 1 ||
      !behavior ||
      behavior.activation !== 'manual' ||
      behavior.mode !== 'action' ||
      actual !== before
    )
      throw new Error(`Technique changed. Review ${id} before preparing its adjustment.`)

    let definition: MatureSkillDefinition = {
      ...skill,
      contentVersion: version + 1,
      ...(budget === 'ap' && skill.apCost === before ? { apCost: after } : {}),
      ...(budget === 'mp' && skill.mpCost === before ? { mpCost: after } : {}),
      ...(budget === 'hp' && skill.hpCost === before ? { hpCost: after } : {}),
      ...(budget === 'cooldown' && skill.cooldown?.ownerTurns === before
        ? { cooldown: { ...skill.cooldown, ownerTurns: after } }
        : {}),
      ability: {
        ...ability,
        behaviors: [
          budget === 'cooldown'
            ? { ...behavior, cooldown: { ...behavior.cooldown!, ownerTurns: after } }
            : {
                ...behavior,
                costs: behavior.costs.map((cost) =>
                  cost.resource === budget ? { ...cost, amount: after } : cost,
                ),
              },
        ],
      },
    }
    if (id === CRIPPLING_CUT) {
      const [hit, status] = behavior.effects
      const editedAbility = definition.ability!
      if (
        behavior.effects.length !== 2 ||
        hit?.payload.type !== 'damage' ||
        status?.payload.type !== 'apply-status' ||
        status.payload.statusId !== 'slow' ||
        !skill.tags.includes('expose') ||
        skill.tags.includes('control')
      )
        throw new Error(`Technique changed. Review ${id} before preparing its tag adjustment.`)
      definition = {
        ...definition,
        description:
          'Deal physical damage and reduce the enemy’s Skill range by one tile for one turn.',
        tags: skill.tags.map((tag) => (tag === 'expose' ? 'control' : tag)),
        effects: [hit.payload, cutReach],
        ability: {
          ...editedAbility,
          behaviors: [
            {
              ...editedAbility.behaviors[0]!,
              effects: [hit, { ...status, payload: cutReach }],
            },
          ],
        },
      }
    }
    const issues = validateMatureSkillDefinition(definition)
    if (issues.length) throw new Error(`${id}: ${issues.join(', ')}`)
    return {
      contentKey: id,
      contentKind: 'skill' as const,
      definition,
      baseVersion: version,
      expectedRevision: row.revision,
      reason,
    }
  })
}
