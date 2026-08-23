import { describe, expect, it } from 'vitest'

import {
  createClusterIndex,
  getClusterExpansionZoom,
  getClusterLeaves,
  getClusterNodes,
} from './clustering'

import type { MapBounds, MapMarker } from './types'

const WORLD: MapBounds = [[-90, -180], [90, 180]]

/** Five markers within a few hundred metres of each other in Manhattan. */
const HUDDLE: MapMarker<{ name: string }>[] = [
  { id: 'a', position: [40.7910, -73.9753], data: { name: 'a' } },
  { id: 'b', position: [40.7912, -73.9754], data: { name: 'b' } },
  { id: 'c', position: [40.7914, -73.9755], data: { name: 'c' } },
  { id: 'd', position: [40.7916, -73.9756], data: { name: 'd' } },
  { id: 'e', position: [40.7918, -73.9757], data: { name: 'e' } },
]

const markerNodes = <T>(nodes: ReturnType<typeof getClusterNodes<T>>) =>
  nodes.flatMap((node) => (node.type === 'marker' ? [node.marker] : []))

const clusterNodes = <T>(nodes: ReturnType<typeof getClusterNodes<T>>) =>
  nodes.flatMap((node) => (node.type === 'cluster' ? [node.cluster] : []))

describe('getClusterNodes', () => {
  it('keeps far-apart points as individual markers', () => {
    const index = createClusterIndex([
      { id: 'nyc', position: [40.7128, -74.006] },
      { id: 'syd', position: [-33.8688, 151.2093] },
    ])

    const nodes = getClusterNodes(index, WORLD, 4)

    expect(clusterNodes(nodes)).toHaveLength(0)
    expect(markerNodes(nodes).map((m) => m.id).sort()).toEqual(['nyc', 'syd'])
  })

  it('collapses nearby points into a single cluster at low zoom', () => {
    const index = createClusterIndex(HUDDLE)

    const nodes = getClusterNodes(index, WORLD, 2)
    const clusters = clusterNodes(nodes)

    expect(clusters).toHaveLength(1)
    expect(clusters[0].count).toBe(5)
    expect(markerNodes(nodes)).toHaveLength(0)
  })

  it('splits the cluster back into markers at high zoom', () => {
    const index = createClusterIndex(HUDDLE)

    const nodes = getClusterNodes(index, WORLD, 20)

    expect(clusterNodes(nodes)).toHaveLength(0)
    expect(markerNodes(nodes)).toHaveLength(5)
  })

  it('does not transpose latitude and longitude', () => {
    const index = createClusterIndex([{ id: 'p', position: [1, 100] }])

    const [marker] = markerNodes(getClusterNodes(index, WORLD, 10))

    expect(marker.position[0]).toBeCloseTo(1, 6)
    expect(marker.position[1]).toBeCloseTo(100, 6)
  })

  it('finds a point when the bounds enclose its real lat/lng', () => {
    const index = createClusterIndex([{ id: 'p', position: [1, 100] }])

    expect(getClusterNodes(index, [[0, 99], [2, 101]], 10)).toHaveLength(1)
  })

  it('excludes points outside the requested bounds', () => {
    const index = createClusterIndex([{ id: 'p', position: [1, 100] }])

    expect(getClusterNodes(index, [[0, 0], [2, 10]], 10)).toHaveLength(0)
  })

  it('carries the marker id and data through the index', () => {
    const index = createClusterIndex(HUDDLE)

    const [marker] = markerNodes(getClusterNodes(index, WORLD, 20)).filter((m) => m.id === 'c')

    expect(marker.data).toEqual({ name: 'c' })
  })

  it('drops markers with invalid positions', () => {
    const index = createClusterIndex([
      { id: 'good', position: [10, 10] },
      { id: 'bad', position: [NaN, 10] },
      { id: 'alsoBad', position: [10, 999] },
    ])

    const nodes = getClusterNodes(index, WORLD, 20)

    expect(markerNodes(nodes).map((m) => m.id)).toEqual(['good'])
  })

  it('tolerates a viewport zoomed out past the edges of the world', () => {
    const index = createClusterIndex([{ id: 'p', position: [1, 100] }])

    expect(getClusterNodes(index, [[-120, -400], [120, 400]], 1)).toHaveLength(1)
  })

  it('accepts a fractional zoom from a mid-animation map', () => {
    const index = createClusterIndex(HUDDLE)

    expect(getClusterNodes(index, WORLD, 2.4)).toHaveLength(1)
  })

  it('handles thousands of points', () => {
    const markers: MapMarker[] = Array.from({ length: 5000 }, (_, i) => ({
      id: i,
      position: [40 + (i % 100) * 0.001, -74 + Math.floor(i / 100) * 0.001],
    }))

    const index = createClusterIndex(markers)
    const nodes = getClusterNodes(index, WORLD, 3)

    expect(nodes.length).toBeGreaterThan(0)
    expect(nodes.length).toBeLessThan(markers.length)
    expect(clusterNodes(nodes).reduce((sum, c) => sum + c.count, 0) + markerNodes(nodes).length)
      .toBe(5000)
  })
})

describe('getClusterExpansionZoom', () => {
  it('returns a zoom deeper than the one the cluster was seen at', () => {
    const index = createClusterIndex(HUDDLE)
    const [cluster] = clusterNodes(getClusterNodes(index, WORLD, 2))

    expect(getClusterExpansionZoom(index, cluster.id)).toBeGreaterThan(2)
  })
})

describe('getClusterLeaves', () => {
  it('returns the markers inside a cluster', () => {
    const index = createClusterIndex(HUDDLE)
    const [cluster] = clusterNodes(getClusterNodes(index, WORLD, 2))

    const leaves = getClusterLeaves(index, cluster.id)

    expect(leaves.map((m) => m.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(leaves.every((m) => m.data)).toBe(true)
  })

  it('honours the limit', () => {
    const index = createClusterIndex(HUDDLE)
    const [cluster] = clusterNodes(getClusterNodes(index, WORLD, 2))

    expect(getClusterLeaves(index, cluster.id, 2)).toHaveLength(2)
  })
})
