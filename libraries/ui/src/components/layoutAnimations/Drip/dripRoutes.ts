/* Where each drip of paint goes, worked out on the CPU whenever the page's layout changes, and where along
   its way it has got to at a given moment. Drips follow fixed routes rather than a fluid simulation so a
   page of any length costs the same, scrolling back up shows the same paint, and how much paint there is
   stays a design decision. All lengths are CSS pixels in the page root's coordinates, y downward. */

/* Which pixels of the page paint can rest on: the glyphs of the headlines and the floor */
export interface PaintMask {
  w: number
  h: number
  /* Mask pixels per CSS pixel */
  scale: number
  /* 1 where paint can rest */
  solid: Uint8Array
}

export interface DripWorld {
  width: number
  /* The ledge the paint pours over: the bottom of the hero */
  sourceY: number
  /* The top of the floor (the footer), where the paint ends up pooling */
  floorY: number
  mask: PaintMask | null
}

/* How the paint arrived at a point: falling down the wall, flowing along the top of a letter, or pouring
   down over the front of one */
export type LegKind = 'fall' | 'flow' | 'over'

export interface RoutePoint {
  x: number
  y: number
  kind: LegKind
}

/* A route ends pooled on the floor, caught partway down the wall, or out of steps */
export type RouteEnd = 'pool' | 'stuck' | 'open'

export interface Route {
  points: RoutePoint[]
  /* Seconds after the pour at which the head reaches each point */
  times: number[]
  /* Distance along the route to each point */
  dist: number[]
  /* How far the paint has spread across a surface by each point since it last landed; 0 while falling */
  spread: number[]
  end: RouteEnd
  /* Thickness multiplier for this drip */
  weight: number
}

/* Deterministic random numbers, so a drip's route is the same every time its seed comes round */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const MAX_LEGS = 16
const MAX_FLOW = 600
/* Speeds in CSS px/s: runny near the ledge, slow and heavy far down the page */
const SPEED_TOP = 220
const SPEED_DEEP = 28
/* The depth at which the paint reaches its heaviest */
const HEAVY_DEPTH = 2200

export function depthFraction(world: DripWorld, y: number): number {
  return Math.min(1, Math.max(0, (y - world.sourceY) / HEAVY_DEPTH))
}

export function isSolid(mask: PaintMask | null, x: number, y: number): boolean {
  if (!mask) return false
  const mx = Math.floor(x * mask.scale)
  const my = Math.floor(y * mask.scale)
  if (mx < 0 || my < 0 || mx >= mask.w || my >= mask.h) return false
  return mask.solid[my * mask.w + mx] === 1
}

/* Plans one drip's route from a random spot on the ledge down the page */
export function planRoute(world: DripWorld, seed: number): Route {
  const rand = mulberry32(seed)
  const { mask, floorY } = world
  const solid = (x: number, y: number) => y >= floorY || isSolid(mask, x, y)
  const step = mask ? 1 / mask.scale : 2
  const margin = Math.min(40, world.width * 0.05)

  let x = margin + rand() * (world.width - 2 * margin)
  let y = world.sourceY
  const points: RoutePoint[] = [{ x, y, kind: 'fall' }]
  /* Most drips run out of paint before the floor: only about a third make it all the way down, and the
     rest stop at depths spread evenly down the page */
  const stickAt = rand() < 0.65 ? world.sourceY + (floorY - world.sourceY) * (0.06 + 0.88 * rand()) : Infinity
  const pushFall = (toY: number) => {
    /* a falling drip wanders a hair from side to side rather than running ruler-straight */
    const from = y
    const n = Math.max(1, Math.floor((toY - from) / 48))
    for (let i = 1; i <= n; i++) {
      const py = from + ((toY - from) * i) / n
      let wobble = i === n ? 0 : (rand() - 0.5) * 3
      /* a drip running down beside a letter must not wobble into it */
      if (isSolid(mask, x + wobble, py)) wobble = 0
      points.push({ x: x + wobble, y: py, kind: 'fall' })
    }
    y = toY
  }
  const pourOver = () => {
    let oy = y + step
    while (oy < floorY && isSolid(mask, x, oy)) oy += step
    points.push({ x, y: oy, kind: 'over' })
    y = oy
  }

  for (let leg = 0; leg < MAX_LEGS; leg++) {
    /* paint that poured past the depth where the wall would have caught it is caught where it now is */
    const limit = Math.max(y, Math.min(stickAt, floorY))
    let fy = y
    while (fy + step < limit && !solid(x, fy + step)) fy += step
    if (fy + step >= limit) {
      pushFall(limit)
      return finish(world, points, limit >= floorY ? 'pool' : 'stuck', rand)
    }
    pushFall(fy)

    /* Landed on a letter: most paint pours straight on down over its face, and the rest runs along the
       top until it finds an edge to fall from */
    if (rand() < 0.8) {
      pourOver()
      continue
    }
    const dir = rand() < 0.5 ? -1 : 1
    let travelled = 0
    let sinceMark = 0
    let blocked = false
    while (travelled < MAX_FLOW) {
      const nx = x + dir * step
      if (nx < 0 || nx >= world.width) break
      if (solid(nx, y)) {
        let up = y
        let k = 0
        while (k < 6 && solid(nx, up)) {
          up -= step
          k++
        }
        if (solid(nx, up)) {
          blocked = true
          break
        }
        y = up
      } else if (!solid(nx, y + step)) {
        let down = y + step
        let k = 0
        while (k < 4 && !solid(nx, down + step)) {
          down += step
          k++
        }
        if (!solid(nx, down + step)) {
          /* off the edge: it falls from just clear of the letter */
          x = nx + dir * step
          break
        }
        y = down
      }
      x = nx
      travelled += step
      sinceMark += step
      if (sinceMark >= 10) {
        points.push({ x, y, kind: 'flow' })
        sinceMark = 0
      }
    }
    points.push({ x, y, kind: 'flow' })
    if (blocked) pourOver()
  }
  return finish(world, points, 'open', rand)
}

/* Times the route: speed falls with depth, and drifts up and down along the way so the paint stalls in
   places and surges in others */
function finish(world: DripWorld, points: RoutePoint[], end: RouteEnd, rand: () => number): Route {
  const times = [0]
  const dist = [0]
  const spread = [0]
  const surge = rand() * 100
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]
    const b = points[i]
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const depth = depthFraction(world, (a.y + b.y) / 2)
    let speed = SPEED_TOP + (SPEED_DEEP - SPEED_TOP) * Math.pow(depth, 0.6)
    if (b.kind === 'flow') speed *= 0.3
    if (b.kind === 'over') speed *= 0.45
    const wander = 0.5 + 0.5 * Math.sin((a.y + b.y) * 0.013 + surge) + 0.25 * Math.sin(a.y * 0.051 + surge * 2)
    speed *= 0.35 + 1.1 * Math.max(0, wander)
    times.push(times[i - 1] + len / Math.max(1, speed))
    dist.push(dist[i - 1] + len)
    spread.push(b.kind === 'fall' ? 0 : spread[i - 1] + len)
  }
  return { points, times, dist, spread, end, weight: 0.7 + 0.6 * rand() }
}

/* Where the head of the drip is at `elapsed` seconds after the pour: the index of the last point reached
   and how far it is along the next leg */
export function headAt(route: Route, elapsed: number): { index: number, frac: number, arrived: number } {
  const { times } = route
  const last = times.length - 1
  if (elapsed >= times[last]) return { index: last, frac: 0, arrived: elapsed - times[last] }
  let i = 0
  while (i < last && times[i + 1] <= elapsed) i++
  const span = times[i + 1] - times[i]
  return { index: i, frac: span > 0 ? (elapsed - times[i]) / span : 1, arrived: -1 }
}
