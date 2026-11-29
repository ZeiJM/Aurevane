'use client'

import { BattleSummonPortrait } from './battle-summon-portrait'

import { BattleEffectPopover } from './battle-effect-information'
import { useBattleInspectEffectFocus } from './use-battle-inspect-effect-focus'
import { BATTLE_EFFECT_KEYBOARD_HELP } from './battle-effect-keyboard-navigation'

import { SummonAbilityList } from './summon-ability-list'

import type { CharacterPortraitRef } from '@aurevane/game-core/character/creation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { CharacterPortraitImage } from '@/components/character/character-portrait-image'
import { getStarterPortraitImageAssetId } from '@/media/character'
import type { PvpBattleMetadata, PvpBattleParticipantView } from '@/server/battle/pvp-lobby-service'
import type { BattleSessionView } from '@/server/battle/battle-session-service'

import {
  readSummonInspectMetadata,
  type BattleSummonInspectMetadata,
} from './battle-summon-inspect'
import {
  aggregateBattleStatusStacks,
  formatStatusStackCount,
  statusIsBeneficial,
  statusLabel,
  statusDurationLabel,
} from './battle-effect-summary'
import { useBattleInteractionLifecycle } from './battle-interaction-lifecycle'
import { battleInfoPopoverSession } from './battle-info-popover-session'
import {
  visibleBattleInitiative,
  terrainAdjustedBattleProfile,
} from '../../lib/battle/battle-elevation-stats'
import styles from './mobile-battle-combatant-popup.module.css'

const ACTION_ECONOMY_KEY = 'pv1f.action-economy'
const DESKTOP_POINTER_QUERY = '(any-hover: hover) and (any-pointer: fine)'

type GridPosition = { x: number; y: number }
type BattleSnapshot = BattleSessionView['snapshot']
type Combatant = BattleSnapshot['tactical']['battle']['combatants'][number]
type Placement = BattleSnapshot['tactical']['placements'][number]
type Profile = BattleSnapshot['statBridge']['combatants'][number]
type CombatStatus = BattleSnapshot['statusState'][number]['statuses'][number]
type InspectMetadata = Pick<PvpBattleMetadata, 'participants'>

interface SelectedCombatant {
  combatant: Combatant
  placement: Placement
  profile: Profile | null
  statuses: readonly CombatStatus[]
  participant: PvpBattleParticipantView | null
  active: boolean
  actionEconomy: number | null
  summon:
    | (BattleSummonInspectMetadata & {
        readonly ownerName: string
        readonly teamLabel: string
      })
    | null
}

interface BattleApiBody {
  battle?: BattleSessionView
  error?: { message?: string }
}

function parseTilePosition(label: string): GridPosition | null {
  const match = label.match(/^Tile\s+(\d+),\s*(\d+)/i)
  if (!match) return null
  return { x: Number(match[1]) - 1, y: Number(match[2]) - 1 }
}

function positionsEqual(left: GridPosition, right: GridPosition): boolean {
  return left.x === right.x && left.y === right.y
}

function percentFromBasisPoints(value: number): string {
  return `${Math.round(value / 100)}%`
}

function facingGlyph(facing: Placement['facing']): string {
  if (facing === 'north') return '↑'
  if (facing === 'east') return '→'
  if (facing === 'south') return '↓'
  return '←'
}

function inspectModeActive(): boolean {
  if (document.querySelector("[data-spectator-inspect-active='true']")) return true

  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('section[aria-label="Command Deck"] button'),
  )
  const inspect = buttons.find(
    (button) => button.querySelector('strong')?.textContent?.trim() === 'Inspect',
  )
  if (!inspect) return false
  return inspect.hasAttribute('data-active') || `${inspect.className}`.includes('commandActive')
}

function readSelectedCombatant(
  battle: BattleSessionView,
  position: GridPosition,
  metadata: InspectMetadata,
): SelectedCombatant | null {
  const placement = battle.snapshot.tactical.placements.find((candidate) =>
    positionsEqual(candidate.position, position),
  )
  if (!placement) return null

  const combatant = battle.snapshot.tactical.battle.combatants.find(
    (candidate) => candidate.id === placement.combatantId,
  )
  const participant = metadata.participants.find(
    (candidate) => candidate.combatantId === placement.combatantId,
  )
  if (!combatant) return null

  const summon = readSummonInspectMetadata(battle.snapshot, combatant.id)
  if (!participant && !summon) return null

  const profile =
    battle.snapshot.statBridge.combatants.find(
      (candidate) => candidate.combatantId === combatant.id,
    ) ?? null
  const statuses =
    battle.snapshot.statusState.find((candidate) => candidate.combatantId === combatant.id)
      ?.statuses ?? []
  const economy = combatant.temporaryResources.find(
    (resource) => resource.key === ACTION_ECONOMY_KEY,
  )
  const ownerParticipant = summon
    ? metadata.participants.find((candidate) => candidate.combatantId === summon.ownerCombatantId)
    : null

  return {
    combatant: {
      ...combatant,
      initiative: visibleBattleInitiative(battle.snapshot, combatant, statuses),
    },
    placement,
    profile: terrainAdjustedBattleProfile(battle.snapshot, combatant.id, profile, statuses),
    statuses,
    participant: participant ?? null,
    active: battle.snapshot.tactical.battle.currentTurn?.combatantId === combatant.id,
    actionEconomy: economy?.current ?? null,
    summon: summon
      ? {
          ...summon,
          ownerName: ownerParticipant?.characterName ?? summon.ownerCombatantId,
          teamLabel: ownerParticipant ? `Team ${ownerParticipant.teamIndex + 1} Summon` : 'Summon',
        }
      : null,
  }
}

export function PvpBattleInspectPopup({
  battleSessionId,
  metadata,
  battleView = null,
}: {
  battleSessionId: string
  metadata: InspectMetadata
  battleView?: BattleSessionView | null
}) {
  const [open, setOpen] = useState(false)
  const inspectionRef = useRef<HTMLElement>(null)
  const inspectionDescriptionId = useBattleInspectEffectFocus(open, inspectionRef)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<SelectedCombatant | null>(null)
  const openRef = useRef(false)
  const { closeInspectMode } = useBattleInteractionLifecycle()

  const closeInspect = useCallback(() => {
    if (!openRef.current) return
    openRef.current = false
    setOpen(false)
    closeInspectMode()
  }, [closeInspectMode])

  useEffect(() => {
    let requestSequence = 0

    async function openCombatant(target: GridPosition | string) {
      battleInfoPopoverSession.dismissActive()
      const sequence = ++requestSequence
      openRef.current = true
      setOpen(true)
      setLoading(!battleView)
      setError(null)
      setSelected(null)

      try {
        let currentBattle = battleView
        if (!currentBattle) {
          const response = await fetch(`/api/battles/${battleSessionId}`, {
            method: 'GET',
            cache: 'no-store',
          })
          const body = (await response.json()) as BattleApiBody
          if (sequence !== requestSequence) return
          if (!response.ok || !body.battle) {
            throw new Error(body.error?.message ?? 'Combatant details could not be loaded.')
          }
          currentBattle = body.battle
        }

        if (sequence !== requestSequence) return
        const position =
          typeof target === 'string'
            ? currentBattle.snapshot.tactical.placements.find((row) => row.combatantId === target)
                ?.position
            : target
        const next = position ? readSelectedCombatant(currentBattle, position, metadata) : null
        if (!next) throw new Error('That combatant is no longer on this tile.')
        setSelected(next)
      } catch (loadError) {
        if (sequence !== requestSequence) return
        setError(
          loadError instanceof Error ? loadError.message : 'Combatant details could not be loaded.',
        )
      } finally {
        if (sequence === requestSequence) setLoading(false)
      }
    }

    function handleBattlefieldClick(event: MouseEvent) {
      if (window.matchMedia(DESKTOP_POINTER_QUERY).matches) return
      const target = event.target instanceof Element ? event.target : null
      const cardId = target?.closest<HTMLElement>('[data-desktop-inspect-combatant]')?.dataset
        .desktopInspectCombatant
      if (cardId) {
        event.preventDefault()
        event.stopPropagation()
        void openCombatant(cardId)
        return
      }
      if (!inspectModeActive()) return
      const tile = target?.closest<HTMLButtonElement>(
        '#battlefield button[aria-label^="Tile "][aria-label*="occupied by"]',
      )
      if (!tile) return
      if (tile.closest('main[data-battle-layout="refined"]')) return

      const position = parseTilePosition(tile.getAttribute('aria-label') ?? '')
      if (!position) return

      event.preventDefault()
      event.stopPropagation()
      void openCombatant(position)
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !event.defaultPrevented) closeInspect()
    }

    document.addEventListener('click', handleBattlefieldClick, true)
    window.addEventListener('keydown', handleEscape)
    return () => {
      requestSequence += 1
      document.removeEventListener('click', handleBattlefieldClick, true)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [battleSessionId, battleView, closeInspect, metadata])

  const healthPercent = useMemo(() => {
    if (!selected || selected.combatant.maxHp <= 0) return 0
    return Math.max(0, Math.min(100, (selected.combatant.hp / selected.combatant.maxHp) * 100))
  }, [selected])
  const manaPercent = useMemo(() => {
    if (!selected || selected.combatant.maxMp <= 0) return 0
    return Math.max(0, Math.min(100, (selected.combatant.mp / selected.combatant.maxMp) * 100))
  }, [selected])
  const effectStatuses = selected ? aggregateBattleStatusStacks(selected.statuses) : []

  if (!open) return null

  return (
    <div className={styles.backdrop} data-pvp-inspect-popup="true" onPointerDown={closeInspect}>
      <section
        className={styles.popup}
        role="dialog"
        ref={inspectionRef}
        data-battle-effect-inspect="true"
        tabIndex={-1}
        aria-describedby={inspectionDescriptionId}
        aria-modal="true"
        aria-label={
          selected
            ? `${selected.summon?.name ?? selected.participant?.characterName ?? 'Summon'} battle details`
            : 'Battle combatant details'
        }
        onPointerDown={(event) => event.stopPropagation()}
      >
        <span id={inspectionDescriptionId} hidden>
          {BATTLE_EFFECT_KEYBOARD_HELP}
        </span>
        {loading ? (
          <div className={styles.loading}>Loading combatant details…</div>
        ) : error ? (
          <div className={styles.error} role="alert">
            {error}
          </div>
        ) : selected ? (
          <>
            <div className={styles.identityRow}>
              <div className={styles.portrait}>
                {selected.summon?.portraitUrl ? (
                  <BattleSummonPortrait
                    src={selected.summon?.portraitUrl}
                    name={selected.summon?.name ?? 'Summon'}
                    fallbackClassName={styles.recruitPortrait}
                    className={styles.portraitImage}
                  />
                ) : selected.participant ? (
                  <CharacterPortraitImage
                    imageUrl={selected.participant.profileImageUrl}
                    fallbackAssetId={getStarterPortraitImageAssetId(
                      selected.participant.portraitRef as CharacterPortraitRef,
                    )}
                    className={styles.portraitImage}
                    sizes="8rem"
                    alt={`${selected.participant.characterName} portrait`}
                  />
                ) : (
                  <span className={styles.recruitPortrait} aria-hidden="true">
                    {(selected.summon?.name ?? 'S').slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
              <div className={styles.identityCopy}>
                <span>
                  {selected.summon?.teamLabel ??
                    (selected.participant
                      ? `Team ${selected.participant.teamIndex + 1}`
                      : 'Summon')}
                </span>
                <h2>{selected.summon?.name ?? selected.participant?.characterName ?? 'Summon'}</h2>
                <p>
                  {selected.summon
                    ? `Summoner: ${selected.summon.ownerName} · ${selected.summon.remainingTurns} summon turn${selected.summon.remainingTurns === 1 ? '' : 's'} remaining`
                    : `Level ${selected.participant?.characterLevel ?? '—'}`}
                  {selected.active ? ' · Active turn' : ''} · Facing {selected.placement.facing}{' '}
                  {facingGlyph(selected.placement.facing)}
                </p>
              </div>
            </div>

            <div className={styles.resources}>
              <div>
                <span>HP</span>
                <strong>
                  {selected.combatant.hp}/{selected.combatant.maxHp}
                </strong>
                <i aria-hidden="true">
                  <b style={{ width: `${healthPercent}%` }} />
                </i>
              </div>
              <div>
                <span>MP</span>
                <strong>
                  {selected.combatant.mp}/{selected.combatant.maxMp}
                </strong>
                <i aria-hidden="true">
                  <b style={{ width: `${manaPercent}%` }} />
                </i>
              </div>
              <div>
                <span>AP</span>
                <strong>{selected.actionEconomy ?? '—'}</strong>
              </div>
            </div>

            <dl className={styles.stats}>
              <div>
                <dt>Initiative</dt>
                <dd>{selected.combatant.initiative}</dd>
              </div>
              <div>
                <dt>Movement</dt>
                <dd>{selected.combatant.baseMovementBudget}</dd>
              </div>
              <div>
                <dt>Jump</dt>
                <dd>{selected.profile?.jump ?? '—'}</dd>
              </div>
              <div>
                <dt>Accuracy</dt>
                <dd>
                  {selected.profile ? percentFromBasisPoints(selected.profile.accuracy) : '—'}
                </dd>
              </div>
              <div>
                <dt>Evasion</dt>
                <dd>{selected.profile ? percentFromBasisPoints(selected.profile.evasion) : '—'}</dd>
              </div>
              <div>
                <dt>Physical Defense</dt>
                <dd>{selected.profile?.armor ?? '—'}</dd>
              </div>
              <div>
                <dt>Mystic Defense</dt>
                <dd>{selected.profile?.ward ?? '—'}</dd>
              </div>
              <div>
                <dt>Facing</dt>
                <dd>
                  {facingGlyph(selected.placement.facing)} {selected.placement.facing}
                </dd>
              </div>
            </dl>

            {selected.summon ? (
              <section
                className={styles.effects}
                aria-label={`${selected.summon.name} summon profile`}
              >
                <span>Summon profile</span>
                <p>
                  {selected.summon.description} · {selected.summon.remainingTurns}/
                  {selected.summon.lifetimeTurns} turns remaining.
                </p>
                <p>{selected.summon.tags.join(' · ')}</p>
                {selected.summon.potencyDescription ? (
                  <p>{selected.summon.potencyDescription}</p>
                ) : null}
                <SummonAbilityList
                  abilities={selected.summon.abilities}
                  inheritedSkillNames={selected.summon.inheritedSkillNames}
                  policies={selected.summon.policies}
                  airborne={selected.statuses.some((status) => status.statusId === 'airborne')}
                />
              </section>
            ) : null}

            <section
              className={styles.effects}
              aria-label={`${selected.summon?.name ?? selected.participant?.characterName ?? 'Summon'} active effects`}
            >
              <span>Active effects</span>
              {effectStatuses.length === 0 ? (
                <p>No buffs or debuffs are active.</p>
              ) : (
                <ul>
                  {effectStatuses.map((status) => (
                    <li
                      key={`${status.statusId}:${status.statusVersion}`}
                      data-tone={statusIsBeneficial(status.statusId, status) ? 'buff' : 'debuff'}
                    >
                      <BattleEffectPopover
                        effect={status}
                        layer="inspect"
                        portalHost={inspectionRef}
                        className={styles.effectReader}
                        trigger={
                          <>
                            <strong>
                              {statusLabel(status.statusId, status)}
                              <b>{formatStatusStackCount(status.statusId, status.stacks)}</b>
                            </strong>
                            <small>{statusDurationLabel(status)}</small>
                          </>
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <p className={styles.hint}>
              Inspect mode only. Tap or click outside this card to close it.
            </p>
          </>
        ) : null}
      </section>
    </div>
  )
}
