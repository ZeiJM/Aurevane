import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'

const characters = Array.from({ length: 26 }, (_, index) => ({
  user: `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
  id: `20000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
  name: `Guild Tester ${index + 1}`,
}))
type Character = (typeof characters)[number]
const [founder, recruit, outsider, secondRecruit] = characters as [
  Character,
  Character,
  Character,
  Character,
]

type Guild = {
  id: string
  membershipId: string
  name: string
  role: string
  occupied: number
  roster: { id: string; name: string; role: string; isYou: boolean }[]
}
type GuildState = {
  guild: Guild | null
  incoming: { id: string; guildName: string; characterName: string }[]
  outgoing: { id: string; guildName: string; characterName: string }[]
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
  for (const character of characters) {
    await db.query('insert into auth.users values ($1)', [character.user])
    await db.query('insert into public.characters values ($1, $2, $3, $4, 1, null)', [
      character.id,
      character.user,
      character.name,
      character.name.toLowerCase().replaceAll(' ', ''),
    ])
  }
  for (const migration of [
    '20261017104500_social_chat_foundation.sql',
    '20261018033000_chat_friend_name_key_normalization.sql',
    '20261211223100_guild_foundation.sql',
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

async function read(character: Character) {
  const { rows } = await db.query<{ state: GuildState }>(
    'select public.guild_state_v1($1,$2) as state',
    [character.user, character.id],
  )
  return rows[0]!.state
}

async function act(
  character: Character,
  action: string,
  input: { guild?: string; subject?: string; value?: string } = {},
) {
  const { rows } = await db.query<{ state: GuildState }>(
    'select public.guild_command_v1($1,$2,$3,$4,$5,$6) as state',
    [
      character.user,
      character.id,
      action,
      input.guild ?? null,
      input.subject ?? null,
      input.value ?? null,
    ],
  )
  return rows[0]!.state
}

async function rejects(operation: () => Promise<unknown>, marker: string) {
  await db.exec('savepoint guild_expected_error')
  await expect(operation()).rejects.toThrow(marker)
  await db.exec('rollback to savepoint guild_expected_error')
  await db.exec('release savepoint guild_expected_error')
}

async function create(character = founder, name = 'Willow Companions') {
  return (await act(character, 'create', { value: name })).guild!
}

async function allowInvites(character: Character, privacy = 'everyone') {
  await db.query('select public.chat_set_settings_v1($1,$2,$3)', [
    character.user,
    character.id,
    { groupInvitePrivacy: privacy },
  ])
}

async function invite(guild: Guild, target = recruit, owner = founder) {
  await allowInvites(target)
  const result = await act(owner, 'invite', { guild: guild.id, value: target.name })
  return result.outgoing.find((row) => row.characterName === target.name)!.id
}

describe('guild foundation', () => {
  it('keeps state and commands behind the service role and verifies the owning principal', async () => {
    const { rows } = await db.query(`
      select
        has_function_privilege('service_role','public.guild_state_v1(uuid,uuid)','execute') service_read,
        has_function_privilege('authenticated','public.guild_state_v1(uuid,uuid)','execute') browser_read,
        has_function_privilege('anon','public.guild_command_v1(uuid,uuid,text,uuid,uuid,text)','execute') anon_write,
        has_table_privilege('authenticated','app_private.guild_members','select') browser_roster
    `)
    expect(rows[0]).toEqual({
      service_read: true,
      browser_read: false,
      anon_write: false,
      browser_roster: false,
    })
    await rejects(() => read({ ...recruit, user: outsider.user }), 'GUILD_FORBIDDEN')
    await db.exec('set local role service_role')
    expect((await create()).roster[0]).toMatchObject({
      name: founder.name,
      role: 'owner',
      isYou: true,
    })
    await db.exec('reset role')
  })

  it('founding creates a single owner membership and normalizes name collisions', async () => {
    const guild = await create()
    expect(guild).toMatchObject({ name: 'Willow Companions', role: 'owner', occupied: 1 })
    expect(await read(outsider)).toEqual({ guild: null, incoming: [], outgoing: [] })
    await rejects(() => create(founder, 'Another Guild'), 'GUILD_ALREADY_MEMBER')
    await rejects(() => create(outsider, 'willow-companions'), 'GUILD_NAME_TAKEN')
    await rejects(() => create(outsider, 'A---'), 'GUILD_NAME_INVALID')
    const { rows } = await db.query('select count(*)::int as total from app_private.guilds')
    expect(rows[0]).toEqual({ total: 1 })
  })

  it('requires recipient consent, enforces scope, and makes duplicate referrals harmless', async () => {
    const guild = await create()
    await rejects(
      () => act(founder, 'invite', { guild: guild.id, value: recruit.name }),
      'GUILD_INVITE_UNAVAILABLE',
    )
    await db.query('select public.chat_friend_request_v1($1,$2,$3)', [
      founder.user,
      founder.id,
      recruit.name,
    ])
    await db.query('select public.chat_friend_respond_v1($1,$2,$3,true)', [
      recruit.user,
      recruit.id,
      founder.id,
    ])

    const args = { guild: guild.id, value: 'Ｇuild-Tester 2' }
    const initialInvite = await act(founder, 'invite', args)
    const subject = initialInvite.outgoing[0]!.id
    expect((await act(founder, 'invite', args)).outgoing).toEqual(initialInvite.outgoing)
    expect(await read(recruit)).toMatchObject({ guild: null, incoming: [{ id: subject }] })
    await rejects(() => act(outsider, 'accept', { subject }), 'GUILD_INVITATION_GONE')
    expect(await act(recruit, 'accept', { subject })).toMatchObject({
      guild: { id: guild.id, role: 'member', occupied: 2 },
      incoming: [],
    })
    expect((await read(founder)).outgoing).toEqual([])
    await rejects(() => act(recruit, 'accept', { subject }), 'GUILD_INVITATION_GONE')
    await rejects(
      () => act(recruit, 'invite', { guild: guild.id, value: outsider.name }),
      'GUILD_FORBIDDEN',
    )
  })

  it('honors changed privacy, blocks, declines, withdrawals, expiry, and bans', async () => {
    const guild = await create()
    const blockedOffer = await invite(guild)
    await allowInvites(recruit, 'nobody')
    expect((await read(recruit)).incoming).toEqual([])
    await rejects(() => act(recruit, 'accept', { subject: blockedOffer }), 'GUILD_INVITATION_GONE')
    await allowInvites(recruit)
    await db.query('select public.chat_block_v1($1,$2,$3,true)', [
      recruit.user,
      recruit.id,
      founder.id,
    ])
    await db.query('select public.chat_block_v1($1,$2,$3,false)', [
      recruit.user,
      recruit.id,
      founder.id,
    ])
    expect((await read(founder)).outgoing).toEqual([])
    await rejects(() => act(recruit, 'accept', { subject: blockedOffer }), 'GUILD_INVITATION_GONE')
    await rejects(() => invite(guild), 'GUILD_INVITE_LIMIT')

    const declined = await invite(guild, outsider)
    expect((await act(outsider, 'decline', { subject: declined })).incoming).toEqual([])
    expect((await read(founder)).outgoing).toEqual([])
    const withdrawn = await invite(guild, secondRecruit)
    expect((await act(founder, 'withdraw', { subject: withdrawn })).outgoing).toEqual([])
    expect((await read(secondRecruit)).incoming).toEqual([])

    const fifth = characters[4]!
    const expired = await invite(guild, fifth)
    await db.query(
      `
      update app_private.guild_invitations set created_at = clock_timestamp() - interval '8 days',
        expires_at = clock_timestamp() - interval '1 day' where id = $1
    `,
      [expired],
    )
    expect((await read(fifth)).incoming).toEqual([])
    await rejects(() => act(fifth, 'accept', { subject: expired }), 'GUILD_INVITATION_GONE')

    await db.query("update auth.users set banned_until = now() + interval '1 day' where id = $1", [
      fifth.user,
    ])
    await rejects(() => read(fifth), 'GUILD_FORBIDDEN')
    await rejects(() => invite(guild, fifth), 'GUILD_INVITE_UNAVAILABLE')
  })

  it('supports leave, stale membership protection, and an atomic ownership transfer', async () => {
    const guild = await create()
    const subject = await invite(guild)
    const joined = (await act(recruit, 'accept', { subject })).guild!
    const open = await invite(guild, secondRecruit)
    await rejects(
      () => act(founder, 'leave', { guild: guild.id, subject: guild.membershipId }),
      'GUILD_TRANSFER_FIRST',
    )
    await rejects(
      () => act(recruit, 'leave', { guild: guild.id, subject: guild.membershipId }),
      'GUILD_CHANGED',
    )
    await rejects(
      () => act(recruit, 'remove', { guild: guild.id, subject: guild.membershipId }),
      'GUILD_FORBIDDEN',
    )

    expect(
      (await act(founder, 'transfer', { guild: guild.id, subject: joined.membershipId })).guild
        ?.role,
    ).toBe('member')
    expect((await read(recruit)).guild?.role).toBe('owner')
    await rejects(() => act(secondRecruit, 'accept', { subject: open }), 'GUILD_INVITATION_GONE')
    expect(
      (await act(founder, 'leave', { guild: guild.id, subject: guild.membershipId })).guild,
    ).toBeNull()
    expect(
      (await act(recruit, 'leave', { guild: guild.id, subject: joined.membershipId })).guild,
    ).toBeNull()
    expect((await create(outsider)).id).not.toEqual(guild.id)
  })

  it('withdraws alternate invitations and archives or succeeds a permanently deleted owner', async () => {
    const guild = await create()
    const alternate = await create(outsider, 'Amber Watch')
    const primaryOffer = await invite(guild)
    const alternateOffer = await invite(alternate, recruit, outsider)
    const joined = (await act(recruit, 'accept', { subject: primaryOffer })).guild!
    await rejects(
      () => act(recruit, 'accept', { subject: alternateOffer }),
      'GUILD_INVITATION_GONE',
    )
    await db.query('delete from public.characters where id = $1', [founder.id])
    expect((await read(recruit)).guild).toMatchObject({
      id: guild.id,
      membershipId: joined.membershipId,
      role: 'owner',
    })
    await db.query('delete from public.characters where id = $1', [recruit.id])
    const { rows } = await db.query(
      'select archived_at is not null as archived from app_private.guilds where id = $1',
      [guild.id],
    )
    expect(rows[0]).toEqual({ archived: true })
  })

  it('keeps a blocked guildmate on the owner’s roster for removal, preserving existing membership until acted on', async () => {
    const guild = await create()
    const subject = await invite(guild)
    const joined = (await act(recruit, 'accept', { subject })).guild!
    await db.query('select public.chat_block_v1($1,$2,$3,true)', [
      recruit.user,
      recruit.id,
      founder.id,
    ])
    expect((await read(recruit)).guild?.roster.map((member) => member.name)).toEqual([recruit.name])
    expect((await read(founder)).guild?.roster.map((member) => member.name)).toEqual([
      founder.name,
      recruit.name,
    ])
    await rejects(
      () => act(founder, 'transfer', { guild: guild.id, subject: joined.membershipId }),
      'GUILD_CHANGED',
    )
    await act(founder, 'remove', { guild: guild.id, subject: joined.membershipId })
    expect((await read(recruit)).guild).toBeNull()
  })

  it('rechecks capacity at acceptance without committing a partial response', async () => {
    const guild = await create()
    const subject = await invite(guild)
    for (const member of characters.slice(2, 25)) {
      await db.query(
        "insert into app_private.guild_members (guild_id, character_id, role) values ($1, $2, 'member')",
        [guild.id, member.id],
      )
    }
    await rejects(() => act(recruit, 'accept', { subject }), 'GUILD_FULL')
    expect((await read(recruit)).incoming[0]?.id).toBe(subject)
    const ownerState = (await read(founder)).guild!
    await act(founder, 'remove', { guild: guild.id, subject: ownerState.roster[1]!.id })
    expect((await act(recruit, 'accept', { subject })).guild?.occupied).toBe(24)
  })
})
