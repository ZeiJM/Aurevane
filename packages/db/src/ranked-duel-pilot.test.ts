import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest'

const accounts = Array.from({ length: 4 }, (_, index) => ({
  user: `10000000-0000-4000-8000-00000000000${index + 1}`,
  character: `20000000-0000-4000-8000-00000000000${index + 1}`,
}))
const [first, second, third, fourth] = accounts as [
  (typeof accounts)[number],
  (typeof accounts)[number],
  (typeof accounts)[number],
  (typeof accounts)[number],
]
type Account = (typeof accounts)[number]

let db: PGlite

beforeAll(async () => {
  db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create schema app_private;
    create table auth.users(id uuid primary key, banned_until timestamptz);
    create table public.characters(id uuid primary key, user_id uuid not null, name text, level int, portrait_ref text);
    create table app_private.character_deletion_requests (
      character_id uuid primary key references public.characters(id) on delete cascade
    );
  `)
  for (const [index, account] of accounts.entries()) {
    await db.query('insert into auth.users values ($1)', [account.user])
    await db.query('insert into public.characters values ($1,$2,$3,1,$4)', [
      account.character,
      account.user,
      `Fighter ${index + 1}`,
      'default',
    ])
  }
  for (const migration of [
    '20260815205500_server_architecture_foundation.sql',
    '20260817021658_battle_session_persistence.sql',
    '20260817021718_battle_snapshot_fail_closed.sql',
    '20260818145212_pv1f_single_active_game_session.sql',
    '20260820130000_pvp_lobbies_and_spectation.sql',
    '20260820161500_pvp_function_ambiguity_hardening.sql',
    '20260820223000_pvp_battle_persistence_and_quality.sql',
    '20260821024756_pvp_turn_timer_options.sql',
    '20260821170000_pvp_spectator_persistence_and_chat.sql',
    '20260821170100_pvp_spectator_active_lock.sql',
    '20260821180500_battle_intent_retry_hardening.sql',
    '20260822122209_pvp_turn_handoff_contention_fix.sql',
    '20260823033500_pvp_spectator_join_ambiguity_fix.sql',
    '20260824020500_pvp_lobby_unseat_reseat.sql',
    '20260826164500_pvp_lobby_join_preserve_ready.sql',
    '20261211220200_ranked_duel_pilot.sql',
    '20261211220300_ranked_duel_turn_clock.sql',
  ]) {
    await db.exec(
      readFileSync(new URL(`../../../supabase/migrations/${migration}`, import.meta.url), 'utf8'),
    )
  }
}, 30000)
beforeEach(() => db.exec('begin'))
afterEach(() => db.exec('rollback'))
afterAll(() => db?.close())

type Receipt = {
  state: string
  rating: number
  wins: number
  losses: number
  draws: number
  offerId: string
  battleSessionId: string | null
}
async function queue(account: Account, action: string, offerId?: string) {
  const result = await db.query<{ receipt: Receipt }>(
    'select public.update_ranked_duel_queue_v1($1,$2,$3,$4) receipt',
    [account.user, account.character, action, offerId ?? null],
  )
  return result.rows[0]!.receipt
}

async function reject(operation: () => Promise<unknown>, message: string) {
  await db.exec('savepoint before_rejection')
  await expect(operation()).rejects.toThrow(message)
  await db.exec('rollback to savepoint before_rejection')
}

async function createOffer() {
  expect(await queue(first, 'join')).toMatchObject({ state: 'queued', rating: 1000 })
  const offer = await queue(second, 'join')
  expect(offer).toMatchObject({ state: 'offered' })
  return offer.offerId
}

async function createBattle(lobbyId: string, actor: Account, ranked = true) {
  const { rows: members } = await db.query<{
    user_id: string
    character_id: string
    team_index: number
  }>(
    'select user_id, character_id, team_index from app_private.pvp_lobby_members where lobby_id = $1 order by team_index',
    [lobbyId],
  )
  const participants = members.map((member) => ({
    ...member,
    combatant_id: `character:${member.character_id}`,
  }))
  const battleId = `duel:${lobbyId}`
  const snapshot = {
    tactical: {
      battle: {
        battleId,
        rulesVersion: 1,
        contentVersion: 1,
        lifecycle: 'active',
        turnNumber: 1,
        currentTurn: { combatantId: participants[0]?.combatant_id },
        rng: { algorithm: 'xorshift32-v1', seed: 7, state: 7, draws: 0 },
        combatants: participants.map((member) => ({
          id: member.combatant_id,
          teamId: `team:${member.team_index}`,
        })),
      },
    },
  }
  const rpc = ranked ? 'create_ranked_duel_session_v1' : 'create_pvp_battle_session_v1'
  const { rows } = await db.query<{ battle_session_id: string; battle_key: string }>(
    `select * from public.${rpc}($1,$2,$3,1,1,$4,$5)`,
    [actor.user, lobbyId, battleId, snapshot, participants],
  )
  return rows[0]!
}

async function finishBattle(battleSessionId: string, winningTeam: string | null, version: number) {
  await db.query(
    `update app_private.battle_sessions set lifecycle = 'completed', current_version = $2,
       current_snapshot = jsonb_set(current_snapshot, '{tactical,battle,lifecycle}', '"completed"')
     where id = $1`,
    [battleSessionId, version],
  )
  await db.query(
    `insert into app_private.battle_snapshots(battle_session_id,battle_version,snapshot)
     select id,$2,current_snapshot from app_private.battle_sessions where id = $1`,
    [battleSessionId, version],
  )
  await db.query(
    'insert into app_private.battle_events(battle_session_id,battle_version,event_index,event) values ($1,$2,0,$3)',
    [battleSessionId, version, { event: 'battle_completed', winningTeamId: winningTeam }],
  )
}

it('authorizes only the service and keeps repeat joins on one queue entry', async () => {
  const { rows } = await db.query(
    `select has_function_privilege('authenticated','public.update_ranked_duel_queue_v1(uuid,uuid,text,uuid)','EXECUTE') as browser,
       has_function_privilege('service_role','public.update_ranked_duel_queue_v1(uuid,uuid,text,uuid)','EXECUTE') as server`,
  )
  expect(rows).toEqual([{ browser: false, server: true }])
  await reject(
    () => queue({ ...first, character: second.character }, 'join'),
    'RANKED_CHARACTER_NOT_OWNED',
  )
  expect(await queue(first, 'join')).toMatchObject({ state: 'queued' })
  expect(await queue(first, 'join')).toMatchObject({ state: 'queued' })
  expect(await queue(first, 'leave')).toMatchObject({ state: 'idle' })
  expect(await queue(first, 'status')).toMatchObject({ state: 'idle' })
  await db.query("update auth.users set banned_until = now() + interval '1 day' where id = $1", [
    second.user,
  ])
  await reject(() => queue(second, 'join'), 'RANKED_CHARACTER_NOT_OWNED')
  await db.query('insert into app_private.character_deletion_requests values ($1)', [
    third.character,
  ])
  await reject(() => queue(third, 'join'), 'RANKED_CHARACTER_NOT_OWNED')
})

it('requires both players and protects the staged lobby, then reconnects to exactly one private duel', async () => {
  const id = await createOffer()
  expect(await queue(first, 'status')).toMatchObject({ state: 'offered', offerId: id })
  expect(await queue(third, 'accept', id)).toMatchObject({ state: 'idle', offerId: null })
  await reject(
    () => db.query('select public.set_pvp_lobby_ready_v1($1,$2,false)', [first.user, id]),
    'RANKED_LOBBY_IS_MANAGED',
  )
  expect(await queue(first, 'accept', id)).toMatchObject({ state: 'accepted' })
  await reject(() => createBattle(id, first), 'RANKED_OFFER_EXPIRED')
  expect(await queue(second, 'accept', id)).toMatchObject({ state: 'ready' })
  await reject(() => createBattle(id, first, false), 'RANKED_LOBBY_IS_MANAGED')
  const battle = await createBattle(id, second)
  expect(await createBattle(id, first)).toEqual(battle)
  expect(await queue(first, 'status')).toMatchObject({
    state: 'battle',
    battleSessionId: battle.battle_session_id,
    offerId: null,
  })
  const { rows } = await db.query(
    `select public.get_pvp_spectator_view_v1($1) spectator,
       (select count(*)::integer from public.join_pvp_spectator_v1($2,$1)) admitted,
       public.get_pvp_battle_metadata_v1($3,$4)->'ranked_duel' ranked`,
    [battle.battle_key, third.user, first.user, battle.battle_session_id],
  )
  expect(rows).toEqual([{ spectator: null, admitted: 0, ranked: true }])
})

it('persists the ranked clock at admission and a turn change, and keeps repeat ticks read-only', async () => {
  const id = await createOffer()
  await queue(first, 'accept', id)
  await queue(second, 'accept', id)
  const { battle_session_id: session } = await createBattle(id, first)
  const {
    rows: [initial],
  } = await db.query<{ combatant_id: string; duration: number }>(
    `select combatant_id, extract(epoch from deadline_at - updated_at)::int duration
     from app_private.pvp_turn_clocks where battle_session_id = $1`,
    [session],
  )
  expect(initial).toMatchObject({ duration: 45 })
  const read = async (account: Account) => {
    const { rows } = await db.query<{ clock: unknown }>(
      'select public.ensure_pvp_turn_clock_v1($1,$2) clock',
      [account.user, session],
    )
    return rows[0]!.clock
  }
  expect(await read(third)).toBeNull()
  const started = await read(first)
  expect(started).toMatchObject({ active: true, turn_number: 1, turn_timer_seconds: 45 })
  expect(await read(second)).toEqual(started)

  await db.query(
    `update app_private.pvp_turn_clocks set deadline_at = clock_timestamp() - interval '1 second'
     where battle_session_id = $1`,
    [session],
  )
  await db.query(
    'update app_private.battle_sessions set current_snapshot = current_snapshot where id = $1',
    [session],
  )
  expect(await read(second)).toMatchObject({ turn_number: 1, expired: true })

  const nextActor = `character:${initial!.combatant_id.endsWith(first.character) ? second.character : first.character}`
  await db.query(
    `update app_private.battle_sessions set current_snapshot = jsonb_set(
       jsonb_set(current_snapshot, '{tactical,battle,turnNumber}', '2'),
       '{tactical,battle,currentTurn,combatantId}', to_jsonb($2::text)) where id = $1`,
    [session, nextActor],
  )
  expect(await read(first)).toMatchObject({
    turn_number: 2,
    combatant_id: nextActor,
    expired: false,
  })
  await reject(
    () =>
      db.query(
        `update app_private.battle_sessions set current_snapshot = current_snapshot - 'rankedDuelPolicyVersion' where id = $1`,
        [session],
      ),
    'RANKED_DUEL_POLICY_CHANGED',
  )
  await finishBattle(session, 'team:1', 2)
  expect(await read(first)).toEqual({ active: false, turn_timer_seconds: null })
})

it('expires offline entries and rejects decisions for a declined or elapsed offer', async () => {
  await queue(third, 'join')
  await db.query(
    "update app_private.ranked_duel_queue set expires_at = now() - interval '5 seconds' where user_id = $1",
    [third.user],
  )
  const firstOffer = await createOffer()
  expect(await queue(second, 'decline', firstOffer)).toMatchObject({ state: 'idle' })
  expect(await queue(first, 'status')).toMatchObject({ state: 'idle' })

  const currentOffer = await createOffer()
  expect(currentOffer).not.toBe(firstOffer)
  expect(await queue(first, 'accept', firstOffer)).toMatchObject({
    state: 'offered',
    offerId: currentOffer,
  })
  await db.query(
    "update app_private.ranked_duel_matches set offer_expires_at = now() - interval '5 seconds' where lobby_id = $1",
    [currentOffer],
  )
  expect(await queue(first, 'status')).toMatchObject({ state: 'idle' })
  expect(await queue(second, 'accept', currentOffer)).toMatchObject({ state: 'idle' })
  await reject(() => createBattle(currentOffer, first), 'PVP_LOBBY_NOT_WAITING')
})

it('applies a ranked win once, applies draw Elo, and keeps casual results out of ratings', async () => {
  const id = await createOffer()
  await queue(first, 'accept', id)
  await queue(second, 'accept', id)
  const battle = await createBattle(id, first)
  const {
    rows: [result],
  } = await db.query<{ user_a: string }>(
    'select user_a from app_private.ranked_duel_matches where lobby_id = $1',
    [id],
  )
  const winningTeam = result!.user_a === first.user ? 'team:0' : 'team:1'
  await finishBattle(battle.battle_session_id, winningTeam, 2)
  await finishBattle(battle.battle_session_id, winningTeam, 3)
  expect(await queue(first, 'status')).toMatchObject({ rating: 1016, wins: 1, losses: 0, draws: 0 })
  expect(await queue(second, 'status')).toMatchObject({ rating: 984, wins: 0, losses: 1, draws: 0 })

  const drawOffer = await createOfferAfterRating()
  await queue(first, 'accept', drawOffer)
  await queue(second, 'accept', drawOffer)
  const draw = await createBattle(drawOffer, first)
  await finishBattle(draw.battle_session_id, null, 2)
  expect(await queue(first, 'status')).toMatchObject({ rating: 1015, wins: 1, draws: 1 })
  expect(await queue(second, 'status')).toMatchObject({ rating: 985, losses: 1, draws: 1 })

  const created = await db.query<{ id: string }>(
    "select public.create_pvp_lobby_v1($1,$2,'1v1',1,1) id",
    [third.user, third.character],
  )
  const resultLobby = await db.query<{ id: string; lobby_key: string }>(
    'select id,lobby_key from app_private.pvp_lobbies where id = $1',
    [created.rows[0]!.id],
  )
  const casualLobby = resultLobby.rows[0]!
  await db.query('select public.join_pvp_lobby_v1($1,$2,$3)', [
    fourth.user,
    fourth.character,
    casualLobby.lobby_key,
  ])
  for (const player of [third, fourth]) {
    await db.query('select public.set_pvp_lobby_ready_v1($1,$2,true)', [
      player.user,
      casualLobby.id,
    ])
  }
  const casual = await createBattle(casualLobby.id, third, false)
  const {
    rows: [casualClock],
  } = await db.query<{ clock: unknown }>('select public.ensure_pvp_turn_clock_v1($1,$2) clock', [
    third.user,
    casual.battle_session_id,
  ])
  expect(casualClock!.clock).toMatchObject({ active: true, turn_timer_seconds: 60 })
  const {
    rows: [visible],
  } = await db.query<{ spectator: object | null }>(
    'select public.get_pvp_spectator_view_v1($1) spectator',
    [casual.battle_key],
  )
  expect(visible!.spectator).not.toBeNull()
  await finishBattle(casual.battle_session_id, 'team:0', 2)
  expect(await queue(third, 'status')).toMatchObject({ rating: 1000, wins: 0 })
  expect(await queue(fourth, 'status')).toMatchObject({ rating: 1000, losses: 0 })
})

async function createOfferAfterRating() {
  expect(await queue(first, 'join')).toMatchObject({ state: 'queued' })
  const offer = await queue(second, 'join')
  expect(offer).toMatchObject({ state: 'offered' })
  return offer.offerId
}

it('widens the rating band gradually while still enforcing its maximum', async () => {
  await db.query(
    'insert into app_private.ranked_duel_ratings(user_id,rating) values ($1,1250),($2,1600)',
    [second.user, third.user],
  )
  expect(await queue(first, 'join')).toMatchObject({ state: 'queued' })
  expect(await queue(second, 'join')).toMatchObject({ state: 'queued' })
  expect(await queue(third, 'join')).toMatchObject({ state: 'queued' })
  await db.query(
    "update app_private.ranked_duel_queue set queued_at = now() - interval '90 seconds' where user_id = $1",
    [first.user],
  )
  expect(await queue(third, 'status')).toMatchObject({ state: 'queued' })
  expect(await queue(first, 'status')).toMatchObject({ state: 'offered' })
  expect(await queue(second, 'status')).toMatchObject({ state: 'offered' })
  expect(await queue(third, 'status')).toMatchObject({ state: 'queued' })
})

it('rejects launch when an accepted player has entered another battle', async () => {
  const id = await createOffer()
  await queue(first, 'accept', id)
  await queue(second, 'accept', id)
  const unrelated = await db.query<{ id: string }>(
    "select public.create_pvp_lobby_v1($1,$2,'1v1',1,1) id",
    [first.user, first.character],
  )
  const lobbyId = unrelated.rows[0]!.id
  const {
    rows: [lobby],
  } = await db.query<{ lobby_key: string }>(
    'select lobby_key from app_private.pvp_lobbies where id = $1',
    [lobbyId],
  )
  await db.query('select public.join_pvp_lobby_v1($1,$2,$3)', [
    third.user,
    third.character,
    lobby!.lobby_key,
  ])
  for (const player of [first, third]) {
    await db.query('select public.set_pvp_lobby_ready_v1($1,$2,true)', [player.user, lobbyId])
  }
  const casual = await createBattle(lobbyId, first, false)
  await reject(() => createBattle(id, second), 'RANKED_PLAYER_BUSY')
  const {
    rows: [active],
  } = await db.query<{ battle_session_id: string }>(
    'select * from public.get_active_battle_for_user_v1($1)',
    [first.user],
  )
  expect(active?.battle_session_id).toBe(casual.battle_session_id)
})
