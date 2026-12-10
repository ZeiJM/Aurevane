'use client'
import {
  defaultStarlessEffect,
  defaultInvokedEffect,
  isInvokedTag,
  isInvokedEffect,
  INVOKED_TAGS,
  isStarlessEffect,
  isStarlessTag,
} from '@aurevane/game-core/combat/combat-exclusive-tags'
import { StarlessEffectParameters } from './starless-ability-editor'
import { DamageUpTypeControls } from './damage-up-type-controls'
import { CURRENT_EFFECT_PERCENT_MAXIMUM } from '@aurevane/game-core/combat/combat-effect-percentages'
import { combatPercentageEditIsWithinBounds } from '@/lib/combat-percentage-authoring'

import type { AbilityBehavior, AbilityEffect } from '@aurevane/game-core/combat/combat-definition'
import {
  nativeCombatTagPayload,
  type CombatTagPayload,
} from '@aurevane/game-core/combat/combat-tag-registry'
import { VESPER_SUMMON_PROFILE } from '@aurevane/game-core/combat/universal-support'
import { createDefaultCombatEffect } from './skill-effect-list-editor'
import { SkillEffectEditor } from './skill-effect-editor'
import { currentTagForAuthoring } from '@/lib/combat-current-tag-authoring'
import { SummonProfileEditor } from './summon-profile-editor'
import {
  COMBAT_BONUS_STATS,
  COMBAT_BONUS_STAT_LABELS,
} from '@aurevane/game-core/combat/combat-stat-bonuses'
import { AbilityNumber, AbilitySelect } from './ability-editor-fields'
import { EffectTargetEditor } from './effect-target-editor'
import { withAuthoredEffectTarget } from '@aurevane/game-core/combat/combat-effect-target-authoring'
import styles from './combat-content-editor.module.css'

/** Authoring templates, never inferred from prose or sent directly as combat actions. */
export function defaultAbilityPayload(
  type: CombatTagPayload['type'] | 'conditional-cleanse',
): CombatTagPayload {
  if (isInvokedTag(type)) return defaultInvokedEffect(type)
  if (isStarlessTag(type)) return defaultStarlessEffect(type)
  if (type === 'stat-bonus') return { type, recipient: 'actor', stat: 'movement', amount: 1 }
  if (type === 'move') return { type, recipient: 'actor', maximumTiles: 1 }
  if (type === 'damage-bonus') return { type, recipient: 'actor', multiplierBasisPoints: 11250 }
  if (type === 'pierce')
    return { type, recipient: 'primary-unit', amount: 1, armorIgnoredBasisPoints: 2500 }
  if (type === 'summon') {
    return { type, recipient: 'selected-tile', profile: structuredClone(VESPER_SUMMON_PROFILE) }
  }
  const effect = createDefaultCombatEffect(type)
  if (effect.type === 'percentage-recovery') {
    const { percent, ...rest } = effect
    return { ...rest, percentageBasisPoints: percent * 100 }
  }
  if (effect.type === 'damage' || effect.type === 'healing') return { ...effect, amount: 1 }
  return effect
}

export function AbilityEffectEditor({
  value,
  onChange,
  behavior,
}: {
  value: AbilityEffect
  behavior?: AbilityBehavior
  onChange: (value: AbilityEffect) => void
}) {
  const payload = currentTagForAuthoring(value.payload)
  const update = (next: CombatTagPayload) => {
    if (combatPercentageEditIsWithinBounds(payload, next)) onChange({ ...value, payload: next })
  }
  let controls
  if (isInvokedEffect(payload)) return <p>{INVOKED_TAGS[payload.type].description}</p>
  if (isStarlessEffect(payload)) {
    return <StarlessEffectParameters value={payload} onChange={update} />
  }
  if (payload.type === 'move') {
    controls = (
      <>
        <AbilityNumber
          label="Move maximum tiles"
          value={payload.maximumTiles}
          min={1}
          max={20}
          onChange={(maximumTiles) => update({ ...payload, maximumTiles })}
        />
      </>
    )
  } else if (payload.type === 'stat-bonus') {
    controls = (
      <>
        <AbilitySelect
          label="Stat"
          value={payload.stat}
          options={COMBAT_BONUS_STATS}
          optionLabels={COMBAT_BONUS_STAT_LABELS}
          onChange={(stat) => update({ ...payload, stat })}
        />
        <AbilityNumber
          label="Flat stat bonus"
          value={payload.amount}
          min={1}
          max={Number.MAX_SAFE_INTEGER}
          onChange={(amount) => update({ ...payload, amount })}
        />
      </>
    )
  } else if (payload.type === 'damage-bonus') {
    controls = (
      <>
        <AbilityNumber
          label="Damage Up (%)"
          value={(payload.multiplierBasisPoints - 10000) / 100}
          max={CURRENT_EFFECT_PERCENT_MAXIMUM}
          step={0.01}
          onChange={(percent) =>
            update({ ...payload, multiplierBasisPoints: 10000 + Math.round(percent * 100) })
          }
        />
        <DamageUpTypeControls
          value={
            payload.damageTypes ?? (payload.elementFilter ? [payload.elementFilter] : undefined)
          }
          onChange={(damageTypes) => {
            const { elementFilter: previous, damageTypes: previousTypes, ...base } = payload
            void previous
            void previousTypes
            update(damageTypes === undefined ? base : { ...base, damageTypes })
          }}
        />
      </>
    )
  } else if (payload.type === 'summon') {
    controls = (
      <SummonProfileEditor
        canonical
        value={payload.profile}
        onChange={(profile) => update({ ...payload, profile })}
      />
    )
  } else {
    const native = nativeCombatTagPayload(payload)
    controls = (
      <>
        {payload.type === 'pierce' ? (
          <AbilityNumber
            label="Equipment Armor ignored (%)"
            value={payload.armorIgnoredBasisPoints / 100}
            max={CURRENT_EFFECT_PERCENT_MAXIMUM}
            step={0.01}
            onChange={(percent) =>
              update({ ...payload, armorIgnoredBasisPoints: Math.round(percent * 100) })
            }
          />
        ) : null}
        <SkillEffectEditor
          hideTarget
          value={native}
          canonicalDamage={
            payload.type === 'damage' || payload.type === 'pierce' ? payload.type : undefined
          }
          onChange={(next) => {
            if (next.type === 'percentage-recovery') {
              const { percent, ...rest } = next
              update({ ...rest, percentageBasisPoints: percent * 100 })
            } else if (payload.type === 'pierce' && next.type === 'damage') {
              const {
                piercing: _piercing,
                vengeance: _vengeance,
                shattersBarrier: _barrier,
                element: _element,
                ...rest
              } = next
              void _piercing
              void _vengeance
              void _barrier
              void _element
              update({
                ...rest,
                type: 'pierce',
                armorIgnoredBasisPoints: payload.armorIgnoredBasisPoints,
              })
            } else if (next.type === 'damage') {
              const { piercing: _piercing, shattersBarrier: _barrier, ...rest } = next
              void _piercing
              void _barrier
              update(rest)
            } else update(next)
          }}
        />
      </>
    )
  }
  return (
    <div className={styles.effectParameters}>
      {!['stat-bonus', 'weak-point', 'spike', 'ruin', 'endure', 'reversal'].includes(
        payload.type,
      ) ? (
        <EffectTargetEditor
          value={payload}
          aim={behavior?.targeting ?? undefined}
          siblings={behavior?.effects.map((row) => row.payload)}
          onChange={(target) => update(withAuthoredEffectTarget(payload, target))}
        />
      ) : null}
      {controls}
    </div>
  )
}
