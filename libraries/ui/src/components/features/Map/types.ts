/**
 * The public vocabulary of the Map component. Everything here is plain data so
 * that consumers never need to import Leaflet to talk to the map.
 */

/** `[latitude, longitude]`, matching Leaflet's tuple order. */
export type MapPosition = [number, number]

/** `[southWest, northEast]`. */
export type MapBounds = [MapPosition, MapPosition]

export type MapMarker<TData = unknown> = {
  id: string | number,
  position: MapPosition,
  data?: TData,
}

export type MapCluster = {
  id: number,
  position: MapPosition,
  count: number,
}

export type MapViewport = {
  center: MapPosition,
  zoom: number,
  bounds: MapBounds,
}

export type MapClusterNode<TData = unknown> =
  | { type: 'marker', marker: MapMarker<TData> }
  | { type: 'cluster', cluster: MapCluster }
