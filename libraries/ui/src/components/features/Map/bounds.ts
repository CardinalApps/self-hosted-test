import type { MapBounds, MapMarker, MapPosition } from './types'

const MAX_LAT = 90
const MAX_LNG = 180

/**
 * Degrees of padding applied around a set of markers before fitting the map to
 * them, so pins never sit flush against the edge of the viewport.
 */
const DEFAULT_PAD_RATIO = 0.1

/**
 * A single pin produces a zero-area box, which Leaflet's `fitBounds` resolves
 * by zooming to its maximum. Growing every box to at least this many degrees
 * keeps that case at a sane street-level zoom.
 */
const DEFAULT_MIN_SPAN = 0.01

type PadOptions = {
  ratio?: number,
  minSpan?: number,
}

const clamp = (value: number, limit: number) => Math.min(Math.max(value, -limit), limit)

export function isValidPosition(position: MapPosition): boolean {
  if (!Array.isArray(position) || position.length !== 2) return false

  const [lat, lng] = position

  if (typeof lat !== 'number' || typeof lng !== 'number') return false
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false

  return Math.abs(lat) <= MAX_LAT && Math.abs(lng) <= MAX_LNG
}

/**
 * The tightest box enclosing every valid marker position, or null when there is
 * nothing valid to enclose. EXIF-derived coordinates are routinely junk, so
 * invalid pins are skipped rather than allowed to blow the box out to the world.
 */
export function boundsFromMarkers(markers: MapMarker<unknown>[]): MapBounds | null {
  let south = Infinity
  let west = Infinity
  let north = -Infinity
  let east = -Infinity
  let found = false

  for (const marker of markers) {
    if (!isValidPosition(marker.position)) continue

    const [lat, lng] = marker.position

    found = true
    south = Math.min(south, lat)
    north = Math.max(north, lat)
    west = Math.min(west, lng)
    east = Math.max(east, lng)
  }

  return found ? [[south, west], [north, east]] : null
}

export function padBounds(bounds: MapBounds, options: PadOptions = {}): MapBounds {
  const { ratio = DEFAULT_PAD_RATIO, minSpan = DEFAULT_MIN_SPAN } = options
  const [[south, west], [north, east]] = bounds

  const grow = (low: number, high: number) => {
    const shortfall = Math.max(minSpan - (high - low), 0) / 2
    const paddedLow = low - shortfall
    const paddedHigh = high + shortfall
    const pad = (paddedHigh - paddedLow) * ratio

    return [paddedLow - pad, paddedHigh + pad] as const
  }

  const [paddedSouth, paddedNorth] = grow(south, north)
  const [paddedWest, paddedEast] = grow(west, east)

  return [
    [clamp(paddedSouth, MAX_LAT), clamp(paddedWest, MAX_LNG)],
    [clamp(paddedNorth, MAX_LAT), clamp(paddedEast, MAX_LNG)],
  ]
}

/**
 * Leaflet reports a viewport wider than the world once you zoom far enough out;
 * clustering rejects a bbox like that, so trim it to real coordinates first.
 */
export function clampBounds(bounds: MapBounds): MapBounds {
  const [[south, west], [north, east]] = bounds

  return [
    [clamp(south, MAX_LAT), clamp(west, MAX_LNG)],
    [clamp(north, MAX_LAT), clamp(east, MAX_LNG)],
  ]
}

export function boundsContain(bounds: MapBounds, position: MapPosition): boolean {
  if (!isValidPosition(position)) return false

  const [[south, west], [north, east]] = bounds
  const [lat, lng] = position

  return lat >= south && lat <= north && lng >= west && lng <= east
}
