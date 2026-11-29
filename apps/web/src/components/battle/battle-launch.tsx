'use client'

import type { ArenaNpc } from '@aurevane/validation/combat/npc-design'
import type { TacticalHallArenaId } from '@aurevane/game-core/combat/tactical-hall-arenas'
import {
  getTacticalHallRecord,
  type TacticalHallRecordId,
} from '@aurevane/game-core/combat/tactical-hall-records'
import type {
  PvpMapBias,
  PvpMapSize,
  PvpMode,
  PvpTurnTimerSeconds,
} from '@aurevane/validation/combat/pvp'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

import { AurevaneImage } from '@/components/media/aurevane-image'

import type { PvpLobbyView } from '@/server/battle/pvp-lobby-service'

import { PVP_MAP_SIZES, pvpMapProfile } from '@/lib/battle/pvp-map-presentation'

import styles from './battle-launch.module.css'
import { ArenaNpcCard } from './arena-npc-card'
import { PvpLobbyModal } from './pvp-lobby-modal'

interface BattleLaunchProps {
  characterId: string
  characterName: string
  initialJoinKey?: string | null
  arenaNpcs?: readonly ArenaNpc[]
  /** Opens a PVP popup on load (also used by tests, which cannot click). */
  initialPvpDialog?: 'create' | 'join' | null
}

type HallSection = 'ai' | 'pvp' | 'spectate' | 'matchmaking'

interface ApiErrorBody {
  error?: { message?: string }
}

const VISIBLE_RECORD_IDS: readonly TacticalHallRecordId[] = [
  'recruit-sparring',
  'guided-fundamentals',
  'mastery-trial',
]

const ARENAS: readonly { id: TacticalHallArenaId; name: string; scale: string; summary: string }[] =
  [
    {
      id: 'basic-training-floor',
      name: 'Basic Training Floor',
      scale: '5×3',
      summary: 'Compact teaching floor for the guided fundamentals exercise.',
    },
    {
      id: 'duel-yard',
      name: 'Duel Yard',
      scale: '9×7',
      summary: 'Full duel arena with difficult ground, elevation, and flanking room.',
    },
    {
      id: 'crossroads-court',
      name: 'Crossroads Court',
      scale: '12×7',
      summary: 'Close engagement: cross the difficult center or take an open flank.',
    },
    {
      id: 'terraced-yard',
      name: 'Terraced Yard',
      scale: '15×7',
      summary: 'Long approach with raised side platforms and a ground-level route.',
    },
  ]

const DEFAULT_PVP_MODE: PvpMode = '1v1'
const PVP_LOBBY_SESSION_STORAGE_KEY = 'aurevane:pvp-lobby-id'
const PVP_MODES: readonly { id: PvpMode; label: string; detail: string }[] = [
  { id: '1v1', label: '1v1 Duel', detail: 'Two combatants · one per side' },
  { id: '2v2', label: '2v2 Clash', detail: 'Four combatants · two per side' },
  { id: '3v3', label: '3v3 Skirmish', detail: 'Six combatants · three per side' },
  { id: '1v1v1', label: 'Three-Way', detail: 'Three lone combatants · three factions' },
  { id: 'flex-teams', label: 'Flexible Teams', detail: 'Choose 1–3 combatants on each side' },
]

const PHONE_QUERY = '(max-width: 760px)'

function subscribePhone(notify: () => void) {
  const query = window.matchMedia(PHONE_QUERY)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

/** Phones show short format names in the picker; the description line below carries the detail. */
function usePhoneLayout() {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  )
}

const subscribeNothing = () => () => undefined

/** Dialogs render on <body> so the shell's stacking contexts and bottom dock can never cover them. */
function useBodyPortal() {
  const canPortal = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  )
  return (node: React.ReactNode) =>
    canPortal && typeof document !== 'undefined' ? createPortal(node, document.body) : node
}

function recordDisplayName(recordId: TacticalHallRecordId, fallback: string): string {
  return recordId === 'recruit-sparring' ? 'AI Sparring' : fallback
}

function formatPvpLobbyKeyInput(value: string): string {
  const compact = value
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 11)
  if (compact.length <= 3) return compact
  if (compact.length <= 7) return `${compact.slice(0, 3)}-${compact.slice(3)}`
  return `${compact.slice(0, 3)}-${compact.slice(3, 7)}-${compact.slice(7)}`
}

function isCompletePvpLobbyKey(value: string): boolean {
  return /^AVL-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(value)
}

export function BattleLaunch({
  characterId,
  initialJoinKey = null,
  arenaNpcs = [],
  initialPvpDialog = null,
}: BattleLaunchProps) {
  const router = useRouter()
  const launchLock = useRef(false)
  const phone = usePhoneLayout()
  const inBody = useBodyPortal()
  const joinAttempted = useRef(false)
  const restoreAttempted = useRef(false)
  const [section, setSection] = useState<HallSection>('ai')
  const [pvpDialog, setPvpDialog] = useState<'create' | 'join' | null>(
    initialJoinKey ? 'join' : initialPvpDialog,
  )
  const [recordId, setRecordId] = useState<TacticalHallRecordId | null>('recruit-sparring')
  const [arenaId, setArenaId] = useState<TacticalHallArenaId>('duel-yard')
  const [arenaNpcId, setArenaNpcId] = useState('')
  const [allyCount, setAllyCount] = useState(0)
  const [enemyCount, setEnemyCount] = useState(1)
  const [pvpMode, setPvpMode] = useState<PvpMode | null>(DEFAULT_PVP_MODE)
  const [teamASize, setTeamASize] = useState(1)
  const [teamBSize, setTeamBSize] = useState(1)
  const [mapSize, setMapSize] = useState<PvpMapSize>('medium')
  const [elevationBias, setElevationBias] = useState<PvpMapBias>('neutral')
  const [terrainBias, setTerrainBias] = useState<PvpMapBias>('neutral')
  const [turnTimerSeconds, setTurnTimerSeconds] = useState<PvpTurnTimerSeconds>(60)
  const [joinKey, setJoinKey] = useState(() => formatPvpLobbyKeyInput(initialJoinKey ?? ''))
  const [battleKey, setBattleKey] = useState('')
  const [pvpLobby, setPvpLobby] = useState<PvpLobbyView | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedRecord = recordId ? getTacticalHallRecord(recordId) : null
  const arenaNpc =
    recordId === 'recruit-sparring' ? arenaNpcs.find((npc) => npc.id === arenaNpcId) : undefined

  function chooseSection(next: HallSection) {
    setSection(next)
    setError(null)
  }

  function chooseRecord(nextRecordId: TacticalHallRecordId) {
    const nextRecord = getTacticalHallRecord(nextRecordId)
    setSection('ai')
    setRecordId(nextRecordId)
    setArenaId(nextRecord.defaultArenaId)
    setError(null)
  }

  function openPvpLobby(lobby: PvpLobbyView) {
    sessionStorage.setItem(PVP_LOBBY_SESSION_STORAGE_KEY, lobby.lobbyId)
    setSection('pvp')
    setPvpDialog(null)
    setPvpLobby(lobby)
  }

  function dismissPvpLobby() {
    sessionStorage.removeItem(PVP_LOBBY_SESSION_STORAGE_KEY)
    setPvpLobby(null)
  }

  async function launchAiBattle() {
    if (!selectedRecord || launchLock.current || pending) return
    launchLock.current = true
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/battles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterId,
          arenaId: arenaNpc?.arenaId ?? arenaId,
          battleHallRecordId: selectedRecord.id,
          ...(arenaNpc
            ? { arenaNpcId: arenaNpc.id }
            : selectedRecord.id === 'recruit-sparring'
              ? { allyCount, enemyCount }
              : {}),
          idempotencyKey: crypto.randomUUID(),
        }),
      })
      const body = (await response.json()) as {
        battle?: { battleSessionId?: string }
      } & ApiErrorBody
      if (!response.ok || !body.battle?.battleSessionId) {
        throw new Error(body.error?.message ?? 'The battle could not be started.')
      }
      sessionStorage.setItem(
        `aurevane:tactical-record:${body.battle.battleSessionId}`,
        selectedRecord.id,
      )
      router.push(`/game/battle/${body.battle.battleSessionId}`)
    } catch (launchError) {
      setError(
        launchError instanceof Error ? launchError.message : 'The battle could not be started.',
      )
      setPending(false)
      launchLock.current = false
    }
  }

  async function createLobby() {
    if (!pvpMode || pending) return
    setSection('pvp')
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/pvp/lobbies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterId,
          mode: pvpMode,
          mapSize,
          elevationBias,
          terrainBias,
          turnTimerSeconds,
          ...(pvpMode === 'flex-teams' ? { teamASize, teamBSize } : {}),
        }),
      })
      const body = (await response.json()) as { lobby?: PvpLobbyView } & ApiErrorBody
      if (!response.ok || !body.lobby) {
        throw new Error(body.error?.message ?? 'The PvP lobby could not be created.')
      }
      openPvpLobby(body.lobby)
    } catch (lobbyError) {
      setError(
        lobbyError instanceof Error ? lobbyError.message : 'The PvP lobby could not be created.',
      )
    } finally {
      setPending(false)
    }
  }

  const joinLobby = useCallback(
    async (key: string) => {
      if (pending) return
      const normalized = formatPvpLobbyKeyInput(key)
      setJoinKey(normalized)
      if (!isCompletePvpLobbyKey(normalized)) {
        setError('Enter the full Lobby Key. Capitalization and dashes are formatted for you.')
        return
      }
      setPending(true)
      setError(null)
      setSection('pvp')
      try {
        const response = await fetch('/api/pvp/lobbies/join', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ characterId, lobbyKey: normalized }),
        })
        const body = (await response.json()) as { lobby?: PvpLobbyView } & ApiErrorBody
        if (!response.ok || !body.lobby) {
          throw new Error(body.error?.message ?? 'That lobby could not be joined.')
        }
        setJoinKey(normalized)
        sessionStorage.setItem(PVP_LOBBY_SESSION_STORAGE_KEY, body.lobby.lobbyId)
        setPvpDialog(null)
        setPvpLobby(body.lobby)
      } catch (joinError) {
        setError(joinError instanceof Error ? joinError.message : 'That lobby could not be joined.')
      } finally {
        setPending(false)
      }
    },
    [characterId, pending],
  )

  useEffect(() => {
    if (restoreAttempted.current) return
    restoreAttempted.current = true

    function joinFromInitialKey() {
      if (!initialJoinKey || joinAttempted.current) return
      joinAttempted.current = true
      void joinLobby(initialJoinKey)
    }

    const lobbyId = sessionStorage.getItem(PVP_LOBBY_SESSION_STORAGE_KEY)
    if (!lobbyId) {
      joinFromInitialKey()
      return
    }

    let cancelled = false
    async function restoreLobby(restoredLobbyId: string) {
      try {
        const response = await fetch(`/api/pvp/lobbies/${encodeURIComponent(restoredLobbyId)}`, {
          cache: 'no-store',
        })
        const body = (await response.json()) as { lobby?: PvpLobbyView } & ApiErrorBody
        if (cancelled) return
        if (!response.ok || !body.lobby) {
          if (response.status >= 400 && response.status < 500) {
            sessionStorage.removeItem(PVP_LOBBY_SESSION_STORAGE_KEY)
            joinFromInitialKey()
          }
          return
        }
        if (body.lobby.status !== 'waiting') {
          sessionStorage.removeItem(PVP_LOBBY_SESSION_STORAGE_KEY)
          joinFromInitialKey()
          return
        }
        setSection('pvp')
        setPvpDialog(null)
        setPvpLobby(body.lobby)
      } catch {
        // Keep the stored lobby id so a transient connection problem does not discard the lobby.
      }
    }

    void restoreLobby(lobbyId)
    return () => {
      cancelled = true
    }
  }, [initialJoinKey, joinLobby])

  async function spectateBattle() {
    if (pending) return
    setSection('spectate')
    const normalized = battleKey.trim().toUpperCase()
    if (!normalized) {
      setError('Enter a Battle Key to open a spectator view.')
      return
    }
    setPending(true)
    setError(null)
    try {
      const response = await fetch(`/api/pvp/spectate/${encodeURIComponent(normalized)}`, {
        method: 'POST',
        cache: 'no-store',
      })
      const body = (await response.json()) as ApiErrorBody & { spectator?: unknown }
      if (!response.ok || !body.spectator) {
        throw new Error(body.error?.message ?? 'No spectatable battle uses that key.')
      }
      router.push(`/game/battle/spectate/${encodeURIComponent(normalized)}`)
    } catch (spectateError) {
      setError(
        spectateError instanceof Error ? spectateError.message : 'That battle could not be opened.',
      )
      setPending(false)
    }
  }

  return (
    <section
      data-hall-concept="true"
      className={styles.page}
      id="battle-launch"
      aria-labelledby="battle-launch-title"
    >
      <header className={styles.heading} data-hall-scene="true">
        <AurevaneImage
          assetId="environment.battle.arcane-lake-terrace"
          className={styles.heroMedia}
          sizes="(max-width: 760px) 100vw, 72vw"
        />
        <span className={styles.heroWash} aria-hidden="true" />
        <div className={styles.headingCopy}>
          <span className={styles.pageIcon} aria-hidden="true">
            ⚔
          </span>
          <div>
            <p className={styles.eyebrow}>Test your skill. Find your next challenge.</p>
            <h1 id="battle-launch-title">Battle Hall</h1>
            <small>Practice, compete, and witness the art of battle.</small>
          </div>
        </div>
        <blockquote>
          “Discipline in combat
          <br />
          reveals the truest self.”
          <cite>— An Aurevane Proverb</cite>
        </blockquote>
      </header>

      <nav
        className={styles.categoryGrid}
        data-hall-mode-rail="true"
        aria-label="Battle Hall sections"
      >
        <button
          type="button"
          data-active={section === 'ai' || undefined}
          data-tone="ai"
          aria-pressed={section === 'ai'}
          onClick={() => chooseSection('ai')}
        >
          <span aria-hidden="true">⚔</span>
          <strong>Sparring Yard</strong>
        </button>
        <button
          type="button"
          data-active={section === 'pvp' || undefined}
          data-tone="pvp"
          aria-pressed={section === 'pvp'}
          onClick={() => chooseSection('pvp')}
        >
          <span aria-hidden="true">♟</span>
          <strong>PVP</strong>
        </button>
        <button
          type="button"
          data-active={section === 'matchmaking' || undefined}
          aria-pressed={section === 'matchmaking'}
          onClick={() => chooseSection('matchmaking')}
        >
          <span aria-hidden="true">✧</span>
          <strong>Arena Queue</strong>
        </button>
        <button
          type="button"
          data-active={section === 'spectate' || undefined}
          data-tone="spectate"
          aria-pressed={section === 'spectate'}
          onClick={() => chooseSection('spectate')}
        >
          <span aria-hidden="true">◉</span>
          <strong>Spectate</strong>
        </button>
      </nav>

      {section === 'matchmaking' ? (
        <section className="av-matchmaking" aria-labelledby="matchmaking-title">
          <span className="av-soon">Coming Soon</span>
          <div className="av-matchmaking-sigil" aria-hidden="true">
            ⚔
          </div>
          <h2 id="matchmaking-title">A worthy rival awaits.</h2>
          <p>
            Matchmaking will help you find your next opponent. For now, create a direct PvP lobby or
            join a friend with a battle key.
          </p>
          <button type="button" className="av-action" onClick={() => chooseSection('pvp')}>
            Open direct PvP →
          </button>
        </section>
      ) : null}
      <div className={styles.workspaceGrid} hidden={section === 'matchmaking'}>
        <section
          className={styles.workspace}
          data-tone="ai"
          data-hall-workspace="ai"
          data-has-selection={selectedRecord !== null || undefined}
          data-selected={section === 'ai' || undefined}
          data-hall-active-workspace="true"
          aria-labelledby="ai-battles-heading"
          hidden={section !== 'ai'}
        >
          <div className={styles.workspaceHeading}>
            <div>
              <h2 id="ai-battles-heading">Choose your arena.</h2>
            </div>
            <blockquote>
              A safer tomorrow
              <br />
              is built through practice.
            </blockquote>
          </div>

          <div className={styles.workspaceBody} data-hall-scroll-body="true">
            {recordId === 'recruit-sparring' && arenaNpcs.length > 0 ? (
              <div className={styles.arenaControlRow}>
                <label>
                  <span>Opponent</span>
                  <select
                    value={arenaNpcId}
                    disabled={pending}
                    onChange={(event) => setArenaNpcId(event.target.value)}
                  >
                    <option value="">Battle Hall Recruit</option>
                    {arenaNpcs.map((npc) => (
                      <option key={npc.id} value={npc.id}>
                        {npc.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
            <div className={styles.arenaControlRow}>
              <label>
                <span>Field</span>
                <select
                  aria-label="AI sparring arena"
                  value={arenaNpc?.arenaId ?? arenaId}
                  onChange={(event) => setArenaId(event.target.value as TacticalHallArenaId)}
                  disabled={
                    pending ||
                    Boolean(arenaNpc) ||
                    recordId === 'guided-fundamentals' ||
                    recordId === 'mastery-trial'
                  }
                >
                  {(recordId === 'guided-fundamentals'
                    ? ARENAS.filter((arena) => arena.id === selectedRecord?.defaultArenaId)
                    : recordId === 'mastery-trial'
                      ? ARENAS.filter((arena) => arena.id === 'terraced-yard')
                      : ARENAS.filter((arena) => arena.id !== 'basic-training-floor')
                  ).map((arena) => (
                    <option key={arena.id} value={arena.id}>
                      {arena.name} · {arena.scale}
                    </option>
                  ))}
                </select>
              </label>
              {recordId === 'recruit-sparring' && !arenaNpc ? (
                <fieldset className={styles.participants}>
                  <legend>Participants</legend>
                  <div>
                    <label>
                      <span>Allies</span>
                      <select
                        aria-label="AI sparring allies"
                        value={allyCount}
                        disabled={pending}
                        onChange={(event) => {
                          const next = Number(event.target.value)
                          setAllyCount(next)
                          setEnemyCount((count) => Math.min(count, 5 - next))
                        }}
                      >
                        {[0, 1, 2].map((count) => (
                          <option key={count} value={count}>
                            {count}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Enemies</span>
                      <select
                        aria-label="AI sparring enemies"
                        value={enemyCount}
                        disabled={pending}
                        onChange={(event) => setEnemyCount(Number(event.target.value))}
                      >
                        {Array.from({ length: 5 - allyCount }, (_, index) => index + 1).map(
                          (count) => (
                            <option key={count} value={count}>
                              {count}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </div>
                </fieldset>
              ) : null}
            </div>

            <nav className={styles.modePicker} aria-label="AI arenas">
              <label className={styles.visuallyHiddenSelect}>
                <span>Battle mode</span>
                <select
                  id="ai-mode"
                  aria-label="Battle mode"
                  aria-describedby={selectedRecord ? 'ai-record-purpose' : undefined}
                  value={recordId ?? ''}
                  onChange={(event) => {
                    const next = event.target.value as TacticalHallRecordId | ''
                    if (next) chooseRecord(next)
                  }}
                  disabled={pending}
                >
                  <option value="">Choose a battle mode…</option>
                  {VISIBLE_RECORD_IDS.map((id) => {
                    const record = getTacticalHallRecord(id)
                    return (
                      <option key={id} value={id}>
                        {recordDisplayName(id, record.name)}
                      </option>
                    )
                  })}
                </select>
              </label>

              {VISIBLE_RECORD_IDS.map((id) => {
                const record = getTacticalHallRecord(id)
                const recommendation =
                  id === 'recruit-sparring'
                    ? ['Recommended for', 'all players']
                    : id === 'guided-fundamentals'
                      ? ['Ideal for', 'new players']
                      : ['For experienced', 'players']
                return (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={recordId === id}
                    data-selected={recordId === id || undefined}
                    onClick={() => chooseRecord(id)}
                    disabled={pending}
                  >
                    <span className={styles.modeIcon} aria-hidden="true">
                      {id === 'recruit-sparring' ? '⚔' : id === 'guided-fundamentals' ? '▣' : '★'}
                    </span>
                    <span className={styles.modeCopy}>
                      <strong>{recordDisplayName(id, record.name)}</strong>
                      <small>{record.purpose}</small>
                    </span>
                    <span className={styles.modeRecommendation}>
                      <small>{recommendation[0]}</small>
                      <b>{recommendation[1]}</b>
                    </span>
                  </button>
                )
              })}
            </nav>

            {selectedRecord ? (
              <div className={styles.selectedPanel}>
                {arenaNpc ? <ArenaNpcCard {...arenaNpc} /> : null}
                <p className={styles.recordPurpose} id="ai-record-purpose">
                  {selectedRecord.purpose}
                </p>
                <footer className={styles.panelActions} data-hall-action-row="true">
                  <button
                    type="button"
                    className={styles.primaryAction}
                    onClick={() => void launchAiBattle()}
                    disabled={pending}
                  >
                    {pending ? 'Entering…' : 'Enter Battle'}
                  </button>
                </footer>
              </div>
            ) : null}
          </div>
        </section>

        <section
          className={styles.workspace}
          data-tone="pvp"
          data-hall-workspace="pvp"
          data-selected={section === 'pvp' || undefined}
          data-hall-active-workspace="true"
          aria-labelledby="pvp-heading"
          hidden={section !== 'pvp'}
        >
          <div className={styles.pvpStage}>
            <aside className={styles.pvpVista} aria-hidden="true">
              <AurevaneImage
                assetId="environment.battle-hall.courtyard"
                sizes="(max-width: 900px) 100vw, 18vw"
              />
              <blockquote>
                Strategy reveals character.
                <br />
                Combat reveals truth.
              </blockquote>
            </aside>

            <div className={styles.pvpContent}>
              <div className={styles.workspaceHeading}>
                <div>
                  <h2 id="pvp-heading">PVP</h2>
                  <p>Create a private battle or join with a key to fight another player.</p>
                </div>
                <blockquote>“Greater minds make a greater tomorrow.”</blockquote>
              </div>

              <div className={styles.workspaceBody} data-hall-scroll-body="true">
                <div className={styles.pvpChoices} role="group" aria-label="PvP lobby actions">
                  <button
                    type="button"
                    className={styles.pvpChoice}
                    data-choice="create"
                    aria-label="Create Lobby"
                    aria-describedby="pvp-choice-create-hint"
                    aria-haspopup="dialog"
                    disabled={pending}
                    onClick={() => {
                      setError(null)
                      setPvpDialog('create')
                    }}
                  >
                    <span aria-hidden="true">⚔</span>
                    <strong>Create Lobby</strong>
                    <small id="pvp-choice-create-hint">
                      Set the rules and host a private battle.
                    </small>
                  </button>
                  <button
                    type="button"
                    className={styles.pvpChoice}
                    data-choice="join"
                    aria-label="Join by Key"
                    aria-describedby="pvp-choice-join-hint"
                    aria-haspopup="dialog"
                    disabled={pending}
                    onClick={() => {
                      setError(null)
                      setPvpDialog('join')
                    }}
                  >
                    <span aria-hidden="true">⚿</span>
                    <strong>Join by Key</strong>
                    <small id="pvp-choice-join-hint">
                      Enter the Lobby Key a host shared with you.
                    </small>
                  </button>
                </div>
                <p className={styles.note}>
                  <span aria-hidden="true">i</span>
                  Battles are private and never publicly listed. Settings lock when the lobby opens.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section
          className={styles.workspace}
          data-tone="spectate"
          data-hall-workspace="spectate"
          data-selected={section === 'spectate' || undefined}
          data-hall-active-workspace="true"
          aria-label="Spectate battles"
          hidden={section !== 'spectate'}
        >
          <div className={styles.workspaceBody} data-hall-scroll-body="true">
            <figure className={styles.spectateVista}>
              <AurevaneImage
                assetId="environment.battle-hall.courtyard"
                sizes="(max-width: 900px) 100vw, 64vw"
              />
              <figcaption>
                <strong>Real strategy lives in every battle.</strong>
                <span>Observe. Learn. Improve.</span>
              </figcaption>
            </figure>

            <footer className={styles.spectateActions} data-hall-action-row="true">
              <div className={styles.keyEntry}>
                <input
                  value={battleKey}
                  onChange={(event) => setBattleKey(event.target.value.toUpperCase())}
                  placeholder="Enter a Battle Key (e.g. AVB-0000-0000)"
                  aria-label="Battle Key"
                  autoComplete="off"
                />
                <button
                  type="button"
                  className={styles.primaryAction}
                  disabled={pending || !battleKey.trim()}
                  onClick={() => void spectateBattle()}
                >
                  {pending ? 'Opening…' : 'Spectate Battle'}
                </button>
              </div>
            </footer>

            <aside className={styles.readOnlyNote}>
              <span aria-hidden="true">◉</span>
              <div>
                <strong>Read-Only Arena Access</strong>
                <p>
                  Spectate battles in real time, watching the live board and combat state without
                  submitting any commands. Battles are private and accessed only by key.
                </p>
              </div>
            </aside>
          </div>
        </section>
      </div>

      {error && !pvpDialog ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {pvpDialog && !pvpLobby
        ? inBody(
            <div
              className={styles.pvpDialogBackdrop}
              role="presentation"
              onPointerDown={() => {
                if (!pending) setPvpDialog(null)
              }}
            >
              <section
                className={styles.pvpDialog}
                data-pvp-dialog={pvpDialog}
                role="dialog"
                aria-modal="true"
                aria-labelledby="pvp-dialog-title"
                onPointerDown={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  if (event.key === 'Escape' && !pending) setPvpDialog(null)
                }}
              >
                <header className={styles.pvpDialogHeader}>
                  <h2 id="pvp-dialog-title">
                    {pvpDialog === 'create' ? 'Create Lobby' : 'Join by Key'}
                  </h2>
                  <button
                    type="button"
                    className={styles.pvpDialogClose}
                    aria-label="Close"
                    disabled={pending}
                    onClick={() => setPvpDialog(null)}
                  >
                    ×
                  </button>
                </header>
                <div className={styles.pvpDialogBody}>
                  {pvpDialog === 'create' ? (
                    <article
                      className={styles.setupCard}
                      data-pvp-create-card
                      data-pvp-entry="create"
                    >
                      <div className={styles.formatRow}>
                        <label htmlFor="pvp-mode">Battle format</label>
                        <select
                          id="pvp-mode"
                          aria-describedby="pvp-format-description"
                          value={pvpMode ?? ''}
                          onChange={(event) =>
                            setPvpMode((event.target.value || null) as PvpMode | null)
                          }
                          disabled={pending}
                        >
                          <option value="">Choose a PvP format…</option>
                          {PVP_MODES.map((mode) => (
                            <option value={mode.id} key={mode.id}>
                              {phone ? mode.label : `${mode.label} — ${mode.detail}`}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p id="pvp-format-description" className={styles.formatDescription}>
                        {PVP_MODES.find((mode) => mode.id === pvpMode)?.detail ??
                          'Choose a battle format to see its team arrangement.'}
                      </p>

                      {pvpMode === 'flex-teams' ? (
                        <div className={styles.flexSizes} data-pvp-team-sizes>
                          <label>
                            Team 1
                            <select
                              value={teamASize}
                              onChange={(event) => setTeamASize(Number(event.target.value))}
                            >
                              {[1, 2, 3].map((size) => (
                                <option key={size} value={size}>
                                  {size} player{size > 1 ? 's' : ''}
                                </option>
                              ))}
                            </select>
                          </label>
                          <span>VS</span>
                          <label>
                            Team 2
                            <select
                              value={teamBSize}
                              onChange={(event) => setTeamBSize(Number(event.target.value))}
                            >
                              {[1, 2, 3].map((size) => (
                                <option key={size} value={size}>
                                  {size} player{size > 1 ? 's' : ''}
                                </option>
                              ))}
                            </select>
                          </label>
                        </div>
                      ) : null}

                      <div data-pvp-settings-panel aria-label="PvP battle settings">
                        <fieldset data-pvp-setting-group>
                          <legend>Map size</legend>
                          <div data-pvp-setting-options>
                            {PVP_MAP_SIZES.map((value) => (
                              <button
                                key={value}
                                type="button"
                                aria-pressed={mapSize === value}
                                data-selected={mapSize === value || undefined}
                                onClick={() => setMapSize(value)}
                                disabled={pending}
                              >
                                {pvpMapProfile(value).description}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                        <fieldset data-pvp-setting-group>
                          <legend>Elevation</legend>
                          <div data-pvp-setting-options>
                            {(['less', 'neutral', 'more'] as const).map((value) => (
                              <button
                                key={value}
                                type="button"
                                aria-pressed={elevationBias === value}
                                data-selected={elevationBias === value || undefined}
                                onClick={() => setElevationBias(value)}
                                disabled={pending}
                              >
                                {value === 'less' ? 'Less' : value === 'more' ? 'More' : 'Neutral'}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                        <fieldset data-pvp-setting-group>
                          <legend>Difficult ground</legend>
                          <div data-pvp-setting-options>
                            {(['less', 'neutral', 'more'] as const).map((value) => (
                              <button
                                key={value}
                                type="button"
                                aria-pressed={terrainBias === value}
                                data-selected={terrainBias === value || undefined}
                                onClick={() => setTerrainBias(value)}
                                disabled={pending}
                              >
                                {value === 'less' ? 'Less' : value === 'more' ? 'More' : 'Neutral'}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                        <fieldset data-pvp-setting-group>
                          <legend>Turn timer</legend>
                          <div data-pvp-setting-options>
                            {[
                              { value: 60 as const, label: '60s' },
                              { value: 120 as const, label: '120s' },
                              { value: null, label: 'None' },
                            ].map((option) => (
                              <button
                                key={option.label}
                                type="button"
                                aria-pressed={turnTimerSeconds === option.value}
                                data-selected={turnTimerSeconds === option.value || undefined}
                                onClick={() => setTurnTimerSeconds(option.value)}
                                disabled={pending}
                                aria-label={
                                  option.value === null
                                    ? 'No turn timer'
                                    : `${option.value} second turn timer`
                                }
                              >
                                {option.label}
                              </button>
                            ))}
                          </div>
                        </fieldset>
                      </div>
                    </article>
                  ) : (
                    <article className={styles.joinCard} data-pvp-entry="join">
                      <p>
                        Join a private battle using a Lobby Key shared by its host. Battles are
                        private, not publicly listed.
                      </p>
                      <label htmlFor="lobby-key">Lobby Key</label>
                      <input
                        id="lobby-key"
                        value={joinKey}
                        onChange={(event) => setJoinKey(formatPvpLobbyKeyInput(event.target.value))}
                        placeholder="AVL-0000-0000"
                        title="Paste or type a Lobby Key. Capitals and dashes are added automatically."
                        autoComplete="off"
                        autoCapitalize="characters"
                        spellCheck={false}
                        maxLength={13}
                      />
                    </article>
                  )}
                </div>
                {error ? (
                  <p className={styles.error} role="alert">
                    {error}
                  </p>
                ) : null}
                <footer className={styles.pvpDialogActions}>
                  <button
                    type="button"
                    className={styles.secondaryAction}
                    disabled={pending}
                    onClick={() => setPvpDialog(null)}
                  >
                    Cancel
                  </button>
                  {pvpDialog === 'create' ? (
                    <button
                      type="button"
                      className={styles.primaryAction}
                      disabled={!pvpMode || pending}
                      onClick={() => void createLobby()}
                    >
                      {pending ? 'Preparing…' : 'Create Battle Lobby'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.primaryAction}
                      disabled={pending || !isCompletePvpLobbyKey(joinKey)}
                      onClick={() => void joinLobby(joinKey)}
                    >
                      {pending ? 'Joining…' : 'Join Battle Lobby'}
                    </button>
                  )}
                </footer>
              </section>
            </div>,
          )
        : null}

      {pvpLobby ? (
        <PvpLobbyModal
          initialLobby={pvpLobby}
          localCharacterId={characterId}
          onLeave={dismissPvpLobby}
        />
      ) : null}
    </section>
  )
}
