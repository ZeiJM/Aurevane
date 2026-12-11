import Image from 'next/image'
import { STARLESS_CROWN_LORE, starlessEyeId } from '@aurevane/game-core/content/starless-crown'
import { itemEquipRequirementSummaries } from '@aurevane/game-core/character/item-equip-requirements'
import type { ItemPresentation } from '@/lib/items/item-presentation'
import { itemClassLabel, itemCategoryLabel } from '@/lib/items/item-class-label'
import { ItemReportTabs } from './item-report-tabs'
import styles from './item-details.module.css'
import { itemPositions, positionNames } from './item-equipment-preview'
/** Shared public Item reader. No definition, inventory receipt or private source instance required. */
export function ItemDetails({
  item,
  showName = true,
}: {
  item: ItemPresentation
  showName?: boolean
}) {
  const starlessRelic = starlessEyeId(item.id) !== null
  const battleUses =
    item.battleUses === null
      ? null
      : Math.min(
          item.battleUses,
          item.reports.find((report) => report.behaviorId === item.actions.use?.behaviorId)
            ?.maximumUsesPerBattle ?? item.battleUses,
        )
  const summary = (artworkSrc: string | null, artworkName: string, description: string | null) => (
    <div className={styles.summary}>
      {artworkSrc ? (
        <Image
          className={styles.artwork}
          src={artworkSrc}
          width={160}
          height={160}
          alt={artworkName}
        />
      ) : null}
      <div>
        {showName ? <h3>{item.name}</h3> : null}
        {description ? <p>{description}</p> : null}
        {starlessRelic ? (
          <details>
            <summary>The Starless Crown</summary>
            <p>{STARLESS_CROWN_LORE}</p>
          </details>
        ) : null}
        <dl className={styles.facts}>
          <div>
            <dt>Tier</dt>
            <dd>{item.tier}</dd>
          </div>
          <div>
            <dt>Maximum stack</dt>
            <dd>{item.maximumStack}</dd>
          </div>
          <div>
            <dt>Class</dt>
            <dd>{itemCategoryLabel(item.inventoryCategory)}</dd>
          </div>
          <div>
            <dt>Position</dt>
            <dd>
              {item.itemClass === 'battle-item'
                ? 'Consumable Slot'
                : itemPositions(item)
                    .map((position) => positionNames[position])
                    .join(' / ') || 'N/A'}
            </dd>
          </div>
          <div>
            <dt>Type</dt>
            <dd>
              {starlessRelic
                ? 'Starless Crown relic'
                : ['armor', 'hand-armor', 'weapon', 'battle-item'].includes(item.itemClass)
                  ? itemClassLabel(item.itemClass)
                  : 'N/A'}
            </dd>
          </div>
          {starlessRelic && item.reports.length ? (
            <div>
              <dt>Equip cost</dt>
              <dd>{item.qualityPoints} QP</dd>
            </div>
          ) : null}
          {battleUses !== null ? (
            <div>
              <dt>Uses per battle</dt>
              <dd>{battleUses}</dd>
            </div>
          ) : null}
          {item.equipment && item.equipRequirements ? (
            <div className={styles.requirements}>
              <dt>Equip requirements</dt>
              <dd>
                {(
                  item.equipRequirementSummaries ??
                  itemEquipRequirementSummaries(item.equipRequirements)
                ).join(' · ') || 'None'}
              </dd>
            </div>
          ) : null}
        </dl>
      </div>
    </div>
  )
  return (
    <article className={styles.details} aria-label={`${item.name} details`}>
      {!item.enabled ? (
        <p>This Item is currently unavailable for new equipment or battles.</p>
      ) : null}
      <ItemReportTabs
        itemSummary={summary(item.artworkSrc, item.name, item.description)}
        techniqueSummary={
          item.itemClass === 'weapon' && item.actions.support?.artworkSrc
            ? summary(
                item.actions.support.artworkSrc,
                item.actions.support.name,
                item.actions.support.description ?? null,
              )
            : undefined
        }
        itemId={item.id}
        itemCharacteristics={starlessRelic && item.reports.length ? undefined : item}
        supportBehaviorId={
          item.itemClass === 'weapon' ? item.actions.support?.behaviorId : undefined
        }
        reports={item.reports.map((report) =>
          battleUses === null
            ? report
            : {
                ...report,
                limits: report.limits.filter(
                  (limit) =>
                    limit !== `${report.maximumUsesPerBattle ?? battleUses} uses per battle`,
                ),
              },
        )}
      />
    </article>
  )
}
