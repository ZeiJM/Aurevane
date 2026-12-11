'use client'

import { lazy, Suspense, useId, useRef, useState } from 'react'
import {
  isPlayerAppearanceBlueprint,
  modularAppearanceBlueprint,
  type AppearanceBlueprint,
  type ModularAppearanceBlueprint,
  type PlayerAppearanceBlueprint,
} from '@/appearance/appearance-manifest'
import {
  authoredCharacter,
  type AuthoredAppearanceBlueprint,
} from '@/appearance/appearance-authored-catalog'
import { appearanceGenderForIdentity, type AppearanceGender } from '@/appearance/appearance-gender'
import { defaultPaintedLookForGender } from '@/appearance/appearance-painted-looks'
import { authoredPresentation } from '@/appearance/appearance-live'
import { loadAppearanceCandidate } from './appearance-preview-assets'
import styles from './appearance-builder.module.css'

const loadBuilder = () => import('./appearance-builder')
const AppearanceBuilder = lazy(() =>
  loadBuilder().then((module) => ({ default: module.AppearanceBuilder })),
)
const ModularAppearanceBuilder = lazy(() =>
  import('./modular-appearance-builder').then((module) => ({
    default: module.ModularAppearanceBuilder,
  })),
)

type DialogProps = {
  label: string
  confirmLabel: string
  value?: AppearanceBlueprint | null
  initialGender?: AppearanceGender
  prepare?: () => Promise<AppearanceBlueprint | null>
  confirmationHint?: string
  confirmDisabled?: boolean
} & (
  | { modular?: false; onConfirm: (blueprint: AuthoredAppearanceBlueprint) => void | Promise<void> }
  | { modular: true; onConfirm: (blueprint: PlayerAppearanceBlueprint) => void | Promise<void> }
)

export function AppearanceBuilderDialog(props: DialogProps) {
  const {
    label,
    confirmLabel,
    value,
    initialGender,
    prepare,
    confirmationHint,
    confirmDisabled = false,
  } = props
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const initialCandidate = useRef<PlayerAppearanceBlueprint | null>(null)
  const presetDraft = useRef<AuthoredAppearanceBlueprint | null>(null)
  const modularDraft = useRef<ModularAppearanceBlueprint | null>(null)
  const [candidate, setCandidate] = useState<PlayerAppearanceBlueprint | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  async function open() {
    setCandidate(null)
    setError(null)
    dialog.current?.showModal()
    setPending(true)
    try {
      const [active] = await Promise.all([prepare ? prepare() : value, loadBuilder()])
      const initial =
        props.modular && isPlayerAppearanceBlueprint(active)
          ? active
          : authoredPresentation(active, null, initialGender)
      initialCandidate.current = initial
      presetDraft.current = initial.v === 7 ? initial : null
      modularDraft.current = initial.v === 6 ? initial : null
      setCandidate(initial)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Appearance settings are unavailable.')
    } finally {
      setPending(false)
    }
  }

  async function confirm() {
    if (!candidate || pending || confirmDisabled) return
    setPending(true)
    setError(null)
    try {
      await loadAppearanceCandidate(candidate)
      if (props.modular) await props.onConfirm(candidate)
      else if (candidate.v === 7) await props.onConfirm(candidate)
      dialog.current?.close()
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : 'The appearance could not be confirmed.',
      )
    } finally {
      setPending(false)
    }
  }

  function changeMode(modular: boolean) {
    if (!candidate || (candidate.v === 6) === modular) return
    setError(null)
    if (candidate.v === 7) {
      const gender = authoredCharacter(candidate.character)!.gender
      presetDraft.current = candidate
      setCandidate(
        modularDraft.current &&
          appearanceGenderForIdentity(modularDraft.current.identity) === gender
          ? modularDraft.current
          : modularAppearanceBlueprint(defaultPaintedLookForGender(gender)),
      )
    } else {
      modularDraft.current = candidate
      setCandidate(
        presetDraft.current ??
          authoredPresentation(null, null, appearanceGenderForIdentity(candidate.identity)),
      )
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        className={styles.openBuilder}
        aria-haspopup="dialog"
        onClick={() => void open()}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-labelledby={id}
        onClose={() => {
          setCandidate(null)
          trigger.current?.focus()
        }}
        onCancel={(event) => {
          if (pending) event.preventDefault()
        }}
      >
        <header className={styles.dialogHeader}>
          <h2 id={id}>Character appearance</h2>
          <button type="button" disabled={pending} onClick={() => dialog.current?.close()}>
            Close
          </button>
        </header>
        {candidate && props.modular ? (
          <div className={styles.builderModes} role="group" aria-label="Appearance builder mode">
            <button
              type="button"
              aria-pressed={candidate.v === 7}
              disabled={pending}
              onClick={() => changeMode(false)}
            >
              Painted presets
            </button>
            <button
              type="button"
              aria-pressed={candidate.v === 6}
              disabled={pending}
              onClick={() => changeMode(true)}
            >
              Customize Human
            </button>
          </div>
        ) : null}
        {candidate ? (
          <Suspense fallback={<p role="status">Preparing appearance…</p>}>
            {candidate.v === 7 ? (
              <AppearanceBuilder value={candidate} onChange={setCandidate} disabled={pending} />
            ) : (
              <ModularAppearanceBuilder
                value={candidate}
                onChange={setCandidate}
                disabled={pending}
              />
            )}
          </Suspense>
        ) : null}
        {error ? (
          <p className={styles.dialogError} role="alert">
            {error}
          </p>
        ) : null}
        <footer className={styles.dialogFooter}>
          {candidate && confirmationHint ? (
            <p className={styles.confirmationHint}>{confirmationHint}</p>
          ) : null}
          <div className={styles.dialogActions}>
            <button
              type="button"
              className={styles.resetButton}
              disabled={!candidate || pending}
              onClick={() => {
                setError(null)
                const initial = initialCandidate.current
                presetDraft.current = initial?.v === 7 ? initial : null
                modularDraft.current = initial?.v === 6 ? initial : null
                setCandidate(initial)
              }}
            >
              Reset
            </button>
            <button
              type="button"
              className={styles.confirmButton}
              disabled={!candidate || pending || confirmDisabled}
              onClick={() => void confirm()}
            >
              {pending ? 'Preparing…' : confirmLabel}
            </button>
          </div>
        </footer>
      </dialog>
    </>
  )
}
