import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useSelector } from 'react-redux'
import type L from 'leaflet'
import { MapContainer, TileLayer, useMapEvents } from 'react-leaflet'
import clsx from 'clsx'

import SearchBar from '../../interaction/SearchBar'
import Icon from '../../typography/Icon'

import { settingsSelectors } from '../../../store/slices/settings'

import MapMarkersLayer from './MapMarkersLayer'
import MapViewportController from './MapViewportController'
import { DEFAULT_MARKER_ICON_URL } from './icons'
import i18n from './i18n'

import type { MapBounds, MapCluster, MapMarker, MapPosition, MapViewport } from './types'

import './Map.css'
import 'leaflet/dist/leaflet.css'

const DEFAULT_CENTER: MapPosition = [40.79109283486991, -73.97536683683397]
const DEFAULT_ZOOM = 11
const DEFAULT_MARKER_ICON_SIZE = 40

export type MapProps<TData = unknown> = {
  markers?: MapMarker<TData>[],

  /** Merge nearby pins into count bubbles. Clusters expand on click. */
  cluster?: boolean,
  clusterRadius?: number,
  clusterMaxZoom?: number,
  onClusterClick?: (cluster: MapCluster) => void,

  /** Controlled selection. Leave undefined to let the map track it internally. */
  selectedMarkerId?: MapMarker['id'] | null,
  /** Fires with the clicked marker, or null when the selection is dismissed. */
  onMarkerSelect?: (marker: MapMarker<TData> | null) => void,

  defaultCenter?: MapPosition,
  defaultZoom?: number,
  /** Frame the initial view around the markers once they first arrive. */
  fitToMarkers?: boolean,
  /** Controlled pan target. Assigning a new value flies the map there. */
  center?: MapPosition,
  /** Controlled zoom, applied alongside `center`. */
  zoom?: number,
  /** Controlled box. Assigning a new value flies the map to fit it. */
  bounds?: MapBounds,
  animateViewportChanges?: boolean,
  onViewportChange?: (viewport: MapViewport) => void,

  /** Drops the search bar and zoom buttons, for mini-map embeds. */
  compactUI?: boolean,
  showSearch?: boolean,
  searchValue?: string,
  onSearchChange?: (query: string) => void,
  onSearchSubmit?: (query: string) => void,
  /** Slot beneath the search bar, for a results list. */
  searchResults?: ReactNode,
  onOpenExternalMap?: () => void,

  markerIconUrl?: string,
  markerIconSize?: number,
  /** Delay before mounting Leaflet, to let a page transition finish first. */
  renderDelay?: number,
  className?: string,
  /** Escape hatch for imperative Leaflet work the props do not cover. */
  onMapReady?: (map: L.Map) => void,
}

function MapBackgroundClick({ onClick }: { onClick: () => void }) {
  useMapEvents({ click: onClick })

  return null
}

function Map<TData = unknown>({
  markers = [],
  cluster = true,
  clusterRadius,
  clusterMaxZoom,
  onClusterClick,
  selectedMarkerId,
  onMarkerSelect,
  defaultCenter = DEFAULT_CENTER,
  defaultZoom = DEFAULT_ZOOM,
  fitToMarkers = true,
  center,
  zoom,
  bounds,
  animateViewportChanges = true,
  onViewportChange,
  compactUI = false,
  showSearch = true,
  searchValue,
  onSearchChange,
  onSearchSubmit,
  searchResults,
  onOpenExternalMap,
  markerIconUrl = DEFAULT_MARKER_ICON_URL,
  markerIconSize = DEFAULT_MARKER_ICON_SIZE,
  renderDelay = 0,
  className,
  onMapReady,
}: MapProps<TData>) {
  const { lang } = useSelector(settingsSelectors.current)
  const mapRef = useRef<L.Map | null>(null)
  const [readyToRender, setReadyToRender] = useState(renderDelay === 0)
  const [viewport, setViewport] = useState<MapViewport | null>(null)
  const [internalSelectedId, setInternalSelectedId] = useState<MapMarker['id'] | null>(null)

  const selectedId = selectedMarkerId !== undefined ? selectedMarkerId : internalSelectedId

  useEffect(() => {
    if (renderDelay === 0) {
      setReadyToRender(true)
      return
    }

    const timer = window.setTimeout(() => setReadyToRender(true), renderDelay)

    return () => window.clearTimeout(timer)
  }, [renderDelay])

  const clearSelection = useCallback(() => {
    setInternalSelectedId(null)
    onMarkerSelect?.(null)
  }, [onMarkerSelect])

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') clearSelection()
    }

    document.addEventListener('keydown', onEsc)

    return () => document.removeEventListener('keydown', onEsc)
  }, [clearSelection])

  const handleViewportChange = useCallback((next: MapViewport) => {
    setViewport(next)
    onViewportChange?.(next)
  }, [onViewportChange])

  const handleMarkerSelect = useCallback((marker: MapMarker<TData>) => {
    setInternalSelectedId(marker.id)
    onMarkerSelect?.(marker)
  }, [onMarkerSelect])

  if (!readyToRender) return null

  return (
    <div className={clsx('map', compactUI && 'compact', className)}>
      {compactUI
        ? <div className="compact-controls">
            {onOpenExternalMap &&
              <button
                type="button"
                title={i18n['external-map.label'][lang]}
                aria-label={i18n['external-map.label'][lang]}
                data-testid="map-external-link"
                onClick={onOpenExternalMap}
              >
                <Icon fa="fas fa-map-marked-alt" />
              </button>
            }
          </div>
        : <div className="map-controls">
            {showSearch &&
              <div className="map-search">
                <SearchBar
                  placeholder={i18n['map-search.placeholder'][lang]}
                  value={searchValue}
                  onChange={(_e, value) => onSearchChange?.(value)}
                  onSubmit={onSearchSubmit}
                />
                {searchResults}
              </div>
            }
            <div className="map-zoom-controls">
              <button
                type="button"
                title={i18n['zoom-in.label'][lang]}
                aria-label={i18n['zoom-in.label'][lang]}
                data-testid="map-zoom-in"
                onClick={() => mapRef.current?.zoomIn()}
              >
                <Icon fa="fas fa-plus" />
              </button>
              <button
                type="button"
                title={i18n['zoom-out.label'][lang]}
                aria-label={i18n['zoom-out.label'][lang]}
                data-testid="map-zoom-out"
                onClick={() => mapRef.current?.zoomOut()}
              >
                <Icon fa="fas fa-minus" />
              </button>
            </div>
          </div>
      }
      <MapContainer
        ref={(instance) => {
          mapRef.current = instance

          if (instance) onMapReady?.(instance)
        }}
        className="map-container"
        center={defaultCenter}
        zoom={defaultZoom}
        scrollWheelZoom={true}
        zoomControl={false}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapViewportController
          markers={markers}
          fitToMarkers={fitToMarkers}
          center={center}
          zoom={zoom}
          bounds={bounds}
          animate={animateViewportChanges}
          onChange={handleViewportChange}
        />
        <MapBackgroundClick onClick={clearSelection} />
        <MapMarkersLayer
          markers={markers}
          viewport={viewport}
          cluster={cluster}
          clusterRadius={clusterRadius}
          clusterMaxZoom={clusterMaxZoom}
          markerIconSize={markerIconSize}
          markerIconUrl={markerIconUrl}
          selectedMarkerId={selectedId}
          onMarkerSelect={handleMarkerSelect}
          onClusterClick={onClusterClick}
        />
      </MapContainer>
    </div>
  )
}

export default Map
