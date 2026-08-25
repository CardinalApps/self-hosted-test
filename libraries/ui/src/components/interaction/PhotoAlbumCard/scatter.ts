/**
 * The layout maths behind the photo album card's scattered thumbnails: a small
 * pile of photos dropped on a table, pulled towards the middle of the card.
 *
 * Everything here is pure and deterministic — the same seed always produces the
 * same pile, so a card doesn't reshuffle on re-render, refetch or reload. The
 * constants below are the knobs; each one is safe to turn on its own.
 */

/** Most thumbnails a pile will ever draw. Matches the server's sample size. */
export const MAX_SCATTER_THUMBS = 10

/** Tile side of a lone photo, as a fraction of the cell's shorter side. */
export const SIZE_AT_MIN_COUNT = 0.78

/** Tile side once the pile is full — miniatures. Same units. */
export const SIZE_AT_MAX_COUNT = 0.3

/** Shape of the shrink between those two sizes. >1 keeps small piles big for longer. */
export const SIZE_CURVE_EXPONENT = 0.8

/** Per-tile size wobble, ± this fraction of the count's base size. */
export const SIZE_JITTER = 0.08

/** Rotation is drawn from ± this many degrees. Small reads as "laid down", not "thrown". */
export const ROTATION_RANGE_DEG = 7

/** How far the outermost tile sits from the centre when only a couple are down. */
export const SPREAD_AT_MIN_COUNT = 0.05

/** Same, for a full pile. Bigger piles occupy more of the cell. */
export const SPREAD_AT_MAX_COUNT = 0.34

/** Shape of the growth between those two spreads. */
export const SPREAD_CURVE_EXPONENT = 0.85

/**
 * Radial density. 0.5 spreads tiles evenly over the disc; below that they bunch
 * towards the centre (the gravity of the brief), above that they ring the edge.
 */
export const GRAVITY_FALLOFF = 0.42

/** Extra squeeze towards the centre applied after tiles are pushed apart. */
export const CENTER_PULL = 0.94

/** Angular wobble off the golden-angle spiral, in radians. */
export const ANGLE_JITTER = 0.5

/** Radial wobble, ± this fraction of the tile's own radius. */
export const RADIUS_JITTER = 0.16

/**
 * Closest two tile centres may sit, as a fraction of their average side. Below
 * 1 they overlap; at 0 they may stack exactly.
 */
export const MIN_SPACING = 0.45

/** Push-apart iterations run to honour MIN_SPACING. */
export const RELAX_PASSES = 24

/** Golden angle, the spiral that keeps successive tiles from lining up. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

export type ScatterThumb = {
  /** Tile centre across the cell, 0 (left) to 1 (right). */
  x: number,
  /** Tile centre down the cell, 0 (top) to 1 (bottom). */
  y: number,
  /** Tile side, as a fraction of the cell's shorter side. */
  size: number,
  /** Degrees, within ±ROTATION_RANGE_DEG. */
  rotation: number,
  /** Paint order; the highest sits on top, and the centre-most tile wins. */
  z: number,
}

/**
 * FNV-1a, so an album's UUID becomes a stable 32 bit seed.
 */
function hashSeed(seed: string | number): number {
  const text = String(seed)
  let hash = 0x811c9dc5

  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }

  return hash >>> 0
}

/**
 * Mulberry32: tiny, fast, and good enough to look random to an eye.
 */
function createRandom(seed: number): () => number {
  let state = seed || 1

  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * Eases between the min-count and max-count ends of a knob pair.
 */
function alongCount(count: number, from: number, to: number, exponent: number): number {
  const span = MAX_SCATTER_THUMBS - 1
  const t = span > 0 ? clamp((count - 1) / span, 0, 1) : 0

  return from + (to - from) * Math.pow(t, exponent)
}

/**
 * The base tile side for a pile of `count` photos, before per-tile jitter.
 * Strictly shrinks as the pile grows: one photo is a hero, ten are miniatures.
 */
export function thumbSizeForCount(count: number): number {
  return alongCount(count, SIZE_AT_MIN_COUNT, SIZE_AT_MAX_COUNT, SIZE_CURVE_EXPONENT)
}

/**
 * How far from the centre the outermost tile of a pile of `count` may sit.
 */
export function spreadForCount(count: number): number {
  return alongCount(count, SPREAD_AT_MIN_COUNT, SPREAD_AT_MAX_COUNT, SPREAD_CURVE_EXPONENT)
}

/**
 * Half the width a rotated square tile actually covers on each axis.
 */
function rotatedHalfExtent(size: number, rotationDeg: number): number {
  const radians = (rotationDeg * Math.PI) / 180

  return (size / 2) * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)))
}

/**
 * Lays out up to MAX_SCATTER_THUMBS thumbnails for one album card.
 *
 * Tiles are placed along a golden-angle spiral whose radius is biased towards
 * the centre by GRAVITY_FALLOFF, wobbled, pushed apart until they only overlap
 * as much as MIN_SPACING allows, pulled back in, and finally clamped so no tile
 * — rotation included — leaves the cell. The centre-most tile ends up on top.
 *
 * Coordinates are relative: x/y are the tile's centre in the unit cell and
 * `size` is its side as a fraction of the cell's shorter dimension, so the
 * caller owns the actual pixel dimensions.
 */
export function layoutScatter(count: number, seed: string | number = 0): ScatterThumb[] {
  const total = Math.min(Math.max(Math.floor(count) || 0, 0), MAX_SCATTER_THUMBS)

  if (total <= 0) {
    return []
  }

  const random = createRandom(hashSeed(seed))
  const baseSize = thumbSizeForCount(total)
  const spread = spreadForCount(total)

  const tiles = Array.from({ length: total }, (unused, i) => {
    const size = baseSize * (1 + (random() * 2 - 1) * SIZE_JITTER)
    // A lone photo always tilts left, echoing the empty-album placeholder.
    const rotation = total === 1
      ? -Math.abs((random() * 2 - 1) * ROTATION_RANGE_DEG)
      : (random() * 2 - 1) * ROTATION_RANGE_DEG
    const angle = i * GOLDEN_ANGLE + (random() * 2 - 1) * ANGLE_JITTER
    const radius = spread
      * Math.pow((i + 0.5) / total, GRAVITY_FALLOFF)
      * (1 + (random() * 2 - 1) * RADIUS_JITTER)

    return {
      x: 0.5 + Math.cos(angle) * radius,
      y: 0.5 + Math.sin(angle) * radius,
      size,
      rotation,
    }
  })

  for (let pass = 0; pass < RELAX_PASSES; pass++) {
    let settled = true

    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        const a = tiles[i]
        const b = tiles[j]
        const wanted = MIN_SPACING * ((a.size + b.size) / 2)
        let dx = b.x - a.x
        let dy = b.y - a.y
        let distance = Math.hypot(dx, dy)

        if (distance >= wanted) {
          continue
        }

        // Two tiles landed on the exact same spot; break the tie deterministically.
        if (distance === 0) {
          dx = ((i + 1) % 2 === 0) ? wanted : -wanted
          dy = ((j + 1) % 2 === 0) ? wanted : -wanted
          distance = Math.hypot(dx, dy)
        }

        const push = (wanted - distance) / 2
        const ux = (dx / distance) * push
        const uy = (dy / distance) * push

        a.x -= ux
        a.y -= uy
        b.x += ux
        b.y += uy
        settled = false
      }
    }

    if (settled) {
      break
    }
  }

  const placed = tiles.map((tile) => {
    const x = 0.5 + (tile.x - 0.5) * CENTER_PULL
    const y = 0.5 + (tile.y - 0.5) * CENTER_PULL
    const half = rotatedHalfExtent(tile.size, tile.rotation)

    return {
      ...tile,
      x: clamp(x, half, 1 - half),
      y: clamp(y, half, 1 - half),
    }
  })

  const byDistanceFromCenter = [...placed]
    .map((tile, index) => ({ index, distance: Math.hypot(tile.x - 0.5, tile.y - 0.5) }))
    .sort((a, b) => b.distance - a.distance)

  const zByIndex = new Map<number, number>()
  byDistanceFromCenter.forEach(({ index }, rank) => zByIndex.set(index, rank))

  return placed.map((tile, index) => ({
    x: tile.x,
    y: tile.y,
    size: tile.size,
    rotation: tile.rotation,
    z: zByIndex.get(index) as number,
  }))
}

export default layoutScatter
