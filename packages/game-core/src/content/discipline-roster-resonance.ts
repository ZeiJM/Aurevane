import type { AbilityTargeting } from '../combat/combat-definition'
import type { AbilityClassification, RequirementNode } from '../combat/combat-requirements'
import type { CombatTagPayload } from '../combat/combat-tag-registry'
import type { ResonanceDefinitionV2 } from '../combat/resonance-v2'
import { EXPANSION_PAIRED_RESONANCES } from './discipline-expansion'
import { DISCIPLINE_ROSTER_LORE, type RosterDisciplineId } from './discipline-roster-lore'
import { ROSTER_PAIR_TITLES } from './discipline-roster-pair-titles'

type Setup = readonly [subject: 'owner' | 'affected', statusId: string, label: string]
type Status = Extract<CombatTagPayload, { type: 'apply-status' }>
type Payoff = {
  readonly effect: CombatTagPayload
  readonly text: string
  readonly range?: number
  readonly action?: Exclude<AbilityClassification, 'attack'>
}

// Every trigger is backed by a status that a Technique of the setup school applies.
const setups = {
  aetherist: ['affected', 'exposed', 'Vulnerable'],
  azureblade: ['owner', 'inspired', 'Inspired'],
  bastion: ['owner', 'fortified', 'Fortified'],
  chronist: ['affected', 'slow', 'Slowed'],
  cinderweaver: ['affected', 'burn', 'Burning'],
  crownless: ['owner', 'guarded', 'Guarded'],
  dawnshield: ['owner', 'guarded', 'Guarded'],
  edgedancer: ['affected', 'slow', 'Slowed'],
  farstrider: ['affected', 'mark', 'Marked'],
  faultsmith: ['owner', 'guarded', 'Guarded'],
  frostweaver: ['affected', 'frozen', 'Chilled'],
  highrunner: ['owner', 'haste', 'Hastened'],
  hourblade: ['owner', 'inspired', 'Inspired'],
  ironfist: ['owner', 'airborne', 'Airborne'],
  ivoryweaver: ['affected', 'range-down', 'under Range Down'],
  lifebinder: ['owner', 'guarded', 'Guarded'],
  mirrorwrit: ['affected', 'blind', 'Blinded'],
  ravager: ['owner', 'reckless', 'Reckless'],
  runeblade: ['affected', 'hexed', 'under Healing Down'],
  sablevein: ['owner', 'guarded', 'Guarded'],
  saltvow: ['affected', 'hexed', 'under Healing Down'],
  shadehand: ['owner', 'covert', 'Covert'],
  skyknife: ['owner', 'range-up', 'under Range Up'],
  slagfang: ['affected', 'exposed', 'Vulnerable'],
  starbinder: ['owner', 'inspired', 'Inspired'],
  stormsinger: ['affected', 'conductive', 'Conductive'],
  tidecaller: ['affected', 'wet', 'Wet'],
  vanguard: ['owner', 'guarded', 'Guarded'],
  wildwarden: ['affected', 'poison', 'Poisoned'],
} as const satisfies Record<RosterDisciplineId, Setup>

// The artwork titles alone cannot distinguish two identical reactions. For
// overlapping school signatures use one of the setup school's other Techniques.
const pairSetups: Readonly<Partial<Record<string, Setup>>> = {
  'aetherist:azureblade': ['affected', 'exposed', 'Vulnerable'],
  'aetherist:faultsmith': ['affected', 'slow', 'Slowed'],
  'aetherist:slagfang': ['affected', 'suppress', 'Suppressed'],
  'azureblade:bastion': ['owner', 'guarded', 'Guarded'],
  'azureblade:cinderweaver': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:crownless': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:edgedancer': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:faultsmith': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:hourblade': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:ironfist': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:lifebinder': ['owner', 'guarded', 'Guarded'],
  'azureblade:mirrorwrit': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:ravager': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:runeblade': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:saltvow': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:shadehand': ['affected', 'exposed', 'Vulnerable'],
  'azureblade:vanguard': ['affected', 'frozen', 'Chilled'],
  'bastion:crownless': ['affected', 'burn', 'Burning'],
  'chronist:ivoryweaver': ['owner', 'haste', 'Hastened'],
  'chronist:sablevein': ['affected', 'suppress', 'Suppressed'],
  'chronist:saltvow': ['affected', 'suppress', 'Suppressed'],
  'cinderweaver:faultsmith': ['affected', 'slow', 'Slowed'],
  'cinderweaver:starbinder': ['owner', 'guarded', 'Guarded'],
  'crownless:faultsmith': ['owner', 'inspired', 'Inspired'],
  'crownless:highrunner': ['owner', 'inspired', 'Inspired'],
  'crownless:hourblade': ['owner', 'guarded', 'Guarded'],
  'crownless:lifebinder': ['affected', 'burn', 'Burning'],
  'crownless:saltvow': ['affected', 'burn', 'Burning'],
  'crownless:slagfang': ['affected', 'burn', 'Burning'],
  'crownless:stormsinger': ['affected', 'burn', 'Burning'],
  'crownless:vanguard': ['affected', 'burn', 'Burning'],
  'dawnshield:hourblade': ['owner', 'guarded', 'Guarded'],
  'dawnshield:skyknife': ['owner', 'airborne', 'Airborne'],
  'edgedancer:faultsmith': ['affected', 'slow', 'Slowed'],
  'edgedancer:mirrorwrit': ['affected', 'bleed', 'Bleeding'],
  'edgedancer:slagfang': ['affected', 'bleed', 'Bleeding'],
  'faultsmith:frostweaver': ['owner', 'guarded', 'Guarded'],
  'faultsmith:ivoryweaver': ['affected', 'slow', 'Slowed'],
  'faultsmith:lifebinder': ['affected', 'slow', 'Slowed'],
  'faultsmith:mirrorwrit': ['affected', 'slow', 'Slowed'],
  'faultsmith:runeblade': ['affected', 'slow', 'Slowed'],
  'faultsmith:saltvow': ['affected', 'slow', 'Slowed'],
  'faultsmith:vanguard': ['affected', 'slow', 'Slowed'],
  'frostweaver:hourblade': ['owner', 'guarded', 'Guarded'],
  'highrunner:ivoryweaver': ['owner', 'haste', 'Hastened'],
  'hourblade:stormsinger': ['owner', 'guarded', 'Guarded'],
  'hourblade:vanguard': ['owner', 'guarded', 'Guarded'],
  'ivoryweaver:tidecaller': ['affected', 'wet', 'Wet'],
  'lifebinder:mirrorwrit': ['affected', 'hexed', 'under Healing Down'],
  'lifebinder:skyknife': ['affected', 'hexed', 'under Healing Down'],
  'lifebinder:slagfang': ['affected', 'hexed', 'under Healing Down'],
  'sablevein:skyknife': ['affected', 'exposed', 'Vulnerable'],
  'sablevein:slagfang': ['affected', 'exposed', 'Vulnerable'],
  'sablevein:vanguard': ['owner', 'exposed', 'Vulnerable'],
  'saltvow:slagfang': ['affected', 'seal', 'Sealed'],
  'skyknife:starbinder': ['owner', 'guarded', 'Guarded'],
}

function status(statusId: string, recipient: Status['recipient'], fields: Partial<Status>): Status {
  return { type: 'apply-status', statusId, recipient, durationTurns: 1, stacks: 1, ...fields }
}

function ward(amount: number, action?: Payoff['action']): Payoff {
  return {
    text: `gain a one-turn Barrier equal to ${amount}% maximum HP`,
    effect: {
      type: 'barrier-change',
      recipient: 'actor',
      amount,
      basis: 'maximum-hp-percent',
      durationTurns: 1,
    },
    ...(action ? { action } : {}),
  }
}

function recover(resource: 'hp' | 'mp', percentage: number, action?: Payoff['action']): Payoff {
  return {
    text: `recover ${percentage}% maximum ${resource.toUpperCase()}`,
    effect: {
      type: 'percentage-recovery',
      recipient: 'actor',
      resource,
      percentageBasisPoints: percentage * 100,
    },
    ...(action ? { action } : {}),
  }
}

function cleanse(statusId: string, label: string, action?: Payoff['action']): Payoff {
  return {
    text: `clear ${label} from yourself`,
    effect: {
      type: 'remove-status',
      recipient: 'actor',
      removalMode: 'specified',
      selectionKind: 'debuffs',
      statusIds: [statusId],
    },
    ...(action ? { action } : {}),
  }
}

function soften(statusId: string, label: string, percent: number, range: number): Payoff {
  return {
    text: `give that foe ${percent}% ${label} for one turn`,
    effect: status(statusId, 'primary-unit', { potencyBasisPoints: percent * 100 }),
    range,
  }
}

function shortenReach(range: number): Payoff {
  return {
    text: 'shorten that foe’s Technique reach by one tile for one turn',
    effect: status('range-down', 'primary-unit', { rangeTiles: 1 }),
    range,
  }
}

function dispel(statusId: string, label: string, range: number): Payoff {
  return {
    text: `remove ${label} from that foe`,
    effect: {
      type: 'remove-status',
      recipient: 'primary-unit',
      removalMode: 'specified',
      selectionKind: 'buffs',
      statusIds: [statusId],
    },
    range,
  }
}

const payoffs = {
  aetherist: [recover('mp', 3), soften('suppress', 'Suppress', 8, 3)],
  azureblade: [ward(4), shortenReach(1)],
  bastion: [ward(4, 'utility'), dispel('guarded', 'Guard', 1)],
  chronist: [cleanse('slow', 'Slow', 'utility'), recover('mp', 2)],
  cinderweaver: [cleanse('burn', 'Burn'), soften('exposed', 'Vulnerability', 8, 2)],
  crownless: [ward(3, 'utility'), dispel('inspired', 'Inspired', 2)],
  dawnshield: [ward(3, 'recovery'), cleanse('blind', 'Blind', 'recovery')],
  edgedancer: [shortenReach(1), soften('exposed', 'Vulnerability', 7, 1)],
  farstrider: [soften('exposed', 'Vulnerability', 7, 4), dispel('range-up', 'Range Up', 4)],
  faultsmith: [soften('exposed', 'Vulnerability', 8, 1), ward(4)],
  frostweaver: [soften('suppress', 'Suppress', 7, 3), ward(3)],
  highrunner: [cleanse('root', 'Root', 'utility'), shortenReach(1)],
  hourblade: [cleanse('slow', 'Slow'), soften('exposed', 'Vulnerability', 8, 1)],
  ironfist: [soften('suppress', 'Suppress', 8, 1), recover('hp', 3, 'recovery')],
  ivoryweaver: [soften('suppress', 'Suppress', 8, 3), recover('mp', 2)],
  lifebinder: [recover('hp', 3, 'recovery'), cleanse('poison', 'Poison', 'recovery')],
  mirrorwrit: [dispel('guarded', 'Guard', 2), dispel('inspired', 'Inspired', 3)],
  ravager: [recover('hp', 3), soften('exposed', 'Vulnerability', 9, 1)],
  runeblade: [soften('hexed', 'Healing Down', 10, 2), ward(3)],
  sablevein: [recover('hp', 3), soften('suppress', 'Suppress', 8, 2)],
  saltvow: [soften('hexed', 'Healing Down', 10, 3), recover('mp', 3)],
  shadehand: [dispel('inspired', 'Inspired', 1), soften('exposed', 'Vulnerability', 8, 1)],
  skyknife: [shortenReach(2), cleanse('slow', 'Slow', 'utility')],
  slagfang: [dispel('guarded', 'Guard', 1), soften('exposed', 'Vulnerability', 9, 1)],
  starbinder: [soften('suppress', 'Suppress', 8, 3), shortenReach(2)],
  stormsinger: [soften('suppress', 'Suppress', 8, 3), dispel('range-up', 'Range Up', 2)],
  tidecaller: [cleanse('burn', 'Burn', 'recovery'), shortenReach(2)],
  vanguard: [ward(4, 'utility'), soften('exposed', 'Vulnerability', 7, 2)],
  wildwarden: [soften('hexed', 'Healing Down', 8, 3), cleanse('poison', 'Poison', 'recovery')],
} as const satisfies Record<RosterDisciplineId, readonly [Payoff, Payoff]>

function targeting(range: number | undefined): AbilityTargeting {
  return {
    geometryVersion: 3,
    kind: range ? 'unit' : 'self',
    teamPolicy: range ? 'enemy' : 'self',
    friendlyFire: range ? 'enemies-only' : 'allies-only',
    shape: { kind: 'single' },
    categories: [range ? 'enemy' : 'self'],
    minimumRange: range ? 1 : 0,
    maximumRange: range ?? 0,
    requiresLineOfSight: Boolean(range),
    maximumElevationDifference: range ? 2 : null,
    maximumSelections: 1,
  }
}

export function rosterPairKey(first: string, second: string): string {
  return [first, second].sort().join(':')
}

function newResonance(
  pair: readonly [RosterDisciplineId, RosterDisciplineId],
  authoredTitle: string,
): ResonanceDefinitionV2 {
  const reversed = authoredTitle.startsWith('<')
  const override = authoredTitle.endsWith('~')
  const setup = pair[reversed ? 1 : 0]
  const finisher = pair[reversed ? 0 : 1]
  const [subject, statusId, label] = pairSetups[rosterPairKey(...pair)] ?? setups[setup]
  const [primary, alternate]: readonly [Payoff, Payoff] = payoffs[finisher]
  // Enemy setups need the finisher to actually reach and hurt that same enemy.
  const payoff =
    subject === 'affected' && primary.action ? alternate : override ? alternate : primary
  const action = subject === 'owner' ? payoff.action : undefined
  const hit = !action
  const name = authoredTitle.replace(/^<|~$/gu, '')
  const sourceName = DISCIPLINE_ROSTER_LORE[finisher].name
  const foe = subject === 'affected' ? `a foe who is ${label}` : 'a foe'
  const limit = payoff.range ? ` within ${payoff.range} tiles` : ''
  const setupText = subject === 'owner' ? `while you are ${label}, ` : ''
  const triggerText = hit
    ? `damage ${foe}${limit} with a ${sourceName} Technique`
    : `use a ${sourceName} ${action} Technique`
  const requirements: RequirementNode[] = [
    { kind: 'event', eventType: hit ? 'damage_applied' : 'combat_action_used', phase: 'after' },
    {
      kind: 'subject-relation',
      subject: 'triggering',
      otherSubject: 'owner',
      relation: 'same-unit',
    },
    { kind: 'action', sourceDisciplineId: finisher, classification: action ?? 'attack' },
    { kind: 'status-presence', subject, statusId, present: true },
  ]
  if (hit)
    requirements.push(
      { kind: 'subject-relation', subject: 'affected', otherSubject: 'owner', relation: 'enemy' },
      {
        kind: 'resource-change',
        subject: 'affected',
        resource: 'hp',
        direction: 'lost',
        minimumAmount: 1,
      },
    )
  const effect = payoff.effect
  // A spent round must deliver a payoff. Keep the activation available if the
  // relevant resource is full or there is nothing to cleanse or dispel.
  if (effect.type === 'percentage-recovery')
    requirements.push({
      kind: 'resource-state',
      subject: 'owner',
      resource: effect.resource,
      comparison: 'less-than',
      basisPoints: 10_000,
    })
  if (effect.type === 'remove-status')
    requirements.push({
      kind: 'status-presence',
      subject: payoff.range ? 'affected' : 'owner',
      statusId: effect.statusIds[0]!,
      present: true,
    })
  if (effect.type === 'apply-status')
    requirements.push({
      kind: 'status-presence',
      subject: 'affected',
      statusId: effect.statusId,
      present: false,
    })

  return {
    id: `resonance.${pair.join('.')}.cross-discipline`,
    contentVersion: 1,
    enabled: true,
    disciplinePair: pair,
    name,
    description: `Once per round, ${setupText}${triggerText} to ${payoff.text}.`,
    trigger: {
      kind: 'skill-trigger-v2',
      mode: 'immediate',
      setup: null,
      trigger: { sourceDisciplineId: finisher, requiredTags: [] },
      resultEffects: [],
      aiSetupUtilityBonus: 0,
      aiTriggerUtilityBonus: 0,
    },
    media: { iconKey: null, audioCueKey: null, vfxKey: null },
    authoring: { schemaVersion: 2, status: 'production', validationTags: ['discipline-roster'] },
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
          requirements: { kind: 'all', children: requirements },
          automaticTarget: { subject: payoff.range ? 'affected' : 'owner' },
          activationLimits: ['once-per-action', 'once-per-round'],
          targeting: targeting(payoff.range),
          effects: [{ id: 'payoff', payload: payoff.effect }],
        },
      ],
    },
  }
}

const preauthored = new Map(
  EXPANSION_PAIRED_RESONANCES.map((entry) => [rosterPairKey(...entry.disciplinePair), entry]),
)

export const DISCIPLINE_ROSTER_RESONANCES: readonly ResonanceDefinitionV2[] = (
  Object.entries(ROSTER_PAIR_TITLES) as [
    RosterDisciplineId,
    (typeof ROSTER_PAIR_TITLES)[RosterDisciplineId],
  ][]
).flatMap(([first, partners]) =>
  (Object.entries(partners ?? {}) as [RosterDisciplineId, string][]).map(
    ([second, title]) =>
      preauthored.get(rosterPairKey(first, second)) ?? newResonance([first, second], title),
  ),
)
