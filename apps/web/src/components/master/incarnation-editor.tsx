'use client'

import { useState } from 'react'
import {
  INCARNATION_ASCENSION_VARIANTS,
  INCARNATION_CUE_VARIANTS,
  INCARNATION_PORTRAIT_VARIANTS,
  INCARNATION_ROSTER,
  INCARNATION_SEVERENCE_VARIANTS,
  type AuthoredIncarnationPresentation,
} from '@aurevane/game-core/content/incarnation-roster'
import {
  defaultIncarnationAbility,
  IMPLEMENTED_INCARNATIONS,
  isImplementedIncarnationId,
  type ImplementedIncarnationId,
} from '@aurevane/game-core/combat/combat-incarnation-definitions'
import { INVOKED_TAGS, isInvokedEffect } from '@aurevane/game-core/combat/combat-exclusive-tags'
import type {
  AbilityBehavior,
  AbilityDefinition,
} from '@aurevane/game-core/combat/combat-definition'
import { AbilityNumber } from './combat-content/ability-editor-fields'
import { AbilityRequirementEditor } from './combat-content/ability-requirement-editor'
import { IncarnationReport } from '@/components/character/incarnation-report'
import type { IncarnationPublication } from '@/server/character/incarnation-store'
import styles from './combat-content/combat-content-editor.module.css'

async function submit(
  input: object,
): Promise<{ record?: IncarnationPublication; draft?: IncarnationPublication }> {
  const response = await fetch('/api/master/incarnations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  })
  const result = await response.json()
  if (!response.ok)
    throw new Error(
      result.message ?? result.error?.message ?? 'Could not save Incarnation changes.',
    )
  return result
}
function readableParameter(name: string) {
  if (name === 'footprintWidth') return 'Footprint width (tiles)'
  if (name === 'minimumDurationTurns') return 'Minimum coverage (owner turns)'
  return name.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())
}

function IncarnationMediaSelect({
  label,
  value,
  variants,
  onChange,
}: {
  label: string
  value: string | undefined
  variants: readonly (readonly [string, string])[]
  onChange(value: string | undefined): void
}) {
  return (
    <label>
      {label}{' '}
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.currentTarget.value || undefined)}
      >
        <option value="">Original asset</option>
        {variants.map(([key, title]) => (
          <option key={key} value={key}>
            {title}
          </option>
        ))}
      </select>
    </label>
  )
}

export function IncarnationEditor({
  initialVersions,
  initialDrafts = [],
}: {
  initialVersions: IncarnationPublication[]
  initialDrafts?: IncarnationPublication[]
}) {
  const [versions, setVersions] = useState(initialVersions)
  const [drafts, setDrafts] = useState(initialDrafts)
  const [id, setId] = useState<ImplementedIncarnationId>('timevault')
  const current = versions.find((entry) => entry.id === id)
  const savedDraft = drafts.find(
    (entry) => entry.id === id && entry.version === (current?.version ?? 0),
  )
  const initial =
    initialDrafts.find(
      (entry) =>
        entry.id === 'timevault' &&
        entry.version === (initialVersions.find((row) => row.id === 'timevault')?.version ?? 0),
    ) ?? initialVersions.find((entry) => entry.id === 'timevault')
  const [draft, setDraft] = useState<AbilityDefinition>(
    () => initial?.definition ?? defaultIncarnationAbility('timevault'),
  )
  const [enabled, setEnabled] = useState(initial?.enabled ?? true)
  const [presentation, setPresentation] = useState<AuthoredIncarnationPresentation>(
    initial?.presentation ?? {},
  )
  const [characterId, setCharacterId] = useState('')
  const [grantVersion, setGrantVersion] = useState<number | null>(null)
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const history = versions.filter((row) => row.id === id)
  const update = (behavior: AbilityBehavior) =>
    setDraft((old) => ({
      ...old,
      behaviors: old.behaviors.map((row) => {
        if (row.id === behavior.id) return behavior
        if (row.id === `${behavior.id}-vertical`) return { ...behavior, id: row.id }
        if (row.cooldown && behavior.cooldown?.key === row.cooldown.key)
          return { ...row, cooldown: behavior.cooldown }
        return row
      }),
    }))
  const run = async (command: object) => {
    setSaving(true)
    setNotice('')
    try {
      const result = await submit(command)
      if (result.record) {
        setVersions((old) => [result.record!, ...old])
        setGrantVersion(null)
        setNotice(`Published version ${result.record.version}.`)
      } else if (result.draft) {
        setDrafts((old) => [result.draft!, ...old.filter((entry) => entry.id !== result.draft!.id)])
        setNotice('Draft saved.')
      } else setNotice('Character binding updated.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not save Incarnation changes.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <section className={styles.typedGroup}>
      <label>
        Incarnation{' '}
        <select
          value={id}
          disabled={saving}
          onChange={(event) => {
            const next = event.currentTarget.value
            if (!isImplementedIncarnationId(next)) return
            const published = versions.find((entry) => entry.id === next)
            const draft = drafts.find(
              (entry) => entry.id === next && entry.version === (published?.version ?? 0),
            )
            setId(next)
            setEnabled(draft?.enabled ?? published?.enabled ?? true)
            setDraft(draft?.definition ?? published?.definition ?? defaultIncarnationAbility(next))
            setPresentation(draft?.presentation ?? published?.presentation ?? {})
            setGrantVersion(null)
          }}
        >
          {IMPLEMENTED_INCARNATIONS.map((key) => (
            <option key={key} value={key}>
              {INCARNATION_ROSTER[key].name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className={styles.typedGroup} disabled={saving}>
        <legend>Identity and media</legend>
        <label>
          Display name{' '}
          <input
            maxLength={80}
            value={presentation.name ?? ''}
            placeholder={INCARNATION_ROSTER[id].name}
            onChange={(event) =>
              setPresentation({ ...presentation, name: event.currentTarget.value || undefined })
            }
          />
        </label>
        <label>
          Lore{' '}
          <textarea
            rows={3}
            maxLength={800}
            value={presentation.lore ?? ''}
            placeholder={INCARNATION_ROSTER[id].lore}
            onChange={(event) =>
              setPresentation({ ...presentation, lore: event.currentTarget.value || undefined })
            }
          />
        </label>
        <IncarnationMediaSelect
          label="Identity portrait"
          value={presentation.portrait}
          variants={INCARNATION_PORTRAIT_VARIANTS}
          onChange={(portrait) => setPresentation({ ...presentation, portrait })}
        />
        {(
          [
            'ascension',
            'severence',
            ...('alternate' in INCARNATION_ROSTER[id] ? ['severence-earth' as const] : []),
          ] as const
        ).map((slot) => (
          <fieldset key={slot}>
            <legend>
              {slot === 'ascension'
                ? 'Ascension'
                : slot === 'severence-earth'
                  ? 'Severence · Earth'
                  : 'Severence'}
            </legend>
            <IncarnationMediaSelect
              label="Artwork"
              value={presentation.artwork?.[slot]}
              variants={
                slot === 'ascension'
                  ? INCARNATION_ASCENSION_VARIANTS
                  : INCARNATION_SEVERENCE_VARIANTS
              }
              onChange={(artwork) =>
                setPresentation({
                  ...presentation,
                  artwork: { ...presentation.artwork, [slot]: artwork },
                })
              }
            />
            <IncarnationMediaSelect
              label="Sound cue"
              value={presentation.sounds?.[slot]}
              variants={INCARNATION_CUE_VARIANTS}
              onChange={(sound) =>
                setPresentation({
                  ...presentation,
                  sounds: { ...presentation.sounds, [slot]: sound },
                })
              }
            />
          </fieldset>
        ))}
        <IncarnationMediaSelect
          label="Soul Reversal sound cue"
          value={presentation.sounds?.['soul-reversal']}
          variants={INCARNATION_CUE_VARIANTS}
          onChange={(sound) =>
            setPresentation({
              ...presentation,
              sounds: { ...presentation.sounds, 'soul-reversal': sound },
            })
          }
        />
      </fieldset>
      {draft.behaviors
        .filter((row) => row.id !== 'soul-reversal' && !row.id.endsWith('-vertical'))
        .map((behavior) => (
          <fieldset key={behavior.id} className={styles.typedGroup} disabled={saving}>
            <legend>
              {behavior.id === 'ascension'
                ? 'Ascension'
                : behavior.id === 'severence-earth'
                  ? 'Severence · Earth'
                  : 'Severence'}
            </legend>
            <AbilityRequirementEditor
              value={behavior.requirements}
              behavior={behavior}
              allowedSubjects={['owner', 'selected']}
              onChange={(requirements) => update({ ...behavior, requirements })}
            />
            {behavior.targeting?.kind === 'unit' ? (
              <>
                <AbilityNumber
                  label="Maximum range"
                  min={behavior.targeting.minimumRange}
                  max={99}
                  value={behavior.targeting.maximumRange}
                  onChange={(maximumRange) =>
                    update({ ...behavior, targeting: { ...behavior.targeting!, maximumRange } })
                  }
                />
                <label>
                  <input
                    type="checkbox"
                    checked={behavior.targeting.requiresLineOfSight}
                    onChange={(event) =>
                      update({
                        ...behavior,
                        targeting: {
                          ...behavior.targeting!,
                          requiresLineOfSight: event.currentTarget.checked,
                        },
                      })
                    }
                  />{' '}
                  Requires line of sight
                </label>
              </>
            ) : null}
            <AbilityNumber
              label="Cooldown (owner turns)"
              min={1}
              max={99}
              value={behavior.cooldown?.ownerTurns ?? 99}
              onChange={(ownerTurns) =>
                update({
                  ...behavior,
                  cooldown: { key: behavior.cooldown?.key ?? behavior.id, ownerTurns },
                })
              }
            />
            {behavior.effects.map((effect) => {
              const payload = effect.payload
              if (!isInvokedEffect(payload)) return null
              return (
                <fieldset key={effect.id}>
                  <legend>{INVOKED_TAGS[payload.type].label}</legend>
                  <p>{INVOKED_TAGS[payload.type].description}</p>
                  {Object.keys(INVOKED_TAGS[payload.type].parameters)
                    .filter(
                      (name) => payload.type !== 'invoked-steady-state' || name !== 'durationTurns',
                    )
                    .map((name) => (
                      <AbilityNumber
                        key={name}
                        label={readableParameter(name)}
                        value={
                          (payload as unknown as Record<string, number>)[name] ??
                          (name === 'footprintWidth' ? 2 : name === 'minimumDurationTurns' ? 0 : 1)
                        }
                        min={
                          name === 'chambers' || name === 'footprintWidth'
                            ? 2
                            : name === 'minimumDurationTurns' ||
                                (name === 'availableAp' && payload.type === 'invoked-ap-debt')
                              ? 0
                              : 1
                        }
                        max={
                          name === 'footprintWidth'
                            ? 3
                            : name === 'multiplierBasisPoints'
                              ? 30000
                              : name.endsWith('BasisPoints')
                                ? 10000
                                : name === 'chambers'
                                  ? 8
                                  : name === 'availableAp' && payload.type === 'invoked-ap-refresh'
                                    ? 200
                                    : 99
                        }
                        onChange={(value) =>
                          update({
                            ...behavior,
                            effects: behavior.effects.map((row) =>
                              row.id === effect.id
                                ? { ...row, payload: { ...payload, [name]: value } }
                                : row,
                            ),
                          })
                        }
                      />
                    ))}
                </fieldset>
              )
            })}
          </fieldset>
        ))}
      <label>
        <input
          type="checkbox"
          checked={enabled}
          disabled={saving}
          onChange={(event) => setEnabled(event.currentTarget.checked)}
        />{' '}
        Enabled for new battles
      </label>
      <button
        type="button"
        disabled={
          saving ||
          (savedDraft?.definition === draft &&
            savedDraft.presentation === presentation &&
            savedDraft.enabled === enabled)
        }
        onClick={() =>
          void run({
            kind: 'save-draft',
            id,
            definition: draft,
            presentation,
            expectedVersion: current?.version ?? 0,
            enabled,
          })
        }
      >
        Save draft
      </button>
      <button
        type="button"
        disabled={saving}
        onClick={() =>
          void run({
            kind: 'publish',
            id,
            definition: draft,
            presentation,
            expectedVersion: current?.version ?? 0,
            enabled,
          })
        }
      >
        Publish version
      </button>
      <IncarnationReport incarnationId={id} definition={draft} presentation={presentation} />
      <section aria-label="Published versions and test grants">
        <label>
          Published version{' '}
          <select
            value={grantVersion ?? current?.version ?? ''}
            disabled={saving}
            onChange={(event) => setGrantVersion(Number(event.currentTarget.value))}
          >
            {!history.length ? <option value="">No published version</option> : null}
            {history.map((row) => (
              <option key={row.version} value={row.version}>
                {row.version}
                {row.enabled ? '' : ' · Disabled'}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          disabled={saving || !history.length}
          onClick={() => {
            const selected = history.find(
              (row) => row.version === (grantVersion ?? current?.version),
            )
            if (selected) {
              setDraft(selected.definition)
              setEnabled(selected.enabled)
            }
          }}
        >
          Load version
        </button>
        <label>
          Character ID{' '}
          <input
            value={characterId}
            disabled={saving}
            autoComplete="off"
            onChange={(event) => setCharacterId(event.currentTarget.value)}
          />
        </label>
        <button
          type="button"
          disabled={saving || !characterId || !history.length || !current?.enabled}
          onClick={() =>
            void run({ kind: 'assign', id, characterId, version: grantVersion ?? current?.version })
          }
        >
          Bind to character
        </button>
        <button
          type="button"
          disabled={saving || !characterId}
          onClick={() => void run({ kind: 'assign', id: null, characterId })}
        >
          Clear binding
        </button>
      </section>
      {notice ? <p role="status">{notice}</p> : null}
    </section>
  )
}
