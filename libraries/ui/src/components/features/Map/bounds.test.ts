import { describe, expect, it } from 'vitest'

import {
  boundsContain,
  boundsFromMarkers,
  clampBounds,
  isValidPosition,
  padBounds,
} from './bounds'

import type { MapBounds, MapMarker, MapPosition } from './types'

const at = (lat: number, lng: number): MapMarker => ({ id: `${lat},${lng}`, position: [lat, lng] })

describe('isValidPosition', () => {
  it('accepts an in-range pair', () => {
    expect(isValidPosition([40.7, -73.9])).toBe(true)
    expect(isValidPosition([0, 0])).toBe(true)
  })

  it('accepts the extremes', () => {
    expect(isValidPosition([90, 180])).toBe(true)
    expect(isValidPosition([-90, -180])).toBe(true)
  })

  it('rejects an out-of-range latitude', () => {
    expect(isValidPosition([90.1, 0])).toBe(false)
    expect(isValidPosition([-91, 0])).toBe(false)
  })

  it('rejects an out-of-range longitude', () => {
    expect(isValidPosition([0, 180.5])).toBe(false)
    expect(isValidPosition([0, -181])).toBe(false)
  })

  it('rejects non-finite numbers', () => {
    expect(isValidPosition([NaN, 0])).toBe(false)
    expect(isValidPosition([0, Infinity])).toBe(false)
  })

  it('rejects malformed tuples', () => {
    expect(isValidPosition(undefined as unknown as MapPosition)).toBe(false)
    expect(isValidPosition([1] as unknown as MapPosition)).toBe(false)
    expect(isValidPosition(['1', '2'] as unknown as MapPosition)).toBe(false)
  })
})

describe('boundsFromMarkers', () => {
  it('returns null when there are no markers', () => {
    expect(boundsFromMarkers([])).toBeNull()
  })

  it('returns null when every position is invalid', () => {
    expect(boundsFromMarkers([at(NaN, 0), at(0, 999)])).toBeNull()
  })

  it('spans the extremes of the markers as [southWest, northEast]', () => {
    const bounds = boundsFromMarkers([at(10, 20), at(-5, 40), at(30, -15)])

    expect(bounds).toEqual([[-5, -15], [30, 40]])
  })

  it('ignores invalid positions but keeps the valid ones', () => {
    const bounds = boundsFromMarkers([at(10, 20), at(NaN, 5), at(12, 24)])

    expect(bounds).toEqual([[10, 20], [12, 24]])
  })

  it('returns a degenerate box for a single marker', () => {
    expect(boundsFromMarkers([at(10, 20)])).toEqual([[10, 20], [10, 20]])
  })
})

describe('padBounds', () => {
  it('grows the box by the given ratio of each span', () => {
    const bounds: MapBounds = [[10, 20], [12, 24]]

    expect(padBounds(bounds, { ratio: 0.5, minSpan: 0 })).toEqual([[9, 18], [13, 26]])
  })

  it('expands a degenerate box to the minimum span around its centre', () => {
    const bounds: MapBounds = [[10, 20], [10, 20]]

    expect(padBounds(bounds, { ratio: 0, minSpan: 2 })).toEqual([[9, 19], [11, 21]])
  })

  it('leaves a box that already exceeds the minimum span alone', () => {
    const bounds: MapBounds = [[10, 20], [20, 40]]

    expect(padBounds(bounds, { ratio: 0, minSpan: 2 })).toEqual([[10, 20], [20, 40]])
  })

  it('clamps latitude to the poles', () => {
    const bounds: MapBounds = [[89, 10], [90, 20]]

    expect(padBounds(bounds, { ratio: 1, minSpan: 0 })).toEqual([[88, 0], [90, 30]])
  })

  it('clamps longitude to the antimeridian', () => {
    const bounds: MapBounds = [[0, 175], [1, 180]]

    expect(padBounds(bounds, { ratio: 1, minSpan: 0 })).toEqual([[-1, 170], [2, 180]])
  })
})

describe('clampBounds', () => {
  it('leaves in-range bounds untouched', () => {
    const bounds: MapBounds = [[-10, -20], [10, 20]]

    expect(clampBounds(bounds)).toEqual(bounds)
  })

  it('clamps a viewport that has been zoomed out past the world', () => {
    const bounds: MapBounds = [[-140, -400], [140, 400]]

    expect(clampBounds(bounds)).toEqual([[-90, -180], [90, 180]])
  })
})

describe('boundsContain', () => {
  const bounds: MapBounds = [[10, 20], [20, 40]]

  it('accepts a position inside the box', () => {
    expect(boundsContain(bounds, [15, 30])).toBe(true)
  })

  it('accepts a position on the edge of the box', () => {
    expect(boundsContain(bounds, [10, 20])).toBe(true)
    expect(boundsContain(bounds, [20, 40])).toBe(true)
  })

  it('rejects a position outside the box', () => {
    expect(boundsContain(bounds, [15, 41])).toBe(false)
    expect(boundsContain(bounds, [9, 30])).toBe(false)
  })

  it('rejects an invalid position', () => {
    expect(boundsContain(bounds, [NaN, 30])).toBe(false)
  })
})
