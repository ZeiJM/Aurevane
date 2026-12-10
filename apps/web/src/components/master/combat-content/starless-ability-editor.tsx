'use client'

import type {
  AbilityBehavior,
  AbilityDefinition,
} from '@aurevane/game-core/combat/combat-definition'
import {
  STARLESS_PARAMETER_LABELS,
  type StarlessEffect,
  STARLESS_TAGS,
  starlessEffectDescription,
  starlessParameterMaximum,
} from '@aurevane/game-core/combat/combat-exclusive-tags'
import {
  defaultStarlessAbility,
  starlessAbilityEffect,
} from '@aurevane/game-core/combat/combat-starless-definition'
import { STARLESS_CROWN, type StarlessEyeId } from '@aurevane/game-core/content/starless-crown'
import { MasterHelp } from '../master-help'
import { AbilityCostEditor } from './ability-cost-editor'
import { AbilityNumber } from './ability-editor-fields'
import { AbilityRequirementEditor } from './ability-requirement-editor'
import styles from './combat-content-editor.module.css'

export function StarlessAbilityEditor({
  eye,
  value,
  onChange,
}: {
  eye: StarlessEyeId
  value?: AbilityDefinition
  onChange(value: AbilityDefinition): void
}) {
  const definition = value ?? defaultStarlessAbility(eye)
  const behavior = definition.behaviors[0]!
  const effect = starlessAbilityEffect(definition)
  const details = STARLESS_TAGS[effect.type]
  const targeting = behavior.targeting!
  const set = (changes: Partial<AbilityBehavior>) =>
    onChange({ ...definition, behaviors: [{ ...behavior, ...changes }] })
  return (
    <fieldset className={styles.typedGroup}>
      <legend>{STARLESS_CROWN[eye].technique}</legend>
      <p>
        {details.label}{' '}
        <MasterHelp label={details.label}>
          <p>{starlessEffectDescription(effect)}</p>
        </MasterHelp>
      </p>
      <AbilityCostEditor costs={behavior.costs} onChange={(costs) => set({ costs })} />
      <AbilityNumber
        label="Cooldown (owner turns)"
        value={behavior.cooldown?.ownerTurns ?? 0}
        max={99}
        onChange={(ownerTurns) =>
          set({ cooldown: ownerTurns ? { key: 'cast', ownerTurns } : null })
        }
      />
      <AbilityNumber
        label="Maximum uses per battle (0 for unlimited)"
        value={behavior.maximumUsesPerBattle ?? 0}
        max={99}
        onChange={(maximumUsesPerBattle) => {
          if (maximumUsesPerBattle) set({ maximumUsesPerBattle })
          else {
            const unlimited = { ...behavior }
            delete unlimited.maximumUsesPerBattle
            onChange({ ...definition, behaviors: [unlimited] })
          }
        }}
      />
      <AbilityNumber
        label="Minimum range"
        value={targeting.minimumRange}
        max={targeting.maximumRange}
        onChange={(minimumRange) => set({ targeting: { ...targeting, minimumRange } })}
      />
      <AbilityNumber
        label="Maximum range"
        value={targeting.maximumRange}
        min={targeting.minimumRange}
        max={99}
        onChange={(maximumRange) => set({ targeting: { ...targeting, maximumRange } })}
      />
      <label>
        <input
          type="checkbox"
          checked={targeting.requiresLineOfSight}
          onChange={(event) =>
            set({ targeting: { ...targeting, requiresLineOfSight: event.currentTarget.checked } })
          }
        />
        Require line of sight
      </label>
      <AbilityRequirementEditor
        value={behavior.requirements}
        behavior={behavior}
        onChange={(requirements) => set({ requirements })}
      />
      <StarlessEffectParameters
        value={effect}
        onChange={(payload) => set({ effects: [{ ...behavior.effects[0]!, payload }] })}
      />
    </fieldset>
  )
}

export function StarlessEffectParameters({
  value,
  onChange,
}: {
  value: StarlessEffect
  onChange(value: StarlessEffect): void
}) {
  const numbers = value as unknown as Readonly<Record<string, number>>
  return Object.keys(STARLESS_TAGS[value.type].parameters).map((name) => {
    const divisor = name.endsWith('BasisPoints') ? 100 : 1
    return (
      <AbilityNumber
        key={name}
        label={STARLESS_PARAMETER_LABELS[name]!}
        value={numbers[name]! / divisor}
        min={1 / divisor}
        max={starlessParameterMaximum(name) / divisor}
        step={1 / divisor}
        onChange={(amount) => onChange({ ...value, [name]: Math.round(amount * divisor) })}
      />
    )
  })
}
