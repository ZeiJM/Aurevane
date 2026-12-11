'use client'

import {
  defaultIncarnationAbility,
  IMPLEMENTED_INCARNATIONS,
  type ImplementedIncarnationId,
} from '@aurevane/game-core/combat/combat-incarnation-definitions'
import {
  incarnationPresentation,
  INCARNATION_ROSTER,
} from '@aurevane/game-core/content/incarnation-roster'
import type { AbilityBehavior } from '@aurevane/game-core/combat/combat-definition'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import { BattleInfoPopover } from '@/components/battle/battle-info-popover'
import { InterfaceIcon } from '@/components/interface-icon'
import { incarnationAbilityArt } from '@/media/incarnation-art'
import type { PublishedIncarnation } from '@/server/character/incarnation-store'
import { AbilityParameters } from './ability-parameters'
import { abilityBehaviorInformation } from './ability-detail-presentation'
import { LockedAttunementCard } from './locked-attunement-card'
import { useSkillEffectTimingPolicy } from './skill-effect-timing-context'
import styles from './character-arsenal-shell.module.css'

function PowerParameters({ behavior }: { behavior: AbilityBehavior }) {
  const timingPolicy = useSkillEffectTimingPolicy()
  return <AbilityParameters report={abilityBehaviorInformation(behavior, { timingPolicy })} />
}

export function NexusIncarnation({
  characterId,
  initialIncarnation,
  canChoose,
}: {
  characterId: string
  initialIncarnation: PublishedIncarnation | null
  canChoose: boolean
}) {
  const [selected, setSelected] = useState<ImplementedIncarnationId | null>(null)
  const [dropdown, setDropdown] = useState<'above' | 'below' | null>(null)
  const [pending, setPending] = useState(false)
  const saving = useRef(false)
  const [error, setError] = useState<string | null>(null)
  const picker = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const incarnation = selected
    ? { id: selected, definition: defaultIncarnationAbility(selected), presentation: undefined }
    : initialIncarnation
  const name = incarnation
    ? (incarnation.presentation?.name ?? INCARNATION_ROSTER[incarnation.id].name)
    : null

  useEffect(() => {
    if (!dropdown) return
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !picker.current?.contains(event.target)) setDropdown(null)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [dropdown])

  async function select(id: ImplementedIncarnationId) {
    if (saving.current) return
    saving.current = true
    setPending(true)
    setError(null)
    try {
      const response = await fetch('/api/character/incarnation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characterId, id }),
      })
      const result = await response.json()
      if (!response.ok || result.id !== id)
        throw new Error(result.error?.message ?? 'Could not switch Incarnations.')
      setSelected(id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not switch Incarnations.')
    } finally {
      if (picker.current?.contains(document.activeElement)) trigger.current?.focus()
      setDropdown(null)
      saving.current = false
      setPending(false)
    }
  }

  return (
    <>
      <header className={styles.sectionHeading}>
        <div
          className={styles.incarnationPicker}
          ref={picker}
          onBlur={(event) => {
            if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
              setDropdown(null)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !dropdown) return
            event.preventDefault()
            setDropdown(null)
            trigger.current?.focus()
          }}
        >
          <span aria-hidden="true">✦</span>
          <h2 id="nexus-power-heading">
            {canChoose ? (
              <button
                ref={trigger}
                className={styles.incarnationTrigger}
                type="button"
                aria-expanded={Boolean(dropdown)}
                aria-controls="nexus-incarnation-choices"
                onClick={(event) => {
                  const { top, bottom } = event.currentTarget.getBoundingClientRect()
                  const roomBelow = window.innerHeight - bottom
                  const dropdownHeight = Math.min(window.innerHeight * 0.45, 336)
                  setDropdown(
                    dropdown ? null : roomBelow < Math.min(top, dropdownHeight) ? 'above' : 'below',
                  )
                }}
              >
                <span>Incarnation: {name ?? 'None'}</span>
                <InterfaceIcon name="chevron" />
              </button>
            ) : (
              <>Incarnation{name ? `: ${name}` : ''}</>
            )}
          </h2>
          {canChoose ? (
            <ul
              id="nexus-incarnation-choices"
              className={styles.incarnationChoices}
              data-side={dropdown}
              hidden={!dropdown}
            >
              {IMPLEMENTED_INCARNATIONS.map((id) => (
                <li key={id}>
                  <button
                    type="button"
                    aria-disabled={pending || undefined}
                    aria-pressed={incarnation?.id === id}
                    onClick={() => void select(id)}
                  >
                    {incarnation?.id === id ? name : INCARNATION_ROSTER[id].name}
                    {incarnation?.id === id ? <span aria-hidden="true">✓</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </header>
      {pending ? (
        <p className={styles.incarnationFeedback} role="status">
          Switching Incarnation…
        </p>
      ) : null}
      {error ? (
        <p className={styles.incarnationFeedback} role="alert">
          {error}
        </p>
      ) : null}
      <section aria-label="Incarnation" className={styles.attunementGrid}>
        {incarnation ? (
          incarnation.definition.behaviors
            .filter((row) => ['ascension', 'severence', 'severence-earth'].includes(row.id))
            .map((behavior) => {
              const display = incarnationPresentation(
                `incarnation.${incarnation.id}`,
                behavior.id,
                incarnation.presentation,
              )!
              const state = display.family === 'ascension' ? 'Ascension' : 'Severence'
              const artwork = incarnationAbilityArt(display.artId)
              return (
                <article
                  className={styles.attunementCard}
                  data-soul-state={display.family}
                  key={`${incarnation.id}:${behavior.id}`}
                >
                  <BattleInfoPopover
                    label={`Preview ${state}: ${display.name}`}
                    title={display.name}
                    className={styles.attunementPreviewAnchor}
                    hover
                    trigger={
                      <span className={styles.attunementArt} data-gameplay-art="incarnation">
                        {artwork ? (
                          <Image src={artwork} width={160} height={160} unoptimized alt="" />
                        ) : null}
                      </span>
                    }
                  >
                    <PowerParameters behavior={behavior} />
                  </BattleInfoPopover>
                  <div>
                    <strong>{display.name}</strong>
                    <b className={styles.incarnationState}>{state}</b>
                  </div>
                </article>
              )
            })
        ) : (
          <>
            <LockedAttunementCard
              label="Ascension"
              reason={
                canChoose
                  ? 'Choose an Incarnation to unlock Ascension.'
                  : 'Requires a bound Incarnation.'
              }
            />
            <LockedAttunementCard
              label="Severence"
              reason={
                canChoose
                  ? 'Choose an Incarnation to unlock Severence.'
                  : 'Requires a bound Incarnation.'
              }
            />
          </>
        )}
      </section>
    </>
  )
}
