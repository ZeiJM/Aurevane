import { disciplineAttributePolicyForProfile } from '@aurevane/game-core/character/discipline-build'
import type {
  CharacterAttributeId,
  CharacterAttributes,
} from '@aurevane/game-core/character/creation'
import type {
  DisciplineDefinition,
  PrimaryDisciplineBaseProfile,
  PrimaryDisciplinePreview,
} from '@aurevane/game-core/character/discipline-build'
import type { CharacterProfileReadModel } from '@aurevane/game-core/character/profile'
import type { SupernaturalStoryState } from '@aurevane/game-core/character/supernatural-state'
import type { SupportActionId } from '@aurevane/game-core/combat/support-actions'
import type { EssenceDefinition } from '@aurevane/game-core/combat/essence'
import type { MatureSkillDefinition } from '@aurevane/game-core/combat/mature-skills'
import type { AnyResonanceDefinition } from '@aurevane/game-core/combat/resonance'
import { Surface } from '@aurevane/ui'
import { LIVE_EQUIPMENT_POSITIONS } from '@aurevane/game-core/character/item-inventory'
import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import type { CharacterItemsView } from '@/server/character/character-items-service'
import { equippedStatValue } from '@/lib/items/equipment-stat-presentation'

import { CharacterAttributeAllocationPanel } from '@/components/character/character-attribute-allocation-panel'
import { CharacterProfileDetails } from '@/components/character/character-profile-details'
import { CharacterPortraitImage } from '@/components/character/character-portrait-image'
import { ProfileStickySummary } from '@/components/character/profile-sticky-summary'
import type { EquipmentStatBonus } from '@/lib/items/equipment-stat-presentation'
import { type SupernaturalChoiceOption } from '@/components/character/character-supernatural-choice-controls'
import { getStarterPortraitImageAssetId } from '@/media/character'
import { liveCharacterAppearanceUrl } from '@/appearance/appearance-live'

import { positionNames } from './item-equipment-preview'
import styles from './character-profile-shell.module.css'

interface PrimaryOption {
  definition: DisciplineDefinition
  profile: PrimaryDisciplineBaseProfile
}

interface SecondaryOption extends PrimaryOption {
  masteredAt: string | null
}

interface AttributeAllocationView {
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

export interface CharacterWorkspaceProps {
  equipmentBonuses?: readonly EquipmentStatBonus[] | null
  equipment?: Pick<CharacterItemsView, 'equipment' | 'stacks'> | null
  profile: CharacterProfileReadModel
  attributeAllocation: AttributeAllocationView
  disciplineBuild: {
    disciplineNames?: Readonly<Record<string, string>>
    supportActionId?: SupportActionId
    supportActionArtworkKeys?: Readonly<Partial<Record<SupportActionId, string | null>>>
    supportActionDescriptions?: Readonly<Partial<Record<SupportActionId, string>>>
    buildVersion: number
    current: PrimaryDisciplinePreview
    currentSecondary: DisciplineDefinition | null
    availablePrimaries: readonly PrimaryOption[]
    availableSecondaries: readonly SecondaryOption[]
    attunement: {
      policy: {
        version: number
        primaryCooldownSeconds: number
        secondaryCooldownSeconds: number
      }
      serverNow: string
      primaryLockedUntil: string | null
      secondaryLockedUntil: string | null
      primaryRemainingSeconds: number
      secondaryRemainingSeconds: number
    }
    disciplineSkills: {
      capacity: number
      learnedSkills: readonly {
        definition: MatureSkillDefinition
        learnedAt: string
        activeSource: boolean
        eligibilityGrants?: readonly {
          eligibilityDisciplineId: string
          activeSource: boolean
          earnedAt?: string | null
        }[]
      }[]
      equippedSkills: readonly {
        definition: MatureSkillDefinition
        slotIndex: number
        equippedAt: string
        eligibilityDisciplineId?: string
      }[]
      extensions: {
        resonance: AnyResonanceDefinition | null
        essence: EssenceDefinition | null
      }
    }
  }
  personalTitle?: string | null
  imageUrl?: string | null
  incarnation?: ReactNode
  supernatural?: {
    state: SupernaturalStoryState | null
    choices: readonly SupernaturalChoiceOption[]
  }
}

const DUAL_DISCIPLINE_PROFILE_SUMMARIES: Readonly<Record<string, string>> = {
  'aetherist+farstrider': 'Mobile arcane pressure with flexible positioning.',
  'aetherist+ironfist': 'Explosive arcane power backed by close-range force.',
  'aetherist+lifebinder': 'Restorative magic reinforced by arcane power.',
  'aetherist+shadehand': 'Arcane force delivered through deceptive precision.',
  'aetherist+vanguard': 'Armored pressure backed by arcane force.',
  'farstrider+ironfist': 'Mobile pressure backed by decisive close-range force.',
  'farstrider+lifebinder': 'Mobile support with sustained restorative control.',
  'farstrider+shadehand': 'Swift repositioning with precise opportunistic attacks.',
  'farstrider+vanguard': 'Durable frontline control with mobile reach.',
  'ironfist+lifebinder': 'Close-range resilience sustained by restorative power.',
  'ironfist+shadehand': 'Deceptive precision reinforced by brutal close-quarters force.',
  'ironfist+vanguard': 'Relentless close-quarters pressure with hardened defense.',
  'lifebinder+shadehand': 'Elusive support blending restoration and subtle strikes.',
  'lifebinder+vanguard': 'Frontline defense with restorative support.',
  'shadehand+vanguard': 'Heavy defense paired with deceptive precision.',
}

export function characterDisciplineSummary(
  primary: { id: string; name: string; summary: string },
  secondary: { id: string; name: string; summary: string } | null,
): string {
  if (!secondary) return primary.summary
  const pairKey = [primary.id, secondary.id].sort().join('+')
  return (
    DUAL_DISCIPLINE_PROFILE_SUMMARIES[pairKey] ??
    `${primary.name} and ${secondary.name} techniques woven into a hybrid combat style.`
  )
}

type CharacterProfileProps = Omit<CharacterWorkspaceProps, 'disciplineBuild'> & {
  disciplineBuild: Pick<CharacterWorkspaceProps['disciplineBuild'], 'current' | 'currentSecondary'>
}

export function CharacterProfileShell({
  profile,
  attributeAllocation,
  disciplineBuild,
  personalTitle = null,
  imageUrl = null,
  equipmentBonuses,
  equipment,
  incarnation,
}: CharacterProfileProps) {
  const attributePolicy = disciplineAttributePolicyForProfile(disciplineBuild.current.profile)
  const focusAttributes: readonly CharacterAttributeId[] = attributePolicy?.focusAttributes ?? []
  const buildTypeLabel = disciplineBuild.currentSecondary ? 'Resonance Build' : 'Essence Build'
  const portraitUrl = liveCharacterAppearanceUrl(imageUrl, profile.identity.portraitRef)
  const portraitAssetId = getStarterPortraitImageAssetId(profile.identity.portraitRef)

  const { progress, xp } = profile.progression
  const resources = ['maxHp', 'maxMp'] as const
  const equipmentHref = '/game/loadout/items'
  return (
    <div
      className={styles.layout}
      data-profile-workspace
      data-character-concept="profile"
      data-composition="correction"
    >
      <ProfileStickySummary className={styles.summary}>
        <header className={styles.pageHeading} data-profile-dossier>
          <div className={styles.portrait}>
            <CharacterPortraitImage
              imageUrl={portraitUrl}
              fallbackAssetId={portraitAssetId}
              sizes="(max-width: 760px) 120px, (max-height: 640px) 176px, 280px"
              alt={profile.identity.name + ' portrait'}
            />
          </div>
          <div className={styles.identity}>
            <h1>{profile.identity.name}</h1>
            <p>Level {profile.progression.level}</p>
          </div>
          <div className={styles.identityTags} aria-label="Disciplines and titles">
            <div
              className={styles.identityTag}
              data-profile-tag="primary"
              role="group"
              aria-label="Primary Discipline"
            >
              <span aria-hidden="true">✦</span>
              <strong data-testid="primary-discipline-chip">
                {disciplineBuild.current.definition.name}
              </strong>
            </div>
            {disciplineBuild.currentSecondary ? (
              <div
                className={styles.identityTag}
                data-profile-tag="secondary"
                role="group"
                aria-label="Secondary Discipline"
              >
                <span aria-hidden="true">◇</span>
                <strong data-testid="secondary-discipline-chip">
                  {disciplineBuild.currentSecondary.name}
                </strong>
              </div>
            ) : null}
            {personalTitle ? (
              <div
                className={styles.identityTag}
                data-profile-tag="title"
                role="group"
                aria-label="Personal title"
              >
                <span aria-hidden="true">✧</span>
                <strong>{personalTitle}</strong>
              </div>
            ) : null}
          </div>
        </header>
        <aside className={styles.resources} aria-labelledby="profile-resources-title">
          <h2 id="profile-resources-title">Resources</h2>
          {resources.map((id) => {
            const { stat } = equippedStatValue(
              disciplineBuild.current.derived.stats[id],
              equipmentBonuses ?? [],
            )
            const label = id === 'maxHp' ? 'HP' : 'MP'
            return (
              <div key={id} className={styles.meter} data-profile-resource={label}>
                <span>
                  {label}
                  <strong>
                    {stat.value.toLocaleString('en')} / {stat.value.toLocaleString('en')}
                  </strong>
                </span>
                <progress aria-label={label} max={Math.max(1, stat.value)} value={stat.value} />
              </div>
            )
          })}
          <div className={styles.meter}>
            <span>
              EXP
              <strong>
                {xp.toLocaleString('en')}
                {progress.nextLevelThreshold
                  ? ` / ${progress.nextLevelThreshold.toLocaleString('en')}`
                  : ''}
              </strong>
            </span>
            <progress
              aria-label="Level progress"
              max={10000}
              value={progress.progressBasisPoints}
            />
          </div>
          <div className={styles.profileActions}>
            <Link href="/game/account/titles" prefetch={false}>
              Appearance &amp; Title
            </Link>
          </div>
        </aside>
      </ProfileStickySummary>
      <Surface
        className={styles.profile}
        tone="elevated"
        data-av-surface="moonstone"
        data-profile-sheet="true"
      >
        <CharacterProfileDetails
          presentationLabel={profile.identity.presentationLabel}
          buildTypeLabel={buildTypeLabel}
          cycleNumber={profile.progression.cycleNumber}
          attributes={profile.attributes}
          derived={disciplineBuild.current.derived}
          equipmentBonuses={equipmentBonuses}
          attributeResetControl={
            <CharacterAttributeAllocationPanel
              key={JSON.stringify([
                attributeAllocation.characterId,
                attributeAllocation.level,
                attributeAllocation.attributes,
                attributeAllocation.baseAttributes,
                attributeAllocation.conversionRequired,
                attributeAllocation.resetUsed,
                attributePolicy?.attributeCaps,
              ])}
              initialAllocation={attributeAllocation}
              resetLabel="Reset Stats"
              portrait={{
                name: profile.identity.name,
                imageUrl: portraitUrl,
                assetId: portraitAssetId,
              }}
              focusAttributes={focusAttributes}
              attributeCaps={attributePolicy?.attributeCaps ?? {}}
            />
          }
        />
        {incarnation}
      </Surface>
      <aside className={styles.gear} aria-labelledby="profile-gear-title">
        <h2 id="profile-gear-title">Equipped Items</h2>
        {equipment ? (
          <div className={styles.gearSlots}>
            {LIVE_EQUIPMENT_POSITIONS.map((position) => {
              const stackId = equipment.equipment[position]
              const item = equipment.stacks.find((stack) => stack.id === stackId)?.item
              const label = positionNames[position]
              return (
                <Link
                  key={position}
                  href={equipmentHref}
                  prefetch={false}
                  aria-label={`${label}: ${item?.name ?? (stackId ? 'Unavailable Item' : 'Empty')}`}
                >
                  <span>
                    {item?.artworkSrc ? (
                      <Image src={item.artworkSrc} alt="" width={64} height={64} unoptimized />
                    ) : (
                      '·'
                    )}
                  </span>
                  <small>{label}</small>
                </Link>
              )
            })}
          </div>
        ) : (
          <p>Open Items to review your equipment.</p>
        )}
        <Link className={styles.itemsLink} href={equipmentHref} prefetch={false}>
          Open Items
        </Link>
      </aside>
    </div>
  )
}
