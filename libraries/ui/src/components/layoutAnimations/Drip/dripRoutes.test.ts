import { describe, expect, it } from 'vitest'

import { DripWorld, PaintMask, headAt, isSolid, planRoute } from './dripRoutes'

const WIDTH = 800
const HEIGHT = 3000

/* A mask at half resolution with solid rectangles, given in CSS pixels */
function maskWith(rects: Array<[number, number, number, number]>): PaintMask {
  const scale = 0.5
  const w = WIDTH * scale
  const h = HEIGHT * scale
  const solid = new Uint8Array(w * h)
  for (const [x0, y0, x1, y1] of rects) {
    for (let y = Math.floor(y0 * scale); y < Math.floor(y1 * scale); y++) {
      for (let x = Math.floor(x0 * scale); x < Math.floor(x1 * scale); x++) solid[y * w + x] = 1
    }
  }
  return { w, h, scale, solid }
}

const world = (mask: PaintMask | null): DripWorld => ({ width: WIDTH, sourceY: 900, floorY: 2800, mask })

const seeds = Array.from({ length: 60 }, (_, i) => i * 7919 + 13)

describe('planRoute', () => {
  it('falls from the ledge and either pools on the floor or is caught on the wall', () => {
    for (const seed of seeds) {
      const route = planRoute(world(null), seed)
      const last = route.points[route.points.length - 1]
      expect(route.points[0].y).toBe(900)
      expect(['pool', 'stuck']).toContain(route.end)
      if (route.end === 'pool') expect(last.y).toBe(2800)
      else expect(last.y).toBeLessThan(2800)
    }
  })

  it('runs out of paint partway down for most drips, at depths spread down the page', () => {
    const routes = Array.from({ length: 400 }, (_, i) => planRoute(world(null), i * 104729 + 7))
    const pooled = routes.filter((r) => r.end === 'pool').length / routes.length
    expect(pooled).toBeGreaterThan(0.25)
    expect(pooled).toBeLessThan(0.45)

    const depths = routes.filter((r) => r.end === 'stuck').map((r) => (r.points[r.points.length - 1].y - 900) / 1900)
    expect(depths.some((d) => d < 0.3)).toBe(true)
    expect(depths.some((d) => d > 0.7)).toBe(true)
  })

  it('is the same route every time for the same seed', () => {
    const mask = maskWith([[100, 1400, 700, 1500]])
    expect(planRoute(world(mask), 42)).toEqual(planRoute(world(mask), 42))
  })

  it('catches on a letter and leaves it over the front or off an edge, never through it', () => {
    const mask = maskWith([[100, 1400, 700, 1500]])
    let caught = 0
    for (const seed of seeds) {
      const route = planRoute(world(mask), seed)
      const kinds = route.points.map((p) => p.kind)
      if (kinds.includes('flow') || kinds.includes('over')) caught++
      for (const p of route.points) {
        if (p.kind === 'fall' || p.kind === 'flow') expect(isSolid(mask, p.x, p.y)).toBe(false)
      }
    }
    expect(caught).toBeGreaterThan(0)
  })

  it('times the route so the head only moves forward', () => {
    const mask = maskWith([[100, 1400, 700, 1500], [300, 2000, 500, 2100]])
    for (const seed of seeds) {
      const { times } = planRoute(world(mask), seed)
      for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThanOrEqual(times[i - 1])
    }
  })
})

describe('headAt', () => {
  it('walks the route and reports arrival once the time runs out', () => {
    const route = planRoute(world(null), 7)
    const total = route.times[route.times.length - 1]
    expect(headAt(route, 0)).toMatchObject({ index: 0, arrived: -1 })
    expect(headAt(route, total / 2).arrived).toBe(-1)
    expect(headAt(route, total + 3)).toMatchObject({ index: route.points.length - 1, arrived: 3 })
  })
})
