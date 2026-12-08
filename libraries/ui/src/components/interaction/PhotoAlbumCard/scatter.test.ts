import { describe, expect, it } from 'vitest'

import {
  MAX_SCATTER_THUMBS,
  ROTATION_RANGE_DEG,
  layoutScatter,
  thumbSizeForCount,
} from './scatter'

const SEEDS = ['a1f0c2d4-0000-4000-8000-000000000001', 'holiday', '42', 'Iceland 2024']
const COUNTS = Array.from({ length: MAX_SCATTER_THUMBS }, (unused, i) => i + 1)

/**
 * Half the cell width a tile covers on each axis once it has been rotated.
 */
function halfExtent(size: number, rotationDeg: number): number {
  const radians = (rotationDeg * Math.PI) / 180

  return (size / 2) * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)))
}

describe('layoutScatter', () => {
  it('lays out one tile per photo', () => {
    for (const count of COUNTS) {
      expect(layoutScatter(count, 'seed')).toHaveLength(count)
    }
  })

  it('draws nothing for an empty album', () => {
    expect(layoutScatter(0, 'seed')).toEqual([])
    expect(layoutScatter(-3, 'seed')).toEqual([])
  })

  it('never lays out more than the cap', () => {
    expect(layoutScatter(50, 'seed')).toHaveLength(MAX_SCATTER_THUMBS)
  })

  it('is deterministic for a given seed', () => {
    for (const seed of SEEDS) {
      expect(layoutScatter(7, seed)).toEqual(layoutScatter(7, seed))
    }
  })

  it('lays out different piles for different seeds', () => {
    expect(layoutScatter(6, SEEDS[0])).not.toEqual(layoutScatter(6, SEEDS[1]))
  })

  it('keeps every tile inside the cell at every count', () => {
    for (const seed of SEEDS) {
      for (const count of COUNTS) {
        for (const tile of layoutScatter(count, seed)) {
          const half = halfExtent(tile.size, tile.rotation)

          expect(tile.x - half).toBeGreaterThanOrEqual(-1e-9)
          expect(tile.x + half).toBeLessThanOrEqual(1 + 1e-9)
          expect(tile.y - half).toBeGreaterThanOrEqual(-1e-9)
          expect(tile.y + half).toBeLessThanOrEqual(1 + 1e-9)
        }
      }
    }
  })

  it('shrinks the tiles as the pile grows', () => {
    for (let count = 2; count <= MAX_SCATTER_THUMBS; count++) {
      expect(thumbSizeForCount(count)).toBeLessThan(thumbSizeForCount(count - 1))
    }
  })

  it('makes a lone photo far bigger than a full pile', () => {
    const [alone] = layoutScatter(1, SEEDS[0])
    const full = layoutScatter(MAX_SCATTER_THUMBS, SEEDS[0])
    const largestOfFull = Math.max(...full.map(({ size }) => size))

    expect(alone.size).toBeGreaterThan(largestOfFull * 2)
  })

  it('rotates every tile within the allowed range', () => {
    for (const seed of SEEDS) {
      for (const count of COUNTS) {
        for (const { rotation } of layoutScatter(count, seed)) {
          expect(Math.abs(rotation)).toBeLessThanOrEqual(ROTATION_RANGE_DEG)
        }
      }
    }
  })

  it('stacks the centre-most tile on top', () => {
    for (const seed of SEEDS) {
      const tiles = layoutScatter(MAX_SCATTER_THUMBS, seed)
      const byZ = [...tiles].sort((a, b) => a.z - b.z)
      const distances = byZ.map(({ x, y }) => Math.hypot(x - 0.5, y - 0.5))

      for (let i = 1; i < distances.length; i++) {
        expect(distances[i]).toBeLessThanOrEqual(distances[i - 1] + 1e-9)
      }
    }
  })

  it('gives every tile its own paint order', () => {
    const tiles = layoutScatter(MAX_SCATTER_THUMBS, SEEDS[0])

    expect(new Set(tiles.map(({ z }) => z)).size).toBe(MAX_SCATTER_THUMBS)
  })

  it('keeps the pile clustered around the centre', () => {
    for (const seed of SEEDS) {
      const tiles = layoutScatter(MAX_SCATTER_THUMBS, seed)
      const meanX = tiles.reduce((sum, { x }) => sum + x, 0) / tiles.length
      const meanY = tiles.reduce((sum, { y }) => sum + y, 0) / tiles.length

      expect(Math.abs(meanX - 0.5)).toBeLessThan(0.12)
      expect(Math.abs(meanY - 0.5)).toBeLessThan(0.12)
    }
  })
})
