import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { starlessEyeItems } from '@aurevane/game-core/content/starless-crown'
import {
  defaultStarlessAbility,
  starlessCapturedSource,
} from '@aurevane/game-core/combat/combat-starless-definition'
import { reconcileCombatAbilitySources } from '@aurevane/game-core/combat/combat-behavior-runtime'
import {
  essenceSnapshotReference,
  resolveEssenceForBuild,
} from '@aurevane/game-core/combat/essence'
import { createBattleBuildAuthoritySnapshot } from '@/server/battle/battle-build-authority'
import { projectBattleSnapshot } from '@/server/battle/battle-session-service'
import { deriveParticipantBattleViewerEntitlement } from '@/server/battle/battle-viewer-entitlement'
vi.mock('server-only', () => ({}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
vi.mock('./battle-info-popover', () => ({
  BattleInfoPopover: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}))
import { capturedBasicBattle } from './battle-basic-actions.test-utils'
import { BattleSkillCommand } from './battle-skill-command'
import { BattleExperience } from './battle-experience'
import { battleActionCooldownTurns } from './battle-action-cooldown'
import { applySkillCooldown } from '@aurevane/game-core/combat/skill-cooldowns'
import type { BattleRuntime } from './battle-runtime'
import { canAffordBattleBasicAction, battleBasicCostLabel } from '@/lib/battle/battle-basic-actions'

const runtime: BattleRuntime = {
  kind: 'pve',
  playerName: 'Wayfarer',
  playerLevel: 1,
  playerPortraitAssetId: 'character.creation.square-portrait-01',
  playerProfileImageUrl: null,
  supportActionId: 'basic.recover',
}

it('the existing cockpit renders captured names and all three typed costs', () => {
  const { view } = capturedBasicBattle()
  const markup = renderToStaticMarkup(<BattleExperience initialBattle={view} runtime={runtime} />)
  expect(markup).toContain('aria-label="Open Palm, 47 AP / 3 MP / 2 HP"')
  expect(markup).toContain('aria-label="Second Wind, 47 AP / 3 MP / 2 HP"')
  expect(markup).toContain('aria-label="Move, 35 AP"')
  expect(markup.match(/data-command-card="guard"/g)).toHaveLength(1)
})

it('renamed disabled captured Basics keep their complete canonical information reader', () => {
  const { view } = capturedBasicBattle('basic.recover', true)
  const basic = view.snapshot.basicActions!.find((action) => action.actionId === 'basic.recover')!
  const markup = renderToStaticMarkup(
    <BattleSkillCommand
      slot="guard"
      hotkey="3"
      label={basic.name}
      cost="47 AP / 3 MP / 2 HP"
      artworkSrc="/media/skills/hp-recovery.webp"
      active={false}
      disabled={false}
      basicAction={basic}
      onActivate={() => {}}
    />,
  )
  expect(markup).toContain('22%')
  expect(markup).toContain('data-compact-effect-label="true"')
  expect(markup).not.toContain('<dd>Unavailable</dd>')
  expect(markup).toMatch(/data-command-slot="guard"[^>]*disabled=""/)
  expect(markup.match(/<dt>Cost<\/dt>/g)).toHaveLength(1)
  expect(markup).toContain('Uses the nearest whole resource amount.')
})

it('a captured Basic cooldown key and duration outrank the built-in cooldown', () => {
  const { view } = capturedBasicBattle()
  const actor = view.snapshot.tactical.battle.combatants.find((unit) => unit.id === 'actor')!
  const next = {
    ...view,
    snapshot: {
      ...view.snapshot,
      tactical: {
        ...view.snapshot.tactical,
        battle: {
          ...view.snapshot.tactical.battle,
          combatants: view.snapshot.tactical.battle.combatants.map((unit) =>
            unit.id === actor.id
              ? applySkillCooldown(
                  unit,
                  { key: 'open-palm', ownerTurns: 4 },
                  { actionId: 'basic.attack.unarmed.basic', definitionVersion: 2 },
                ).combatant
              : unit,
          ),
        },
      },
    },
  }
  expect(battleActionCooldownTurns(next, runtime, 'actor', 'basic.attack.unarmed.basic')).toBe(4)
})

it('a Guard capture does not offer either unequipped Recovery through the existing selectors', () => {
  const { view } = capturedBasicBattle('basic.guard')
  const markup = renderToStaticMarkup(
    <BattleExperience
      initialBattle={view}
      runtime={{ ...runtime, supportActionId: 'basic.guard' }}
    />,
  )
  expect(markup).toContain('aria-label="Second Wind, 47 AP / 3 MP / 2 HP"')
  expect(markup).not.toContain('HP Recovery')
  expect(markup).not.toContain('MP Recovery')
  expect(markup.match(/data-command-card="guard"/g)).toHaveLength(1)
})

it('presentation affordability honors MP and nonlethal HP payment and rejects stale behavior choices', () => {
  const { view } = capturedBasicBattle()
  const action = view.snapshot.basicActions!.find((row) => row.actionId === 'basic.recover')!
  expect(canAffordBattleBasicAction(action, { ap: 47, mp: 3, hp: 3 })).toBe(true)
  for (const resources of [
    { ap: 46, mp: 3, hp: 3 },
    { ap: 47, mp: 2, hp: 3 },
    { ap: 47, mp: 3, hp: 2 },
  ])
    expect(canAffordBattleBasicAction(action, resources)).toBe(false)
  expect(canAffordBattleBasicAction(action, { ap: 100, mp: 100, hp: 100 }, 'removed')).toBe(false)
  expect(battleBasicCostLabel(action, '50 AP', 'removed')).toBe('Unavailable')
})

it('keeps captured Basic supplemental parameters below the Effects table', () => {
  const { view } = capturedBasicBattle()
  const original = view.snapshot.basicActions!.find(
    (action) => action.actionId === 'basic.attack.unarmed.basic',
  )!
  const basic = {
    ...original,
    description: 'Legacy weapon flavour paragraph',
    compactText: 'Legacy compact flavour paragraph',
    behaviors: original.behaviors.map((behavior) => ({
      ...behavior,
      maintenance: 'Captured upkeep: 3 MP each round.',
      limits: [...behavior.limits, 'Captured limit: twice per battle'],
      effects: behavior.effects.map((effect) => ({
        ...effect,
        parts: { ...effect.parts, details: [{ label: 'Armor ignored', value: '50%' }] },
      })),
    })),
  }
  const html = renderToStaticMarkup(
    <BattleSkillCommand
      slot="attack"
      hotkey="2"
      label={basic.name}
      cost="47 AP / 3 MP / 2 HP"
      artworkSrc="/media/skills/basic-attack.webp"
      active={false}
      disabled={false}
      basicAction={basic}
      onActivate={() => {}}
    />,
  )
  expect(html.slice(0, html.indexOf('</dl>'))).not.toContain('Armor ignored')
  expect(html.slice(html.indexOf('</dl>'))).toContain('Armor ignored: 50%.')
  expect(html).toContain('Captured upkeep: 3 MP each round.')
  expect(html).toContain('Captured limit: twice per battle')
  expect(html).not.toContain('Legacy weapon flavour paragraph')
  expect(html).not.toContain('Legacy compact flavour paragraph')
  expect(html).not.toContain(' → ')
})

it.each([
  ['vorathiel', 'Technique Echo', 'Store the enemy’s last eligible Skill'],
  ['ythara', 'Phantom Body', 'Manifest a replica'],
  ['morvaelis', 'Soul Binding', 'Share damage between two living targets'],
  ['xaeroth', 'Heavenly Exchange', 'Swap positions with another living combatant'],
  ['azhrael', 'Celestial Seal', 'Extend the target’s current and newly started Skill cooldowns'],
  ['vaelthos', 'Time Debt', 'Duration (turns) 7'],
  ['serakiel', 'Karmic Reversal', 'Reflect the next eligible hostile status'],
  ['nytharoth', 'Void Fracture', 'Block movement and line of sight'],
] as const)(
  'renders the captured %s Eye mechanics in the Inspect slot reader',
  (eye, name, effect) => {
    const { state, view } = capturedBasicBattle()
    const item = starlessEyeItems().find((entry) => entry.id === `starless-eye-${eye}`)!
    const ability = defaultStarlessAbility(eye)
    const behavior = ability.behaviors[0]!
    const captured = starlessCapturedSource(
      eye,
      {
        ...item,
        crownAbility: {
          ...ability,
          behaviors: [
            {
              ...behavior,
              costs: [{ resource: 'ap', amount: 45 }],
              effects: behavior.effects.map((row) =>
                row.payload.type === 'starless-timing-override'
                  ? { ...row, payload: { ...row.payload, durationTurns: 7 } }
                  : row,
              ),
            },
          ],
        },
      },
      'actor',
    )
    const buildAuthority = createBattleBuildAuthoritySnapshot('pve', [
      {
        combatantId: 'character:72ce8a7a-37a9-4c10-a4e2-3663010e8448',
        characterId: '72ce8a7a-37a9-4c10-a4e2-3663010e8448',
        snapshot: {
          schemaVersion: 2,
          buildVersion: 1,
          primary: { disciplineId: 'vanguard', definitionVersion: 1, profileVersion: 1 },
          secondary: null,
          disciplineSkills: [],
          extensions: {
            essence: essenceSnapshotReference(resolveEssenceForBuild('vanguard', null)!),
            resonance: null,
            supernatural: null,
            prestige: null,
            equipmentSkills: [
              {
                schemaVersion: 2,
                inventoryRevision: 1,
                selectedSupport: { kind: 'basic', actionId: 'basic.recover' },
                equipment: [
                  {
                    position: 'off-hand',
                    item,
                    ownedStackId: 'c0ca378e-b679-4e63-9284-b4442e507304',
                  },
                ],
              },
            ],
          },
        },
      },
    ])
    const battle = {
      ...state,
      ...reconcileCombatAbilitySources(state, [...(state.capturedAbilitySources ?? []), captured]),
      statBridge: state.statBridge,
      buildAuthority: {
        ...buildAuthority,
        combatants: buildAuthority.combatants.map((entry) => ({ ...entry, combatantId: 'actor' })),
      },
      starlessCrownPolicyVersion: 1 as const,
    }
    const snapshot = projectBattleSnapshot(
      battle,
      deriveParticipantBattleViewerEntitlement(battle.tactical.battle.combatants, ['actor']),
    )
    const markup = renderToStaticMarkup(
      <BattleExperience initialBattle={{ ...view, snapshot }} runtime={runtime} />,
    )
    const inspect = markup.slice(
      markup.indexOf('data-command-card="inspect"'),
      markup.indexOf('data-command-card="items"'),
    )
    expect(inspect).toContain(`aria-label="${name}, 45 AP"`)
    expect(inspect).toContain(`/media/art/items/starless-eye-${eye}-anime-v01.webp`)
    expect(inspect).toContain(`<dd>45 AP</dd>`)
    expect(inspect).toContain(effect)
    expect(inspect).not.toContain('inspect it for free')
    expect(inspect).not.toContain('Inspect visible character or tile information')
  },
)
