import { useEffect, useRef } from 'react'
import type L from 'leaflet'
import { useMap, useMapEvents } from 'react-leaflet'

import { boundsFromMarkers, padBounds } from './bounds'

import type { MapBounds, MapMarker, MapPosition, MapViewport } from './types'

type MapViewportControllerProps<TData> = {
  markers: MapMarker<TData>[],
  fitToMarkers: boolean,
  center?: MapPosition,
  zoom?: number,
  bounds?: MapBounds,
  animate: boolean,
  onChange: (viewport: MapViewport) => void,
}

export function readViewport(map: L.Map): MapViewport {
  const center = map.getCenter()
  const bounds = map.getBounds()

  return {
    center: [center.lat, center.lng],
    zoom: map.getZoom(),
    bounds: [
      [bounds.getSouth(), bounds.getWest()],
      [bounds.getNorth(), bounds.getEast()],
    ],
  }
}

/**
 * Owns everything that moves the map: the one-off fit to the markers, the
 * controlled `center`/`zoom`/`bounds` props, and reporting the viewport back up.
 * Renders nothing — it exists to sit inside `MapContainer` where `useMap` works.
 */
function MapViewportController<TData>({
  markers,
  fitToMarkers,
  center,
  zoom,
  bounds,
  animate,
  onChange,
}: MapViewportControllerProps<TData>) {
  const map = useMap()
  const hasFitted = useRef(false)
  const lastBounds = useRef<string | undefined>(undefined)
  const lastCenter = useRef<string | undefined>(undefined)

  useMapEvents({
    moveend: () => onChange(readViewport(map)),
    zoomend: () => onChange(readViewport(map)),
    resize: () => onChange(readViewport(map)),
  })

  useEffect(() => {
    onChange(readViewport(map))
  }, [map, onChange])

  // A controlled `bounds` outranks the automatic fit, and markers usually
  // arrive asynchronously, so the fit waits for the first non-empty set.
  useEffect(() => {
    if (!fitToMarkers || bounds || hasFitted.current || !markers.length) return

    const markerBounds = boundsFromMarkers(markers)

    if (!markerBounds) return

    hasFitted.current = true
    map.fitBounds(padBounds(markerBounds), { animate: false })
  }, [map, markers, fitToMarkers, bounds])

  useEffect(() => {
    if (!bounds) return

    const key = JSON.stringify(bounds)

    if (key === lastBounds.current) return

    lastBounds.current = key
    map.flyToBounds(padBounds(bounds), { animate })
  }, [map, bounds, animate])

  useEffect(() => {
    if (!center) return

    const key = `${center[0]},${center[1]},${zoom ?? ''}`

    if (key === lastCenter.current) return

    lastCenter.current = key
    map.flyTo(center, zoom ?? map.getZoom(), { animate })
  }, [map, center, zoom, animate])

  return null
}

export default MapViewportController
