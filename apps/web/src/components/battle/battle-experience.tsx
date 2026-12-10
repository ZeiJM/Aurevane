'use client'

import Image from 'next/image'

import { battlefieldSceneryId, battlefieldSceneryStyle } from '@/media/battlefield-scenery'
import type { BattlefieldSceneryId } from '@/media/battlefield-scenery'
import { brandMark } from '@/media/branding'

import { BattlefieldWalkingToken } from './battlefield-walking-token'
import { useBattlefieldWalks } from './battlefield-walks'
import { useBattleAppearanceCues } from './use-battle-appearance-cues'

import { BattleItemPicker } from './battle-item-picker'
import { useSelectedBattleItem } from './use-selected-battle-item'

import { BattleSummonPortrait } from './battle-summon-portrait'

import { STARLESS_AP_COMMAND } from '@aurevane/game-core/content/starless-crown'
import { INVOKED_CLAIM_ACTION } from '@aurevane/game-core/combat/combat-invoked-sovereignty'
import { BattleCockpitInfoProvider, BattlePreviewInfoMenu } from './battle-cockpit-info'

import { BATTLE_MOBILE_LAYOUT_QUERY, useDesktopBattleLayout } from './battle-responsive-layout'
import { useBattleMobileWorkspace } from './use-battle-mobile-workspace'
import mobileStyles from './battle-mobile-layout.module.css'

import { BATTLE_EFFECT_KEYBOARD_HELP } from './battle-effect-keyboard-navigation'

import {
  findBattleBasicAction,
  battleBasicCostLabel,
  canAffordBattleBasicAction,
} from '@/lib/battle/battle-basic-actions'
import {
  battleCapturedActionAttackBlocked,
  battleCapturedActionChoices,
  battleCapturedControlledAvailability,
  battleCapturedSpecialAction,
  battleSkillCastMode,
  battleNoncastAbilityInspection,
} from './battle-captured-action-cost'
import { airborneJump } from '@aurevane/game-core/combat/combat-airborne'
import { hasGameplayTag } from '@aurevane/game-core/combat/gameplay-tags'
import { BattleGroundAreaLayer, battleGroundAreaLabel } from './battle-ground-area-layer'
import { BattleTerraceTerrain, battleTerrainSurface } from './battle-terrace-terrain'
import { battleProposedCosts } from './battle-proposed-cost'

import {
  SkillEffectTimingProvider,
  AirborneAttackElevationContext,
} from '../character/skill-effect-timing-context'

import {
  isBattleShortcutBlocked as isTextEntryTarget,
  restoreBattleKeyboardFocus,
} from './battle-keyboard-scope'
import { useBattleTabCyclePrevention } from './battle-tab-cycle-prevention'
import { routeBattleAbilityShortcut } from './battle-ability-shortcuts'

import {
  isCurrentBattlePreview,
  selectBattleSkillPreviewIntent,
  selectInitialBattleSkillPreviewIntent,
  selectBattleSkillMovementCommitIntent,
  selectDirectionalBattleSkillPreviewIntent,
  battleSkillUsesAreaActivation,
  battleSkillTargetSpec,
  battleActionDescriptorWithElevation,
  canRetainBattleActionPreview,
  resolveBattleCapturedSkill,
  toggleBattleSkillTargetSelection,
  battleTargetDraftIncludesTile,
  bindBattleSkillMovement,
  selectBattleControlledPrimeIntent,
  type BattleActionMovementDraft,
  type BattlePreviewSkill,
  battleSkillIntentMetadata,
} from './battle-preview-selection'
import {
  battleModifierChoices,
  battleModifierContextForAction,
  battleRecoveryActionId,
  battleModifierActionMode,
} from './battle-modifier-picker-model'
import {
  battleActionSelectionIsCurrent,
  battleManualModifierReferences,
  resolveBattleModifierDraft,
  type BattleModifierDraft,
} from './battle-modifier-draft'
import { combatNativeModifierRootFacts } from '@aurevane/game-core/combat/combat-modifier-compatibility'
import { BattleActionPreview } from './battle-action-preview'
import { useBattleRangePreviews } from './use-battle-range-previews'
import { battleRangePreviewIntents } from './battle-range-previews'
import { requestBattlePreview } from './battle-preview-request'
import { BattleChronicleHeading } from './battle-chronicle-heading'
import { BattleMapKey } from './battle-map-key'
import {
  presentBattleTerrainKey,
  type BattleTerrainKeyKind,
} from './battle-terrain-key-presentation'
import { BattleInfoPopover } from './battle-info-popover'
import { terrainOverlayAt } from '@aurevane/game-core/combat/terrain-overlays'
import { getTacticalHallRecordFromScenarioSourceId } from '@aurevane/game-core/combat/tactical-hall-records'
import { terrainOverlayDescription } from '../../lib/battle/combat-interaction-presentation'
import { describeTerrainLabel } from './battle-inspect-terrain-context'

import {
  PV1F_BASIC_ATTACK_COST,
  PV1F_BASIC_ATTACK_ID,
  PV1F_GUARD_ACTION_ID,
  PV1F_MP_RECOVER_ACTION_ID,
  PV1F_MP_RECOVER_COST,
  PV1F_RECOVER_ACTION_ID,
  PV1F_RECOVER_COST,
  pv1fSkillByActionId,
} from '@aurevane/game-core/combat/pv1f-skills'
import {
  DEFAULT_SUPPORT_ACTION_ID,
  parseSupportActionId,
  SUPPORT_ACTION_IDS,
} from '@aurevane/game-core/combat/support-actions'
import type { BattleIntent } from '@aurevane/validation/combat/battle-session'
import { useRouter } from 'next/navigation'
import { battleReturnNavigation } from './battle-return-navigation'
import {
  battleRecoveryNotice,
  participantPollDelay,
  shouldPollParticipant,
} from './battle-recovery-navigation'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

import { CharacterPortraitImage } from '@/components/character/character-portrait-image'
import type { BattlePreviewView } from '@/server/battle/battle-preview-service'
import type { RecruitTurnView } from '@/server/battle/battle-recruit-ai-service'
import type { BattleSessionView } from '@/server/battle/battle-session-service'
import { getImageAsset } from '@/media/registry'

import { pvpParticipantAccent } from './battle-combatant-colors'
import { BattleFacingIndicator } from './battle-facing-indicator'
import { useBattleInteractionLifecycle } from './battle-interaction-lifecycle'
import {
  buildMovementPaths,
  buildReachablePaths,
  buildDisplayedPlacementByTile,
  facingGlyph,
  meterPercent,
  MOVE_COST_PER_TERRAIN_POINT,
  positionKey,
  positionsEqual,
  type BattleGridPosition,
} from './battle-geometry'
import {
  battleParticipantName,
  buildBattleViewModel,
  deriveBattleCapabilities,
  type BattlePresentationParticipant,
  type BattleRuntime,
} from './battle-runtime'
import { BattleCombatantCard } from './battle-combatant-card'
import {
  selectBattleCombatantRails,
  type BattleAllyInspection,
} from './battle-combatant-rail-selection'
import { BattleVersusEmblem } from './battle-versus-emblem'
import { BattleLogPanel } from './battle-log-panel'
import {
  DEFAULT_COMBAT_KEYBINDS,
  COMBAT_KEYBIND_ACTIONS,
  parseCombatKeybindMap,
  formatCombatKeybind,
  type CombatKeybindMap,
} from '@aurevane/validation/player/combat-controls'
import { BattleSelectedSkills } from './battle-selected-skills'
import { battleActionCooldownTurns } from './battle-action-cooldown'

import {
  battleTargetReachTiles,
  battleActionDealsDamage,
  type BattleTargetAim,
} from './battle-attack-path'
import { combatCardinalDirections } from '@aurevane/game-core/combat/combat-targeting-shapes'
import { battleActionUsesRecoverySelection } from './battle-recovery-selection'
import {
  PV1F_COMBAT_CONTENT,
  createPv1fBasicAttackDefinition,
  PV1F_GUARD_ACTION,
} from '@aurevane/game-core/combat/pv1f-action-economy'
import { BattleSkillCommand } from './battle-skill-command'
import {
  BATTLE_COMMAND_ARTWORK,
  BATTLE_MISSING_ARTWORK,
  battleSkillArtwork,
} from './battle-skill-presentation'
import { useBattleSkillSelections } from './battle-skill-selection'
import styles from './pvp-battle-experience.module.css'
import surrenderStyles from './battle-surrender-dialog.module.css'
import bridgeStyles from './unified-battle-experience.module.css'

const BASIC_ATTACK_ID = PV1F_BASIC_ATTACK_ID
const COCKPIT_ORNAMENT_STYLE = {
  '--av-battle-cockpit-ornament': `url("${getImageAsset('ui.battle.cockpit-ornament.v01').src}")`,
} as CSSProperties
const GUARD_ID = PV1F_GUARD_ACTION_ID
const RECOVER_ID = PV1F_RECOVER_ACTION_ID
const MP_RECOVER_ID = PV1F_MP_RECOVER_ACTION_ID
const ACTION_ECONOMY_KEY = 'pv1f.action-economy'
const ATTACK_COST = PV1F_BASIC_ATTACK_COST
const RECOVER_COST = PV1F_RECOVER_COST
const MP_RECOVER_COST = PV1F_MP_RECOVER_COST
const COMMIT_POLL_RETRY_MS = 120

const HEAL_SELECTOR_OPTIONS = [
  {
    id: RECOVER_ID,
    label: 'HP Recovery',
    cost: `${RECOVER_COST} AP`,
    artworkSrc: battleSkillArtwork(RECOVER_ID),
    tags: ['Self', 'Healing'],
  },
  {
    id: MP_RECOVER_ID,
    label: 'MP Recovery',
    cost: `${MP_RECOVER_COST} AP`,
    artworkSrc: battleSkillArtwork(MP_RECOVER_ID),
    tags: ['Self', 'MP Recovery'],
  },
] as const

const BATTLE_SKILL_CATEGORIES = {
  heal: {
    defaultSkillId: RECOVER_ID,
    skillIds: HEAL_SELECTOR_OPTIONS.map((option) => option.id),
  },
} as const

type Mode = 'none' | 'inspect' | 'crown' | 'move' | 'attack' | 'guard' | 'recover' | 'finish'
type Tactical = BattleSessionView['snapshot']['tactical']
type Combatant = Tactical['battle']['combatants'][number]

type ApiErrorBody = {
  error?: {
    code?: string
    message?: string
    currentVersion?: number
  }
}

type ReadyBattlePreview = { intent: BattleIntent; version: number; sequence: number }

function readEconomy(combatant: Combatant | null): number {
  if (!combatant) return 0
  return (
    combatant.temporaryResources.find((resource) => resource.key === ACTION_ECONOMY_KEY)?.current ??
    0
  )
}

function teamLabel(teamIndex: number, teamCount: number): string {
  if (teamCount === 3) return `Faction ${String.fromCharCode(65 + teamIndex)}`
  return teamIndex === 0 ? 'Vanguard' : 'Challengers'
}

function livingTeamIndexes(
  battle: BattleSessionView,
  participants: ReadonlyMap<string, BattlePresentationParticipant>,
): Set<number> {
  const result = new Set<number>()
  for (const combatant of battle.snapshot.tactical.battle.combatants) {
    if (combatant.hp <= 0) continue
    const participant = participants.get(combatant.id)
    if (participant) result.add(participant.teamIndex)
  }
  return result
}

export function describeRecruitTurn(
  before: BattleSessionView,
  after: BattleSessionView,
  decisions: RecruitTurnView['decisions'],
  recruitId: string | null,
  recruitName: string,
  participants: ReadonlyMap<string, BattlePresentationParticipant>,
): string {
  if (!recruitId) return `${recruitName} turn resolved.`

  const beforeRecruitPlacement = before.snapshot.tactical.placements.find(
    (placement) => placement.combatantId === recruitId,
  )
  const afterRecruitPlacement = after.snapshot.tactical.placements.find(
    (placement) => placement.combatantId === recruitId,
  )
  const beforeRecruit = before.snapshot.tactical.battle.combatants.find(
    (combatant) => combatant.id === recruitId,
  )
  const afterRecruit = after.snapshot.tactical.battle.combatants.find(
    (combatant) => combatant.id === recruitId,
  )
  const beforeBattle = before.snapshot.tactical.battle
  const afterBattle = after.snapshot.tactical.battle
  const beforeTurn = beforeBattle.currentTurn
  const economy = beforeRecruit?.temporaryResources.find(
    (resource) => resource.key === ACTION_ECONOMY_KEY,
  )
  if (
    beforeBattle.lifecycle === 'active' &&
    beforeTurn?.combatantId === recruitId &&
    beforeTurn.actionState === 'ready' &&
    beforeTurn.movementSpent === 0 &&
    economy &&
    economy.current === economy.maximum &&
    (afterBattle.turnNumber > beforeBattle.turnNumber || afterBattle.lifecycle === 'completed') &&
    decisions.length > 0 &&
    decisions.every(
      (decision) =>
        decision.combatantId === recruitId &&
        (decision.reason === 'face-threat' || decision.reason === 'safe-end-turn'),
    )
  ) {
    return `${recruitName} stands around and does nothing.`
  }
  const recruitStatuses =
    after.snapshot.statusState.find((row) => row.combatantId === recruitId)?.statuses ?? []
  const parts: string[] = []

  if (
    beforeRecruitPlacement &&
    afterRecruitPlacement &&
    !positionsEqual(beforeRecruitPlacement.position, afterRecruitPlacement.position)
  ) {
    parts.push(
      `moved ${beforeRecruitPlacement.position.x + 1},${beforeRecruitPlacement.position.y + 1} → ${afterRecruitPlacement.position.x + 1},${afterRecruitPlacement.position.y + 1}`,
    )
  }
  const damageTargets = before.snapshot.tactical.battle.combatants.flatMap((combatant) => {
    const afterCombatant = after.snapshot.tactical.battle.combatants.find(
      (row) => row.id === combatant.id,
    )
    const damage = afterCombatant ? combatant.hp - afterCombatant.hp : 0
    return combatant.id !== recruitId && damage > 0
      ? [`${participants.get(combatant.id)?.name ?? combatant.id} for ${damage}`]
      : []
  })
  if (damageTargets.length) parts.push(`hit ${damageTargets.join(', ')}`)
  else if (decisions.some((decision) => decision.reason === 'legal-damage'))
    parts.push('attacked but dealt no damage')
  if (beforeRecruit && afterRecruit && afterRecruit.hp > beforeRecruit.hp) {
    parts.push(`recovered ${afterRecruit.hp - beforeRecruit.hp} HP`)
  }
  if (recruitStatuses.some((status) => status.statusId === 'guarded')) {
    parts.push('Guarded (-15% damage)')
  }
  if (afterRecruitPlacement) {
    parts.push(`finished facing ${afterRecruitPlacement.facing}`)
  }

  return parts.length > 0
    ? `${recruitName}: ${parts.join(' → ')}.`
    : `${recruitName} turn resolved.`
}

export function BattleExperience(props: {
  initialBattle: BattleSessionView
  runtime: BattleRuntime
}) {
  useBattleTabCyclePrevention()
  const { battleSessionId, snapshot } = props.initialBattle
  const scenery = battlefieldSceneryId(
    battleSessionId,
    snapshot.battlefieldScenery,
    snapshot.worldBattleOrigin,
  )
  return (
    <SkillEffectTimingProvider
      policy={props.initialBattle.snapshot.effectTimingPolicy ?? null}
      dotTriggerPolicyVersion={props.initialBattle.snapshot.dotTriggerPolicyVersion ?? null}
      frozenGroundPolicyVersion={props.initialBattle.snapshot.frozenGroundPolicyVersion ?? null}
      groundContactPolicyVersion={props.initialBattle.snapshot.groundContactPolicyVersion ?? null}
      elementalDamagePolicyVersion={
        props.initialBattle.snapshot.elementalDamagePolicyVersion ?? null
      }
      reversalPolicyVersion={props.initialBattle.snapshot.reversalPolicyVersion ?? null}
      reflectBarrierPolicyVersion={props.initialBattle.snapshot.reflectBarrierPolicyVersion ?? null}
      pierceCriticalPolicyVersion={props.initialBattle.snapshot.pierceCriticalPolicyVersion ?? null}
      summonPotencyPolicyVersion={props.initialBattle.snapshot.summonPotencyPolicyVersion ?? null}
      ruinPolicyVersion={props.initialBattle.snapshot.ruinPolicyVersion ?? null}
      pairedStatusPolicyVersion={props.initialBattle.snapshot.pairedStatusPolicyVersion ?? null}
      airbornePolicyVersion={props.initialBattle.snapshot.airbornePolicyVersion ?? null}
      airborneJumpPolicyVersion={props.initialBattle.snapshot.airborneJumpPolicyVersion ?? null}
      healingDownPolicyVersion={props.initialBattle.snapshot.healingDownPolicyVersion ?? null}
      blindsideActivationPolicyVersion={
        props.initialBattle.snapshot.blindsideActivationPolicyVersion ?? null
      }
    >
      <BattleCockpitInfoProvider>
        <BattleExperienceContent
          {...props}
          scenery={scenery}
          sceneryStyle={battlefieldSceneryStyle(scenery)}
        />
      </BattleCockpitInfoProvider>
    </SkillEffectTimingProvider>
  )
}

function BattleExperienceContent({
  initialBattle,
  runtime,
  scenery,
  sceneryStyle,
}: {
  initialBattle: BattleSessionView
  runtime: BattleRuntime
  scenery: BattlefieldSceneryId
  sceneryStyle: ReturnType<typeof battlefieldSceneryStyle>
}) {
  const router = useRouter()
  const lowerPanelRef = useRef<HTMLDivElement>(null)
  const [mobileWorkspace, setMobileWorkspace] = useBattleMobileWorkspace(
    initialBattle.battleSessionId,
  )
  const chronicleOpen = mobileWorkspace === 'log'
  const [terrainView, setTerrainView] = useState(false)
  const [terrainKind, setTerrainKind] = useState<BattleTerrainKeyKind | null>(null)
  const [bindings, setBindings] = useState<CombatKeybindMap>(DEFAULT_COMBAT_KEYBINDS)
  useEffect(() => {
    if (!terrainView) return
    const dismiss = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setTerrainView(false)
      restoreBattleKeyboardFocus()
    }
    document.addEventListener('keydown', dismiss)
    return () => document.removeEventListener('keydown', dismiss)
  }, [terrainView])
  const [battle, setBattleState] = useState(initialBattle)
  const desktopLayout = useDesktopBattleLayout()
  const mobileReading = !desktopLayout && mobileWorkspace !== 'actions'
  useLayoutEffect(() => {
    const toggleLog = () => {
      if (!window.matchMedia(BATTLE_MOBILE_LAYOUT_QUERY).matches) return
      setTerrainView(false)
      setMobileWorkspace(mobileWorkspace === 'log' ? 'actions' : 'log')
    }
    const dismiss = (event: KeyboardEvent) => {
      if (
        !mobileReading ||
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey
      )
        return
      if (
        document.querySelector(
          '[data-battle-info-panel], dialog[open], [role="dialog"][aria-modal="true"]',
        )
      )
        return
      const target = event.target instanceof HTMLElement ? event.target : null
      const textEntry = target?.isContentEditable || target?.closest('input, textarea, select')
      const nativeActivation =
        (event.code === 'Space' || event.code === 'Enter') &&
        target?.closest('button, summary, a, [role="button"]')
      const logShortcut =
        mobileWorkspace === 'log' &&
        !textEntry &&
        !nativeActivation &&
        event.code === bindings.combatLog.code &&
        event.shiftKey === bindings.combatLog.shift
      if (event.key !== 'Escape' && !logShortcut) return
      event.preventDefault()
      event.stopPropagation()
      setMobileWorkspace('actions')
      restoreBattleKeyboardFocus()
    }
    window.addEventListener('aurevane:battle-log-toggle', toggleLog)
    document.addEventListener('keydown', dismiss)
    return () => {
      window.removeEventListener('aurevane:battle-log-toggle', toggleLog)
      document.removeEventListener('keydown', dismiss)
    }
  }, [
    bindings.combatLog.code,
    bindings.combatLog.shift,
    mobileReading,
    mobileWorkspace,
    setMobileWorkspace,
  ])
  const [chronicleDetailsHost, setChronicleDetailsHost] = useState<HTMLDivElement | null>(null)
  const [chronicleDetailsOpen, setChronicleDetailsOpen] = useState(false)
  const [chronicleDetailsEpoch, setChronicleDetailsEpoch] = useState(0)
  useEffect(() => {
    const changeWorkspace = (event: Event) => {
      const detail = (event as CustomEvent<{ battleSessionId: string; workspace: string }>).detail
      if (
        detail?.battleSessionId !== initialBattle.battleSessionId ||
        detail.workspace === 'actions'
      )
        return
      setTerrainView(false)
      setChronicleDetailsEpoch((epoch) => epoch + 1)
    }
    window.addEventListener('aurevane:battle-mobile-workspace-change', changeWorkspace)
    return () =>
      window.removeEventListener('aurevane:battle-mobile-workspace-change', changeWorkspace)
  }, [initialBattle.battleSessionId])
  const handleChronicleDetailsOpen = useCallback(
    (open: boolean) => {
      setChronicleDetailsOpen(open)
      if (open) {
        setTerrainView(false)
        setMobileWorkspace('actions')
      }
    },
    [setMobileWorkspace],
  )
  const [mode, setMode] = useState<Mode>('none')
  const [inspectedAbilityId, setInspectedAbilityId] = useState<string | null>(null)
  const [infoSelectionVersion, setInfoSelectionVersion] = useState(0)
  const [path, setPath] = useState<BattleGridPosition[]>([])
  const pathRef = useRef<BattleGridPosition[]>([])
  const [pendingIntent, setPendingIntent] = useState<BattleIntent | null>(null)
  const pluralSelection = useRef<Extract<BattleIntent, { kind: 'action' }> | null>(null)
  const [actionMovementDraft, setActionMovementDraft] = useState<BattleActionMovementDraft | null>(
    null,
  )
  const [selectedBehavior, setSelectedBehavior] = useState<{
    actionId: string
    behaviorId: string
  } | null>(null)
  const [modifierDraft, setModifierDraftState] = useState<BattleModifierDraft | null>(null)
  const modifierDraftRef = useRef<BattleModifierDraft | null>(null)
  const replaceModifierDraft = useCallback((next: BattleModifierDraft | null) => {
    modifierDraftRef.current = next
    setModifierDraftState(next)
  }, [])
  const [preview, setPreview] = useState<(BattlePreviewView & { intent: BattleIntent }) | null>(
    null,
  )
  const [costPreviewInvalidated, setCostPreviewInvalidated] = useState(false)
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null)
  const [targetAim, setTargetAim] = useState<BattleTargetAim>({ aimSource: 'implicit' })
  const [inspectedUnitId, setInspectedUnitId] = useState<string | null>(null)
  const [inspectedEnemyUnitId, setInspectedEnemyUnitId] = useState<string | null>(null)
  const [allyInspection, setAllyInspection] = useState<BattleAllyInspection | null>(null)
  const [inspectedTile, setInspectedTile] = useState<BattleGridPosition | null>(null)
  const executionLock = useRef(false)
  const [executionPending, setExecutionPending] = useState(false)
  useEffect(() => {
    let cancelled = false
    void fetch('/api/account/controls', { cache: 'no-store' })
      .then(async (response) => {
        const body = (await response.json()) as { controls?: { combatKeybinds?: unknown } }
        const parsed = parseCombatKeybindMap(body.controls?.combatKeybinds)
        if (!cancelled && response.ok && parsed) {
          setBindings(parsed)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])
  const [notice, setNotice] = useState(
    runtime.kind === 'pvp'
      ? 'Arena linked. Waiting for the authoritative turn state.'
      : 'Your turn. Choose any action when you are ready.',
  )
  const [previewPending, setPreviewPending] = useState(false)
  const [commitPending, setCommitPending] = useState(false)
  const [copyNotice, setCopyNotice] = useState(false)
  const [recruitPending, setRecruitPending] = useState(false)
  const [failedRecruitVersion, setFailedRecruitVersion] = useState<number | null>(null)
  const [surrenderOpen, setSurrenderOpen] = useState(false)
  const [surrenderPending, setSurrenderPending] = useState(false)

  const previewSequence = useRef(0)
  const mounted = useRef(true)
  const previewController = useRef<AbortController | null>(null)
  const readyPreview = useRef<ReadyBattlePreview | null>(null)
  const inFlightPreview = useRef<
    (ReadyBattlePreview & { result: Promise<ReadyBattlePreview | null | undefined> }) | null
  >(null)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      setInfoSelectionVersion((version) => version + 1)
      previewSequence.current += 1
      readyPreview.current = null
      inFlightPreview.current = null
      previewController.current?.abort()
    }
  }, [])
  const commitLock = useRef(false)
  const battleRef = useRef(initialBattle)
  const setBattle = useCallback(
    (next: BattleSessionView) => {
      replaceModifierDraft(null)
      setBattleState(next)
    },
    [replaceModifierDraft],
  )
  const battlePollController = useRef<AbortController | null>(null)
  const recruitAttemptedVersion = useRef<number | null>(null)
  const recruitLock = useRef(false)
  const rearmActionAfterCommit = useRef<{
    intent: Extract<BattleIntent, { kind: 'action' | 'ability-prime' | 'ability-cancel-prime' }>
    version: number
  } | null>(null)
  const modeRef = useRef<Mode>('none')
  useLayoutEffect(() => {
    modeRef.current = mode
  }, [mode])
  const { registerFinishTurnHandler, registerInspectCloseHandler } = useBattleInteractionLifecycle()

  const { selectedSkillId } = useBattleSkillSelections(
    initialBattle.battleSessionId,
    BATTLE_SKILL_CATEGORIES,
  )
  const selectedHealActionId = selectedSkillId('heal')
  const selectableTechniques = useMemo(
    () =>
      (runtime.techniques ?? [])
        .filter((skill) => battleSkillCastMode(skill).canCast)
        .map((skill) => ({
          ...skill,
          groundIntentCapable:
            (battle.snapshot.elementalDamagePolicyVersion === 1 ||
              battle.snapshot.elementalDamagePolicyVersion === 2) &&
            (skill.targetKind === 'unit' ||
              (battle.snapshot.elementalDamagePolicyVersion === 2 &&
                skill.targetKind === 'ground-tile')) &&
            skill.targetTeamPolicy === 'enemy' &&
            skill.definition?.effects.some(
              (effect) => effect.type === 'damage' && effect.element === 'fire',
            ),
        })),
    [runtime.techniques, battle.snapshot.elementalDamagePolicyVersion],
  )
  const healTechniques = selectableTechniques.filter((technique) => technique.category === 'heal')
  const capabilities = useMemo(() => deriveBattleCapabilities(runtime), [runtime])
  const viewModel = useMemo(() => buildBattleViewModel(battle, runtime), [battle, runtime])
  const localCombatantId = viewModel.localCombatantId
  const incarnation = battle.snapshot.incarnationCommands?.find(
    (entry) => entry.combatantId === localCombatantId,
  )
  const [incarnationAim, setIncarnationAim] = useState<{
    actionId: string
    behaviorId: string
    battleVersion: number
    targeting?: NonNullable<
      NonNullable<NonNullable<typeof incarnation>['generated']>['behaviors'][number]['targeting']
    >
  } | null>(null)
  const invokedEffects = battle.snapshot.invokedStatuses?.find(
    (entry) => entry.combatantId === localCombatantId,
  )
  const starless = useMemo(
    () => battle.snapshot.starlessCommands?.find((entry) => entry.combatantId === localCombatantId),
    [battle.snapshot.starlessCommands, localCombatantId],
  )
  const starlessCommand = starless?.command
  const starlessCost = starlessCommand?.cost
  const hasStarlessCommand = starlessCommand !== undefined
  const starlessTarget = starlessCommand?.target
  const echoKind = starlessCommand?.targetSpec?.kind
  const echoShape = starlessCommand?.targetSpec?.shape.kind
  const echoGeometry = starlessCommand?.targetSpec?.geometryVersion
  const echoHasCategories = starlessCommand?.targetSpec?.categories !== undefined
  const echoCanTargetGround = Boolean(starlessCommand?.targetSpec?.categories?.includes('ground'))
  const starlessReading = starless?.readings.find((entry) => entry.targetId === inspectedUnitId)
  const localCombatant = localCombatantId
    ? (battle.snapshot.tactical.battle.combatants.find(
        (combatant) => combatant.id === localCombatantId,
      ) ?? null)
    : null
  const manualActionTargets = useMemo(
    () =>
      (battle.snapshot.manualActionTargets ?? []).filter(
        (row) => !row.ownerCombatantId || row.ownerCombatantId === localCombatantId,
      ),
    [battle.snapshot.manualActionTargets, localCombatantId],
  )
  const modifierNames = useMemo(
    () => [
      ...(runtime.techniques ?? []).map((row) => ({
        id: row.id,
        contentVersion: row.contentVersion,
        name: row.name,
      })),
      ...(runtime.essence
        ? [
            {
              id: runtime.essence.id,
              contentVersion: runtime.essence.contentVersion,
              name: runtime.essence.name,
            },
          ]
        : []),
      ...(runtime.resonance
        ? [
            {
              id: runtime.resonance.id,
              contentVersion: runtime.resonance.contentVersion,
              name: runtime.resonance.name,
            },
          ]
        : []),
      ...(battle.snapshot.basicActions ?? [])
        .filter((row) => row.ownerCombatantId === localCombatantId)
        .map((row) => ({ id: row.actionId, contentVersion: row.contentVersion, name: row.name })),
    ],
    [
      runtime.techniques,
      runtime.essence,
      runtime.resonance,
      battle.snapshot.basicActions,
      localCombatantId,
    ],
  )
  const ownedModifierChoices = useMemo(
    () =>
      battleModifierChoices(
        battle.snapshot.manualModifierAvailability ?? [],
        localCombatantId,
        modifierNames,
      ),
    [battle.snapshot.manualModifierAvailability, localCombatantId, modifierNames],
  )
  const modifierPins = useMemo(
    () => ownedModifierChoices.flatMap((choice) => (choice.pin ? [choice.pin] : [])),
    [ownedModifierChoices],
  )
  const special = useMemo(
    () =>
      battleCapturedSpecialAction(
        runtime,
        manualActionTargets,
        localCombatantId,
        battle.snapshot.elementalDamagePolicyVersion,
        selectedBehavior && selectedBehavior.actionId === runtime.resonance?.id
          ? selectedBehavior.behaviorId
          : undefined,
      ),
    [
      runtime,
      manualActionTargets,
      localCombatantId,
      battle.snapshot.elementalDamagePolicyVersion,
      selectedBehavior,
    ],
  )
  const selectableSpecial = special?.skill
  const [itemsOpen, setItemsOpen] = useState(false)
  const equipmentActions = (battle.snapshot.equipmentActions ?? []).filter(
    (item) => item.ownerCombatantId === localCombatantId,
  )
  const handItems = equipmentActions.filter(
    (item) => item.role === 'use' && item.stockQuantity !== 0,
  )
  const [selectedItem, rememberSelectedItem] = useSelectedBattleItem(
    battle.battleSessionId,
    localCombatantId,
    handItems,
  )
  const actionDisplayName = useCallback(
    (id: string) =>
      findBattleBasicAction(battle.snapshot, localCombatantId, id)?.name ??
      modifierNames.find((row) => row.id === id)?.name ??
      (selectableSpecial?.id === id ? selectableSpecial.name : undefined) ??
      HEAL_SELECTOR_OPTIONS.find((option) => option.id === id)?.label ??
      (id === BASIC_ATTACK_ID ? 'Basic Attack' : pv1fSkillByActionId(id)?.name),
    [battle.snapshot, localCombatantId, modifierNames, selectableSpecial],
  )
  const itemUnavailableReason = handItems.length
    ? handItems.every((item) => item.unavailableReason !== null)
      ? handItems.map((item) => item.unavailableReason).join(' ')
      : null
    : equipmentActions.some((item) => item.role === 'use' && item.stockQuantity === 0)
      ? 'Consumable stock is exhausted. Equip another stack after battle.'
      : 'Equip a Consumable before battle.'
  const basicMove = findBattleBasicAction(battle.snapshot, localCombatantId, 'basic.move')
  const basicAttack = findBattleBasicAction(battle.snapshot, localCombatantId, BASIC_ATTACK_ID)
  const attackLabel = basicAttack?.name ?? 'Basic Attack'
  const basicBehaviorId = useCallback(
    (actionId: string) =>
      selectedBehavior?.actionId === actionId ? selectedBehavior.behaviorId : undefined,
    [selectedBehavior],
  )
  const actionAttackBlocked = useCallback(
    (actionId: string, behaviorId?: string) =>
      battleCapturedActionAttackBlocked(
        battleCapturedActionChoices(manualActionTargets, actionId, localCombatantId),
        behaviorId,
      ),
    [manualActionTargets, localCombatantId],
  )
  const [selectedAttackActionId, setSelectedAttackActionId] = useState<string>(BASIC_ATTACK_ID)
  const supportActionId = String(
    equipmentActions.find((item) => item.role === 'support')?.actionId ??
      parseSupportActionId(runtime.supportActionId) ??
      (battle.snapshot.supportActionPolicyVersion === 1 ? DEFAULT_SUPPORT_ACTION_ID : GUARD_ID),
  )
  const basicSupport = findBattleBasicAction(battle.snapshot, localCombatantId, supportActionId)
  const practiceSupportId = battle.snapshot.supportActionPolicyVersion === 1 ? RECOVER_ID : GUARD_ID
  const practiceSupportLabel = practiceSupportId === RECOVER_ID ? 'HP Recovery' : 'Guard'
  const basicPracticeSupport = findBattleBasicAction(
    battle.snapshot,
    localCombatantId,
    practiceSupportId,
  )
  const supportSkill = pv1fSkillByActionId(supportActionId)
  const supportLabel = basicSupport?.name ?? supportSkill?.name ?? 'Support unavailable'
  const supportCost = supportSkill?.cost.kind === 'flat' ? supportSkill.cost.amount : 0
  const guidedSupportPractice =
    runtime.kind === 'pve' &&
    (battle.snapshot.supportActionPolicyVersion !== 1 || Boolean(basicPracticeSupport)) &&
    supportActionId !== practiceSupportId &&
    battle.snapshot.statBridge.combatants.some(
      (profile) =>
        profile.provenance.kind === 'scenario' &&
        getTacticalHallRecordFromScenarioSourceId(profile.provenance.sourceId)?.id ===
          'guided-fundamentals',
    )
  const [selectedDefenseActionId, setSelectedDefenseActionId] = useState<string>(supportActionId)
  const [selectedTechniqueHealId, setSelectedTechniqueHealId] = useState<string | null>(null)
  const recoveryActionIds = [
    ...HEAL_SELECTOR_OPTIONS.filter(
      (option) => findBattleBasicAction(battle.snapshot, localCombatantId, option.id) !== null,
    ).map((option) => option.id),
    ...equipmentActions
      .filter(
        (item) =>
          item.role !== 'attack' &&
          item.stockQuantity !== 0 &&
          item.behaviors[0]?.classification === 'recovery',
      )
      .map((item) => item.actionId),
    ...healTechniques.map((technique) => technique.id),
    ...(selectableSpecial && special?.category === 'heal' ? [selectableSpecial.id] : []),
  ]
  const preferredHealId = String(selectedTechniqueHealId ?? selectedHealActionId)
  const selectedOwnedRecoveryGroups =
    selectableTechniques.some((row) => row.id === preferredHealId) ||
    selectableSpecial?.id === preferredHealId
      ? manualActionTargets.filter(
          (row) =>
            row.actionId === preferredHealId &&
            (selectedBehavior?.actionId !== preferredHealId ||
              row.behaviorId === selectedBehavior.behaviorId),
        )
      : []
  const effectiveHealActionId = String(
    battleRecoveryActionId(preferredHealId, recoveryActionIds, selectedOwnedRecoveryGroups),
  )
  const appearanceCues = useBattleAppearanceCues(battle.battleSessionId, battle.battleVersion)
  const battlefieldWalks = useBattlefieldWalks(battle)
  const tactical = battle.snapshot.tactical
  const battleState = tactical.battle
  const localParticipant = viewModel.localParticipant
  const canPrimeAction = useCallback(
    (actionId: string) => {
      const behaviorId =
        selectedBehavior?.actionId === actionId ? selectedBehavior.behaviorId : undefined
      return manualActionTargets.some(
        (row) =>
          row.actionId === actionId &&
          (!behaviorId || row.behaviorId === behaviorId) &&
          row.controlled?.canPrime,
      )
    },
    [manualActionTargets, selectedBehavior],
  )
  const primeAvailableIds = [
    ...new Set(
      manualActionTargets.filter((row) => canPrimeAction(row.actionId)).map((row) => row.actionId),
    ),
  ]
  const controlledAvailabilityForAction = useCallback(
    (actionId: string) =>
      battleCapturedControlledAvailability(
        battleCapturedActionChoices(manualActionTargets, actionId, localCombatantId),
        selectedBehavior?.actionId === actionId ? selectedBehavior.behaviorId : undefined,
      ),
    [manualActionTargets, localCombatantId, selectedBehavior],
  )
  const actionCooldownTurns = useCallback(
    (actionId: string) =>
      canPrimeAction(actionId) ||
      controlledAvailabilityForAction(actionId).chooseAction ||
      controlledAvailabilityForAction(actionId).canCancel
        ? 0
        : battleActionCooldownTurns(
            battleRef.current,
            runtime,
            localCombatantId,
            actionId,
            selectedBehavior?.actionId === actionId ? selectedBehavior.behaviorId : undefined,
          ),
    [canPrimeAction, controlledAvailabilityForAction, localCombatantId, runtime, selectedBehavior],
  )
  const cooldowns = useMemo(
    () =>
      Object.fromEntries(
        [
          'basic.move',
          BASIC_ATTACK_ID,
          GUARD_ID,
          RECOVER_ID,
          MP_RECOVER_ID,
          supportActionId,
          ...selectableTechniques.map((skill) => skill.id),
          ...(selectableSpecial ? [selectableSpecial.id] : []),
        ].map((id) => [
          id,
          battleActionCooldownTurns(
            battle,
            runtime,
            localCombatantId,
            id,
            selectedBehavior?.actionId === id ? selectedBehavior.behaviorId : undefined,
          ),
        ]),
      ),
    [
      battle,
      localCombatantId,
      runtime,
      selectableTechniques,
      selectableSpecial,
      selectedBehavior,
      supportActionId,
    ],
  )
  const localProfile = battle.snapshot.statBridge.combatants.find(
    (row) => row.combatantId === localCombatantId,
  )
  const characterStats = {
    move: localCombatant?.baseMovementBudget,
    jump:
      localCombatantId && localProfile
        ? airborneJump(battle.snapshot, localCombatantId, localProfile.jump, PV1F_COMBAT_CONTENT)
        : localProfile?.jump,
    physicalPower: localProfile?.physicalPower,
    mysticPower: localProfile?.mysticPower,
  }
  const localPlacement = localCombatantId
    ? (tactical.placements.find((placement) => placement.combatantId === localCombatantId) ?? null)
    : null
  const localTeamIndex = viewModel.localTeamIndex ?? -1
  const { local: localRailParticipant, enemy: enemyParticipant } = selectBattleCombatantRails({
    viewModel,
    battleVersion: battle.battleVersion,
    allyInspection,
    selectedUnitId,
    inspectedEnemyUnitId,
  })
  const localTurn = Boolean(
    localCombatantId && battleState.currentTurn?.combatantId === localCombatantId,
  )
  const actionEconomy = localTurn ? Number(readEconomy(localCombatant)) : 0
  const economyCapacity = Math.max(
    100,
    localCombatant?.temporaryResources.find((row) => row.key === 'pv1f.action-economy')?.maximum ??
      100,
  )

  const planningDisabled =
    !localTurn ||
    battleState.lifecycle !== 'active' ||
    commitPending ||
    recruitPending ||
    executionPending
  const planningDisabledRef = useRef(planningDisabled)
  useLayoutEffect(() => {
    planningDisabledRef.current = planningDisabled
  }, [planningDisabled])
  const activeName = battleParticipantName(viewModel, battleState.currentTurn?.combatantId)
  const selectedAttackTechnique =
    selectableTechniques.find((technique) => technique.id === selectedAttackActionId) ??
    (selectableSpecial?.id === selectedAttackActionId ? selectableSpecial : undefined)
  const selectedDefenseTechnique =
    selectableTechniques.find((technique) => technique.id === selectedDefenseActionId) ??
    (selectableSpecial?.id === selectedDefenseActionId ? selectableSpecial : undefined)
  const selectedHealTechnique =
    selectableTechniques.find((technique) => technique.id === effectiveHealActionId) ??
    (selectableSpecial?.id === effectiveHealActionId ? selectableSpecial : undefined)
  const activeTechnique =
    mode === 'attack'
      ? selectedAttackTechnique
      : mode === 'guard'
        ? selectedDefenseTechnique
        : mode === 'recover'
          ? selectedHealTechnique
          : null
  const armedActionId =
    pendingIntent?.kind === 'action'
      ? pendingIntent.actionId
      : mode === 'guard'
        ? selectedDefenseActionId
        : mode === 'recover'
          ? effectiveHealActionId
          : null
  const meaningActionId =
    mode === 'attack'
      ? selectedAttackActionId
      : mode === 'guard'
        ? selectedDefenseActionId
        : effectiveHealActionId
  const meaningGroups = manualActionTargets.filter((row) => row.actionId === meaningActionId)
  const meaningGroup =
    selectedBehavior?.actionId === meaningActionId
      ? meaningGroups.find((row) => row.behaviorId === selectedBehavior.behaviorId)
      : meaningGroups.length === 1
        ? meaningGroups[0]
        : undefined
  const healingSelection = meaningGroup?.classification
    ? meaningGroup.classification === 'recovery'
    : battleActionUsesRecoverySelection(armedActionId, activeTechnique)
  const previewCombatants = useMemo(
    () =>
      tactical.placements.flatMap((placement) => {
        const combatant = battleState.combatants.find((item) => item.id === placement.combatantId)
        const participant = viewModel.participantByCombatant.get(placement.combatantId)
        return combatant && participant
          ? [
              {
                combatantId: combatant.id,
                teamIndex: participant.teamIndex,
                hp: combatant.hp,
                position: placement.position,
              },
            ]
          : []
      }),
    [battleState.combatants, tactical.placements, viewModel.participantByCombatant],
  )

  const placementByTile = useMemo(() => buildDisplayedPlacementByTile(tactical), [tactical])
  const moveBehaviorId =
    selectedBehavior?.actionId === 'basic.move' ? String(selectedBehavior.behaviorId) : undefined
  const reachablePaths = useMemo(
    () =>
      localTurn
        ? buildMovementPaths(battle.snapshot, localPlacement, actionEconomy, moveBehaviorId)
        : new Map<string, BattleGridPosition[]>(),
    [actionEconomy, battle.snapshot, localPlacement, localTurn, moveBehaviorId],
  )
  const maximumMoveDistance = Math.max(
    0,
    ...Array.from(reachablePaths.values(), (path) => path.length - 1),
  )

  const selectedParticipant = selectedUnitId
    ? (viewModel.participantByCombatant.get(selectedUnitId) ?? null)
    : null
  const selectedCombatant = selectedUnitId
    ? (battleState.combatants.find((combatant) => combatant.id === selectedUnitId) ?? null)
    : null
  const selectedPlacement = selectedUnitId
    ? (tactical.placements.find((placement) => placement.combatantId === selectedUnitId) ?? null)
    : null
  const livingTeams = livingTeamIndexes(battle, viewModel.participantByCombatant)
  const objectiveComplete = battleState.lifecycle === 'completed'

  const updatePlanningPath = useCallback((nextPath: BattleGridPosition[]) => {
    pathRef.current = nextPath
    setPath(nextPath)
  }, [])

  const clearPlanning = useCallback(
    (nextMode: Mode = 'none') => {
      setIncarnationAim(null)
      setItemsOpen(false)
      setCostPreviewInvalidated(false)
      setInfoSelectionVersion((version) => version + 1)
      setInspectedAbilityId(null)
      previewSequence.current += 1
      readyPreview.current = null
      inFlightPreview.current = null
      previewController.current?.abort()
      rearmActionAfterCommit.current = null
      modeRef.current = nextMode
      setMode(nextMode)
      updatePlanningPath([])
      setPendingIntent(null)
      setActionMovementDraft(null)
      pluralSelection.current = null
      setPreview(null)
      setSelectedUnitId(null)
      setInspectedTile(null)
      setTargetAim({ aimSource: 'implicit' })
      setAllyInspection(null)
      setPreviewPending(false)
    },
    [updatePlanningPath],
  )

  useEffect(() => {
    return registerInspectCloseHandler(() => {
      if (modeRef.current === 'inspect') {
        clearPlanning()
        setNotice('Inspection closed. Choose your action.')
      }
      restoreBattleKeyboardFocus()
    })
  }, [clearPlanning, registerInspectCloseHandler])

  useEffect(() => {
    return registerFinishTurnHandler(() => {
      if (planningDisabledRef.current) return false
      clearPlanning('finish')
      setNotice('Choose final facing with the buttons, WASD, or arrow keys to end the turn.')
      return true
    })
  }, [clearPlanning, registerFinishTurnHandler])

  const refreshBattle = useCallback(
    async (message = 'Battle state reloaded.', retainArmedAction = false) => {
      const response = await fetch(`/api/battles/${battle.battleSessionId}`, {
        method: 'GET',
        cache: 'no-store',
      })
      const body = (await response.json()) as { battle?: BattleSessionView } & ApiErrorBody
      if (!response.ok || !body.battle) {
        throw new Error(body.error?.message ?? 'The battle state could not be reloaded.')
      }
      const retainMode =
        retainArmedAction &&
        ['attack', 'guard', 'recover'].includes(modeRef.current) &&
        canRetainBattleActionPreview(battleRef.current, body.battle, localCombatantId)
      battleRef.current = body.battle
      setBattle(body.battle)
      clearPlanning(retainMode ? modeRef.current : 'none')
      setNotice(message)
      return body.battle
    },
    [battle.battleSessionId, clearPlanning, localCombatantId, setBattle],
  )

  const handleApiFailure = useCallback(
    async (response: Response, body: ApiErrorBody, fallback: string, retainArmedAction = false) => {
      if (response.status === 401) {
        router.replace('/')
        router.refresh()
        return
      }
      if (response.status === 409 && body.error?.code === 'STALE_VERSION') {
        try {
          await refreshBattle(
            'The battle changed elsewhere. Your unfinished selection was cleared.',
            retainArmedAction,
          )
        } catch (refreshError) {
          setNotice(
            refreshError instanceof Error
              ? refreshError.message
              : 'The battle changed and could not be reloaded.',
          )
        }
        return
      }
      setNotice(body.error?.message ?? fallback)
    },
    [refreshBattle, router],
  )

  const applyRemoteBattle = useCallback(
    (next: BattleSessionView) => {
      const current = battleRef.current
      if (next.battleVersion <= current.battleVersion) return

      const wasLocal =
        current.snapshot.tactical.battle.currentTurn?.combatantId === localCombatantId
      const nextBattleState = next.snapshot.tactical.battle
      const isLocal = nextBattleState.currentTurn?.combatantId === localCombatantId

      battleRef.current = next
      setBattle(next)

      if (nextBattleState.lifecycle === 'abandoned') {
        clearPlanning()
        setNotice(battleRecoveryNotice(next.snapshot))
      } else if (nextBattleState.lifecycle === 'completed') {
        clearPlanning()
        setNotice('Battle complete.')
      } else if (
        isLocal &&
        (!wasLocal || current.snapshot.tactical.battle.turnNumber !== nextBattleState.turnNumber)
      ) {
        clearPlanning()
        setNotice('Your turn. Choose your action.')
      } else if (wasLocal && !isLocal) {
        clearPlanning()
        setNotice(
          `Turn committed. Waiting for ${battleParticipantName(
            viewModel,
            nextBattleState.currentTurn?.combatantId,
          )}.`,
        )
      } else {
        // A new authoritative version invalidates drafts and quotes even within the same turn.
        const retainMode = canRetainBattleActionPreview(current, next, localCombatantId)
        clearPlanning(retainMode ? modeRef.current : 'none')
        setNotice('The battle changed elsewhere. Choose your targets again.')
      }
    },
    [clearPlanning, localCombatantId, viewModel, setBattle],
  )

  useEffect(() => {
    battleRef.current = battle
    window.dispatchEvent(
      new CustomEvent<BattleSessionView>('aurevane:battle-state', { detail: battle }),
    )
    if (runtime.kind === 'pvp') {
      window.dispatchEvent(
        new CustomEvent<BattleSessionView>('aurevane:pvp-battle-state', { detail: battle }),
      )
    }
  }, [battle, runtime.kind])

  useEffect(() => {
    const stateEvent =
      runtime.kind === 'pvp' ? 'aurevane:pvp-battle-state' : 'aurevane:battle-state'

    const receiveExternalBattleState = (event: Event) => {
      if (!(event instanceof CustomEvent)) return
      const next = event.detail as BattleSessionView | undefined
      if (!next || next.battleSessionId !== battle.battleSessionId) return
      applyRemoteBattle(next)
    }

    window.addEventListener(stateEvent, receiveExternalBattleState)
    return () => window.removeEventListener(stateEvent, receiveExternalBattleState)
  }, [applyRemoteBattle, battle.battleSessionId, runtime.kind])

  useEffect(() => {
    if (!shouldPollParticipant(runtime.kind, battleState.lifecycle)) return
    let cancelled = false
    let timer: number | null = null

    const schedule = (delay: number) => {
      if (cancelled || document.hidden) return
      timer = window.setTimeout(poll, delay)
    }

    const nextNormalDelay = () => {
      const currentTurnId = battleRef.current.snapshot.tactical.battle.currentTurn?.combatantId
      return participantPollDelay(runtime.kind, currentTurnId === localCombatantId)
    }

    async function poll() {
      timer = null
      if (cancelled || document.hidden) return
      if (commitLock.current || battlePollController.current) {
        schedule(COMMIT_POLL_RETRY_MS)
        return
      }

      const controller = new AbortController()
      battlePollController.current = controller
      try {
        const response = await fetch(`/api/battles/${battle.battleSessionId}`, {
          cache: 'no-store',
          headers: { 'x-battle-version': String(battleRef.current.battleVersion) },
          signal: controller.signal,
        })
        if (response.status === 204) return
        const body = (await response.json()) as { battle?: BattleSessionView } & ApiErrorBody
        if (!response.ok || !body.battle || cancelled || controller.signal.aborted) return
        if (body.battle.battleVersion > battleRef.current.battleVersion) {
          applyRemoteBattle(body.battle)
        }
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          // The next poll repairs transient connectivity without disturbing local planning.
        }
      } finally {
        if (battlePollController.current === controller) battlePollController.current = null
        if (timer === null) schedule(commitLock.current ? COMMIT_POLL_RETRY_MS : nextNormalDelay())
      }
    }

    const onVisibility = () => {
      if (timer !== null) window.clearTimeout(timer)
      timer = null
      if (document.hidden) battlePollController.current?.abort()
      else schedule(0)
    }
    document.addEventListener('visibilitychange', onVisibility)
    schedule(nextNormalDelay())
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      if (timer !== null) window.clearTimeout(timer)
      battlePollController.current?.abort()
      battlePollController.current = null
    }
  }, [
    applyRemoteBattle,
    battle.battleSessionId,
    battleState.lifecycle,
    localCombatantId,
    runtime.kind,
  ])

  const recoveryReturnHref = battleReturnNavigation(
    runtime.kind === 'pvp' ? runtime.metadata.origin : 'battle-hall',
    runtime.kind === 'pvp' ? runtime.returnTo : undefined,
  ).href
  useEffect(() => {
    if (battleState.lifecycle !== 'abandoned') return
    router.replace(recoveryReturnHref)
    router.refresh()
  }, [battleState.lifecycle, recoveryReturnHref, router])

  const requestPreview = useCallback(
    (intent: BattleIntent) => {
      if (!mounted.current) return null
      if (
        (intent.kind === 'action' || intent.kind === 'ability-prime') &&
        actionAttackBlocked(intent.actionId, intent.behaviorId)
      ) {
        setNotice('Attacks are currently locked.')
        return null
      }
      if (intent.kind === 'action' && actionCooldownTurns(intent.actionId) > 0) return null
      const pending = inFlightPreview.current
      if (
        pending &&
        previewController.current &&
        !previewController.current.signal.aborted &&
        isCurrentBattlePreview(
          pending,
          intent,
          battleRef.current.battleVersion,
          previewSequence.current,
        )
      ) {
        return pending.result
      }
      setCostPreviewInvalidated(false)
      previewController.current?.abort()
      const controller = new AbortController()
      previewController.current = controller
      const sequence = ++previewSequence.current
      readyPreview.current = null
      setPreview(null)
      setPreviewPending(true)
      setPendingIntent(intent)
      const result = (async () => {
        try {
          const response = await requestBattlePreview({
            battleSessionId: battle.battleSessionId,
            battleVersion: battle.battleVersion,
            intent,
            signal: controller.signal,
          })
          const body = (await response.json()) as {
            battlePreview?: BattlePreviewView
          } & ApiErrorBody
          if (!mounted.current || controller.signal.aborted || sequence !== previewSequence.current)
            return
          if (!response.ok || !body.battlePreview) {
            setPreview(null)
            await handleApiFailure(response, body, 'That command could not be checked.', true)
            return
          }
          if (
            body.battlePreview.battleSessionId !== battle.battleSessionId ||
            body.battlePreview.battleVersion !== battle.battleVersion
          ) {
            clearPlanning(modeRef.current)
            setCostPreviewInvalidated(true)
            setNotice('That forecast is out of date. Choose a target to check it again.')
            return
          }
          const result = body.battlePreview.preview
          if (
            result.kind === 'action' &&
            intent.kind === 'action' &&
            result.actionId !== intent.actionId
          ) {
            setCostPreviewInvalidated(true)
            setNotice(
              'That forecast does not match the selected action. Choose a target to check it again.',
            )
            return
          }
          setPreview({ ...body.battlePreview, intent })
          readyPreview.current = result.legal
            ? { intent, version: battle.battleVersion, sequence }
            : null
          if (!result.legal) {
            setNotice(result.issues[0]?.message ?? 'That command is not legal right now.')
          } else if (result.kind === 'move') {
            setNotice(
              `Movement ready · ${result.actionEconomyCost} AP · ${result.actionEconomyAfter} AP remains.`,
            )
          } else if (result.kind === 'action') {
            const actionName = actionDisplayName(result.actionId) ?? 'Action'
            setNotice(
              `${actionName} ${result.controlledReady ? 'ready to release' : 'forecast ready'}.`,
            )
          }
          return readyPreview.current
        } catch (error) {
          if (
            mounted.current &&
            !controller.signal.aborted &&
            sequence === previewSequence.current
          ) {
            setPreview(null)
            setNotice(error instanceof Error ? error.message : 'That command could not be checked.')
          }
        } finally {
          if (mounted.current && sequence === previewSequence.current) setPreviewPending(false)
          if (previewController.current === controller) previewController.current = null
          if (inFlightPreview.current?.sequence === sequence) inFlightPreview.current = null
        }
      })()
      inFlightPreview.current = { intent, version: battle.battleVersion, sequence, result }
      return result
    },
    [
      actionAttackBlocked,
      actionCooldownTurns,
      actionDisplayName,
      battle.battleSessionId,
      battle.battleVersion,
      clearPlanning,
      handleApiFailure,
    ],
  )

  const commitValue = useCallback(
    async (intent: BattleIntent) => {
      if (
        !mounted.current ||
        commitLock.current ||
        commitPending ||
        battleRef.current.battleVersion !== battle.battleVersion ||
        !localTurn ||
        battleRef.current.snapshot.tactical.battle.lifecycle !== 'active'
      )
        return
      if (
        (intent.kind === 'action' || intent.kind === 'ability-prime') &&
        actionAttackBlocked(intent.actionId, intent.behaviorId)
      ) {
        setNotice('Attacks are currently locked.')
        return
      }
      if (intent.kind === 'action' && actionCooldownTurns(intent.actionId) > 0) return
      if (intent.kind === 'action') setTargetAim({ aimSource: 'player', selection: intent.target })
      commitLock.current = true
      if (runtime.kind === 'pvp') {
        battlePollController.current?.abort()
      }
      setCommitPending(true)
      const before = battle
      const committedAction =
        intent.kind === 'action'
          ? battleCapturedActionChoices(
              manualActionTargets,
              intent.actionId,
              localCombatantId,
            ).find((row) => !intent.behaviorId || row.behaviorId === intent.behaviorId)
          : undefined
      const committedSkill =
        intent.kind === 'action'
          ? (selectableTechniques.find((row) => row.id === intent.actionId) ??
            (selectableSpecial?.id === intent.actionId ? selectableSpecial : undefined))
          : undefined
      const committedTarget =
        committedAction?.target ?? committedSkill?.target ?? committedSkill?.definition?.target
      const groundOnlyTarget = committedTarget?.categories?.length
        ? committedTarget.categories.every((category) => category === 'ground')
        : (committedTarget?.kind ?? committedSkill?.targetKind) === 'ground-tile'
      const groundCapable =
        committedAction?.groundIntentCapable ||
        committedSkill?.groundIntentCapable ||
        committedTarget?.categories?.includes('ground') ||
        groundOnlyTarget
      const groundAction =
        intent.kind === 'action' &&
        (groundOnlyTarget ||
          (intent.target.kind === 'tile' && groundCapable) ||
          ('ground' in intent.target && intent.target.ground === true))

      try {
        const endpoint =
          runtime.kind === 'pve' && intent.kind === 'face'
            ? `/api/battles/${battle.battleSessionId}/final-turn`
            : runtime.kind === 'pvp'
              ? `/api/battles/${battle.battleSessionId}/commit`
              : `/api/battles/${battle.battleSessionId}/intents`
        const bodyPayload =
          runtime.kind === 'pve' && intent.kind === 'face'
            ? {
                idempotencyKey: crypto.randomUUID(),
                expectedBattleVersion: battle.battleVersion,
                facing: intent.facing,
              }
            : runtime.kind === 'pvp'
              ? { expectedBattleVersion: battle.battleVersion, intent }
              : {
                  idempotencyKey: crypto.randomUUID(),
                  expectedBattleVersion: battle.battleVersion,
                  intent,
                }

        if (intent.kind === 'face') {
          setNotice(
            runtime.kind === 'pvp'
              ? 'Committing final facing and ending turn…'
              : `Finishing facing ${intent.facing}…`,
          )
        }

        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          priority: 'high',
          body: JSON.stringify(bodyPayload),
        })
        const body = (await response.json()) as { battle?: BattleSessionView } & ApiErrorBody
        if (!response.ok || !body.battle) {
          clearPlanning(groundAction ? modeRef.current : 'none')
          await handleApiFailure(
            response,
            body,
            'That action could not be committed.',
            groundAction,
          )
          return
        }

        battleRef.current = body.battle
        setBattle(body.battle)
        const nextLocalCombatant = localCombatantId
          ? (body.battle.snapshot.tactical.battle.combatants.find(
              (combatant) => combatant.id === localCombatantId,
            ) ?? null)
          : null
        const nextLocalTurn =
          body.battle.snapshot.tactical.battle.currentTurn?.combatantId === localCombatantId
        const remaining = nextLocalTurn ? readEconomy(nextLocalCombatant) : 0

        const nextBattleState = body.battle.snapshot.tactical.battle
        const placedGroundField =
          intent.kind === 'action' &&
          body.battle.snapshot.groundAreas?.some(
            (area) => !before.snapshot.groundAreas?.some((previous) => previous.id === area.id),
          )
        const keepAction =
          !groundAction &&
          !placedGroundField &&
          intent.kind !== 'face' &&
          nextBattleState.lifecycle === 'active' &&
          nextLocalTurn &&
          before.snapshot.tactical.battle.turnNumber === nextBattleState.turnNumber &&
          (intent.kind !== 'action' ||
            battleActionCooldownTurns(body.battle, runtime, localCombatantId, intent.actionId) ===
              0) &&
          ['move', 'attack', 'guard', 'recover'].includes(modeRef.current)
        clearPlanning(keepAction ? modeRef.current : 'none')
        if (
          keepAction &&
          ((intent.kind === 'action' && !intent.movementPath) || intent.kind === 'ability-prime')
        ) {
          rearmActionAfterCommit.current = { intent, version: body.battle.battleVersion }
        }

        if (intent.kind === 'ability-prime') {
          setNotice(
            manualActionTargets.some(
              (row) =>
                row.actionId === intent.actionId &&
                row.behaviorId === intent.behaviorId &&
                row.controlled?.kind === 'reversal',
            )
              ? 'Reversal prepared and paid. It automatically counters one qualifying hit. Attacks are locked while armed.'
              : intent.target
                ? 'Rewind positions captured. Release on the same selection at its full cost.'
                : 'Ability prepared. Choose a legal target to release it at its full cost.',
          )
        } else if (intent.kind === 'ability-cancel-prime') {
          setNotice(
            manualActionTargets.some(
              (row) =>
                row.actionId === intent.actionId &&
                row.behaviorId === intent.behaviorId &&
                row.controlled?.kind === 'reversal',
            )
              ? 'Reversal cancelled. Costs and cooldown remain. Attacks are locked through your next complete turn.'
              : 'Preparation cancelled. This ability cannot be primed again in this battle.',
          )
        } else if (runtime.kind === 'pvp') {
          if (nextBattleState.lifecycle === 'completed') {
            setNotice('Battle complete.')
          } else if (nextLocalTurn) {
            setNotice(`Action committed. ${remaining} AP remains.`)
          } else {
            setNotice(
              `Turn handed to ${battleParticipantName(viewModel, nextBattleState.currentTurn?.combatantId)}.`,
            )
          }
        } else {
          if (intent.kind === 'face') {
            setNotice(`Finished facing ${intent.facing}. Recruit turn begins.`)
          } else if (intent.kind === 'move') {
            setNotice(`Movement committed. ${remaining} AP remains.`)
          } else if (intent.kind === 'action' && intent.actionId === BASIC_ATTACK_ID) {
            const targetId = intent.target.kind === 'unit' ? intent.target.combatantId : null
            const targetBefore = before.snapshot.tactical.battle.combatants.find(
              (combatant) => combatant.id === targetId,
            )
            const targetAfter = body.battle.snapshot.tactical.battle.combatants.find(
              (combatant) => combatant.id === targetId,
            )
            const damage =
              targetBefore && targetAfter ? Math.max(0, targetBefore.hp - targetAfter.hp) : 0
            setNotice(
              damage > 0
                ? `Basic Attack dealt ${damage} damage. ${remaining} AP remains.`
                : `Basic Attack resolved without damage. ${remaining} AP remains.`,
            )
          } else if (intent.kind === 'action' && intent.actionId === GUARD_ID) {
            setNotice(`Guarded for 2 turns at -15% incoming damage. ${remaining} AP remains.`)
          } else if (intent.kind === 'action' && intent.actionId === RECOVER_ID) {
            const beforeLocal = localCombatantId
              ? before.snapshot.tactical.battle.combatants.find(
                  (combatant) => combatant.id === localCombatantId,
                )
              : null
            const healed =
              beforeLocal && nextLocalCombatant
                ? Math.max(0, nextLocalCombatant.hp - beforeLocal.hp)
                : 0
            setNotice(`Recovered ${healed} HP. ${remaining} AP remains.`)
          } else if (intent.kind === 'action' && intent.actionId === MP_RECOVER_ID) {
            const beforeLocal = localCombatantId
              ? before.snapshot.tactical.battle.combatants.find(
                  (combatant) => combatant.id === localCombatantId,
                )
              : null
            const restored =
              beforeLocal && nextLocalCombatant
                ? Math.max(0, nextLocalCombatant.mp - beforeLocal.mp)
                : 0
            setNotice(`Recovered ${restored} MP. ${remaining} AP remains.`)
          }
        }
      } catch (error) {
        clearPlanning(groundAction ? modeRef.current : 'none')
        setNotice(error instanceof Error ? error.message : 'That action could not be committed.')
      } finally {
        setCommitPending(false)
        commitLock.current = false
      }
    },
    [
      actionAttackBlocked,
      actionCooldownTurns,
      battle,
      clearPlanning,
      commitPending,
      handleApiFailure,
      localCombatantId,
      localTurn,
      manualActionTargets,
      selectableTechniques,
      selectableSpecial,
      runtime,
      viewModel,
      setBattle,
    ],
  )

  const airborneAttackElevation = Boolean(
    battle.snapshot.airbornePolicyVersion === 1 &&
    localCombatantId &&
    hasGameplayTag(battle.snapshot, localCombatantId, 'Airborne', PV1F_COMBAT_CONTENT),
  )
  const unboundActionDescriptor = useCallback(
    (actionId: string, behaviorId?: string): BattlePreviewSkill => {
      const skill =
        selectableTechniques.find((item) => item.id === actionId) ??
        (selectableSpecial?.id === actionId ? selectableSpecial : undefined)
      const basic = findBattleBasicAction(battle.snapshot, localCombatantId, actionId)
      const isBasic =
        !!basic || ['basic.move', BASIC_ATTACK_ID, ...SUPPORT_ACTION_IDS].includes(actionId)
      const native: BattlePreviewSkill = skill ?? {
        id: actionId,
        groundIntentCapable: false,
        targetKind: actionId === BASIC_ATTACK_ID ? 'unit' : 'self',
        targetTeamPolicy: actionId === BASIC_ATTACK_ID ? 'enemy' : 'self',
        minimumRange: actionId === BASIC_ATTACK_ID ? 1 : 0,
        maximumRange: actionId === BASIC_ATTACK_ID ? 1 : 0,
        target: actionId === BASIC_ATTACK_ID ? undefined : PV1F_GUARD_ACTION.target,
      }
      if (actionId === INVOKED_CLAIM_ACTION)
        return {
          ...native,
          unavailable: !battle.snapshot.sovereignSwords?.claim?.affordable,
        }
      const admitted = manualActionTargets.some(
        (row) => row.ownerCombatantId === localCombatantId && row.actionId === actionId,
      )
      if (!skill && !isBasic && !admitted) return { ...native, unavailable: true }
      const resolved = resolveBattleCapturedSkill(
        native,
        manualActionTargets,
        behaviorId ??
          (selectedBehavior?.actionId === actionId ? selectedBehavior.behaviorId : undefined),
      )
      const captured = resolved
        ? bindBattleSkillMovement(
            resolved,
            actionMovementDraft,
            battle.battleVersion,
            localCombatantId,
          )
        : null
      if (!captured || (isBasic && (basic === null || basic?.enabled === false)))
        return { ...native, unavailable: true }
      const category =
        selectableTechniques.find((row) => row.id === actionId)?.category ??
        (selectableSpecial?.id === actionId
          ? special?.category
          : actionId === BASIC_ATTACK_ID
            ? 'attack'
            : actionId === RECOVER_ID || actionId === MP_RECOVER_ID
              ? 'heal'
              : 'defense')
      const classification =
        captured.classification ??
        (category === 'attack' ? 'attack' : category === 'heal' ? 'recovery' : 'utility')
      const target =
        battleSkillTargetSpec(captured) ??
        (actionId === BASIC_ATTACK_ID ? createPv1fBasicAttackDefinition(1).target : undefined)
      const price = pv1fSkillByActionId(actionId)?.cost
      const described: BattlePreviewSkill = {
        ...captured,
        classification,
        costs:
          captured.costs ??
          (skill
            ? [
                { resource: 'ap' as const, amount: skill.apCost },
                { resource: 'mp' as const, amount: skill.mpCost },
                { resource: 'hp' as const, amount: skill.hpCost ?? 0 },
              ]
            : price?.kind === 'flat'
              ? [{ resource: 'ap' as const, amount: price.amount }]
              : undefined),
        modifierRoot:
          captured.modifierRoot ??
          (!manualActionTargets.some((row) => row.actionId === actionId) &&
          !skill?.definition?.ability &&
          target
            ? combatNativeModifierRootFacts(target, classification)
            : undefined),
      }
      return battleActionDescriptorWithElevation(described, target, airborneAttackElevation)
    },
    [
      airborneAttackElevation,
      selectableSpecial,
      selectableTechniques,
      battle.snapshot,
      manualActionTargets,
      localCombatantId,
      selectedBehavior,
      actionMovementDraft,
      battle.battleVersion,
      special?.category,
    ],
  )

  const modifierContext = useCallback(
    (descriptor: BattlePreviewSkill) =>
      battleModifierContextForAction(
        battle.battleSessionId,
        battle.battleVersion,
        localCombatantId ?? '',
        descriptor,
        modifierNames.find((row) => row.id === descriptor.id)?.contentVersion ??
          descriptor.definition?.contentVersion ??
          null,
      ),
    [battle.battleSessionId, battle.battleVersion, localCombatantId, modifierNames],
  )
  const actionDescriptor = useCallback(
    (
      actionId: string,
      behaviorId?: string,
      draft: BattleModifierDraft | null = modifierDraft,
    ): BattlePreviewSkill => {
      const descriptor = unboundActionDescriptor(actionId, behaviorId)
      const matching =
        draft?.context.actionId === actionId && draft.context.behaviorId === descriptor.behaviorId
          ? draft
          : null
      const resolved = resolveBattleModifierDraft(
        matching,
        modifierContext(descriptor),
        modifierPins,
        descriptor.controlled,
      )
      return {
        ...descriptor,
        manualModifiers: resolved.manualModifiers,
        unavailable: descriptor.unavailable || resolved.stale,
      }
    },
    [modifierContext, modifierDraft, modifierPins, unboundActionDescriptor],
  )
  const abandonOtherModifierDraft = useCallback(
    (descriptor: BattlePreviewSkill) => {
      const draft = modifierDraftRef.current
      if (
        draft &&
        (draft.context.actionId !== descriptor.id ||
          draft.context.behaviorId !== descriptor.behaviorId)
      )
        replaceModifierDraft(null)
    },
    [replaceModifierDraft],
  )

  // Forecasts are informational. A deliberate gesture goes straight to the server's
  // versioned legality/commit boundary instead of waiting for a second round trip.
  const executeIntent = useCallback(
    async (intent: BattleIntent, keyboardCode?: string) => {
      if (
        !mounted.current ||
        planningDisabledRef.current ||
        executionLock.current ||
        commitLock.current ||
        document.hidden ||
        (keyboardCode !== undefined && !document.hasFocus()) ||
        isTextEntryTarget(keyboardCode === undefined ? null : document.activeElement, keyboardCode)
      )
        return
      if (
        intent.kind === 'action' &&
        (intent.actionId === incarnation?.actionId ||
          intent.actionId === incarnation?.generated?.id ||
          intent.actionId === INVOKED_CLAIM_ACTION)
      )
        replaceModifierDraft(null)
      if (intent.kind === 'action' || intent.kind === 'ability-prime') {
        if (actionAttackBlocked(intent.actionId, intent.behaviorId)) {
          setNotice('Attacks are currently locked.')
          return
        }
        if (
          !battleActionSelectionIsCurrent(
            intent,
            modifierDraftRef.current,
            actionDescriptor,
            hasStarlessCommand,
          )
        ) {
          setNotice('The modifier selection changed. Prepare this action again.')
          return
        }
      }
      const command =
        intent.kind === 'action'
          ? (selectBattleControlledPrimeIntent(
              manualActionTargets,
              intent.actionId,
              intent.behaviorId,
              intent.manualModifiers,
              intent.target,
            ) ?? intent)
          : intent
      if (command.kind === 'action' && actionCooldownTurns(command.actionId) > 0) return
      executionLock.current = true
      setAllyInspection(null)
      setExecutionPending(true)
      previewController.current?.abort()
      previewController.current = null
      setInfoSelectionVersion((version) => version + 1)
      previewSequence.current += 1
      readyPreview.current = null
      inFlightPreview.current = null
      setPreviewPending(false)
      try {
        await commitValue(command)
      } finally {
        executionLock.current = false
        if (mounted.current) setExecutionPending(false)
      }
    },
    [
      actionCooldownTurns,
      actionDescriptor,
      actionAttackBlocked,
      hasStarlessCommand,
      incarnation?.actionId,
      incarnation?.generated?.id,
      manualActionTargets,
      commitValue,
      replaceModifierDraft,
    ],
  )

  const selection = useMemo(
    () => ({
      actorId: localCombatantId,
      selectedTarget: pendingIntent?.kind === 'action' ? pendingIntent.target : null,
      selectedCombatantId: selectedUnitId ?? inspectedUnitId,
      selectedTile:
        pendingIntent?.kind === 'action' && pendingIntent.target.kind === 'tile'
          ? pendingIntent.target.position
          : null,
      combatants: previewCombatants,
      tiles: tactical.tiles.map((tile) => tile.position),
    }),
    [
      inspectedUnitId,
      localCombatantId,
      pendingIntent,
      previewCombatants,
      selectedUnitId,
      tactical.tiles,
    ],
  )

  useEffect(() => {
    const prior = rearmActionAfterCommit.current
    if (
      !prior ||
      battle.battleVersion !== prior.version ||
      battleRef.current.battleVersion !== prior.version
    )
      return
    rearmActionAfterCommit.current = null
    if (!localTurn || battleState.lifecycle !== 'active') return
    const priorTarget = prior.intent.kind === 'action' ? prior.intent.target : null
    const intent = selectInitialBattleSkillPreviewIntent(actionDescriptor(prior.intent.actionId), {
      ...selection,
      selectedCombatantId: priorTarget?.kind === 'unit' ? priorTarget.combatantId : null,
      selectedTile: priorTarget?.kind === 'tile' ? priorTarget.position : null,
      selectedTarget: priorTarget,
    })
    if (intent) {
      setSelectedUnitId(
        intent.target.kind === 'self'
          ? localCombatantId
          : intent.target.kind === 'unit'
            ? intent.target.combatantId
            : null,
      )
      void requestPreview(intent)
    }
  }, [
    actionDescriptor,
    battle.battleVersion,
    battleState.lifecycle,
    localCombatantId,
    localTurn,
    requestPreview,
    selection,
  ])

  const armAction = useCallback(
    (nextMode: 'attack' | 'guard' | 'recover', actionId: string) => {
      if (planningDisabled || executionLock.current) return
      if (actionAttackBlocked(actionId, basicBehaviorId(actionId))) {
        setNotice('Attacks are currently locked.')
        return
      }
      if (actionCooldownTurns(actionId) > 0) return
      const descriptor = actionDescriptor(actionId, undefined, modifierDraftRef.current)
      abandonOtherModifierDraft(descriptor)
      const commandMode = descriptor.classification
        ? battleModifierActionMode(descriptor)
        : nextMode
      if (commandMode === 'attack') setSelectedAttackActionId(actionId)
      else if (commandMode === 'guard') setSelectedDefenseActionId(actionId)
      else if (commandMode === 'recover') setSelectedTechniqueHealId(actionId)
      clearPlanning(commandMode)
      if (controlledAvailabilityForAction(actionId).chooseAction) {
        replaceModifierDraft(null)
        setSelectedBehavior(null)
        setNotice('Choose another action for this ability. No action has been used.')
        return
      }
      if (descriptor.unavailable) {
        setNotice('Choose which action to use for this ability.')
        return
      }
      const prime = selectBattleControlledPrimeIntent(
        manualActionTargets,
        actionId,
        descriptor.behaviorId,
        descriptor.manualModifiers,
      )
      if (prime) {
        void executeIntent(prime)
        return
      }
      const intent = selectInitialBattleSkillPreviewIntent(descriptor, {
        ...selection,
        selectedTarget:
          pendingIntent?.kind === 'action' && pendingIntent.actionId === actionId
            ? pendingIntent.target
            : null,
      })
      if (
        descriptor.controlled?.phase === 'primed' &&
        intent !== null &&
        !descriptor.move &&
        (battleSkillTargetSpec(descriptor)?.maximumSelections ?? 1) === 1 &&
        (descriptor.controlled.releaseTarget !== undefined ||
          intent?.target.kind === 'self' ||
          (intent?.target.kind === 'unit' && intent.target.combatantId === localCombatantId))
      ) {
        void executeIntent(intent)
        return
      }
      if (descriptor.move) {
        setNotice(
          descriptor.move.conditional
            ? 'Choose a highlighted Move destination, or your own tile to attempt a stationary cast when the Move condition is unmet. Movement is included in the Skill cost.'
            : 'Choose a highlighted Move destination, then the Skill target. Movement is included in the Skill cost.',
        )
        return
      }
      if ((battleSkillTargetSpec(descriptor)?.maximumSelections ?? 1) > 1) {
        setNotice('Select targets, then confirm. Select a target again to remove it.')
        return
      }
      if (intent) {
        setSelectedUnitId(
          intent.target.kind === 'self'
            ? localCombatantId
            : intent.target.kind === 'unit'
              ? intent.target.combatantId
              : null,
        )
        void requestPreview(intent)
      } else setNotice('No eligible target is in range. Select a different action or target.')
    },
    [
      actionAttackBlocked,
      actionCooldownTurns,
      actionDescriptor,
      controlledAvailabilityForAction,
      basicBehaviorId,
      replaceModifierDraft,
      abandonOtherModifierDraft,
      manualActionTargets,
      executeIntent,
      clearPlanning,
      localCombatantId,
      planningDisabled,
      requestPreview,
      selection,
      pendingIntent,
    ],
  )

  const inspectAbility = useCallback(
    (id: string) => {
      if (!battleNoncastAbilityInspection(runtime, manualActionTargets, localCombatantId, id))
        return
      clearPlanning()
      replaceModifierDraft(null)
      setSelectedBehavior(null)
      setInspectedAbilityId(id)
    },
    [runtime, manualActionTargets, localCombatantId, clearPlanning, replaceModifierDraft],
  )

  const selectAction = useCallback(
    (skillId: string, category: 'attack' | 'defense' | 'heal') => {
      const equipped =
        runtime.techniques?.find((skill) => skill.id === skillId) ??
        (runtime.essence?.id === skillId ? runtime.essence : undefined)
      if (equipped && !battleSkillCastMode(equipped).canCast) return
      if (planningDisabledRef.current || executionLock.current || commitLock.current) return
      if (actionCooldownTurns(skillId) > 0) return
      const classification = actionDescriptor(skillId).classification
      const meaning =
        classification === 'recovery'
          ? 'heal'
          : classification === 'utility'
            ? 'defense'
            : classification === 'attack'
              ? 'attack'
              : category
      if (meaning === 'defense') {
        setSelectedDefenseActionId(skillId)
        armAction('guard', skillId)
      } else if (meaning === 'heal') {
        setSelectedTechniqueHealId(skillId)
        armAction('recover', skillId)
      } else {
        setSelectedAttackActionId(skillId)
        armAction('attack', skillId)
      }
    },
    [
      actionCooldownTurns,
      actionDescriptor,
      armAction,
      runtime,
      setSelectedAttackActionId,
      setSelectedDefenseActionId,
      setSelectedTechniqueHealId,
    ],
  )

  const chooseMode = useCallback(
    (nextMode: Mode) => {
      if (executionLock.current || commitLock.current) return
      if (nextMode === 'inspect' && starlessCost !== undefined) {
        if (planningDisabled || actionEconomy < starlessCost) return
        replaceModifierDraft(null)
        clearPlanning('crown')
        const modernShape = echoGeometry === 2 || echoGeometry === 3
        const commit = (kind: 'activate' | 'self') =>
          void executeIntent({ kind: 'action', actionId: STARLESS_AP_COMMAND, target: { kind } })
        if (modernShape && (echoShape === 'all' || echoShape === 'circle')) {
          commit('activate')
        } else if (echoKind === 'self' && echoShape !== 'line' && !echoHasCategories) {
          commit('self')
        } else {
          setNotice(
            starlessTarget === 'pair'
              ? 'Choose two different combatants.'
              : starlessTarget === 'tile'
                ? 'Choose an unoccupied tile.'
                : modernShape && echoShape === 'line'
                  ? 'Choose a tile in the direction you want to cast.'
                  : 'Choose a target on the battlefield.',
          )
        }
        return
      }
      if (planningDisabled && nextMode !== 'inspect') return
      if (nextMode === 'guard' && actionCooldownTurns(supportActionId) > 0) return
      if (nextMode === 'recover' && !effectiveHealActionId) {
        setNotice('No Recovery action is equipped in this battle.')
        return
      }
      if (nextMode === 'recover' && actionCooldownTurns(effectiveHealActionId) > 0) return
      setInspectedTile(null)
      if (
        nextMode === 'move' &&
        (basicMove === null ||
          basicMove?.enabled === false ||
          actionCooldownTurns('basic.move') > 0)
      )
        return
      if (nextMode === 'attack') {
        setSelectedAttackActionId(BASIC_ATTACK_ID)
        armAction('attack', BASIC_ATTACK_ID)
        return
      }
      if (nextMode === 'guard') {
        setSelectedDefenseActionId(supportActionId)
        armAction('guard', supportActionId)
        return
      }
      if (nextMode === 'recover') {
        armAction('recover', effectiveHealActionId)
        return
      }
      if (nextMode === 'move') {
        const descriptor = actionDescriptor('basic.move', undefined, modifierDraftRef.current)
        abandonOtherModifierDraft(descriptor)
        if (controlledAvailabilityForAction('basic.move').chooseAction) {
          replaceModifierDraft(null)
          setSelectedBehavior(null)
          clearPlanning('move')
          setNotice('Choose another action for Move. No action has been used.')
          return
        }
        const prime = selectBattleControlledPrimeIntent(
          manualActionTargets,
          'basic.move',
          descriptor.behaviorId,
          descriptor.manualModifiers,
        )
        if (prime) {
          clearPlanning('move')
          void executeIntent(prime)
          return
        }
      }
      clearPlanning(nextMode)
      if (nextMode === 'finish') replaceModifierDraft(null)
      if (nextMode === 'move')
        setNotice(
          basicMove?.movement?.costBasis === 'flat'
            ? 'Choose a highlighted Move destination, then any required Skill target. The overall Skill cost includes movement.'
            : 'Choose any highlighted destination to move the full route, or use WASD for one step. Movement and AP limits apply.',
        )
      else if (nextMode === 'finish')
        setNotice(
          'Choose final facing with WASD or the facing buttons. Press Space again to keep your facing and end the turn.',
        )
      else if (nextMode === 'inspect')
        setNotice('Choose a character or tile to inspect. No AP is spent.')
    },
    [
      actionCooldownTurns,
      actionDescriptor,
      abandonOtherModifierDraft,
      replaceModifierDraft,
      manualActionTargets,
      executeIntent,
      armAction,
      clearPlanning,
      effectiveHealActionId,
      basicMove,
      controlledAvailabilityForAction,
      planningDisabled,
      actionEconomy,
      starlessCost,
      starlessTarget,
      echoKind,
      echoShape,
      echoGeometry,
      echoHasCategories,
      setSelectedAttackActionId,
      setSelectedDefenseActionId,
      supportActionId,
    ],
  )

  const currentActionId =
    mode === 'none' && modifierDraft
      ? modifierDraft.context.actionId
      : mode === 'move'
        ? 'basic.move'
        : mode === 'attack'
          ? selectedAttackActionId
          : mode === 'guard'
            ? selectedDefenseActionId
            : effectiveHealActionId
  const behaviorChoices = manualActionTargets.filter(
    (choice) => choice.actionId === currentActionId,
  )
  const currentDescriptor = useMemo(
    () => actionDescriptor(currentActionId),
    [actionDescriptor, currentActionId],
  )
  const controlledReadyActionId =
    localTurn &&
    !currentDescriptor.unavailable &&
    !planningDisabled &&
    !executionPending &&
    !previewPending &&
    pendingIntent?.kind === 'action' &&
    preview?.battleVersion === battle.battleVersion &&
    preview.preview.kind === 'action' &&
    currentDescriptor.controlled?.kind !== 'reversal' &&
    preview.preview.controlledReady &&
    JSON.stringify(preview.intent) === JSON.stringify(pendingIntent)
      ? pendingIntent.actionId
      : undefined
  const flatMoveMode = mode === 'move' && basicMove?.movement?.costBasis === 'flat'
  const proposedCosts = battleProposedCosts({
    enabled:
      !costPreviewInvalidated &&
      !planningDisabled &&
      !terrainView &&
      !mobileReading &&
      !chronicleDetailsOpen &&
      ['attack', 'guard', 'recover', 'move'].includes(mode),
    battleSessionId: battle.battleSessionId,
    battleVersion: battle.battleVersion,
    actorId: localCombatantId,
    descriptor: currentDescriptor,
    allowCapturedCosts: mode !== 'move' || flatMoveMode,
    pendingIntent,
    preview,
  })
  const proposedCost = proposedCosts?.ap ?? 0
  const choosingActionMovement =
    !currentDescriptor.unavailable &&
    Boolean(currentDescriptor.move) &&
    currentDescriptor.movementPath === undefined &&
    (flatMoveMode || ['attack', 'guard', 'recover'].includes(mode))
  const movementMaximum = currentDescriptor.move
    ? Number(currentDescriptor.move.maximumTiles)
    : undefined
  const movementCosts = useMemo(
    () =>
      currentDescriptor.costs?.map((cost) => ({
        resource: cost.resource,
        amount: Number(cost.amount),
      })),
    [currentDescriptor.costs],
  )
  const actionMovementPaths = useMemo(
    () =>
      localTurn && movementMaximum !== undefined && movementCosts
        ? buildReachablePaths(battle.snapshot, localPlacement, actionEconomy, Infinity, undefined, {
            maximumTiles: movementMaximum,
            costs: movementCosts,
            independentAllowance: !flatMoveMode,
            maximumElevation: currentDescriptor.move?.maximumElevation,
            requiresLineOfSight: currentDescriptor.move?.requiresLineOfSight,
          })
        : new Map<string, BattleGridPosition[]>(),
    [
      battle.snapshot,
      localPlacement,
      actionEconomy,
      localTurn,
      movementMaximum,
      movementCosts,
      flatMoveMode,
      currentDescriptor.move?.maximumElevation,
      currentDescriptor.move?.requiresLineOfSight,
    ],
  )
  const movementGuideRange = choosingActionMovement
    ? Math.max(0, ...Array.from(actionMovementPaths.values(), (route) => route.length - 1))
    : maximumMoveDistance
  const maximumSelections = useMemo(
    () => battleSkillTargetSpec(actionDescriptor(currentActionId))?.maximumSelections ?? 1,
    [actionDescriptor, currentActionId],
  )
  const draftTargets =
    pendingIntent?.kind === 'action' && pendingIntent.target.kind === 'selections'
      ? pendingIntent.target.selections
      : []
  const submitTargetGesture = useCallback(
    (intent: Extract<BattleIntent, { kind: 'action' }>, keyboardCode?: string) => {
      if (planningDisabledRef.current || executionLock.current || commitLock.current) return
      if (maximumSelections <= 1) {
        void executeIntent(intent, keyboardCode)
        return
      }
      if (!localCombatantId) return
      const next = toggleBattleSkillTargetSelection(
        pluralSelection.current,
        intent,
        maximumSelections,
        localCombatantId,
      )
      pluralSelection.current = next
      if (next) void requestPreview(next)
      else {
        clearPlanning(mode)
        setActionMovementDraft(actionMovementDraft)
        setNotice('Select targets, then confirm.')
      }
    },
    [
      clearPlanning,
      executeIntent,
      localCombatantId,
      maximumSelections,
      mode,
      requestPreview,
      actionMovementDraft,
    ],
  )
  const commitSelected = useCallback(() => {
    if (maximumSelections > 1) {
      if (pluralSelection.current) void executeIntent(pluralSelection.current, 'Enter')
    } else if (pendingIntent) void executeIntent(pendingIntent, 'Enter')
  }, [executeIntent, maximumSelections, pendingIntent])
  const selectedActionPreview =
    preview?.battleVersion === battle.battleVersion &&
    !currentDescriptor.unavailable &&
    preview.preview.kind === 'action' &&
    preview.preview.actionId === currentActionId &&
    preview.intent.kind === 'action' &&
    JSON.stringify(battleManualModifierReferences(preview.intent.manualModifiers ?? [])) ===
      JSON.stringify(currentDescriptor.manualModifiers ?? [])
      ? preview.preview
      : null
  const { rangePreviews, rangePreviewsPending, rangePreviewActionId } = useBattleRangePreviews({
    battleSessionId: battle.battleSessionId,
    battleVersion: battle.battleVersion,
    actorId: localCombatantId,
    skill:
      mode === 'attack' || mode === 'guard' || mode === 'recover' || flatMoveMode
        ? currentDescriptor
        : null,
    combatants: previewCombatants,
    enabled: !planningDisabled,
    selectedIntent:
      selectedActionPreview?.legal && preview
        ? preview.intent
        : previewPending
          ? pendingIntent
          : null,
    selectedPreview: selectedActionPreview,
  })
  // Target gestures stay available while informational forecasts load or fail.
  const basicAttackTargets = new Set(
    mode === 'attack' && !activeTechnique
      ? battleRangePreviewIntents(
          actionDescriptor(currentActionId),
          localCombatantId,
          previewCombatants,
        ).flatMap((intent) => (intent.target.kind === 'unit' ? [intent.target.combatantId] : []))
      : [],
  )
  const attackDefinition =
    currentActionId === BASIC_ATTACK_ID
      ? createPv1fBasicAttackDefinition(1)
      : activeTechnique?.definition
  const authoredTargetSpec = currentDescriptor.unavailable
    ? undefined
    : (battleSkillTargetSpec(currentDescriptor, airborneAttackElevation) ??
      attackDefinition?.target)
  const targetSpec = authoredTargetSpec
  const damagingSelection =
    !currentDescriptor.unavailable &&
    battleActionDealsDamage(attackDefinition?.effects ?? [], currentDescriptor.dealsDamage)
  const hasAllTargetEffects =
    !currentDescriptor.unavailable &&
    (currentDescriptor.hasAllTargetEffects ??
      attackDefinition?.effects.some((effect) => 'target' in effect && effect.target === 'all') ??
      false)
  const potentialPath =
    !(executionPending && currentDescriptor.move) &&
    !choosingActionMovement &&
    (mode === 'attack' || mode === 'guard' || mode === 'recover' || flatMoveMode) &&
    localPlacement &&
    targetSpec
      ? battleTargetReachTiles(
          tactical,
          currentDescriptor.movementPath?.at(-1) ?? localPlacement.position,
          targetSpec,
          selectedActionPreview?.affectedTiles,
          targetAim,
          localCombatantId
            ? {
                tactical,
                actorId: localCombatantId,
                terrainOverlays: battle.snapshot.terrainOverlays,
              }
            : undefined,
          hasAllTargetEffects,
        )
      : new Set<string>()
  const handleTile = useCallback(
    (position: BattleGridPosition, keyboardCode?: string) => {
      const placement = placementByTile.get(positionKey(position))
      if (incarnationAim?.battleVersion === battle.battleVersion) {
        if (planningDisabled || executionLock.current) return
        const targetSpec = incarnationAim.targeting
        const target =
          targetSpec?.shape.kind === 'line' && localPlacement
            ? {
                kind: 'direction' as const,
                direction: (() => {
                  const dx = position.x - localPlacement.position.x
                  const dy = position.y - localPlacement.position.y
                  return Math.abs(dx) >= Math.abs(dy)
                    ? dx < 0
                      ? ('west' as const)
                      : ('east' as const)
                    : dy < 0
                      ? ('north' as const)
                      : ('south' as const)
                })(),
              }
            : targetSpec?.kind === 'ground-tile' || targetSpec?.kind === 'empty-tile'
              ? { kind: 'tile' as const, position }
              : placement
                ? { kind: 'unit' as const, combatantId: placement.combatantId }
                : null
        if (
          !target ||
          (!targetSpec &&
            placement &&
            viewModel.participantByCombatant.get(placement.combatantId)?.teamIndex ===
              localTeamIndex)
        ) {
          setNotice('Choose an enemy for this Incarnation.')
          return
        }
        setIncarnationAim(null)
        void executeIntent(
          {
            kind: 'action',
            actionId: incarnationAim.actionId,
            behaviorId: incarnationAim.behaviorId,
            target,
          },
          keyboardCode,
        )
        return
      }
      if (
        placement &&
        viewModel.participantByCombatant.get(placement.combatantId)?.teamIndex !== localTeamIndex
      )
        setInspectedEnemyUnitId(placement.combatantId)
      // Allied rail inspection is presentation only; armed action targeting still
      // resolves against the local actor and its authored target policy below.
      if ((mode === 'none' || mode === 'inspect') && placement) {
        const participant = viewModel.participantByCombatant.get(placement.combatantId)
        if (participant?.teamIndex === localTeamIndex) {
          setAllyInspection({
            combatantId: placement.combatantId,
            battleVersion: battle.battleVersion,
          })
        }
      }
      if (mode === 'none') {
        setInspectedTile(placement ? null : position)
        if (!placement || placement.combatantId !== localCombatantId)
          setInspectedUnitId(placement?.combatantId ?? null)
        return
      }
      if (mode === 'inspect') {
        setInspectedTile(position)
        setSelectedUnitId(placement?.combatantId ?? null)
        if (placement) setInspectedUnitId(placement.combatantId)
        return
      }
      if (planningDisabled || executionLock.current) return
      if (mode === 'crown' && starlessTarget) {
        const cast = (target: Extract<BattleIntent, { kind: 'action' }>['target']) =>
          void executeIntent(
            { kind: 'action', actionId: STARLESS_AP_COMMAND, target },
            keyboardCode,
          )
        if (echoShape === 'line' && (echoGeometry === 2 || echoGeometry === 3) && localPlacement) {
          const dx = position.x - localPlacement.position.x
          const dy = position.y - localPlacement.position.y
          if (!dx && !dy) return
          const direction =
            Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'east' : 'west') : dy > 0 ? 'south' : 'north'
          cast({ kind: 'direction', direction })
        } else if (
          starlessTarget === 'tile' ||
          echoKind === 'ground-tile' ||
          echoKind === 'empty-tile' ||
          (!placement && echoCanTargetGround)
        ) {
          cast({ kind: 'tile', position })
        } else if (placement) {
          const id = placement.combatantId
          if (starlessTarget === 'pair') {
            if (!selectedUnitId || selectedUnitId === id) {
              setSelectedUnitId(id)
              setNotice('Choose the second combatant.')
              return
            }
            cast({
              kind: 'selections',
              selections: [
                { kind: 'unit', combatantId: selectedUnitId },
                { kind: 'unit', combatantId: id },
              ],
            })
          } else {
            cast(id === localCombatantId ? { kind: 'self' } : { kind: 'unit', combatantId: id })
          }
        }
        return
      }
      const currentDescriptor = actionDescriptor(currentActionId)
      if (flatMoveMode && currentDescriptor.unavailable) {
        setNotice('Choose which action to use for this ability.')
        return
      }
      if (choosingActionMovement) {
        const stationary =
          currentDescriptor.move?.conditional &&
          localPlacement &&
          positionsEqual(position, localPlacement.position)
        const chosenPath = stationary ? [] : actionMovementPaths.get(positionKey(position))
        if (!chosenPath || (!stationary && chosenPath.length < 2) || !localCombatantId) {
          setNotice(
            currentDescriptor.move?.conditional
              ? 'Choose a highlighted destination, or your own tile to attempt a stationary cast when the Move condition is unmet.'
              : 'Choose a highlighted destination within this Skill’s Move distance and Jump.',
          )
          return
        }
        const copiedPath = chosenPath.map((point) => ({ ...point }))
        setActionMovementDraft({
          battleVersion: battle.battleVersion,
          actorId: localCombatantId,
          actionId: currentActionId,
          behaviorId: currentDescriptor.behaviorId,
          path: copiedPath,
        })
        const descriptor = { ...currentDescriptor, movementPath: copiedPath }
        const intent = selectInitialBattleSkillPreviewIntent(descriptor, {
          ...selection,
          selectedTarget: null,
          selectedTile: null,
        })
        const commit = selectBattleSkillMovementCommitIntent(descriptor, {
          ...selection,
          selectedTarget: null,
          selectedTile: null,
        })
        if (commit) void executeIntent(commit, keyboardCode)
        else {
          setNotice(
            stationary
              ? 'Choose the Skill target. A stationary cast is legal only when the Move condition is unmet.'
              : 'Move destination selected. Choose the Skill target; the server resolves both together.',
          )
          if (intent) void requestPreview(intent)
        }
        return
      }
      if (mode === 'move' && !flatMoveMode) {
        const nextPath = reachablePaths.get(positionKey(position))
        if (!nextPath || nextPath.length < 2 || (keyboardCode && nextPath.length !== 2)) {
          setNotice('Choose a highlighted destination within your remaining Movement and AP.')
          return
        }
        void executeIntent({ kind: 'move', path: nextPath }, keyboardCode)
      } else if (mode === 'attack' || mode === 'guard' || mode === 'recover' || flatMoveMode) {
        const descriptor = actionDescriptor(currentActionId)
        // An authored self action executes on a deliberate gesture, regardless of which tile was clicked.
        const intent = selectBattleSkillPreviewIntent(descriptor, {
          ...selection,
          selectedCombatantId: placement?.combatantId ?? null,
          selectedTile: position,
        })
        if (
          !intent ||
          (intent.target.kind === 'unit' &&
            descriptor.targetKind === 'unit' &&
            !battleSkillUsesAreaActivation(descriptor) &&
            !descriptor.groundIntentCapable &&
            !placement)
        ) {
          clearPlanning(mode)
          if (descriptor.move) setActionMovementDraft(actionMovementDraft)
          setNotice(
            battleSkillTargetSpec(descriptor)?.shape.kind === 'line'
              ? 'Choose a straight lane: up, down, left or right.'
              : 'Choose an eligible target in range.',
          )
          return
        }
        setSelectedUnitId(
          intent.kind === 'action' && intent.target.kind === 'unit'
            ? intent.target.combatantId
            : localCombatantId,
        )
        submitTargetGesture(intent, keyboardCode)
      }
    },
    [
      actionDescriptor,
      actionMovementPaths,
      actionMovementDraft,
      choosingActionMovement,
      flatMoveMode,
      battle.battleVersion,
      clearPlanning,
      currentActionId,
      executeIntent,
      submitTargetGesture,
      localCombatantId,
      localPlacement,
      localTeamIndex,
      mode,
      placementByTile,
      planningDisabled,
      reachablePaths,
      requestPreview,
      selection,
      selectedUnitId,
      incarnationAim,
      starlessTarget,
      echoKind,
      echoShape,
      echoGeometry,
      echoCanTargetGround,
      viewModel.participantByCombatant,
    ],
  )

  // Native hotkeys must observe the selection and legal preview as soon as their DOM is rendered.
  // A passive listener refresh can otherwise drop a fast second press or confirmation.
  useLayoutEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isTextEntryTarget(event.target, event.code) ||
        surrenderOpen ||
        (chronicleDetailsOpen && !desktopLayout)
      )
        return
      if (
        event.code === 'Enter' &&
        event.target instanceof Element &&
        event.target.closest('button, summary, a, [role="button"]')
      )
        return
      const action = COMBAT_KEYBIND_ACTIONS.find(
        (key) => bindings[key].code === event.code && bindings[key].shift === event.shiftKey,
      )
      if (action === 'modifiers') return
      const directionKeys = {
        ArrowUp: 'faceNorth',
        ArrowLeft: 'faceWest',
        ArrowDown: 'faceSouth',
        ArrowRight: 'faceEast',
        KeyW: 'faceNorth',
        KeyA: 'faceWest',
        KeyS: 'faceSouth',
        KeyD: 'faceEast',
      } as const
      const direction = event.shiftKey
        ? undefined
        : directionKeys[event.code as keyof typeof directionKeys]
      const selected = action ?? direction
      if (!selected) return
      const facing = (
        { faceNorth: 'north', faceWest: 'west', faceSouth: 'south', faceEast: 'east' } as const
      )[selected as 'faceNorth']
      if (facing) {
        if (planningDisabled || !['finish', 'move', 'attack', 'guard', 'recover'].includes(mode))
          return
        event.preventDefault()
        if (mode === 'finish') {
          if (
            (battle.snapshot.elementalDamagePolicyVersion === 1 ||
              battle.snapshot.elementalDamagePolicyVersion === 2) &&
            localCombatantId &&
            localPlacement &&
            hasGameplayTag(battle.snapshot, localCombatantId, 'Frozen', PV1F_COMBAT_CONTENT) &&
            facing !== localPlacement.facing
          ) {
            setNotice('Chilled: keep your current facing to end the turn.')
            return
          }
          void commitValue({ kind: 'face', facing })
          return
        }
        const delta = {
          north: { x: 0, y: -1 },
          west: { x: -1, y: 0 },
          south: { x: 0, y: 1 },
          east: { x: 1, y: 0 },
        }[facing]
        if ((choosingActionMovement || (mode === 'move' && !flatMoveMode)) && localPlacement) {
          handleTile(
            {
              x: localPlacement.position.x + delta.x,
              y: localPlacement.position.y + delta.y,
            },
            event.code,
          )
          return
        }
        const intent = selectDirectionalBattleSkillPreviewIntent(
          actionDescriptor(currentActionId),
          selection,
          delta,
        )
        if (intent) submitTargetGesture(intent, event.code)
        else setNotice('No eligible target in that direction.')
        return
      }
      if (selected === 'nextTarget' || selected === 'previousTarget') {
        if (
          (!['attack', 'guard', 'recover'].includes(mode) && !flatMoveMode) ||
          planningDisabled ||
          choosingActionMovement
        )
          return
        const descriptor = actionDescriptor(currentActionId)
        if (descriptor.unavailable) {
          setNotice('Prepare this action again before choosing a target.')
          return
        }
        const target = battleSkillTargetSpec(descriptor)
        const candidates: Extract<BattleIntent, { kind: 'action' }>[] =
          (target?.geometryVersion === 2 || target?.geometryVersion === 3) &&
          target.shape.kind === 'line'
            ? combatCardinalDirections.map((direction) => ({
                kind: 'action',
                actionId: descriptor.id,
                ...battleSkillIntentMetadata(descriptor),
                target: { kind: 'direction', direction },
              }))
            : previewCombatants.flatMap((row) => {
                const intent = selectBattleSkillPreviewIntent(descriptor, {
                  ...selection,
                  selectedCombatantId: row.combatantId,
                  selectedTile: null,
                })
                return intent?.kind === 'action' && intent.target.kind === 'unit' ? [intent] : []
              })
        if (!candidates.length) return
        event.preventDefault()
        const index = candidates.findIndex((intent) =>
          intent.target.kind === 'unit'
            ? intent.target.combatantId === selectedUnitId
            : intent.target.kind === 'direction' &&
              pendingIntent?.kind === 'action' &&
              pendingIntent.target.kind === 'direction' &&
              intent.target.direction === pendingIntent.target.direction,
        )
        const next =
          candidates[
            (index + (selected === 'nextTarget' ? 1 : candidates.length - 1) + candidates.length) %
              candidates.length
          ]!
        if (next.target.kind === 'unit') setSelectedUnitId(next.target.combatantId)
        setTargetAim({ aimSource: 'player', selection: next.target })
        void requestPreview(next)
        return
      }
      event.preventDefault()
      if (selected === 'cancel') {
        replaceModifierDraft(null)
        clearPlanning()
        setNotice('Selection cleared.')
        restoreBattleKeyboardFocus()
        return
      }
      if (selected === 'combatLog') {
        if (window.matchMedia(BATTLE_MOBILE_LAYOUT_QUERY).matches) {
          window.dispatchEvent(new Event('aurevane:battle-log-toggle'))
        } else document.querySelector<HTMLButtonElement>('[data-battle-inline-log] button')?.click()
        return
      }
      if (selected === 'inspect') {
        chooseMode('inspect')
        return
      }
      const executeArmedSelf = (actionId: string, nextMode: Mode) => {
        if (mode !== nextMode || currentActionId !== actionId) return false
        const descriptor = actionDescriptor(actionId)
        const intent = selectBattleSkillPreviewIntent(descriptor, selection)
        if (
          intent?.kind !== 'action' ||
          !(
            intent.target.kind === 'self' ||
            (intent.target.kind === 'unit' && intent.target.combatantId === localCombatantId)
          )
        )
          return false
        submitTargetGesture(intent, event.code)
        return true
      }
      if (
        routeBattleAbilityShortcut(
          selected,
          {
            techniques: runtime.techniques,
            special,
            commandsDisabled: planningDisabled || executionLock.current,
          },
          {
            openInfo: (selector) => {
              const trigger = document.querySelector<HTMLButtonElement>(selector)
              if (trigger) trigger.click()
              else if (selector === '[data-battle-reader-shortcut="supernatural"]')
                document.querySelector<HTMLElement>('[data-incarnation-slot]')?.focus()
            },
            activate: (actionId, category) => {
              const nextMode =
                category === 'defense' ? 'guard' : category === 'heal' ? 'recover' : 'attack'
              if (!executeArmedSelf(actionId, nextMode)) selectAction(actionId, category)
            },
          },
        )
      )
        return
      if (planningDisabled || executionLock.current) return
      if (selected === 'items') {
        if (!itemUnavailableReason) {
          clearPlanning()
          setItemsOpen(true)
        }
      } else if (selected === 'move') chooseMode('move')
      else if (selected === 'basicAttack') chooseMode('attack')
      else if (selected === 'guard') {
        const descriptor = actionDescriptor(supportActionId)
        const supportMode = descriptor.classification
          ? battleModifierActionMode(descriptor)
          : 'guard'
        if (!executeArmedSelf(supportActionId, supportMode)) chooseMode('guard')
      } else if (selected === 'recover') {
        if (!executeArmedSelf(effectiveHealActionId, 'recover')) chooseMode('recover')
      } else if (selected === 'endTurn') {
        if (mode === 'finish' && localPlacement)
          void commitValue({ kind: 'face', facing: localPlacement.facing })
        else chooseMode('finish')
      } else if (selected === 'confirm') commitSelected()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [
    actionDescriptor,
    chronicleDetailsOpen,
    desktopLayout,
    bindings,
    replaceModifierDraft,
    battle.snapshot,
    chooseMode,
    itemUnavailableReason,
    clearPlanning,
    commitSelected,
    commitValue,
    currentActionId,
    choosingActionMovement,
    flatMoveMode,
    effectiveHealActionId,
    supportActionId,
    executeIntent,
    submitTargetGesture,
    handleTile,
    localCombatantId,
    localPlacement,
    mode,
    pendingIntent,
    planningDisabled,
    previewCombatants,
    requestPreview,
    selectableSpecial,
    special,
    runtime.techniques,
    selectAction,
    selectedUnitId,
    selection,
    surrenderOpen,
  ])

  const activeSummonTurn =
    battle.snapshot.effectState?.summons?.some(
      (summon) => summon.combatantId === battleState.currentTurn?.combatantId,
    ) ?? false
  const aiTurnAvailable = runtime.kind === 'pve' || activeSummonTurn
  const recruitFailed = failedRecruitVersion === battle.battleVersion
  const runRecruitTurn = useCallback(async () => {
    if (
      !aiTurnAvailable ||
      recruitLock.current ||
      recruitPending ||
      localTurn ||
      battleState.lifecycle !== 'active' ||
      !battleState.currentTurn ||
      recruitAttemptedVersion.current === battle.battleVersion
    ) {
      return
    }

    recruitLock.current = true
    recruitAttemptedVersion.current = battle.battleVersion
    setRecruitPending(true)
    setFailedRecruitVersion(null)
    clearPlanning()
    setNotice(activeSummonTurn ? 'Summon is acting…' : 'Recruit is acting…')
    const failureNotice = activeSummonTurn
      ? 'The summon turn could not be resolved.'
      : 'The Recruit turn could not be resolved.'
    const before = battle

    try {
      const response = await fetch(`/api/battles/${battle.battleSessionId}/recruit-turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ expectedBattleVersion: battle.battleVersion }),
      })
      const body = (await response.json()) as { battle?: RecruitTurnView } & ApiErrorBody
      if (!response.ok || !body.battle) {
        await handleApiFailure(response, body, failureNotice)
        setFailedRecruitVersion(before.battleVersion)
        return
      }

      const nextBattle: BattleSessionView = {
        battleSessionId: body.battle.battleSessionId,
        battleVersion: body.battle.battleVersion,
        snapshot: body.battle.snapshot,
        replayed: false,
        invalidation: body.battle.invalidation,
      }
      if (nextBattle.battleVersion < battleRef.current.battleVersion) return
      battleRef.current = nextBattle
      setBattle(nextBattle)
      const recruitId = before.snapshot.tactical.battle.currentTurn?.combatantId ?? null
      setNotice(
        describeRecruitTurn(
          before,
          nextBattle,
          body.battle.decisions,
          recruitId,
          battleParticipantName(viewModel, recruitId),
          viewModel.participantByCombatant,
        ),
      )
    } catch (error) {
      setFailedRecruitVersion(before.battleVersion)
      setNotice(error instanceof Error ? error.message : failureNotice)
    } finally {
      setRecruitPending(false)
      recruitLock.current = false
    }
  }, [
    activeSummonTurn,
    aiTurnAvailable,
    battle,
    battleState.currentTurn,
    battleState.lifecycle,
    clearPlanning,
    handleApiFailure,
    localTurn,
    recruitPending,
    viewModel,
    setBattle,
  ])

  useEffect(() => {
    if (
      !aiTurnAvailable ||
      localTurn ||
      battleState.lifecycle !== 'active' ||
      !battleState.currentTurn ||
      recruitPending ||
      recruitFailed
    ) {
      return
    }

    const timer = window.setTimeout(() => void runRecruitTurn(), 0)
    return () => window.clearTimeout(timer)
  }, [
    battleState.currentTurn,
    battleState.lifecycle,
    localTurn,
    recruitFailed,
    recruitPending,
    runRecruitTurn,
    aiTurnAvailable,
  ])

  async function copyBattleKey() {
    if (!viewModel.battleKey) return
    try {
      await navigator.clipboard.writeText(viewModel.battleKey)
      setCopyNotice(true)
      window.setTimeout(() => setCopyNotice(false), 1500)
    } catch {
      setNotice('Battle Key copy is unavailable in this browser.')
    }
  }

  async function confirmPveSurrender() {
    if (runtime.kind !== 'pve' || surrenderPending) return
    setSurrenderPending(true)
    try {
      const response = await fetch(`/api/battles/${battle.battleSessionId}/surrender`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: crypto.randomUUID(),
          expectedBattleVersion: battle.battleVersion,
        }),
      })
      const body = (await response.json()) as { battle?: BattleSessionView } & ApiErrorBody
      if (!response.ok || !body.battle) {
        await handleApiFailure(response, body, 'The AI battle could not be surrendered.')
        return
      }
      battleRef.current = body.battle
      setBattle(body.battle)
      clearPlanning()
      setSurrenderOpen(false)
      setNotice('Battle surrendered.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'The AI battle could not be surrendered.')
    } finally {
      setSurrenderPending(false)
    }
  }

  function resultLabel(): string {
    if (livingTeams.size !== 1) return 'Battle Complete'
    return livingTeams.has(localTeamIndex) ? 'Victory' : 'Defeat'
  }

  const boardStyle = {
    '--battle-columns': tactical.width,
    '--battle-rows': tactical.height,
    gridTemplateColumns: `repeat(${tactical.width}, minmax(0, 1fr))`,
    gridTemplateRows: `repeat(${tactical.height}, minmax(0, 1fr))`,
    aspectRatio: `${tactical.width} / ${tactical.height}`,
  } as CSSProperties

  const inspectedAbility = inspectedAbilityId
    ? battleNoncastAbilityInspection(
        runtime,
        manualActionTargets,
        localCombatantId,
        inspectedAbilityId,
      )
    : null
  const contextTitle =
    (itemsOpen ? 'Choose Item' : undefined) ??
    inspectedAbility?.name ??
    (battleState.lifecycle !== 'active'
      ? resultLabel()
      : mode === 'inspect' && selectedParticipant && selectedCombatant && selectedPlacement
        ? selectedParticipant.name
        : !localTurn && battleState.lifecycle === 'active'
          ? `Waiting for ${activeName}`
          : mode === 'none'
            ? 'Your turn'
            : mode === 'finish'
              ? 'Choose final facing'
              : mode === 'recover' || mode === 'attack' || mode === 'guard'
                ? (actionDisplayName(meaningActionId) ??
                  (mode === 'recover' ? 'Recovery unavailable' : 'Selected action'))
                : mode === 'move'
                  ? flatMoveMode
                    ? (basicMove?.name ?? 'Move')
                    : `Move · up to ${maximumMoveDistance} tiles`
                  : 'Inspect')
  const characterInspection =
    (mode === 'move' && !flatMoveMode) || choosingActionMovement
      ? `Range: ${movementGuideRange} tiles · ${notice}`
      : mode === 'inspect' && selectedParticipant && selectedCombatant && selectedPlacement
        ? `Team ${selectedParticipant.teamIndex + 1} · HP ${selectedCombatant.hp}/${selectedCombatant.maxHp} · MP ${selectedCombatant.mp}/${selectedCombatant.maxMp} · Facing ${selectedPlacement.facing} ${facingGlyph(selectedPlacement.facing)}`
        : notice
  const inspectedTerrain =
    (mode === 'none' || mode === 'inspect') && inspectedTile
      ? tactical.tiles.find((tile) => positionsEqual(tile.position, inspectedTile))
      : null
  const inspectedOverlay = inspectedTerrain
    ? terrainOverlayAt(battle.snapshot, inspectedTerrain.position)
    : null
  const terrainInspection = inspectedTerrain
    ? describeTerrainLabel(
        `Tile ${inspectedTerrain.position.x + 1}, ${inspectedTerrain.position.y + 1}; ${inspectedTerrain.terrainId}; elevation ${inspectedTerrain.elevation}${inspectedOverlay ? `; ${terrainOverlayDescription(inspectedOverlay)}` : ''}${battleGroundAreaLabel(battle.snapshot.groundAreas, tactical.battle.round, inspectedTerrain.position)}`,
      )
    : null
  const submitting = executionPending || commitPending
  const contextDescription =
    mode === 'crown' && starlessCommand
      ? notice
      : terrainInspection
        ? `${terrainInspection.title} · ${terrainInspection.description}${selectedParticipant ? ` · ${characterInspection}` : ''}`
        : characterInspection
  const previewTargetPosition =
    pendingIntent?.kind === 'action' && pendingIntent.target.kind === 'tile'
      ? pendingIntent.target.position
      : null

  const terrainPreview = terrainKind ? presentBattleTerrainKey(battle.snapshot, terrainKind) : null

  return (
    <AirborneAttackElevationContext.Provider value={airborneAttackElevation}>
      <main
        aria-description={BATTLE_EFFECT_KEYBOARD_HELP}
        data-battle-concept="true"
        className={`${styles.shell} ${mobileStyles.shell}`}
        data-battle-mobile-stage="true"
        data-mobile-chronicle-open={chronicleOpen}
        data-battle-mobile-workspace={!desktopLayout ? mobileWorkspace : undefined}
        data-battle-terrain-view={terrainView || undefined}
        data-battle-chronicle-detail-open={(chronicleDetailsOpen && !desktopLayout) || undefined}
        data-unified-battle="true"
        data-battle-layout="refined"
        data-battle-action-mode={
          mode === 'guard' &&
          (selectedDefenseActionId === RECOVER_ID || selectedDefenseActionId === MP_RECOVER_ID)
            ? 'recover'
            : mode
        }
        data-battle-kind={runtime.kind}
        data-battle-mode={runtime.kind}
        data-battle-visual-contract="true"
        data-pvp-battle={runtime.kind === 'pvp' ? 'true' : undefined}
        data-local-turn={localTurn || undefined}
        data-battle-keyboard-focus-root="true"
        data-battle-execution-pending={submitting || undefined}
        tabIndex={-1}
        aria-busy={recruitPending || undefined}
      >
        <header className={styles.header} data-unified-battle-header="true">
          <div className={styles.objective}>
            <strong>{viewModel.objective}</strong>
          </div>

          <div
            className={styles.economy}
            data-active={localTurn || undefined}
            data-unified-battle-economy="true"
          >
            {!desktopLayout ? (
              <Image
                {...brandMark}
                className={styles.battleCrest}
                alt="Aurevane"
                unoptimized
                data-battle-brand-crest="true"
              />
            ) : null}
            <div className={styles.economyCopy}>
              <span data-battle-turn-clock-slot="true" />
              <span>Action Economy</span>
              <strong>{actionEconomy} AP</strong>
              {incarnation?.debt ? (
                <small>
                  {incarnation.debt.active
                    ? 'AP Debt'
                    : `Next turn · ${incarnation.debt.allowance} AP`}
                </small>
              ) : null}
              {localTurn && proposedCost > 0 ? (
                <small data-battle-proposed-ap="true" title={`${proposedCost} AP proposed spend`}>
                  − {proposedCost}
                  <span data-battle-proposal-word="true"> proposed</span>
                </small>
              ) : (
                <small aria-hidden="true" />
              )}
            </div>
            <div
              className={styles.economyTrack}
              role="progressbar"
              aria-label="Action Economy remaining"
              aria-valuemin={0}
              aria-valuemax={economyCapacity}
              aria-valuenow={actionEconomy}
            >
              <span
                style={{ width: `${(Math.min(100, actionEconomy) / economyCapacity) * 100}%` }}
              />
              {actionEconomy > 100 ? (
                <span
                  aria-label="Additional AP"
                  style={{
                    position: 'absolute',
                    left: `${(100 / economyCapacity) * 100}%`,
                    top: 0,
                    width: `${((actionEconomy - 100) / economyCapacity) * 100}%`,
                    background: '#6ee7fa',
                  }}
                />
              ) : null}
              {localTurn && proposedCost > 0 ? (
                <i
                  style={{
                    left: `${(Math.max(0, actionEconomy - proposedCost) / economyCapacity) * 100}%`,
                    width: `${(Math.min(actionEconomy, proposedCost) / economyCapacity) * 100}%`,
                  }}
                />
              ) : null}
            </div>
          </div>

          <div data-battle-header-utilities="true">
            {guidedSupportPractice ? (
              <button
                type="button"
                className={bridgeStyles.guidedPractice}
                aria-label={`Practice ${basicPracticeSupport?.name ?? practiceSupportLabel}, ${battleBasicCostLabel(basicPracticeSupport, '30 AP', basicBehaviorId(practiceSupportId))}`}
                title={`Practice ${practiceSupportLabel} for this lesson. Your saved Support Action stays in slot 3.`}
                disabled={
                  planningDisabled ||
                  (basicPracticeSupport === undefined
                    ? actionEconomy < 30
                    : !canAffordBattleBasicAction(
                        basicPracticeSupport,
                        {
                          ap: actionEconomy,
                          mp: localCombatant?.mp ?? 0,
                          hp: localCombatant?.hp ?? 0,
                        },
                        basicBehaviorId(practiceSupportId),
                      )) ||
                  (cooldowns[practiceSupportId] ?? 0) > 0
                }
                onKeyDown={(event) => {
                  if (event.repeat && (event.key === 'Enter' || event.key === ' '))
                    event.preventDefault()
                }}
                onClick={() => {
                  if (executionLock.current || commitLock.current || planningDisabled) return
                  if (
                    (mode === 'guard' || mode === 'recover') &&
                    currentActionId === practiceSupportId
                  ) {
                    const intent = selectBattleSkillPreviewIntent(
                      actionDescriptor(practiceSupportId),
                      selection,
                    )
                    if (intent) void executeIntent(intent)
                    return
                  }
                  setSelectedDefenseActionId(practiceSupportId)
                  armAction('guard', practiceSupportId)
                }}
              >
                <span>Practice {basicPracticeSupport?.name ?? practiceSupportLabel}</span>
              </button>
            ) : null}
            <BattleInfoPopover
              label="Victory Conditions"
              consumeOutsideClick
              trigger={
                <>
                  <span>Victory Conditions</span>
                  <b>{objectiveComplete ? '1/1' : '0/1'}</b>
                </>
              }
            >
              <h2>{viewModel.objective}.</h2>
              <p>
                You win when your side is the only side with at least one combatant still able to
                fight.
              </p>
            </BattleInfoPopover>
          </div>
        </header>

        <section className={styles.roster} aria-label="Battle roster">
          {Array.from({ length: viewModel.teamCount }, (_, teamIndex) => {
            const members = viewModel.participants.filter(
              (participant) => participant.teamIndex === teamIndex,
            )
            return (
              <div
                className={styles.teamRoster}
                key={teamIndex}
                data-local={teamIndex === localTeamIndex || undefined}
              >
                <div className={styles.teamHeading}>
                  <span>Team {teamIndex + 1}</span>
                  <strong>{teamLabel(teamIndex, viewModel.teamCount)}</strong>
                </div>
                <div className={styles.teamMembers}>
                  {members.map((participant) => {
                    const combatant = battleState.combatants.find(
                      (candidate) => candidate.id === participant.combatantId,
                    )
                    const active = battleState.currentTurn?.combatantId === participant.combatantId
                    return (
                      <article
                        key={participant.combatantId}
                        className={styles.rosterCard}
                        data-active={active || undefined}
                        data-defeated={combatant?.hp === 0 || undefined}
                      >
                        {participant.profileImageUrl && !participant.portraitAssetId ? (
                          <BattleSummonPortrait
                            src={participant.profileImageUrl}
                            name={participant.name}
                            fallbackClassName={`${styles.rosterPortrait} ${bridgeStyles.portraitFallback}`}
                            className={styles.rosterPortrait}
                          />
                        ) : participant.portraitAssetId ? (
                          <CharacterPortraitImage
                            imageUrl={participant.profileImageUrl}
                            fallbackAssetId={participant.portraitAssetId}
                            className={styles.rosterPortrait}
                            sizes="56px"
                            alt=""
                          />
                        ) : (
                          <span
                            className={`${styles.rosterPortrait} ${bridgeStyles.portraitFallback}`}
                            aria-hidden="true"
                          >
                            {participant.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        <div className={styles.rosterIdentity}>
                          <strong>{participant.name}</strong>
                          <small>
                            {participant.level ? `Lv ${participant.level}` : 'Combatant'}
                            {participant.local ? ' · You' : ''}
                          </small>
                          <div className={styles.miniMeters}>
                            <span>
                              <i
                                style={{
                                  width: `${meterPercent(combatant?.hp ?? 0, combatant?.maxHp ?? 1)}%`,
                                }}
                              />
                            </span>
                            <span>
                              <i
                                style={{
                                  width: `${meterPercent(combatant?.mp ?? 0, combatant?.maxMp ?? 1)}%`,
                                }}
                              />
                            </span>
                          </div>
                        </div>
                        {active ? <b>ACTIVE</b> : null}
                      </article>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </section>

        <section className={styles.content} data-unified-battle-content="true">
          <div
            className={styles.notice}
            data-local-turn={localTurn || undefined}
            data-battle-notice="true"
          >
            <strong>
              {localTurn
                ? 'Your turn'
                : battleState.lifecycle === 'active'
                  ? `Waiting for ${activeName}`
                  : resultLabel()}
            </strong>
            <span>{submitting ? 'Resolving action…' : notice}</span>
          </div>

          <aside data-battle-side="local">
            <BattleCombatantCard
              participant={localRailParticipant}
              battle={battle}
              teamCount={viewModel.teamCount}
              role="local"
              proposedCosts={proposedCosts}
            />
            {localParticipant && enemyParticipant ? <BattleVersusEmblem /> : null}
            <BattleCombatantCard
              participant={enemyParticipant}
              battle={battle}
              teamCount={viewModel.teamCount}
              role="selected"
            />
          </aside>

          <section
            id="battlefield"
            data-battlefield-scenery={scenery}
            data-battlefield-weather={initialBattle.snapshot.battlefieldWeather}
            style={sceneryStyle}
            onClickCapture={(event) => {
              if (!mobileReading) return
              event.preventDefault()
              event.stopPropagation()
            }}
            onPointerLeave={() => {
              if (
                (targetSpec?.geometryVersion === 2 || targetSpec?.geometryVersion === 3) &&
                targetSpec.shape.kind === 'line'
              )
                setTargetAim({ aimSource: 'implicit' })
            }}
            className={styles.battlefield}
            aria-label={
              runtime.kind === 'pvp' ? 'PvP tactical battlefield' : 'Tactical battlefield'
            }
            data-unified-battlefield="true"
          >
            <div className={styles.boardViewport} data-battlefield-backdrop="true">
              <div
                className={styles.board}
                style={boardStyle}
                data-board-auto-fit={`${tactical.width}x${tactical.height}`}
              >
                {tactical.tiles.map((tile) => {
                  const key = positionKey(tile.position)
                  const placement = placementByTile.get(key)
                  const participant = placement
                    ? viewModel.participantByCombatant.get(placement.combatantId)
                    : null
                  const tokenAnchor =
                    !placement || positionsEqual(placement.position, tile.position)
                  const combatant = placement
                    ? battleState.combatants.find(
                        (candidate) => candidate.id === placement.combatantId,
                      )
                    : null
                  const pathIndex = path.findIndex((point) => positionsEqual(point, tile.position))
                  const reachable =
                    (choosingActionMovement
                      ? actionMovementPaths.has(key)
                      : mode === 'move' && !flatMoveMode && reachablePaths.has(key)) &&
                    pathIndex < 0
                  const inAttackRange = Boolean(
                    placement && basicAttackTargets.has(placement.combatantId),
                  )
                  const legalEnemy = Boolean(
                    inAttackRange &&
                    participant &&
                    participant.teamIndex !== localTeamIndex &&
                    combatant &&
                    combatant.hp > 0,
                  )
                  const selfTarget =
                    (mode === 'guard' || mode === 'recover') &&
                    placement?.combatantId === localCombatantId
                  const groundTarget =
                    currentDescriptor.groundIntentCapable ||
                    currentDescriptor.targetKind === 'ground-tile' ||
                    currentDescriptor.targetKind === 'empty-tile' ||
                    targetSpec?.categories?.includes('ground')
                  const skillTarget =
                    groundTarget ||
                    (placement &&
                      (targetSpec?.geometryVersion === 3 ||
                        currentDescriptor.targetKind !== 'self' ||
                        placement.combatantId === localCombatantId))
                      ? selectBattleSkillPreviewIntent(currentDescriptor, {
                          actorId: localCombatantId,
                          selectedCombatantId: placement?.combatantId ?? null,
                          selectedTile: tile.position,
                          combatants: previewCombatants,
                        })
                      : null
                  // Potential range remains visible even when only an occupied unit can be selected.
                  const inFootprint = potentialPath.has(key)
                  const targetRelation = !inFootprint
                    ? undefined
                    : activeTechnique
                      ? skillTarget || (hasAllTargetEffects && !!combatant && combatant.hp > 0)
                        ? groundTarget
                          ? 'ground'
                          : participant?.teamIndex === localTeamIndex
                            ? 'friendly'
                            : 'enemy'
                        : undefined
                      : selfTarget
                        ? 'friendly'
                        : inAttackRange
                          ? legalEnemy
                            ? 'enemy'
                            : 'illegal'
                          : undefined
                  const selected =
                    ((mode === 'inspect' || mode === 'crown') &&
                      selectedUnitId === placement?.combatantId) ||
                    battleTargetDraftIncludesTile(
                      draftTargets,
                      localCombatantId,
                      combatant && combatant.hp > 0 ? (placement?.combatantId ?? null) : null,
                      tile.position,
                    )
                  const terrain = battleTerrainSurface(tile.terrainId)
                  const overlay = terrainOverlayAt(battle.snapshot, tile.position)
                  const horizons = battle.snapshot.horizons ?? []
                  const eastHorizon = horizons.findLast(
                    (line) => line.axis === 'vertical' && line.coordinate === tile.position.x,
                  )
                  const southHorizon = horizons.findLast(
                    (line) => line.axis === 'horizontal' && line.coordinate === tile.position.y,
                  )
                  const sword = battle.snapshot.sovereignSwords?.objectives.find((entry) =>
                    positionsEqual(entry.position, tile.position),
                  )
                  const swordOwner = sword?.claimantId
                    ? viewModel.participantByCombatant.get(sword.claimantId)
                    : null
                  const judgement = placement
                    ? battle.snapshot.invokedStatuses?.find(
                        (entry) => entry.combatantId === placement.combatantId,
                      )?.judgement
                    : 0

                  return (
                    <button
                      type="button"
                      key={key}
                      className={styles.tile}
                      data-battle-tile={key}
                      data-ground-path={(groundTarget && inFootprint) || undefined}
                      data-attack-path={
                        (!groundTarget && damagingSelection && inFootprint) || undefined
                      }
                      data-buff-path={
                        (!groundTarget && !damagingSelection && !healingSelection && inFootprint) ||
                        undefined
                      }
                      data-self-target={
                        (!groundTarget &&
                          inFootprint &&
                          targetRelation === 'friendly' &&
                          placement?.combatantId === localCombatantId) ||
                        undefined
                      }
                      data-heal-target={
                        (!groundTarget && inFootprint && healingSelection && !damagingSelection) ||
                        undefined
                      }
                      data-terrain={terrain}
                      data-terrain-overlay={overlay?.kind}
                      data-horizon-column={
                        eastHorizon && (eastHorizon.inverted ? 'inverted' : 'unending')
                      }
                      data-horizon-row={
                        southHorizon && (southHorizon.inverted ? 'inverted' : 'unending')
                      }
                      data-titan-anchor={(placement?.footprint === 2 && tokenAnchor) || undefined}
                      data-titan-footprint={placement?.footprint === 2 || undefined}
                      data-elevation={tile.elevation > 0 || undefined}
                      data-terrace-height={tile.elevation > 0 ? tile.elevation : undefined}
                      data-reachable={reachable || undefined}
                      data-path={pathIndex >= 0 || undefined}
                      data-path-index={pathIndex >= 0 ? pathIndex : undefined}
                      data-target={targetRelation}
                      data-selected={selected || undefined}
                      data-preview-tile={
                        (pendingIntent?.kind === 'action' &&
                          pendingIntent.target.kind === 'tile' &&
                          positionsEqual(pendingIntent.target.position, tile.position)) ||
                        undefined
                      }
                      data-affected={
                        (selectedActionPreview?.legal &&
                          placement &&
                          selectedActionPreview.affectedCombatantIds.includes(
                            placement.combatantId,
                          )) ||
                        undefined
                      }
                      onClick={() => handleTile(tile.position)}
                      onPointerEnter={(event) => {
                        if (
                          event.pointerType === 'touch' ||
                          planningDisabled ||
                          executionLock.current ||
                          (targetSpec?.geometryVersion !== 2 &&
                            targetSpec?.geometryVersion !== 3) ||
                          targetSpec.shape.kind !== 'line' ||
                          (!['attack', 'guard', 'recover'].includes(mode) && !flatMoveMode)
                        )
                          return
                        const intent = selectBattleSkillPreviewIntent(
                          actionDescriptor(currentActionId),
                          {
                            ...selection,
                            selectedTile: tile.position,
                            selectedCombatantId: null,
                          },
                        )
                        if (intent?.target.kind === 'direction') {
                          setTargetAim({ aimSource: 'player', selection: intent.target })
                          void requestPreview(intent)
                        } else setTargetAim({ aimSource: 'implicit' })
                      }}
                      aria-label={`Tile ${tile.position.x + 1}, ${tile.position.y + 1}; ${tile.terrainId}; elevation ${tile.elevation}${participant ? `; occupied by ${participant.name}` : ''}${overlay ? `; ${terrainOverlayDescription(overlay)}` : ''}${battleGroundAreaLabel(battle.snapshot.groundAreas, tactical.battle.round, tile.position)}`}
                    >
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
                      {tile.elevation > 0 ? <span className={styles.elevation}>▲</span> : null}
                      {sword ? (
                        <i
                          className={styles.sovereignSword}
                          title={
                            swordOwner
                              ? `Sword held by ${swordOwner.name}`
                              : 'Unclaimed Sovereign Sword'
                          }
                          style={{
                            color: swordOwner
                              ? pvpParticipantAccent(
                                  swordOwner.teamIndex,
                                  swordOwner.seatIndex,
                                  viewModel.teamCount,
                                )
                              : '#f7dca1',
                          }}
                        >
                          ⚔
                        </i>
                      ) : null}
                      {participant && placement && tokenAnchor && combatant && combatant.hp > 0 ? (
                        <BattleFacingIndicator
                          facing={placement.facing}
                          accent={pvpParticipantAccent(
                            participant.teamIndex,
                            participant.seatIndex,
                            viewModel.teamCount,
                          )}
                        />
                      ) : null}
                      {participant && placement && tokenAnchor ? (
                        <BattlefieldWalkingToken
                          className={styles.unit}
                          style={
                            {
                              '--battle-combatant-accent': pvpParticipantAccent(
                                participant.teamIndex,
                                participant.seatIndex,
                                viewModel.teamCount,
                              ),
                            } as CSSProperties
                          }
                          data-team={participant.teamIndex}
                          data-active={
                            battleState.currentTurn?.combatantId === participant.combatantId ||
                            undefined
                          }
                          data-defeated={combatant?.hp === 0 || undefined}
                          walk={battlefieldWalks.get(placement.combatantId)}
                          appearance={{
                            imageUrl:
                              participant.battlefieldImageUrl ?? participant.profileImageUrl,
                            motionAtlasUrl: participant.battlefieldMotionAtlasUrl,
                            portraitAssetId: participant.portraitAssetId,
                            facing: placement.facing,
                            defeated: combatant?.hp === 0,
                            cue: appearanceCues.cues?.get(placement.combatantId),
                            name: participant.name,
                            className: styles.unitPortrait,
                            fallbackClassName: `${bridgeStyles.portraitFallback} ${bridgeStyles.unitPortraitFallback}`,
                          }}
                        >
                          <strong>{participant.name}</strong>
                          {judgement ? (
                            <small className={styles.judgement}>{judgement} Judgement</small>
                          ) : null}
                        </BattlefieldWalkingToken>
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
            <div data-battle-mobile-chat-host="true" />
            <section
              data-battle-preview-strip="true"
              data-battle-item-picker-open={itemsOpen || undefined}
              data-battle-preview-inspect={
                (!desktopLayout &&
                  (mode === 'inspect' || mode === 'crown') &&
                  !terrainView &&
                  !itemsOpen) ||
                undefined
              }
              aria-label="Target forecast"
              data-battle-turn-state={
                battleState.lifecycle !== 'active' ? 'complete' : localTurn ? 'yours' : 'waiting'
              }
            >
              <BattlePreviewInfoMenu
                actionKey={`${terrainView || mobileReading ? 'none' : inspectedAbility ? 'passive' : mode}:${inspectedAbility?.id ?? (mode === 'attack' || mode === 'guard' || mode === 'recover' ? meaningActionId : '')}:${infoSelectionVersion}`}
              />
              <strong data-battle-instruction-title="true">
                {terrainView
                  ? (terrainPreview?.name ?? 'Terrain')
                  : mode === 'crown'
                    ? starlessCommand?.name
                    : contextTitle}
              </strong>
              {submitting && !terrainView ? (
                <p data-battle-instruction-description="true" role="status">
                  Resolving action…
                </p>
              ) : terrainView ? (
                <p data-battle-terrain-description="true">
                  {terrainPreview
                    ? `${terrainPreview.active ? 'Active' : 'Inactive'} · ${terrainPreview.description}`
                    : 'Choose a terrain below to read its effects.'}
                </p>
              ) : itemsOpen ? (
                <BattleItemPicker
                  items={handItems}
                  disabled={planningDisabled}
                  onSelect={(item) => {
                    rememberSelectedItem(item.actionId)
                    selectAction(
                      item.actionId,
                      item.behaviors[0]?.classification === 'attack'
                        ? 'attack'
                        : item.behaviors[0]?.classification === 'recovery'
                          ? 'heal'
                          : 'defense',
                    )
                  }}
                />
              ) : mode === 'none' && starlessReading ? (
                <details>
                  <summary>Inspected loadout</summary>
                  <p>Techniques · {starlessReading.techniques.join(', ') || 'None equipped'}</p>
                  <p>Items · {starlessReading.items.join(', ') || 'None equipped'}</p>
                  <p>Appraisal · {starlessReading.appraisalBasisPoints / 100}%</p>
                </details>
              ) : inspectedAbility ? (
                <p data-battle-instruction-description="true">{inspectedAbility.caption}</p>
              ) : !desktopLayout && (mode === 'inspect' || mode === 'crown') ? (
                <p className={mobileStyles.inspectPreview}>{contextDescription}</p>
              ) : mode === 'finish' ? (
                <div className={styles.previewFacing} role="group" aria-label="Choose final facing">
                  <span>Choose facing</span>
                  {(['north', 'south', 'west', 'east'] as const).map((facing) => (
                    <button
                      type="button"
                      key={facing}
                      aria-label={`Face ${facing}`}
                      data-battle-facing-choice
                      disabled={
                        planningDisabled ||
                        ((battle.snapshot.elementalDamagePolicyVersion === 1 ||
                          battle.snapshot.elementalDamagePolicyVersion === 2) &&
                          !!localCombatantId &&
                          hasGameplayTag(
                            battle.snapshot,
                            localCombatantId,
                            'Frozen',
                            PV1F_COMBAT_CONTENT,
                          ) &&
                          facing !== localPlacement?.facing)
                      }
                      onClick={() => void commitValue({ kind: 'face', facing })}
                    >
                      {facingGlyph(facing)}
                    </button>
                  ))}
                </div>
              ) : (
                <BattleActionPreview
                  aimSource={targetAim.aimSource}
                  preview={
                    preview?.battleVersion === battle.battleVersion &&
                    (preview.preview.kind !== 'action' || selectedActionPreview)
                      ? preview.preview
                      : null
                  }
                  pending={previewPending}
                  rangePreviews={rangePreviews}
                  rangePreviewsPending={rangePreviewsPending}
                  rangePreviewActionId={rangePreviewActionId}
                  skill={activeTechnique}
                  targetTile={
                    previewTargetPosition
                      ? tactical.tiles.find((tile) =>
                          positionsEqual(tile.position, previewTargetPosition),
                        )
                      : undefined
                  }
                  targetOverlay={
                    previewTargetPosition
                      ? terrainOverlayAt(battle.snapshot, previewTargetPosition)?.kind
                      : undefined
                  }
                  participants={Array.from(viewModel.participantByCombatant.values())}
                  notice={contextDescription}
                />
              )}
            </section>
            <div data-battle-command-dock="true">
              <div ref={setChronicleDetailsHost} data-battle-cockpit-history="true" />
              {terrainView ? (
                <div
                  className={mobileStyles.terrainWorkspace}
                  aria-label="Battle terrain information"
                >
                  <BattleMapKey
                    snapshot={battle.snapshot}
                    compact
                    onSelect={(terrain) => setTerrainKind(terrain.kind)}
                    selectedKind={terrainKind ?? undefined}
                  />
                </div>
              ) : null}
              <section
                className={styles.commandDeck}
                aria-label="Command Deck"
                data-unified-command-deck="true"
                style={{
                  ...COCKPIT_ORNAMENT_STYLE,
                  visibility: terrainView || mobileReading ? 'hidden' : undefined,
                }}
                aria-hidden={terrainView || mobileReading || undefined}
                inert={terrainView || mobileReading}
              >
                <div className={styles.commands} data-battle-command-group="true">
                  <BattleSkillCommand
                    characterStats={characterStats}
                    slot="inspect"
                    hotkey={formatCombatKeybind(bindings.inspect)}
                    label={starlessCommand?.name ?? 'Inspect'}
                    cost={starlessCommand ? `${starlessCommand.cost} AP` : 'Free'}
                    artworkSrc={starlessCommand?.artwork ?? BATTLE_COMMAND_ARTWORK.inspect}
                    active={mode === 'inspect' || mode === 'crown'}
                    disabled={Boolean(
                      starlessCommand && (planningDisabled || actionEconomy < starlessCommand.cost),
                    )}
                    onActivate={() => chooseMode('inspect')}
                  />
                  <BattleSkillCommand
                    characterStats={characterStats}
                    slot="items"
                    hotkey={formatCombatKeybind(bindings.items)}
                    label="Item"
                    cost={itemUnavailableReason ? 'Unavailable' : 'Choose Item'}
                    artworkSrc={selectedItem?.artworkSrc ?? BATTLE_MISSING_ARTWORK}
                    basicAction={selectedItem}
                    itemAction={selectedItem}
                    active={
                      itemsOpen ||
                      handItems.some((item) => item.actionId === currentActionId && mode !== 'none')
                    }
                    disabled={planningDisabled || itemUnavailableReason !== null}
                    unavailableReason={itemUnavailableReason}
                    onActivate={() => {
                      clearPlanning()
                      setItemsOpen(true)
                    }}
                  />
                  <BattleSkillCommand
                    characterStats={characterStats}
                    slot="move"
                    hotkey={formatCombatKeybind(bindings.move)}
                    label={basicMove?.name ?? 'Move'}
                    cost={battleBasicCostLabel(
                      basicMove,
                      `${MOVE_COST_PER_TERRAIN_POINT} AP`,
                      basicBehaviorId('basic.move'),
                    )}
                    basicAction={basicMove}
                    behaviorId={basicBehaviorId('basic.move')}
                    primeAvailable={canPrimeAction('basic.move')}
                    controlledAvailability={controlledAvailabilityForAction('basic.move')}
                    controlledReady={controlledReadyActionId === 'basic.move'}
                    cooldownTurns={cooldowns['basic.move'] ?? 0}
                    artworkSrc={
                      basicMove?.iconKey
                        ? battleSkillArtwork('basic.move', basicMove.iconKey)
                        : BATTLE_COMMAND_ARTWORK.move
                    }
                    active={mode === 'move'}
                    disabled={
                      planningDisabled ||
                      actionAttackBlocked('basic.move', basicBehaviorId('basic.move')) ||
                      (!canPrimeAction('basic.move') &&
                        !controlledAvailabilityForAction('basic.move').chooseAction &&
                        ((reachablePaths.size === 0 &&
                          !basicMove?.behaviors.some((behavior) => behavior.move?.conditional)) ||
                          !canAffordBattleBasicAction(
                            basicMove,
                            {
                              ap: actionEconomy,
                              mp: localCombatant?.mp ?? 0,
                              hp: localCombatant?.hp ?? 0,
                            },
                            basicBehaviorId('basic.move'),
                          )))
                    }
                    onActivate={() => chooseMode('move')}
                  />
                  <BattleSkillCommand
                    characterStats={characterStats}
                    slot="attack"
                    hotkey={formatCombatKeybind(bindings.basicAttack)}
                    label={attackLabel}
                    cost={battleBasicCostLabel(
                      basicAttack,
                      `${ATTACK_COST} AP`,
                      basicBehaviorId(BASIC_ATTACK_ID),
                    )}
                    basicAction={basicAttack}
                    behaviorId={basicBehaviorId(BASIC_ATTACK_ID)}
                    primeAvailable={canPrimeAction(BASIC_ATTACK_ID)}
                    controlledAvailability={controlledAvailabilityForAction(BASIC_ATTACK_ID)}
                    controlledReady={controlledReadyActionId === BASIC_ATTACK_ID}
                    cooldownTurns={cooldowns[BASIC_ATTACK_ID] ?? 0}
                    artworkSrc={battleSkillArtwork(BASIC_ATTACK_ID, basicAttack?.iconKey)}
                    active={mode === 'attack' && selectedAttackActionId === BASIC_ATTACK_ID}
                    disabled={
                      planningDisabled ||
                      actionAttackBlocked(BASIC_ATTACK_ID, basicBehaviorId(BASIC_ATTACK_ID)) ||
                      (!canPrimeAction(BASIC_ATTACK_ID) &&
                        !controlledAvailabilityForAction(BASIC_ATTACK_ID).chooseAction &&
                        (basicAttack === undefined
                          ? actionEconomy < ATTACK_COST
                          : !canAffordBattleBasicAction(
                              basicAttack,
                              {
                                ap: actionEconomy,
                                mp: localCombatant?.mp ?? 0,
                                hp: localCombatant?.hp ?? 0,
                              },
                              basicBehaviorId(BASIC_ATTACK_ID),
                            )))
                    }
                    onActivate={() => chooseMode('attack')}
                  />
                  <BattleSkillCommand
                    characterStats={characterStats}
                    slot="guard"
                    hotkey={formatCombatKeybind(bindings.guard)}
                    label={supportLabel}
                    cost={battleBasicCostLabel(
                      basicSupport,
                      `${supportCost} AP`,
                      basicBehaviorId(supportActionId),
                    )}
                    basicAction={basicSupport}
                    behaviorId={basicBehaviorId(supportActionId)}
                    primeAvailable={canPrimeAction(supportActionId)}
                    controlledAvailability={controlledAvailabilityForAction(supportActionId)}
                    controlledReady={controlledReadyActionId === supportActionId}
                    artworkSrc={battleSkillArtwork(supportActionId, basicSupport?.iconKey)}
                    active={
                      (mode === 'attack' || mode === 'guard' || mode === 'recover') &&
                      currentActionId === supportActionId
                    }
                    disabled={
                      planningDisabled ||
                      actionAttackBlocked(supportActionId, basicBehaviorId(supportActionId)) ||
                      (!canPrimeAction(supportActionId) &&
                        !controlledAvailabilityForAction(supportActionId).chooseAction &&
                        (basicSupport === undefined
                          ? actionEconomy < supportCost
                          : !canAffordBattleBasicAction(
                              basicSupport,
                              {
                                ap: actionEconomy,
                                mp: localCombatant?.mp ?? 0,
                                hp: localCombatant?.hp ?? 0,
                              },
                              basicBehaviorId(supportActionId),
                            )))
                    }
                    cooldownTurns={cooldowns[supportActionId] ?? 0}
                    onActivate={() => chooseMode('guard')}
                  />
                  <BattleSkillCommand
                    characterStats={characterStats}
                    slot="finish"
                    hotkey={formatCombatKeybind(bindings.endTurn)}
                    label="End Turn"
                    cost="Choose facing"
                    artworkSrc={BATTLE_COMMAND_ARTWORK.finish}
                    active={mode === 'finish'}
                    disabled={planningDisabled}
                    onActivate={() => {
                      if (mode === 'finish' && localPlacement)
                        void commitValue({ kind: 'face', facing: localPlacement.facing })
                      else chooseMode('finish')
                    }}
                  />
                </div>
                {incarnation ? (
                  <div
                    className={styles.incarnationDock}
                    data-soul-state={incarnation.soulState}
                    data-incarnation-slot="true"
                    role="group"
                    aria-label="Incarnation commands"
                    tabIndex={-1}
                  >
                    {incarnation.artwork ? (
                      <Image src={incarnation.artwork} width={48} height={48} alt="" />
                    ) : null}
                    <span>
                      <strong>{incarnation.label}</strong>
                      <small>
                        {incarnation.name} · {incarnation.activated ? 'Committed' : 'Dormant'}
                      </small>
                    </span>
                    {incarnation.scriptActive ? (
                      (incarnation.generated?.behaviors.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          disabled={
                            planningDisabled ||
                            entry.costs.some(
                              ({ resource, amount }) =>
                                amount >
                                (resource === 'ap'
                                  ? actionEconomy
                                  : resource === 'mp'
                                    ? (localCombatant?.mp ?? 0)
                                    : (localCombatant?.hp ?? 0) - 1),
                            )
                          }
                          onClick={() => {
                            const granted = incarnation.generated!
                            const aim = {
                              actionId: granted.id,
                              behaviorId: entry.id,
                              battleVersion: battle.battleVersion,
                              targeting: entry.targeting,
                            }
                            clearPlanning()
                            const shape = entry.targeting.shape.kind
                            if (
                              shape === 'all' ||
                              (shape === 'circle' && entry.targeting.geometryVersion)
                            ) {
                              void executeIntent({
                                kind: 'action',
                                actionId: aim.actionId,
                                behaviorId: aim.behaviorId,
                                target: { kind: 'activate' },
                              })
                            } else if (entry.targeting.kind === 'self' && shape !== 'line') {
                              void executeIntent({
                                kind: 'action',
                                actionId: aim.actionId,
                                behaviorId: aim.behaviorId,
                                target: { kind: 'self' },
                              })
                            } else {
                              setIncarnationAim(aim)
                              setNotice('Choose a target for the generated Skill.')
                            }
                          }}
                        >
                          {incarnation.generated!.id.split('.').at(-1)!.replace(/[-_]/g, ' ')}
                          {incarnation.generated!.behaviors.length > 1 ? ` · ${entry.id}` : ''}
                        </button>
                      )) ?? <small>No eligible Skill this turn.</small>)
                    ) : (
                      <button
                        type="button"
                        title={incarnation.reason ?? undefined}
                        disabled={
                          planningDisabled ||
                          !!incarnation.reason ||
                          incarnation.costs.some(
                            ({ resource, amount }) =>
                              amount >
                              (resource === 'ap'
                                ? actionEconomy
                                : resource === 'hp'
                                  ? (localCombatant?.hp ?? 0) - 1
                                  : (localCombatant?.mp ?? 0)),
                          )
                        }
                        onClick={() => {
                          clearPlanning()
                          if (incarnation.target !== 'self') {
                            setIncarnationAim({
                              actionId: incarnation.actionId,
                              behaviorId: incarnation.behaviorId,
                              battleVersion: battle.battleVersion,
                            })
                            setNotice(`Choose an enemy for ${incarnation.name}.`)
                          } else
                            void executeIntent({
                              kind: 'action',
                              actionId: incarnation.actionId,
                              behaviorId: incarnation.behaviorId,
                              target: { kind: 'self' },
                            })
                        }}
                      >
                        {incarnation.actionId
                          ? `Use · ${incarnation.costs.find((row) => row.resource === 'ap')?.amount ?? 0} AP`
                          : 'Activate'}
                        {incarnation.verticalBehaviorId ? ' · Horizontal' : ''}
                      </button>
                    )}
                    {incarnation.verticalBehaviorId ? (
                      <button
                        type="button"
                        disabled={
                          planningDisabled ||
                          !!incarnation.reason ||
                          actionEconomy <
                            (incarnation.costs.find((row) => row.resource === 'ap')?.amount ?? 0)
                        }
                        onClick={() => {
                          clearPlanning()
                          void executeIntent({
                            kind: 'action',
                            actionId: incarnation.actionId,
                            behaviorId: incarnation.verticalBehaviorId!,
                            target: { kind: 'self' },
                          })
                        }}
                      >
                        Use · {incarnation.costs.find((row) => row.resource === 'ap')?.amount ?? 0}{' '}
                        AP · Vertical
                      </button>
                    ) : null}
                    {incarnation.canReverse ? (
                      <button
                        type="button"
                        disabled={planningDisabled || actionEconomy < 10}
                        onClick={() => {
                          clearPlanning()
                          void executeIntent({
                            kind: 'action',
                            actionId: incarnation.actionId,
                            behaviorId: 'soul-reversal',
                            target: { kind: 'self' },
                          })
                        }}
                      >
                        Soul Reversal · 10 AP
                      </button>
                    ) : null}
                    {incarnation.reason ? <small role="status">{incarnation.reason}</small> : null}
                    {invokedEffects?.chambers ? (
                      <small>
                        {(['hp', 'mp'] as const)
                          .flatMap((resource) => {
                            const info = invokedEffects.chambers?.[resource]
                            return info
                              ? [
                                  `${resource.toUpperCase()} · ${info.chambers} chambers · ${info.ceiling} ceiling`,
                                ]
                              : []
                          })
                          .join(' / ')}
                      </small>
                    ) : null}
                  </div>
                ) : null}
                {battle.snapshot.sovereignSwords?.claim ? (
                  <button
                    type="button"
                    disabled={planningDisabled || !battle.snapshot.sovereignSwords.claim.affordable}
                    onClick={() =>
                      void executeIntent({
                        kind: 'action',
                        actionId: INVOKED_CLAIM_ACTION,
                        target: { kind: 'self' },
                      })
                    }
                  >
                    Claim Sword · {battle.snapshot.sovereignSwords.claim.cost} AP
                  </button>
                ) : null}
                <BattleSelectedSkills
                  hasIncarnation={Boolean(incarnation)}
                  runtime={runtime}
                  activeId={inspectedAbility?.id ?? activeTechnique?.id}
                  disabled={planningDisabled}
                  actionEconomy={actionEconomy}
                  actorId={localCombatantId}
                  manualActionTargets={manualActionTargets}
                  resources={{ mp: localCombatant?.mp ?? 0, hp: localCombatant?.hp ?? 0 }}
                  selectedBehavior={selectedBehavior}
                  cooldowns={cooldowns}
                  primeAvailableIds={primeAvailableIds}
                  readyActionId={controlledReadyActionId}
                  bindings={bindings}
                  onSelect={selectAction}
                  onInspect={inspectAbility}
                />
              </section>
            </div>
            <aside
              data-battle-side="selected"
              id="battle-mobile-chronicle"
              data-battle-mobile-log-workspace="true"
              data-battle-flow-log-target="true"
              aria-label="Battle Chronicle"
            >
              <BattleChronicleHeading round={battleState.round} />
              <BattleLogPanel
                presentation="inline"
                battleSessionId={battle.battleSessionId}
                battleVersion={battle.battleVersion}
                currentRound={battleState.round}
                playerName={runtime.playerName}
                combatantNames={Object.fromEntries(
                  Array.from(viewModel.participantByCombatant.values()).map((participant) => [
                    participant.combatantId,
                    participant.name,
                  ]),
                )}
              />
            </aside>
          </div>
        </section>

        <div className={mobileStyles.chronicleBar} data-battle-mobile-chronicle-strip="true">
          <BattleLogPanel
            logOpen={chronicleOpen}
            onToggleLog={() => {
              setTerrainView(false)
              setChronicleDetailsEpoch((epoch) => epoch + 1)
              setMobileWorkspace(chronicleOpen ? 'actions' : 'log')
            }}
            presentation="timeline"
            onLogLoaded={appearanceCues.onLogLoaded}
            detailsHost={desktopLayout ? null : chronicleDetailsHost}
            onDetailsOpenChange={handleChronicleDetailsOpen}
            resetEpoch={chronicleDetailsEpoch}
            battleSessionId={battle.battleSessionId}
            battleVersion={battle.battleVersion}
            currentRound={battleState.round}
            playerName={runtime.playerName}
            combatantNames={Object.fromEntries(
              Array.from(viewModel.participantByCombatant.values()).map((participant) => [
                participant.combatantId,
                participant.name,
              ]),
            )}
          />
        </div>

        <footer
          className={styles.footer}
          data-unified-battle-footer="true"
          data-battle-mobile-footer="true"
        >
          {capabilities.chat ? (
            <button
              type="button"
              className={styles.chatButton}
              data-battle-chat-toggle="true"
              aria-expanded="false"
            >
              Chat
            </button>
          ) : null}
          {capabilities.battleLink && viewModel.battleKey ? (
            <button
              type="button"
              className={styles.battleKey}
              data-pvp-spectator-key="true"
              aria-label={`Copy battle key ${viewModel.battleKey}`}
              onClick={() => void copyBattleKey()}
            >
              <small>{copyNotice ? 'Copied!' : 'Spectator Key · click to copy'}</small>
              <strong>{viewModel.battleKey}</strong>
            </button>
          ) : null}
          <div className={styles.footerActions} data-battle-footer-actions="true">
            {['move', 'attack', 'guard', 'recover'].includes(mode) && behaviorChoices.length > 1 ? (
              <label className={bridgeStyles.targetChoices}>
                Action{' '}
                <select
                  aria-label="Ability action"
                  value={currentDescriptor.behaviorId ?? ''}
                  disabled={planningDisabled || executionPending}
                  onChange={(event) => {
                    const descriptor = unboundActionDescriptor(currentActionId, event.target.value)
                    if (
                      descriptor.unavailable ||
                      actionAttackBlocked(currentActionId, event.target.value)
                    )
                      return
                    const nextMode = battleModifierActionMode(descriptor)
                    if (nextMode === 'attack') setSelectedAttackActionId(currentActionId)
                    else if (nextMode === 'guard') setSelectedDefenseActionId(currentActionId)
                    else if (nextMode === 'recover') setSelectedTechniqueHealId(currentActionId)
                    replaceModifierDraft(null)
                    clearPlanning(nextMode)
                    setSelectedBehavior({
                      actionId: currentActionId,
                      behaviorId: event.target.value,
                    })
                    setNotice(
                      behaviorChoices.find((choice) => choice.behaviorId === event.target.value)
                        ?.move
                        ? 'Choose a Move destination, then the Skill target.'
                        : 'Select a target for this action.',
                    )
                    restoreBattleKeyboardFocus()
                  }}
                >
                  <option value="" disabled>
                    Choose an action
                  </option>
                  {behaviorChoices.map((choice) => (
                    <option
                      key={choice.behaviorId}
                      value={choice.behaviorId}
                      disabled={actionAttackBlocked(currentActionId, choice.behaviorId)}
                    >
                      {choice.behaviorId.replace(/[._-]+/g, ' ')}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <button
              type="button"
              className={styles.terrainToggle}
              aria-pressed={terrainView}
              aria-label={terrainView ? 'Back to Actions' : 'Terrain'}
              onClick={() => {
                setMobileWorkspace('actions')
                if (!terrainView) setChronicleDetailsEpoch((epoch) => epoch + 1)
                setTerrainView((current) => !current)
              }}
            >
              {terrainView ? 'Back to Actions' : '▲ Terrain'}
            </button>
            {(['attack', 'guard', 'recover'].includes(mode) || flatMoveMode) &&
            maximumSelections > 1 ? (
              <button
                type="button"
                className={styles.cancelAction}
                aria-label="Use selected targets"
                onClick={commitSelected}
                disabled={planningDisabled || executionPending || !draftTargets.length}
              >
                <span data-battle-full-label="true">
                  Confirm [{draftTargets.length}/{maximumSelections}]
                </span>
                <span data-battle-compact-label="true" aria-hidden="true">
                  ✓{draftTargets.length}/{maximumSelections}
                </span>
              </button>
            ) : null}
            <button
              type="button"
              className={styles.cancelAction}
              aria-label={
                currentDescriptor.controlled?.canCancel && !planningDisabled
                  ? currentDescriptor.controlled.kind === 'reversal'
                    ? 'Cancel Reversal'
                    : 'Cancel prime'
                  : 'Cancel Action'
              }
              data-battle-cancel-action="true"
              onClick={() => {
                if (
                  !planningDisabled &&
                  currentDescriptor.controlled?.canCancel &&
                  currentDescriptor.behaviorId
                ) {
                  void executeIntent({
                    kind: 'ability-cancel-prime',
                    actionId: currentActionId,
                    behaviorId: currentDescriptor.behaviorId,
                  })
                  return
                }
                clearPlanning()
                replaceModifierDraft(null)
                setNotice('Selection cleared.')
                restoreBattleKeyboardFocus()
              }}
              disabled={commitPending}
            >
              <span data-battle-full-label="true">
                {currentDescriptor.controlled?.canCancel && !planningDisabled
                  ? currentDescriptor.controlled.kind === 'reversal'
                    ? 'Cancel Reversal'
                    : 'Cancel prime'
                  : 'Cancel Action'}
              </span>
              <span data-battle-compact-label="true" aria-hidden="true">
                Cancel
              </span>
            </button>
            {runtime.kind === 'pve' ? (
              <button
                type="button"
                data-unified-surrender="true"
                onClick={() => setSurrenderOpen(true)}
                disabled={surrenderPending || battleState.lifecycle !== 'active'}
              >
                Surrender
              </button>
            ) : null}
          </div>
        </footer>

        {recruitFailed && aiTurnAvailable && !localTurn && battleState.lifecycle === 'active' ? (
          <button
            type="button"
            className={bridgeStyles.retryOpponent}
            onClick={() => {
              recruitAttemptedVersion.current = null
              setFailedRecruitVersion(null)
              void runRecruitTurn()
            }}
          >
            {activeSummonTurn ? 'Retry summon turn' : 'Retry Recruit turn'}
          </button>
        ) : null}

        {surrenderOpen && runtime.kind === 'pve' ? (
          <div className={surrenderStyles.backdrop} onPointerDown={() => setSurrenderOpen(false)}>
            <section
              className={surrenderStyles.dialog}
              role="dialog"
              aria-modal="true"
              aria-labelledby="battle-surrender-title"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <span>Controlled Exercise</span>
              <h2 id="battle-surrender-title">Surrender this battle?</h2>
              <p>
                Surrendering ends the battle immediately as a loss. Practice grants no normal
                progression rewards.
              </p>
              <div className={surrenderStyles.actions}>
                <button
                  type="button"
                  className={surrenderStyles.stay}
                  onClick={() => setSurrenderOpen(false)}
                  disabled={surrenderPending}
                >
                  Stay in battle
                </button>
                <button
                  type="button"
                  className={surrenderStyles.confirm}
                  onClick={() => void confirmPveSurrender()}
                  disabled={surrenderPending}
                >
                  {surrenderPending ? 'Surrendering…' : 'Confirm Surrender'}
                </button>
              </div>
            </section>
          </div>
        ) : null}
      </main>
    </AirborneAttackElevationContext.Provider>
  )
}
