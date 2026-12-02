import type { DisciplineMasteryStage } from '../character/discipline-atlas'
import type { FoundationAttributeId } from '../character/foundation-disciplines'
import type {
  AbilityBehavior,
  AbilityTargeting,
  RequirementNode,
} from '../combat/combat-definition'
import type { CombatTagPayload } from '../combat/combat-tag-registry'
import type { CombatElement } from '../combat/gameplay-tags'
import { currentMysticMpCost, type MatureSkillDefinition } from '../combat/mature-skills'
import type { EssenceDefinition } from '../combat/essence'
import type { ResonanceDefinitionV2 } from '../combat/resonance-v2'
import type { AuthoredDiscipline } from './authored-content'

type Team = 'self' | 'ally' | 'enemy' | 'ground'
type Recipient = 'actor' | 'primary-unit' | 'affected-units'
type Classification = AbilityBehavior['classification']
type Status = Extract<CombatTagPayload, { type: 'apply-status' }>
interface SetupEffect {
  payload: CombatTagPayload
  requires: RequirementNode
}
interface Technique {
  name: string
  description: string
  ap: number
  cooldown: number
  classification: Classification
  targeting: AbilityTargeting
  effects: readonly (CombatTagPayload | SetupEffect)[]
  family?: 'physical' | 'mystic'
  hp?: number
  groundArea?: AbilityBehavior['groundArea']
}

function aim(
  team: Team,
  range = 0,
  shape: AbilityTargeting['shape'] = { kind: 'single' },
): AbilityTargeting {
  return {
    geometryVersion: 3,
    kind: team === 'self' ? 'self' : team === 'ground' ? 'ground-tile' : 'unit',
    teamPolicy: team === 'ground' ? 'any' : team,
    friendlyFire:
      team === 'enemy' ? 'enemies-only' : team === 'ground' ? 'all-units' : 'allies-only',
    shape,
    categories: [team],
    minimumRange: team === 'self' || shape.kind !== 'single' ? 0 : 1,
    maximumRange: range,
    requiresLineOfSight: team !== 'self',
    maximumElevationDifference: team === 'self' ? null : 2,
    maximumSelections: 1,
  }
}

const self = aim('self')
const enemy = (range: number) => aim('enemy', range)
const ally = (range: number) => aim('ally', range)
const circle = (radius: number) => aim('enemy', radius, { kind: 'circle', radius })
const line = (length: number) => aim('enemy', length, { kind: 'line', length })
const field = (range: number) => aim('ground', range)
const landing = (range: number): AbilityTargeting => ({
  ...aim('ground', range),
  kind: 'empty-tile',
})

function status(statusId: string, durationTurns: number, fields: Partial<Status> = {}): Status {
  return {
    type: 'apply-status',
    recipient: 'primary-unit',
    statusId,
    stacks: 1,
    durationTurns,
    ...fields,
  }
}

function guard(percent: number, recipient: Recipient = 'actor') {
  return status('guarded', 1, { recipient, potencyBasisPoints: percent * 100 })
}

function barrier(amount: number, recipient: Recipient = 'actor'): CombatTagPayload {
  return {
    type: 'barrier-change',
    recipient,
    amount,
    basis: 'maximum-hp-percent',
    durationTurns: 1,
  }
}

function recover(
  percentage: number,
  recipient: Recipient = 'actor',
  resource: 'hp' | 'mp' = 'hp',
): CombatTagPayload {
  return {
    type: 'percentage-recovery',
    recipient,
    resource,
    percentageBasisPoints: percentage * 100,
  }
}

function remove(
  statusIds: readonly string[],
  recipient: Recipient,
  selectionKind: 'buffs' | 'debuffs' = 'debuffs',
): CombatTagPayload {
  return { type: 'remove-status', recipient, statusIds, removalMode: 'specified', selectionKind }
}

function displace(
  direction: 'push' | 'pull',
  distance = 1,
  recipient: Recipient = 'primary-unit',
): CombatTagPayload {
  return { type: 'displace', recipient, direction, distance }
}

function setup(
  statusId: string,
  payload: CombatTagPayload,
  subject: 'owner' | 'selected' = 'selected',
): SetupEffect {
  return { payload, requires: { kind: 'status-presence', subject, statusId, present: true } }
}

function hit(
  amount: number,
  family: 'physical' | 'mystic',
  recipient: Recipient,
  element?: CombatElement,
): Extract<CombatTagPayload, { type: 'damage' }> {
  return {
    type: 'damage',
    recipient,
    amount,
    defenseKind: family === 'physical' ? 'armor' : 'ward',
    ...(element ? { element } : {}),
  }
}

function attack(
  name: string,
  description: string,
  ap: number,
  cooldown: number,
  targeting: AbilityTargeting,
  family: 'physical' | 'mystic',
  power: number,
  effects: Technique['effects'] = [],
  options: { element?: CombatElement; hp?: number; armorIgnoredBasisPoints?: number } = {},
): Technique {
  const recipient = targeting.shape.kind === 'single' ? 'primary-unit' : 'affected-units'
  const damage = hit(power, family, recipient, options.element)
  return {
    name,
    description,
    ap,
    cooldown,
    targeting,
    family,
    classification: 'attack',
    effects: [
      options.armorIgnoredBasisPoints !== undefined
        ? { ...damage, type: 'pierce', armorIgnoredBasisPoints: options.armorIgnoredBasisPoints }
        : damage,
      ...effects,
    ],
    ...(options.hp ? { hp: options.hp } : {}),
  }
}

function utility(
  name: string,
  description: string,
  ap: number,
  cooldown: number,
  targeting: AbilityTargeting,
  effects: Technique['effects'],
  options: Pick<Technique, 'hp' | 'groundArea'> = {},
): Technique {
  return {
    name,
    description,
    ap,
    cooldown,
    targeting,
    effects,
    classification: 'utility',
    ...options,
  }
}

function recovery(
  name: string,
  description: string,
  ap: number,
  cooldown: number,
  targeting: AbilityTargeting,
  effects: Technique['effects'],
): Technique {
  return {
    ...utility(name, description, ap, cooldown, targeting, effects),
    classification: 'recovery',
  }
}

const step = (maximumTiles: number): CombatTagPayload => ({
  type: 'move',
  recipient: 'actor',
  maximumTiles,
})
const slow = (recipient: Recipient = 'primary-unit') =>
  status('slow', 1, { recipient, movementApAdjustment: 5 })
const haste = (recipient: Recipient = 'actor') =>
  status('haste', 1, { recipient, movementApAdjustment: 5 })
const chill = (recipient: Recipient = 'primary-unit') => status('frozen', 1, { recipient })
const wet = (recipient: Recipient = 'primary-unit') =>
  status('wet', 1, { recipient, potencyBasisPoints: 1000, initiativeReductionBasisPoints: 1000 })
const conductive = (recipient: Recipient = 'primary-unit') =>
  status('conductive', 1, { recipient, potencyBasisPoints: 1000 })
const fireCleanse = () => remove(['frozen'], 'actor')
const rangeDown = (recipient: Recipient = 'primary-unit') =>
  status('range-down', 1, { recipient, rangeTiles: 1 })
const rangeUp = (recipient: Recipient = 'actor') =>
  status('range-up', 1, { recipient, rangeTiles: 1 })
const mark = () => status('mark', 1, { potencyBasisPoints: 1000 })
const suppress = (percent: number, recipient: Recipient = 'primary-unit') =>
  status('suppress', 1, { recipient, potencyBasisPoints: percent * 100 })
const hex = (percent: number) => status('hexed', 1, { potencyBasisPoints: percent * 100 })
const reflect = (kind: 'physical' | 'mystic', percent: number) =>
  status('counter', 1, { recipient: 'actor', counter: { kind, basisPoints: percent * 100 } })
const seal = (category: Classification) => status('seal', 1, { sealedCategories: [category] })
const drain = (delta: number): CombatTagPayload => ({
  type: 'resource-change',
  recipient: 'primary-unit',
  resource: 'mp',
  basis: 'maximum-mp-percent',
  delta: -delta,
})

const mastery = (disciplineId: string): AuthoredDiscipline['unlock'] => ({
  kind: 'mastery',
  disciplineId,
  minimumStage: 3,
})
const stages: readonly DisciplineMasteryStage[] = [1, 1, 1, 1, 2, 2, 3, 3]
const attributes = ['might', 'finesse', 'vitality', 'agility', 'intellect', 'resolve'] as const
const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')

type Core = readonly [number, number, number, number, number, number]
interface DisciplineInput {
  name: string
  description: string
  family: NonNullable<AuthoredDiscipline['atlas']>['family']
  basedOn: string
  core: Core
  focus: readonly FoundationAttributeId[]
  power: readonly [
    1 | 2 | 3 | 4 | 5,
    1 | 2 | 3 | 4 | 5,
    1 | 2 | 3 | 4 | 5,
    1 | 2 | 3 | 4 | 5,
    1 | 2 | 3 | 4 | 5,
  ]
  techniques: readonly Technique[]
}

const inputs: readonly DisciplineInput[] = [
  {
    name: 'Azureblade',
    family: 'hybrid',
    basedOn: 'frostweaver',
    core: [7, 6, 5, 6, 4, 3],
    focus: ['might', 'finesse', 'agility'],
    power: [3, 3, 4, 3, 4],
    description:
      'In Frostmere, pass wardens temper steel in blue ice and watch its reflection to judge a strike. Their hooks pull intruders out of formation.',
    techniques: [
      attack(
        'Bluehook',
        'Strike at reach and pull the target one tile toward you.',
        45,
        2,
        enemy(2),
        'physical',
        8,
        [displace('pull')],
      ),
      attack(
        'Hoarfrost Edge',
        'An Ice cut that chills and holds the enemy’s current facing.',
        50,
        2,
        enemy(1),
        'physical',
        10,
        [chill()],
        { element: 'ice' },
      ),
      utility('Passwarden’s Brace', 'Brace behind a brief personal barrier.', 35, 2, self, [
        barrier(5),
      ]),
      utility('Ice Wall Traverse', 'Move to a nearby legal empty tile.', 40, 2, landing(2), [
        step(2),
      ]),
      attack(
        'Snowblind Tether',
        'Drag a Chilled target an extra tile with a short physical cut.',
        50,
        3,
        enemy(2),
        'physical',
        8,
        [setup('frozen', displace('pull', 2))],
      ),
      utility('Beacon Watch', 'Guard a nearby ally and clear Slow from them.', 40, 3, ally(3), [
        guard(12, 'primary-unit'),
        remove(['slow'], 'primary-unit'),
      ]),
      attack(
        'Cornice Shear',
        'Push a small cluster off its line with a sweeping haft strike.',
        55,
        3,
        circle(2),
        'physical',
        7,
        [displace('push', 1, 'affected-units')],
      ),
      attack(
        'Blue Glass Opening',
        'Strike at close range and leave an already Chilled enemy Vulnerable.',
        55,
        3,
        enemy(1),
        'physical',
        14,
        [setup('frozen', status('exposed', 1, { potencyBasisPoints: 1000 }))],
      ),
    ],
  },
  {
    name: 'Veilregent',
    family: 'support',
    basedOn: 'dawnshield',
    core: [3, 2, 8, 3, 7, 8],
    focus: ['vitality', 'intellect', 'resolve'],
    power: [4, 3, 3, 4, 3],
    description:
      'Umbral March vigil keepers tell of a founder who shielded a whole crossing with a bronze mirror. Their lantern rite teaches which blows to shelter, reflect or endure.',
    techniques: [
      utility(
        'Veil of the Vigil',
        'Give an ally a short barrier against incoming hits.',
        40,
        2,
        ally(3),
        [barrier(7, 'primary-unit')],
      ),
      attack(
        'Lantern Brand',
        'Apply Suppress with a low-power mystic strike.',
        50,
        2,
        enemy(3),
        'mystic',
        8,
        [suppress(12)],
      ),
      utility('Bronze Mirror', 'Reflect a small share of incoming Physical damage.', 40, 3, self, [
        reflect('physical', 15),
      ]),
      recovery(
        'Kindle the Wick',
        'Restore a nearby ally’s HP immediately or at the applicable recovery timing.',
        45,
        2,
        ally(3),
        [recover(6, 'primary-unit')],
      ),
      utility('Ash Mirror', 'Reflect a small share of incoming Mystic damage.', 40, 3, self, [
        reflect('mystic', 15),
      ]),
      utility('Mend the Litany', 'Remove Blind and Suppress from an ally.', 45, 3, ally(3), [
        remove(['blind', 'suppress'], 'primary-unit'),
      ]),
      utility('Keeper’s Stand', 'Guard yourself briefly and clear Vulnerable.', 45, 3, self, [
        guard(16),
        remove(['exposed'], 'actor'),
      ]),
      utility('Paired Lanterns', 'Guard an ally and give them a small barrier.', 50, 3, ally(3), [
        guard(12, 'primary-unit'),
        barrier(4, 'primary-unit'),
      ]),
    ],
  },
  {
    name: 'Starbinder',
    family: 'mage',
    basedOn: 'aetherist',
    core: [3, 4, 5, 4, 9, 6],
    focus: ['intellect', 'resolve'],
    power: [3, 3, 4, 4, 4],
    description:
      'Starfall Highlands observers learned to pull iron survey weights off their strings when the stars shifted. They teach that same pull to control the ground between combatants.',
    techniques: [
      utility('Iron Orbit', 'Pull an enemy one tile toward you.', 40, 2, enemy(4), [
        displace('pull'),
      ]),
      attack(
        'Falling Ballast',
        'Land a short-range mystic hit and make the next movement more costly.',
        50,
        2,
        enemy(3),
        'mystic',
        9,
        [slow()],
      ),
      utility('Ring of Weights', 'Raise a modest barrier for one turn.', 40, 3, self, [barrier(6)]),
      attack(
        'Apogee',
        'A small burst pushes nearby enemies away from you.',
        55,
        3,
        circle(2),
        'mystic',
        7,
        [displace('push', 1, 'affected-units')],
      ),
      utility(
        'Starfall Axis',
        'Pull enemies within two tiles one step toward you.',
        50,
        3,
        circle(2),
        [displace('pull', 1, 'affected-units')],
      ),
      utility(
        'Counterweight Step',
        'Step to a neighboring tile and brace against a hit.',
        45,
        3,
        landing(1),
        [step(1), guard(10)],
      ),
      attack(
        'Falling Meridian',
        'Requires a Slowed target. Hit it with a paired mystic pulse.',
        55,
        3,
        enemy(3),
        'mystic',
        10,
        [setup('slow', hit(4, 'mystic', 'primary-unit'))],
      ),
      utility(
        'Dead Star',
        'Apply a short movement root to an enemy that can be reached.',
        55,
        4,
        enemy(3),
        [status('root', 1)],
      ),
    ],
  },
  {
    name: 'Bloodsworn',
    family: 'martial',
    basedOn: 'ravager',
    core: [9, 4, 8, 4, 2, 4],
    focus: ['might', 'vitality'],
    power: [3, 2, 4, 3, 4],
    description:
      'Hollow Coast oath keepers used to enter the names of those lost at sea in an iron ledger. Their combat vows ask what vitality the living can afford to pledge.',
    techniques: [
      attack('Name in Iron', 'Deal a reliable close-range wound.', 45, 2, enemy(1), 'physical', 11),
      attack(
        'Pledge of Blood',
        'Pay 18 HP for a heavier short-range cut.',
        50,
        3,
        enemy(1),
        'physical',
        15,
        [],
        { hp: 18 },
      ),
      recovery('Red Rest', 'Recover a little HP with a deliberate pause.', 45, 3, self, [
        recover(6),
      ]),
      utility('Oathscar', 'Pay 14 HP for a turn of Guard.', 40, 3, self, [guard(18)], {
        hp: 14,
      }),
      attack(
        'Mortuary Due',
        'Hit and reduce the enemy’s next recovery.',
        50,
        2,
        enemy(2),
        'physical',
        8,
        [hex(15)],
      ),
      attack(
        'Count the Wounds',
        'Strike twice against a target under Healing Down.',
        50,
        3,
        enemy(1),
        'physical',
        10,
        [setup('hexed', hit(4, 'physical', 'primary-unit'))],
      ),
      attack(
        'Debt Called',
        'Requires Healing Down. Cut twice and push the target a tile.',
        55,
        3,
        enemy(1),
        'physical',
        10,
        [displace('push'), setup('hexed', hit(4, 'physical', 'primary-unit'))],
      ),
      attack(
        'Last Name in the Ledger',
        'At half HP or less, pay 24 HP to strike, then recover a small share of HP.',
        60,
        4,
        enemy(1),
        'physical',
        14,
        [
          {
            payload: recover(6),
            requires: {
              kind: 'resource-state',
              subject: 'owner',
              resource: 'hp',
              comparison: 'at-most',
              basisPoints: 5000,
            },
          },
        ],
        { hp: 24 },
      ),
    ],
  },
  {
    name: 'Crownless',
    family: 'hybrid',
    basedOn: 'chronist',
    core: [4, 7, 3, 6, 8, 3],
    focus: ['finesse', 'intellect'],
    power: [3, 4, 4, 3, 4],
    description:
      'Aureth Crown surveyors preserve roads missing from the civic records. They read an opponent’s choices from light, distance and where the next crossing will open.',
    techniques: [
      attack('Unmarked Mile', 'Cut through a short lane of enemies.', 50, 2, line(3), 'mystic', 8),
      utility(
        'Cross the Datum',
        'Move to an adjacent empty tile and gain one tile of reach.',
        45,
        3,
        landing(1),
        [step(1), rangeUp()],
      ),
      utility('Omitted Road', 'Mark an enemy for your own attacks.', 35, 2, enemy(4), [mark()]),
      attack(
        'Fallen Span',
        'Push one enemy a tile with a ranged pulse.',
        50,
        2,
        enemy(3),
        'mystic',
        9,
        [displace('push')],
      ),
      utility(
        'Archive Seal',
        'Seal the target’s Utility techniques for one turn.',
        55,
        4,
        enemy(3),
        [seal('utility')],
      ),
      utility('Surveyor’s Bell', 'Give a nearby ally one tile of extra reach.', 40, 3, ally(3), [
        rangeUp('primary-unit'),
      ]),
      attack(
        'King’s Bearing',
        'Strike a Marked target with two pulses.',
        55,
        3,
        enemy(4),
        'mystic',
        10,
        [setup('mark', hit(4, 'mystic', 'primary-unit'))],
      ),
      attack(
        'Unchartered Horizon',
        'Strike along a line and shrink the reach of enemies hit.',
        60,
        4,
        line(4),
        'mystic',
        8,
        [rangeDown('affected-units')],
      ),
    ],
  },
  {
    name: 'Ivoryweaver',
    family: 'mage',
    basedOn: 'aetherist',
    core: [2, 3, 5, 5, 9, 7],
    focus: ['intellect', 'resolve'],
    power: [3, 4, 5, 3, 4],
    description:
      'Traveling field scholars record six elements on ivory tablets. Each school teaches them one modest technique. Their own tradition is the choice of when to combine them.',
    techniques: [
      attack(
        'Estuary Tap',
        'Light Water damage leaves the target Drenched for a Lightning or Ice follow-up.',
        45,
        2,
        enemy(3),
        'mystic',
        6,
        [wet()],
        { element: 'water' },
      ),
      attack(
        'Crosswind',
        'Light Wind damage applies one tile of Range Down.',
        45,
        2,
        enemy(3),
        'mystic',
        6,
        [rangeDown()],
        { element: 'wind' },
      ),
      attack(
        'Shale Tap',
        'Light Earth damage and a brief 3% personal barrier.',
        45,
        2,
        enemy(2),
        'mystic',
        6,
        [barrier(3)],
        { element: 'earth' },
      ),
      attack(
        'Rillglass',
        'Requires a Drenched target. Deal light Ice damage and apply Chilled and Slow.',
        50,
        3,
        enemy(3),
        'mystic',
        7,
        [chill(), setup('wet', slow())],
        { element: 'ice' },
      ),
      attack(
        'Kindling Jet',
        'Requires a Chilled target. Deal light Fire damage, Suppress it, and clear your own Chilled.',
        50,
        2,
        enemy(2),
        'mystic',
        7,
        [fireCleanse(), setup('frozen', suppress(10))],
        { element: 'fire' },
      ),
      attack(
        'Forked Spark',
        'Light Lightning damage exploits Drenched or Conductive under the existing Storm rules.',
        55,
        3,
        enemy(3),
        'mystic',
        8,
        [conductive()],
        { element: 'storm' },
      ),
      attack(
        'Scree Break',
        'Requires Range Down. Deal light Earth damage, push a tile, and gain a brief barrier.',
        55,
        3,
        enemy(2),
        'mystic',
        7,
        [barrier(3), setup('range-down', displace('push'))],
        { element: 'earth' },
      ),
      attack(
        'Leeward Arc',
        'Requires a Conductive target. Deal light Wind damage, shorten reach, and pull one tile.',
        55,
        3,
        enemy(3),
        'mystic',
        7,
        [rangeDown(), setup('conductive', displace('pull'))],
        { element: 'wind' },
      ),
    ],
  },
  {
    name: 'Highrunner',
    family: 'martial',
    basedOn: 'farstrider',
    core: [5, 7, 4, 9, 2, 4],
    focus: ['finesse', 'agility'],
    power: [3, 4, 3, 3, 5],
    description:
      'Starfall cliff couriers learn to read a ledge with one glance. Their techniques use steps, ropes and short blades where there is little room to draw back.',
    techniques: [
      utility('Traverse', 'Move up to two tiles to a legal empty landing.', 40, 2, landing(2), [
        step(2),
      ]),
      attack('Ledge Cut', 'A fast strike at melee reach.', 45, 2, enemy(1), 'physical', 11),
      utility('Scree Step', 'Make an enemy’s next movement more costly.', 35, 2, enemy(3), [
        slow(),
      ]),
      utility('Courier’s Breath', 'Reduce your movement cost for one turn.', 35, 2, self, [
        haste(),
      ]),
      attack(
        'Pitch Hook',
        'Hit at reach and pull the target one tile.',
        50,
        3,
        enemy(2),
        'physical',
        9,
        [displace('pull')],
      ),
      utility('Second Rope', 'Grant an ally Haste and clear Root from them.', 45, 3, ally(2), [
        haste('primary-unit'),
        remove(['root'], 'primary-unit'),
      ]),
      attack(
        'Heel of the Crag',
        'Strike and separate from the target with a one-tile push.',
        55,
        3,
        enemy(1),
        'physical',
        12,
        [displace('push')],
      ),
      attack(
        'Last Ledge',
        'While Hastened, deliver a close strike and a follow-up.',
        55,
        3,
        enemy(1),
        'physical',
        12,
        [setup('haste', hit(4, 'physical', 'primary-unit'), 'owner')],
      ),
    ],
  },
  {
    name: 'Bellcaller',
    family: 'support',
    basedOn: 'lifebinder',
    core: [3, 3, 6, 4, 7, 8],
    focus: ['intellect', 'resolve'],
    power: [4, 4, 3, 3, 3],
    description:
      'Aureth Crown road crews use distinct bells for a halted caravan, a clear crossing and a rescue. Bellcallers carry those signals into fights.',
    techniques: [
      utility('March Bell', 'Reduce one ally’s movement AP cost.', 35, 2, ally(3), [
        haste('primary-unit'),
      ]),
      utility('Long Bell', 'Extend one ally’s reach by one tile.', 40, 2, ally(3), [
        rangeUp('primary-unit'),
      ]),
      recovery('Quiet Measure', 'Restore a small amount of MP to a nearby ally.', 40, 2, ally(3), [
        recover(7, 'primary-unit', 'mp'),
      ]),
      attack(
        'Iron Dissonance',
        'Deliver a modest hit that Suppresses one enemy.',
        50,
        2,
        enemy(3),
        'mystic',
        8,
        [suppress(10)],
      ),
      utility('Recall the Stride', 'Clear Slow and Range Down from an ally.', 45, 3, ally(3), [
        remove(['slow', 'range-down'], 'primary-unit'),
      ]),
      recovery(
        'Rescue Cadence',
        'Restore an ally’s HP and brace them briefly against damage.',
        50,
        3,
        ally(3),
        [recover(5, 'primary-unit'), guard(10, 'primary-unit')],
      ),
      utility(
        'Hold the Line',
        'Give one ally Haste and one tile of extra reach for their next opening.',
        50,
        3,
        ally(3),
        [haste('primary-unit'), rangeUp('primary-unit')],
      ),
      attack(
        'Silence the Bell',
        'Requires Suppress. Hit and briefly reduce the enemy’s reach.',
        55,
        3,
        enemy(3),
        'mystic',
        11,
        [setup('suppress', rangeDown())],
      ),
    ],
  },
  {
    name: 'Glassseer',
    family: 'hybrid',
    basedOn: 'shadehand',
    core: [3, 8, 4, 7, 6, 3],
    focus: ['finesse', 'agility'],
    power: [3, 4, 4, 4, 4],
    description:
      'Glasswind Desert caravan scouts use smoked glass to read mirages. They find threats through concealment and use reflected light to spoil an enemy’s view.',
    techniques: [
      utility(
        'Mirage Lens',
        'Reveal an enemy and make it selectable through concealment.',
        40,
        2,
        enemy(4),
        [{ type: 'sensory', recipient: 'primary-unit', revealedDurationOwnerTurnStarts: 1 }],
      ),
      attack(
        'Glassflash',
        'Hit and apply a modest Accuracy penalty.',
        50,
        2,
        enemy(3),
        'mystic',
        8,
        [status('blind', 1, { potencyBasisPoints: 1000 })],
      ),
      utility('Smoked Lens', 'Use a brief guard and clear Blind from yourself.', 40, 2, self, [
        guard(10),
        remove(['blind'], 'actor'),
      ]),
      attack('False Horizon', 'A long, low-power physical strike.', 45, 2, enemy(4), 'physical', 7),
      utility('Near Horizon', 'Reduce a single enemy’s reach by one tile.', 40, 3, enemy(4), [
        rangeDown(),
      ]),
      utility(
        'Dune’s Blind Side',
        'Move into an adjacent empty tile and briefly conceal yourself.',
        50,
        3,
        landing(1),
        [step(1), status('invisible', 1, { recipient: 'actor' })],
      ),
      attack('Double Reflection', 'Strike a Revealed enemy twice.', 55, 3, enemy(3), 'mystic', 11, [
        setup('revealed', hit(4, 'mystic', 'primary-unit')),
      ]),
      utility(
        'Caravan Screen',
        'Give one ally a brief barrier and clear Mark and Blind from them.',
        50,
        3,
        ally(2),
        [barrier(5, 'primary-unit'), remove(['mark', 'blind'], 'primary-unit')],
      ),
    ],
  },
  {
    name: 'Slagfang',
    family: 'martial',
    basedOn: 'vanguard',
    core: [10, 5, 7, 3, 2, 4],
    focus: ['might', 'vitality'],
    power: [4, 2, 3, 4, 3],
    description:
      'Emberreach siege smiths set obsidian wedges against iron to learn where a plate wants to split. Their hammerwork is made for breaking a defensive line.',
    techniques: [
      attack(
        'Rivet Hammer',
        'Strike a single enemy with a short hammer blow.',
        45,
        2,
        enemy(1),
        'physical',
        11,
      ),
      utility('Spallplate', 'Dispel Guard and Reflect from a nearby enemy.', 45, 3, enemy(2), [
        remove(['guarded', 'counter'], 'primary-unit', 'buffs'),
      ]),
      utility('Kilnward', 'Gain a brief barrier against close-range punishment.', 35, 2, self, [
        barrier(5),
      ]),
      attack(
        'Hammer Drive',
        'Push an enemy away from the entrance with a close hit.',
        50,
        2,
        enemy(1),
        'physical',
        9,
        [displace('push')],
      ),
      attack(
        'Obsidian Wedge',
        'Use Pierce to shatter a barrier through a close hit.',
        55,
        3,
        enemy(1),
        'physical',
        10,
        [],
        { armorIgnoredBasisPoints: 1500 },
      ),
      utility('Rivet Shear', 'Apply short Vulnerable to an enemy you can reach.', 40, 3, enemy(2), [
        status('exposed', 1, { potencyBasisPoints: 1000 }),
      ]),
      attack(
        'Open Seam',
        'Strike a Vulnerable enemy twice at close range.',
        55,
        3,
        enemy(1),
        'physical',
        13,
        [setup('exposed', hit(4, 'physical', 'primary-unit'))],
      ),
      attack(
        'Siege Arc',
        'Clear space with a compact enemy-only sweep.',
        60,
        3,
        circle(1),
        'physical',
        10,
        [displace('push', 1, 'affected-units')],
      ),
    ],
  },
  {
    name: 'Cairnbinder',
    family: 'support',
    basedOn: 'wildwarden',
    core: [4, 4, 7, 3, 6, 7],
    focus: ['vitality', 'resolve'],
    power: [3, 4, 4, 4, 3],
    description:
      'Verdant Expanse waystone keepers renew the marks left by earlier travelers. Their wards repay allies for reading a crossing and make an enemy choose another approach.',
    techniques: [
      utility('Waystone Flint', 'Give an ally a short barrier.', 40, 2, ally(3), [
        barrier(5, 'primary-unit'),
      ]),
      utility(
        'Tollstone',
        'Make movement more costly for enemies that contact the chosen tile.',
        45,
        3,
        field(3),
        [slow('affected-units')],
        {
          groundArea: {
            placementTimingVersion: 1,
            contactPolicyVersion: 1,
            durationRounds: 1,
            visualPresetId: 'sand',
            targetTeams: 'enemies',
            entryEffectIds: ['effect-1'],
          },
        },
      ),
      attack(
        'Stoneflight',
        'A short ranged mystic hit wards off a pursuer.',
        45,
        2,
        enemy(3),
        'mystic',
        9,
      ),
      recovery('Boughward', 'Restore a nearby ally’s HP.', 45, 2, ally(3), [
        recover(6, 'primary-unit'),
      ]),
      utility(
        'Pilgrim’s Mark',
        'Allies contacting the chosen tile receive brief Haste.',
        50,
        3,
        field(3),
        [haste('affected-units')],
        {
          groundArea: {
            placementTimingVersion: 1,
            contactPolicyVersion: 1,
            durationRounds: 1,
            visualPresetId: 'runes',
            targetTeams: 'allies',
            entryEffectIds: ['effect-1'],
          },
        },
      ),
      utility('Clear the Briar', 'Remove Root and Slow from a nearby ally.', 45, 3, ally(3), [
        remove(['root', 'slow'], 'primary-unit'),
      ]),
      utility(
        'Shelter Cairn',
        'Allies contacting the chosen tile receive brief Guard.',
        55,
        4,
        field(3),
        [guard(10, 'affected-units')],
        {
          groundArea: {
            placementTimingVersion: 1,
            contactPolicyVersion: 1,
            durationRounds: 1,
            visualPresetId: 'holy-light',
            targetTeams: 'allies',
            entryEffectIds: ['effect-1'],
          },
        },
      ),
      attack(
        'The Old Boundary',
        'Deter a cluster with a low-power blast and movement surcharge.',
        55,
        3,
        circle(2),
        'mystic',
        8,
        [slow('affected-units')],
      ),
    ],
  },
  {
    name: 'Saltvow',
    family: 'hybrid',
    basedOn: 'runeblade',
    core: [6, 7, 4, 5, 6, 3],
    focus: ['finesse', 'intellect'],
    power: [3, 3, 4, 4, 4],
    description:
      'Hollow Coast harbor duelists train to hold a narrow quay during a ration dispute. They use brief recovery pressure to make an opening, then commit to it.',
    techniques: [
      attack('Saltbite', 'Hit and apply short Healing Down.', 50, 2, enemy(2), 'physical', 8, [
        hex(12),
      ]),
      utility(
        'Spill the Cure',
        'Drain a small portion of the enemy’s maximum MP.',
        40,
        3,
        enemy(3),
        [drain(4)],
      ),
      utility('Brine Rinse', 'Clear Healing Down and Poison from yourself.', 35, 2, self, [
        remove(['hexed', 'poison'], 'actor'),
      ]),
      attack(
        'Cut the Mooring',
        'Strike with a compact close-range slash.',
        45,
        2,
        enemy(1),
        'physical',
        11,
      ),
      attack(
        'Double Salt',
        'Strike twice against an enemy under Healing Down.',
        55,
        3,
        enemy(2),
        'physical',
        11,
        [setup('hexed', hit(4, 'physical', 'primary-unit'))],
      ),
      recovery(
        'Ration Mark',
        'Recover a small portion of MP without changing enemy pools.',
        40,
        3,
        self,
        [recover(7, 'actor', 'mp')],
      ),
      utility(
        'Seal the Stores',
        'Seal Recovery techniques for one turn. Support Recovery remains available.',
        55,
        4,
        enemy(2),
        [seal('recovery')],
      ),
      attack(
        'Black Keel',
        'Requires Healing Down. Strike at reach and drain a small share of the enemy’s MP.',
        55,
        3,
        enemy(2),
        'physical',
        12,
        [setup('hexed', drain(4))],
      ),
    ],
  },
]

function toSkill(
  disciplineId: string,
  technique: Technique,
  minimumStage: DisciplineMasteryStage,
  kind: 'discipline' | 'essence' = 'discipline',
): MatureSkillDefinition {
  const id = `${kind === 'essence' ? 'essence.' : ''}${disciplineId}.${slug(technique.name)}`
  const costs: AbilityBehavior['costs'] = [
    { resource: 'ap', amount: technique.ap },
    ...(technique.family === 'mystic'
      ? [{ resource: 'mp' as const, amount: currentMysticMpCost(technique.ap) }]
      : []),
    ...(technique.hp ? [{ resource: 'hp' as const, amount: technique.hp }] : []),
  ]
  const prerequisites = technique.effects.flatMap((effect) =>
    'requires' in effect ? [effect.requires] : [],
  )
  const effects = technique.effects.map((effect, index) => {
    const payload = 'payload' in effect ? effect.payload : effect
    return {
      id: `effect-${index + 1}`,
      payload,
      ...(payload.type === 'reversal' ? { timing: 'controlled' as const } : {}),
    }
  })
  return {
    id,
    contentVersion: 1,
    enabled: true,
    name: technique.name,
    description: technique.description,
    nameRef: `${id}.name`,
    descriptionRef: `${id}.description`,
    sourceDisciplineId: disciplineId,
    unlockRequirement: { kind: 'discipline-mastery', minimumStage },
    apCost: technique.ap,
    target: technique.targeting,
    requirements: [],
    effects: [],
    cooldown: null,
    tags: [kind, disciplineId, technique.classification, `cockpit:${technique.classification}`],
    ai: {
      enabled: true,
      baseUtility: technique.classification === 'attack' ? 64 : 53,
      purposeTags: [technique.classification],
    },
    overrides: {},
    media: { iconKey: null, audioCueKey: null, vfxKey: null },
    authoring: { schemaVersion: 1, status: 'production', validationTags: ['discipline-expansion'] },
    ability: {
      schemaVersion: 1,
      behaviors: [
        {
          id: 'use',
          mode: 'action',
          activation: 'manual',
          classification: technique.classification,
          ...(technique.family ? { attackFamily: technique.family } : {}),
          targeting: technique.targeting,
          costs,
          cooldown: { key: id, ownerTurns: technique.cooldown },
          requirements:
            prerequisites.length > 1
              ? { kind: 'all', children: prerequisites }
              : (prerequisites[0] ?? null),
          effects,
          ...(technique.groundArea ? { groundArea: technique.groundArea } : {}),
        },
      ],
    },
  }
}

interface RelationshipPower {
  partner: string
  essence: Technique
  resonance: {
    name: string
    description: string
    trigger: NonNullable<AbilityBehavior['automaticTrigger']>
    subject: NonNullable<AbilityBehavior['automaticTarget']>['subject']
    targeting: AbilityTargeting
    requires: RequirementNode | null
    effects: readonly CombatTagPayload[]
  }
}

const has = (
  statusId: string,
  subject: 'owner' | 'affected' | 'triggering' | 'selected',
): RequirementNode => ({ kind: 'status-presence', subject, statusId, present: true })
const hpBelow = (percent: number, subject: 'owner' | 'affected' = 'owner'): RequirementNode => ({
  kind: 'resource-state',
  subject,
  resource: 'hp',
  comparison: 'less-than',
  basisPoints: percent * 100,
})
const all = (...children: RequirementNode[]): RequirementNode => ({ kind: 'all', children })
const friendly = (range: number): AbilityTargeting => ({
  ...ally(range),
  categories: ['self', 'ally'],
  minimumRange: 0,
})

const powers: Readonly<Record<string, RelationshipPower>> = {
  azureblade: {
    partner: 'frostweaver',
    essence: utility(
      'Sapphire Counter',
      'Prepare a controlled reversal against a Physical attack from the front or side. The reflected hit is capped by both combatants’ maximum HP.',
      65,
      4,
      self,
      [
        {
          type: 'reversal',
          recipient: 'actor',
          version: 1,
          family: 'physical',
          reflectionBasisPoints: 2500,
          attackerMaxHpCapBasisPoints: 500,
          defenderMaxHpCapBasisPoints: 500,
        },
      ],
    ),
    resonance: {
      name: 'Frozen Purchase',
      description:
        'Once per round, successfully displacing a Chilled enemy gives you a small Barrier.',
      trigger: 'displaced',
      subject: 'owner',
      targeting: self,
      requires: has('frozen', 'affected'),
      effects: [barrier(3)],
    },
  },
  veilregent: {
    partner: 'dawnshield',
    essence: utility(
      'The First Vigil',
      'Endure for two turns and give up damage-dealing actions. At expiry, release 25% of the HP damage stored against nearby enemies.',
      70,
      5,
      self,
      [
        {
          type: 'endure',
          recipient: 'actor',
          durationTurns: 2,
          releaseBasisPoints: 2500,
          radiusTiles: 2,
          targetTeams: 'enemies',
        },
      ],
    ),
    resonance: {
      name: 'Light Between',
      description:
        'When an ally within three tiles takes enemy damage and is under 40% HP, briefly Guard them once per round.',
      trigger: 'ally-damage-taken',
      subject: 'affected',
      targeting: ally(3),
      requires: hpBelow(40, 'affected'),
      effects: [guard(10, 'primary-unit')],
    },
  },
  starbinder: {
    partner: 'aetherist',
    essence: utility(
      'Skyfall Axis',
      'Draw enemies within two tiles toward you by one tile and Root them briefly.',
      70,
      5,
      circle(2),
      [displace('pull', 1, 'affected-units'), status('root', 1, { recipient: 'affected-units' })],
    ),
    resonance: {
      name: 'Measured Drift',
      description:
        'Once per round, your successful displacement shortens the enemy’s reach if it was already Slowed.',
      trigger: 'displaced',
      subject: 'affected',
      targeting: enemy(3),
      requires: has('slow', 'affected'),
      effects: [rangeDown()],
    },
  },
  bloodsworn: {
    partner: 'ravager',
    essence: attack(
      'The Living Ledger',
      'Pledge 35 HP for a close-range strike and briefly become Reckless. The target suffers Healing Down.',
      65,
      4,
      enemy(1),
      'physical',
      13,
      [status('reckless', 1, { recipient: 'actor', potencyBasisPoints: 1200 }), hex(18)],
      { hp: 35 },
    ),
    resonance: {
      name: 'No Debt Forgiven',
      description: 'When an enemy hit leaves you below 35% HP, become Guarded once per battle.',
      trigger: 'damage-taken',
      subject: 'owner',
      targeting: self,
      requires: hpBelow(35),
      effects: [guard(16)],
    },
  },
  crownless: {
    partner: 'chronist',
    essence: utility(
      'The King’s Missing Road',
      'Seal an enemy’s Recovery and Utility techniques for one turn, and extend your own reach by one tile.',
      70,
      5,
      enemy(3),
      [status('seal', 1, { sealedCategories: ['recovery', 'utility'] }), rangeUp()],
    ),
    resonance: {
      name: 'Borrowed Survey',
      description:
        'Once per round, an enemy ending its turn while Marked within three tiles suffers one turn of shortened reach.',
      trigger: 'enemy-turn-ended',
      subject: 'triggering',
      targeting: enemy(3),
      requires: has('mark', 'triggering'),
      effects: [rangeDown()],
    },
  },
  ivoryweaver: {
    partner: 'stormsinger',
    essence: attack(
      'The White Measure',
      'Requires active Drenched and Range Down on the same enemy. Channel a light Lightning hit and raise a 3% personal Barrier.',
      65,
      4,
      enemy(3),
      'mystic',
      9,
      [
        conductive(),
        {
          payload: barrier(3),
          requires: all(has('wet', 'selected'), has('range-down', 'selected')),
        },
      ],
      { element: 'storm' },
    ),
    resonance: {
      name: 'Grounding Thread',
      description:
        'Once per round, when your Barrier absorbs a Conductive enemy’s strike, shortly afterward its reach is reduced by one tile.',
      trigger: 'barrier-hit',
      subject: 'triggering',
      targeting: enemy(3),
      requires: has('conductive', 'triggering'),
      effects: [rangeDown()],
    },
  },
  highrunner: {
    partner: 'farstrider',
    essence: utility(
      'The Long Way Over',
      'Traverse up to three tiles and up to three elevation levels to a legal visible landing, then gain Haste.',
      60,
      4,
      { ...landing(3), maximumElevationDifference: 3 },
      [
        {
          type: 'move',
          recipient: 'actor',
          maximumTiles: 3,
          maximumElevation: 3,
          requiresLineOfSight: true,
        },
        haste(),
      ],
    ),
    resonance: {
      name: 'Cragline',
      description:
        'After acting while Hastened, gain one tile of reach when Range Up activates, once per round.',
      trigger: 'after-action',
      subject: 'owner',
      targeting: self,
      requires: has('haste', 'owner'),
      effects: [rangeUp()],
    },
  },
  bellcaller: {
    partner: 'lifebinder',
    essence: recovery(
      'The Last Rescue Bell',
      'Restore a little HP and MP to yourself or one ally, and clear Slow and Range Down.',
      65,
      4,
      friendly(3),
      [
        recover(7, 'primary-unit'),
        recover(8, 'primary-unit', 'mp'),
        remove(['slow', 'range-down'], 'primary-unit'),
      ],
    ),
    resonance: {
      name: 'The Returning Step',
      description:
        'Once per round, heal a Slowed friendly target and your call also clears Slow and prepares Haste.',
      trigger: 'healed',
      subject: 'affected',
      targeting: friendly(3),
      requires: has('slow', 'affected'),
      effects: [remove(['slow'], 'primary-unit'), haste('primary-unit')],
    },
  },
  glassseer: {
    partner: 'shadehand',
    essence: utility(
      'The Mirrored Caravan',
      'Mark a mirage tile for two rounds. Enemies contacting it are Revealed and briefly lose 12 percentage points of Accuracy.',
      65,
      4,
      field(3),
      [
        {
          type: 'sensory',
          target: 'ground',
          recipient: 'affected-units',
          revealedDurationOwnerTurnStarts: 1,
        },
        status('blind', 1, { recipient: 'affected-units', potencyBasisPoints: 1200 }),
      ],
      {
        groundArea: {
          placementTimingVersion: 1,
          contactPolicyVersion: 1,
          durationRounds: 2,
          visualPresetId: 'crystals',
          targetTeams: 'enemies',
          entryEffectIds: ['effect-1', 'effect-2'],
        },
      },
    ),
    resonance: {
      name: 'Afterimage',
      description:
        'Once per round, a Revealed enemy ending its turn within three tiles receives a brief Accuracy penalty.',
      trigger: 'enemy-turn-ended',
      subject: 'triggering',
      targeting: enemy(3),
      requires: has('revealed', 'triggering'),
      effects: [status('blind', 1, { potencyBasisPoints: 800 })],
    },
  },
  slagfang: {
    partner: 'vanguard',
    essence: attack(
      'Rampart Wedge',
      'Drive Pierce along a short line to shatter enemy Barriers and ignore part of Physical Defense.',
      70,
      4,
      line(2),
      'physical',
      10,
      [],
      { armorIgnoredBasisPoints: 1800 },
    ),
    resonance: {
      name: 'Return the Hammer',
      description:
        'Once per round, an already Vulnerable enemy striking your Barrier within two tiles suffers Suppress.',
      trigger: 'barrier-hit',
      subject: 'triggering',
      targeting: enemy(2),
      requires: has('exposed', 'triggering'),
      effects: [suppress(12)],
    },
  },
  cairnbinder: {
    partner: 'wildwarden',
    essence: utility(
      'Pilgrim’s Crossing',
      'Mark one tile for two rounds. Allies contacting it receive a short Barrier and Haste.',
      65,
      4,
      field(3),
      [barrier(5, 'affected-units'), haste('affected-units')],
      {
        groundArea: {
          placementTimingVersion: 1,
          contactPolicyVersion: 1,
          durationRounds: 2,
          visualPresetId: 'vines',
          targetTeams: 'allies',
          entryEffectIds: ['effect-1', 'effect-2'],
        },
      },
    ),
    resonance: {
      name: 'Shelter the Straggler',
      description:
        'Once per round, when a Slowed ally within three tiles takes damage, clear Slowed and leave a small Barrier.',
      trigger: 'ally-damage-taken',
      subject: 'affected',
      targeting: ally(3),
      requires: has('slow', 'affected'),
      effects: [remove(['slow'], 'primary-unit'), barrier(3, 'primary-unit')],
    },
  },
  saltvow: {
    partner: 'runeblade',
    essence: utility(
      'The Locked Harbour',
      'Drain 7% of an enemy’s maximum MP and apply Healing Down and a one-turn Recovery Seal.',
      70,
      5,
      enemy(2),
      [drain(7), hex(18), seal('recovery')],
    ),
    resonance: {
      name: 'Seize the Tithe',
      description:
        'Once per round, landing damage on an enemy under Healing Down restores 4% of your maximum MP.',
      trigger: 'damage-dealt',
      subject: 'owner',
      targeting: self,
      requires: has('hexed', 'affected'),
      effects: [recover(4, 'actor', 'mp')],
    },
  },
}

function makeResonance(disciplineId: string, power: RelationshipPower): ResonanceDefinitionV2 {
  const { resonance, partner } = power
  const pair = [disciplineId, partner].sort() as [string, string]
  const id = `resonance.${pair.join('.')}.${slug(resonance.name)}`
  return {
    id,
    contentVersion: 1,
    enabled: true,
    name: resonance.name,
    description: resonance.description,
    disciplinePair: pair,
    // The modular Ability is authoritative. The retained V2 envelope carries no legacy effects.
    trigger: {
      kind: 'skill-trigger-v2',
      mode: 'immediate',
      setup: null,
      trigger: { sourceDisciplineId: disciplineId, requiredTags: [] },
      resultEffects: [],
      aiSetupUtilityBonus: 0,
      aiTriggerUtilityBonus: 0,
    },
    media: { iconKey: null, audioCueKey: null, vfxKey: null },
    authoring: { schemaVersion: 2, status: 'production', validationTags: ['discipline-expansion'] },
    ability: {
      schemaVersion: 1,
      behaviors: [
        {
          id: 'respond',
          activation: 'automatic',
          mode: 'action',
          classification: 'utility',
          costs: [],
          cooldown: null,
          requirements: resonance.requires,
          requirementMode: 'simple',
          automaticTrigger: resonance.trigger,
          automaticTarget: { subject: resonance.subject },
          activationLimits: [disciplineId === 'bloodsworn' ? 'once-per-battle' : 'once-per-round'],
          targeting: resonance.targeting,
          effects: resonance.effects.map((payload, index) => ({
            id: `effect-${index + 1}`,
            payload,
          })),
        },
      ],
    },
  }
}

export const DISCIPLINE_EXPANSION: readonly {
  discipline: AuthoredDiscipline
  skills: readonly MatureSkillDefinition[]
  essence: EssenceDefinition
  resonance: ResonanceDefinitionV2
}[] = inputs.map((input, index) => {
  const id = slug(input.name)
  const skills = input.techniques.map((technique, skillIndex) =>
    toSkill(id, technique, stages[skillIndex]!),
  )
  const power = powers[id]!
  const essenceSkill = toSkill(id, power.essence, 1, 'essence')
  const essence: EssenceDefinition = {
    essenceId: essenceSkill.id,
    contentVersion: 1,
    enabled: true,
    sourceDisciplineId: id,
    name: power.essence.name,
    description: power.essence.description,
    skill: essenceSkill,
    authoring: { schemaVersion: 1, status: 'production', validationTags: ['discipline-expansion'] },
  }
  const resonance = makeResonance(id, power)
  const [reliability, flexibility, setup, ruleAccess, execution] = input.power
  const discipline: AuthoredDiscipline = {
    schemaVersion: 1,
    id,
    contentVersion: 1,
    name: input.name,
    description: input.description,
    sortOrder: 100 + index,
    enabled: true,
    enabledForPrimary: true,
    enabledForSecondary: true,
    media: {},
    core: Object.fromEntries(
      attributes.map((key, attributeIndex) => [key, input.core[attributeIndex]]),
    ) as AuthoredDiscipline['core'],
    focus: input.focus,
    linkedSkills: skills.map((skill) => skill.id),
    unlock: mastery(input.basedOn),
    skillStages: skills.map((skill, skillIndex) => ({
      skillId: skill.id,
      minimumStage: stages[skillIndex]!,
    })),
    atlas: {
      band: 'first-journey',
      disclosure: 'open',
      family: input.family,
      power: { reliability, flexibility, setup, ruleAccess, execution },
    },
    essenceId: essence.essenceId,
    resonanceSelections: [{ withDisciplineId: power.partner, resonanceId: resonance.id }],
  }
  return { discipline, skills, essence, resonance }
})
