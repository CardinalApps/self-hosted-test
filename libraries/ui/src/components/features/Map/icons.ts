import L from 'leaflet'

import markerImage from '../../../../public/icons/marker.png'

/**
 * The pin artwork sits on a square canvas with transparent margins, and its tip
 * lands at 94% of the height. Anchoring there puts the point of the pin on the
 * coordinate rather than a few pixels below it.
 */
const TIP_RATIO = 0.94

const CLUSTER_TIERS = [
  { max: 10, tier: 'small', size: 36 },
  { max: 100, tier: 'medium', size: 44 },
  { max: Infinity, tier: 'large', size: 54 },
] as const

/** The bundled pin asset, so consumers do not need to host their own copy. */
export const DEFAULT_MARKER_ICON_URL: string = markerImage

export function createMarkerIcon(size: number, iconUrl: string, selected: boolean): L.Icon {
  return new L.Icon({
    iconUrl,
    iconRetinaUrl: iconUrl,
    iconSize: [size, size],
    iconAnchor: [size / 2, size * TIP_RATIO],
    popupAnchor: [0, -size * TIP_RATIO],
    className: selected ? 'map-marker-icon selected' : 'map-marker-icon',
  })
}

export function createClusterIcon(count: number, enableGlass: boolean): L.DivIcon {
  const { tier, size } = CLUSTER_TIERS.find(({ max }) => count < max) ?? CLUSTER_TIERS[2]

  return L.divIcon({
    html: `<span${enableGlass ? ' class="glass"' : ''}>${count}</span>`,
    className: `map-cluster-icon size-${tier}`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}
