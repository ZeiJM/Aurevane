import { describe, expect, it, vi } from 'vitest'

vi.mock('server-only', () => ({}))

import { AurevaneError } from '@aurevane/game-core/errors'

import {
  handleCombatContentAuthoringRequest,
  type CombatContentAuthoringHandlerDependencies,
} from './combat-content-authoring-handler'
import type { CombatContentAuthoringService } from './combat-content-authoring-service'
import { resolveMatureSkillVersion } from '@aurevane/game-core/combat/mature-skills'
import { validateSkillDefinition as strictSkillValidation } from './combat-content-authoring-validation'

const ACTOR = '11111111-1111-4111-8111-111111111111'

function serviceMock(): CombatContentAuthoringService {
  return {
    requireOperator: vi.fn(async () => 'owner' as const),
    validateSkillDefinition: vi.fn(() => ({ valid: true, issues: [], derivedTags: [] })),
    validateEssenceDefinition: vi.fn(() => ({ valid: true, issues: [], derivedTags: [] })),
    validateResonanceDefinition: vi.fn(() => ({ valid: true, issues: [], derivedTags: [] })),
    previewSkillDefinition: vi.fn(async () => {
      throw new Error('Not used by handler tests yet.')
    }),
    diffSkillDefinitions: vi.fn(() => ({ changedPaths: [] })),
    saveSkillDraft: vi.fn(async () => ({
      contentKey: 'vanguard.forceful-strike',
      contentKind: 'skill' as const,
      definition: { id: 'vanguard.forceful-strike' },
      baseVersion: 2,
      draftVersion: 1,
      updatedBy: ACTOR,
      updatedAt: '2026-09-17T22:00:00.000Z',
    })),
    restoreBasicSkillDraft: vi.fn(async () => {
      throw new Error('Not used by isolated handler tests.')
    }),
    publishSkill: vi.fn(async () => ({
      id: '22222222-2222-4222-8222-222222222222',
      contentKey: 'vanguard.forceful-strike',
      contentKind: 'skill' as const,
      contentVersion: 3,
      definition: { id: 'vanguard.forceful-strike', contentVersion: 3 },
      publishedBy: ACTOR,
      publishedAt: '2026-09-17T22:01:00.000Z',
    })),
    rollbackSkill: vi.fn(async () => undefined),
    saveEssenceDraft: vi.fn(async () => ({
      contentKey: 'essence.vanguard.unbroken-strike',
      contentKind: 'essence' as const,
      definition: { essenceId: 'essence.vanguard.unbroken-strike' },
      baseVersion: 4,
      draftVersion: 1,
      updatedBy: ACTOR,
      updatedAt: '2026-09-27T20:00:00.000Z',
    })),
    publishEssence: vi.fn(async () => ({
      id: '33333333-3333-4333-8333-333333333333',
      contentKey: 'essence.vanguard.unbroken-strike',
      contentKind: 'essence' as const,
      contentVersion: 5,
      definition: { essenceId: 'essence.vanguard.unbroken-strike', contentVersion: 5 },
      publishedBy: ACTOR,
      publishedAt: '2026-09-27T20:01:00.000Z',
    })),
    rollbackEssence: vi.fn(async () => undefined),
    saveResonanceDraft: vi.fn(async () => ({
      contentKey: 'resonance.lifebinder-vanguard.mercys-edge',
      contentKind: 'resonance' as const,
      definition: { id: 'resonance.lifebinder-vanguard.mercys-edge' },
      baseVersion: 2,
      draftVersion: 1,
      updatedBy: ACTOR,
      updatedAt: '2026-09-27T20:00:00.000Z',
    })),
    publishResonance: vi.fn(async () => ({
      id: '44444444-4444-4444-8444-444444444444',
      contentKey: 'resonance.lifebinder-vanguard.mercys-edge',
      contentKind: 'resonance' as const,
      contentVersion: 3,
      definition: {
        id: 'resonance.lifebinder-vanguard.mercys-edge',
        contentVersion: 3,
      },
      publishedBy: ACTOR,
      publishedAt: '2026-09-27T20:01:00.000Z',
    })),
    rollbackResonance: vi.fn(async () => undefined),
  }
}

function dependencies(service = serviceMock()): CombatContentAuthoringHandlerDependencies {
  return {
    getActor: async () => ({ userId: ACTOR }),
    createService: vi.fn(() => service),
  }
}

function post(body: unknown): Request {
  return new Request('http://localhost/api/master/combat-content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('combat content authoring handler', () => {
  it.each(['garbage', null])(
    'rejects invalid All friendly-fire %s through real HTTP validation',
    async (friendlyFire) => {
      const service = serviceMock()
      vi.mocked(service.validateSkillDefinition).mockImplementation(strictSkillValidation)
      const original = resolveMatureSkillVersion('aetherist.arc-bolt')!
      const definition = {
        ...original,
        target: { ...original.target, friendlyFire },
        effects: [{ type: 'damage', target: 'all', recipient: 'affected-units', amount: 20 }],
      }
      const response = await handleCombatContentAuthoringRequest(
        post({ operation: 'validate', definition }),
        dependencies(service),
      )
      expect(response.status).toBe(200)
      const body = await response.json()
      expect(body.validation.valid).toBe(false)
      expect(service.publishSkill).not.toHaveBeenCalled()
    },
  )
  it('saves a current explicit All choice with its opt-in policy and safe effective default', async () => {
    const service = serviceMock()
    const original = {
      ...resolveMatureSkillVersion('aetherist.arc-bolt')!,
      effects: [{ type: 'damage', recipient: 'affected-units', target: 'all', amount: 20 }],
    }
    const response = await handleCombatContentAuthoringRequest(
      post({
        operation: 'save-draft',
        definition: original,
        baseVersion: original.contentVersion,
        expectedDraftVersion: null,
      }),
      dependencies(service),
    )
    expect(response.status).toBe(200)
    expect(service.saveSkillDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        definition: expect.objectContaining({
          target: expect.objectContaining({ allTargetPolicyVersion: 1, friendlyFire: 'all-units' }),
        }),
      }),
    )
    expect(original.target).not.toHaveProperty('allTargetPolicyVersion')
  })
  it('requires explicit Master Panel authorization before validate/diff operations', async () => {
    const service = serviceMock()
    vi.mocked(service.requireOperator).mockRejectedValue(
      new AurevaneError('FORBIDDEN', 'Master Panel unavailable.'),
    )

    const response = await handleCombatContentAuthoringRequest(
      post({ operation: 'validate', definition: {} }),
      dependencies(service),
    )

    expect(response.status).toBe(403)
    expect(service.validateSkillDefinition).not.toHaveBeenCalled()
  })

  it('returns canonical validation for an authorized operator', async () => {
    const service = serviceMock()
    vi.mocked(service.validateSkillDefinition).mockReturnValue({
      valid: true,
      issues: [],
      derivedTags: ['Enemy', 'Single', 'Dmg'],
    })

    const response = await handleCombatContentAuthoringRequest(
      post({ operation: 'validate', definition: { id: 'vanguard.forceful-strike' } }),
      dependencies(service),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      validation: { valid: true, issues: [], derivedTags: ['Enemy', 'Single', 'Dmg'] },
    })
  })

  it('routes deterministic preview through the protected service', async () => {
    const service = serviceMock()
    vi.mocked(service.previewSkillDefinition).mockResolvedValue({} as never)

    const response = await handleCombatContentAuthoringRequest(
      post({
        operation: 'preview',
        definition: { id: 'vanguard.forceful-strike' },
        seed: 0x4d415354,
        combatContext: 'pvp',
      }),
      dependencies(service),
    )

    expect(response.status).toBe(200)
    expect(service.previewSkillDefinition).toHaveBeenCalledWith({
      actorUserId: ACTOR,
      definition: { id: 'vanguard.forceful-strike' },
      seed: 0x4d415354,
      combatContext: 'pvp',
    })
    await expect(response.json()).resolves.toEqual({ preview: {} })
  })

  it('injects the authenticated actor into draft writes', async () => {
    const service = serviceMock()

    const response = await handleCombatContentAuthoringRequest(
      post({
        operation: 'save-draft',
        definition: { id: 'vanguard.forceful-strike' },
        baseVersion: 2,
        expectedDraftVersion: null,
      }),
      dependencies(service),
    )

    expect(response.status).toBe(200)
    expect(service.saveSkillDraft).toHaveBeenCalledWith({
      actorUserId: ACTOR,
      definition: { id: 'vanguard.forceful-strike' },
      baseVersion: 2,
      expectedDraftVersion: null,
    })
  })

  it('publishes current settings and rejects retired rollback', async () => {
    const service = serviceMock()
    const deps = dependencies(service)

    const publishResponse = await handleCombatContentAuthoringRequest(
      post({
        operation: 'publish',
        definition: { id: 'vanguard.forceful-strike' },
        expectedBaseVersion: 2,
      }),
      deps,
    )
    const rollbackResponse = await handleCombatContentAuthoringRequest(
      post({
        operation: 'rollback',
        skillId: 'vanguard.forceful-strike',
        targetVersion: 2,
      }),
      deps,
    )

    expect(publishResponse.status).toBe(200)
    expect(rollbackResponse.status).toBe(400)
    expect(service.publishSkill).toHaveBeenCalledWith({
      actorUserId: ACTOR,
      definition: { id: 'vanguard.forceful-strike' },
      expectedBaseVersion: 2,
    })
    expect(service.rollbackSkill).not.toHaveBeenCalled()
  })

  it('routes Essence and Resonance writes through their typed authoring lanes', async () => {
    const service = serviceMock()
    const deps = dependencies(service)

    const essenceResponse = await handleCombatContentAuthoringRequest(
      post({
        operation: 'publish',
        contentKind: 'essence',
        definition: { essenceId: 'essence.vanguard.unbroken-strike' },
        expectedBaseVersion: 4,
      }),
      deps,
    )
    const resonanceRollback = await handleCombatContentAuthoringRequest(
      post({
        operation: 'rollback',
        contentKind: 'resonance',
        contentKey: 'resonance.lifebinder-vanguard.mercys-edge',
        disciplinePair: ['lifebinder', 'vanguard'],
        targetVersion: 2,
      }),
      deps,
    )

    expect(essenceResponse.status).toBe(200)
    expect(resonanceRollback.status).toBe(400)
    expect(service.publishEssence).toHaveBeenCalledWith({
      actorUserId: ACTOR,
      definition: { essenceId: 'essence.vanguard.unbroken-strike' },
      expectedBaseVersion: 4,
    })
    expect(service.rollbackResonance).not.toHaveBeenCalled()
  })

  it('rejects malformed operations as invalid requests', async () => {
    const response = await handleCombatContentAuthoringRequest(
      post({ operation: 'publish', expectedBaseVersion: 'two' }),
      dependencies(),
    )

    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toMatchObject({
      error: { code: 'INVALID_REQUEST' },
    })
  })
})

describe('authoring preview behavior boundary', () => {
  it('forwards the selected group with the authenticated actor', async () => {
    const service = serviceMock()
    vi.mocked(service.previewSkillDefinition).mockResolvedValue({} as never)
    const response = await handleCombatContentAuthoringRequest(
      post({ operation: 'preview', definition: { id: 'owner.skill' }, behaviorId: 'second' }),
      dependencies(service),
    )
    expect(response.status).toBe(200)
    expect(service.previewSkillDefinition).toHaveBeenCalledWith({
      actorUserId: ACTOR,
      definition: { id: 'owner.skill' },
      behaviorId: 'second',
    })
  })
  it.each([null, '', ' second', 'second ', 4, {}, []])(
    'rejects malformed group identity %j before calling preview',
    async (behaviorId) => {
      const service = serviceMock()
      const response = await handleCombatContentAuthoringRequest(
        post({ operation: 'preview', definition: { id: 'owner.skill' }, behaviorId }),
        dependencies(service),
      )
      expect(response.status).toBe(400)
      expect(service.previewSkillDefinition).not.toHaveBeenCalled()
    },
  )
})

it('registers the fixed Discipline draft pack only for the Game Owner', async () => {
  const createDisciplineExpansionDrafts = vi.fn(async () => ({
    created: true,
    firstDisciplineId: 'azureblade',
  }))
  const owner = { ...serviceMock(), createDisciplineExpansionDrafts }
  const draftRequest = (extra: Record<string, unknown> = {}) =>
    new Request('http://localhost/api/master/combat-content', {
      method: 'POST',
      body: JSON.stringify({ operation: 'create-discipline-expansion-drafts', ...extra }),
    })
  const dependencies = { getActor: async () => ({ userId: ACTOR }), createService: () => owner }
  const forbidden = await handleCombatContentAuthoringRequest(draftRequest(), {
    ...dependencies,
    createService: () => ({ ...owner, requireOperator: async () => 'content-staff' }),
  })
  expect(forbidden.status).toBe(403)
  expect(
    (await handleCombatContentAuthoringRequest(draftRequest({ definition: {} }), dependencies))
      .status,
  ).toBe(400)
  expect(
    await (await handleCombatContentAuthoringRequest(draftRequest(), dependencies)).json(),
  ).toEqual({ created: true, firstDisciplineId: 'azureblade' })
  expect(createDisciplineExpansionDrafts).toHaveBeenCalledOnce()
})
