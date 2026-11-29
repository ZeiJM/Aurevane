'use client'

import { BattleSummonPortrait } from './battle-summon-portrait'

import { BattleEffectPopover } from './battle-effect-information'
import { useBattleInspectEffectFocus } from './use-battle-inspect-effect-focus'
import { BATTLE_EFFECT_KEYBOARD_HELP } from './battle-effect-keyboard-navigation'

import { SummonAbilityList } from './summon-ability-list'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { CharacterPortraitImage } from '@/components/character/character-portrait-image'
import type { ImageAssetId } from '@/media/registry'
import type { BattleSessionView } from '@/server/battle/battle-session-service'

import {
  aggregateBattleStatusStacks,
  formatStatusStackCount,
  statusIsBeneficial,
  statusLabel,
  statusDurationLabel,
} from './battle-effect-summary'
import { useBattleInteractionLifecycle } from './battle-interaction-lifecycle'
import { buildBattleViewModel } from './battle-runtime'
import { buildDisplayedPlacementByTile, positionKey } from './battle-geometry'
import { battleInfoPopoverSession } from './battle-info-popover-session'
import {
  readSummonInspectMetadata,
  type BattleSummonInspectMetadata,
} from './battle-summon-inspect'
import {
  visibleBattleInitiative,
  terrainAdjustedBattleProfile,
} from '../../lib/battle/battle-elevation-stats'
import styles from './mobile-battle-combatant-popup.module.css'

const DESKTOP_POINTER_QUERY = '(any-hover: hover) and (any-pointer: fine)'
const ACTION_ECONOMY_KEY = 'pv1f.action-economy'

type GridPosition = { x: number; y: number }
type BattleSnapshot = BattleSessionView['snapshot']
type Combatant = BattleSnapshot['tactical']['battle']['combatants'][number]
type Placement = BattleSnapshot['tactical']['placements'][number]
type Profile = BattleSnapshot['statBridge']['combatants'][number]
type CombatStatus = BattleSnapshot['statusState'][number]['statuses'][number]

interface MobileBattleCombatantPopupProps {
  battleSessionId: string
  playerName: string
  playerPortraitAssetId: ImageAssetId
  playerProfileImageUrl?: string | null
}

interface SelectedCombatant {
  combatant: Combatant
  placement: Placement
  profile: Profile | null
  statuses: readonly CombatStatus[]
  name: string
  isPlayer: boolean
  active: boolean
  actionEconomy: number | null
  summon: (BattleSummonInspectMetadata & { ownerName: string }) | null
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
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('section[aria-label="Command Deck"] button'),
  )
  const inspect = buttons.find(
    (button) => button.querySelector('strong')?.textContent?.trim() === 'Inspect',
  )
  if (!inspect) return false
  return (
    inspect.hasAttribute('data-active') ||
    inspect.getAttribute('aria-pressed') === 'true' ||
    `${inspect.className}`.includes('commandActive')
  )
}

function readSelectedCombatant(
  battle: BattleSessionView,
  target: GridPosition | string,
  playerName: string,
): SelectedCombatant | null {
  const placement =
    typeof target === 'string'
      ? battle.snapshot.tactical.placements.find((candidate) => candidate.combatantId === target)
      : buildDisplayedPlacementByTile(battle.snapshot.tactical).get(positionKey(target))
  if (!placement) return null

  const combatant = battle.snapshot.tactical.battle.combatants.find(
    (candidate) => candidate.id === placement.combatantId,
  )
  if (!combatant) return null

  const profile =
    battle.snapshot.statBridge.combatants.find(
      (candidate) => candidate.combatantId === combatant.id,
    ) ?? null
  const statuses =
    battle.snapshot.statusState.find((candidate) => candidate.combatantId === combatant.id)
      ?.statuses ?? []
  const participants = buildBattleViewModel(battle, {
    kind: 'pve',
    playerName,
    playerLevel: 1,
    playerPortraitAssetId: 'character.portrait.starter.wayfarer-01',
    playerProfileImageUrl: null,
  }).participantByCombatant
  const participant = participants.get(combatant.id)
  const isPlayer = participant?.local ?? combatant.id.startsWith('character:')
  const economy = combatant.temporaryResources.find(
    (resource) => resource.key === ACTION_ECONOMY_KEY,
  )
  const summon = readSummonInspectMetadata(battle.snapshot, combatant.id)

  return {
    combatant: {
      ...combatant,
      initiative: visibleBattleInitiative(battle.snapshot, combatant, statuses),
    },
    placement,
    profile: terrainAdjustedBattleProfile(battle.snapshot, combatant.id, profile, statuses),
    statuses,
    name:
      summon?.name ??
      participant?.name ??
      (isPlayer ? playerName : combatant.id.startsWith('recruit:') ? 'Recruit' : 'Combatant'),
    isPlayer,
    active: battle.snapshot.tactical.battle.currentTurn?.combatantId === combatant.id,
    actionEconomy: economy?.current ?? null,
    summon: summon
      ? {
          ...summon,
          ownerName:
            participants.get(summon.ownerCombatantId)?.name ??
            (summon.ownerCombatantId.startsWith('character:')
              ? playerName
              : summon.ownerCombatantId.startsWith('recruit:')
                ? 'Recruit'
                : 'Combatant'),
        }
      : null,
  }
}

export function MobileBattleCombatantPopup({
  battleSessionId,
  playerName,
  playerPortraitAssetId,
  playerProfileImageUrl = null,
}: MobileBattleCombatantPopupProps) {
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
      setLoading(true)
      setError(null)
      setSelected(null)

      try {
        const response = await fetch(`/api/battles/${battleSessionId}`, {
          method: 'GET',
          cache: 'no-store',
        })
        const body = (await response.json()) as BattleApiBody
        if (sequence !== requestSequence) return
        if (!response.ok || !body.battle) {
          throw new Error(body.error?.message ?? 'Combatant details could not be loaded.')
        }

        const next = readSelectedCombatant(body.battle, target, playerName)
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

      const label = tile.getAttribute('aria-label') ?? ''
      const position = parseTilePosition(label)
      if (!position) return

      // Combatant details are an explicit Inspect gesture on mobile. Outside Inspect mode, leave
      // the battlefield tap untouched so self-targeting, movement, attacks, and turn actions keep
      // their normal command behavior.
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
  }, [battleSessionId, closeInspect, playerName])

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
    <div className={styles.backdrop} onPointerDown={closeInspect} data-mobile-battle-popup>
      <section
        className={styles.popup}
        role="dialog"
        ref={inspectionRef}
        data-battle-effect-inspect="true"
        tabIndex={-1}
        aria-describedby={inspectionDescriptionId}
        aria-modal="true"
        aria-label={selected ? `${selected.name} battle details` : 'Battle combatant details'}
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
                    name={selected.name}
                    fallbackClassName={styles.recruitPortrait}
                    className={styles.portraitImage}
                  />
                ) : selected.isPlayer ? (
                  <CharacterPortraitImage
                    imageUrl={playerProfileImageUrl}
                    fallbackAssetId={playerPortraitAssetId}
                    className={styles.portraitImage}
                    sizes="8rem"
                    alt={`${selected.name} portrait`}
                  />
                ) : (
                  <span
                    className={styles.recruitPortrait}
                    aria-label={
                      selected.summon
                        ? `${selected.name} summon portrait`
                        : 'Recruit default portrait'
                    }
                  >
                    {selected.summon ? selected.name.slice(0, 1).toUpperCase() : 'R'}
                  </span>
                )}
              </div>
              <div className={styles.identityCopy}>
                <span>
                  {selected.summon ? 'Summon' : selected.isPlayer ? 'Character' : 'Opponent'}
                </span>
                <h2>{selected.name}</h2>
                <p>
                  {selected.summon
                    ? `Summoner: ${selected.summon.ownerName} · ${selected.summon.remainingTurns} summon turn${selected.summon.remainingTurns === 1 ? '' : 's'} remaining · `
                    : ''}
                  {selected.active ? 'Active turn · ' : ''}
                  Facing {selected.placement.facing} {facingGlyph(selected.placement.facing)}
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
              <section className={styles.effects} aria-label={`${selected.name} summon profile`}>
                <span>Summon profile</span>
                <p>
                  {selected.summon.description} · {selected.summon.remainingTurns}/
                  {selected.summon.lifetimeTurns} turns remaining.
                </p>
                <p>{selected.summon.flavorLine}</p>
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

            <section className={styles.effects} aria-label={`${selected.name} active effects`}>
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
              Inspect mode only. Tap outside this card to close it; all other battle modes keep
              combatant taps reserved for their active command.
            </p>
          </>
        ) : null}
      </section>
    </div>
  )
}
