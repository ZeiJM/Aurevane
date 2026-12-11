import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'

const migration = (name: string) =>
  readFileSync(new URL(`../../../supabase/migrations/${name}.sql`, import.meta.url), 'utf8')
const lead = {
  user: '00000000-0000-4000-8000-000000000001',
  character: '00000000-0000-4000-8000-000000000011',
}
const second = {
  user: '00000000-0000-4000-8000-000000000002',
  character: '00000000-0000-4000-8000-000000000012',
}
const third = {
  user: '00000000-0000-4000-8000-000000000003',
  character: '00000000-0000-4000-8000-000000000013',
}
const fourth = {
  user: '00000000-0000-4000-8000-000000000004',
  character: '00000000-0000-4000-8000-000000000014',
}
const alt = { ...second, character: '00000000-0000-4000-8000-000000000015' }
type View = {
  otherCharacterName: string | null
  otherCharacterPartyId: string | null
  party: null | {
    id: string
    leaderCharacterId: string
    members: { characterId: string; ready: boolean }[]
    readyCheck: { id: string } | null
    sentInvitations: { id: string; characterName: string }[]
  }
  invitations: { id: string; partyId: string; fromName: string }[]
}
let db: PGlite

async function read(actor: typeof lead) {
  const result = await db.query<{ view: View }>('select read_party_v1($1,$2) as view', [
    actor.user,
    actor.character,
  ])
  return result.rows[0]!.view
}

async function update(
  actor: typeof lead,
  action: string,
  partyId: string | null = null,
  {
    inviteId = null,
    target = null,
    check = null,
    ready = null,
  }: {
    inviteId?: string | null
    target?: string | null
    check?: string | null
    ready?: boolean | null
  } = {},
) {
  const result = await db.query<{ view: View }>(
    'select update_party_v1($1,$2,$3,$4,$5,$6,$7,$8) as view',
    [actor.user, actor.character, action, partyId, inviteId, target, check, ready],
  )
  return result.rows[0]!.view
}

async function denied(command: () => Promise<unknown>, error: string) {
  await db.exec('savepoint denial')
  await expect(command()).rejects.toThrow(error)
  await db.exec('rollback to savepoint denial; release savepoint denial')
}

async function invite(partyId: string, target: string) {
  const view = await update(lead, 'invite', partyId, { target })
  // Shift only the throttle so the workflow can test multiple invitations without sleeping.
  await db.query(
    "update app_private.parties set last_invited_at = clock_timestamp() - interval '10 seconds' where id = $1",
    [partyId],
  )
  return view.party!.sentInvitations.at(-1)!.id
}

beforeAll(async () => {
  db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema app_private;
    create table public.player_profiles(user_id uuid primary key);
    create table public.characters(
      id uuid primary key, user_id uuid references public.player_profiles(user_id) on delete cascade,
      name text, name_key text unique, level integer default 1, portrait_ref text
    );
    create table app_private.character_deletion_requests(character_id uuid references public.characters(id) on delete cascade);
  `)
  // PGlite does not run Supabase's pg_cron scheduler. Keep the full social authority and grants.
  await db.exec(
    migration('20261017104500_social_chat_foundation').replace(
      /create extension if not exists pg_cron;\nselect cron\.schedule\([^\n]+\);/,
      '',
    ),
  )
  await db.exec(migration('20261211223300_cooperative_parties'))
  for (const [name, actor] of Object.entries({ lead, second, third, fourth, alt })) {
    await db.query('insert into public.player_profiles values ($1) on conflict do nothing', [
      actor.user,
    ])
    await db.query(
      'insert into public.characters (id,user_id,name,name_key) values ($1,$2,$3,$3)',
      [actor.character, actor.user, name],
    )
    if (actor !== lead) {
      await db.query(
        `insert into app_private.chat_friendships (character_low,character_high,status,requested_by)
        values ($1,$2,'accepted',$1)`,
        [lead.character, actor.character],
      )
    }
  }
}, 20_000)

afterAll(async () => db?.close())
beforeEach(async () => {
  await db.exec('begin')
})
afterEach(async () => {
  await db.exec('rollback')
})

it('requires the owned playable character and keeps tables and RPC access private', async () => {
  await denied(() => read({ user: lead.user, character: third.character }), 'CHAT_FORBIDDEN')
  await db.query('insert into app_private.character_deletion_requests values ($1)', [
    lead.character,
  ])
  await denied(() => update(lead, 'create'), 'CHAT_FORBIDDEN')
  const { rows } = await db.query<{ allowed: boolean }>(`
    select has_function_privilege('anon', 'public.read_party_v1(uuid,uuid)', 'execute') as allowed
    union all select has_function_privilege('authenticated', 'public.update_party_v1(uuid,uuid,text,uuid,uuid,text,uuid,boolean)', 'execute')
    union all select has_table_privilege('authenticated', 'app_private.party_members', 'select')
    union all select has_function_privilege('service_role', 'public.read_party_v1(uuid,uuid)', 'execute')
  `)
  expect(rows.map(({ allowed }) => allowed)).toEqual([false, false, false, true])
})

it('requires consent from the invited character, hides private roster and transfers leadership on exit', async () => {
  const partyId = (await update(lead, 'create')).party!.id
  expect((await update(lead, 'create')).party!.id).toBe(partyId)
  expect((await read(second)).party).toBeNull()
  await denied(() => update(lead, 'startReady', partyId), 'PARTY_READY_NEEDS_TEAM')
  const inviteId = await invite(partyId, 'second')
  expect(await invite(partyId, 'second')).toBe(inviteId)
  expect((await read(second)).invitations).toEqual([
    { id: inviteId, partyId, fromName: 'lead', expiresAt: expect.any(String) },
  ])
  expect((await read(alt)).invitations).toEqual([])
  await denied(() => update(alt, 'accept', partyId, { inviteId }), 'PARTY_INVITE_UNAVAILABLE')
  await denied(() => update(third, 'accept', partyId, { inviteId }), 'PARTY_INVITE_UNAVAILABLE')
  const joined = await update(second, 'accept', partyId, { inviteId })
  expect(joined.party!.members.map((member) => member.characterId)).toEqual([
    lead.character,
    second.character,
  ])
  expect(await update(second, 'accept', partyId, { inviteId })).toEqual(joined)
  expect(await read(alt)).toEqual({
    otherCharacterName: 'second',
    otherCharacterPartyId: partyId,
    party: null,
    invitations: [],
  })
  await denied(() => update(alt, 'create'), 'PARTY_ALREADY_JOINED')
  await denied(
    () => update(second, 'invite', partyId, { target: 'third' }),
    'PARTY_LEADER_REQUIRED',
  )
  const pending = await invite(partyId, 'third')
  await update(lead, 'leave', partyId)
  expect((await read(second)).party!.leaderCharacterId).toBe(second.character)
  expect((await read(third)).invitations).toEqual([])
  await denied(
    () => update(third, 'accept', partyId, { inviteId: pending }),
    'PARTY_INVITE_UNAVAILABLE',
  )
  expect((await update(alt, 'leave', partyId)).otherCharacterName).toBeNull()
  expect((await db.query('select id from app_private.parties')).rows).toEqual([])
})

it('limits the roster to three and invalidates superseded or expired readiness', async () => {
  const partyId = (await update(lead, 'create')).party!.id
  await update(second, 'accept', partyId, { inviteId: await invite(partyId, 'second') })
  const firstCheck = (await update(lead, 'startReady', partyId)).party!.readyCheck!.id
  expect((await update(lead, 'startReady', partyId)).party!.readyCheck!.id).toBe(firstCheck)
  await update(lead, 'ready', partyId, { check: firstCheck, ready: true })
  await update(second, 'ready', partyId, { check: firstCheck, ready: true })
  expect((await read(second)).party!.members.map((member) => member.ready)).toEqual([true, true])
  await update(second, 'ready', partyId, { check: firstCheck, ready: false })
  expect((await read(lead)).party!.members.map((member) => member.ready)).toEqual([true, false])
  const inviteThird = await invite(partyId, 'third')
  const inviteFourth = await invite(partyId, 'fourth')
  await update(third, 'accept', partyId, { inviteId: inviteThird })
  expect((await read(lead)).party!.members).toHaveLength(3)
  expect((await read(lead)).party!.readyCheck).toBeNull()
  expect((await read(fourth)).invitations).toEqual([])
  await denied(
    () => update(fourth, 'accept', partyId, { inviteId: inviteFourth }),
    'PARTY_INVITE_UNAVAILABLE',
  )
  await denied(() => update(lead, 'invite', partyId, { target: 'fourth' }), 'PARTY_FULL')
  await denied(
    () => update(lead, 'ready', partyId, { check: firstCheck, ready: true }),
    'PARTY_READY_CHANGED',
  )
  const secondCheck = (await update(lead, 'startReady', partyId)).party!.readyCheck!.id
  expect(secondCheck).not.toBe(firstCheck)
  await db.query(
    "update app_private.parties set ready_expires_at = clock_timestamp() - interval '1 second' where id = $1",
    [partyId],
  )
  expect((await read(lead)).party!.readyCheck).toBeNull()
  await denied(
    () => update(second, 'ready', partyId, { check: secondCheck, ready: true }),
    'PARTY_READY_CHANGED',
  )
})

it('honors revoked friendships, blocks, declines, cancellations and expiry', async () => {
  const partyId = (await update(lead, 'create')).party!.id
  const blocked = await invite(partyId, 'second')
  await db.query(
    'insert into app_private.chat_blocks (blocker_character_id,blocked_character_id) values ($1,$2)',
    [second.character, lead.character],
  )
  expect((await read(second)).invitations).toEqual([])
  await denied(
    () => update(second, 'accept', partyId, { inviteId: blocked }),
    'PARTY_INVITE_UNAVAILABLE',
  )
  await denied(
    () => update(lead, 'invite', partyId, { target: 'second' }),
    'PARTY_TARGET_UNAVAILABLE',
  )
  await update(lead, 'cancelInvite', partyId, { inviteId: blocked })
  const declined = await invite(partyId, 'third')
  await update(third, 'decline', partyId, { inviteId: declined })
  await denied(
    () => update(third, 'accept', partyId, { inviteId: declined }),
    'PARTY_INVITE_UNAVAILABLE',
  )
  const expired = await invite(partyId, 'fourth')
  await db.query(
    "update app_private.party_invitations set expires_at = clock_timestamp() - interval '1 second' where id = $1",
    [expired],
  )
  expect((await read(fourth)).invitations).toEqual([])
  const fresh = await invite(partyId, 'fourth')
  expect(fresh).not.toBe(expired)
  await db.query('delete from app_private.chat_friendships where character_high = $1', [
    fourth.character,
  ])
  await denied(
    () => update(fourth, 'accept', partyId, { inviteId: fresh }),
    'PARTY_INVITE_UNAVAILABLE',
  )
})

it('keeps a rejoined member unready and removes a deleted leader from the visible roster', async () => {
  const partyId = (await update(lead, 'create')).party!.id
  await update(second, 'accept', partyId, { inviteId: await invite(partyId, 'second') })
  const oldCheck = (await update(lead, 'startReady', partyId)).party!.readyCheck!.id
  await update(second, 'ready', partyId, { check: oldCheck, ready: true })
  await update(second, 'leave', partyId)
  await update(second, 'accept', partyId, { inviteId: await invite(partyId, 'second') })
  expect((await read(second)).party!.readyCheck).toBeNull()
  await denied(
    () => update(second, 'ready', partyId, { check: oldCheck, ready: true }),
    'PARTY_READY_CHANGED',
  )
  expect((await update(lead, 'startReady', partyId)).party!.readyCheck).not.toBeNull()
  await db.query('delete from public.characters where id = $1', [lead.character])
  const reconnected = (await read(second)).party!
  expect(reconnected.leaderCharacterId).toBe(second.character)
  expect(reconnected.readyCheck).toBeNull()
  expect(reconnected.members.map((member) => member.characterId)).toEqual([second.character])
})
