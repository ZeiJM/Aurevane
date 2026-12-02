import { readFileSync } from 'node:fs'
import { STARLESS_AP_COMMAND, starlessEyeItems } from '@aurevane/game-core/content/starless-crown'
import { starterItemDefinitions } from '@aurevane/game-core/content/starter-items'
import { createGuidedTrainingCompletionService } from './guided-training-completion-service'
import { presentItem } from '@/lib/items/item-presentation'
import type { CombatEffectTimingPolicy } from '@aurevane/game-core/combat/combat-effect-timing'
import { source as equipmentTestSource } from '../../../../../packages/game-core/src/combat/combat-behavior.test-utils'
import { combatStatBonus } from '@aurevane/game-core/combat/combat-stat-bonuses'
import { formatBattleLogForClipboard } from '@/components/battle/battle-log-clipboard'
import {
  capturedBattleActionSource,
  parseBattleBuildAuthoritySnapshot,
} from './battle-build-authority'
import { PV1F_BASIC_ATTACK_ID } from '@aurevane/game-core/combat/pv1f-skills'
import { defaultBasicSkills } from '@aurevane/game-core/combat/combat-basic-actions'
import { itemFixture } from '../../../../../packages/game-core/src/content/items-test-fixtures'
import type { BattleEquipmentCapture } from '@aurevane/game-core/combat/combat-equipment'
import type {
  BattleSessionCommitRecord,
  BattleSessionRepository,
  BattleSessionRecord,
  CommitBattleIntentInput,
  CreateBattleSessionInput,
} from '@aurevane/db/battle-session'
import type { CharacterRecord, CharacterRepository } from '@aurevane/db/character'
import { createCombatEncounterState } from '@aurevane/game-core/combat/actions'
import {
  essenceSnapshotReference,
  resolveEssenceForBuild,
} from '@aurevane/game-core/combat/essence'
import {
  finishPv1fTurn,
  pv1fCooldownForMatureSkill,
  readPv1fActionEconomy,
} from '@aurevane/game-core/combat/pv1f-action-economy'
import { StaleBattleVersionError } from '@aurevane/game-core/errors'
import {
  combatAbilityCooldown,
  readSkillCooldown,
} from '@aurevane/game-core/combat/skill-cooldowns'
import {
  resonanceSnapshotReference,
  resolveResonanceForPair,
} from '@aurevane/game-core/combat/resonance'
import { reattachStatDrivenCombatBridge } from '@aurevane/game-core/combat/stat-driven-combat'
import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import type {
  CharacterActiveBuildRecord,
  CharacterBuildRepository,
  CharacterCommittedBuildSnapshotRecord,
} from '@/server/character/character-build-service'

import {
  createBattleSessionService,
  projectBattleSnapshot,
  type BattleAuthoritativeEncounterState,
} from './battle-session-service'
import { startupEssence } from './battle-startup.test-utils'
import { createViewerSafeBattleLogService } from './battle-log-service'
import {
  deriveParticipantBattleViewerEntitlement,
  createSpectatorBattleViewerEntitlement,
} from './battle-viewer-entitlement'
import { createBattlePreviewService } from './battle-preview-service'
import { createBattleAbortService } from './battle-abort-service'
import {
  createCombatContentResolver,
  type CombatContentResolver,
} from '@/server/combat/combat-content-resolver'
import type {
  AbilityDefinition,
  AbilityBehavior,
} from '@aurevane/game-core/combat/combat-definition'
import { parseBattleIntentRequest } from '@aurevane/validation/combat/battle-session'
import { convertV5ResonanceToV2 } from '@aurevane/game-core/combat/resonance-v2'
import { resolveMatureSkillVersion } from '@aurevane/game-core/combat/mature-skills'

const USER_ID = '11111111-1111-4111-8111-111111111111'
const CHARACTER_ID = '22222222-2222-4222-8222-222222222222'
const SESSION_ID = '33333333-3333-4333-8333-333333333333'
const CREATED_AT = '2026-09-04T03:45:00.000Z'
const PLAYER_ID = `character:${CHARACTER_ID}`

it('pins an equipped Eye in a default PvE encounter and uses it for preview and commit', async () => {
  const eye = starlessEyeItems(2).find((item) => item.id === 'starless-eye-nytharoth')!
  const loadBattleEquipment = vi.fn(async (): Promise<BattleEquipmentCapture> => ({
    schemaVersion: 2,
    inventoryRevision: 4,
    consumptionPolicyVersion: 1,
    selectedSupport: { kind: 'basic', actionId: 'basic.recover' },
    equipment: [{ position: 'eye', ownedStackId: 'private-crown-stack', item: eye }],
  }))
  const builds = buildRepository(pureSnapshot())
  builds.repository.loadBattleEquipment = loadBattleEquipment
  const resolver = createCombatContentResolver({
    findCurrentSkill: async () => null,
    findSkillVersion: async () => null,
  })
  resolver.resolveCurrentItemDefinition = vi.fn(async () => eye)
  resolver.resolvePinnedItemDefinition = vi.fn(async () => eye)
  const battles = battleRepository()
  const service = createBattleSessionService({
    characters: characterRepository(),
    builds: builds.repository,
    battles: battles.repository,
    combatContentResolver: resolver,
  })
  const entry = {
    userId: USER_ID,
    characterId: CHARACTER_ID,
    idempotencyKey: '88888888-8888-4888-8888-888888888888',
  }
  const created = await service.createSession(entry)
  expect(created.snapshot.starlessCommands?.[0]).toMatchObject({
    combatantId: PLAYER_ID,
    command: {
      eye: 'nytharoth',
      name: 'Void Fracture',
      target: 'tile',
      cost: 50,
      artwork: expect.stringMatching(/starless-eye-nytharoth/),
    },
  })
  expect(JSON.stringify(created.snapshot)).not.toContain('private-crown-stack')

  const persisted = structuredClone(battles.record!.snapshot) as BattleAuthoritativeEncounterState
  const tile = persisted.tactical.tiles.find(
    (row) =>
      persisted.tactical.terrains.some(
        (terrain) => terrain.id === row.terrainId && terrain.traversalCost !== null,
      ) &&
      !persisted.tactical.placements.some(
        ({ position }) => position.x === row.position.x && position.y === row.position.y,
      ),
  )!
  const command = {
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    expectedBattleVersion: 1,
    intent: {
      kind: 'action' as const,
      actionId: STARLESS_AP_COMMAND,
      target: { kind: 'tile' as const, position: tile.position },
    },
  }
  battles.replaceSnapshot(persisted)
  loadBattleEquipment.mockRejectedValue(new Error('A running battle keeps its equipment capture.'))
  const preview = await createBattlePreviewService(battles.repository).previewIntent(command)
  expect(preview.preview).toMatchObject({
    legal: true,
    affectedTiles: [tile.position],
    actionEconomyBefore: 100,
    actionEconomyAfter: 50,
  })
  expect(battles.commitBattleIntent).not.toHaveBeenCalled()

  const committed = await service.submitIntent({ ...command, idempotencyKey: entry.idempotencyKey })
  expect(committed.snapshot.terrainOverlays).toContainEqual(
    expect.objectContaining({ kind: 'void', position: tile.position }),
  )
  expect(committed.snapshot.starlessCommands?.[0]?.command.name).toBe('Void Fracture')
  expect(committed.battleVersion).toBe(2)
  expect(loadBattleEquipment).toHaveBeenCalledOnce()
})

it('freezes same-Item hand roles through actual service quote, payment, rejection, replay and serialized viewer privacy', async () => {
  const healing = structuredClone(
    defaultBasicSkills().find((x) => x.id === 'basic.recover')!.ability,
  )
  Object.assign(healing.behaviors[0]!, {
    costs: [{ resource: 'ap', amount: 10 }],
    cooldown: null,
    requirements: null,
    effects: [{ id: 'heal', payload: { type: 'healing', recipient: 'actor', amount: 20 } }],
  })
  const item = itemFixture({
    id: 'test.tonic',
    name: 'Captured Tonic',
    itemClass: 'battle-item',
    inventoryCategory: 'battle-items',
    equipment: { slot: 'hand', hands: 1 },
    maximumStack: 99,
    battleUses: 2,
    ability: healing,
    actions: { use: { behaviorId: healing.behaviors[0]!.id, name: 'Drink' } },
    media: { artworkId: 'item.mender-salve.art.v1' },
  })
  const equipment: BattleEquipmentCapture = {
    schemaVersion: 1,
    inventoryRevision: 4,
    selectedSupport: { kind: 'basic', actionId: 'basic.recover' },
    equipment: ['main-hand', 'off-hand'].map((position) => ({
      position: position as 'main-hand' | 'off-hand',
      ownedStackId: 'private-owned-stack',
      item,
    })),
  }
  let current = item
  const resolver = createCombatContentResolver({
    findCurrentSkill: async () => null,
    findSkillVersion: async () => null,
  })
  resolver.resolveCurrentItemDefinition = vi.fn(async () => current)
  resolver.resolvePinnedItemDefinition = vi.fn(async () => item)
  const builds = buildRepository(pureSnapshot())
  builds.repository.loadBattleEquipment = async () => equipment
  const battles = battleRepository()
  const service = createBattleSessionService({
    characters: characterRepository(),
    builds: builds.repository,
    battles: battles.repository,
    combatContentResolver: resolver,
  })
  await service.createSession({
    userId: USER_ID,
    characterId: CHARACTER_ID,
    idempotencyKey: '88888888-8888-4888-8888-888888888888',
  })
  const creation = battles.createBattleSession.mock.calls[0]![0]
  let receiptVisible = true
  battles.repository.findBattleCreationReplay = vi.fn(async (input) => {
    expect(input.requestFingerprint).toBe(creation.requestFingerprint)
    if (!receiptVisible) {
      receiptVisible = true
      return null
    }
    return {
      battleSessionId: SESSION_ID,
      battleVersion: 1,
      snapshot: battles.record!.snapshot,
      createdAt: CREATED_AT,
    }
  })
  builds.repository.loadBattleEquipment = vi.fn(async () => {
    throw new Error('ITEM_BATTLE_ACTIVE')
  })
  resolver.resolveCurrentItemDefinition = vi.fn(async () => {
    throw new Error('Current catalogue changed')
  })
  expect(
    (
      await service.createSession({
        userId: USER_ID,
        characterId: CHARACTER_ID,
        idempotencyKey: '88888888-8888-4888-8888-888888888888',
      })
    ).replayed,
  ).toBe(true)
  expect(battles.createBattleSession).toHaveBeenCalledTimes(1)
  expect(builds.repository.loadBattleEquipment).not.toHaveBeenCalled()
  expect(resolver.resolveCurrentItemDefinition).not.toHaveBeenCalled()
  receiptVisible = false // The first request commits while the retry is preparing equipment.
  expect(
    (
      await service.createSession({
        userId: USER_ID,
        characterId: CHARACTER_ID,
        idempotencyKey: '88888888-8888-4888-8888-888888888888',
      })
    ).replayed,
  ).toBe(true)
  expect(builds.repository.loadBattleEquipment).toHaveBeenCalledOnce()
  expect(battles.createBattleSession).toHaveBeenCalledTimes(1)
  let state = battles.record!.snapshot as BattleAuthoritativeEncounterState
  state = {
    ...state,
    tactical: {
      ...state.tactical,
      battle: {
        ...state.tactical.battle,
        combatants: state.tactical.battle.combatants.map((x) =>
          x.id === PLAYER_ID ? { ...x, hp: x.maxHp - 100 } : x,
        ),
      },
    },
  }
  battles.replaceSnapshot(JSON.parse(JSON.stringify(state)))
  const intent = {
    kind: 'action' as const,
    actionId: 'item.test.tonic.main-hand.use',
    target: { kind: 'self' as const },
  }
  const request = {
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    expectedBattleVersion: 1,
    idempotencyKey: '99999999-9999-4999-8999-999999999999',
    intent,
  }
  const before = JSON.stringify(battles.record!.snapshot)
  const quoted = await createBattlePreviewService(battles.repository, resolver).previewIntent(
    request,
  )
  expect(quoted.preview).toMatchObject({ legal: true, actionEconomyCost: 10 })
  expect(JSON.stringify(battles.record!.snapshot)).toBe(before)
  for (const forged of [
    { ...intent, actionId: 'item.test.tonic.main-hand.support' },
    { ...intent, behaviorId: 'forged' },
    { ...intent, actionId: 'item.test.tonic.main-hand' },
  ]) {
    await expect(service.submitIntent({ ...request, intent: forged })).rejects.toMatchObject({
      code: 'INVALID_REQUEST',
    })
    expect(JSON.stringify(battles.record!.snapshot)).toBe(before)
  }
  current = {
    ...item,
    contentVersion: 2,
    name: 'Changed Tonic',
    enabled: false,
    qualityPoints: 100,
  }
  const committed = await service.submitIntent(request)
  const next = battles.record!.snapshot as BattleAuthoritativeEncounterState
  expect(next.tactical.battle.combatants.find((x) => x.id === PLAYER_ID)!.hp).toBe(
    state.tactical.battle.combatants.find((x) => x.id === PLAYER_ID)!.hp + 20,
  )
  expect(readPv1fActionEconomy(next)!.current).toBe(90)
  const saved = battles.commitBattleIntent.mock.calls[0]![0]
  const history = await createViewerSafeBattleLogService(
    {
      findBattleEvents: async () =>
        saved.events.map((event, eventIndex) => ({
          battleVersion: 2,
          eventIndex,
          event,
          createdAt: CREATED_AT,
        })),
    },
    {
      findBattleHistoryPrivacy: async () => ({
        viewer: deriveParticipantBattleViewerEntitlement(next.tactical.battle.combatants, [
          PLAYER_ID,
        ]),
        journals: [
          {
            ...saved.privacyJournal!,
            battleVersion: 2,
            actorCombatantId: PLAYER_ID,
            actorTeamId: next.tactical.battle.combatants.find((x) => x.id === PLAYER_ID)!.teamId,
            eventCount: saved.events.length,
          },
        ],
        buildAuthority: next.buildAuthority!,
        capturedAbilitySources: next.capturedAbilitySources,
      }),
    },
    resolver,
  ).getLog(USER_ID, SESSION_ID)
  expect(history.entries).toContainEqual(
    expect.objectContaining({
      actionContext: expect.objectContaining({
        name: 'Captured Tonic',
        contentVersion: 1,
        artworkKey: 'item.mender-salve.art.v1',
      }),
    }),
  )
  expect(formatBattleLogForClipboard(history.entries)).toContain('Captured Tonic')
  expect(JSON.stringify(history)).not.toMatch(
    /Changed Tonic|private-owned-stack|ownedStackId|remainingUses/,
  )

  expect(
    committed.snapshot.equipmentActions?.map((x) => [x.position, x.remainingUses, x.name]),
  ).toEqual([
    ['main-hand', 1, 'Captured Tonic'],
    ['off-hand', 2, 'Captured Tonic'],
  ])
  await expect(
    service.submitIntent({ ...request, idempotencyKey: '77777777-7777-4777-8777-777777777777' }),
  ).rejects.toBeInstanceOf(StaleBattleVersionError)
  battles.findBattleIntentReplay.mockResolvedValueOnce({
    battleSessionId: SESSION_ID,
    battleVersion: 2,
    snapshot: next,
    committedAt: CREATED_AT,
  })
  expect((await service.submitIntent(request)).replayed).toBe(true)
  expect(battles.commitBattleIntent).toHaveBeenCalledTimes(1)
  battles.replaceSnapshot(JSON.parse(JSON.stringify(next)))
  expect(
    (await service.getSession(USER_ID, SESSION_ID)).snapshot.equipmentActions?.[0]?.remainingUses,
  ).toBe(1)
  const viewers = [
    deriveParticipantBattleViewerEntitlement(next.tactical.battle.combatants, [PLAYER_ID]),
    deriveParticipantBattleViewerEntitlement(next.tactical.battle.combatants, ['recruit:p2-4-1']),
    createSpectatorBattleViewerEntitlement(),
  ]
  for (const [index, viewer] of viewers.entries()) {
    const serialized = JSON.stringify(projectBattleSnapshot(next, viewer))
    expect(serialized).not.toMatch(
      /private-owned-stack|ownedStackId|inventoryRevision|equipmentSkills|capturedAbilitySources|abilityRuntime|provenance.*grant/,
    )
    if (index > 0) expect(serialized).not.toMatch(/Captured Tonic|remainingUses|equipmentActions/)
  }
})

it('admits only the main weapon and selected Support, once per unit passive, and rejects source role forgery', async () => {
  const attack = equipmentTestSource({
    costs: [{ resource: 'ap', amount: 15 }],
    effects: [
      {
        id: 'hit',
        payload: {
          type: 'damage',
          recipient: 'primary-unit',
          amount: 12,
          scaling: { source: 'physical-power', coefficientBasisPoints: 6500 },
        },
      },
    ],
  }).definition.behaviors[0]!
  const support = {
    ...structuredClone(
      defaultBasicSkills().find((x) => x.id === 'basic.recover')!.ability.behaviors[0]!,
    ),
    id: 'mend',
  }
  const passive: AbilityBehavior = {
    id: 'passive',
    activation: 'ongoing',
    mode: 'modifier',
    classification: 'utility',
    targeting: null,
    costs: [],
    cooldown: null,
    requirements: null,
    effects: [
      {
        id: 'power',
        payload: { type: 'stat-bonus', recipient: 'actor', stat: 'physical-power', amount: 4 },
      },
    ],
  }
  const item = itemFixture({
    id: 'test.weapon',
    name: 'Captured Sword',
    itemClass: 'weapon',
    equipment: { slot: 'hand', hands: 1 },
    ability: { schemaVersion: 1, behaviors: [attack, support, passive] },
    actions: {
      attack: { behaviorId: attack.id, name: 'Cut' },
      support: { behaviorId: support.id, name: 'Mend' },
    },
    media: { artworkId: 'item.iron-shortsword.art.v1' },
  })
  const equipment: BattleEquipmentCapture = {
    schemaVersion: 1,
    inventoryRevision: 1,
    selectedSupport: {
      kind: 'equipment',
      position: 'main-hand',
      itemId: item.id,
      behaviorId: support.id,
    },
    equipment: ['main-hand', 'off-hand'].map((position) => ({
      position: position as 'main-hand' | 'off-hand',
      ownedStackId: `private-${position}`,
      item,
    })),
  }
  const resolver = createCombatContentResolver({
    findCurrentSkill: async () => null,
    findSkillVersion: async () => null,
  })
  resolver.resolveCurrentItemDefinition = vi.fn(async () => item)
  resolver.resolvePinnedItemDefinition = vi.fn(async () => item)
  const builds = buildRepository(pureSnapshot())
  builds.repository.loadBattleEquipment = async () => equipment
  const battles = battleRepository()
  const service = createBattleSessionService({
    characters: characterRepository(),
    builds: builds.repository,
    battles: battles.repository,
    combatContentResolver: resolver,
  })
  const request = {
    userId: USER_ID,
    characterId: CHARACTER_ID,
    idempotencyKey: '88888888-8888-4888-8888-888888888888',
  }
  resolver.resolveCurrentItemDefinition = vi.fn(async () => ({ ...item, name: 'Uncaptured edit' }))
  await expect(service.createSession(request)).rejects.toThrow('Prepared equipment')
  expect(battles.createBattleSession).not.toHaveBeenCalled()
  resolver.resolveCurrentItemDefinition = vi.fn(async () => item)
  const view = await service.createSession(request)
  const state = battles.record!.snapshot as BattleAuthoritativeEncounterState
  expect(combatStatBonus(state, PLAYER_ID, 'physical-power')).toBe(8)
  expect(state.capturedAbilitySources!.filter((x) => x.equipment)).toHaveLength(2)
  expect(view.snapshot.equipmentActions?.map((x) => x.actionId)).toEqual([
    'item.test.weapon.main-hand.attack',
    'item.test.weapon.main-hand.support',
  ])
  const ids = state
    .capturedAbilitySources!.filter((x) => x.ownerCombatantId === PLAYER_ID)
    .map((x) => x.abilityId)
  expect(ids).not.toContain('unarmed.basic')
  expect(ids).not.toContain('basic.recover')
  expect(view.snapshot.manualActionTargets?.map((x) => x.actionId)).toEqual([
    PV1F_BASIC_ATTACK_ID,
    'basic.move',
    'item.test.weapon.main-hand.support',
  ])
  const before = JSON.stringify(state)
  for (const actionId of [
    'item.test.weapon.off-hand.attack',
    'item.test.weapon.off-hand.support',
    'basic.recover',
    'unarmed.basic',
  ]) {
    await expect(
      service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: 1,
        idempotencyKey: crypto.randomUUID(),
        intent: { kind: 'action', actionId, target: { kind: 'self' } },
      }),
    ).rejects.toThrow()
    expect(JSON.stringify(battles.record!.snapshot)).toBe(before)
  }
  const selected = capturedBattleActionSource(
    state,
    state.buildAuthority,
    PLAYER_ID,
    PV1F_BASIC_ATTACK_ID,
  )!
  expect(selected.equipment?.roles).toEqual({ attack: 'strike', support: 'mend' })
  // PostgreSQL jsonb preserves values, not authored object-property order.
  const reorderJson = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(reorderJson)
      : value !== null && typeof value === 'object'
        ? Object.fromEntries(
            Object.entries(value)
              .reverse()
              .map(([key, child]) => [key, reorderJson(child)]),
          )
        : value
  expect(parseBattleBuildAuthoritySnapshot(reorderJson(state.buildAuthority))).not.toBeNull()
  battles.replaceSnapshot(reorderJson(state))
  expect((await service.getSession(USER_ID, SESSION_ID)).snapshot.equipmentActions).toEqual(
    view.snapshot.equipmentActions,
  )
  const fingerprintForgery = structuredClone(state.buildAuthority!)
  const tampered = JSON.parse(JSON.stringify(fingerprintForgery))
  tampered.combatants[0].extensions.equipmentSkills[0].equipment[0].item.name = 'Forged history'
  expect(parseBattleBuildAuthoritySnapshot(tampered)).toBeNull()
  const forged = structuredClone(state)
  const index = forged.capturedAbilitySources!.findIndex(
    (x) => x.sourceInstanceId === selected.sourceInstanceId,
  )
  const changed = {
    ...selected,
    equipment: { ...selected.equipment!, roles: { attack: 'mend', support: 'strike' } },
  }
  forged.capturedAbilitySources = forged.capturedAbilitySources!.map((x, i) =>
    i === index ? changed : x,
  )
  expect(() =>
    capturedBattleActionSource(forged, forged.buildAuthority, PLAYER_ID, PV1F_BASIC_ATTACK_ID),
  ).toThrow('exact admitted role')
  resolver.resolvePinnedItemDefinition = vi.fn(async () => ({
    ...item,
    name: 'Wrong pinned version',
  }))
  const other = battleRepository()
  await expect(
    createBattleSessionService({
      characters: characterRepository(),
      builds: builds.repository,
      battles: other.repository,
      combatContentResolver: resolver,
    }).createSession(request),
  ).rejects.toThrow('Pinned equipped Item')
  expect(other.createBattleSession).not.toHaveBeenCalled()
})

it('actual reference parser, preview and atomic CAS commit share plural geometry and a safe owner targeting DTO', async () => {
  const original = resolveEssenceForBuild('vanguard', null)!
  const targeting = {
    geometryVersion: 3 as const,
    categories: ['enemy', 'ground'] as const,
    maximumSelections: 3,
    kind: 'unit' as const,
    teamPolicy: 'enemy' as const,
    friendlyFire: 'enemies-only' as const,
    shape: { kind: 'single' as const },
    minimumRange: 0,
    maximumRange: 20,
    requiresLineOfSight: false,
    maximumElevationDifference: null,
  }
  const ability: AbilityDefinition = {
    schemaVersion: 1,
    behaviors: [
      {
        id: 'plural',
        activation: 'manual',
        mode: 'action',
        classification: 'attack',
        attackFamily: 'physical',
        costs: [
          { resource: 'ap', amount: 11 },
          { resource: 'mp', amount: 2 },
          { resource: 'hp', amount: 1 },
        ],
        cooldown: null,
        requirements: null,
        targeting,
        accuracy: { kind: 'fixed', chanceBasisPoints: 10000 },
        effects: [
          { id: 'hit', payload: { type: 'damage', recipient: 'affected-units', amount: 3 } },
        ],
      },
    ],
  }
  const published = {
    ...original,
    contentVersion: 77,
    skill: { ...original.skill, contentVersion: 77 },
    ability,
  }
  const resolver: CombatContentResolver = {
    resolveCurrentSkillDefinition: async (id) => resolveMatureSkillVersion(id),
    resolvePinnedSkillDefinition: async (id, version) => resolveMatureSkillVersion(id, version),
    resolveCurrentEssenceDefinition: async () => structuredClone(published),
    resolvePinnedEssenceDefinition: async () => structuredClone(published),
  }
  const battles = battleRepository()
  const service = createBattleSessionService({
    characters: characterRepository(),
    battles: battles.repository,
    builds: buildRepository(pureSnapshot()).repository,
    combatContentResolver: resolver,
  })
  const createdView = await service.createSession({
    userId: USER_ID,
    characterId: CHARACTER_ID,
    idempotencyKey: '88888888-8888-4888-8888-888888888888',
    battleHallRecordId: 'recruit-sparring',
    enemyCount: 2,
  })
  const state = battles.record!.snapshot as BattleAuthoritativeEncounterState
  const enemies = state.tactical.battle.combatants
    .filter(
      (unit) =>
        unit.teamId !==
        state.tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!.teamId,
    )
    .map((unit) => unit.id)
  expect(enemies).toHaveLength(2)
  expect(createdView.snapshot).toHaveProperty('manualActionTargets', [
    {
      ownerCombatantId: PLAYER_ID,
      actionId: original.essenceId,
      behaviorId: 'plural',
      classification: 'attack',
      dealsDamage: true,
      modifierRoot: {
        classification: 'attack',
        targetKind: 'unit',
        persistentGround: false,
        hasPrimaryRecipient: true,
      },
      target: targeting,
      costs: ability.behaviors[0]!.costs,
      cooldown: null,
      report: expect.objectContaining({
        rows: expect.arrayContaining([
          ['Cost', '11 AP / 2 MP / 1 HP'],
          ['Target Method', expect.stringContaining('Single [20]')],
        ]),
        effects: [
          expect.objectContaining({
            parts: expect.objectContaining({ label: 'Dmg', magnitude: '3' }),
            recipient: 'Targets',
          }),
        ],
        limits: [],
      }),
    },
  ])
  expect(projectBattleSnapshot(state, createSpectatorBattleViewerEntitlement())).toHaveProperty(
    'manualActionTargets',
    [],
  )
  const parsed = parseBattleIntentRequest({
    idempotencyKey: '99999999-9999-4999-8999-999999999999',
    expectedBattleVersion: 1,
    intent: {
      kind: 'action',
      actionId: original.essenceId,
      behaviorId: 'plural',
      target: {
        kind: 'selections',
        selections: enemies.map((combatantId) => ({ kind: 'unit', combatantId })),
      },
    },
  })!
  const before = JSON.stringify(battles.record!.snapshot)
  const preview = await createBattlePreviewService(battles.repository, resolver).previewIntent({
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    expectedBattleVersion: 1,
    intent: parsed.intent,
  })
  expect(preview.preview).toMatchObject({
    kind: 'action',
    legal: true,
    actionEconomyCost: 11,
    affectedCombatantIds: enemies.slice().sort(),
  })
  expect(JSON.stringify(battles.record!.snapshot)).toBe(before)
  const duplicate = {
    ...parsed.intent,
    target: {
      kind: 'selections' as const,
      selections: [
        { kind: 'unit' as const, combatantId: enemies[0]! },
        { kind: 'unit' as const, combatantId: enemies[0]! },
      ],
    },
  }
  await expect(
    service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '77777777-7777-4777-8777-777777777777',
      intent: duplicate,
    }),
  ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  await service.submitIntent({ userId: USER_ID, battleSessionId: SESSION_ID, ...parsed })
  const committed = battles.commitBattleIntent.mock.calls[0]![0]
  expect(
    committed.events
      .filter(
        (event): event is { event: 'damage_applied'; targetCombatantId: string } =>
          typeof event === 'object' &&
          event !== null &&
          'event' in event &&
          event.event === 'damage_applied',
      )
      .map((event) => event.targetCombatantId),
  ).toEqual(enemies.slice().sort())
  expect(
    committed.events.filter(
      (event) =>
        typeof event === 'object' &&
        event !== null &&
        'event' in event &&
        event.event === 'ap_spent',
    ),
  ).toHaveLength(1)
  expect(battles.commitBattleIntent).toHaveBeenCalledTimes(1)
  expect(JSON.stringify(preview)).not.toMatch(
    /accuracyRule|chanceBasisPoints|capturedAbilitySources|effectOrigin|abilityParticipants|modifierSuppressions/,
  )
})

it('actual practice abort retains the exact archived source and truth without startup activation or maintenance', async () => {
  const original = resolveEssenceForBuild('vanguard', null)!
  const ability: AbilityDefinition = {
    schemaVersion: 1,
    behaviors: [
      {
        id: 'maintained',
        activation: 'ongoing',
        mode: 'modifier',
        classification: 'attack',
        attackFamily: 'physical',
        costs: [],
        cooldown: null,
        requirements: null,
        targeting: null,
        effects: [
          {
            id: 'bonus',
            payload: { type: 'damage-bonus', recipient: 'actor', multiplierBasisPoints: 15000 },
          },
        ],
      },
      ...(['manual', 'automatic'] as const).map((activation) => ({
        id: activation === 'manual' ? 'heal' : 'initial',
        activation,
        mode: 'action' as const,
        classification: 'recovery' as const,
        costs: [{ resource: 'mp' as const, amount: 1 }],
        cooldown: null,
        activationLimits: ['once-per-battle' as const],
        requirements: null,
        targeting: {
          kind: 'self' as const,
          teamPolicy: 'self' as const,
          friendlyFire: 'allies-only' as const,
          shape: { kind: 'single' as const },
          minimumRange: 0,
          maximumRange: 0,
          requiresLineOfSight: false,
          maximumElevationDifference: null,
          maximumSelections: 1,
        },
        effects: [
          {
            id: 'heal',
            payload: { type: 'healing' as const, recipient: 'actor' as const, amount: 1 },
          },
        ],
      })),
    ],
  }
  const published = {
    ...original,
    contentVersion: 77,
    skill: { ...original.skill, contentVersion: 77 },
    ability,
  }
  const resolver: CombatContentResolver = {
    resolveCurrentSkillDefinition: async (id) => resolveMatureSkillVersion(id),
    resolvePinnedSkillDefinition: async (id, version) => resolveMatureSkillVersion(id, version),
    resolveCurrentEssenceDefinition: async () => structuredClone(published),
    resolvePinnedEssenceDefinition: async () => structuredClone(published),
  }
  const battles = battleRepository()
  const service = createBattleSessionService({
    characters: characterRepository(),
    battles: battles.repository,
    builds: buildRepository(pureSnapshot()).repository,
    combatContentResolver: resolver,
  })
  await service.createSession({
    userId: USER_ID,
    characterId: CHARACTER_ID,
    idempotencyKey: '88888888-8888-4888-8888-888888888888',
  })
  await service.submitIntent({
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    expectedBattleVersion: 1,
    idempotencyKey: '77777777-7777-4777-8777-777777777777',
    intent: {
      kind: 'action',
      actionId: original.essenceId,
      behaviorId: 'heal',
      target: { kind: 'self' },
    },
  })
  const created = battles.record!.snapshot as BattleAuthoritativeEncounterState
  expect(created.abilityRuntime!.usage).toHaveLength(2)
  expect(created.abilityRuntime!.conditionTruth).toHaveLength(1)
  expect(created.abilityRuntime!.maintained).toHaveLength(1)
  battles.replaceSnapshot(JSON.parse(JSON.stringify(created)))
  const view = await createBattleAbortService(battles.repository).abortPractice({
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    expectedBattleVersion: 2,
    idempotencyKey: '99999999-9999-4999-8999-999999999999',
  })
  const saved = battles.record!.snapshot as BattleAuthoritativeEncounterState
  expect(saved.tactical.battle.lifecycle).toBe('abandoned')
  expect(saved.capturedAbilitySources).toEqual(created.capturedAbilitySources)
  expect(saved.abilityRuntime!.maintained).toEqual([])
  expect(saved.abilityRuntime!.usage).toEqual(created.abilityRuntime!.usage)
  expect(saved.abilityRuntime!.conditionTruth).toEqual(created.abilityRuntime!.conditionTruth)
  expect(saved.buildAuthority).toEqual(created.buildAuthority)
  for (const key of Object.keys(created).filter(
    (key) => key.endsWith('PolicyVersion') || key === 'effectTimingPolicy',
  ))
    expect(saved[key as keyof typeof saved]).toEqual(created[key as keyof typeof created])
  expect(battles.commitBattleIntent).toHaveBeenCalledTimes(2)
  expect(battles.commitBattleIntent.mock.calls[1]![0].events).toEqual([
    expect.objectContaining({ event: 'battle_abandoned' }),
  ])
  expect(JSON.stringify(view)).not.toMatch(/capturedAbilitySources|abilityRuntime|sourceInstanceId/)
})

function characterRecord(): CharacterRecord {
  return {
    id: CHARACTER_ID,
    userId: USER_ID,
    slotIndex: 0,
    rulesVersion: 1,
    name: 'Wayfarer',
    nameKey: 'wayfarer',
    presentationId: 'androgynous',
    pronounPresetId: 'they_them',
    portraitRef: 'portrait.starter.wayfarer-01',
    starterAppearanceRef: 'appearance.starter.roadworn',
    foundationDisciplineId: 'vanguard',
    might: 6,
    finesse: 6,
    vitality: 6,
    agility: 6,
    intellect: 6,
    resolve: 6,
    level: 1,
    xp: 0,
    progressionCycle: 1,
    createdAt: CREATED_AT,
    cycleStartedAt: CREATED_AT,
    lastActiveAt: CREATED_AT,
  }
}

function pureSnapshot(): CharacterCommittedBuildSnapshotRecord {
  const essence = resolveEssenceForBuild('vanguard', null)
  if (!essence) throw new Error('Expected representative Vanguard Essence.')
  return {
    schemaVersion: 2,
    buildVersion: 7,
    primary: { disciplineId: 'vanguard', definitionVersion: 1, profileVersion: 1 },
    secondary: null,
    disciplineSkills: [],
    extensions: {
      resonance: null,
      essence: essenceSnapshotReference(essence),
      equipmentSkills: [],
      supernatural: null,
      prestige: null,
    },
  }
}

function mixedSnapshot(): CharacterCommittedBuildSnapshotRecord {
  const resonance = resolveResonanceForPair('vanguard', 'lifebinder')
  return {
    schemaVersion: 2,
    buildVersion: 8,
    primary: { disciplineId: 'vanguard', definitionVersion: 1, profileVersion: 1 },
    secondary: { disciplineId: 'lifebinder', definitionVersion: 1 },
    disciplineSkills: [],
    extensions: {
      resonance: resonance ? resonanceSnapshotReference(resonance) : null,
      essence: null,
      equipmentSkills: [],
      supernatural: null,
      prestige: null,
    },
  }
}

function activeBuildFor(
  snapshot: CharacterCommittedBuildSnapshotRecord,
): CharacterActiveBuildRecord {
  return {
    characterId: CHARACTER_ID,
    schemaVersion: 2,
    buildVersion: snapshot.buildVersion,
    primaryDefinition: {
      id: snapshot.primary.disciplineId,
      definitionVersion: snapshot.primary.definitionVersion,
      name: 'Vanguard',
      summary: 'Front-line pressure and durable physical control.',
      enabledForPrimary: true,
      enabledForSecondary: true,
    },
    primaryProfile: {
      disciplineId: snapshot.primary.disciplineId,
      profileVersion: snapshot.primary.profileVersion,
      statOffsets: {
        maxHp: 20,
        physicalPower: 2,
        armor: 5,
        ward: 1,
        initiative: -1,
      },
    },
    secondaryDefinition: snapshot.secondary
      ? {
          id: snapshot.secondary.disciplineId,
          definitionVersion: snapshot.secondary.definitionVersion,
          name: 'Lifebinder',
          summary: 'Mystic sustain and restorative control.',
          enabledForPrimary: true,
          enabledForSecondary: true,
        }
      : null,
    primaryAttunementLockedUntil: null,
    secondaryAttunementLockedUntil: null,
    attunementPolicy: {
      version: 2,
      primaryCooldownSeconds: 0,
      secondaryCooldownSeconds: 0,
    },
    serverNow: CREATED_AT,
    updatedAt: CREATED_AT,
  }
}

function characterRepository(): CharacterRepository {
  return {
    findByOwnerSlot: vi.fn(async () => characterRecord()),
    createBaseCharacter: vi.fn(async () => {
      throw new Error('Not used by the P3.6 battle authority test.')
    }),
  }
}

function buildRepository(initial: CharacterCommittedBuildSnapshotRecord) {
  let snapshot = initial
  const loadCommittedBuildSnapshot = vi.fn(async () => snapshot)
  const repository: CharacterBuildRepository = {
    findActiveBuild: vi.fn(async () => activeBuildFor(snapshot)),
    listDisciplines: vi.fn(async () => []),
    listLearnedSkills: vi.fn(async () => []),
    listEquippedDisciplineSkills: vi.fn(async () => []),
    loadCommittedBuildSnapshot,
    changeDisciplines: vi.fn(async () => {
      throw new Error('Not used by the P3.6 battle authority test.')
    }),
    saveSupportAction: vi.fn(async () => ({ buildVersion: 2, replayed: false })),
    saveDisciplineSkills: vi.fn(async () => {
      throw new Error('Not used by the P3.6 battle authority test.')
    }),
  }
  return {
    repository,
    loadCommittedBuildSnapshot,
    replace(next: CharacterCommittedBuildSnapshotRecord) {
      snapshot = next
    },
  }
}

function battleRepository() {
  let record: BattleSessionRecord | null = null
  const createBattleSession = vi.fn(async (input: CreateBattleSessionInput) => {
    const state = input.initialSnapshot as BattleAuthoritativeEncounterState
    record = {
      battleSessionId: SESSION_ID,
      battleId: input.battleId,
      battleVersion: 1,
      rulesVersion: input.rulesVersion,
      contentVersion: input.contentVersion,
      lifecycle: state.tactical.battle.lifecycle,
      snapshot: input.initialSnapshot,
      controlledCombatantIds: [PLAYER_ID],
      updatedAt: CREATED_AT,
    }
    return {
      replayed: false,
      result: {
        battleSessionId: SESSION_ID,
        battleVersion: 1,
        snapshot: input.initialSnapshot,
        createdAt: CREATED_AT,
      },
    }
  })
  const findBattleSession = vi.fn(async () => record)
  const findBattleIntentReplay = vi.fn<BattleSessionRepository['findBattleIntentReplay']>(
    async (): Promise<BattleSessionCommitRecord | null> => null,
  )
  const commitBattleIntent = vi.fn(async (input: CommitBattleIntentInput) => {
    if (!record) throw new Error('Expected an existing battle session.')
    record = {
      ...record,
      battleVersion: input.expectedBattleVersion + 1,
      snapshot: input.nextSnapshot,
      updatedAt: CREATED_AT,
    }
    return {
      replayed: false,
      result: {
        battleSessionId: input.battleSessionId,
        battleVersion: input.expectedBattleVersion + 1,
        snapshot: input.nextSnapshot,
        committedAt: CREATED_AT,
      },
    }
  })
  const repository: BattleSessionRepository = {
    createBattleSession,
    findBattleSession,
    findBattleIntentReplay,
    commitBattleIntent,
  }
  return {
    repository,
    createBattleSession,
    commitBattleIntent,
    findBattleIntentReplay,
    get record() {
      return record
    },
    replaceSnapshot(snapshot: unknown) {
      if (!record) throw new Error('Expected an existing battle session.')
      record = { ...record, snapshot }
    },
  }
}

function positionPlayerAdjacent(state: BattleAuthoritativeEncounterState) {
  const tactical = {
    ...state.tactical,
    placements: state.tactical.placements.map((placement) =>
      placement.combatantId === PLAYER_ID ? { ...placement, position: { x: 3, y: 1 } } : placement,
    ),
  }
  const deterministicBridge = {
    ...state.statBridge,
    combatants: state.statBridge.combatants.map((profile) =>
      profile.combatantId === PLAYER_ID
        ? { ...profile, accuracy: 10_000, criticalChance: 0 }
        : profile.combatantId === 'recruit:p2-4-1'
          ? { ...profile, evasion: 0 }
          : profile,
    ),
  }
  const base = reattachStatDrivenCombatBridge(
    createCombatEncounterState(tactical, state.statusState),
    deterministicBridge,
  )
  return state.buildAuthority ? { ...base, buildAuthority: state.buildAuthority } : base
}

it.each([1, 2])(
  'creates immutable published Essence behaviors and admits only supported selection count %i',
  async (maximumSelections) => {
    const original = structuredClone(resolveEssenceForBuild('vanguard', null)!)
    const ability: AbilityDefinition = {
      schemaVersion: 1,
      behaviors: [
        {
          id: 'strike',
          activation: 'manual',
          mode: 'action',
          classification: 'attack',
          attackFamily: 'physical',
          costs: [
            { resource: 'ap', amount: 11 },
            { resource: 'mp', amount: 2 },
            { resource: 'hp', amount: 1 },
          ],
          cooldown: null,
          requirements: null,
          targeting: { ...original.skill.target, maximumSelections },
          accuracy: { kind: 'fixed', chanceBasisPoints: 10000 },
          effects: [
            { id: 'hit', payload: { type: 'damage', recipient: 'primary-unit', amount: 3 } },
          ],
        },
        {
          id: 'extra',
          activation: 'manual',
          mode: 'modifier',
          classification: 'attack',
          attackFamily: 'physical',
          costs: [
            { resource: 'ap', amount: 7 },
            { resource: 'mp', amount: 1 },
            { resource: 'hp', amount: 2 },
          ],
          cooldown: null,
          requirements: null,
          targeting: null,
          effects: [
            { id: 'hit', payload: { type: 'damage', recipient: 'primary-unit', amount: 2 } },
          ],
        },
        {
          id: 'private-optional',
          activation: 'automatic',
          mode: 'modifier',
          classification: 'attack',
          attackFamily: 'physical',
          costs: [{ resource: 'ap', amount: 1000 }],
          cooldown: null,
          requirements: { kind: 'event', eventType: 'combat_action_used', phase: 'before' },
          targeting: null,
          effects: [
            { id: 'extra', payload: { type: 'damage', recipient: 'primary-unit', amount: 2 } },
          ],
        },
        {
          id: 'extra-z',
          activation: 'manual',
          mode: 'modifier',
          classification: 'attack',
          attackFamily: 'physical',
          costs: [],
          cooldown: null,
          requirements: null,
          targeting: null,
          effects: [
            { id: 'hit', payload: { type: 'damage', recipient: 'primary-unit', amount: 1 } },
          ],
        },
        {
          id: 'start',
          activation: 'automatic',
          mode: 'action',
          classification: 'recovery',
          costs: [{ resource: 'mp', amount: 1 }],
          cooldown: null,
          requirements: { kind: 'event', eventType: 'battle_started', phase: 'after' },
          targeting: {
            kind: 'self',
            teamPolicy: 'self',
            friendlyFire: 'allies-only',
            shape: { kind: 'single' },
            minimumRange: 0,
            maximumRange: 0,
            requiresLineOfSight: false,
            maximumElevationDifference: null,
            maximumSelections: 1,
          },
          effects: [{ id: 'heal', payload: { type: 'healing', recipient: 'actor', amount: 1 } }],
        },
      ],
    }
    let published = {
      ...original,
      contentVersion: 77,
      ability,
      skill: { ...original.skill, contentVersion: 77 },
    }
    const resolver: CombatContentResolver = {
      resolveCurrentSkillDefinition: async (id) => resolveMatureSkillVersion(id),
      resolvePinnedSkillDefinition: async (id, version) => resolveMatureSkillVersion(id, version),
      resolveCurrentEssenceDefinition: async () => structuredClone(published),
      resolvePinnedEssenceDefinition: async () => structuredClone(published),
    }
    const builds = buildRepository(pureSnapshot()),
      battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      battles: battles.repository,
      builds: builds.repository,
      combatContentResolver: resolver,
    })
    const createdView = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: '88888888-8888-4888-8888-888888888888',
    })
    const created = battles.record!.snapshot as BattleAuthoritativeEncounterState
    const startup = battles.createBattleSession.mock.calls[0]![0].startup!
    expect(startup.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ event: 'mp_spent', amount: 1 }),
        expect.objectContaining({ event: 'combat_action_used', actionId: original.essenceId }),
      ]),
    )
    expect(startup.startSnapshot).not.toHaveProperty('abilityRuntime')
    expect(startup.privacyJournal.commandVisibility).toEqual({ kind: 'public' })
    expect(created.capturedAbilitySources).toHaveLength(1)
    const source = created.capturedAbilitySources![0]!
    expect(source.sourceKind).toBe('essence')
    expect(source.contentVersion).toBe(77)
    expect(Object.isFrozen(source.definition)).toBe(true)
    if (maximumSelections === 1) {
      expect(createdView.snapshot).toHaveProperty('manualModifierAvailability', [
        expect.objectContaining({
          sourceInstanceId: source.sourceInstanceId,
          behaviorId: 'extra',
          name: 'extra',
          type: 'manual-modifier',
          costs: [
            { resource: 'ap', amount: 7 },
            { resource: 'mp', amount: 1 },
            { resource: 'hp', amount: 2 },
          ],
          ownerEligible: true,
          blockedReasons: [],
          requiresAction: true,
        }),
        expect.objectContaining({
          sourceInstanceId: source.sourceInstanceId,
          behaviorId: 'extra-z',
          costs: [],
          cooldown: null,
        }),
      ])
      for (const viewer of [
        deriveParticipantBattleViewerEntitlement(created.tactical.battle.combatants, [
          'recruit:p2-4-1',
        ]),
        createSpectatorBattleViewerEntitlement(),
      ]) {
        expect(projectBattleSnapshot(created, viewer)).toHaveProperty(
          'manualModifierAvailability',
          [],
        )
      }
      const inactive = {
        ...created,
        abilityRuntime: { ...created.abilityRuntime!, activeSourceIds: [] },
      }
      const owner = deriveParticipantBattleViewerEntitlement(created.tactical.battle.combatants, [
        PLAYER_ID,
      ])
      expect(projectBattleSnapshot(inactive, owner)).toHaveProperty(
        'manualModifierAvailability',
        [],
      )
      const malformed = JSON.parse(JSON.stringify(created))
      const malformedModifier = malformed.capturedAbilitySources[0].definition.behaviors.find(
        (behavior: { id: string }) => behavior.id === 'extra',
      ) as { costs?: unknown }
      delete malformedModifier.costs
      battles.replaceSnapshot(malformed)
      await expect(service.getSession(USER_ID, SESSION_ID)).rejects.toMatchObject({
        code: 'PERSISTENCE_UNAVAILABLE',
      })
      battles.replaceSnapshot(created)
      const blocked = {
        ...created,
        tactical: {
          ...created.tactical,
          battle: {
            ...created.tactical.battle,
            combatants: created.tactical.battle.combatants.map((row) =>
              row.id === PLAYER_ID
                ? {
                    ...row,
                    mp: 0,
                    hp: 1,
                    temporaryResources: row.temporaryResources.map((resource) =>
                      resource.key === 'pv1f.action-economy'
                        ? { ...resource, current: 0 }
                        : resource,
                    ),
                  }
                : row,
            ),
          },
        },
      }
      expect(projectBattleSnapshot(blocked, owner)).toHaveProperty(
        'manualModifierAvailability',
        expect.arrayContaining([
          expect.objectContaining({
            behaviorId: 'extra',
            ownerEligible: false,
            blockedReasons: ['insufficient-ap', 'insufficient-hp', 'insufficient-mp'],
          }),
        ]),
      )
      expect(JSON.stringify(createdView.snapshot)).not.toMatch(
        /capturedAbilitySources|abilityRuntime|accuracyRule|chanceBasisPoints|"definition":|conditionTruth|modifierSuppressions/,
      )
    }
    expect(created.tactical.battle.combatants.find((row) => row.id === PLAYER_ID)!.mp).toBe(
      created.tactical.battle.combatants.find((row) => row.id === PLAYER_ID)!.maxMp - 1,
    )
    const positioned = { ...created, tactical: positionPlayerAdjacent(created).tactical }
    battles.replaceSnapshot(JSON.parse(JSON.stringify(positioned)))
    published = {
      ...published,
      enabled: false,
      ability: {
        ...ability,
        behaviors: ability.behaviors.map((row) => ({
          ...row,
          costs: [{ resource: 'ap', amount: 99 }],
        })),
      },
    }
    const intent = {
      kind: 'action' as const,
      actionId: original.essenceId,
      behaviorId: 'strike',
      target: { kind: 'unit' as const, combatantId: 'recruit:p2-4-1' },
      manualModifiers: [
        { sourceInstanceId: source.sourceInstanceId, behaviorId: 'extra-z' },
        { sourceInstanceId: source.sourceInstanceId, behaviorId: 'extra' },
      ],
    }
    const before = JSON.stringify(battles.record!.snapshot)
    for (const manualModifiers of [
      [intent.manualModifiers[0]!, intent.manualModifiers[0]!],
      [{ sourceInstanceId: 'foreign.source', behaviorId: 'extra' }],
    ]) {
      await expect(
        service.submitIntent({
          userId: USER_ID,
          battleSessionId: SESSION_ID,
          expectedBattleVersion: 1,
          idempotencyKey: '11111111-9999-4999-8999-999999999999',
          intent: { ...intent, manualModifiers },
        }),
      ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
      expect(battles.commitBattleIntent).not.toHaveBeenCalled()
      expect(JSON.stringify(battles.record!.snapshot)).toBe(before)
    }
    const preview = await createBattlePreviewService(battles.repository, resolver).previewIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      intent,
    })
    expect(preview.preview).toMatchObject({
      kind: 'action',
      legal: true,
      actionEconomyCost: 18,
      mpCost: 3,
    })
    expect(JSON.stringify(preview)).not.toMatch(
      /effectOrigin|sourceInstanceId|abilityParticipants|sourceCommandVisibility|modifierSuppressions|private-optional/,
    )
    expect(JSON.stringify(battles.record!.snapshot)).toBe(before)
    await service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '99999999-9999-4999-8999-999999999999',
      intent,
    })
    const next = battles.record!.snapshot as BattleAuthoritativeEncounterState
    expect(readPv1fActionEconomy(next)!.current).toBe(82)
    expect(next.capturedAbilitySources![0]!.definition).toEqual(ability)
    expect(next.abilityRuntime!.nextCommandSequence).toBe(2)
    const committedInput = battles.commitBattleIntent.mock.calls[0]![0]
    expect(committedInput.events).toContainEqual(
      expect.objectContaining({
        event: 'combat_action_used',
        modifierSuppressions: [
          {
            sourceInstanceId: source.sourceInstanceId,
            abilityId: original.essenceId,
            contentVersion: 77,
            behaviorId: 'private-optional',
            reason: 'insufficient-ap',
          },
        ],
      }),
    )
    const safeHistory = await createViewerSafeBattleLogService(
      {
        findBattleEvents: async () =>
          committedInput.events.map((event, eventIndex) => ({
            battleVersion: 2,
            eventIndex,
            event,
            createdAt: CREATED_AT,
          })),
      },
      {
        findBattleHistoryPrivacy: async () => ({
          viewer: deriveParticipantBattleViewerEntitlement(next.tactical.battle.combatants, [
            PLAYER_ID,
          ]),
          journals: [
            {
              ...committedInput.privacyJournal!,
              battleVersion: 2,
              actorCombatantId: PLAYER_ID,
              actorTeamId: next.tactical.battle.combatants.find((row) => row.id === PLAYER_ID)!
                .teamId,
              eventCount: committedInput.events.length,
            },
          ],
          buildAuthority: next.buildAuthority!,
        }),
      },
    ).getLog(USER_ID, SESSION_ID)
    expect(JSON.stringify(safeHistory)).not.toMatch(
      /modifierSuppressions|private-optional|sourceInstanceId|abilityCommandFacts/,
    )
    battles.findBattleIntentReplay.mockImplementation(async (retry) =>
      retry.requestFingerprint === committedInput.requestFingerprint
        ? { battleSessionId: SESSION_ID, battleVersion: 2, snapshot: next, committedAt: CREATED_AT }
        : null,
    )
    const persistedBeforeReplay = JSON.stringify(battles.record!.snapshot)
    const replay = await service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '99999999-9999-4999-8999-999999999999',
      intent: { ...intent, manualModifiers: [...intent.manualModifiers].reverse() },
    })
    expect(replay.replayed).toBe(true)
    expect(battles.commitBattleIntent).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(battles.record!.snapshot)).toBe(persistedBeforeReplay)

    const publicView = await service.getSession(USER_ID, SESSION_ID)
    expect(JSON.stringify(publicView)).not.toMatch(
      /capturedAbilitySources|conditionTruth|accuracyRule|effectEligibleRecipientIds|abilityParticipants|modifierSuppressions|private-optional/,
    )
  },
)

it('projects startup Automatic children with their own Covert visibility through actual history DTOs', async () => {
  const original = structuredClone(resolveEssenceForBuild('vanguard', null)!)
  const self = {
    kind: 'self' as const,
    teamPolicy: 'self' as const,
    friendlyFire: 'allies-only' as const,
    shape: { kind: 'single' as const },
    minimumRange: 0,
    maximumRange: 0,
    requiresLineOfSight: false,
    maximumElevationDifference: null,
    maximumSelections: 1,
  }
  const base = {
    activation: 'automatic' as const,
    mode: 'action' as const,
    classification: 'utility' as const,
    costs: [],
    cooldown: null,
    requirements: { kind: 'event' as const, eventType: 'battle_started', phase: 'after' as const },
    targeting: self,
  }
  const ability: AbilityDefinition = {
    schemaVersion: 1,
    behaviors: [
      {
        ...base,
        id: 'a-hide',
        effects: [
          {
            id: 'covert',
            timing: 'instant',
            payload: { type: 'apply-status', recipient: 'actor', statusId: 'covert', stacks: 1 },
          },
        ],
      },
      {
        ...base,
        id: 'z-recover',
        classification: 'recovery',
        costs: [{ resource: 'mp', amount: 1 }],
        effects: [{ id: 'heal', payload: { type: 'healing', recipient: 'actor', amount: 1 } }],
      },
    ],
  }
  const published = {
    ...original,
    contentVersion: 77,
    ability,
    skill: { ...original.skill, contentVersion: 77 },
  }
  const resolver: CombatContentResolver = {
    resolveCurrentSkillDefinition: async (id) => resolveMatureSkillVersion(id),
    resolvePinnedSkillDefinition: async (id, version) => resolveMatureSkillVersion(id, version),
    resolveCurrentEssenceDefinition: async () => published,
    resolvePinnedEssenceDefinition: async () => published,
  }
  const battles = battleRepository()
  await createBattleSessionService({
    characters: characterRepository(),
    battles: battles.repository,
    builds: buildRepository(pureSnapshot()).repository,
    combatContentResolver: resolver,
  }).createSession({
    userId: USER_ID,
    characterId: CHARACTER_ID,
    idempotencyKey: '88888888-8888-4888-8888-888888888888',
  })
  const creation = battles.createBattleSession.mock.calls[0]![0]
  const startup = creation.startup!
  const state = creation.initialSnapshot as BattleAuthoritativeEncounterState
  const hiddenReceipts = startup.events.flatMap((event, eventIndex) =>
    (event as { sourceCommandVisibility?: unknown }).sourceCommandVisibility ? [eventIndex] : [],
  )
  expect(startup.events).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sourceCommandVisibility: expect.anything() }),
    ]),
  )
  expect(startup.privacyJournal.commandVisibility).toEqual({ kind: 'public' })
  for (const eventIndex of hiddenReceipts)
    expect(startup.privacyJournal.eventVisibilityOverrides).toContainEqual({
      eventIndex,
      visibility: {
        kind: 'team-only',
        teamId: state.tactical.battle.combatants.find((row) => row.id === PLAYER_ID)!.teamId,
      },
    })
  const records = startup.events.map((event, eventIndex) => ({
    battleVersion: 1,
    eventIndex,
    event,
    createdAt: CREATED_AT,
  }))
  const actorTeamId = state.tactical.battle.combatants.find((row) => row.id === PLAYER_ID)!.teamId
  const journal = {
    ...startup.privacyJournal,
    battleVersion: 1,
    actorCombatantId: PLAYER_ID,
    actorTeamId,
    eventCount: records.length,
  }
  const views = [
    deriveParticipantBattleViewerEntitlement(state.tactical.battle.combatants, [PLAYER_ID]),
    deriveParticipantBattleViewerEntitlement(state.tactical.battle.combatants, ['recruit:p2-4-1']),
    createSpectatorBattleViewerEntitlement(),
  ]
  for (const [index, viewer] of views.entries()) {
    const log = await createViewerSafeBattleLogService(
      { findBattleEvents: async () => records },
      {
        findBattleHistoryPrivacy: async () => ({
          viewer,
          journals: [journal],
          buildAuthority: state.buildAuthority,
        }),
      },
      resolver,
    ).getLog(USER_ID, SESSION_ID)
    expect(JSON.stringify(log)).not.toMatch(
      /effectOrigin|abilityParticipants|sourceCommandVisibility|sourceInstanceId|conditionTruth/,
    )
    expect(log.entries.filter((entry) => entry.eventType === 'combat_action_used')).toHaveLength(
      index === 0 ? 2 : 0,
    )
    expect(log.entries.filter((entry) => entry.eventType === 'mp_spent')).toHaveLength(
      index === 0 ? 1 : 0,
    )
    if (index === 0) expect(JSON.stringify(log)).toContain(original.essenceId)
    else {
      expect(JSON.stringify(log)).not.toContain('a-hide')
      expect(JSON.stringify(log)).not.toContain('z-recover')
      expect(log.entries.filter((entry) => entry.eventType === 'mp_spent')).toHaveLength(0)
    }
  }
})

it.each(['skill', 'resonance-v1', 'resonance-v2'] as const)(
  'routes actual published %s capture through create, pure preview, commit and JSON reconnect',
  async (kind) => {
    const self = {
      kind: 'self' as const,
      teamPolicy: 'self' as const,
      friendlyFire: 'allies-only' as const,
      shape: { kind: 'single' as const },
      minimumRange: 0,
      maximumRange: 0,
      requiresLineOfSight: false,
      maximumElevationDifference: null,
      maximumSelections: 1,
    }
    const ability: AbilityDefinition = {
      schemaVersion: 1,
      behaviors: [
        {
          id: 'restore',
          activation: 'manual',
          mode: 'action',
          classification: 'recovery',
          costs: [
            { resource: 'ap', amount: 12 },
            { resource: 'mp', amount: 2 },
          ],
          cooldown: null,
          activationLimits: ['once-per-battle'],
          requirements: null,
          targeting: self,
          effects: [{ id: 'heal', payload: { type: 'healing', recipient: 'actor', amount: 1 } }],
        },
      ],
    }
    const skill = {
      ...resolveMatureSkillVersion('vanguard.forceful-strike')!,
      contentVersion: 77,
      ability,
    }
    const builtin = resolveResonanceForPair('vanguard', 'lifebinder', 1)!
    let resonance = {
      ...(kind === 'resonance-v2' ? convertV5ResonanceToV2(builtin) : builtin),
      contentVersion: 77,
      ability,
    }
    let currentSkill = skill
    const build =
      kind === 'skill'
        ? {
            ...pureSnapshot(),
            disciplineSkills: [
              {
                slotIndex: 1 as const,
                skillId: skill.id,
                contentVersion: resolveMatureSkillVersion(skill.id)!.contentVersion,
                sourceDisciplineId: skill.sourceDisciplineId,
              },
            ],
          }
        : mixedSnapshot()
    const resolver: CombatContentResolver = {
      resolveCurrentSkillDefinition: async () => structuredClone(currentSkill),
      resolvePinnedSkillDefinition: async () => structuredClone(currentSkill),
      resolveCurrentResonanceDefinition: async () => structuredClone(resonance),
      resolvePinnedResonanceDefinition: async () => structuredClone(resonance),
    }
    if (kind === 'skill') {
      delete resolver.resolveCurrentResonanceDefinition
      delete resolver.resolvePinnedResonanceDefinition
    }
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      battles: battles.repository,
      builds: buildRepository(build).repository,
      combatContentResolver: resolver,
    })
    await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: '88888888-8888-4888-8888-888888888888',
    })
    const created = battles.record!.snapshot as BattleAuthoritativeEncounterState
    const source = created.capturedAbilitySources![0]!
    expect(source).toMatchObject({
      contentVersion: 77,
      sourceKind: kind === 'skill' ? 'discipline-skill' : 'resonance',
    })
    expect(Object.isFrozen(source.definition)).toBe(true)
    battles.replaceSnapshot(JSON.parse(JSON.stringify(created)))
    currentSkill = { ...currentSkill, enabled: false, ability: { ...ability, behaviors: [] } }
    resonance = { ...resonance, enabled: false, ability: { ...ability, behaviors: [] } }
    const intent = {
      kind: 'action' as const,
      actionId: source.abilityId,
      behaviorId: 'restore',
      target: { kind: 'self' as const },
    }
    const before = JSON.stringify(battles.record!.snapshot)
    const preview = await createBattlePreviewService(battles.repository, resolver).previewIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      intent,
    })
    expect(preview.preview).toMatchObject({ legal: true, mpCost: 2, actionEconomyCost: 12 })
    expect(JSON.stringify(battles.record!.snapshot)).toBe(before)
    await service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '99999999-9999-4999-8999-999999999999',
      intent,
    })
    const committed = battles.record!.snapshot as BattleAuthoritativeEncounterState
    expect(readPv1fActionEconomy(committed)!.current).toBe(88)
    expect(committed.capturedAbilitySources![0]!.definition).toEqual(ability)
    battles.replaceSnapshot(JSON.parse(JSON.stringify(committed)))
    const repeated = await createBattlePreviewService(battles.repository, resolver).previewIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 2,
      intent,
    })
    expect(repeated.preview.legal).toBe(false)
    expect(JSON.stringify(await service.getSession(USER_ID, SESSION_ID))).not.toMatch(
      /capturedAbilitySources|conditionTruth|effectOrigin|abilityParticipants/,
    )
  },
)

it.each([false, true])(
  'enrolls new PvE encounters in modular mechanics only with global timing authority (%s)',
  async (global) => {
    const policy = { version: 8, modes: {}, ...(global ? { tagAuthority: 'global' as const } : {}) }
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      battles: battles.repository,
      builds: buildRepository(pureSnapshot()).repository,
      readEffectTimingPolicy: async () => policy,
    })
    await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: '88888888-8888-4888-8888-888888888888',
    })
    const saved = battles.record!.snapshot as BattleAuthoritativeEncounterState
    expect(saved.effectTimingPolicy).toEqual(policy)
    expect(saved.modularSkillPolicyVersion).toBe(global ? 1 : undefined)
  },
)

describe('P3.6 battle Essence authority', () => {
  it.each(['pve', 'pvp'] as const)(
    'enforces persisted Essence cooldown through preview, recast and owner-turn readiness in %s',
    async (combatContext) => {
      const builds = buildRepository(pureSnapshot())
      const battles = battleRepository()
      const service = createBattleSessionService({
        characters: characterRepository(),
        battles: battles.repository,
        builds: builds.repository,
      })
      const preview = createBattlePreviewService(battles.repository)
      await service.createSession({
        userId: USER_ID,
        characterId: CHARACTER_ID,
        idempotencyKey: '88888888-8888-4888-8888-888888888888',
      })
      const spawned = battles.record!.snapshot as BattleAuthoritativeEncounterState
      battles.replaceSnapshot({
        ...positionPlayerAdjacent(spawned),
        buildAuthority: { ...spawned.buildAuthority!, combatContext },
      })
      const essence = resolveEssenceForBuild('vanguard', null)!
      const cooldown = pv1fCooldownForMatureSkill(essence.skill, combatContext)!
      const intent = {
        kind: 'action',
        actionId: essence.skill.id,
        target: { kind: 'unit', combatantId: 'recruit:p2-4-1' },
      } as const
      const castCommand = () => ({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: battles.record!.battleVersion,
        intent,
      })
      await service.submitIntent({
        ...castCommand(),
        idempotencyKey: '99999999-9999-4999-8999-999999999999',
      })

      for (const ticksRemaining of [4, 3, 2, 1]) {
        battles.replaceSnapshot(JSON.parse(JSON.stringify(battles.record!.snapshot)))
        const persisted = battles.record!.snapshot as BattleAuthoritativeEncounterState
        const actor = persisted.tactical.battle.combatants.find((c) => c.id === PLAYER_ID)!
        expect(readSkillCooldown(actor, cooldown)).toMatchObject({ active: true, ticksRemaining })
        expect((await preview.previewIntent(castCommand())).preview).toMatchObject({
          legal: false,
          issues: expect.arrayContaining([expect.objectContaining({ code: 'cooldown-active' })]),
        })
        const before = JSON.stringify(battles.record)
        await expect(
          service.submitIntent({
            ...castCommand(),
            idempotencyKey: `aaaaaaa${ticksRemaining}-aaaa-4aaa-8aaa-aaaaaaaaaaaa`,
          }),
        ).rejects.toMatchObject({
          code: 'INVALID_REQUEST',
          message: expect.stringContaining('cooling down'),
        })
        expect(JSON.stringify(battles.record)).toBe(before)
        await service.submitIntent({
          userId: USER_ID,
          battleSessionId: SESSION_ID,
          expectedBattleVersion: battles.record!.battleVersion,
          idempotencyKey: `bbbbbbb${ticksRemaining}-bbbb-4bbb-8bbb-bbbbbbbbbbbb`,
          intent: { kind: 'face', facing: 'east' },
        })
        const opponentTurn = battles.record!.snapshot as BattleAuthoritativeEncounterState
        // An opponent's legal final facing brings the clock to the next owner turn.
        const nextOwnerTurn = finishPv1fTurn(opponentTurn, 'west').state
        battles.replaceSnapshot({ ...nextOwnerTurn, buildAuthority: opponentTurn.buildAuthority })
      }
      const ready = battles.record!.snapshot as BattleAuthoritativeEncounterState
      expect(
        readSkillCooldown(
          ready.tactical.battle.combatants.find((c) => c.id === PLAYER_ID)!,
          cooldown,
        ),
      ).toMatchObject({ active: false, ticksRemaining: 0 })
      expect((await preview.previewIntent(castCommand())).preview).toMatchObject({ legal: true })
      await service.submitIntent({
        ...castCommand(),
        idempotencyKey: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
      })
      const reused = battles.record!.snapshot as BattleAuthoritativeEncounterState
      expect(
        readSkillCooldown(
          reused.tactical.battle.combatants.find((c) => c.id === PLAYER_ID)!,
          cooldown,
        ),
      ).toMatchObject({ active: true, ticksRemaining: 4 })
    },
  )

  it('pins the committed pure build and executes Essence through that battle-owned snapshot', async () => {
    const builds = buildRepository(pureSnapshot())
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      battles: battles.repository,
      builds: builds.repository,
    })

    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: '44444444-4444-4444-8444-444444444444',
    })
    expect(created.snapshot.buildAuthority).toMatchObject({
      schemaVersion: 1,
      combatContext: 'pve',
      combatants: [
        {
          combatantId: PLAYER_ID,
          characterId: CHARACTER_ID,
          buildVersion: 7,
          primary: { disciplineId: 'vanguard' },
          secondary: null,
          extensions: {
            essence: {
              essenceId: 'essence.vanguard.unbroken-strike',
              skillId: 'essence.vanguard.unbroken-strike',
            },
          },
        },
      ],
    })

    const persisted = battles.record?.snapshot as BattleAuthoritativeEncounterState | undefined
    if (!persisted) throw new Error('Expected the persisted battle snapshot.')
    battles.replaceSnapshot(positionPlayerAdjacent(persisted))

    const result = await service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '55555555-5555-4555-8555-555555555555',
      intent: {
        kind: 'action',
        actionId: 'essence.vanguard.unbroken-strike',
        target: { kind: 'unit', combatantId: 'recruit:p2-4-1' },
      },
    })

    const committed = battles.commitBattleIntent.mock.calls[0]?.[0]
    if (!committed) throw new Error('Expected the Essence battle commit.')
    const next = committed.nextSnapshot as BattleAuthoritativeEncounterState
    expect(readPv1fActionEconomy(next, PLAYER_ID)?.current).toBe(45)
    expect(next.tactical.battle.combatants.find((row) => row.id === 'recruit:p2-4-1')?.hp).toBe(110) // Physical Power now scales the pinned Essence before Armor mitigates each hit.
    expect(committed.events).toContainEqual(
      expect.objectContaining({
        event: 'skill_cooldown_started',
        actionId: 'essence.vanguard.unbroken-strike',
        ownerTurns: 3,
      }),
    )
    expect(committed.events).toContainEqual(
      expect.objectContaining({
        event: 'action_economy_spent',
        combatantId: PLAYER_ID,
        amount: 55,
        remaining: 45,
      }),
    )
    expect(result.snapshot.buildAuthority).toEqual(created.snapshot.buildAuthority)
  })

  it('does not ghost-bind a later Profile build when the battle reconnects', async () => {
    const builds = buildRepository(pureSnapshot())
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      battles: battles.repository,
      builds: builds.repository,
    })

    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: '66666666-6666-4666-8666-666666666666',
    })
    builds.replace(mixedSnapshot())

    const reconnected = await service.getSession(USER_ID, SESSION_ID)
    expect(builds.loadCommittedBuildSnapshot).toHaveBeenCalledTimes(1)
    expect(reconnected.snapshot.buildAuthority).toEqual(created.snapshot.buildAuthority)
    expect(reconnected.snapshot.buildAuthority?.combatants[0]?.extensions.essence?.essenceId).toBe(
      'essence.vanguard.unbroken-strike',
    )
  })

  it('pins no Essence for a mixed build and rejects fabricated Essence actions before commit', async () => {
    const builds = buildRepository(mixedSnapshot())
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      battles: battles.repository,
      builds: builds.repository,
    })

    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: '77777777-7777-4777-8777-777777777777',
    })
    expect(created.snapshot.buildAuthority?.combatants[0]?.extensions.essence).toBeNull()

    const before = battles.record?.snapshot as BattleAuthoritativeEncounterState | undefined
    if (!before) throw new Error('Expected the mixed battle snapshot.')
    expect(readPv1fActionEconomy(before, PLAYER_ID)?.current).toBe(100)

    await expect(
      service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: 1,
        idempotencyKey: '88888888-8888-4888-8888-888888888888',
        intent: {
          kind: 'action',
          actionId: 'essence.vanguard.unbroken-strike',
          target: { kind: 'unit', combatantId: 'recruit:p2-4-1' },
        },
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })

    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
    const after = battles.record?.snapshot as BattleAuthoritativeEncounterState | undefined
    expect(after ? readPv1fActionEconomy(after, PLAYER_ID)?.current : null).toBe(100)
  })
})

it.each(['recruit-sparring', 'guided-fundamentals'] as const)(
  'new %s sessions capture published Basics and the selected Support; resumed sessions retain old records',
  async (battleHallRecordId) => {
    const basics = defaultBasicSkills()
    let current = basics.map((row) =>
      row.id === 'basic.recover'
        ? {
            ...row,
            contentVersion: 2,
            ability: {
              ...row.ability,
              behaviors: row.ability.behaviors.map((behavior) => ({
                ...behavior,
                costs: [{ resource: 'ap' as const, amount: 35 }],
              })),
            },
          }
        : row,
    )
    const resolver: CombatContentResolver = {
      resolveCurrentSkillDefinition: async (id) => resolveMatureSkillVersion(id),
      resolvePinnedSkillDefinition: async (id, version) => resolveMatureSkillVersion(id, version),
      resolveCurrentBasicSkillDefinitions: async (ids) =>
        new Map(current.filter((row) => ids.includes(row.id)).map((row) => [row.id, row])),
    }
    const builds = buildRepository({ ...pureSnapshot(), supportActionId: 'basic.recover' }),
      battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      battles: battles.repository,
      builds: builds.repository,
      combatContentResolver: resolver,
    })
    const view = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      battleHallRecordId,
      idempotencyKey: '88888888-8888-4888-8888-888888888888',
    })
    expect(view.snapshot.starlessCommands?.[0]?.command.name).toBe(
      battleHallRecordId === 'recruit-sparring' ? 'Inspect' : undefined,
    )
    const captured = battles.record!.snapshot as BattleAuthoritativeEncounterState
    const basicSources = captured.capturedAbilitySources!.filter((row) => row.basic)
    expect(basicSources.map((row) => row.abilityId)).toEqual([
      'basic.move',
      'unarmed.basic',
      'basic.recover',
    ])
    expect(basicSources[2]!.contentVersion).toBe(2)
    expect(basicSources[2]!.definition.behaviors[0]!.costs).toEqual([
      { resource: 'ap', amount: 35 },
    ])
    expect(JSON.stringify(view)).not.toMatch(
      /capturedAbilitySources|sourceInstanceId|scalingBasisPoints/,
    )
    current = [...basics]
    battles.replaceSnapshot(JSON.parse(JSON.stringify(captured)))
    await service.getSession(USER_ID, SESSION_ID)
    const retained = battles.record!.snapshot as BattleAuthoritativeEncounterState
    expect(retained.capturedAbilitySources).toEqual(captured.capturedAbilitySources)
    battles.replaceSnapshot({
      ...retained,
      tactical: {
        ...retained.tactical,
        battle: {
          ...retained.tactical.battle,
          combatants: retained.tactical.battle.combatants.map((row) =>
            row.id === PLAYER_ID ? { ...row, hp: row.maxHp - 10 } : row,
          ),
        },
      },
    })
    await service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '99999999-9999-4999-8999-999999999999',
      intent: { kind: 'action', actionId: 'basic.recover', target: { kind: 'self' } },
    })
    const paid = battles.record!.snapshot as BattleAuthoritativeEncounterState
    expect(readPv1fActionEconomy(paid, PLAYER_ID)?.current).toBe(65)
    expect(paid.capturedAbilitySources).toEqual(captured.capturedAbilitySources)
  },
)

async function controlledServiceFixture(
  configured = false,
  overrides: Partial<AbilityBehavior> = {},
  modifiers: readonly AbilityBehavior[] = [],
  equipmentRoot = false,
) {
  const original = resolveEssenceForBuild('vanguard', null)!
  const ability: AbilityDefinition = {
    schemaVersion: 1,
    behaviors: [
      {
        id: 'controlled',
        activation: 'manual',
        mode: 'action',
        classification: 'utility',
        costs: [
          { resource: 'ap', amount: 11 },
          { resource: 'mp', amount: 2 },
          { resource: 'hp', amount: 1 },
        ],
        cooldown: null,
        requirements: null,
        targeting: {
          kind: 'self',
          teamPolicy: 'self',
          friendlyFire: 'allies-only',
          shape: { kind: 'single' },
          minimumRange: 0,
          maximumRange: 0,
          maximumElevationDifference: null,
          requiresLineOfSight: false,
          maximumSelections: 1,
        },
        effects: [
          {
            id: 'heal',
            timing: configured ? undefined : 'controlled',
            payload: { type: 'healing', recipient: 'actor', amount: 1 },
          },
        ],
        ...overrides,
      },
      ...modifiers,
    ],
  }
  const published = {
    ...original,
    contentVersion: 77,
    skill: { ...original.skill, contentVersion: 77 },
    ability,
  }
  const resolver: CombatContentResolver = {
    resolveCurrentSkillDefinition: async (id) => resolveMatureSkillVersion(id),
    resolvePinnedSkillDefinition: async (id, version) => resolveMatureSkillVersion(id, version),
    resolveCurrentEssenceDefinition: async () => structuredClone(published),
    resolvePinnedEssenceDefinition: async () => structuredClone(published),
  }
  const builds = buildRepository(pureSnapshot()).repository
  const controlledItem = itemFixture({
    id: 'test.controlled',
    itemClass: 'battle-item',
    inventoryCategory: 'battle-items',
    equipment: { slot: 'hand', hands: 1 },
    maximumStack: 99,
    battleUses: 2,
    ability: { schemaVersion: 1, behaviors: [ability.behaviors[0]!] },
    actions: { use: { behaviorId: 'controlled', name: 'Release' } },
  })
  if (equipmentRoot) {
    builds.loadBattleEquipment = async () => ({
      schemaVersion: 1,
      inventoryRevision: 1,
      selectedSupport: { kind: 'basic', actionId: 'basic.recover' },
      equipment: [
        { position: 'main-hand', ownedStackId: 'private-controlled', item: controlledItem },
      ],
    })
    resolver.resolveCurrentItemDefinition = async () => controlledItem
    resolver.resolvePinnedItemDefinition = async () => controlledItem
    resolver.resolveCurrentBasicSkillDefinitions = async () =>
      new Map(defaultBasicSkills().map((definition) => [definition.id, definition]))
  }
  const actionId = equipmentRoot ? 'item.test.controlled.main-hand.use' : original.essenceId
  const battles = battleRepository()
  const service = createBattleSessionService({
    characters: characterRepository(),
    battles: battles.repository,
    builds,
    combatContentResolver: resolver,
    ...(configured
      ? {
          readEffectTimingPolicy: async () => ({
            version: 12,
            modes: { healing: 'controlled' as const },
          }),
        }
      : {}),
  })
  await service.createSession({
    userId: USER_ID,
    characterId: CHARACTER_ID,
    idempotencyKey: '88888888-8888-4888-8888-888888888888',
  })
  function request(kind: 'ability-prime' | 'ability-cancel-prime', version: number) {
    const parsed = parseBattleIntentRequest({
      idempotencyKey: `99999999-9999-4999-8999-${String(version).padStart(12, '0')}`,
      expectedBattleVersion: version,
      intent: { kind, actionId, behaviorId: 'controlled' },
    })
    expect(parsed).not.toBeNull()
    return { ...parsed!, userId: USER_ID, battleSessionId: SESSION_ID }
  }
  const state = () => battles.record!.snapshot as BattleAuthoritativeEncounterState
  return { service, battles, request, state, actionId, modifierActionId: original.essenceId }
}

it.each([false, true])(
  'actual Controlled service pins Manual attachments across reload and rejects a changed release bundle without payment (Item=%s)',
  async (equipmentRoot) => {
    const modifier: AbilityBehavior = {
      id: 'bonus',
      activation: 'manual',
      mode: 'modifier',
      classification: 'attack',
      attackFamily: 'physical',
      costs: [
        { resource: 'ap', amount: 7 },
        { resource: 'mp', amount: 1 },
      ],
      cooldown: { key: 'bonus', ownerTurns: 2 },
      requirements: null,
      targeting: null,
      effects: [
        { id: 'extra-hit', payload: { type: 'damage', recipient: 'primary-unit', amount: 2 } },
      ],
    }
    const f = await controlledServiceFixture(
      false,
      {
        classification: 'attack',
        attackFamily: 'physical',
        targeting: {
          kind: 'unit',
          teamPolicy: 'enemy',
          friendlyFire: 'enemies-only',
          shape: { kind: 'single' },
          minimumRange: 0,
          maximumRange: 20,
          requiresLineOfSight: false,
          maximumElevationDifference: null,
          maximumSelections: 1,
        },
        effects: [
          {
            id: 'hit',
            timing: 'controlled',
            payload: { type: 'damage', recipient: 'primary-unit', amount: 3 },
          },
        ],
      },
      [modifier, { ...modifier, id: 'z-bonus', costs: [], cooldown: null }],
      equipmentRoot,
    )
    const source = f
      .state()
      .capturedAbilitySources!.find((source) => source.abilityId === f.modifierActionId)!
    const manualModifiers = [
      { sourceInstanceId: source.sourceInstanceId, behaviorId: 'bonus' },
      { sourceInstanceId: source.sourceInstanceId, behaviorId: 'z-bonus' },
    ]
    const initial = f.state()
    if (equipmentRoot) {
      const owner = (await f.service.getSession(USER_ID, SESSION_ID)).snapshot
      expect
        .soft(owner.equipmentActions?.[0])
        .toMatchObject({ unavailableReason: null, remainingUses: 2 })
      expect(
        owner.manualActionTargets?.find((row) => row.actionId === f.actionId)?.controlled,
      ).toMatchObject({ phase: 'unprimed', canPrime: true })
    }
    const primeRequest = parseBattleIntentRequest({
      idempotencyKey: '99999999-9999-4999-8999-000000000001',
      expectedBattleVersion: 1,
      intent: {
        kind: 'ability-prime',
        actionId: f.actionId,
        behaviorId: 'controlled',
        manualModifiers,
      },
    })
    expect(primeRequest).not.toBeNull()
    const primed = await f.service.submitIntent({
      ...primeRequest!,
      userId: USER_ID,
      battleSessionId: SESSION_ID,
    })
    expect(f.state().tactical).toEqual(initial.tactical)
    expect(
      primed.snapshot.manualActionTargets?.find((row) => row.actionId === f.actionId)?.controlled,
    ).toMatchObject({ phase: 'primed', manualModifiers })
    expect(JSON.stringify(primed.snapshot)).not.toMatch(
      /contentVersion.*extra-hit|capturedAbilitySources|abilityRuntime|chanceBasisPoints/,
    )
    f.battles.replaceSnapshot(JSON.parse(JSON.stringify(f.state())))
    await f.service.getSession(USER_ID, SESSION_ID)
    const committedPrime = f.battles.commitBattleIntent.mock.calls[0]![0]
    f.battles.findBattleIntentReplay.mockImplementation(async (retry) =>
      retry.requestFingerprint === committedPrime.requestFingerprint
        ? {
            battleSessionId: SESSION_ID,
            battleVersion: 2,
            snapshot: committedPrime.nextSnapshot,
            committedAt: CREATED_AT,
          }
        : null,
    )
    const replay = await f.service.submitIntent({
      ...primeRequest!,
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      intent: {
        kind: 'ability-prime',
        actionId: f.actionId,
        behaviorId: 'controlled',
        manualModifiers: [...manualModifiers].reverse(),
      },
    })
    expect(replay.replayed).toBe(true)
    await expect(
      f.service.submitIntent({
        ...primeRequest!,
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        intent: {
          kind: 'ability-prime',
          actionId: f.actionId,
          behaviorId: 'controlled',
          manualModifiers: [],
        },
      }),
    ).rejects.toThrow(StaleBattleVersionError)
    const before = JSON.stringify(f.state())
    const release = {
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      idempotencyKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      expectedBattleVersion: 2,
      intent: {
        kind: 'action' as const,
        actionId: f.actionId,
        behaviorId: 'controlled',
        target: { kind: 'unit' as const, combatantId: 'recruit:p2-4-1' },
      },
    }
    await expect(f.service.submitIntent(release)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
    expect(JSON.stringify(f.state())).toBe(before)
    expect(f.battles.commitBattleIntent).toHaveBeenCalledTimes(1)
    const quoted = await createBattlePreviewService(f.battles.repository).previewIntent({
      ...release,
      intent: { ...release.intent, manualModifiers },
    })
    expect(quoted.preview).toMatchObject({ legal: true, actionEconomyCost: 18 })
    const result = await f.service.submitIntent({
      ...release,
      intent: { ...release.intent, manualModifiers },
    })
    expect(result.battleVersion).toBe(3)
    expect(readPv1fActionEconomy(f.state(), PLAYER_ID)!.current).toBe(
      readPv1fActionEconomy(initial, PLAYER_ID)!.current - 18,
    )
    expect(f.state().abilityRuntime!.controlled!.primes).toEqual([])
    expect(f.battles.commitBattleIntent).toHaveBeenCalledTimes(2)
    if (equipmentRoot) {
      expect(result.snapshot.equipmentActions?.[0]?.remainingUses).toBe(1)
      const beforeCancel = structuredClone(f.state())
      const secondPrime = f.request('ability-prime', 3)
      if (secondPrime.intent.kind !== 'ability-prime') throw new Error('Expected a prime intent')
      const nextPrime = await f.service.submitIntent({
        ...secondPrime,
        intent: { ...secondPrime.intent, manualModifiers },
      })
      expect(nextPrime.snapshot.equipmentActions?.[0]).toMatchObject({
        unavailableReason: null,
        remainingUses: 1,
      })
      f.battles.replaceSnapshot(JSON.parse(JSON.stringify(f.state())))
      expect(
        (await f.service.getSession(USER_ID, SESSION_ID)).snapshot.manualActionTargets?.find(
          (row) => row.actionId === f.actionId,
        )?.controlled,
      ).toMatchObject({ phase: 'primed', canCancel: true, manualModifiers })
      const cancelled = await f.service.submitIntent(f.request('ability-cancel-prime', 4))
      expect(cancelled.snapshot.equipmentActions?.[0]?.remainingUses).toBe(1)
      expect(f.state().tactical).toEqual(beforeCancel.tactical)
      expect(f.state().abilityRuntime!.controlled!.primes).toEqual([])
    }
  },
)

it('projects a Controlled Item Rewind with its bound recipient through prime, reload and release', async () => {
  const f = await controlledServiceFixture(
    false,
    {
      targeting: {
        geometryVersion: 3,
        categories: ['enemy'],
        kind: 'unit',
        teamPolicy: 'enemy',
        friendlyFire: 'enemies-only',
        shape: { kind: 'single' },
        minimumRange: 0,
        maximumRange: 20,
        maximumElevationDifference: null,
        requiresLineOfSight: false,
        maximumSelections: 1,
      },
      effects: [
        {
          id: 'rewind',
          timing: 'controlled',
          payload: {
            type: 'return-to-turn-start',
            recipient: 'primary-unit',
            target: 'enemy',
            anchorMode: 'cast-position',
          },
        },
      ],
    },
    [],
    true,
  )
  const target = { kind: 'unit' as const, combatantId: 'recruit:p2-4-1' }
  const request = f.request('ability-prime', 1)
  if (request.intent.kind !== 'ability-prime') throw new Error('Expected a prime intent')
  const primed = await f.service.submitIntent({ ...request, intent: { ...request.intent, target } })
  expect(primed.snapshot.equipmentActions?.[0]).toMatchObject({
    unavailableReason: null,
    remainingUses: 2,
  })
  f.battles.replaceSnapshot(JSON.parse(JSON.stringify(f.state())))
  const restored = await f.service.getSession(USER_ID, SESSION_ID)
  expect(
    restored.snapshot.manualActionTargets?.find((row) => row.actionId === f.actionId)?.controlled,
  ).toMatchObject({ phase: 'primed', releaseTarget: target })
  const result = await f.service.submitIntent({
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    expectedBattleVersion: 2,
    idempotencyKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    intent: { kind: 'action', actionId: f.actionId, behaviorId: 'controlled', target },
  })
  expect(result.snapshot.equipmentActions?.[0]?.remainingUses).toBe(1)
  expect(readPv1fActionEconomy(f.state(), PLAYER_ID)!.current).toBe(89)
})

it.each([0, 10000])(
  'actual reference-only Controlled release persists secondary healing only for a confirmed hit: %s',
  async (chance) => {
    const { service, battles, request, state, actionId } = await controlledServiceFixture(false, {
      classification: 'attack',
      attackFamily: 'physical',
      accuracy: { kind: 'fixed', chanceBasisPoints: chance },
      targeting: {
        geometryVersion: 3,
        categories: ['enemy'],
        maximumSelections: 1,
        kind: 'unit',
        teamPolicy: 'enemy',
        friendlyFire: 'enemies-only',
        shape: { kind: 'single' },
        minimumRange: 0,
        maximumRange: 20,
        maximumElevationDifference: null,
        requiresLineOfSight: false,
      },
      effects: [
        { id: 'hit', payload: { type: 'damage', recipient: 'primary-unit', amount: 3 } },
        {
          id: 'heal',
          timing: 'controlled',
          payload: { type: 'healing', recipient: 'actor', amount: 17 },
        },
      ],
    })
    const positioned = positionPlayerAdjacent(state())
    const injured = {
      ...state(),
      tactical: {
        ...positioned.tactical,
        battle: {
          ...positioned.tactical.battle,
          combatants: positioned.tactical.battle.combatants.map((unit) =>
            unit.id === PLAYER_ID ? { ...unit, hp: unit.maxHp - 20 } : unit,
          ),
        },
      },
    }
    battles.replaceSnapshot(JSON.parse(JSON.stringify(injured)))
    const before = state().tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!
    const ap = readPv1fActionEconomy(state(), PLAYER_ID)!.current
    await service.submitIntent(request('ability-prime', 1))
    expect(state().tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)).toEqual(before)
    battles.replaceSnapshot(JSON.parse(JSON.stringify(state())))
    const parsed = parseBattleIntentRequest({
      idempotencyKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      expectedBattleVersion: 2,
      intent: {
        kind: 'action',
        actionId,
        behaviorId: 'controlled',
        target: { kind: 'unit', combatantId: 'recruit:p2-4-1' },
      },
    })
    expect(parsed).not.toBeNull()
    const result = await service.submitIntent({
      ...parsed!,
      userId: USER_ID,
      battleSessionId: SESSION_ID,
    })
    const after = state().tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!
    expect(result.battleVersion).toBe(3)
    expect(after.hp).toBe(before.hp - 1 + (chance ? 17 : 0))
    expect(after.mp).toBe(before.mp - 2)
    expect(readPv1fActionEconomy(state(), PLAYER_ID)!.current).toBe(ap - 11)
    expect(state().abilityRuntime!.controlled!.primes).toEqual([])
    expect(battles.commitBattleIntent).toHaveBeenCalledTimes(2)
    const events = battles.commitBattleIntent.mock.calls[1]![0].events as readonly {
      event: string
      hit?: boolean
    }[]
    expect(events).toContainEqual(
      expect.objectContaining({ event: 'combat_accuracy_resolved', hit: Boolean(chance) }),
    )
    expect(events.some((event) => event.event === 'healing_applied')).toBe(Boolean(chance))
  },
)

it('actual Controlled prime is free, privately persisted and reloadable before a single paid action release', async () => {
  const { service, battles, request, state, actionId } = await controlledServiceFixture()
  const before = state()
  const prime = await service.submitIntent(request('ability-prime', 1))
  expect(prime.battleVersion).toBe(2)
  expect(state().tactical).toEqual(before.tactical)
  expect(state().abilityRuntime!.usage).toEqual(before.abilityRuntime!.usage)
  expect(state().abilityRuntime!.controlled!.primes).toHaveLength(1)
  expect(battles.commitBattleIntent.mock.calls[0]![0].events).toEqual([])
  expect(JSON.stringify(prime.snapshot)).not.toMatch(/returnAnchor|sourceInstanceId|abilityRuntime/)
  battles.replaceSnapshot(JSON.parse(JSON.stringify(state())))
  await service.getSession(USER_ID, SESSION_ID)
  expect(state().abilityRuntime!.controlled!.primes).toHaveLength(1)
  const released = await service.submitIntent({
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    idempotencyKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    expectedBattleVersion: 2,
    intent: { kind: 'action', actionId, behaviorId: 'controlled', target: { kind: 'self' } },
  })
  expect(released.battleVersion).toBe(3)
  expect(state().abilityRuntime!.controlled!.primes).toEqual([])
  expect(readPv1fActionEconomy(state(), PLAYER_ID)!.current).toBe(
    readPv1fActionEconomy(before, PLAYER_ID)!.current - 11,
  )
  expect(state().tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!.mp).toBe(
    before.tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!.mp - 2,
  )
  const savedPrime = battles.commitBattleIntent.mock.calls[0]![0]
  battles.findBattleIntentReplay.mockResolvedValueOnce({
    battleSessionId: SESSION_ID,
    battleVersion: 2,
    snapshot: savedPrime.nextSnapshot,
    committedAt: CREATED_AT,
  })
  expect((await service.submitIntent(request('ability-prime', 1))).replayed).toBe(true)
  await expect(
    service.submitIntent({
      ...request('ability-prime', 1),
      idempotencyKey: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    }),
  ).rejects.toThrow(StaleBattleVersionError)
  expect(battles.commitBattleIntent).toHaveBeenCalledTimes(2)
})

it.each([false, true])(
  'Controlled cancel preserves payment and policy-specific reuse (current=%s)',
  async (current) => {
    const { service, battles, request, state } = await controlledServiceFixture()
    if (!current) {
      const historical = { ...state() }
      delete historical.abilityUsageLimitPolicyVersion
      battles.replaceSnapshot(historical)
    }
    const before = state().tactical
    await service.submitIntent(request('ability-prime', 1))
    await service.submitIntent(request('ability-cancel-prime', 2))
    expect(state().tactical).toEqual(before)
    expect(state().abilityRuntime!.controlled!.primes).toEqual([])
    expect(state().abilityRuntime!.controlled!.used).toHaveLength(1)
    if (current) {
      await service.submitIntent(request('ability-prime', 3))
      expect(state().tactical).toEqual(before)
      expect(state().abilityRuntime!.controlled!.primes).toHaveLength(1)
      expect(battles.commitBattleIntent).toHaveBeenCalledTimes(3)
    } else {
      await expect(service.submitIntent(request('ability-prime', 3))).rejects.toThrow(
        'controlled-prime-used',
      )
      expect(battles.commitBattleIntent).toHaveBeenCalledTimes(2)
    }
  },
)

it('Controlled state commands never masquerade as a final-turn targeting preview', async () => {
  const { battles, request, state } = await controlledServiceFixture()
  const before = JSON.stringify(state())
  const preview = createBattlePreviewService(battles.repository)
  await expect(preview.previewIntent(request('ability-prime', 1))).rejects.toMatchObject({
    code: 'INVALID_REQUEST',
  })
  expect(JSON.stringify(state())).toBe(before)
  expect(battles.commitBattleIntent).not.toHaveBeenCalled()
})

it('a service release with insufficient MP keeps the prime and never reaches persistence', async () => {
  const { service, battles, request, state, actionId } = await controlledServiceFixture()
  const initial = state()
  battles.replaceSnapshot({
    ...initial,
    tactical: {
      ...initial.tactical,
      battle: {
        ...initial.tactical.battle,
        combatants: initial.tactical.battle.combatants.map((unit) =>
          unit.id === PLAYER_ID ? { ...unit, mp: 0 } : unit,
        ),
      },
    },
  })
  await service.submitIntent(request('ability-prime', 1))
  const before = JSON.stringify(state())
  await expect(
    service.submitIntent({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      idempotencyKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      expectedBattleVersion: 2,
      intent: { kind: 'action', actionId, behaviorId: 'controlled', target: { kind: 'self' } },
    }),
  ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  expect(JSON.stringify(state())).toBe(before)
  expect(state().abilityRuntime!.controlled!.primes).toHaveLength(1)
  expect(battles.commitBattleIntent).toHaveBeenCalledTimes(1)
})

it('service priming rejects missing captured actions and Manual groups without spending or persisting', async () => {
  const { service, battles, request, state } = await controlledServiceFixture()
  const before = JSON.stringify(state())
  for (const reference of [{ actionId: 'foreign.skill' }, { behaviorId: 'missing' }]) {
    const command = request('ability-prime', 1)
    await expect(
      service.submitIntent({ ...command, intent: { ...command.intent, ...reference } }),
    ).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
  }
  expect(JSON.stringify(state())).toBe(before)
  expect(battles.commitBattleIntent).not.toHaveBeenCalled()
})

it('the actual battle service uses its pinned Controlled tag default without rewriting the captured definition', async () => {
  const { service, state, request, actionId } = await controlledServiceFixture(true)
  const source = state().capturedAbilitySources!.find((source) => source.abilityId === actionId)!
  expect(source.definition.behaviors[0]!.effects[0]!.timing).toBeUndefined()
  await service.submitIntent(request('ability-prime', 1))
  expect(state().abilityRuntime!.controlled!.primes).toHaveLength(1)
  await service.submitIntent({
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    idempotencyKey: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    expectedBattleVersion: 2,
    intent: { kind: 'action', actionId, behaviorId: 'controlled', target: { kind: 'self' } },
  })
  expect(state().abilityRuntime!.controlled!.primes).toEqual([])
  expect(
    state().capturedAbilitySources!.find((row) => row.abilityId === actionId)!.definition,
  ).toEqual(source.definition)
})

it('creates PvE from one catalogue generation even when separately read policy/current data have changed', async () => {
  const essence = startupEssence()
  const resolver = createCombatContentResolver({
    readCatalogueSnapshot: async () => ({
      token: 'a'.repeat(32),
      policy: { version: 8, tagAuthority: 'global', modes: {} },
      publications: [
        {
          id: 'captured-essence',
          contentKey: essence.essenceId,
          contentKind: 'essence',
          contentVersion: 77,
          definition: { ...essence },
          publishedBy: USER_ID,
          publishedAt: CREATED_AT,
        },
      ],
    }),
    findCurrentSkill: async () => {
      throw new Error('Cannot read a later current generation')
    },
    findCurrentContent: async () => {
      throw new Error('Cannot read a later current generation')
    },
    findSkillVersion: async () => null,
    findContentVersion: async () => null,
  })
  const battles = battleRepository()
  const service = createBattleSessionService({
    characters: characterRepository(),
    battles: battles.repository,
    builds: buildRepository(pureSnapshot()).repository,
    combatContentResolver: resolver,
    readEffectTimingPolicy: async () => {
      throw new Error('Cannot read a separate timing generation')
    },
  })
  await service.createSession({
    userId: USER_ID,
    characterId: CHARACTER_ID,
    idempotencyKey: '88888888-8888-4888-8888-888888888888',
  })
  const saved = battles.record!.snapshot as BattleAuthoritativeEncounterState
  expect(saved.effectTimingPolicy).toEqual({ version: 8, tagAuthority: 'global', modes: {} })
  expect(saved.modularSkillPolicyVersion).toBe(1)
  expect(saved.capturedAbilitySources).toContainEqual(
    expect.objectContaining({ abilityId: essence.essenceId, contentVersion: 77 }),
  )
})

describe('Players correction preparation uses actual PvE producer', () => {
  it.each(['source', 'build-version'] as const)(
    'rejects mixed %s before createBattleSession',
    async (kind) => {
      const { battleSourceHash } = await import('./battle-source-authority')
      const snapshot = {
        ...pureSnapshot(),
        sourceHash: kind === 'source' ? '0'.repeat(64) : battleSourceHash(characterRecord()),
      }
      const builds = buildRepository(snapshot)
      if (kind === 'build-version')
        builds.repository.findActiveBuild = vi.fn(async () => ({
          ...activeBuildFor(snapshot),
          buildVersion: snapshot.buildVersion - 1,
        }))
      const battles = battleRepository()
      const service = createBattleSessionService({
        characters: characterRepository(),
        builds: builds.repository,
        battles: battles.repository,
      })
      await expect(
        service.createSession({
          userId: USER_ID,
          characterId: CHARACTER_ID,
          idempotencyKey: '88888888-8888-4888-8888-888888888888',
        }),
      ).rejects.toMatchObject({ code: 'STALE_VERSION' })
      expect(battles.createBattleSession).not.toHaveBeenCalled()
    },
  )
  it('persists coherent source capture but excludes it recursively from the public view', async () => {
    const { battleSourceHash } = await import('./battle-source-authority')
    const sourceHash = battleSourceHash(characterRecord())
    const builds = buildRepository({ ...pureSnapshot(), sourceHash })
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      builds: builds.repository,
      battles: battles.repository,
    })
    const view = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: '88888888-8888-4888-8888-888888888888',
    })
    expect(
      (battles.record!.snapshot as BattleAuthoritativeEncounterState).buildAuthority?.combatants[0]
        ?.sourceHash,
    ).toBe(sourceHash)
    expect(JSON.stringify(view)).not.toContain('sourceHash')
  })
})

it.each([false, true])(
  'actual Reversal preparation atomically pays once, survives reload/retry and cannot refund or manually release (Item=%s)',
  async (equipmentRoot) => {
    const f = await controlledServiceFixture(
      false,
      {
        costs: [
          { resource: 'ap', amount: 50 },
          { resource: 'mp', amount: 5 },
          { resource: 'hp', amount: 1 },
        ],
        cooldown: { key: 'test.reversal-service', ownerTurns: 3 },
        effects: [
          {
            id: 'reversal',
            timing: 'controlled',
            payload: {
              type: 'reversal',
              recipient: 'actor',
              version: 1,
              family: 'physical',
              reflectionBasisPoints: 10000,
              attackerMaxHpCapBasisPoints: 2000,
              defenderMaxHpCapBasisPoints: 2500,
            },
          },
        ],
      },
      [],
      equipmentRoot,
    )
    if (equipmentRoot)
      expect(
        (await f.service.getSession(USER_ID, SESSION_ID)).snapshot.equipmentActions?.[0]
          ?.unavailableReason,
      ).toBeNull()
    const before = structuredClone(f.state())
    const beforeOwner = before.tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!
    const prepared = await f.service.submitIntent(f.request('ability-prime', 1))
    const owner = f.state().tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!
    expect(readPv1fActionEconomy(f.state(), PLAYER_ID)?.current).toBe(
      readPv1fActionEconomy(before, PLAYER_ID)!.current - 50,
    )
    expect(owner.mp).toBe(beforeOwner.mp - 5)
    expect(owner.hp).toBe(beforeOwner.hp - 1)
    const source = capturedBattleActionSource(
      before,
      before.buildAuthority,
      PLAYER_ID,
      f.actionId,
      'controlled',
    )!
    const behavior = source.definition.behaviors.find((row) => row.id === 'controlled')!
    const cooldown = combatAbilityCooldown(before, source, behavior.cooldown)!
    expect(readSkillCooldown(owner, cooldown).active).toBe(true)
    expect(f.state().abilityRuntime?.controlled?.primes).toHaveLength(1)
    expect(JSON.stringify(prepared.snapshot)).not.toMatch(
      /reversalState|offensiveTurns|preparedTurnNumber|reversalPreparation/,
    )
    if (equipmentRoot)
      expect(prepared.snapshot.equipmentActions?.[0]).toMatchObject({
        remainingUses: 1,
        unavailableReason: null,
      })
    const saved = f.battles.commitBattleIntent.mock.calls[0]![0]
    const events = saved.events as readonly { event: string }[]
    for (const event of [
      'ap_spent',
      'mp_spent',
      'hp_spent',
      'skill_cooldown_started',
      'combat_action_used',
      'reversal_prepared',
    ])
      expect(events.filter((row) => row.event === event)).toHaveLength(1)
    f.battles.replaceSnapshot(JSON.parse(JSON.stringify(f.state())))
    const paid = JSON.stringify(f.state().tactical)
    await f.service.getSession(USER_ID, SESSION_ID)
    expect(JSON.stringify(f.state().tactical)).toBe(paid)
    f.battles.findBattleIntentReplay.mockResolvedValueOnce({
      battleSessionId: SESSION_ID,
      battleVersion: 2,
      snapshot: saved.nextSnapshot,
      committedAt: CREATED_AT,
    })
    expect((await f.service.submitIntent(f.request('ability-prime', 1))).replayed).toBe(true)
    expect(f.battles.commitBattleIntent).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(f.state().tactical)).toBe(paid)
    await f.service.submitIntent(f.request('ability-cancel-prime', 2))
    expect(JSON.stringify(f.state().tactical)).toBe(paid)
    expect(f.state().reversalState?.strain).toHaveLength(1)
    await expect(
      f.service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        idempotencyKey: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
        expectedBattleVersion: 3,
        intent: {
          kind: 'action',
          actionId: f.actionId,
          behaviorId: 'controlled',
          target: { kind: 'self' },
        },
      }),
    ).rejects.toThrow()
    expect(f.battles.commitBattleIntent).toHaveBeenCalledTimes(2)
    expect(JSON.stringify(f.state().tactical)).toBe(paid)
  },
)

it('practice termination ends an armed Reversal with its normal receipt and preserves paid resources', async () => {
  const f = await controlledServiceFixture(false, {
    costs: [
      { resource: 'ap', amount: 50 },
      { resource: 'mp', amount: 5 },
    ],
    effects: [
      {
        id: 'reversal',
        timing: 'controlled',
        payload: {
          type: 'reversal',
          recipient: 'actor',
          version: 1,
          family: 'physical',
          reflectionBasisPoints: 10000,
          attackerMaxHpCapBasisPoints: 2000,
          defenderMaxHpCapBasisPoints: 2500,
        },
      },
    ],
  })
  await f.service.submitIntent(f.request('ability-prime', 1))
  const paidMp = f.state().tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!.mp
  await createBattleAbortService(f.battles.repository).abortPractice({
    userId: USER_ID,
    battleSessionId: SESSION_ID,
    expectedBattleVersion: 2,
    idempotencyKey: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  })
  expect(f.state().tactical.battle.lifecycle).toBe('abandoned')
  expect(f.state().reversalState?.armed).toEqual([])
  expect(f.state().reversalState?.strain).toHaveLength(1)
  expect(f.state().abilityRuntime?.controlled?.primes).toEqual([])
  expect(f.state().tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!.mp).toBe(
    paidMp,
  )
  expect(f.battles.commitBattleIntent.mock.calls[1]![0].events).toContainEqual(
    expect.objectContaining({ event: 'reversal_ended', reason: 'battle-ended' }),
  )
})

it.each(['weapon-recovery', 'empty-mp', 'passive-pilfer', 'equipment-support'] as const)(
  'completes all Guided Fundamentals criteria through admitted %s actions after reload',
  async (loadout) => {
    const catalogue = starterItemDefinitions()
    const item = (id: string) => catalogue.find((row) => row.id === id)!
    const supportActionId =
      loadout === 'empty-mp'
        ? 'basic.recover.mp'
        : loadout === 'passive-pilfer'
          ? 'basic.pilfer'
          : 'basic.recover'
    const equipment: BattleEquipmentCapture = {
      schemaVersion: 1,
      inventoryRevision: 4,
      selectedSupport:
        loadout === 'equipment-support'
          ? {
              kind: 'equipment',
              position: 'main-hand',
              itemId: 'tower-shield',
              behaviorId: 'guard',
            }
          : { kind: 'basic', actionId: supportActionId },
      equipment:
        loadout === 'empty-mp'
          ? []
          : [
              {
                position: loadout === 'passive-pilfer' ? 'boots' : 'main-hand',
                ownedStackId: 'private-guided-stack',
                item: item(
                  loadout === 'weapon-recovery'
                    ? 'iron-shortsword'
                    : loadout === 'passive-pilfer'
                      ? 'trailbound-boots'
                      : 'tower-shield',
                ),
              },
            ],
    }
    const savedEquipment = structuredClone(equipment)
    const builds = buildRepository({ ...pureSnapshot(), supportActionId })
    builds.repository.loadBattleEquipment = async () => equipment
    const resolver = createCombatContentResolver({
      findCurrentSkill: async () => null,
      findSkillVersion: async () => null,
    })
    resolver.resolveCurrentItemDefinition = async (id) => item(id)
    resolver.resolvePinnedItemDefinition = async (id) => item(id)
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      builds: builds.repository,
      battles: battles.repository,
      combatContentResolver: resolver,
      readElevationPolicy: async () => ({
        version: 2,
        model: 'independent-highest',
        level1BasisPoints: 0,
        level2BasisPoints: 0,
        level3BasisPoints: 0,
      }),
    })
    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      battleHallRecordId: 'guided-fundamentals',
      idempotencyKey: '88888888-8888-4888-8888-888888888888',
    })
    let state = battles.record!.snapshot as BattleAuthoritativeEncounterState
    expect(
      state.capturedAbilitySources!.filter((source) => source.abilityId === 'basic.recover'),
    ).toHaveLength(1)
    expect(
      created.snapshot.basicActions?.some((source) => source.actionId === 'basic.recover'),
    ).toBe(true)
    const frozenSources = structuredClone(state.capturedAbilitySources)
    // Use a legal short approach to the exercise opponent; all accomplishments below are real service commits.
    const enemyId = state.tactical.battle.combatants.find((unit) => unit.id !== PLAYER_ID)!.id
    state = {
      ...state,
      tactical: {
        ...state.tactical,
        placements: state.tactical.placements.map((placement) => ({
          ...placement,
          position: placement.combatantId === PLAYER_ID ? { x: 2, y: 1 } : { x: 4, y: 1 },
        })),
        battle: {
          ...state.tactical.battle,
          combatants: state.tactical.battle.combatants.map((unit) =>
            unit.id === PLAYER_ID ? { ...unit, hp: unit.maxHp - 20 } : unit,
          ),
        },
      },
    }
    battles.replaceSnapshot(JSON.parse(JSON.stringify(state)))
    let extraEvents: { event: string; actorId: string; actionId: string }[] = []
    const historyRepository = {
      ...battles.repository,
      findBattleEvents: async () => [
        ...extraEvents.map((event, eventIndex) => ({
          battleVersion: 1,
          eventIndex,
          event,
          createdAt: CREATED_AT,
        })),
        ...battles.commitBattleIntent.mock.calls.flatMap(([input]) =>
          input.events.map((event, eventIndex) => ({
            battleVersion: input.expectedBattleVersion + 1,
            eventIndex,
            event,
            createdAt: CREATED_AT,
          })),
        ),
      ],
    }
    const completion = createGuidedTrainingCompletionService(historyRepository)
    extraEvents = [
      'item.forged.main-hand.attack',
      'item.iron-shortsword.off-hand.attack',
      'item.tower-shield.main-hand.support',
    ].map((actionId) => ({ event: 'combat_action_used', actorId: PLAYER_ID, actionId }))
    if (loadout === 'weapon-recovery' || loadout === 'equipment-support')
      extraEvents.push({
        event: 'combat_action_used',
        actorId: PLAYER_ID,
        actionId: PV1F_BASIC_ATTACK_ID,
      })
    expect((await completion.getProgress(USER_ID, SESSION_ID)).attack).toBe(false)
    extraEvents = []
    const submit = (intent: Parameters<typeof service.submitIntent>[0]['intent']) =>
      service.submitIntent({
        userId: USER_ID,
        battleSessionId: SESSION_ID,
        expectedBattleVersion: battles.record!.battleVersion,
        idempotencyKey: `99999999-9999-4999-8999-${String(battles.record!.battleVersion).padStart(12, '0')}`,
        intent,
      })
    await submit({
      kind: 'move',
      path: [
        { x: 2, y: 1 },
        { x: 3, y: 1 },
      ],
    })
    await submit({
      kind: 'action',
      actionId: PV1F_BASIC_ATTACK_ID,
      target: { kind: 'unit', combatantId: enemyId },
    })
    expect((await completion.getProgress(USER_ID, SESSION_ID)).attack).toBe(true)
    const hp = (
      battles.record!.snapshot as BattleAuthoritativeEncounterState
    ).tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!.hp
    await submit({ kind: 'action', actionId: 'basic.recover', target: { kind: 'self' } })
    expect(
      (
        battles.record!.snapshot as BattleAuthoritativeEncounterState
      ).tactical.battle.combatants.find((unit) => unit.id === PLAYER_ID)!.hp,
    ).toBeGreaterThan(hp)
    await submit({ kind: 'face', facing: 'east' })
    battles.replaceSnapshot(JSON.parse(JSON.stringify(battles.record!.snapshot)))
    await service.getSession(USER_ID, SESSION_ID)
    expect(await completion.getProgress(USER_ID, SESSION_ID)).toEqual({
      move: true,
      attack: true,
      guard: true,
      facing: true,
    })
    expect(
      (battles.record!.snapshot as BattleAuthoritativeEncounterState).capturedAbilitySources,
    ).toEqual(frozenSources)
    expect(equipment).toEqual(savedEquipment)
    expect(
      (battles.record!.snapshot as BattleAuthoritativeEncounterState).buildAuthority!.combatants[0]!
        .supportActionId,
    ).toBe(supportActionId)
    expect(JSON.stringify(await service.getSession(USER_ID, SESSION_ID))).not.toMatch(
      /private-guided-stack|ownedStackId|capturedAbilitySources/,
    )
    await completion.complete({
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      idempotencyKey: '77777777-7777-4777-8777-777777777777',
    })
    expect(
      (battles.record!.snapshot as BattleAuthoritativeEncounterState).tactical.battle.lifecycle,
    ).toBe('completed')
    expect(
      (
        await completion.complete({
          userId: USER_ID,
          battleSessionId: SESSION_ID,
          idempotencyKey: '77777777-7777-4777-8777-777777777777',
        })
      ).replayed,
    ).toBe(true)
  },
)

it.each([
  ['controlled', 'current'],
  ['delayed', 'current'],
  ['controlled', 'retained'],
  ['delayed', 'retained'],
] as const)(
  'pins genuine Item information to the captured global %s policy for %s definitions after current policy changes',
  async (timing, definitionKind) => {
    const current = starterItemDefinitions().find((item) => item.id === 'mender-salve')!
    expect(current.ability!.behaviors[0]!.effects[0]!.timing).toBeUndefined()
    const salve =
      definitionKind === 'current'
        ? current
        : (JSON.parse(
            readFileSync(
              new URL(
                '../../../../../docs/verification/2026-11-05-item-description-successors.json',
                import.meta.url,
              ),
              'utf8',
            ),
          ).auditedCatalogue.find((row: { itemId: string }) => row.itemId === 'mender-salve')
            .effectiveDefinition as typeof current)
    if (definitionKind === 'retained') {
      expect(salve.contentVersion).toBe(3)
      expect(salve.ability!.behaviors[0]!.effects[0]!.timing).toBe('instant')
    }
    const capturedPolicy: CombatEffectTimingPolicy = {
      version: 12,
      tagAuthority: 'global',
      modes: { healing: timing },
    }
    let currentPolicy = capturedPolicy
    let currentTags = [
      {
        contentKey: 'tag.hp-recovery',
        contentVersion: 6,
        tagId: 'hp-recovery',
        name: 'HP Recovery',
        compact: 'Captured recovery description.',
        full: 'Captured healing explanation.',
      },
    ]
    const builds = buildRepository(pureSnapshot())
    builds.repository.loadBattleEquipment = async () => ({
      schemaVersion: 1,
      inventoryRevision: 1,
      selectedSupport: { kind: 'basic', actionId: 'basic.recover' },
      equipment: [{ position: 'main-hand', ownedStackId: 'private-salve', item: salve }],
    })
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      builds: builds.repository,
      battles: battles.repository,
      combatContentResolver: {
        ...createCombatContentResolver({
          findCurrentSkill: async () => null,
          findSkillVersion: async () => null,
        }),
        resolveCurrentItemDefinition: async () => salve,
        resolvePinnedItemDefinition: async () => salve,
        resolveCurrentTagPresentations: async () => currentTags,
      },
      readEffectTimingPolicy: async () => currentPolicy,
    })
    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      idempotencyKey: '88888888-8888-4888-8888-888888888888',
    })
    const choice = created.snapshot.equipmentActions![0]!
    const label = timing === 'controlled' ? 'Controlled' : 'Delayed'
    expect(JSON.stringify(choice.behaviors[0]!.rows)).toContain(label)
    expect(choice.item.reports[0]!.rows).toEqual(choice.behaviors[0]!.rows)
    expect(JSON.stringify(choice.item.reports[0]!.limits)).toContain('3 uses per battle')
    expect(JSON.stringify(choice.item.reports)).toContain('Captured healing explanation.')
    expect(JSON.stringify(presentItem(salve).reports)).toContain('Instant')
    currentTags = [{ ...currentTags[0]!, contentVersion: 7, full: 'New current wording.' }]
    currentPolicy = { version: 13, tagAuthority: 'global', modes: { healing: 'instant' } }
    battles.replaceSnapshot(JSON.parse(JSON.stringify(battles.record!.snapshot)))
    expect(
      (await service.getSession(USER_ID, SESSION_ID)).snapshot.equipmentActions![0]!.item.reports,
    ).toEqual(choice.item.reports)
    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  },
)

it.each(['basic', 'equipment'] as const)(
  'rejects unselected Recovery outside Guided Fundamentals with %s Support',
  async (kind) => {
    const shield = starterItemDefinitions().find((item) => item.id === 'tower-shield')!
    const builds = buildRepository({ ...pureSnapshot(), supportActionId: 'basic.pilfer' })
    builds.repository.loadBattleEquipment = async () => ({
      schemaVersion: 1,
      inventoryRevision: 1,
      selectedSupport:
        kind === 'basic'
          ? { kind: 'basic', actionId: 'basic.pilfer' }
          : { kind: 'equipment', position: 'main-hand', itemId: shield.id, behaviorId: 'guard' },
      equipment:
        kind === 'basic'
          ? []
          : [{ position: 'main-hand', ownedStackId: 'private-shield', item: shield }],
    })
    const resolver = {
      ...createCombatContentResolver({
        findCurrentSkill: async () => null,
        findSkillVersion: async () => null,
      }),
      resolveCurrentItemDefinition: async () => shield,
      resolvePinnedItemDefinition: async () => shield,
    }
    const battles = battleRepository()
    const service = createBattleSessionService({
      characters: characterRepository(),
      builds: builds.repository,
      battles: battles.repository,
      combatContentResolver: resolver,
    })
    const created = await service.createSession({
      userId: USER_ID,
      characterId: CHARACTER_ID,
      battleHallRecordId: 'recruit-sparring',
      idempotencyKey: '88888888-8888-4888-8888-888888888888',
    })
    expect(created.snapshot.basicActions?.some((row) => row.actionId === 'basic.recover')).toBe(
      false,
    )
    const before = JSON.stringify(battles.record!.snapshot)
    const request = {
      userId: USER_ID,
      battleSessionId: SESSION_ID,
      expectedBattleVersion: 1,
      idempotencyKey: '99999999-9999-4999-8999-999999999999',
      intent: {
        kind: 'action' as const,
        actionId: 'basic.recover',
        target: { kind: 'self' as const },
      },
    }
    await expect(
      createBattlePreviewService(battles.repository, resolver).previewIntent(request),
    ).rejects.toThrow('Basic Skill is not in the captured equipped actions')
    await expect(service.submitIntent(request)).rejects.toMatchObject({ code: 'INVALID_REQUEST' })
    expect(JSON.stringify(battles.record!.snapshot)).toBe(before)
    expect(battles.commitBattleIntent).not.toHaveBeenCalled()
  },
)
