'use client'

import {
  CHARACTER_ATTRIBUTE_IDS,
  type CharacterAttributeId,
  type CharacterAttributes,
} from '@aurevane/game-core/character/creation'
import type {
  DerivedStatId,
  DerivedStatSnapshot,
  DerivedStatValue,
} from '@aurevane/game-core/character/derived-stats'
import {
  ATTRIBUTE_PROFILE_HELP,
  DERIVED_STAT_PROFILE_HELP,
} from '@aurevane/game-core/character/profile-stat-content'
import Image from 'next/image'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { InterfaceIcon } from '@/components/interface-icon'

import { equippedStatValue, type EquipmentStatBonus } from '@/lib/items/equipment-stat-presentation'
import styles from './character-profile-details.module.css'

interface CharacterProfileDetailsProps {
  equipmentBonuses?: readonly EquipmentStatBonus[] | null
  presentationLabel: string
  buildTypeLabel: 'Resonance Build' | 'Essence Build'
  cycleNumber: number
  attributes: CharacterAttributes
  derived: DerivedStatSnapshot
  attributeResetControl?: ReactNode
}

export interface ProfileDetailContent {
  title: string
  eyebrow: string
  body: string
  equipmentSources?: readonly { item: string; value: string; amount: number }[]
}

type Detail = (ProfileDetailContent & { anchor: Element; focusPopover: boolean }) | null

const attributeLabels: Readonly<Record<CharacterAttributeId, string>> = {
  might: 'Might',
  finesse: 'Finesse',
  vitality: 'Vitality',
  agility: 'Agility',
  intellect: 'Intellect',
  resolve: 'Resolve',
}

const attributeDescriptions: Readonly<Record<CharacterAttributeId, string>> = {
  might: 'Force that breaks. Courage that leads.',
  finesse: 'Precision in motion. Mastery in detail.',
  vitality: 'Endurance through all things.',
  agility: 'Swiftness creates new paths.',
  intellect: 'Knowledge reveals the unseen.',
  resolve: 'A steady heart defies the void.',
}

const factIconSources = {
  gender: '/media/profile/gender.svg',
  rekindling: '/media/profile/rekindling.svg',
} as const

const ATTRIBUTE_COLORS: Readonly<
  Record<CharacterAttributeId, { solid: string; tint: string; soft: string }>
> = {
  might: { solid: '#b83a36', tint: 'rgba(184, 58, 54, 0.18)', soft: 'rgba(184, 58, 54, 0.08)' },
  finesse: {
    solid: '#53687d',
    tint: 'rgba(83, 104, 125, 0.17)',
    soft: 'rgba(83, 104, 125, 0.07)',
  },
  vitality: {
    solid: '#26874d',
    tint: 'rgba(38, 135, 77, 0.17)',
    soft: 'rgba(38, 135, 77, 0.07)',
  },
  agility: {
    solid: '#b7862f',
    tint: 'rgba(183, 134, 47, 0.18)',
    soft: 'rgba(183, 134, 47, 0.07)',
  },
  intellect: {
    solid: '#7648a8',
    tint: 'rgba(118, 72, 168, 0.17)',
    soft: 'rgba(118, 72, 168, 0.07)',
  },
  resolve: {
    solid: '#2872a8',
    tint: 'rgba(40, 114, 168, 0.17)',
    soft: 'rgba(40, 114, 168, 0.07)',
  },
}

const ATTRIBUTE_STAT_GROUPS: Readonly<Record<CharacterAttributeId, readonly DerivedStatId[]>> = {
  might: ['physicalPower'],
  finesse: ['accuracy', 'criticalChance'],
  vitality: ['maxHp', 'armor'],
  agility: ['initiative', 'movement', 'jump', 'evasion'],
  intellect: ['maxMp', 'mysticPower'],
  resolve: ['ward', 'statusResistance'],
}

const statGlyphs: Readonly<Record<DerivedStatId, string>> = {
  maxHp: '♥',
  maxMp: '◇',
  physicalPower: '⚔',
  mysticPower: '◉',
  armor: '⬟',
  ward: '◇',
  accuracy: '◎',
  evasion: '↗',
  criticalChance: '✷',
  initiative: '⌛',
  movement: '⌁',
  jump: '⇈',
  statusResistance: '❄',
}

function AttributeChart({ attributes }: { attributes: CharacterAttributes }) {
  const values = CHARACTER_ATTRIBUTE_IDS.map((id) => attributes[id])
  const scale = Math.max(10, Math.ceil(Math.max(...values) / 10) * 10)
  const point = (index: number, radius: number) => {
    const angle = (index * Math.PI) / 3 - Math.PI / 2
    return [110 + Math.cos(angle) * radius, 96 + Math.sin(angle) * radius] as const
  }
  const polygon = (radius: number) =>
    values.map((_, index) => point(index, radius).join(',')).join(' ')

  return (
    <figure className={styles.attributeChart} aria-hidden="true">
      <svg viewBox="0 0 220 192" focusable="false">
        {[0.25, 0.5, 0.75, 1].map((fraction) => (
          <polygon key={fraction} points={polygon(65 * fraction)} />
        ))}
        {CHARACTER_ATTRIBUTE_IDS.map((id, index) => {
          const [x, y] = point(index, 65)
          const [labelX, labelY] = point(index, 82)
          return (
            <g key={id}>
              <line x1={110} y1={96} x2={x} y2={y} />
              <text x={labelX} y={labelY} dominantBaseline="central" textAnchor="middle">
                {attributeLabels[id].slice(0, 3).toUpperCase()}
              </text>
            </g>
          )
        })}
        <polygon
          className={styles.chartValues}
          points={values
            .map((value, index) => point(index, (65 * value) / scale).join(','))
            .join(' ')}
        />
        {CHARACTER_ATTRIBUTE_IDS.map((id, index) => {
          const [cx, cy] = point(index, (65 * attributes[id]) / scale)
          return <circle key={id} cx={cx} cy={cy} r={2.5} />
        })}
      </svg>
      <figcaption>Scale 0–{scale}</figcaption>
    </figure>
  )
}

export function CharacterProfileDetails({
  presentationLabel,
  buildTypeLabel,
  cycleNumber,
  attributes,
  derived,
  attributeResetControl,
  equipmentBonuses,
}: CharacterProfileDetailsProps) {
  const [detail, setDetail] = useState<Detail>(null)
  const [popoverPosition, setPopoverPosition] = useState<{ top: number; left: number } | null>(null)
  const popoverRef = useRef<HTMLElement>(null)
  const popoverIsPositioned = popoverPosition !== null

  function openDetail(anchor: Element, content: ProfileDetailContent, focusPopover = true) {
    setPopoverPosition(null)
    setDetail({ ...content, anchor, focusPopover })
  }

  useEffect(() => {
    if (!detail) return
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !popoverRef.current?.contains(event.target)) {
        setDetail(null)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDetail(null)
        if (detail.anchor instanceof HTMLElement || detail.anchor instanceof SVGElement) {
          detail.anchor.focus({ preventScroll: true })
        }
      }
    }
    document.addEventListener('pointerdown', closeOnOutside, true)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutside, true)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [detail])

  useEffect(() => {
    if (detail?.focusPopover && popoverIsPositioned)
      popoverRef.current?.focus({ preventScroll: true })
  }, [detail, popoverIsPositioned])

  useEffect(() => {
    if (!detail) return
    const placePopover = () => {
      const popover = popoverRef.current
      if (!popover || !document.documentElement.contains(detail.anchor)) return

      const anchorRect = detail.anchor.getBoundingClientRect()
      const popoverRect = popover.getBoundingClientRect()
      const inset = 12
      const gap = 8
      let left = anchorRect.left + anchorRect.width / 2 - popoverRect.width / 2
      left = Math.min(
        Math.max(inset, left),
        Math.max(inset, document.documentElement.clientWidth - popoverRect.width - inset),
      )

      let top = anchorRect.bottom + gap
      if (top + popoverRect.height > window.innerHeight - inset) {
        top = Math.max(inset, anchorRect.top - popoverRect.height - gap)
      }
      setPopoverPosition({ top, left })
    }

    const frame = window.requestAnimationFrame(placePopover)
    window.addEventListener('resize', placePopover)
    window.addEventListener('scroll', placePopover, true)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('resize', placePopover)
      window.removeEventListener('scroll', placePopover, true)
    }
  }, [detail])

  return (
    <div className={styles.details}>
      <div
        className={styles.identityFacts}
        data-profile-facts
        aria-label="Character identity details"
      >
        <div className={styles.identityFact} data-profile-fact>
          <span className={styles.factGlyph} aria-hidden="true">
            <Image
              className={styles.factIcon}
              src={factIconSources.gender}
              width={96}
              height={96}
              sizes="2rem"
              alt=""
            />
          </span>
          <span className={styles.factCopy}>
            <small>Gender</small>
            <strong>{presentationLabel}</strong>
          </span>
        </div>
        <div className={styles.identityFact} data-profile-fact data-build-type={buildTypeLabel}>
          <span className={`${styles.factGlyph} ${styles.buildGlyph}`} aria-hidden="true">
            <span>{buildTypeLabel === 'Resonance Build' ? '∞' : '✦'}</span>
          </span>
          <span className={styles.factCopy}>
            <small>Build Type</small>
            <strong>{buildTypeLabel}</strong>
          </span>
        </div>
        <button
          type="button"
          className={styles.identityFact}
          data-profile-fact
          onClick={(event) =>
            openDetail(event.currentTarget, {
              eyebrow: 'Rekindling record',
              title: `Rekindling Cycle ${cycleNumber}`,
              body: 'A Rekindling Cycle is the numbered era of this character’s long-term progression record. It preserves history across later Rekindlings without mixing separate progression eras.',
            })
          }
        >
          <span className={styles.factGlyph} aria-hidden="true">
            <Image
              className={styles.factIcon}
              src={factIconSources.rekindling}
              width={96}
              height={96}
              sizes="2rem"
              alt=""
            />
          </span>
          <span className={`${styles.factCopy} ${styles.cycleCopy}`}>
            <small>Rekindling Cycle</small>
            <strong>{cycleNumber}</strong>
          </span>
        </button>
      </div>

      <section className={styles.section} data-profile-section aria-labelledby="attributes-title">
        <header className={styles.sectionHeader} data-profile-section-header>
          <div className={styles.sectionTitleLine}>
            <span className={styles.sectionMarker} aria-hidden="true">
              ✧
            </span>
            <div>
              <h2 id="attributes-title">Core Stats</h2>
            </div>
            <i aria-hidden="true" />
          </div>
          {attributeResetControl ? (
            <div className={styles.headerReset} data-profile-reset-control>
              {attributeResetControl}
            </div>
          ) : null}
        </header>

        <div className={styles.attributeOverview}>
          <AttributeChart attributes={attributes} />
          <div className={styles.attributeList}>
            {CHARACTER_ATTRIBUTE_IDS.map((attributeId) => {
              const color = ATTRIBUTE_COLORS[attributeId]
              const style = {
                '--attribute-color': color.solid,
                '--attribute-tint': color.tint,
                '--attribute-soft': color.soft,
              } as CSSProperties
              return (
                <button
                  key={attributeId}
                  type="button"
                  data-testid={`profile-attribute-${attributeId}`}
                  data-attribute={attributeId}
                  style={style}
                  onClick={(event) =>
                    openDetail(event.currentTarget, {
                      eyebrow: 'Core attribute',
                      title: attributeLabels[attributeId],
                      body: ATTRIBUTE_PROFILE_HELP[attributeId],
                    })
                  }
                >
                  <span className={styles.attributeGlyph} aria-hidden="true">
                    <InterfaceIcon name={attributeId} className={styles.attributeIcon} />
                  </span>
                  <span className={styles.attributeName}>{attributeLabels[attributeId]}</span>
                  <em>{attributeDescriptions[attributeId]}</em>
                  <strong>{attributes[attributeId]}</strong>
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className={styles.section} data-profile-section aria-labelledby="derived-title">
        <header className={styles.sectionHeader} data-profile-section-header>
          <div className={styles.sectionTitleLine}>
            <span className={styles.sectionMarker} aria-hidden="true">
              ✧
            </span>
            <div>
              <h2 id="derived-title">Combat Stats</h2>
              <p>Capabilities derived from your attributes, refined through experience.</p>
            </div>
            <i aria-hidden="true" />
          </div>
        </header>

        <div className={styles.statGroups} data-profile-combat-grid>
          {CHARACTER_ATTRIBUTE_IDS.map((attributeId) => {
            const color = ATTRIBUTE_COLORS[attributeId]
            const style = {
              '--attribute-color': color.solid,
              '--attribute-tint': color.tint,
              '--attribute-soft': color.soft,
            } as CSSProperties
            return (
              <section
                className={styles.statGroup}
                key={attributeId}
                data-profile-stat-group={attributeId}
                style={style}
                aria-label={`${attributeLabels[attributeId]} derived statistics`}
              >
                <div>
                  {ATTRIBUTE_STAT_GROUPS[attributeId].map((statId) => {
                    const baseStat = derived.stats[statId]
                    const equipment = equippedStatValue(baseStat, equipmentBonuses ?? [])
                    const stat = equipment.stat
                    const formattedValue = formatDerivedStat(stat)
                    const delta = `${equipment.delta >= 0 ? '+' : ''}${formatDerivedStat({ ...stat, value: equipment.delta })}`
                    const content = {
                      eyebrow: `${attributeLabels[attributeId]} capability`,
                      title: stat.label,
                      body: DERIVED_STAT_PROFILE_HELP[statId],
                    }
                    const equipmentContent = {
                      eyebrow: '',
                      title: '',
                      body: '',
                      equipmentSources: equipment.sources.map((source) => ({
                        item: source.itemName,
                        value: `${source.amount >= 0 ? '+' : ''}${formatDerivedStat({ ...stat, value: source.amount })}`,
                        amount: source.amount,
                      })),
                    }
                    return (
                      <button
                        key={statId}
                        type="button"
                        data-testid={`derived-stat-${statId}`}
                        aria-label={`${stat.label}, ${formattedValue}. Select for details.`}
                        onClick={(event) => {
                          const bonus =
                            event.target instanceof Element
                              ? event.target.closest('[data-equipment-stat-delta]')
                              : null
                          openDetail(event.currentTarget, bonus ? equipmentContent : content)
                        }}
                      >
                        <span aria-hidden="true">{statGlyphs[statId]}</span>
                        <span>{stat.label}</span>
                        <strong>
                          {formattedValue}
                          {equipment.sources.length ? (
                            <span
                              className={
                                equipment.delta > 0
                                  ? styles.equipmentBonus
                                  : equipment.delta < 0
                                    ? styles.equipmentPenalty
                                    : styles.equipmentNeutral
                              }
                              data-equipment-stat-delta={equipment.delta}
                              onMouseEnter={(event) =>
                                openDetail(event.currentTarget, equipmentContent, false)
                              }
                            >
                              {' '}
                              (
                              {equipment.sources.every((source) => source.conditional)
                                ? 'conditional'
                                : delta}
                              )
                            </span>
                          ) : null}
                        </strong>
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
        {equipmentBonuses === null ? (
          <p role="status">
            Equipment bonuses could not be verified. Base stats are shown; check your Items or
            reload.
          </p>
        ) : null}
      </section>

      {detail
        ? createPortal(
            <section
              ref={popoverRef}
              className={styles.detailPopover}
              data-testid="profile-detail-popover"
              role="dialog"
              tabIndex={-1}
              aria-modal="false"
              aria-label={detail.equipmentSources ? 'Equipment sources' : undefined}
              aria-labelledby={detail.equipmentSources ? undefined : 'profile-detail-title'}
              aria-describedby={detail.equipmentSources ? undefined : 'profile-detail-description'}
              style={{
                top: popoverPosition?.top ?? 0,
                left: popoverPosition?.left ?? 0,
                visibility: popoverPosition ? 'visible' : 'hidden',
              }}
            >
              {detail.equipmentSources ? (
                <ul aria-label="Equipment sources">
                  {detail.equipmentSources.map((source, index) => (
                    <li key={index}>
                      {source.item}:{' '}
                      <span
                        className={
                          source.amount > 0
                            ? styles.equipmentBonus
                            : source.amount < 0
                              ? styles.equipmentPenalty
                              : undefined
                        }
                      >
                        {source.value}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <>
                  <span>{detail.eyebrow}</span>
                  <h2 id="profile-detail-title">{detail.title}</h2>
                  <p id="profile-detail-description">{detail.body}</p>
                </>
              )}
            </section>,
            document.body,
          )
        : null}
    </div>
  )
}

function formatDerivedStat(stat: DerivedStatValue): string {
  if (stat.unit === 'basisPoints') {
    return `${new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(stat.value / 100)}%`
  }
  if (stat.unit === 'steps') return `${stat.value}`
  return new Intl.NumberFormat('en').format(stat.value)
}
