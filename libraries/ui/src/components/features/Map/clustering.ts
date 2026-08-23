import Supercluster from 'supercluster'
import type { AnyProps, ClusterFeature, PointFeature } from 'supercluster'

import { clampBounds, isValidPosition } from './bounds'

import type { MapBounds, MapCluster, MapClusterNode, MapMarker, MapPosition } from './types'

/** Pixel radius within which pins merge into one cluster. */
export const DEFAULT_CLUSTER_RADIUS = 60

/** Past this zoom every pin is drawn individually. */
export const DEFAULT_CLUSTER_MAX_ZOOM = 17

export type ClusterOptions = {
  radius?: number,
  maxZoom?: number,
  minPoints?: number,
}

type MarkerProps<TData> = {
  markerId: string | number,
  data?: TData,
}

export type MapClusterIndex<TData = unknown> = Supercluster<MarkerProps<TData>, AnyProps>

const isClusterFeature = <TData>(
  feature: ClusterFeature<AnyProps> | PointFeature<MarkerProps<TData>>,
): feature is ClusterFeature<AnyProps> =>
  'cluster' in feature.properties && feature.properties.cluster === true

const toPosition = (coordinates: number[]): MapPosition => [coordinates[1], coordinates[0]]

/**
 * Builds a spatial index over the markers. Supercluster works in GeoJSON order
 * (`[lng, lat]`) while the rest of the map speaks Leaflet order (`[lat, lng]`),
 * and this module is the only place that translation happens.
 */
export function createClusterIndex<TData = unknown>(
  markers: MapMarker<TData>[],
  options: ClusterOptions = {},
): MapClusterIndex<TData> {
  const {
    radius = DEFAULT_CLUSTER_RADIUS,
    maxZoom = DEFAULT_CLUSTER_MAX_ZOOM,
    minPoints = 2,
  } = options

  const index = new Supercluster<MarkerProps<TData>, AnyProps>({ radius, maxZoom, minPoints })

  index.load(
    markers
      .filter((marker) => isValidPosition(marker.position))
      .map((marker) => ({
        type: 'Feature' as const,
        properties: { markerId: marker.id, data: marker.data },
        geometry: {
          type: 'Point' as const,
          coordinates: [marker.position[1], marker.position[0]],
        },
      })),
  )

  return index
}

/**
 * What should be drawn for the given viewport: a mix of standalone markers and
 * clusters, already filtered to the visible box.
 */
export function getClusterNodes<TData = unknown>(
  index: MapClusterIndex<TData>,
  bounds: MapBounds,
  zoom: number,
): MapClusterNode<TData>[] {
  const [[south, west], [north, east]] = clampBounds(bounds)

  return index
    .getClusters([west, south, east, north], Math.round(zoom))
    .map((feature): MapClusterNode<TData> => {
      const position = toPosition(feature.geometry.coordinates)

      if (isClusterFeature<TData>(feature)) {
        return {
          type: 'cluster',
          cluster: {
            id: feature.properties.cluster_id,
            position,
            count: feature.properties.point_count,
          },
        }
      }

      return {
        type: 'marker',
        marker: {
          id: feature.properties.markerId,
          position,
          data: feature.properties.data,
        },
      }
    })
}

/** The zoom at which the cluster breaks apart, for click-to-expand. */
export function getClusterExpansionZoom<TData>(
  index: MapClusterIndex<TData>,
  clusterId: MapCluster['id'],
): number {
  return index.getClusterExpansionZoom(clusterId)
}

export function getClusterLeaves<TData>(
  index: MapClusterIndex<TData>,
  clusterId: MapCluster['id'],
  limit = Infinity,
  offset = 0,
): MapMarker<TData>[] {
  return index.getLeaves(clusterId, limit, offset).map((feature) => ({
    id: feature.properties.markerId,
    position: toPosition(feature.geometry.coordinates),
    data: feature.properties.data,
  }))
}
