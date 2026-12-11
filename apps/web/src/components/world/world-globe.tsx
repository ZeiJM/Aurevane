'use client'
import { useEffect, useState } from 'react'
import { ATLAS_COLUMNS, ATLAS_ROWS } from '@/world/atlas'
import { GRID_HEIGHT, GRID_WIDTH } from '@/world/catalog'
import { publicFerryTerminals, FERRY_TERMINAL_NAMES, projectIsolaVessel } from '@/world/ferry'
import { globeSectorCenter, globeSectorCoordinate, projectGlobePoint } from '@/world/globe-math'
import { ASTERWAKE_GOLDEN_TREE, ASTERWAKE_NAME } from '@/world/asterwake'
import type { WorldPosition, WorldView } from '@/world/types'
import { SphericalView } from './spherical-view'
import { loadGlobeImage, projectGlobeTowns } from './globe-atlas'
import { UNCHARTED_VEIL_FOCUS } from './globe-veil'
import {
  globeFerryPosition,
  ISOLA_VEILWATCH_CHART_LOCATION,
  UNCHARTED_FERRY_CHART_ID,
  UNCHARTED_FERRY_CHART_LOCATION,
} from './globe-ferry'
import { GLOBE_MAX_ZOOM } from './world-zoom'
import { worldTravelDestination } from './world-travel-points'
import { worldMapArtSource } from './map-art-source'
import styles from './workspace.module.css'
import { GLOBE_FOCUS_EVENT } from './world-globe-focus'

const townMarkers: Readonly<Record<string, number>> = {
  'aureth-crown': 0,
  'verdant-expanse': 1,
  frostmere: 2,
  emberreach: 3,
  'hollow-coast': 4,
  'glasswind-desert': 5,
  'starfall-highlands': 6,
  'umbral-march': 7,
}

function AtlasMarker({ index, town }: { index: number; town?: string }) {
  return (
    <i
      className={styles.atlasMarker}
      style={{ backgroundPosition: `${(index % 4) * (100 / 3)}% ${Math.floor(index / 4) * 50}%` }}
      data-globe-town-symbol={town}
      aria-hidden="true"
    />
  )
}

const cellLocation = ({ column, row }: { column: number; row: number }, x: number, y: number) => ({
  longitude: ((column + (x + 0.5) / GRID_WIDTH) * 360) / ATLAS_COLUMNS - 180,
  latitude: 90 - ((row + (y + 0.5) / GRID_HEIGHT) * 180) / ATLAS_ROWS,
})

export { GLOBE_FOCUS_EVENT } from './world-globe-focus'
const worldGlobeArtwork = worldMapArtSource('globe-materials-v02.webp')
const archipelagoArtwork = '/media/art/world/archipelago/isola-globe-v04.webp'
export const warmWorldGlobeArtwork = (geography?: WorldView['geography']) => {
  void loadGlobeImage(
    geography === 'isola-archipelago-v1' ? archipelagoArtwork : worldGlobeArtwork,
  ).catch(() => {})
}
export function WorldGlobe({
  view,
  selected,
  selectedArrival,
  initialFocus,
  onSelect,
  zoom,
  zoomLocked,
  showLocationLabels = true,
  onZoom,
}: {
  view: WorldView
  selected: string | null
  selectedArrival?: WorldPosition
  initialFocus?: string | null
  onSelect: (id: string | null) => void
  zoom: number
  zoomLocked: boolean
  showLocationLabels?: boolean
  onZoom: (zoom: number) => void
}) {
  const archipelago = view.geography === 'isola-archipelago-v1'
  const current = view.sectors.find((sector) => sector.id === view.position.sectorId)
  const currentChart = view.atlas?.find(
    ({ id, charted }) => charted && id === view.position.sectorId,
  )
  const address =
    currentChart ??
    (current?.charted && current.atlasColumn !== undefined && current.atlasRow !== undefined
      ? { column: current.atlasColumn, row: current.atlasRow }
      : undefined)
  const mapped = address && cellLocation(address, view.position.x, view.position.y)
  const anchor = view.atlas?.find((s) => s.id === current?.regionId)
  const location =
    mapped ??
    (current?.warpedTheme
      ? UNCHARTED_VEIL_FOCUS
      : (globeSectorCenter(anchor?.coordinate ?? '', ATLAS_COLUMNS, ATLAS_ROWS) ?? {
          longitude: 0,
          latitude: 0,
        }))
  const veilwatch = archipelago ? ISOLA_VEILWATCH_CHART_LOCATION : UNCHARTED_FERRY_CHART_LOCATION
  const [camera, setCamera] = useState(() => {
    if (initialFocus === UNCHARTED_FERRY_CHART_ID) return veilwatch
    const sector = view.atlas?.find((cell) => cell.id === initialFocus && cell.charted)
    return (sector && globeSectorCenter(sector.coordinate, ATLAS_COLUMNS, ATLAS_ROWS)) ?? location
  })
  const [ferryTime, setFerryTime] = useState<{ serverNow: number; now: number }>()
  useEffect(() => {
    const started = performance.now()
    const timer = setInterval(
      () =>
        setFerryTime({
          serverNow: view.serverNow,
          now: view.serverNow + (performance.now() - started),
        }),
      1000,
    )
    return () => clearInterval(timer)
  }, [view.serverNow])
  // Selecting a charted sector never initiates travel; the side panel owns confirmation.
  const activateSector = (id: string | null) => onSelect(id)
  const selectSector = (id: string | null) => {
    activateSector(id)
    const sector = view.atlas?.find((cell) => cell.id === id && cell.charted)
    const target = sector && globeSectorCenter(sector.coordinate, ATLAS_COLUMNS, ATLAS_ROWS)
    if (target) setCamera(target)
  }
  useEffect(() => {
    // A user-driven selection from the side panel focuses without synchronously
    // deriving state in an effect or remounting the expensive globe canvas.
    const focus = (event: Event) => {
      const id = (event as CustomEvent<string>).detail
      if (id === UNCHARTED_FERRY_CHART_ID) {
        setCamera(veilwatch)
        return
      }
      const sector = view.atlas?.find((cell) => cell.id === id && cell.charted)
      const point = sector && globeSectorCenter(sector.coordinate, ATLAS_COLUMNS, ATLAS_ROWS)
      if (point) setCamera(point)
    }
    window.addEventListener(GLOBE_FOCUS_EVENT, focus)
    return () => window.removeEventListener(GLOBE_FOCUS_EVENT, focus)
  }, [view.atlas, veilwatch])
  const labels = projectGlobeTowns(view.atlas ?? [], camera, zoom)
  const veil = projectGlobePoint(UNCHARTED_VEIL_FOCUS, camera)
  const veilX = veil.x * zoom
  const veilY = veil.y * zoom
  const publicPorts = publicFerryTerminals(archipelago)
  const regionalPorts = archipelago
    ? (view.atlas ?? []).flatMap((sector) =>
        sector.charted &&
        sector.terminal &&
        !publicPorts.some(({ dock }) => dock.sectorId === sector.id)
          ? [{ dock: { sectorId: sector.id, ...sector.terminal }, name: sector.name }]
          : [],
      )
    : []
  const ports = [...publicPorts, ...regionalPorts].flatMap(({ dock, name }) => {
    const sector = view.atlas?.find((cell) => cell.charted && cell.id === dock.sectorId)
    return sector ? [{ dock, name, location: cellLocation(sector, dock.x, dock.y) }] : []
  })
  const markerStyle = (location: { longitude: number; latitude: number }) => {
    const point = projectGlobePoint(location, camera)
    const x = point.x * zoom
    const y = point.y * zoom
    return point.visible && Math.hypot(x, y) < Math.min(0.94, zoom * 0.96)
      ? { left: `${(x + 1) * 50}%`, top: `${(1 - y) * 50}%` }
      : undefined
  }
  const currentPin = mapped && markerStyle(mapped)
  const unchartedTerminal = markerStyle(veilwatch)
  const dockLocation = ports.find(({ dock }) => dock === publicPorts[0].dock)?.location
  const northernDeparture = ports.find(({ dock }) => dock === publicPorts[1].dock)?.location
  const northernArrival = ports.find(({ dock }) => dock === publicPorts[2].dock)?.location
  const clock = ferryTime?.serverNow === view.serverNow ? ferryTime.now : view.serverNow
  const vessels = [
    {
      point: dockLocation && globeFerryPosition(clock, dockLocation, undefined, veilwatch),
      name: 'Ferry underway',
    },
    {
      point:
        northernDeparture &&
        northernArrival &&
        globeFerryPosition(clock, northernDeparture, northernArrival),
      name: 'Asterwake ferry underway',
    },
    ...(view.isolaFerryLanes ?? []).flatMap((lane) => {
      const vessel = projectIsolaVessel(lane, clock)
      return vessel
        ? [
            {
              point: {
                longitude: (vessel.x * 360) / (ATLAS_COLUMNS * GRID_WIDTH) - 180,
                latitude: 90 - (vessel.y * 180) / (ATLAS_ROWS * GRID_HEIGHT),
              },
              name: `${lane.skipper} · Ferry underway`,
            },
          ]
        : []
    }),
  ]
  const asterwake = view.atlas?.find(
    (sector) => sector.charted && sector.id === ASTERWAKE_GOLDEN_TREE.sectorId,
  )
  const asterwakeLabel = asterwake && markerStyle(cellLocation(asterwake, 6, 4))
  const target = view.atlas?.find((cell) => cell.charted && cell.id === selected)
  const targetCell =
    target && (selectedArrival ?? target.terminal ?? worldTravelDestination(target.id))
  const targetPin =
    target &&
    targetCell &&
    projectGlobePoint(cellLocation(target, targetCell.x, targetCell.y), camera)
  return (
    <div className={styles.globeScene} role="region" aria-label="World Atlas">
      <div className={styles.globeFrame}>
        <SphericalView
          src={archipelago ? archipelagoArtwork : worldGlobeArtwork}
          bakedAtlas={archipelago}
          camera={camera}
          zoom={zoom}
          maxZoom={GLOBE_MAX_ZOOM}
          onCamera={setCamera}
          onZoom={onZoom}
          zoomLocked={zoomLocked}
          grid={false}
          gridColumns={ATLAS_COLUMNS}
          gridRows={ATLAS_ROWS}
          atlas={view.atlas}
          onActivate={(point) => {
            const coordinate = globeSectorCoordinate(point, ATLAS_COLUMNS, ATLAS_ROWS)
            const sector = view.atlas?.find(
              (cell) => cell.coordinate === coordinate && cell.charted,
            )
            selectSector(sector?.id ?? null)
          }}
        >
          {labels.map(({ sector, left, top }) => (
            <button
              key={sector.id}
              className={styles.globeTown}
              data-globe-town
              data-globe-marker
              data-atlas-label-edge={left < 18 ? 'start' : left > 82 ? 'end' : undefined}
              aria-label={`Select ${sector.name} town`}
              aria-pressed={selected === sector.id}
              onClick={() => selectSector(sector.id)}
              style={{
                left: `${left}%`,
                top: `${top}%`,
              }}
            >
              {showLocationLabels ? <span>{sector.name}</span> : null}
              <AtlasMarker index={townMarkers[sector.id] ?? 0} town={sector.id} />
            </button>
          ))}
          {currentPin ? (
            <span className={styles.globePin} style={currentPin} aria-label="Your current position">
              <span>You are here</span>
            </span>
          ) : null}
          {showLocationLabels &&
          veil.visible &&
          Math.hypot(veilX, veilY) < Math.min(0.72, zoom * 0.8) ? (
            <span
              className={styles.globeVeilLabel}
              style={{ left: `${(veilX + 1) * 50}%`, top: `${(1 - veilY) * 50}%` }}
            >
              <span>Uncharted Lands</span>
            </span>
          ) : null}
          {showLocationLabels && asterwakeLabel ? (
            <span className={styles.globeVeilLabel} style={asterwakeLabel}>
              <span>{ASTERWAKE_NAME}</span>
            </span>
          ) : null}
          {ports.map(({ dock, name, location }) => {
            const style = markerStyle(location)
            return style ? (
              <button
                key={dock.sectorId}
                className={styles.globeTerminal}
                type="button"
                data-globe-marker
                aria-label={`Select ${name}`}
                title={name}
                aria-pressed={selected === dock.sectorId}
                onClick={() => selectSector(dock.sectorId)}
                style={style}
              >
                <AtlasMarker index={8} />
              </button>
            ) : null
          })}
          {unchartedTerminal ? (
            <span
              className={styles.globeTerminal}
              role="img"
              aria-label={`${FERRY_TERMINAL_NAMES.uncharted} (illustrated harbor)`}
              title={FERRY_TERMINAL_NAMES.uncharted}
              style={unchartedTerminal}
            >
              <AtlasMarker index={8} />
            </span>
          ) : null}
          {vessels.map(({ point, name }) => {
            const style = point && markerStyle(point)
            return style ? (
              <span
                key={name}
                className={styles.globeFerry}
                role="img"
                aria-label={name}
                style={style}
              >
                <AtlasMarker index={9} />
              </span>
            ) : null
          })}
          {target &&
          targetPin?.visible &&
          Math.hypot(targetPin.x * zoom, targetPin.y * zoom) < 0.97 ? (
            <span
              className={styles.globeDestinationPin}
              data-globe-destination={target.id}
              role="img"
              aria-label={`Selected destination: ${target.name}`}
              style={{
                left: `${(targetPin.x * zoom + 1) * 50}%`,
                top: `${(1 - targetPin.y * zoom) * 50}%`,
              }}
            >
              <AtlasMarker index={11} />
            </span>
          ) : null}
        </SphericalView>
      </div>
    </div>
  )
}
