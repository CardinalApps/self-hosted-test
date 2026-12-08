import { useMemo } from 'react'
import { useSelector } from 'react-redux'
import { Marker, useMap } from 'react-leaflet'

import { settingsSelectors } from '../../../store/slices/settings'
import { createClusterIndex, getClusterExpansionZoom, getClusterNodes } from './clustering'
import { createClusterIcon, createMarkerIcon } from './icons'

import type { MapCluster, MapClusterNode, MapMarker, MapViewport } from './types'

type MapMarkersLayerProps<TData> = {
  markers: MapMarker<TData>[],
  viewport: MapViewport | null,
  cluster: boolean,
  clusterRadius?: number,
  clusterMaxZoom?: number,
  markerIconSize: number,
  markerIconUrl: string,
  selectedMarkerId?: MapMarker['id'] | null,
  onMarkerSelect?: (marker: MapMarker<TData>) => void,
  onClusterClick?: (cluster: MapCluster) => void,
}

function MapMarkersLayer<TData>({
  markers,
  viewport,
  cluster,
  clusterRadius,
  clusterMaxZoom,
  markerIconSize,
  markerIconUrl,
  selectedMarkerId,
  onMarkerSelect,
  onClusterClick,
}: MapMarkersLayerProps<TData>) {
  const map = useMap()
  const { enable_glass } = useSelector(settingsSelectors.current)

  const index = useMemo(
    () => (cluster
      ? createClusterIndex(markers, { radius: clusterRadius, maxZoom: clusterMaxZoom })
      : null),
    [markers, cluster, clusterRadius, clusterMaxZoom],
  )

  const nodes = useMemo<MapClusterNode<TData>[]>(() => {
    if (!index || !viewport) {
      return markers.map((marker) => ({ type: 'marker', marker }))
    }

    return getClusterNodes(index, viewport.bounds, viewport.zoom)
  }, [index, markers, viewport])

  const icons = useMemo(() => ({
    default: createMarkerIcon(markerIconSize, markerIconUrl, false),
    selected: createMarkerIcon(markerIconSize, markerIconUrl, true),
  }), [markerIconSize, markerIconUrl])

  const handleClusterClick = (mapCluster: MapCluster) => {
    onClusterClick?.(mapCluster)

    if (!index) return

    map.flyTo(mapCluster.position, getClusterExpansionZoom(index, mapCluster.id))
  }

  return (
    <>
      {nodes.map((node) => (node.type === 'cluster'
        ? <Marker
            key={`cluster-${node.cluster.id}`}
            position={node.cluster.position}
            icon={createClusterIcon(node.cluster.count, Boolean(enable_glass))}
            eventHandlers={{ click: () => handleClusterClick(node.cluster) }}
          />
        : <Marker
            key={`marker-${node.marker.id}`}
            position={node.marker.position}
            icon={node.marker.id === selectedMarkerId ? icons.selected : icons.default}
            zIndexOffset={node.marker.id === selectedMarkerId ? 1000 : 0}
            eventHandlers={{ click: () => onMarkerSelect?.(node.marker) }}
          />
      ))}
    </>
  )
}

export default MapMarkersLayer
