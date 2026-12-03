'use client'

import { useLayoutEffect } from 'react'
import { BATTLE_MOBILE_LAYOUT_QUERY } from './battle-responsive-layout'
import {
  battlefieldTerraceBillboard,
  battlefieldTerraceLift,
  battlefieldTerraceOcclusion,
  fitBattlefieldTerrace,
  projectBattlefieldTerracePoint,
} from './battlefield-terrace'

const DESKTOP_PVP_TOKEN_QUERY = '(min-width: 821px)'
const ROOMY_BATTLE_QUERY = '(min-width: 1101px)'
const CHRONICLE_GUTTER_PROPERTY = '--battle-chronicle-gutter-transfer'
const PLAYER_TOKEN_SHADOW = '0 0.45rem 1rem rgba(0, 0, 0, 0.35)'
const DAMAGE_COLOR = '#ff766f'
const HEALING_COLOR = '#59d39b'
const DEFENSE_COLOR = '#6c91c6'

const TARGET_BACKGROUNDS: Readonly<Record<string, string>> = {
  [DAMAGE_COLOR]: 'rgba(255, 118, 111, 0.18)',
  [HEALING_COLOR]: 'rgba(89, 211, 155, 0.18)',
  [DEFENSE_COLOR]: 'rgba(108, 145, 198, 0.2)',
}

const TARGET_SHADOWS: Readonly<Record<string, string>> = {
  [DAMAGE_COLOR]:
    'inset 0 0 0 2px rgba(255, 118, 111, 0.46), 0 0 0.75rem rgba(255, 118, 111, 0.22)',
  [HEALING_COLOR]: 'inset 0 0 0 2px rgba(89, 211, 155, 0.46), 0 0 0.75rem rgba(89, 211, 155, 0.22)',
  [DEFENSE_COLOR]:
    'inset 0 0 0 2px rgba(108, 145, 198, 0.46), 0 0 0.75rem rgba(108, 145, 198, 0.22)',
}

export function fitBattleBoard(
  columns: number,
  rows: number,
  availableWidth: number,
  availableHeight: number,
): { width: number; height: number } {
  const scale = Math.min(availableWidth / columns, availableHeight / rows)
  return { width: columns * scale, height: rows * scale }
}

function arenaFootprintColumns(columns: number, rows: number): number {
  return rows === 7 && [9, 12, 15].includes(columns) ? 15 : columns
}

/** Standard arenas reserve the widest arena footprint, keeping seven-row tiles the same scale. */
export function fitBattleArenaBoard(
  columns: number,
  rows: number,
  availableWidth: number,
  availableHeight: number,
  gap = 0,
) {
  const footprintColumns = arenaFootprintColumns(columns, rows)
  const scale = Math.max(
    0,
    Math.min(
      (availableWidth - (footprintColumns - 1) * gap) / footprintColumns,
      (availableHeight - (rows - 1) * gap) / rows,
    ),
  )
  return { width: columns * scale + (columns - 1) * gap, height: rows * scale + (rows - 1) * gap }
}

/** Reclaim only width beyond the unchanged arena footprint, retaining a comfortable map gutter. */
export function battleChronicleGutterWidth(
  columns: number,
  rows: number,
  availableWidth: number,
  availableHeight: number,
  gap: number,
  rootFontSize: number,
): number {
  const footprint = fitBattleArenaBoard(
    arenaFootprintColumns(columns, rows),
    rows,
    availableWidth,
    availableHeight,
    gap,
  )
  return Math.floor(
    Math.max(0, Math.min(10 * rootFontSize, availableWidth - footprint.width - 3 * rootFontSize)),
  )
}

function syncBoardScale(): { width: number; height: number } | null {
  const board = document.querySelector<HTMLElement>('#battlefield [data-board-auto-fit]')
  if (!board) return null

  const fit = board.dataset.boardAutoFit?.match(/^(\d+)x(\d+)$/)
  if (!fit) return null

  const width = Number(fit[1])
  const height = Number(fit[2])
  if (width <= 0 || height <= 0) return null

  // Fit the authoritative map dimensions into the space left by the cockpit and history. A
  // width-only board can have its lower rows clipped when the available viewport height shrinks.
  // This sizing boundary is shared by playable and spectator battlefields.
  const viewport = board.parentElement
  const stage = board.closest('#battlefield')?.parentElement
  const sharedStage = stage?.matches(
    '[data-unified-battle-content="true"], [data-spectator-broadcast="true"]',
  )
    ? stage
    : null
  if (!window.matchMedia(ROOMY_BATTLE_QUERY).matches) {
    sharedStage?.style.removeProperty(CHRONICLE_GUTTER_PROPERTY)
  }
  if (!viewport) return { width, height }
  const desktop = window.matchMedia(DESKTOP_PVP_TOKEN_QUERY).matches
  const compact = window.matchMedia(BATTLE_MOBILE_LAYOUT_QUERY).matches
  if (compact && viewport.clientWidth && viewport.clientHeight) {
    const terrace = fitBattlefieldTerrace(
      width,
      height,
      viewport.clientWidth,
      viewport.clientHeight,
      true,
    )
    if (terrace) {
      applyBattlefieldFit(board, terrace, terrace)
      return { width, height }
    }
  }
  if (desktop) {
    const style = getComputedStyle(viewport)
    const horizontalPadding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
    let availableWidth = viewport.clientWidth - horizontalPadding
    const availableHeight =
      viewport.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
    if (availableWidth <= 0 || availableHeight <= 0) return { width, height }
    const gap = parseFloat(getComputedStyle(board).columnGap) || 0
    if (sharedStage && window.matchMedia(ROOMY_BATTLE_QUERY).matches) {
      const previousTransfer =
        parseFloat(getComputedStyle(sharedStage).getPropertyValue(CHRONICLE_GUTTER_PROPERTY)) || 0
      // Restore the original width mathematically before sizing. Measuring only the narrowed
      // viewport would repeatedly consume/release its gutter through the existing ResizeObserver.
      const transfer = battleChronicleGutterWidth(
        width,
        height,
        availableWidth + previousTransfer,
        availableHeight,
        gap,
        parseFloat(getComputedStyle(document.documentElement).fontSize),
      )
      if (previousTransfer !== transfer) {
        sharedStage.style.setProperty(CHRONICLE_GUTTER_PROPERTY, `${transfer}px`)
        availableWidth = viewport.clientWidth - horizontalPadding
      }
    }
    const terrace = compact
      ? null
      : fitBattlefieldTerrace(width, height, viewport.clientWidth, viewport.clientHeight)
    const fitted =
      terrace ?? fitBattleArenaBoard(width, height, availableWidth, availableHeight, gap)
    applyBattlefieldFit(board, fitted, terrace)
  } else if (width === 13 && height === 9) {
    board.removeAttribute('data-battle-terrace')
    board.style.removeProperty('--battle-terrace-projection')
    board.style.setProperty('box-sizing', 'border-box', 'important')
    board.style.setProperty('width', 'min(100%, 620px)', 'important')
    board.style.setProperty('max-width', '620px', 'important')
    board.style.setProperty('height', 'auto', 'important')
    board.style.setProperty('max-height', 'none', 'important')
  } else {
    board.removeAttribute('data-battle-terrace')
    board.style.removeProperty('--battle-terrace-projection')
    board.style.removeProperty('box-sizing')
    board.style.removeProperty('width')
    board.style.removeProperty('max-width')
    board.style.removeProperty('height')
    board.style.removeProperty('max-height')
  }

  return { width, height }
}

function applyBattlefieldFit(
  board: HTMLElement,
  fitted: { width: number; height: number },
  terrace: { projection: string } | null,
) {
  board.toggleAttribute('data-battle-terrace', terrace !== null)
  if (terrace) board.style.setProperty('--battle-terrace-projection', terrace.projection)
  else board.style.removeProperty('--battle-terrace-projection')
  board.style.setProperty('box-sizing', 'border-box', 'important')
  board.style.setProperty('width', `${fitted.width}px`, 'important')
  board.style.setProperty('max-width', '100%', 'important')
  board.style.setProperty('height', `${fitted.height}px`, 'important')
  board.style.setProperty('max-height', '100%', 'important')
}

function activeCommandSlug(): string | null {
  const mode = document.querySelector<HTMLElement>('[data-battle-layout="refined"]')?.dataset
    .battleActionMode
  if (mode) return mode
  const nativeActive = document.querySelector<HTMLButtonElement>(
    'section[aria-label="Command Deck"] button[data-active="true"]',
  )
  const label = nativeActive?.querySelector<HTMLElement>(':scope > strong')?.textContent?.trim()
  if (label === 'Basic Attack') return 'attack'
  if (label === 'Recover') return 'recover'
  if (label === 'Guard') return 'guard'

  return (
    document.querySelector<HTMLElement>('[data-battle-command][data-battle-active="true"]')?.dataset
      .battleCommand ?? null
  )
}

function activeSemanticColor(tile: HTMLButtonElement, activeCommand: string | null): string | null {
  // The React-owned full-tile layer owns every action palette, including occupied tiles.
  if (
    tile.dataset.attackPath === 'true' ||
    tile.dataset.buffPath === 'true' ||
    tile.dataset.groundPath === 'true' ||
    tile.dataset.selfTarget === 'true' ||
    tile.dataset.healTarget === 'true'
  )
    return null
  const targetRelation = tile.dataset.target

  if (activeCommand === 'attack' && targetRelation === 'enemy') return DAMAGE_COLOR
  if (activeCommand === 'recover' && targetRelation === 'friendly') return HEALING_COLOR
  if (activeCommand === 'guard' && targetRelation === 'friendly') return DEFENSE_COLOR
  return null
}

function syncSemanticTargetTile(tile: HTMLButtonElement, semanticAccent: string | null): void {
  if (!semanticAccent) {
    tile.style.removeProperty('background-color')
    tile.style.removeProperty('border-color')
    tile.style.removeProperty('box-shadow')
    return
  }

  const background = TARGET_BACKGROUNDS[semanticAccent]
  if (background) tile.style.setProperty('background-color', background, 'important')
  tile.style.setProperty('border-color', semanticAccent, 'important')
  const shadow = TARGET_SHADOWS[semanticAccent]
  if (shadow) tile.style.setProperty('box-shadow', shadow, 'important')
}

function combatantNameForTile(
  tile: HTMLButtonElement,
  token: HTMLElement,
  combatantAccents: Readonly<Record<string, string>>,
): string {
  const tokenName = token.querySelector<HTMLElement>(':scope > strong')?.textContent?.trim() ?? ''
  if (tokenName && combatantAccents[tokenName]) return tokenName

  // Shared battle rendering is allowed to remove or relocate the hidden token-name element. The
  // tile's accessibility label remains the stable identity source in both playable and spectator
  // views, so use it as the fallback instead of reverting to legacy team red/green borders.
  const label = tile.getAttribute('aria-label') ?? ''
  const occupiedName = label.match(/occupied by ([^;]+)(?:;|$)/i)?.[1]?.trim() ?? ''
  return occupiedName && combatantAccents[occupiedName] ? occupiedName : tokenName
}

function terraceCell(tile: HTMLButtonElement, boardWidth: number, boardHeight: number) {
  const height = tile.offsetHeight
  const width = tile.offsetWidth
  const x = tile.offsetLeft + width / 2 - boardWidth / 2
  const y = tile.offsetTop + height / 2 - boardHeight
  const badges = Array.from(
    tile.querySelectorAll<HTMLElement>(
      ':scope > [data-battle-facing-indicator], :scope > [data-terrain-elevation-marker], :scope > [data-terrain-overlay-marker]',
    ),
    (badge) => ({
      badge,
      x: x - width / 2 + badge.offsetLeft + badge.offsetWidth / 2,
      y: y - height / 2 + badge.offsetTop + badge.offsetHeight / 2,
    }),
  )
  return {
    x,
    y,
    width,
    height,
    badges,
    lift: battlefieldTerraceLift(Number(tile.dataset.terraceHeight ?? 0), height),
  }
}

function polishTerraceScene(tiles: readonly HTMLButtonElement[], board: HTMLElement) {
  const height = board.offsetHeight
  if (!height) return
  const width = board.offsetWidth
  const cells = tiles
    .filter((tile) =>
      tile.matches(
        '[data-terrace-height], [data-terrain-overlay], [data-terrain="rough"], [data-terrain="blocked"], [aria-label*="occupied by"]',
      ),
    )
    .map((tile) => ({ tile, ...terraceCell(tile, width, height) }))
  const cliffs = cells.flatMap(({ tile, x, y, width, height: cellHeight, lift }) => {
    const rise = tile.dataset.terrain === 'blocked' ? Math.max(lift, cellHeight * 0.5) : lift
    if (!rise) return []
    const base = projectBattlefieldTerracePoint(x, y, height)
    return [
      {
        tile,
        x: base.x,
        radius: width * base.scale * 0.49,
        baseY: base.y,
        topY: projectBattlefieldTerracePoint(x, y - rise, height).y,
      },
    ]
  })

  const actors = new Map(
    cells.map(({ tile }) => [
      tile,
      tile.querySelector<HTMLElement>('[data-battle-appearance-pose]')?.offsetHeight ?? 0,
    ]),
  )
  for (const { tile, x, y, lift, badges } of cells) {
    const surfaceY = y - lift
    tile.style.setProperty('--terrace-lift', `${lift}px`)
    tile.style.setProperty('--terrace-billboard', battlefieldTerraceBillboard(x, surfaceY, height))
    // Facing and terrain status glyphs have different anchors from the character's feet.
    for (const { badge, x: centerX, y: centerY } of badges) {
      badge.style.setProperty(
        '--terrace-badge-billboard',
        battlefieldTerraceBillboard(centerX, centerY, height),
      )
    }
    const foot = projectBattlefieldTerracePoint(x, surfaceY, height)
    const actorHeight = (actors.get(tile) ?? 0) * foot.scale
    if (!actorHeight) {
      tile.style.removeProperty('--terrace-covered')
      continue
    }
    let covered = 0
    for (const cliff of cliffs) {
      if (cliff.tile === tile || Math.abs(cliff.x - foot.x) > cliff.radius) continue
      covered = Math.max(
        covered,
        battlefieldTerraceOcclusion(foot.y, actorHeight, cliff.topY, cliff.baseY),
      )
    }
    if (covered > 0)
      tile.style.setProperty('--terrace-covered', `${Math.min(100, 12.5 + covered * 100)}%`)
    else tile.style.removeProperty('--terrace-covered')
  }
}

function polishBattlefieldTargets(battlefield: Element) {
  // Range glows remain on the React-owned potential footprint layer.
  const activeCommand = activeCommandSlug()
  for (const tile of battlefield.querySelectorAll<HTMLButtonElement>('button[aria-label^="Tile "]'))
    syncSemanticTargetTile(tile, activeSemanticColor(tile, activeCommand))
}

function polishBattlefieldTokens(
  battlefield: Element,
  playerName: string | undefined,
  combatantAccents: Readonly<Record<string, string>>,
) {
  const desktopPvpScale = window.matchMedia(DESKTOP_PVP_TOKEN_QUERY).matches
  const board = battlefield.querySelector<HTMLElement>('[data-board-auto-fit]')
  const terrace = board?.hasAttribute('data-battle-terrace') ? board : null
  const occupiedTiles = Array.from(
    battlefield.querySelectorAll<HTMLButtonElement>('button[aria-label*="occupied by"]'),
    (tile) => ({
      tile,
      cell: terrace
        ? { width: tile.offsetWidth, height: tile.offsetHeight }
        : tile.getBoundingClientRect(),
    }),
  )

  for (const { tile, cell } of occupiedTiles) {
    const token =
      tile.querySelector<HTMLElement>(':scope > [data-battle-shared-token="true"]') ??
      tile.querySelector<HTMLElement>(':scope > [data-team]') ??
      tile.querySelector<HTMLElement>(':scope > span:last-child')
    if (!token) continue

    // Portraits, rings and facing cues scale from the actual tile, including nonstandard maps.
    // Use the tile's local dimensions before projection so the token scales only once.
    const tokenSize = `${Math.max(0, Math.min(cell.width, cell.height) * 0.85)}px`
    token.style.setProperty('--battle-token-size', tokenSize)
    token.style.setProperty('position', 'absolute', 'important')
    token.style.setProperty(
      'top',
      terrace ? 'calc(50% - var(--terrace-lift, 0px))' : '50%',
      'important',
    )
    token.style.setProperty('left', '50%', 'important')
    token.style.setProperty('z-index', '4', 'important')
    token.style.setProperty('box-sizing', 'border-box', 'important')
    token.style.setProperty('padding', '0', 'important')
    token.style.setProperty('border-radius', '50%', 'important')
    token.style.setProperty('width', tokenSize, 'important')
    token.style.setProperty('height', tokenSize, 'important')
    token.style.setProperty('aspect-ratio', '1', 'important')
    const billboard = terrace ? 'var(--terrace-billboard, none)' : ''
    token.style.setProperty('transform', `translate(-50%, -50%) ${billboard}`.trim(), 'important')

    const name = token.querySelector<HTMLElement>(':scope > strong')
    const combatantName = combatantNameForTile(tile, token, combatantAccents)
    // React resolves every visible summon through its owner. Prefer that pinned identity over
    // the original roster's name lookup, which omits summons and can contain duplicate names.
    const tokenAccent =
      token.style.getPropertyValue('--battle-combatant-accent').trim() ||
      (combatantName ? combatantAccents[combatantName] : undefined)
    const embodied = token.querySelector(':scope > [data-battle-appearance-pose]') !== null
    if (!embodied && tokenAccent) token.style.setProperty('border-color', tokenAccent, 'important')
    else token.style.removeProperty('border-color')

    const isAiPlayerToken = Boolean(playerName && combatantName === playerName)
    const compactViewport = !desktopPvpScale
    if (!embodied && (compactViewport || isAiPlayerToken)) {
      token.style.setProperty('box-shadow', PLAYER_TOKEN_SHADOW, 'important')
    } else {
      token.style.removeProperty('box-shadow')
    }

    if (name) name.style.display = 'none'

    for (const portrait of Array.from(
      token.querySelectorAll<HTMLElement>(
        ':scope > .character-portrait-media, :scope > [class*="unitPortraitFallback"]',
      ),
    )) {
      // The ring owns the outer square; portrait sizing uses its inner box, with no inherited
      // media margin or padding. Keep overflow on the token itself for its facing indicator.
      portrait.style.setProperty('position', 'absolute', 'important')
      portrait.style.setProperty('inset', '0', 'important')
      portrait.style.setProperty('box-sizing', 'border-box', 'important')
      portrait.style.setProperty('width', '100%', 'important')
      portrait.style.setProperty('height', '100%', 'important')
      portrait.style.setProperty('margin', '0', 'important')
      portrait.style.setProperty('padding', '0', 'important')
      portrait.style.setProperty('object-fit', 'cover', 'important')
      portrait.style.setProperty('object-position', '50% 50%', 'important')
      portrait.style.setProperty('border-radius', '50%', 'important')
      portrait.style.setProperty('clip-path', 'circle(50% at 50% 50%)', 'important')
    }
  }
  if (terrace) {
    polishTerraceScene(
      Array.from(terrace.querySelectorAll<HTMLButtonElement>(':scope > button[data-battle-tile]')),
      terrace,
    )
  }
}

interface BattleMapTokenPolishProps {
  playerName?: string
  combatantAccents?: Readonly<Record<string, string>>
}

export function BattleMapTokenPolish({
  playerName,
  combatantAccents = {},
}: BattleMapTokenPolishProps = {}) {
  useLayoutEffect(() => {
    const battlefield = document.querySelector('#battlefield')
    if (!battlefield) return

    const polishTokens = () => polishBattlefieldTokens(battlefield, playerName, combatantAccents)
    const polishTargets = () => polishBattlefieldTargets(battlefield)
    syncBoardScale()
    polishTokens()
    polishTargets()

    let frame: number | null = null
    let needsFit = false
    let needsTokens = false
    let needsTargets = false
    const schedule = () => {
      if (frame !== null) return
      frame = window.requestAnimationFrame(() => {
        frame = null
        if (needsFit) syncBoardScale()
        if (needsFit || needsTokens) polishTokens()
        if (needsTargets) polishTargets()
        needsFit = needsTokens = needsTargets = false
      })
    }
    const fit = () => {
      needsFit = true
      schedule()
    }
    const target = () => {
      needsTargets = true
      schedule()
    }

    const battlefieldObserver = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'childList') {
          if (!(record.target instanceof Element)) continue
          if (
            record.target.closest('[data-battle-tile]') ||
            record.target.matches('[data-board-auto-fit]')
          ) {
            needsTokens = true
            needsTargets = true
          }
        } else if (
          record.attributeName === 'data-terrace-height' ||
          record.attributeName === 'data-terrain-overlay' ||
          record.attributeName === 'aria-label'
        ) {
          needsTokens = true
        } else needsTargets = true
      }
      if (needsTokens || needsTargets) schedule()
    })
    battlefieldObserver.observe(battlefield, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        'aria-label',
        'data-target',
        'data-attack-path',
        'data-buff-path',
        'data-ground-path',
        'data-self-target',
        'data-heal-target',
        'data-terrace-height',
        'data-terrain-overlay',
      ],
    })

    const boardViewport = battlefield.querySelector('[data-board-auto-fit]')?.parentElement
    const sizeObserver = new ResizeObserver(fit)
    if (boardViewport) sizeObserver.observe(boardViewport)

    const commandDeck = document.querySelector(
      '[data-battle-layout="refined"], section[aria-label="Command Deck"]',
    )
    const commandObserver = commandDeck ? new MutationObserver(target) : null
    commandObserver?.observe(commandDeck!, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-active', 'data-battle-active', 'data-battle-action-mode'],
    })

    window.addEventListener('resize', fit)

    return () => {
      battlefieldObserver.disconnect()
      sizeObserver.disconnect()
      if (frame !== null) window.cancelAnimationFrame(frame)
      commandObserver?.disconnect()
      window.removeEventListener('resize', fit)
      battlefield.parentElement?.style.removeProperty(CHRONICLE_GUTTER_PROPERTY)
    }
  }, [combatantAccents, playerName])

  return null
}
