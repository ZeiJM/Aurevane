'use client'

import {
  CHARACTER_ATTRIBUTE_LABELS,
  spendableAttributePoints,
} from '@aurevane/game-core/character/attribute-allocation'
import {
  CHARACTER_ATTRIBUTE_IDS,
  type CharacterAttributeId,
  type CharacterAttributes,
} from '@aurevane/game-core/character/creation'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'

import { CharacterPortraitImage } from './character-portrait-image'
import type { ImageAssetId } from '@/media/registry'
import Image from 'next/image'
import styles from './character-attribute-allocation-panel.module.css'

interface AttributeAllocationState {
  characterId: string
  attributes: CharacterAttributes
  baseAttributes: CharacterAttributes
  level: number
  pointPool: number
  personalPointPool: number
  spentPoints: number
  unspentPoints: number
  conversionRequired: boolean
  resetWindowStartedAt: string | null
  resetUsed: number
  resetRemaining: number
  resetRenewsAt: string | null
  serverNow: string
}

interface CharacterAttributeAllocationPanelProps {
  initialAllocation: AttributeAllocationState
  resetLabel?: string
  portrait?: { name: string; imageUrl: string | null; assetId: ImageAssetId }
  focusAttributes: readonly CharacterAttributeId[]
  attributeCaps: Readonly<Partial<Record<CharacterAttributeId, number>>>
}

type SaveState = 'idle' | 'saving'
type AttributePanelMode = 'spend' | 'reset' | 'convert'

const subscribeNothing = () => () => undefined

const PROFILE_PANEL_QUERY = 'profilePanel'
const ATTRIBUTE_PANEL = 'attributes'
const ATTRIBUTE_MODE_QUERY = 'attributeMode'

export function CharacterAttributeAllocationPanel({
  initialAllocation,
  resetLabel = 'Reset Attributes',
  portrait,
  focusAttributes,
  attributeCaps,
}: CharacterAttributeAllocationPanelProps) {
  const router = useRouter()
  // The sheet renders on document.body so no shell stacking context can sit above it on phones.
  const canPortal = useSyncExternalStore(
    subscribeNothing,
    () => true,
    () => false,
  )
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [allocation, setAllocation] = useState(initialAllocation)
  const [draft, setDraft] = useState<CharacterAttributes>(initialDraft(initialAllocation))
  const [saveState, setSaveState] = useState<SaveState>('idle')
  const [message, setMessage] = useState<string | null>(null)

  const requestedOpen = searchParams.get(PROFILE_PANEL_QUERY) === ATTRIBUTE_PANEL
  const requestedReset = requestedOpen && searchParams.get(ATTRIBUTE_MODE_QUERY) === 'reset'
  const forcedMode: AttributePanelMode | null = allocation.conversionRequired
    ? 'convert'
    : spendableAttributePoints(allocation.attributes, allocation.pointPool, attributeCaps) > 0
      ? 'spend'
      : null
  const mode: AttributePanelMode | null = forcedMode ?? (requestedReset ? 'reset' : null)
  const open = mode !== null
  const forced = mode === 'spend' || mode === 'convert'
  const spentDraft = useMemo(
    () => CHARACTER_ATTRIBUTE_IDS.reduce((total, id) => total + draft[id], 0),
    [draft],
  )
  const availableDraft = Math.max(0, allocation.pointPool - spentDraft)
  const spendableDraft = spendableAttributePoints(draft, allocation.pointPool, attributeCaps)
  const hasChanges = CHARACTER_ATTRIBUTE_IDS.some((id) => draft[id] !== allocation.attributes[id])
  const canSave =
    mode === 'convert'
      ? spendableDraft === 0
      : mode === 'reset'
        ? hasChanges && spendableDraft === 0 && allocation.resetRemaining > 0
        : mode === 'spend'
          ? hasChanges && spentDraft > allocation.spentPoints && spendableDraft === 0
          : false

  const setResetOpen = useCallback(
    (nextOpen: boolean) => {
      const params = new URLSearchParams(searchParams.toString())
      if (nextOpen) {
        params.set(PROFILE_PANEL_QUERY, ATTRIBUTE_PANEL)
        params.set(ATTRIBUTE_MODE_QUERY, 'reset')
      } else if (params.get(PROFILE_PANEL_QUERY) === ATTRIBUTE_PANEL) {
        params.delete(PROFILE_PANEL_QUERY)
        params.delete(ATTRIBUTE_MODE_QUERY)
      }
      const query = params.toString()
      window.history.replaceState(null, '', query ? `${pathname}?${query}` : pathname)
    },
    [pathname, searchParams],
  )

  const closeReset = useCallback(() => {
    if (saveState === 'saving' || forced) return
    setDraft(allocation.attributes)
    setMessage(null)
    setResetOpen(false)
  }, [allocation.attributes, forced, saveState, setResetOpen])

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !forced && saveState !== 'saving') closeReset()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [closeReset, forced, open, saveState])

  function changeAttribute(attributeId: CharacterAttributeId, delta: number) {
    if (!mode) return
    setMessage(null)
    setDraft((current) => {
      const nextValue = current[attributeId] + delta
      const minimum =
        mode === 'spend'
          ? allocation.attributes[attributeId]
          : allocation.baseAttributes[attributeId]
      const cap = attributeCaps[attributeId]
      if (nextValue < minimum) return current
      if (delta > 0 && cap !== undefined && nextValue > cap) return current
      if (delta > 0 && spent(current) >= allocation.pointPool) return current
      return { ...current, [attributeId]: nextValue }
    })
  }

  function beginReset() {
    if (allocation.resetRemaining <= 0 || forced) return
    setMessage(null)
    setDraft(allocation.attributes)
    setResetOpen(true)
  }

  async function save() {
    if (!mode || !canSave) return
    setSaveState('saving')
    setMessage(null)
    try {
      const response = await fetch('/api/character/attributes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode, attributes: draft, idempotencyKey: crypto.randomUUID() }),
      })
      const body = (await response.json()) as {
        allocation?: AttributeAllocationState
        error?: { message?: string }
      }
      if (!response.ok || !body.allocation) {
        throw new Error(body.error?.message ?? 'The Core Stat change could not be saved.')
      }

      setAllocation(body.allocation)
      setDraft(initialDraft(body.allocation))
      setMessage(null)
      if (mode === 'reset') setResetOpen(false)
      router.refresh()
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'The Core Stat change could not be saved.',
      )
      // A concurrent level-up or Primary change can invalidate the displayed pool.
      // The Profile revision key replaces local state only when authority changed.
      router.refresh()
    } finally {
      setSaveState('idle')
    }
  }

  return (
    <section className={styles.panel} aria-label="Attribute redistribution">
      <button
        type="button"
        className={styles.resetButton}
        onClick={beginReset}
        disabled={allocation.resetRemaining <= 0 || forced || saveState === 'saving'}
      >
        {resetLabel}
      </button>

      {open && canPortal
        ? createPortal(
            <div
              className={styles.backdrop}
              role="presentation"
              onPointerDown={() => {
                if (!forced) closeReset()
              }}
              data-testid="attribute-allocation-backdrop"
            >
              <section
                className={styles.dialog}
                data-av-surface="moonstone"
                data-character-concept="editor"
                data-has-portrait={Boolean(portrait)}
                role="dialog"
                aria-modal="true"
                aria-labelledby="attribute-allocation-dialog-title"
                onPointerDown={(event) => event.stopPropagation()}
              >
                {portrait ? (
                  <aside className={styles.portrait} data-av-surface="ink">
                    <div
                      className={styles.portraitFrame}
                      data-testid="attribute-redistribution-portrait"
                    >
                      <CharacterPortraitImage
                        imageUrl={portrait.imageUrl}
                        fallbackAssetId={portrait.assetId}
                        className={styles.portraitImage}
                        sizes="(max-height: 620px) 88px, (max-height: 700px) 112px, 165px"
                        alt={`${portrait.name} portrait`}
                      />
                    </div>

                    <div
                      className={styles.portraitLower}
                      data-testid="attribute-redistribution-lower-art"
                    >
                      <Image
                        src="/media/art/adventure/arcane-horizon-v01.webp"
                        alt=""
                        fill
                        sizes="(min-width: 761px) 34vw, 100vw"
                        className={styles.atmosphereArt}
                        aria-hidden="true"
                      />
                      <span className={styles.atmosphereTint} aria-hidden="true" />

                      <blockquote className={styles.portraitQuote}>
                        <span>A sharper mind.</span>
                        <span>A swifter stride.</span>
                        <span>A greater tomorrow.</span>
                      </blockquote>

                      <div
                        className={styles.portraitAtmosphere}
                        data-testid="attribute-redistribution-atmosphere"
                      >
                        <span className={styles.atmosphereOrbital} aria-hidden="true" />
                        <span className={styles.atmosphereSpark} aria-hidden="true">
                          ✦
                        </span>
                        <div className={styles.portraitIdentity}>
                          <strong>{portrait.name}</strong>
                          <i aria-hidden="true" />
                          <small>
                            Strength finds
                            <br />
                            its own path.
                          </small>
                        </div>
                      </div>
                    </div>
                  </aside>
                ) : null}
                <header className={styles.header}>
                  <div>
                    <span>
                      {mode === 'reset'
                        ? 'Full redistribution'
                        : mode === 'convert'
                          ? 'Core profile conversion'
                          : 'Level gained'}
                    </span>
                    <h2 id="attribute-allocation-dialog-title">
                      {mode === 'reset' ? 'Redistribute Attributes' : 'Spend Core Stat Points'}
                    </h2>
                  </div>
                  {!forced ? (
                    <button
                      type="button"
                      className={styles.close}
                      onClick={closeReset}
                      disabled={saveState === 'saving'}
                    >
                      Close
                    </button>
                  ) : null}
                </header>

                {mode === 'reset' ? (
                  <div className={styles.modalMeta}>
                    <div>
                      <span>Point pool</span>
                      <strong>{allocation.pointPool}</strong>
                    </div>
                    <div>
                      <span>Unspent</span>
                      <strong>{availableDraft}</strong>
                    </div>
                    <div>
                      <span>Resets available</span>
                      <strong>{allocation.resetRemaining} / 5</strong>
                    </div>
                    <div>
                      <span>Reset refresh</span>
                      <strong>{resetRenewalLabel(allocation.resetRenewsAt)}</strong>
                    </div>
                  </div>
                ) : (
                  <div className={styles.forcedCounter} aria-live="polite">
                    <strong>{availableDraft}</strong>
                    <span>point{availableDraft === 1 ? '' : 's'} remaining</span>
                  </div>
                )}

                {availableDraft > 0 && spendableDraft === 0 ? (
                  <p className={styles.message} role="status">
                    All Core Stats are at their current caps. The remaining {availableDraft} points
                    stay available for a future legal allocation.
                  </p>
                ) : null}

                <div className={styles.grid}>
                  {CHARACTER_ATTRIBUTE_IDS.map((attributeId) => {
                    const isFocus = focusAttributes.includes(attributeId)
                    const cap = attributeCaps[attributeId]
                    const minimum =
                      mode === 'spend'
                        ? allocation.attributes[attributeId]
                        : allocation.baseAttributes[attributeId]
                    const canDecrease = draft[attributeId] > minimum
                    const canIncrease =
                      spentDraft < allocation.pointPool &&
                      (cap === undefined || draft[attributeId] < cap)
                    return (
                      <div
                        className={styles.attribute}
                        key={attributeId}
                        data-focus={isFocus ? 'true' : 'false'}
                      >
                        <div>
                          <span>
                            <Image
                              src={`/media/profile/${attributeId}.svg`}
                              width={28}
                              height={28}
                              alt=""
                            />
                            {CHARACTER_ATTRIBUTE_LABELS[attributeId]}
                          </span>
                          <small>
                            Base {allocation.baseAttributes[attributeId]}
                            {cap !== undefined ? ` · Cap ${cap}` : ''}
                          </small>
                        </div>
                        <div className={styles.controls}>
                          {mode !== 'spend' ? (
                            <button
                              type="button"
                              onClick={() => changeAttribute(attributeId, -1)}
                              disabled={!canDecrease || saveState === 'saving'}
                              aria-label={`Decrease ${CHARACTER_ATTRIBUTE_LABELS[attributeId]}`}
                            >
                              −
                            </button>
                          ) : null}
                          <strong>{draft[attributeId]}</strong>
                          <button
                            type="button"
                            onClick={() => changeAttribute(attributeId, 1)}
                            disabled={!canIncrease || saveState === 'saving'}
                            aria-label={`Increase ${CHARACTER_ATTRIBUTE_LABELS[attributeId]}`}
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>

                {message ? (
                  <p className={styles.message} role="alert">
                    {message}
                  </p>
                ) : null}

                <div className={styles.actions}>
                  <button
                    type="button"
                    className={mode === 'reset' ? styles.confirmReset : styles.spendButton}
                    onClick={save}
                    disabled={!canSave || saveState === 'saving'}
                  >
                    {saveState === 'saving'
                      ? 'Saving…'
                      : mode === 'reset'
                        ? 'Confirm Redistribution'
                        : mode === 'convert'
                          ? 'Confirm Core Stats'
                          : 'Commit Attribute Points'}
                  </button>
                </div>
              </section>
            </div>,
            document.body,
          )
        : null}
    </section>
  )
}

function initialDraft(allocation: AttributeAllocationState): CharacterAttributes {
  return allocation.conversionRequired ? { ...allocation.baseAttributes } : allocation.attributes
}

function spent(attributes: CharacterAttributes): number {
  return CHARACTER_ATTRIBUTE_IDS.reduce((total, id) => total + attributes[id], 0)
}

function resetRenewalLabel(renewsAt: string | null): string {
  if (!renewsAt) return 'Starts on next reset'
  const date = new Date(renewsAt)
  if (Number.isNaN(date.getTime())) return 'Unavailable'
  return date.toLocaleDateString()
}
