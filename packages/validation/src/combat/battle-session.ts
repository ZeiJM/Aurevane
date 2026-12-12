import { z } from 'zod'

const safeInteger = z.number().int().min(Number.MIN_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER)
const safePositiveInteger = safeInteger.positive()
const battleSessionIdSchema = z.string().uuid()
const combatantIdSchema = z.string().trim().min(1).max(160)
const exactReferenceIdSchema = z
  .string()
  .min(1)
  .refine((value) => value.trim() === value)
const manualModifiersSchema = z
  .array(
    z
      .object({
        sourceInstanceId: exactReferenceIdSchema,
        behaviorId: exactReferenceIdSchema,
      })
      .strict(),
  )
  .max(15)
  .refine(
    (rows) =>
      new Set(rows.map((row) => JSON.stringify([row.sourceInstanceId, row.behaviorId]))).size ===
      rows.length,
  )
const gridPositionSchema = z.object({ x: safeInteger, y: safeInteger }).strict()
const battleFacingSchema = z.enum(['north', 'east', 'south', 'west'])
const combatAimDirectionSchema = z.enum([
  ...battleFacingSchema.options,
  'north-east',
  'south-east',
  'south-west',
  'north-west',
])
const tacticalHallArenaIdSchema = z.enum([
  'basic-training-floor',
  'duel-yard',
  'crossroads-court',
  'terraced-yard',
])
export const battleAiDifficultySchema = z.enum(['easy', 'standard', 'high'])
export const battleHallRecordIdSchema = z.enum([
  'guided-fundamentals',
  'movement-drill',
  'strike-drill',
  'guard-drill',
  'facing-drill',
  'recruit-sparring',
  'mastery-trial',
])

const combatTargetSelectionSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('self') }).strict(),
  z
    .object({
      kind: z.literal('direction'),
      direction: combatAimDirectionSchema,
      ground: z.literal(true).optional(),
    })
    .strict(),
  z.object({ kind: z.literal('activate'), ground: z.literal(true).optional() }).strict(),
  z.object({ kind: z.literal('unit'), combatantId: combatantIdSchema }).strict(),
  z.object({ kind: z.literal('tile'), position: gridPositionSchema }).strict(),
  z
    .object({
      kind: z.literal('selections'),
      selections: z
        .array(
          z.discriminatedUnion('kind', [
            z.object({ kind: z.literal('self') }).strict(),
            z.object({ kind: z.literal('unit'), combatantId: combatantIdSchema }).strict(),
            z.object({ kind: z.literal('tile'), position: gridPositionSchema }).strict(),
          ]),
        )
        .min(1)
        .max(3),
    })
    .strict(),
])

export const battleIntentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('move'), path: z.array(gridPositionSchema).min(2).max(128) }).strict(),
  z
    .object({
      kind: z.literal('action'),
      actionId: z.string().trim().min(1).max(160),
      target: combatTargetSelectionSchema,
      behaviorId: exactReferenceIdSchema.optional(),
      manualModifiers: manualModifiersSchema.optional(),
      movementPath: z.array(gridPositionSchema).min(2).max(21).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('ability-prime'),
      target: combatTargetSelectionSchema.optional(),
      actionId: z.string().trim().min(1).max(160),
      behaviorId: exactReferenceIdSchema,
      manualModifiers: manualModifiersSchema.optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('ability-cancel-prime'),
      actionId: z.string().trim().min(1).max(160),
      behaviorId: exactReferenceIdSchema,
    })
    .strict(),
  z.object({ kind: z.literal('face'), facing: battleFacingSchema }).strict(),
  z.object({ kind: z.literal('end-turn') }).strict(),
])

const battleSessionCreateRequestSchema = z
  .object({
    idempotencyKey: z.string().uuid(),
    characterId: z.string().uuid(),
    arenaNpcId: z.string().uuid().optional(),
    arenaId: tacticalHallArenaIdSchema.default('basic-training-floor'),
    aiDifficulty: battleAiDifficultySchema.default('standard'),
    battleHallRecordId: battleHallRecordIdSchema.default('recruit-sparring'),
    allyCount: z.number().int().min(0).max(2).default(0),
    enemyCount: z.number().int().min(1).max(5).default(1),
  })
  .strict()
  .refine((request) => 1 + request.allyCount + request.enemyCount <= 6)
  .refine(
    (request) =>
      (request.battleHallRecordId === 'recruit-sparring' && request.arenaNpcId === undefined) ||
      (request.allyCount === 0 && request.enemyCount === 1),
  )
  .refine(
    (request) =>
      request.arenaNpcId === undefined || request.battleHallRecordId === 'recruit-sparring',
  )

const battleIntentRequestSchema = z
  .object({
    idempotencyKey: z.string().uuid(),
    expectedBattleVersion: safePositiveInteger,
    intent: battleIntentSchema,
  })
  .strict()
const battlePreviewRequestSchema = z
  .object({ expectedBattleVersion: safePositiveInteger, intent: battleIntentSchema })
  .strict()
  .refine(({ intent }) => intent.kind !== 'ability-prime' && intent.kind !== 'ability-cancel-prime')
const battleRecruitTurnRequestSchema = z
  .object({ expectedBattleVersion: safePositiveInteger })
  .strict()
const battleFinalTurnPreviewRequestSchema = z
  .object({ expectedBattleVersion: safePositiveInteger, facing: battleFacingSchema })
  .strict()
const battleFinalTurnRequestSchema = z
  .object({
    idempotencyKey: z.string().uuid(),
    expectedBattleVersion: safePositiveInteger,
    facing: battleFacingSchema,
  })
  .strict()
const battleAbortRequestSchema = z
  .object({ idempotencyKey: z.string().uuid(), expectedBattleVersion: safePositiveInteger })
  .strict()

const snapshotSchema = z.record(z.string(), z.unknown())
const lifecycleSchema = z.enum(['pending', 'active', 'completed', 'abandoned'])
const battleSessionCreationRowSchema = z
  .object({
    battle_session_id: z.string().uuid(),
    battle_version: safePositiveInteger,
    snapshot: snapshotSchema,
    created_at: z.string().datetime({ offset: true }),
    replayed: z.boolean(),
  })
  .strict()
const battleSessionRowSchema = z
  .object({
    battle_session_id: z.string().uuid(),
    battle_id: z.string().min(1).max(160),
    battle_version: safePositiveInteger,
    rules_version: safePositiveInteger,
    content_version: safePositiveInteger,
    lifecycle: lifecycleSchema,
    snapshot: snapshotSchema,
    controlled_combatant_ids: z.array(combatantIdSchema).min(1),
    updated_at: z.string().datetime({ offset: true }),
  })
  .strict()
const battleSessionCommitRowSchema = z
  .object({
    battle_session_id: z.string().uuid(),
    battle_version: safePositiveInteger,
    snapshot: snapshotSchema,
    committed_at: z.string().datetime({ offset: true }),
    replayed: z.boolean(),
  })
  .strict()
const battleEventRowSchema = z
  .object({
    battle_version: safePositiveInteger,
    event_index: safeInteger.nonnegative(),
    event: z.record(z.string(), z.unknown()),
    created_at: z.string().datetime({ offset: true }),
  })
  .strict()

const oneCreationRowSchema = z.array(battleSessionCreationRowSchema).length(1)
const optionalSessionRowSchema = z.array(battleSessionRowSchema).max(1)
const oneCommitRowSchema = z.array(battleSessionCommitRowSchema).length(1)
const battleEventRowsSchema = z.array(battleEventRowSchema).max(100)

export type BattleIntent = z.infer<typeof battleIntentSchema>
export type BattleAiDifficulty = z.infer<typeof battleAiDifficultySchema>
export type BattleHallRecordId = z.infer<typeof battleHallRecordIdSchema>
export type BattleSessionCreateRequest = z.infer<typeof battleSessionCreateRequestSchema>
export type BattleIntentRequest = z.infer<typeof battleIntentRequestSchema>
export type BattlePreviewRequest = z.infer<typeof battlePreviewRequestSchema>
export type BattleRecruitTurnRequest = z.infer<typeof battleRecruitTurnRequestSchema>
export type BattleFinalTurnPreviewRequest = z.infer<typeof battleFinalTurnPreviewRequestSchema>
export type BattleFinalTurnRequest = z.infer<typeof battleFinalTurnRequestSchema>
export type BattleAbortRequest = z.infer<typeof battleAbortRequestSchema>
export type BattleSessionCreationPersistenceRow = z.infer<typeof battleSessionCreationRowSchema>
export type BattleSessionPersistenceRow = z.infer<typeof battleSessionRowSchema>
export type BattleSessionCommitPersistenceRow = z.infer<typeof battleSessionCommitRowSchema>
export type BattleEventPersistenceRow = z.infer<typeof battleEventRowSchema>

export function parseBattleSessionId(input: unknown): string | null {
  const result = battleSessionIdSchema.safeParse(input)
  return result.success ? result.data : null
}
export function parseBattleSessionCreateRequest(input: unknown): BattleSessionCreateRequest | null {
  const result = battleSessionCreateRequestSchema.safeParse(input)
  return result.success ? result.data : null
}
export function parseBattleIntentRequest(input: unknown): BattleIntentRequest | null {
  const result = battleIntentRequestSchema.safeParse(input)
  return result.success ? result.data : null
}
export function parseBattlePreviewRequest(input: unknown): BattlePreviewRequest | null {
  const result = battlePreviewRequestSchema.safeParse(input)
  return result.success ? result.data : null
}
export function parseBattleRecruitTurnRequest(input: unknown): BattleRecruitTurnRequest | null {
  const result = battleRecruitTurnRequestSchema.safeParse(input)
  return result.success ? result.data : null
}
export function parseBattleFinalTurnPreviewRequest(
  input: unknown,
): BattleFinalTurnPreviewRequest | null {
  const result = battleFinalTurnPreviewRequestSchema.safeParse(input)
  return result.success ? result.data : null
}
export function parseBattleFinalTurnRequest(input: unknown): BattleFinalTurnRequest | null {
  const result = battleFinalTurnRequestSchema.safeParse(input)
  return result.success ? result.data : null
}
export function parseBattleAbortRequest(input: unknown): BattleAbortRequest | null {
  const result = battleAbortRequestSchema.safeParse(input)
  return result.success ? result.data : null
}
export function parseBattleSessionCreationPersistenceRow(
  input: unknown,
): BattleSessionCreationPersistenceRow | null {
  const result = oneCreationRowSchema.safeParse(input)
  return result.success ? result.data[0] : null
}
export function parseBattleSessionPersistenceRow(
  input: unknown,
): BattleSessionPersistenceRow | null {
  const result = optionalSessionRowSchema.safeParse(input)
  return result.success ? (result.data[0] ?? null) : null
}
export function parseBattleSessionCommitPersistenceRow(
  input: unknown,
): BattleSessionCommitPersistenceRow | null {
  const result = oneCommitRowSchema.safeParse(input)
  return result.success ? result.data[0] : null
}
export function parseBattleEventPersistenceRows(
  input: unknown,
): readonly BattleEventPersistenceRow[] | null {
  const result = battleEventRowsSchema.safeParse(input)
  return result.success ? result.data : null
}
