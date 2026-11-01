import { DripWorld, Route, depthFraction, headAt, planRoute } from './dripRoutes'

/* Each capsule is ax, ay, bx, by, ra, rb: a stroke of paint from a to b, its radius running from ra to rb.
   Coordinates are CSS pixels relative to the canvas's top-left corner. */
export const CAPSULE_FLOATS = 6
export const MAX_CAPSULES = 4096

/* Where across the page the two great blobs hang (a fraction of its width), when they start to sag, and
   how wide they are in CSS px */
const BLOBS = [
  { at: 0.34, delay: 3, width: 120 },
  { at: 0.74, delay: 20, width: 160 },
]

/* The curtain's hem is sampled at most this many times across the page, at least this far apart */
export const MAX_HEM_SAMPLES = 1024
const HEM_STEP = 4

/* The last seconds of a drip's life, over which it thins away */
const FADE_SEC = 6

/* How much fuller than its stream the bead at a drip's front is, and the smallest it gets */
const BEAD_RATIO = 1.2
const BEAD_MIN = 3.5

/* How long the lip swells over a spot before the drip there breaks away */
const SWELL_SEC = 3

export interface DripTuning {
  /* Drips on the page per 1000 CSS pixels of width */
  density: number
  /* Multiplies every drip's thickness */
  thickness: number
  /* Seconds a drip's paint stays, on average, after it stops moving and before it thins away */
  linger: number
}

/* One pour: when it leaves the ledge, the way it goes, and when it has thinned away */
interface Life {
  start: number
  end: number
  route: Route
  phase: number
}

const hash = (x: number) => {
  const s = Math.sin(x * 12.9898) * 43758.5453
  return s - Math.floor(s)
}

/* Smooth 1D value noise, 0..1 */
const noise = (x: number) => {
  const i = Math.floor(x)
  const f = x - i
  const u = f * f * (3 - 2 * f)
  return hash(i) + (hash(i + 1) - hash(i)) * u
}

/* Turns the drips' routes and the clock into the strokes visible in the canvas's window on the page */
export class DripScene {
  private world: DripWorld | null = null
  /* each drip's pours, one after another; only the current one is kept */
  private readonly lives = new Map<number, Life>()
  /* How far below the ledge the curtain hangs, sampled every hemStep CSS px across the page */
  readonly hem = new Float32Array(MAX_HEM_SAMPLES)
  hemCount = 0
  hemStep = HEM_STEP

  setWorld(world: DripWorld): void {
    this.world = world
    this.lives.clear()
  }

  /* The drip's pour at time t, planning the next ones as time passes; null between pours */
  private lifeAt(index: number, t: number, linger: number): Life | null {
    const world = this.world as DripWorld
    let life = this.lives.get(index)
    let cycle = 0
    if (!life) {
      const start = 0.6 + index * 1.1 + 2 * hash(index + 0.7)
      life = this.plan(world, index, cycle, start, linger)
    }
    /* a page left open for a long time skips ahead rather than replaying every pour it missed */
    while (life.end < t) {
      cycle = Math.round(life.phase) + 1
      const gap = 1 + 5 * hash(index * 3.1 + cycle)
      const start = t - life.end > 600 ? t : life.end + gap
      life = this.plan(world, index, cycle, start, linger)
    }
    this.lives.set(index, life)
    return t >= life.start - SWELL_SEC ? life : null
  }

  private plan(world: DripWorld, index: number, cycle: number, start: number, linger: number): Life {
    const route = planRoute(world, index * 1009 + cycle * 7919 + 1)
    const travel = route.times[route.times.length - 1]
    const stay = linger * (0.6 + 0.8 * hash(index + cycle * 0.37))
    return { start, end: start + travel + stay, route, phase: cycle }
  }

  /* Writes the strokes between top and bottom (root coordinates) into out and returns how many there are */
  build(t: number, top: number, bottom: number, tuning: DripTuning, out: Float32Array): number {
    const world = this.world
    if (!world) return 0
    let n = 0
    const pad = 80
    const push = (ax: number, ay: number, bx: number, by: number, ra: number, rb: number) => {
      if (n >= MAX_CAPSULES || ra + rb <= 0.2) return
      const r = Math.max(ra, rb)
      if (Math.max(ay, by) + r < top - pad || Math.min(ay, by) - r > bottom + pad) return
      const o = n * CAPSULE_FLOATS
      out[o] = ax
      out[o + 1] = ay - top
      out[o + 2] = bx
      out[o + 3] = by - top
      out[o + 4] = ra
      out[o + 5] = rb
      n++
    }

    const count = Math.max(1, Math.round((world.width / 1000) * tuning.density))
    const swells: Array<{ x: number, amount: number }> = []
    const pouring: Array<{ index: number, life: Life, local: number }> = []
    for (let i = 0; i < count; i++) {
      const life = this.lifeAt(i, t, tuning.linger)
      if (!life) continue
      const local = t - life.start
      /* the curtain sags into a funnel over the spot before the drip breaks away from it, and slowly fills
         back in once it is pouring */
      const swell = local < 0 ? (local + SWELL_SEC) / SWELL_SEC : Math.exp(-local / 25)
      if (swell > 0.02) swells.push({ x: life.route.points[0].x, amount: swell })
      if (local >= 0) pouring.push({ index: i, life, local })
    }

    /* The curtain, drawn by the shader as one sheet from this profile: paint as thick as caramel creeping
       over the ledge, hanging only a little below it for most of the way, much further in a broad drape
       here and there, and sagging into a funnel wherever a drip is about to break away or is pouring */
    const creep = t * 0.012
    this.hemStep = Math.max(HEM_STEP, world.width / (MAX_HEM_SAMPLES - 2))
    this.hemCount = Math.min(MAX_HEM_SAMPLES, Math.ceil(world.width / this.hemStep) + 2)
    for (let j = 0; j < this.hemCount; j++) {
      const x = j * this.hemStep
      let length = 3 + 7 * noise(x * 0.012 + 3.7 + creep)
      const drape = noise(x * 0.0022 + 11.3 + creep * 0.5)
      length += 85 * Math.pow(Math.max(0, drape - 0.5) / 0.5, 2)
      for (const s of swells) {
        const d = (x - s.x) / 85
        length += 90 * s.amount * Math.exp(-d * d)
      }
      /* two great blobs that keep sagging for minutes, until they hang down over the first headline */
      for (const blob of BLOBS) {
        const grow = 1 - Math.exp(-Math.max(0, t - blob.delay) / 120)
        const cx = world.width * (blob.at + 0.02 * Math.sin(t * 0.013 + blob.delay))
        const d = (x - cx) / blob.width
        length += 340 * grow * Math.exp(-d * d)
      }
      this.hem[j] = length * tuning.thickness
    }
    const hemAt = (x: number) => this.hem[Math.min(this.hemCount - 1, Math.max(0, Math.round(x / this.hemStep)))]

    for (const { index, life, local } of pouring) {
      const { route } = life
      const fade = Math.min(1, local / 0.8, (life.end - t) / FADE_SEC)
      const phase = hash(index + life.phase * 0.61) * 50
      const scale = route.weight * tuning.thickness * fade
      /* how far down the stream leaves the curtain, which is where its cone starts to narrow */
      const exit = hemAt(route.points[0].x)
      /* Paint pours out of the curtain as a broad cone, like a stalactite, narrowing into the stream over
         its first couple of hundred pixels; the stream gets heavier the further down it goes, and swells and
         narrows a little along the way so it never reads as a ruled line. Where it lands on something it
         spreads into a thinner film, thinner the further it has spread. */
      const radius = (k: number, kind: string) => {
        const s = route.dist[k]
        const depth = Math.pow(depthFraction(world, route.points[k].y), 0.8)
        const cone = 22 * Math.pow(Math.max(0, 1 - Math.max(0, s - exit) / 320), 1.6)
        const body = 2.8 + 4 * depth + cone
        const wobble = 1 + 0.22 * Math.sin(s * 0.045 + phase) + 0.12 * Math.sin(s * 0.13 + phase * 2)
        const film = kind === 'flow' ? 0.65 * Math.max(0.45, Math.exp(-route.spread[k] / 220)) : kind === 'over' ? 0.8 : 1
        return scale * body * wobble * film
      }

      const head = headAt(route, local)
      const pts = route.points
      /* the drip begins inside the curtain, so its rounded start never pokes up above the ledge */
      const startY = (k: number, kind: string) => (k === 0 ? pts[0].y + radius(0, kind) : pts[k].y)
      for (let k = 1; k <= head.index; k++) {
        const a = pts[k - 1]
        const b = pts[k]
        push(a.x, startY(k - 1, b.kind), b.x, b.y, radius(k - 1, b.kind), radius(k, b.kind))
      }
      const at = pts[head.index]
      if (head.arrived < 0) {
        const next = pts[head.index + 1]
        const hx = at.x + (next.x - at.x) * head.frac
        const hy = at.y + (next.y - at.y) * head.frac
        const ra = radius(head.index, next.kind)
        const rb = ra + (radius(head.index + 1, next.kind) - ra) * head.frac
        if (next.kind === 'flow') {
          /* spreading across a surface the front is only a little fuller than the film behind it */
          push(at.x, at.y, hx, hy, ra, rb * 1.15)
        } else {
          const y0 = startY(head.index, next.kind)
          push(at.x, y0, hx, Math.max(hy, y0), ra, rb * 1.2)
          /* the bead of paint at the front of the drip */
          const bead = Math.max(rb * BEAD_RATIO, BEAD_MIN * scale)
          push(hx, hy, hx, hy + bead * 0.5, bead, bead * 0.85)
        }
        continue
      }

      const r = radius(head.index, at.kind)
      if (route.end === 'pool') {
        /* spreading out across the floor into a film that thins as it widens, fullest where the drip landed */
        const grow = Math.min(1, head.arrived / 25)
        const spread = (12 + 130 * grow) * route.weight
        const rp = Math.max(r * 0.9, 4 * scale) * (1 - 0.35 * grow)
        push(at.x, at.y - rp * 0.8, at.x - spread, at.y - rp * 0.35, rp, rp * 0.35)
        push(at.x, at.y - rp * 0.8, at.x + spread, at.y - rp * 0.35, rp, rp * 0.35)
      } else {
        /* caught on the wall: the bead slowly sags as more paint gathers behind it */
        const sag = Math.min(18, head.arrived * 0.6)
        const bead = Math.max(r * BEAD_RATIO, BEAD_MIN * scale) + Math.min(r * 0.3, head.arrived * 0.02)
        push(at.x, at.y, at.x, at.y + sag, bead, bead * 0.85)
      }
    }
    return n
  }
}
