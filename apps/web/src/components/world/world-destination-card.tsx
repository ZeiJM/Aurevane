import { InterfaceIcon } from '@/components/interface-icon'
import { useRef } from 'react'
import type { WorldAtlasCell, WorldPosition } from '@/world/types'
import { positionLabel } from '@/world/coordinate-label'
import { worldTravelDestination } from './world-travel-points'
import styles from './workspace.module.css'

type KeyLocation = { id: string; name: string; label: string }

export function WorldKeyLocationPicker({
  locations,
  selected,
  favorite,
  onSelect,
  onRemoveFavorite,
}: {
  locations: KeyLocation[]
  selected: string | null
  favorite: string | null
  onSelect: (id: string) => void
  onRemoveFavorite: (location: KeyLocation) => boolean
}) {
  const details = useRef<HTMLDetailsElement>(null)
  const trigger = useRef<HTMLElement>(null)
  const current = locations.find(({ id }) => id === selected)
  const close = () => {
    if (details.current) details.current.open = false
    trigger.current?.focus({ preventScroll: true })
  }
  return (
    <details
      data-world-key-locations
      ref={details}
      className={styles.keyLocationPicker}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          event.currentTarget.open = false
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && event.currentTarget.open) {
          event.preventDefault()
          close()
        }
      }}
    >
      <summary aria-label="Key locations" ref={trigger} data-selected-location={current?.id}>
        <span>{current?.label ?? 'Key locations'}</span>
        <InterfaceIcon name="chevron" />
      </summary>
      <ul className={styles.keyLocationOptions}>
        {locations.map((location) => (
          <li key={location.id}>
            <button
              type="button"
              className={styles.keyLocationOption}
              data-world-key-location={location.id}
              aria-current={selected === location.id || undefined}
              onClick={() => {
                onSelect(location.id)
                close()
              }}
            >
              {location.label}
            </button>
            {favorite === location.id ? (
              <button
                type="button"
                className={styles.keyLocationFavorite}
                aria-label={`Remove ${location.name} from favorites`}
                title="Remove favorite"
                onClick={() => {
                  if (onRemoveFavorite(location)) trigger.current?.focus({ preventScroll: true })
                }}
              >
                <span aria-hidden="true">★</span>
              </button>
            ) : null}
          </li>
        ))}
      </ul>
    </details>
  )
}

interface Props {
  destination: WorldAtlasCell
  arrival?: WorldPosition
  favorite?: boolean
  onToggleFavorite?: () => void
  onClear: () => void
}

export function WorldDestinationCard({
  destination,
  arrival,
  favorite,
  onToggleFavorite,
  onClear,
}: Props) {
  return (
    <section className={styles.destination} aria-label="Selected destination">
      <header className={styles.destinationHeader}>
        <div>
          <h2>{destination.name}</h2>
          <p className={styles.destinationCoordinates}>
            {positionLabel(destination, arrival ?? worldTravelDestination(destination.id))}
          </p>
        </div>
        <div className={styles.destinationTools}>
          {onToggleFavorite ? (
            <button
              type="button"
              className={styles.destinationClose}
              aria-label="Favorite sector"
              aria-pressed={favorite ?? false}
              title={favorite ? 'Remove favorite' : 'Set favorite'}
              onClick={onToggleFavorite}
            >
              <span aria-hidden="true">{favorite ? '★' : '☆'}</span>
            </button>
          ) : null}
          <button
            type="button"
            className={styles.destinationClose}
            aria-label="Clear destination"
            onClick={onClear}
          >
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              <path
                d="m5 5 10 10M15 5 5 15"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
      </header>
    </section>
  )
}

interface AtlasTravelProps {
  destination?: WorldAtlasCell
  disabled: boolean
  reviewing: boolean
  replacesRoute: boolean
  onReview: () => void
  onConfirm: () => void
  onCancel: () => void
}

/** Keep travel controls outside the Locations scrollport. */
export function WorldAtlasTravelActions({
  destination,
  disabled,
  reviewing,
  replacesRoute,
  onReview,
  onConfirm,
  onCancel,
}: AtlasTravelProps) {
  return (
    <div
      className={styles.atlasTravelActions}
      role={reviewing ? 'group' : undefined}
      aria-label={reviewing ? 'Confirm world travel' : undefined}
    >
      <button
        type="button"
        className={styles.mapTravel}
        disabled={disabled}
        aria-expanded={reviewing}
        aria-describedby={destination ? 'world-inline-destination' : undefined}
        onClick={reviewing ? onConfirm : onReview}
      >
        <span className={styles.tabIcon}>
          <InterfaceIcon name="places" />
        </span>
        <span>{reviewing ? 'Confirm travel' : 'Travel here'}</span>
      </button>
      {destination ? (
        <span id="world-inline-destination" hidden>
          {reviewing && replacesRoute
            ? `Travel to ${destination.name} and replace your current route.`
            : `Destination: ${destination.name}`}
        </span>
      ) : null}
      {reviewing ? (
        <button type="button" className={styles.cancelTravel} onClick={onCancel}>
          Cancel
        </button>
      ) : null}
    </div>
  )
}
