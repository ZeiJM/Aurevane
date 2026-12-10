import { Children, isValidElement, type ReactNode } from 'react'
import { defaultBasicSkills } from '@aurevane/game-core/combat/combat-basic-actions'
import { defaultIncarnationAbility } from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { IncarnationReport } from '@/components/character/incarnation-report'
import { NexusIncarnation } from '@/components/character/nexus-incarnation'
import { CharacterArsenalShell } from '@/components/character/character-arsenal-shell'
import { CharacterSkillBuildPanel } from '@/components/character/character-skill-build-panel'
import CharacterNexusPage from '../nexus/page'
import type { PersistedCharacter } from '@aurevane/game-core/character/persistence'
import { buildPrimaryDisciplinePreview } from '@aurevane/game-core/character/discipline-build'
import { AurevaneError } from '@aurevane/game-core/errors'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { CharacterAttributeAllocationView } from '@/server/character/character-attribute-service'
import type { CharacterBuildContext } from '@/server/character/character-build-service'

const mocks = vi.hoisted(() => ({
  actor: vi.fn(),
  items: vi.fn(),
  itemsRepository: vi.fn(),
  activeBattle: vi.fn(),
  activeSpectating: vi.fn(),
  selectedCharacter: vi.fn(),
  levelCurve: vi.fn(),
  timingPolicy: vi.fn(),
  disciplineBuild: vi.fn(),
  currentSkillDetails: vi.fn(),
  currentBasicSkills: vi.fn(),
  attributeAllocation: vi.fn(),
  titleState: vi.fn(),
  displayState: vi.fn(),
  supernaturalState: vi.fn(),
  incarnation: vi.fn(),
  testKit: vi.fn(),
  redirect: vi.fn((path: string) => {
    throw new Error(`redirect:${path}`)
  }),
}))

vi.mock('@/server/character/character-items-service', () => ({ loadCharacterItems: mocks.items }))
vi.mock('@/server/character/supabase-character-items-repository', () => ({
  createSupabaseCharacterItemsRepository: mocks.itemsRepository,
}))
vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: '127.0.0.1:3100' }) }))
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
vi.mock('@/lib/supabase/config', () => ({ getOptionalPublicSupabaseConfig: () => ({}) }))
vi.mock('@/server/account/account-services-readiness', () => ({
  getCurrentAccountServicesReadiness: () => ({ available: true }),
}))
vi.mock('@/server/auth/actor', () => ({ getAuthenticatedActor: mocks.actor }))
vi.mock('@/server/account/active-game-session', () => ({
  getActiveBattleForUser: mocks.activeBattle,
  getActiveSpectatingForUser: mocks.activeSpectating,
}))
vi.mock('@/server/character/selected-character', () => ({
  loadSelectedCharacter: mocks.selectedCharacter,
}))
vi.mock('@/server/master/combat-effect-timing-policy-store', () => ({
  readCombatEffectTimingPolicy: mocks.timingPolicy,
}))
vi.mock('@/server/progression/progression-service', () => ({
  loadLevelProgressionCurve: mocks.levelCurve,
}))
vi.mock('@/server/character/character-build-service', () => ({
  loadCharacterBuildContext: mocks.disciplineBuild,
}))
vi.mock('@/server/character/current-skill-detail-loader', () => ({
  resolveCurrentCharacterSkillDetails: mocks.currentSkillDetails,
}))
vi.mock('@/server/combat/combat-content-resolver', () => ({
  createServerCombatContentResolver: () => ({
    resolveCurrentBasicSkillDefinitions: mocks.currentBasicSkills,
  }),
}))
vi.mock('@/server/character/character-attribute-service', () => ({
  loadCharacterAttributeAllocation: mocks.attributeAllocation,
}))
vi.mock('@/server/character/character-title-service', () => ({
  loadCharacterTitleState: mocks.titleState,
}))
vi.mock('@/server/character/character-profile-display-service', () => ({
  loadCharacterProfileDisplay: mocks.displayState,
}))
vi.mock('@/server/character/supernatural-story-state-service', () => ({
  findAuthoredSupernaturalStoryState: mocks.supernaturalState,
}))
vi.mock('@/server/character/incarnation-store', () => ({
  readCharacterIncarnation: mocks.incarnation,
  incarnationTrialsEnabled: () => true,
}))
vi.mock('@/server/character/pv2-buildcraft-test-kit', () => ({
  isPv2BuildcraftTestKitEnabled: mocks.testKit,
}))
vi.mock('@/server/progression/supabase-progression-repository', () => ({
  createSupabaseProgressionRepository: () => ({}),
}))
vi.mock('@/server/character/supabase-character-build-repository', () => ({
  createSupabaseCharacterBuildRepository: () => ({}),
}))
vi.mock('@/server/character/supabase-character-attribute-repository', () => ({
  createSupabaseCharacterAttributeRepository: () => ({}),
}))
vi.mock('@/server/character/supabase-supernatural-story-state-repository', () => ({
  createSupabaseSupernaturalStoryStateRepository: () => ({}),
}))
vi.mock('@/components/character/character-profile-shell', () => ({
  CharacterProfileShell: () => null,
}))
vi.mock('@/components/shell/authenticated-game-shell', () => ({
  AuthenticatedGameRecoveryContent: () => null,
}))
vi.mock('@/server/logging', () => import('../../../../server/logging'))

import { CharacterProfileShell } from '@/components/character/character-profile-shell'
import { AuthenticatedGameRecoveryContent } from '@/components/shell/authenticated-game-shell'

import CharacterProfilePage from './page'

const character: PersistedCharacter = {
  id: '00000000-0000-4000-8000-000000000901',
  userId: '00000000-0000-4000-8000-000000000902',
  slotIndex: 0,
  rulesVersion: 1,
  name: 'Profile Tester',
  nameKey: 'profiletester',
  presentationId: 'androgynous',
  pronounPresetId: 'they_them',
  portraitRef: 'portrait.starter.wayfarer-01',
  starterAppearanceRef: 'appearance.starter.roadworn',
  foundationDisciplineId: 'vanguard',
  attributes: { might: 6, finesse: 6, vitality: 6, agility: 6, intellect: 6, resolve: 6 },
  level: 1,
  xp: 0,
  progressionCycle: { number: 1 },
  createdAt: '2026-09-12T00:00:00.000Z',
  cycleStartedAt: '2026-09-12T00:00:00.000Z',
  lastActiveAt: '2026-09-12T00:00:00.000Z',
}
const primaryDefinition = {
  id: 'vanguard',
  definitionVersion: 1,
  name: 'Vanguard',
  summary: 'Vanguard profile fixture.',
  enabledForPrimary: true,
  enabledForSecondary: true,
}
const primaryProfile = { disciplineId: 'vanguard', profileVersion: 1, statOffsets: {} }
const attunementPolicy = {
  version: 1,
  primaryCooldownSeconds: 14_400,
  secondaryCooldownSeconds: 14_400,
}
const disciplineBuild: CharacterBuildContext = {
  build: {
    characterId: character.id,
    schemaVersion: 4,
    buildVersion: 1,
    primaryDefinition,
    primaryProfile,
    secondaryDefinition: null,
    primaryAttunementLockedUntil: null,
    secondaryAttunementLockedUntil: null,
    attunementPolicy,
    serverNow: character.createdAt,
    updatedAt: character.createdAt,
  },
  current: buildPrimaryDisciplinePreview({
    attributes: character.attributes,
    level: character.level,
    primaryDefinition,
    primaryProfile,
  }),
  currentSecondary: null,
  availablePrimaries: [
    { definition: primaryDefinition, profile: primaryProfile, masteredAt: null },
  ],
  availableSecondaries: [],
  attunement: {
    policy: attunementPolicy,
    serverNow: character.createdAt,
    primaryLockedUntil: null,
    secondaryLockedUntil: null,
    primaryRemainingSeconds: 0,
    secondaryRemainingSeconds: 0,
  },
  disciplineSkills: {
    capacity: 4,
    learnedSkills: [],
    equippedSkills: [],
    extensions: {
      resonance: null,
      essence: null,
      equipmentSkills: [],
      supernatural: null,
      prestige: null,
    },
  },
}
const attributeAllocation: CharacterAttributeAllocationView = {
  characterId: character.id,
  attributes: character.attributes,
  baseAttributes: character.attributes,
  level: 1,
  pointPool: 36,
  personalPointPool: 36,
  spentPoints: 36,
  unspentPoints: 0,
  conversionRequired: false,
  resetWindowStartedAt: null,
  resetUsed: 0,
  resetRemaining: 3,
  resetRenewsAt: null,
  serverNow: character.createdAt,
}

const recoveryStages = [
  ['selected_character', mocks.selectedCharacter],
  ['level_curve', mocks.levelCurve],
  ['discipline_build', mocks.disciplineBuild],
  ['attribute_allocation', mocks.attributeAllocation],
] as const

describe('Profile persistence recovery diagnostics', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.redirect.mockImplementation((path: string) => {
      throw new Error(`redirect:${path}`)
    })
    mocks.actor.mockResolvedValue({ userId: character.userId })
    mocks.activeBattle.mockResolvedValue(null)
    mocks.activeSpectating.mockResolvedValue(null)
    mocks.selectedCharacter.mockResolvedValue(character)
    mocks.levelCurve.mockResolvedValue({
      version: 1,
      maxLevel: 50,
      cumulativeXpByLevel: Array.from({ length: 50 }, (_, index) => index * 100),
    })
    mocks.disciplineBuild.mockResolvedValue(disciplineBuild)
    mocks.currentSkillDetails.mockImplementation(async (skills) => skills)
    mocks.currentBasicSkills.mockResolvedValue(
      new Map(defaultBasicSkills().map((row) => [row.id, row])),
    )
    mocks.attributeAllocation.mockResolvedValue(attributeAllocation)
    mocks.titleState.mockResolvedValue({ personalTitle: null, personalTitleSetAt: null })
    mocks.displayState.mockResolvedValue({ imageUrl: null })
    mocks.supernaturalState.mockResolvedValue(null)
    mocks.incarnation.mockResolvedValue(null)
    mocks.testKit.mockResolvedValue(false)
    mocks.items.mockResolvedValue({ statBonuses: [], equipmentIssue: null })
    mocks.itemsRepository.mockReturnValue({ profileEquipmentRepository: true })
  })

  afterEach(() => vi.restoreAllMocks())

  it('carries locked cross-source names from the build context through Nexus and Arsenal to the Skill reader', async () => {
    const disciplineNames = { 'discipline.f60c5dc7-abf2-4e03-8b10-428dee7fc4c2': 'Super Saiyan' }
    mocks.disciplineBuild.mockResolvedValue({ ...disciplineBuild, disciplineNames })
    const page = await CharacterNexusPage()
    const shell = page.props.children
    expect(shell.type).toBe(CharacterArsenalShell)
    expect(shell.props.disciplineBuild.disciplineNames).toEqual(disciplineNames)
    const panels: unknown[] = []
    function visit(node: ReactNode) {
      Children.forEach(node, (child) => {
        if (!isValidElement<{ children?: ReactNode; disciplineNames?: unknown }>(child)) return
        if (child.type === CharacterSkillBuildPanel) panels.push(child.props.disciplineNames)
        visit(child.props.children)
      })
    }
    visit(CharacterArsenalShell(shell.props))
    expect(panels).toEqual([disciplineNames])
  })

  it('carries current published Support artwork through Nexus and Arsenal to Skill Manager', async () => {
    const definitions = defaultBasicSkills().map((definition) => ({
      ...definition,
      description:
        definition.id === 'basic.invocation' ? 'Published summon purpose.' : definition.description,
      media:
        definition.id === 'basic.invocation'
          ? { ...definition.media, iconKey: 'skill.basic.pilfer.icon' }
          : definition.media,
    }))
    mocks.currentBasicSkills.mockResolvedValue(new Map(definitions.map((row) => [row.id, row])))
    const page = await CharacterNexusPage()
    const shell = page.props.children
    expect(shell.props.disciplineBuild.supportActionArtworkKeys['basic.invocation']).toBe(
      'skill.basic.pilfer.icon',
    )
    expect(shell.props.disciplineBuild.supportActionDescriptions['basic.invocation']).toBe(
      'Published summon purpose.',
    )
    const descriptions: unknown[] = []
    const panels: unknown[] = []
    function visit(node: ReactNode) {
      Children.forEach(node, (child) => {
        if (
          !isValidElement<{
            children?: ReactNode
            supportActionArtworkKeys?: unknown
            supportActionDescriptions?: unknown
          }>(child)
        )
          return
        if (child.type === CharacterSkillBuildPanel) {
          panels.push(child.props.supportActionArtworkKeys)
          descriptions.push(child.props.supportActionDescriptions)
        }
        visit(child.props.children)
      })
    }
    visit(CharacterArsenalShell(shell.props))
    expect(descriptions).toEqual([
      expect.objectContaining({ 'basic.invocation': 'Published summon purpose.' }),
    ])
    expect(panels).toEqual([
      expect.objectContaining({ 'basic.invocation': 'skill.basic.pilfer.icon' }),
    ])
  })

  it('renders Nexus recovery when current Support artwork cannot be loaded', async () => {
    mocks.currentBasicSkills.mockRejectedValue(
      new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Private media detail'),
    )
    const page = await CharacterNexusPage()
    expect(page.type).toBe(AuthenticatedGameRecoveryContent)
    const entry = JSON.parse(String(vi.mocked(console.error).mock.calls[0]?.[0]))
    expect(entry).toMatchObject({
      event: 'character_nexus.persistence_unavailable',
      stage: 'discipline_build',
    })
    expect(JSON.stringify(entry)).not.toContain('Private media detail')
  })

  it.each(recoveryStages)('records the %s stage when rendering recovery', async (stage, load) => {
    load.mockRejectedValue(
      new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Private query detail', {
        cause: new Error('Private connection detail'),
      }),
    )

    const page = await CharacterProfilePage()

    expect(page.type).toBe(AuthenticatedGameRecoveryContent)
    expect(console.error).toHaveBeenCalledOnce()
    const entry = JSON.parse(String(vi.mocked(console.error).mock.calls[0]?.[0]))
    expect(entry).toEqual({
      timestamp: expect.any(String),
      level: 'error',
      event: 'character_profile.persistence_unavailable',
      route: '/game/character',
      stage,
      code: 'PERSISTENCE_UNAVAILABLE',
    })
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it('renders healthy Profile data without a recovery log', async () => {
    const page = await CharacterProfilePage()

    expect(page.type).toBe(CharacterProfileShell)
    expect(page.props.supernatural).toEqual({ state: null, choices: [] })
    expect(console.error).not.toHaveBeenCalled()
  })

  it('renders the bound revision in Profile and Nexus', async () => {
    const definition = defaultIncarnationAbility('the-interstice')
    mocks.incarnation.mockResolvedValue({ id: 'the-interstice', version: 3, definition })
    const profile = await CharacterProfilePage()
    expect(profile.props.incarnation).toMatchObject({
      type: IncarnationReport,
      props: { incarnationId: 'the-interstice', definition },
    })
    const nexus = await CharacterNexusPage()
    const shell = Children.toArray(nexus.props.children).find(
      (child) => isValidElement(child) && child.type === CharacterArsenalShell,
    )
    expect(shell).toMatchObject({
      props: {
        incarnation: {
          type: NexusIncarnation,
          props: {
            characterId: character.id,
            canChoose: true,
            initialIncarnation: { id: 'the-interstice', version: 3, definition },
          },
        },
      },
    })
    expect(mocks.incarnation).toHaveBeenCalledWith(character.id)
  })

  it('loads verified equipment for Profile without granting starter Items', async () => {
    const statBonuses = [
      {
        itemId: 'cowl',
        itemName: 'Ember-Stitched Cowl',
        position: 'head',
        stat: 'mystic-power',
        amount: 12,
        conditional: false,
      },
    ]
    mocks.items.mockResolvedValue({ statBonuses, equipmentIssue: null })
    const page = await CharacterProfilePage()
    expect(mocks.itemsRepository).toHaveBeenCalledWith(false)
    expect(mocks.items).toHaveBeenCalledWith(character.userId, character.id, {
      profileEquipmentRepository: true,
    })
    expect(page.props.equipmentBonuses).toEqual(statBonuses)
    expect(page.props.disciplineBuild.current.derived).toEqual(disciplineBuild.current.derived)
  })

  it.each(['unavailable', 'invalid', 'missing-projection'] as const)(
    'shows base Profile with an explicit equipment status for %s equipment',
    async (state) => {
      if (state === 'unavailable')
        mocks.items.mockRejectedValue(
          new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Private inventory detail'),
        )
      else
        mocks.items.mockResolvedValue(
          state === 'invalid'
            ? {
                statBonuses: [],
                equipmentIssue: { code: 'definition', message: 'Unavailable Item' },
              }
            : { equipmentIssue: null },
        )
      const page = await CharacterProfilePage()
      expect(page.props.equipmentBonuses).toBeNull()
      expect(page.props.disciplineBuild.current.derived).toEqual(disciplineBuild.current.derived)
    },
  )

  it('projects authored permanent supernatural choices only after the threshold is initialized', async () => {
    mocks.supernaturalState.mockResolvedValue({
      schemaVersion: 1,
      stateVersion: 4,
      storyId: 'supernatural.main',
      storyVersion: 1,
      nodeId: 'awakening.threshold',
      path: 'unawakened',
      ascension: null,
      severence: null,
      chosenAt: null,
      updatedAt: character.createdAt,
    })

    const page = await CharacterProfilePage()

    expect(page.type).toBe(CharacterProfileShell)
    expect(page.props.supernatural).toMatchObject({
      state: { stateVersion: 4, path: 'unawakened', nodeId: 'awakening.threshold' },
      choices: [
        {
          transitionId: 'supernatural.main.choose-ascension',
          transitionContentVersion: 1,
          path: 'ascended',
        },
        {
          transitionId: 'supernatural.main.choose-severence',
          transitionContentVersion: 1,
          path: 'severed',
        },
      ],
    })
  })

  it('keeps Character profile available when supernatural persistence is unavailable', async () => {
    mocks.supernaturalState.mockRejectedValue(
      new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Supernatural persistence unavailable'),
    )

    const page = await CharacterProfilePage()

    expect(page.type).toBe(CharacterProfileShell)
    expect(page.props.supernatural).toEqual({ state: null, choices: [] })
    expect(console.error).not.toHaveBeenCalled()
  })

  it.each(recoveryStages)('propagates unexpected %s failures', async (_stage, load) => {
    const failure = new TypeError('Unexpected programming failure')
    load.mockRejectedValue(failure)

    await expect(CharacterProfilePage()).rejects.toBe(failure)
    expect(console.error).not.toHaveBeenCalled()
  })

  it.each([mocks.titleState, mocks.displayState])(
    'keeps cosmetic failures optional',
    async (load) => {
      load.mockRejectedValue(
        new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Cosmetic lookup unavailable'),
      )

      const page = await CharacterProfilePage()

      expect(page.type).toBe(CharacterProfileShell)
      expect(console.error).not.toHaveBeenCalled()
    },
  )

  it('preserves active-battle redirection before character recovery', async () => {
    mocks.activeBattle.mockResolvedValue({
      battleSessionId: 'active-battle',
      battleId: 'battle',
      lifecycle: 'active',
      updatedAt: character.createdAt,
      isPvp: false,
    })
    mocks.selectedCharacter.mockRejectedValue(
      new AurevaneError('PERSISTENCE_UNAVAILABLE', 'Unavailable'),
    )

    await expect(CharacterProfilePage()).rejects.toThrow('redirect:/game/battle/active-battle')
    expect(console.error).not.toHaveBeenCalled()
  })
})
