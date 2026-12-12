'use client'

import { battlefieldBoardStyle, battlefieldTileStyle } from './battlefield-board-layout'

import { battlefieldSceneryId, battlefieldSceneryStyle } from '@/media/battlefield-scenery'

import { BattlefieldWalkingToken } from './battlefield-walking-token'
import { useBattlefieldWalks } from './battlefield-walks'
import { useBattleAppearanceCues } from './use-battle-appearance-cues'

import { SkillEffectTimingProvider } from '../character/skill-effect-timing-context'

import { useBattleMobileChronicle } from './use-battle-mobile-chronicle'
import { useDesktopBattleLayout } from './battle-responsive-layout'
import mobileStyles from './battle-mobile-layout.module.css'

import { BATTLE_EFFECT_KEYBOARD_HELP } from './battle-effect-keyboard-navigation'
import { spectatorLinkEnded } from './battle-recovery-navigation'
import { BattleFacingIndicator } from './battle-facing-indicator'
import {
  BattleGroundAreaLayer,
  battleGroundAreaLabel,
  battleGroundAreaDescriptions,
} from './battle-ground-area-layer'
import { BattleTerraceTerrain, battleTerrainSurface } from './battle-terrace-terrain'

import { BattleRouteFrame } from './battle-route-frame'
import { useBattleTabCyclePrevention } from './battle-tab-cycle-prevention'

import { BattleTerrainToggle } from './battle-terrain-toggle'
import { battleTerrainName } from './battle-terrain-key-presentation'
import { BattleCombatantCard } from './battle-combatant-card'
import { pvpParticipantAccent } from './battle-combatant-colors'
import { buildDisplayedPlacementByTile } from './battle-geometry'
import { BattleVersusEmblem } from './battle-versus-emblem'
import { BattleLogPanel } from './battle-log-panel'
import { BattleChronicleHeading } from './battle-chronicle-heading'
import {
  battlePresentationParticipantMap,
  type BattlePresentationParticipant,
} from './battle-runtime'

import { terrainOverlayAt } from '@aurevane/game-core/combat/terrain-overlays'
import { PV1F_MOVEMENT_COST_PER_TERRAIN_POINT } from '@aurevane/game-core/combat/pv1f-skills'
import {
  terrainOverlayDescription,
  terrainOverlaySummary,
} from '../../lib/battle/combat-interaction-presentation'

import type { CharacterPortraitRef } from '@aurevane/game-core/character/creation'
import { useEffect, useMemo, useState, type CSSProperties } from 'react'

import { DesktopBattleCombatantInspect } from '@/components/battle/desktop-battle-combatant-inspect'
import { PvpBattleChat } from '@/components/battle/pvp-battle-chat'
import { getStarterPortraitImageAssetId } from '@/media/character'
import type { PvpSpectatorView } from '@/server/battle/pvp-lobby-service'

import styles from './pvp-spectator-experience.module.css'

const MOVE_COST_PER_TERRAIN_POINT = PV1F_MOVEMENT_COST_PER_TERRAIN_POINT
const SPECTATOR_REFRESH_MS = 850

type GridPosition = { x: number; y: number }
type Facing = 'north' | 'east' | 'south' | 'west'

type ApiBody = {
  spectator?: PvpSpectatorView
  participantTitles?: Record<string, string | null>
  error?: { message?: string }
}

function positionKey(position: GridPosition): string {
  return `${position.x}:${position.y}`
}

function positionsEqual(left: GridPosition, right: GridPosition): boolean {
  return left.x === right.x && left.y === right.y
}

function teamName(teamIndex: number): string {
  return `Team ${teamIndex + 1}`
}

function participantName(
  participants: ReadonlyMap<string, BattlePresentationParticipant>,
  combatantId: string | null | undefined,
): string {
  if (!combatantId) return 'Awaiting next activation'
  return participants.get(combatantId)?.name ?? 'Unknown combatant'
}

export function PvpSpectatorExperience(props: Parameters<typeof PvpSpectatorExperienceContent>[0]) {
  const snapshot = props.initialSpectator.battle.snapshot
  return (
    <SkillEffectTimingProvider
      policy={snapshot.effectTimingPolicy ?? null}
      groundContactPolicyVersion={snapshot.groundContactPolicyVersion ?? null}
      frozenGroundPolicyVersion={snapshot.frozenGroundPolicyVersion ?? null}
      elementalDamagePolicyVersion={snapshot.elementalDamagePolicyVersion ?? null}
      reflectBarrierPolicyVersion={snapshot.reflectBarrierPolicyVersion ?? null}
      pairedStatusPolicyVersion={snapshot.pairedStatusPolicyVersion ?? null}
    >
      <PvpSpectatorExperienceContent {...props} />
    </SkillEffectTimingProvider>
  )
}

function PvpSpectatorExperienceContent({
  initialSpectator,
  initialParticipantTitles,
}: {
  initialSpectator: PvpSpectatorView
  initialParticipantTitles: Record<string, string | null>
}) {
  useBattleTabCyclePrevention()
  const { chronicleOpen, lowerPanelRef, toggleChronicle } = useBattleMobileChronicle()
  const desktopLayout = useDesktopBattleLayout()
  const [chronicleDetailsHost, setChronicleDetailsHost] = useState<HTMLDivElement | null>(null)
  const [chronicleDetailsOpen, setChronicleDetailsOpen] = useState(false)
  const [spectator, setSpectator] = useState(initialSpectator)
  const [participantTitles, setParticipantTitles] = useState(initialParticipantTitles)
  const [connectionNote, setConnectionNote] = useState<string | null>(null)
  const [copyNotice, setCopyNotice] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [inspectMode, setInspectMode] = useState(false)
  const [selectedCombatantId, setSelectedCombatantId] = useState<string | null>(null)
  const [selectedPosition, setSelectedPosition] = useState<GridPosition | null>(null)

  const battle = spectator.battle
  const scenery = battlefieldSceneryId(
    initialSpectator.battle.battleSessionId,
    initialSpectator.battle.snapshot.battlefieldScenery,
    initialSpectator.battle.snapshot.worldBattleOrigin,
  )
  const appearanceCues = useBattleAppearanceCues(battle.battleSessionId, battle.battleVersion)
  const battlefieldWalks = useBattlefieldWalks(battle)
  const tactical = battle.snapshot.tactical
  const battleState = tactical.battle
  const teamCount = spectator.mode === '1v1v1' ? 3 : 2
  const participantByCombatant = useMemo(
    () =>
      new Map(spectator.participants.map((participant) => [participant.combatantId, participant])),
    [spectator.participants],
  )
  const combatantNames = useMemo(
    () =>
      Object.fromEntries(
        spectator.participants.map((participant) => [
          participant.combatantId,
          participant.characterName,
        ]),
      ),
    [spectator.participants],
  )
  const presentationParticipants: BattlePresentationParticipant[] = spectator.participants.map(
    (participant) => ({
      combatantId: participant.combatantId,
      characterId: participant.characterId,
      name: participant.characterName,
      level: participant.characterLevel,
      teamIndex: participant.teamIndex,
      seatIndex: participant.seatIndex,
      profileImageUrl: participant.profileImageUrl,
      portraitAssetId: getStarterPortraitImageAssetId(
        participant.portraitRef as CharacterPortraitRef,
      ),
      local: false,
    }),
  )
  const inspectMetadata = useMemo(
    () => ({ participants: spectator.participants }),
    [spectator.participants],
  )
  const presentationByCombatant = battlePresentationParticipantMap(battle, presentationParticipants)
  const placementByTile = useMemo(() => buildDisplayedPlacementByTile(tactical), [tactical])
  const activeCombatantId = battleState.currentTurn?.combatantId ?? null
  const activeParticipant = activeCombatantId
    ? (participantByCombatant.get(activeCombatantId) ?? null)
    : null
  const actingTeamIndex = activeParticipant?.teamIndex ?? presentationParticipants[0]?.teamIndex
  const activeCombatant = activeCombatantId
    ? (battleState.combatants.find((combatant) => combatant.id === activeCombatantId) ?? null)
    : null
  const selectedTile = selectedPosition
    ? (tactical.tiles.find((tile) => positionsEqual(tile.position, selectedPosition)) ?? null)
    : null
  const selectedPlacement = selectedPosition
    ? (placementByTile.get(positionKey(selectedPosition)) ?? null)
    : null
  const selectedTerrain = selectedTile
    ? (tactical.terrains.find((terrain) => terrain.id === selectedTile.terrainId) ?? null)
    : null

  const boardStyle = battlefieldBoardStyle(tactical)
  const combatantById = new Map(battleState.combatants.map((unit) => [unit.id, unit]))

  const teamSummaries = Array.from({ length: teamCount }, (_, teamIndex) => {
    const members = spectator.participants.filter(
      (participant) => participant.teamIndex === teamIndex,
    )
    let standing = 0
    for (const member of members) {
      const combatant = battleState.combatants.find(
        (candidate) => candidate.id === member.combatantId,
      )
      if (combatant && combatant.hp > 0) standing += 1
    }
    return { teamIndex, members, standing }
  })

  const livingTeams = teamSummaries.filter((team) => team.standing > 0)
  const winner =
    battleState.lifecycle === 'completed' && livingTeams.length === 1 ? livingTeams[0] : null
  const draw = battleState.lifecycle === 'completed' && winner === null

  useEffect(() => {
    let cancelled = false
    let timer: number | null = null
    let controller: AbortController | null = null

    const schedule = () => {
      if (cancelled) return
      timer = window.setTimeout(() => void refresh(), SPECTATOR_REFRESH_MS)
    }

    const refresh = async () => {
      controller = new AbortController()

      try {
        const response = await fetch(
          `/api/pvp/spectate/${encodeURIComponent(spectator.battleKey)}`,
          { cache: 'no-store', signal: controller.signal },
        )
        if (!cancelled && !controller.signal.aborted && spectatorLinkEnded(response.status)) {
          cancelled = true
          window.location.replace('/game/battle')
          return
        }
        const body = (await response.json()) as ApiBody
        if (!response.ok || !body.spectator || cancelled || controller.signal.aborted) {
          if (!cancelled) {
            setConnectionNote(body.error?.message ?? 'Arena link interrupted. Retrying…')
          }
          return
        }
        if (body.spectator.battle.snapshot.tactical.battle.lifecycle === 'abandoned') {
          cancelled = true
          window.location.replace('/game/battle')
          return
        }
        setSpectator(body.spectator)
        if (body.participantTitles) setParticipantTitles(body.participantTitles)
        setConnectionNote(null)
      } catch (refreshError) {
        if (
          !cancelled &&
          !(refreshError instanceof DOMException && refreshError.name === 'AbortError')
        ) {
          setConnectionNote('Arena link interrupted. Retrying…')
        }
      } finally {
        controller = null
        schedule()
      }
    }

    schedule()
    return () => {
      cancelled = true
      controller?.abort()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [spectator.battleKey])

  async function stopSpectating() {
    if (stopping) return
    setStopping(true)
    try {
      const response = await fetch(`/api/pvp/spectate/${encodeURIComponent(spectator.battleKey)}`, {
        method: 'DELETE',
      })
      if (!response.ok) {
        const body = (await response.json()) as ApiBody
        setConnectionNote(body.error?.message ?? 'Spectator state could not be cleared.')
        setStopping(false)
        return
      }
      window.location.replace('/game/battle')
    } catch {
      setConnectionNote('Spectator state could not be cleared. Try again.')
      setStopping(false)
    }
  }

  async function copySpectatorKey() {
    try {
      await navigator.clipboard.writeText(spectator.battleKey)
      setCopyNotice(true)
      window.setTimeout(() => setCopyNotice(false), 1500)
    } catch {
      setConnectionNote('Clipboard access is unavailable.')
    }
  }

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('aurevane:battle-state', { detail: battle }))
  }, [battle])

  function toggleInspect() {
    setInspectMode((current) => {
      const next = !current
      if (!next) setSelectedPosition(null)
      return next
    })
  }

  function inspectContext() {
    if (!inspectMode) {
      return (
        <>
          <strong>Read-only battlefield</strong>
          <span>
            Use Inspect to examine a combatant or terrain tile without affecting the battle.
          </span>
        </>
      )
    }

    if (selectedTile && !selectedPlacement) {
      const terrainName = battleTerrainName(selectedTile.terrainId, selectedTile.elevation)
      const traversalCost = selectedTerrain?.traversalCost ?? null
      return (
        <>
          <strong>
            {terrainName} · Tile {selectedTile.position.x + 1},{selectedTile.position.y + 1}
          </strong>
          <span>
            Base entry cost{' '}
            {traversalCost === null
              ? 'blocked'
              : `${traversalCost * MOVE_COST_PER_TERRAIN_POINT} AP`}{' '}
            · Elevation {selectedTile.elevation}.{' '}
            {terrainOverlaySummary(terrainOverlayAt(battle.snapshot, selectedTile.position))}{' '}
            {battleGroundAreaDescriptions(
              battle.snapshot.groundAreas,
              tactical.battle.round,
              selectedTile.position,
            ).join('; ')}
          </span>
        </>
      )
    }

    return (
      <>
        <strong>Inspect</strong>
        <span>
          Click an occupied combatant for the full Inspect window, or an empty tile for terrain.
        </span>
      </>
    )
  }

  return (
    <BattleRouteFrame sessionHref={`/game/battle/spectate/${spectator.battleKey}`} spectating>
      <main
        aria-description={BATTLE_EFFECT_KEYBOARD_HELP}
        data-battle-concept="true"
        data-battle-layout="refined"
        className={`${styles.page} ${mobileStyles.shell}`}
        data-battle-mobile-stage="true"
        data-mobile-chronicle-open={chronicleOpen}
        data-battle-mobile-workspace={chronicleOpen ? 'log' : 'actions'}
        data-battle-chronicle-detail-open={(chronicleDetailsOpen && !desktopLayout) || undefined}
        data-pvp-spectator="true"
        data-battle-keyboard-focus-root="true"
        tabIndex={-1}
        data-spectator-inspect-active={inspectMode || undefined}
      >
        <header className={styles.header}>
          <div>
            <span>Battle Hall · Spectator</span>
            <h1>
              {winner
                ? `${teamName(winner.teamIndex)} wins.`
                : draw
                  ? 'Draw.'
                  : 'Live PvP broadcast'}
            </h1>
            {connectionNote ? <p>{connectionNote}</p> : null}
          </div>
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.keyButton}
              onClick={() => void copySpectatorKey()}
            >
              <small>{copyNotice ? 'Copied!' : 'Spectator Key · click to copy'}</small>
              <strong>{spectator.battleKey}</strong>
            </button>
            <button
              type="button"
              className={styles.stopButton}
              disabled={stopping}
              onClick={() => void stopSpectating()}
            >
              {stopping ? 'Stopping…' : 'Stop Spectating'}
            </button>
          </div>
        </header>

        <section
          className={styles.broadcast}
          data-spectator-broadcast="true"
          aria-label="PvP team status"
        >
          <aside
            className={styles.localSide}
            data-battle-side="local"
            aria-label="Acting character"
          >
            <BattleCombatantCard
              participant={
                presentationParticipants.find((item) => item.combatantId === activeCombatantId) ??
                presentationParticipants[0] ??
                null
              }
              battle={battle}
              teamCount={teamCount}
              role="acting"
            />
            {presentationParticipants.some((item) => item.teamIndex !== actingTeamIndex) ? (
              <BattleVersusEmblem />
            ) : null}
            <BattleCombatantCard
              participant={
                presentationParticipants.find(
                  (item) =>
                    item.combatantId === selectedCombatantId && item.teamIndex !== actingTeamIndex,
                ) ??
                presentationParticipants.find((item) => item.teamIndex !== actingTeamIndex) ??
                null
              }
              battle={battle}
              teamCount={teamCount}
              role="selected"
            />
          </aside>

          <section
            id="battlefield"
            data-battlefield-scenery={scenery}
            data-battlefield-weather={initialSpectator.battle.snapshot.battlefieldWeather}
            style={battlefieldSceneryStyle(scenery)}
            className={styles.battlefieldWrap}
            aria-label="Live battlefield"
          >
            <div
              className={styles.battlefieldHeader}
              data-active-hp={
                activeCombatant ? `${activeCombatant.hp}/${activeCombatant.maxHp}` : '—'
              }
            >
              <div>
                <span>Battlefield</span>
                <strong>{participantName(presentationByCombatant, activeCombatantId)}</strong>
              </div>
              <small>Read-only tactical view</small>
            </div>
            <div className={styles.boardScroller} data-battlefield-backdrop="true">
              <div
                className={styles.board}
                style={boardStyle}
                data-board-auto-fit={`${tactical.width}x${tactical.height}`}
                data-board-topology={tactical.topology}
              >
                {tactical.tiles.map((tile) => {
                  const key = positionKey(tile.position)
                  const placement = placementByTile.get(key)
                  const participant = placement
                    ? presentationByCombatant.get(placement.combatantId)
                    : undefined
                  const combatant = placement ? combatantById.get(placement.combatantId) : undefined
                  const terrain = battleTerrainSurface(tile.terrainId)
                  const overlay = terrainOverlayAt(battle.snapshot, tile.position)
                  const x = tile.position.x + 1
                  const y = tile.position.y + 1
                  const selected = Boolean(
                    inspectMode &&
                    selectedPosition &&
                    positionsEqual(tile.position, selectedPosition),
                  )

                  return (
                    <button
                      type="button"
                      className={styles.tile}
                      style={battlefieldTileStyle(tile.position, tactical.topology)}
                      data-battle-tile={key}
                      data-terrain={terrain}
                      data-terrain-overlay={overlay?.kind}
                      data-elevation={tile.elevation > 0 || undefined}
                      data-terrace-height={tile.elevation > 0 ? tile.elevation : undefined}
                      data-inspect-active={inspectMode || undefined}
                      data-selected={selected || undefined}
                      key={key}
                      onClick={() => {
                        if (placement && participant?.teamIndex !== actingTeamIndex)
                          setSelectedCombatantId(placement.combatantId)
                        if (inspectMode) setSelectedPosition({ ...tile.position })
                      }}
                      aria-label={`Tile ${x}, ${y}; ${tile.terrainId}; elevation ${tile.elevation}${participant ? `; occupied by ${participant.name}` : ''}${overlay ? `; ${terrainOverlayDescription(overlay)}` : ''}${battleGroundAreaLabel(battle.snapshot.groundAreas, tactical.battle.round, tile.position)}`}
                      aria-pressed={selected}
                    >
                      {tactical.topology ? (
                        <>
                          <span data-battle-hex-surface aria-hidden="true" />
                          <span data-battle-hex-hit aria-hidden="true" />
                        </>
                      ) : null}
                      <BattleTerraceTerrain
                        terrain={terrain}
                        height={tile.elevation}
                        overlay={overlay?.kind}
                        position={tile.position}
                      />
                      <BattleGroundAreaLayer
                        steam={overlay?.kind === 'steam'}
                        areas={battle.snapshot.groundAreas}
                        round={tactical.battle.round}
                        position={tile.position}
                      />
                      {overlay ? (
                        <i data-terrain-overlay-marker="true" aria-hidden="true">
                          {overlay.kind === 'frozen' ? '❄' : overlay.kind === 'void' ? '◈' : '≋'}
                          {overlay.remainingRoundBoundaries}
                        </i>
                      ) : null}
                      {participant && placement && combatant && combatant.hp > 0 ? (
                        <BattleFacingIndicator
                          facing={placement.facing as Facing}
                          accent={pvpParticipantAccent(
                            participant.teamIndex,
                            participant.seatIndex,
                            teamCount,
                          )}
                        />
                      ) : null}
                      {participant && placement ? (
                        <BattlefieldWalkingToken
                          className={styles.unit}
                          style={
                            {
                              '--battle-combatant-accent': pvpParticipantAccent(
                                participant.teamIndex,
                                participant.seatIndex,
                                teamCount,
                              ),
                            } as CSSProperties
                          }
                          data-team={participant.teamIndex}
                          data-active={placement.combatantId === activeCombatantId || undefined}
                          data-defeated={combatant?.hp === 0 || undefined}
                          data-desktop-inspect-combatant={placement.combatantId}
                          title={`${participant.name} · ${teamName(participant.teamIndex)}`}
                          walk={battlefieldWalks.get(placement.combatantId)}
                          appearance={{
                            imageUrl: participant.profileImageUrl,
                            motionAtlasUrl: participant.battlefieldMotionAtlasUrl,
                            portraitAssetId: participant.portraitAssetId,
                            facing: placement.facing,
                            defeated: combatant?.hp === 0,
                            cue: appearanceCues.cues?.get(placement.combatantId),
                            name: participant.name,
                            className: styles.unitPortrait,
                            fallbackClassName: styles.summonPortrait,
                          }}
                        />
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>
          </section>

          <div
            ref={lowerPanelRef}
            className={mobileStyles.lowerPanel}
            data-battle-mobile-lower-panel="true"
          >
            <div className={styles.preview} data-battle-preview-strip="true">
              <div data-battle-spectator-preview-content="true">{inspectContext()}</div>
              {activeParticipant && participantTitles[activeParticipant.characterId] ? (
                <small
                  className={styles.actorTitle}
                  role="note"
                  aria-label={`${activeParticipant.characterName} title`}
                >
                  {participantTitles[activeParticipant.characterId]}
                </small>
              ) : null}
            </div>
            <div className={styles.inspectDock} data-battle-command-dock="true">
              <div ref={setChronicleDetailsHost} data-battle-cockpit-history="true" />
              <button type="button" aria-pressed={inspectMode} onClick={toggleInspect}>
                Inspect
              </button>
              <span>Read-only battlefield · Select a character to view its current state.</span>
              <div className={styles.terrainControl}>
                <BattleTerrainToggle snapshot={battle.snapshot} />
              </div>
              <details className={styles.chatDock}>
                <summary>Battle Chat</summary>
                <PvpBattleChat
                  battleSessionId={battle.battleSessionId}
                  readOnly={false}
                  combatantNames={combatantNames}
                  className={styles.comms}
                />
              </details>
            </div>
            <aside
              className={styles.selectedSide}
              id="battle-mobile-chronicle"
              data-battle-mobile-log-workspace="true"
              data-battle-side="selected"
              aria-label="Battle Chronicle"
            >
              <BattleChronicleHeading round={battleState.round} />
              <BattleLogPanel
                presentation="inline"
                battleSessionId={battle.battleSessionId}
                battleVersion={battle.battleVersion}
                combatantNames={combatantNames}
                currentRound={battleState.round}
                recentTurnCount={2}
              />
            </aside>
          </div>
        </section>
        <div className={mobileStyles.chronicleBar} data-battle-mobile-chronicle-strip="true">
          <BattleLogPanel
            onToggleLog={toggleChronicle}
            logOpen={chronicleOpen}
            presentation="timeline"
            onLogLoaded={appearanceCues.onLogLoaded}
            detailsHost={desktopLayout ? null : chronicleDetailsHost}
            onDetailsOpenChange={setChronicleDetailsOpen}
            battleSessionId={battle.battleSessionId}
            battleVersion={battle.battleVersion}
            combatantNames={combatantNames}
            currentRound={battleState.round}
            recentTurnCount={2}
          />
        </div>
        <footer className={mobileStyles.spectatorFooter} data-battle-mobile-footer="true">
          <span>Live · Read-only</span>
        </footer>
      </main>
      <DesktopBattleCombatantInspect
        battleSessionId={battle.battleSessionId}
        pvpMetadata={inspectMetadata}
        battleView={battle}
      />
    </BattleRouteFrame>
  )
}
