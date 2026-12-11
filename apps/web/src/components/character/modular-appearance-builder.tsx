'use client'

import { useEffect, useMemo, useState } from 'react'
import { PORTRAIT_FACES, portraitFace } from '@/appearance/appearance-face-catalog'
import {
  appearanceGenderForIdentity,
  hairstyleAvailableForGender,
} from '@/appearance/appearance-gender'
import {
  compileAppearanceManifest,
  modularAppearanceBlueprint,
  type ModularAppearanceBlueprint,
} from '@/appearance/appearance-manifest'
import {
  PAINTED_PLAYER_FIELDS,
  PAINTED_WARDROBE_LABELS,
  type PaintedPlayerLook,
} from '@/appearance/appearance-painted-wardrobe'
import { wearCore4CharacterDesign } from '@/appearance/core4-character-layers'
import { loadAppearanceCandidate } from './appearance-preview-assets'
import { AppearancePortraitPreview, PosePreview } from './appearance-preview-media'
import styles from './appearance-builder.module.css'

const groups = [
  {
    title: 'Face and hair',
    fields: ['skinTone', 'hairstyle', 'hairDye', 'eyeColor', 'facialHair'],
  },
  { title: 'Clothing', fields: ['bodyFrame', 'outerwear', 'clothColor', 'gear', 'gearColor'] },
  { title: 'Accessories', fields: ['headwear', 'headColor', 'facewear', 'faceColor', 'backdrop'] },
] as const

type StudioField = (typeof groups)[number]['fields'][number]
const dyeSlot = {
  clothColor: 'outerwear',
  gearColor: 'gear',
  headColor: 'headwear',
  faceColor: 'facewear',
} as const satisfies Partial<Record<StudioField, keyof PaintedPlayerLook>>

export function ModularAppearanceBuilder({
  value,
  onChange,
  disabled,
}: {
  value: ModularAppearanceBlueprint
  onChange: (next: ModularAppearanceBlueprint) => void
  disabled: boolean
}) {
  const manifest = useMemo(() => compileAppearanceManifest(value), [value])
  const [preview, setPreview] = useState(manifest)
  const [failed, setFailed] = useState<string>()

  useEffect(() => {
    if (preview.id === manifest.id) return
    let current = true
    const timer = window.setTimeout(() => {
      void loadAppearanceCandidate(value).then(
        (ready) => {
          if (current) setPreview(ready)
        },
        () => {
          if (current) setFailed(manifest.id)
        },
      )
    }, 160)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [manifest.id, preview.id, value])

  const gender = appearanceGenderForIdentity(value.identity)
  const faces = PORTRAIT_FACES.filter(({ rig }) => appearanceGenderForIdentity(rig) === gender)
  const change = <Field extends StudioField>(field: Field, choice: PaintedPlayerLook[Field]) =>
    onChange(modularAppearanceBlueprint(wearCore4CharacterDesign(value, field, choice)))

  return (
    <div className={`${styles.builder} ${styles.modularBuilder}`}>
      <div
        className={styles.preview}
        data-appearance-preview
        aria-busy={preview.id !== manifest.id && failed !== manifest.id}
      >
        <figure className={styles.modularPortrait}>
          <AppearancePortraitPreview manifest={preview} />
          <figcaption>Portrait</figcaption>
        </figure>
        <div className={styles.modularPoses} role="group" aria-label="Gameplay previews">
          <PosePreview manifest={preview} size={74} facing="south" pose="walk" label="World" />
          <PosePreview
            manifest={preview}
            size={78}
            facing="east"
            pose="idle"
            label="Battle"
            animateIdle
          />
        </div>
        {failed === manifest.id && preview.id !== manifest.id ? (
          <p role="status">This preview could not load. Change an option to try again.</p>
        ) : null}
      </div>
      <div className={styles.controls}>
        {groups.map(({ title, fields }, index) => (
          <fieldset className={styles.modularParts} key={title} disabled={disabled}>
            <legend>{title}</legend>
            <div className={styles.fields}>
              {index === 0 ? (
                <label>
                  <span>Face</span>
                  <select
                    value={value.faceId ?? `fit${value.identity}`}
                    onChange={(event) => {
                      const face = portraitFace(event.currentTarget.value)
                      if (face) {
                        onChange(
                          modularAppearanceBlueprint({
                            ...value,
                            identity: face.rig,
                            faceId: face.id,
                          }),
                        )
                      }
                    }}
                  >
                    {faces.map(({ id, name }) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              {fields.map((field) => {
                if (field === 'facialHair' && gender === 'feminine') return null
                const source = field in dyeSlot ? dyeSlot[field as keyof typeof dyeSlot] : null
                const options = Object.entries(PAINTED_PLAYER_FIELDS[field]).filter(
                  ([key]) =>
                    field !== 'hairstyle' ||
                    hairstyleAvailableForGender(key as PaintedPlayerLook['hairstyle'], gender),
                )
                return (
                  <label key={field}>
                    <span>
                      {field === 'backdrop' ? 'Portrait setting' : PAINTED_WARDROBE_LABELS[field]}
                    </span>
                    <select
                      value={value[field] ?? 'none'}
                      disabled={source !== null && value[source] === 'none'}
                      onChange={(event) =>
                        change(field, event.currentTarget.value as PaintedPlayerLook[StudioField])
                      }
                    >
                      {options.map(([key, option]) => (
                        <option key={key} value={key}>
                          {typeof option === 'string' ? option : option.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )
              })}
            </div>
          </fieldset>
        ))}
      </div>
    </div>
  )
}
