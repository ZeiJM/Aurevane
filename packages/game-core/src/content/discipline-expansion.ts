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
const suppress = (percent: number, recipient: Recipient = 'primary-unit') =>
  status('suppress', 1, { recipient, potencyBasisPoints: percent * 100 })
const hex = (percent: number) => status('hexed', 1, { potencyBasisPoints: percent * 100 })
const reflect = (kind: 'physical' | 'mystic' | 'full', percent: number) =>
  status('counter', 1, { recipient: 'actor', counter: { kind, basisPoints: percent * 100 } })
const seal = (category: Classification) => status('seal', 1, { sealedCategories: [category] })
const drain = (delta: number): CombatTagPayload => ({
  type: 'resource-change',
  recipient: 'primary-unit',
  resource: 'mp',
  basis: 'maximum-mp-percent',
  delta: -delta,
})

const vulnerable = (percent: number, recipient: Recipient = 'primary-unit') =>
  status('exposed', 1, { recipient, potencyBasisPoints: percent * 100 })
const inspired = (percent: number, element?: 'fire') =>
  status('inspired', 1, {
    recipient: 'actor',
    potencyBasisPoints: percent * 100,
    ...(element ? { damageTypes: [element] } : {}),
  })
const absorb = () => status('absorb-hp', 1, { recipient: 'actor' })
const airborne = () => status('airborne', 1, { recipient: 'actor' })
const wound = (percent: number, recipient: Recipient = 'primary-unit'): CombatTagPayload => ({
  type: 'bleed',
  recipient,
  ticks: 2,
  durationTurns: 2,
  damageProfile: { kind: 'attack-percentage', basisPoints: percent * 100 },
})
const burnFromHit = (percent: number): CombatTagPayload => ({
  type: 'burn',
  recipient: 'primary-unit',
  durationTurns: 2,
  damageProfile: {
    kind: 'attack-percentage',
    basisPoints: percent * 100,
    decayBasisPointsPerTick: 300,
  },
})
const unitDonor = (range: number): AbilityTargeting => ({
  ...enemy(range),
  teamPolicy: 'any',
  friendlyFire: 'all-units',
  categories: ['ally', 'enemy'],
})
const copyBuffs = (statusIds: readonly string[]): CombatTagPayload => ({
  type: 'copy-statuses',
  recipient: 'primary-unit',
  mode: 'amplify',
  statusIds,
  durationPolicyVersion: 1,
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
    power: [3, 4, 4, 3, 4],
    description:
      'Frostmere pass wardens read the reflection of blue ice along a blade to judge reach. Their sapphire steel catches a foe, turns their footing, and opens a close strike.',
    techniques: [
      utility(
        'Sapphire Edict',
        'Pull one tile, make the enemy Vulnerable, and briefly Guard yourself.',
        45,
        3,
        enemy(4),
        [displace('pull'), vulnerable(10), guard(10)],
      ),
      utility(
        'Perfect Flake',
        'Step to a legal nearby landing with short Guard and Damage Up.',
        45,
        3,
        landing(3),
        [step(3), guard(10), inspired(8)],
      ),
      attack(
        'Icebound Guard',
        'Sweep nearby enemies with Ice and Suppress. Raise a small personal Barrier.',
        55,
        3,
        circle(2),
        'physical',
        8,
        [chill('affected-units'), suppress(10, 'affected-units'), barrier(4)],
        { element: 'ice' },
      ),
      attack(
        'Rime Shackles',
        'Strike with Ice and apply a brief Root.',
        55,
        4,
        enemy(3),
        'physical',
        9,
        [chill(), status('root', 1)],
        { element: 'ice' },
      ),
      attack(
        'Glacier Volley',
        'Strike with Ice, remove Guard from the enemy, and briefly raise your damage.',
        55,
        3,
        enemy(3),
        'physical',
        9,
        [chill(), remove(['guarded'], 'primary-unit', 'buffs'), inspired(8)],
        { element: 'ice' },
      ),
      attack(
        'Crimson Rime',
        'Strike in a close Ice circle and leave a short Bleed. Gain brief Damage Up.',
        55,
        3,
        circle(1),
        'physical',
        8,
        [chill('affected-units'), wound(12, 'affected-units'), inspired(8)],
        { element: 'ice' },
      ),
      attack(
        'Resonant Edge',
        'Strike with Ice at reach and make the target briefly Vulnerable.',
        55,
        3,
        enemy(2),
        'physical',
        11,
        [chill(), vulnerable(10)],
        { element: 'ice' },
      ),
      utility(
        'Arctic Draw',
        'Make one enemy Vulnerable while restoring 4% HP and briefly raising your damage.',
        50,
        4,
        enemy(4),
        [vulnerable(10), recover(4), inspired(8)],
      ),
    ],
  },
  {
    name: 'Crownless',
    family: 'hybrid',
    basedOn: 'dawnshield',
    core: [4, 2, 6, 3, 8, 8],
    focus: ['vitality', 'intellect', 'resolve'],
    power: [4, 4, 3, 4, 3],
    description:
      'Umbral March vigil keepers tell of an unnamed founder who guarded a crossing with starlight. They protect themselves in battle with celestial veils, seals and reflected force.',
    techniques: [
      utility(
        'Starlit Veil',
        'Briefly Guard yourself and raise your outgoing damage.',
        40,
        2,
        self,
        [guard(12), inspired(10)],
      ),
      attack(
        'Soul Rift',
        'Strike a single enemy and draw a short-lived personal Barrier.',
        50,
        2,
        enemy(3),
        'mystic',
        10,
        [barrier(5)],
      ),
      utility(
        'Firmament Mirror',
        'Remove Suppress from yourself and reflect part of Physical and Mystic damage briefly.',
        50,
        4,
        self,
        [remove(['suppress'], 'actor'), reflect('full', 12)],
      ),
      attack(
        'Seal of the Firmament',
        'Strike, briefly block the target’s Utility techniques, and raise your damage.',
        60,
        4,
        enemy(3),
        'mystic',
        7,
        [seal('utility'), inspired(8)],
      ),
      attack(
        'Sovereign’s Wrath',
        'Pierce through nearby enemy Barriers while briefly guarding yourself.',
        60,
        4,
        circle(2),
        'mystic',
        9,
        [guard(10)],
        { armorIgnoredBasisPoints: 1200 },
      ),
      attack(
        'Falling Stardust',
        'Leave a short Burn and Vulnerable on the target while gaining Damage Up.',
        55,
        3,
        enemy(3),
        'mystic',
        7,
        [burnFromHit(13), vulnerable(8), inspired(8)],
      ),
      utility(
        'Crownward',
        'Give an ally a small Barrier and clear Blind and Range Down.',
        45,
        3,
        ally(3),
        [barrier(4, 'primary-unit'), remove(['blind', 'range-down'], 'primary-unit')],
      ),
      recovery(
        'Founder’s Gift',
        'Restore a nearby ally’s HP and briefly Guard them.',
        50,
        3,
        ally(3),
        [recover(6, 'primary-unit'), guard(10, 'primary-unit')],
      ),
    ],
  },
  {
    name: 'Starbinder',
    family: 'mage',
    basedOn: 'aetherist',
    core: [3, 4, 5, 4, 9, 6],
    focus: ['intellect', 'resolve'],
    power: [3, 4, 4, 4, 4],
    description:
      'When the stars shifted, Starfall observers saw their survey weights draw together. Starbinders use that force to trap a foe at the right distance, then endure the return blow.',
    techniques: [
      attack(
        'Astral Rift',
        'Strike a foe and briefly raise your outgoing damage.',
        45,
        2,
        enemy(3),
        'mystic',
        10,
        [inspired(9)],
      ),
      attack(
        'Astral Intent',
        'Commit 14 HP to a light hit that leaves a short Burn. Gain brief Damage Up.',
        50,
        3,
        enemy(3),
        'mystic',
        8,
        [burnFromHit(15), inspired(10)],
        { hp: 14 },
      ),
      attack(
        'Astral Gravity',
        'Deal mystic damage and Root the target briefly.',
        55,
        4,
        enemy(3),
        'mystic',
        10,
        [status('root', 1)],
      ),
      attack(
        'Starburst',
        'Break a star of compressed force against one target and leave a short Bleed.',
        55,
        3,
        enemy(3),
        'mystic',
        12,
        [wound(16)],
      ),
      utility(
        'Orbital Step',
        'Step to a legal landing. Gain brief Guard and Damage Up.',
        45,
        3,
        landing(3),
        [step(3), guard(10), inspired(8)],
      ),
      utility(
        'Star Chains',
        'Pull one tile, reduce the enemy’s outgoing damage, and make them Vulnerable.',
        50,
        3,
        enemy(4),
        [displace('pull'), suppress(10), vulnerable(10)],
      ),
      utility(
        'Cosmic Mantle',
        'Guard yourself and briefly recover a share of hostile HP damage received.',
        45,
        4,
        self,
        [guard(10), absorb()],
      ),
      attack(
        'Ascendant Star',
        'Strike, restore a small share of your maximum HP, and raise a short Barrier.',
        60,
        4,
        enemy(3),
        'mystic',
        10,
        [recover(4), barrier(4)],
      ),
    ],
  },
  {
    name: 'Sablevein',
    family: 'hybrid',
    basedOn: 'lifebinder',
    core: [5, 3, 8, 3, 5, 7],
    focus: ['vitality', 'resolve'],
    power: [3, 3, 4, 4, 4],
    description:
      'Hollow Coast apothecaries set coral garnets in the cups used at night vigils. Sablevein converts surviving a blow into a window to recover vitality and hold the line.',
    techniques: [
      recovery('Bloodmend', 'Recover 6% maximum HP and briefly Guard yourself.', 45, 2, self, [
        recover(6),
        guard(12),
      ]),
      utility(
        'Profane Vessel',
        'Briefly recover a share of hostile HP damage received and gain Damage Up.',
        45,
        3,
        self,
        [absorb(), inspired(10)],
      ),
      attack(
        'Crimson Wave',
        'Strike nearby enemies, recover 4% maximum HP, and briefly expose them.',
        55,
        3,
        circle(1),
        'mystic',
        8,
        [recover(4), vulnerable(8, 'affected-units')],
      ),
      attack(
        'Thousandfold Edge',
        'Pierce an enemy Barrier and restore 4% of your maximum HP.',
        55,
        3,
        enemy(2),
        'physical',
        11,
        [recover(4)],
        { armorIgnoredBasisPoints: 1200 },
      ),
      attack(
        'Reaper’s Due',
        'A light hit opens a Pact. Become Vulnerable briefly and recover 3% HP on each of two applications.',
        55,
        4,
        enemy(3),
        'mystic',
        8,
        [
          vulnerable(10, 'actor'),
          {
            type: 'percentage-recovery',
            recipient: 'actor',
            resource: 'hp',
            percentageBasisPoints: 300,
            ticks: 2,
          },
        ],
      ),
      utility(
        'Sable Plague',
        'Lay a short Vulnerable curse on a single enemy at reach.',
        40,
        3,
        enemy(4),
        [vulnerable(12)],
      ),
      attack(
        'Vein Tithe',
        'Requires an active Absorb HP ward. Deliver a two-part single-target strike.',
        55,
        3,
        enemy(2),
        'physical',
        10,
        [setup('absorb-hp', hit(4, 'physical', 'primary-unit'), 'owner')],
      ),
      attack(
        'Bloodwake Ring',
        'Strike nearby enemies and briefly reduce their outgoing damage.',
        55,
        3,
        circle(2),
        'mystic',
        8,
        [suppress(11, 'affected-units')],
      ),
    ],
  },
  {
    name: 'Hourblade',
    family: 'hybrid',
    basedOn: 'chronist',
    core: [5, 6, 4, 5, 8, 3],
    focus: ['finesse', 'intellect'],
    power: [3, 4, 4, 4, 4],
    description:
      'Aureth Crown surveyors rebuilt two tools associated with an exiled monarch. His light blade exposes a path through a defense, and his dial changes the distance a foe has to cross.',
    techniques: [
      attack(
        'Gleam',
        'Catch enemies in a short line of light and leave a Bleed.',
        50,
        3,
        line(3),
        'mystic',
        8,
        [wound(13, 'affected-units')],
      ),
      attack(
        'Broken Mirror',
        'Pierce an enemy Barrier. Briefly reflect part of both damage families.',
        55,
        4,
        enemy(3),
        'physical',
        10,
        [reflect('full', 12)],
        { armorIgnoredBasisPoints: 1500 },
      ),
      attack(
        'King’s Rapiers',
        'Deliver a light strike, make the target Vulnerable, and raise your damage.',
        55,
        3,
        enemy(2),
        'physical',
        9,
        [vulnerable(10), inspired(8)],
      ),
      utility(
        'Dawn Accord',
        'Move to a legal landing and briefly gain Guard and Damage Up.',
        45,
        3,
        landing(3),
        [step(3), guard(10), inspired(8)],
      ),
      attack(
        'Still Hour',
        'Hit, leave short Burn and Vulnerable, and restore a little HP.',
        55,
        3,
        enemy(3),
        'mystic',
        7,
        [burnFromHit(12), vulnerable(8), recover(3)],
      ),
      attack(
        'Hour Shackle',
        'Hit, push one tile and briefly Root the enemy.',
        60,
        4,
        enemy(2),
        'mystic',
        10,
        [displace('push'), status('root', 1)],
      ),
      attack(
        'Retrograde Pulse',
        'Deal damage, leave short Burn and raise the enemy’s movement AP cost.',
        55,
        3,
        enemy(3),
        'mystic',
        9,
        [burnFromHit(12), slow()],
      ),
      utility(
        'Timewell',
        'Pull a foe one tile, Suppress them, and make them Vulnerable briefly.',
        50,
        4,
        enemy(4),
        [displace('pull'), suppress(12), vulnerable(9)],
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
      'Field scholars record six elements on ivory tablets. Each teacher gives them a measured technique, and the tradition is the choice of when to bring one element into the next.',
    techniques: [
      attack(
        'Water Form',
        'Light Water damage leaves the target Drenched and restores 3% of your maximum HP.',
        45,
        2,
        enemy(3),
        'mystic',
        6,
        [wet(), recover(3)],
        { element: 'water' },
      ),
      attack(
        'Wind Form',
        'Light Wind damage applies one tile of Range Down and grants brief Haste.',
        45,
        2,
        enemy(3),
        'mystic',
        6,
        [rangeDown(), haste()],
        { element: 'wind' },
      ),
      attack(
        'Earth Form',
        'Light Earth damage and a brief 3% personal Barrier.',
        45,
        2,
        enemy(2),
        'mystic',
        6,
        [barrier(3)],
        { element: 'earth' },
      ),
      attack(
        'Ice Form',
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
        'Fire Form',
        'Requires a Chilled target. Light Fire damage exposes the target, briefly raises your Fire damage and clears your own Chilled.',
        50,
        3,
        enemy(2),
        'mystic',
        7,
        [fireCleanse(), inspired(8, 'fire'), setup('frozen', vulnerable(8))],
        { element: 'fire' },
      ),
      attack(
        'Lightning Form',
        'Light Lightning damage uses Drenched or Conductive, then applies Conductive and a small movement surcharge.',
        55,
        3,
        enemy(3),
        'mystic',
        8,
        [conductive(), slow()],
        { element: 'storm' },
      ),
      attack(
        'Earthburst',
        'Requires Range Down. Deal light Earth damage, push one tile, and gain a brief 3% Barrier.',
        55,
        3,
        enemy(2),
        'mystic',
        7,
        [barrier(3), setup('range-down', displace('push'))],
        { element: 'earth' },
      ),
      attack(
        'Gale Spiral',
        'Requires Conductive. Deal light Wind damage, shorten reach, and pull one tile.',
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
    name: 'Mirrorwrit',
    family: 'mage',
    basedOn: 'aetherist',
    core: [3, 4, 4, 4, 9, 7],
    focus: ['intellect', 'resolve'],
    power: [3, 5, 4, 4, 4],
    description:
      'Aureth Crown oath scribes learn to follow the pressure left by a seal. In a fight, they copy narrow protections and punish the moment an opponent commits to a preparation.',
    techniques: [
      utility(
        'Borrowed Clause',
        'Copy Guard or Range Up from one ally or enemy. Their originals remain.',
        45,
        3,
        unitDonor(3),
        [copyBuffs(['guarded', 'range-up'])],
      ),
      utility(
        'Second Impression',
        'Copy Damage Up or Haste from one ally or enemy.',
        45,
        3,
        unitDonor(3),
        [copyBuffs(['inspired', 'haste'])],
      ),
      attack('Ink Fray', 'Hit and apply a brief Accuracy penalty.', 50, 2, enemy(3), 'mystic', 9, [
        status('blind', 1, { potencyBasisPoints: 800 }),
      ]),
      utility('Redline', 'Dispel Guard or Reflect from one enemy.', 45, 3, enemy(3), [
        remove(['guarded', 'counter'], 'primary-unit', 'buffs'),
      ]),
      attack(
        'Counterseal',
        'Requires an enemy with a Controlled technique primed. Strike and apply a brief Utility Seal.',
        55,
        4,
        enemy(3),
        'mystic',
        11,
        [
          {
            payload: seal('utility'),
            requires: { kind: 'prime-presence', subject: 'selected', present: true },
          },
        ],
      ),
      utility(
        'Folded Parchment',
        'Gain a short personal Barrier and clear Range Down.',
        40,
        3,
        self,
        [barrier(5), remove(['range-down'], 'actor')],
      ),
      attack(
        'Inkbound Hour',
        'Requires Guard on the enemy. Strike and briefly Suppress its outgoing damage.',
        55,
        3,
        enemy(3),
        'mystic',
        12,
        [setup('guarded', suppress(11))],
      ),
      utility(
        'Clean Copy',
        'Copy a selected negative effect from yourself onto an enemy without removing your own.',
        55,
        4,
        enemy(3),
        [
          {
            type: 'copy-statuses',
            recipient: 'primary-unit',
            mode: 'curse',
            statusIds: ['slow', 'blind', 'range-down'],
            durationPolicyVersion: 1,
          },
        ],
      ),
    ],
  },
  {
    name: 'Skyknife',
    family: 'hybrid',
    basedOn: 'farstrider',
    core: [4, 7, 3, 8, 6, 3],
    focus: ['finesse', 'agility'],
    power: [3, 4, 4, 4, 5],
    description:
      'Glasswind scouts fly narrow kites to find a road through the dunes. Their Wind technique is strongest when they control altitude, direction and the length of a lane.',
    techniques: [
      utility(
        'Kite Rise',
        'Become Airborne briefly and gain Haste to prepare a longer angle.',
        45,
        3,
        self,
        [airborne(), haste()],
      ),
      attack(
        'Gale Line',
        'Send a stronger Wind hit down a four-tile lane.',
        50,
        2,
        line(4),
        'mystic',
        10,
        [],
        { element: 'wind' },
      ),
      attack(
        'Shorten the Trail',
        'A Wind hit reduces the enemy’s reach by one tile.',
        50,
        3,
        enemy(4),
        'mystic',
        10,
        [rangeDown()],
        { element: 'wind' },
      ),
      attack(
        'Downburst',
        'Requires you to be Airborne. Hit with Wind and push the target one tile.',
        55,
        3,
        enemy(3),
        'mystic',
        13,
        [setup('airborne', displace('push'), 'owner')],
        { element: 'wind' },
      ),
      utility(
        'Kite Cord',
        'Reach a legal landing within three tiles and briefly extend your attack reach.',
        45,
        3,
        landing(3),
        [step(3), rangeUp()],
      ),
      attack(
        'Held in the Wind',
        'Requires Airborne. Strike once with Wind and follow through with a second cut.',
        55,
        3,
        enemy(3),
        'mystic',
        12,
        [setup('airborne', hit(4, 'mystic', 'primary-unit'), 'owner')],
        { element: 'wind' },
      ),
      utility(
        'Shelter Behind the Sail',
        'Give a nearby ally a small Barrier and remove Slow.',
        45,
        3,
        ally(3),
        [barrier(4, 'primary-unit'), remove(['slow'], 'primary-unit')],
      ),
      attack(
        'Three Sail Cuts',
        'Sweep enemies within two tiles with Wind and shorten their reach.',
        60,
        4,
        circle(2),
        'mystic',
        10,
        [rangeDown('affected-units')],
        { element: 'wind' },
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
    name: 'Faultsmith',
    family: 'hybrid',
    basedOn: 'vanguard',
    core: [7, 3, 8, 3, 5, 5],
    focus: ['might', 'vitality'],
    power: [4, 3, 4, 4, 3],
    description:
      'Emberreach stone engineers build where the ground can move under a furnace. Faultsmiths anchor behind a brief ward, read a seam, and deliver heavy Earth hits while braced.',
    techniques: [
      utility(
        'Bedrock Stance',
        'Briefly Guard yourself and raise a short personal Barrier.',
        40,
        2,
        self,
        [guard(13), barrier(5)],
      ),
      attack(
        'Split the Seam',
        'Hit an enemy with Earth and disrupt their next movement.',
        50,
        2,
        enemy(2),
        'physical',
        11,
        [slow()],
        { element: 'earth' },
      ),
      attack(
        'Fault Line',
        'Drive Earth damage through a three-tile lane and apply a short Slow.',
        55,
        3,
        line(3),
        'physical',
        10,
        [slow('affected-units')],
        { element: 'earth' },
      ),
      attack(
        'Upthrust',
        'Strike with Earth and push the target one tile from the seam.',
        50,
        3,
        enemy(2),
        'physical',
        11,
        [displace('push')],
        { element: 'earth' },
      ),
      utility(
        'Seam Ward',
        'Mark a ground tile. Allies crossing it gain a brief Barrier.',
        45,
        3,
        field(3),
        [barrier(5, 'affected-units')],
        {
          groundArea: {
            placementTimingVersion: 1,
            contactPolicyVersion: 1,
            durationRounds: 1,
            visualPresetId: 'sand',
            targetTeams: 'allies',
            entryEffectIds: ['effect-1'],
          },
        },
      ),
      attack(
        'Bedrock Blow',
        'Requires Guard on yourself. Drive a heavy Earth strike into one target.',
        55,
        3,
        enemy(2),
        'physical',
        15,
        [setup('guarded', vulnerable(8), 'owner')],
        { element: 'earth' },
      ),
      utility('Set the Footing', 'Give an ally a short Guard and clear Root.', 45, 3, ally(2), [
        guard(11, 'primary-unit'),
        remove(['root'], 'primary-unit'),
      ]),
      attack(
        'Folding Strata',
        'Strike nearby enemies with Earth and erect a short Barrier for yourself.',
        60,
        4,
        circle(2),
        'physical',
        11,
        [barrier(6)],
        { element: 'earth' },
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
const powers: Readonly<Record<string, RelationshipPower>> = {
  azureblade: {
    partner: 'frostweaver',
    essence: utility(
      'Sapphire Counter',
      'Prepare a controlled reversal against a Physical attack from the front or side. Return 25% of the HP damage you prevent.',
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
  crownless: {
    partner: 'dawnshield',
    essence: utility(
      'Uncrowned Firmament',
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
        'Once per round, your successful displacement shortens the enemy’s reach if it was already Rooted.',
      trigger: 'displaced',
      subject: 'affected',
      targeting: enemy(3),
      requires: has('root', 'affected'),
      effects: [rangeDown()],
    },
  },
  sablevein: {
    partner: 'lifebinder',
    essence: recovery(
      'Crimson Vessel',
      'Recover 8% maximum HP and prepare two turns of healing from hostile HP damage received.',
      65,
      5,
      self,
      [recover(8), status('absorb-hp', 2, { recipient: 'actor' }), guard(10)],
    ),
    resonance: {
      name: 'Last Red Light',
      description:
        'Once per battle, surviving an enemy hit below 35% HP prepares one turn of Absorb HP.',
      trigger: 'damage-taken',
      subject: 'owner',
      targeting: self,
      requires: hpBelow(35),
      effects: [absorb()],
    },
  },
  hourblade: {
    partner: 'chronist',
    essence: utility(
      'Eon Overdrive',
      'Guard yourself, raise outgoing damage, and gain a brief movement AP discount.',
      65,
      4,
      self,
      [guard(15), inspired(12), haste()],
    ),
    resonance: {
      name: 'Clock Catch',
      description:
        'Once per round, a nearby enemy ending its own turn while Slowed gains a brief Suppress.',
      trigger: 'enemy-turn-ended',
      subject: 'triggering',
      targeting: enemy(3),
      requires: has('slow', 'triggering'),
      effects: [suppress(10)],
    },
  },
  ivoryweaver: {
    partner: 'stormsinger',
    essence: attack(
      'Elemental Accord',
      'Requires Drenched and Range Down together. Channel a light Lightning hit, leave a short Burn, and briefly raise your damage.',
      65,
      4,
      enemy(3),
      'mystic',
      9,
      [
        conductive(),
        {
          payload: burnFromHit(10),
          requires: all(has('wet', 'selected'), has('range-down', 'selected')),
        },
        inspired(8),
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
  mirrorwrit: {
    partner: 'shadehand',
    essence: utility(
      'Amend the Verdict',
      'Copy your eligible Slow, Blind or Range Down onto the enemy, then clear those conditions from yourself.',
      65,
      4,
      enemy(3),
      [
        {
          type: 'copy-statuses',
          recipient: 'primary-unit',
          mode: 'curse',
          statusIds: ['slow', 'blind', 'range-down'],
          durationPolicyVersion: 1,
        },
        remove(['slow', 'blind', 'range-down'], 'actor'),
      ],
    ),
    resonance: {
      name: 'Witness Clause',
      description:
        'An enemy ending its turn within reach while still primed loses one tile of reach once per round.',
      trigger: 'enemy-turn-ended',
      subject: 'triggering',
      targeting: enemy(3),
      requires: { kind: 'prime-presence', subject: 'triggering', present: true },
      effects: [rangeDown()],
    },
  },
  skyknife: {
    partner: 'farstrider',
    essence: attack(
      'Kitefall Verdict',
      'Requires Airborne. Strike down a Wind lane and shorten the reach of affected enemies.',
      65,
      4,
      line(4),
      'mystic',
      14,
      [setup('airborne', rangeDown('affected-units'), 'owner')],
      { element: 'wind' },
    ),
    resonance: {
      name: 'High Horizon',
      description: 'Once per round, acting while Airborne prepares one tile of extra reach.',
      trigger: 'after-action',
      subject: 'owner',
      targeting: self,
      requires: has('airborne', 'owner'),
      effects: [rangeUp()],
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
  faultsmith: {
    partner: 'bastion',
    essence: attack(
      'Deep Fault',
      'Requires Guard. Strike nearby foes with heavy Earth damage, push them a tile, and gain a short Barrier.',
      70,
      4,
      circle(1),
      'physical',
      15,
      [setup('guarded', displace('push', 1, 'affected-units'), 'owner'), barrier(5)],
      { element: 'earth' },
    ),
    resonance: {
      name: 'Quarry Lock',
      description:
        'Once per round, if your Barrier absorbs a blow while you are Slowed, clear Slow and briefly Guard yourself.',
      trigger: 'barrier-hit',
      subject: 'owner',
      targeting: self,
      requires: has('slow', 'owner'),
      effects: [remove(['slow'], 'actor'), guard(10)],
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

function makeResonance(
  disciplineId: string,
  power: Pick<RelationshipPower, 'partner' | 'resonance'>,
): ResonanceDefinitionV2 {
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
          activationLimits: [disciplineId === 'sablevein' ? 'once-per-battle' : 'once-per-round'],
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

/** Explicit two-way pairings between the new Disciplines. Each responds to the
 * pair's own setup through the same modular trigger engine as existing Resonance. */
export const EXPANSION_PAIRED_RESONANCES = [
  makeResonance('azureblade', {
    partner: 'slagfang',
    resonance: {
      name: 'Splintered Guard',
      description:
        'Once per round, displacing an already Vulnerable enemy strips Guard from that enemy.',
      trigger: 'displaced',
      subject: 'affected',
      targeting: enemy(2),
      requires: has('exposed', 'affected'),
      effects: [remove(['guarded'], 'primary-unit', 'buffs')],
    },
  }),
  makeResonance('crownless', {
    partner: 'sablevein',
    resonance: {
      name: 'Debt of the Unbowed',
      description: 'Once per round, surviving a hit below 40% HP restores 5% maximum MP.',
      trigger: 'damage-taken',
      subject: 'owner',
      targeting: self,
      requires: hpBelow(40),
      effects: [recover(5, 'actor', 'mp')],
    },
  }),
  makeResonance('starbinder', {
    partner: 'faultsmith',
    resonance: {
      name: 'Gravity Fault',
      description:
        'Once per round, displacing a Rooted foe within three tiles makes that foe Vulnerable.',
      trigger: 'displaced',
      subject: 'affected',
      targeting: enemy(3),
      requires: has('root', 'affected'),
      effects: [vulnerable(12)],
    },
  }),
  makeResonance('hourblade', {
    partner: 'highrunner',
    resonance: {
      name: 'Borrowed Road',
      description: 'Once per round, finishing an action while Slowed clears Slow.',
      trigger: 'after-action',
      subject: 'owner',
      targeting: self,
      requires: has('slow', 'owner'),
      effects: [remove(['slow'], 'actor')],
    },
  }),
  makeResonance('ivoryweaver', {
    partner: 'skyknife',
    resonance: {
      name: 'Updraft Circuit',
      description:
        'Once per round, if you damage an enemy within three tiles while Airborne, Drench that enemy.',
      trigger: 'damage-dealt',
      subject: 'affected',
      targeting: enemy(3),
      requires: has('airborne', 'owner'),
      effects: [wet()],
    },
  }),
  makeResonance('mirrorwrit', {
    partner: 'saltvow',
    resonance: {
      name: 'Redacted Tithe',
      description:
        'Once per round, an enemy within two tiles ending its turn while Primed loses 4% of maximum MP.',
      trigger: 'enemy-turn-ended',
      subject: 'triggering',
      targeting: enemy(2),
      requires: { kind: 'prime-presence', subject: 'triggering', present: true },
      effects: [drain(4)],
    },
  }),
] as const
