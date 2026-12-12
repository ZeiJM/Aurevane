import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'

const actors = Array.from({ length: 4 }, (_, index) => ({
  user: `10000000-0000-4000-8000-00000000000${index + 1}`,
  id: `20000000-0000-4000-8000-00000000000${index + 1}`,
  name: `Vowbond Tester ${index + 1}`,
}))
type Actor = (typeof actors)[number]
const [first, second, outsider, other] = actors as [Actor, Actor, Actor, Actor]

type VowbondState = {
  bond: {
    id: string
    partner: string | null
    showOnProfile: boolean
    profileVisible: boolean
    hearthCharacterId: string | null
  } | null
  proposals: { id: string; name: string; incoming: boolean }[]
  friends: { id: string; name: string }[]
}

let db: PGlite

beforeAll(async () => {
  db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema app_private; create schema cron;
    create function cron.schedule(text, text, text) returns bigint language sql as $$ select 1::bigint $$;
    create table auth.users(id uuid primary key, banned_until timestamptz);
    create table public.characters (
      id uuid primary key, user_id uuid not null references auth.users(id) on delete cascade,
      name text not null, name_key text unique not null, level int, portrait_ref text
    );
    create table public.character_presence(character_id uuid primary key, last_seen_at timestamptz);
    create table app_private.character_deletion_requests (
      character_id uuid primary key references public.characters(id) on delete cascade
    );
  `)
  for (const actor of actors) {
    await db.query('insert into auth.users values ($1)', [actor.user])
    await db.query('insert into public.characters values ($1,$2,$3,$4,1,null)', [
      actor.id,
      actor.user,
      actor.name,
      actor.name.toLowerCase().replaceAll(' ', ''),
    ])
  }
  for (const migration of [
    '20261017104500_social_chat_foundation.sql',
    '20261017190931_social_chat_followups.sql',
    '20261018033000_chat_friend_name_key_normalization.sql',
    '20261211223600_vowbond.sql',
  ]) {
    const sql = readFileSync(
      new URL(`../../../supabase/migrations/${migration}`, import.meta.url),
      'utf8',
    )
    await db.exec(sql.replace('create extension if not exists pg_cron;', ''))
  }
}, 30_000)
beforeEach(() => db.exec('begin'))
afterEach(() => db.exec('rollback'))
afterAll(() => db?.close())

async function read(actor: Actor) {
  const { rows } = await db.query<{ state: VowbondState }>(
    'select public.vowbond_state_v1($1,$2) state',
    [actor.user, actor.id],
  )
  return rows[0]!.state
}

async function act(actor: Actor, action: string, subject: string, visible?: boolean) {
  const { rows } = await db.query<{ state: VowbondState }>(
    'select public.vowbond_command_v1($1,$2,$3,$4,$5) state',
    [actor.user, actor.id, action, subject, visible ?? null],
  )
  return rows[0]!.state
}

async function profile(viewer: Actor, subject: Actor) {
  const { rows } = await db.query<{ name: string | null }>(
    'select public.vowbond_profile_link_v1($1,$2,$3) name',
    [viewer.user, viewer.id, subject.id],
  )
  return rows[0]!.name
}

async function friendship(left = first, right = second) {
  await db.query('select public.chat_friend_request_v1($1,$2,$3)', [left.user, left.id, right.name])
  await db.query('select public.chat_friend_respond_v1($1,$2,$3,true)', [
    right.user,
    right.id,
    left.id,
  ])
}

async function block(actor: Actor, subject: Actor, active = true) {
  await db.query('select public.chat_block_v1($1,$2,$3,$4)', [
    actor.user,
    actor.id,
    subject.id,
    active,
  ])
}

async function propose(left = first, right = second, visible = false) {
  await friendship(left, right)
  return (await act(left, 'propose', right.id, visible)).proposals[0]!.id
}

async function rejects(operation: () => Promise<unknown>, marker: string) {
  await db.exec('savepoint vowbond_test_error')
  await expect(operation()).rejects.toThrow(marker)
  await db.exec('rollback to savepoint vowbond_test_error')
  await db.exec('release savepoint vowbond_test_error')
}

it('restricts the domain RPCs and verifies the character and account pair', async () => {
  const { rows } = await db.query(`
    select
      has_function_privilege('service_role', 'public.vowbond_state_v1(uuid,uuid)', 'execute') service_read,
      has_function_privilege('authenticated', 'public.vowbond_profile_link_v1(uuid,uuid,uuid)', 'execute') browser_profile,
      has_function_privilege('anon', 'public.vowbond_command_v1(uuid,uuid,text,uuid,boolean)', 'execute') anon_write,
      has_table_privilege('authenticated', 'app_private.vowbond_events', 'select') browser_audit
  `)
  expect(rows[0]).toEqual({
    service_read: true,
    browser_profile: false,
    anon_write: false,
    browser_audit: false,
  })
  await rejects(() => read({ ...first, user: outsider.user }), 'VOWBOND_FORBIDDEN')
  await rejects(() => profile({ ...first, user: outsider.user }, second), 'VOWBOND_FORBIDDEN')
  await db.exec('set local role service_role')
  expect(await read(first)).toEqual({ bond: null, proposals: [], friends: [] })
  await db.exec('reset role')
})

it('requires current friendship, distinct accounts, invite privacy, and an explicit answer', async () => {
  await rejects(() => act(first, 'propose', second.id, true), 'VOWBOND_UNAVAILABLE')
  await friendship()
  await db.query('update public.characters set user_id = $1 where id = $2', [first.user, second.id])
  await rejects(() => act(first, 'propose', second.id, false), 'VOWBOND_UNAVAILABLE')
  await db.query('update public.characters set user_id = $1 where id = $2', [
    second.user,
    second.id,
  ])
  await db.query('select public.chat_set_settings_v1($1,$2,$3)', [
    second.user,
    second.id,
    { groupInvitePrivacy: 'nobody' },
  ])
  await rejects(() => act(first, 'propose', second.id, false), 'VOWBOND_UNAVAILABLE')
  await db.query('select public.chat_set_settings_v1($1,$2,$3)', [
    second.user,
    second.id,
    { groupInvitePrivacy: 'friends' },
  ])
  await rejects(() => act(first, 'propose', second.id), 'VOWBOND_INVALID')
  const pending = await act(first, 'propose', second.id, true)
  const proposal = pending.proposals[0]!.id
  expect(pending.bond).toBeNull()
  expect((await read(second)).proposals[0]).toMatchObject({
    id: proposal,
    name: first.name,
    incoming: true,
  })
  await rejects(() => act(first, 'accept', proposal, true), 'VOWBOND_FORBIDDEN')
  await rejects(() => act(second, 'propose', first.id, true), 'VOWBOND_PROPOSAL_EXISTS')
  await rejects(() => act(outsider, 'accept', proposal, true), 'VOWBOND_GONE')
  await rejects(() => act(second, 'accept', proposal), 'VOWBOND_INVALID')
  expect((await act(second, 'accept', proposal, false)).bond).toMatchObject({
    id: proposal,
    partner: first.name,
    profileVisible: false,
    hearthCharacterId: first.id,
  })
  expect(await profile(outsider, second)).toBeNull()
})

it('publishes visibility only after separate choices and honors the viewer’s blocks', async () => {
  const proposal = await propose(first, second, true)
  await act(second, 'accept', proposal, false)
  expect(await profile(outsider, first)).toBeNull()
  expect((await act(second, 'visibility', proposal, true)).bond?.profileVisible).toBe(true)
  expect(await profile(outsider, first)).toBe(second.name)
  expect(await profile(outsider, second)).toBe(first.name)
  await block(outsider, first)
  expect(await profile(outsider, first)).toBeNull()
  expect(await profile(outsider, second)).toBeNull()
  await act(first, 'visibility', proposal, false)
  expect(await profile(other, second)).toBeNull()
})

it('dissolves on one partner’s decision and never restores revoked visibility after unblocking', async () => {
  const proposal = await propose(first, second, true)
  await act(second, 'accept', proposal, true)
  await block(first, second)
  expect((await read(second)).bond).toMatchObject({
    id: proposal,
    partner: null,
    showOnProfile: false,
    profileVisible: false,
    hearthCharacterId: null,
  })
  expect(await profile(outsider, first)).toBeNull()
  await rejects(() => act(second, 'visibility', proposal, true), 'VOWBOND_UNAVAILABLE')
  await block(first, second, false)
  expect(await profile(outsider, first)).toBeNull()
  await block(first, second)
  expect((await act(second, 'dissolve', proposal)).bond).toBeNull()
  expect((await read(first)).bond).toBeNull()
  await rejects(() => act(first, 'visibility', proposal, true), 'VOWBOND_GONE')
  const { rows } = await db.query<{ event: string }>(
    'select event from app_private.vowbond_events where bond_id = $1 order by id',
    [proposal],
  )
  expect(rows.map(({ event }) => event)).toEqual([
    'proposed',
    'accepted',
    'blocked',
    'blocked',
    'dissolved',
  ])
})

it('does not grant a whisper exception or dissolve on normal friendship removal', async () => {
  const proposal = await propose()
  await act(second, 'accept', proposal, false)
  await db.query('select public.chat_set_settings_v1($1,$2,$3)', [
    second.user,
    second.id,
    { whisperPrivacy: 'friends' },
  ])
  expect((await read(first)).bond?.hearthCharacterId).toBe(second.id)
  await db.query('select public.chat_friend_remove_v1($1,$2,$3)', [first.user, first.id, second.id])
  expect((await read(first)).bond).toMatchObject({ id: proposal, hearthCharacterId: null })
  expect((await read(second)).bond?.id).toBe(proposal)
})

it('only accepts live proposals and atomically closes other offers for either partner', async () => {
  const proposal = await propose()
  const competingOffer = await propose(outsider, first)
  await act(second, 'accept', proposal, false)
  expect((await read(outsider)).proposals).toEqual([])
  await rejects(() => act(first, 'accept', competingOffer, true), 'VOWBOND_GONE')
  await rejects(() => act(outsider, 'propose', first.id, false), 'VOWBOND_UNAVAILABLE')

  const expired = await propose(outsider, other)
  await db.query(
    `
    update app_private.vowbonds set proposed_at = clock_timestamp() - interval '8 days',
      expires_at = clock_timestamp() - interval '1 day' where id = $1
  `,
    [expired],
  )
  expect((await read(other)).proposals).toEqual([])
  await rejects(() => act(other, 'accept', expired, false), 'VOWBOND_GONE')
  const newOffer = (await act(outsider, 'propose', other.id, false)).proposals[0]!.id
  expect(newOffer).not.toBe(expired)
  expect((await act(other, 'decline', newOffer)).proposals).toEqual([])
  await rejects(() => act(outsider, 'propose', other.id, false), 'VOWBOND_PROPOSAL_LIMIT')
})

it('invalidates pending offers after a block and after the proposer withdraws', async () => {
  const proposal = await propose()
  await block(second, first)
  await block(second, first, false)
  expect((await read(first)).proposals).toEqual([])
  await rejects(() => act(second, 'accept', proposal, false), 'VOWBOND_GONE')
  const withdrawn = await propose(first, other)
  await rejects(() => act(other, 'withdraw', withdrawn), 'VOWBOND_FORBIDDEN')
  expect((await act(first, 'withdraw', withdrawn)).proposals).toEqual([])
  expect((await read(other)).proposals).toEqual([])
})

it('clears partner slots safely when a character is permanently deleted', async () => {
  const proposal = await propose()
  await act(second, 'accept', proposal, false)
  await db.query('delete from public.characters where id = $1', [first.id])
  expect((await read(second)).bond).toBeNull()
  const { rows } = await db.query<{ status: string }>(
    'select status from app_private.vowbonds where id = $1',
    [proposal],
  )
  expect(rows[0]?.status).toBe('dissolved')
  const replacement = await propose(second, outsider)
  expect((await act(outsider, 'accept', replacement, false)).bond?.partner).toBe(second.name)
})
