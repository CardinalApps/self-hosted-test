import type { SongArc, SongArcParams } from './songArc'

export interface LeaderParams extends SongArcParams {
  /* The middle of the leader's home ground, as a share of the hero's width and height */
  centerX: number
  centerY: number
  /* How many turns the leader makes; 1 is about one every two seconds in the verse */
  leaderSpeed: number
  /* How much of the hero it roams, 0..1; at 1 it swoops all the way left, above and below the card */
  leaderRange: number
  /* How bold its moves are, 0..2: wider turns, more loops and more bounces */
  daring: number
  /* How often it dips to the water, 0..2 */
  dipRate: number
  /* How high it flies and how hard it bounces off the water, 0..2 */
  dipDepth: number
}

/* A point the leader passes through: x and y as shares of the hero's width and height, a its height above the water
   in hero heights */
type Waypoint = { t: number, x: number, y: number, a: number }

/* A loop-the-loop in the plane of the screen, over the top */
type Loop = { start: number, end: number, radius: number, dir: [number, number] | null, under: boolean }

/* A dip: the leader drops to the water, touches it, bounces off it a few times and climbs away */
type Dip = { start: number, touches: number[], heights: number[], end: number }

export type LeaderTouch = { at: number, x: number, y: number, strength: number }

/* Seconds the leader takes to drop to the water before its first touch, and to climb back after its last */
const DIP_IN = 0.55
const DIP_OUT = 0.7

/* How the leader's daring builds through the song: calm verse, bolder build, boldest hook, gentle settle */
const SECTION_DARING = [0.3, 0.65, 1, 0.4]

/* Turns a second in each section at leaderSpeed 1 */
const SECTION_RATE = [0.42, 0.62, 0.8, 0.45]

const fract = (v: number) => v - Math.floor(v)
const hashN = (n: number, salt: number) => fract(Math.sin(n * 127.1 + salt * 311.7) * 43758.5453)
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/* The lead bird's flight: a seeded dance over the water that the whole flock follows. Each pass through the song
   lays down its own turns, loops and dips, calm in the verse and boldest on the hook. Like the song it is a pure
   function of time, so any moment, past or present, can be found on its own */
export class LeaderPath {
  private points: Waypoint[] = []
  private loops: Loop[] = []
  private dips: Dip[] = []
  private passes = 0
  private heading = 0
  private turnDir = 1
  private key = ''
  private params: LeaderParams | null = null
  private readonly arc: SongArc

  constructor(arc: SongArc) {
    this.arc = arc
  }

  /* Where the leader is at time t, in hero heights with y down: x, y on screen, and the y of the water beneath it,
     which is where it touches down and what its reflection mirrors about */
  at(t: number, params: LeaderParams, aspect: number, out: number[] = [0, 0, 0]): number[] {
    this.prepare(params)
    this.extendTo(t + 3)
    const pts = this.points
    let lo = 0
    let hi = pts.length - 1
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1
      if (pts[mid].t <= t) lo = mid
      else hi = mid
    }
    const p1 = pts[lo]
    const p2 = pts[Math.min(lo + 1, pts.length - 1)]
    const p0 = pts[Math.max(lo - 1, 0)]
    const p3 = pts[Math.min(lo + 2, pts.length - 1)]
    const h = Math.max(1e-3, p2.t - p1.t)
    const s = clamp((t - p1.t) / h, 0, 1)
    const s2 = s * s
    const s3 = s2 * s
    const b0 = 2 * s3 - 3 * s2 + 1
    const b1 = s3 - 2 * s2 + s
    const b2 = -2 * s3 + 3 * s2
    const b3 = s3 - s2
    const m1 = h / Math.max(1e-3, p2.t - p0.t)
    const m2 = h / Math.max(1e-3, p3.t - p1.t)
    const c1 = b1 * m1
    const c3 = b3 * m2
    let x = (b0 * p1.x + c1 * (p2.x - p0.x) + b2 * p2.x + c3 * (p3.x - p1.x)) * aspect
    const y = b0 * p1.y + c1 * (p2.y - p0.y) + b2 * p2.y + c3 * (p3.y - p1.y)
    const base = Math.max(0, b0 * p1.a + c1 * (p2.a - p0.a) + b2 * p2.a + c3 * (p3.a - p1.a))
    let a = base

    const loop = this.loops[latest(this.loops, t)]
    if (loop && t < loop.end) {
      const dir = loop.dir ?? this.loopDir(loop, params, aspect)
      const u = (t - loop.start) / (loop.end - loop.start)
      const theta = 2 * Math.PI * u - Math.sin(2 * Math.PI * u)
      // Over the top, toward the side of the heading that faces up the screen; under, near the top edge
      const flip = (dir[0] > 0) !== loop.under ? 1 : -1
      const ux = flip * dir[1]
      const uy = -flip * dir[0]
      const ox = loop.radius * (dir[0] * Math.sin(theta) + ux * (1 - Math.cos(theta)))
      const oy = loop.radius * (dir[1] * Math.sin(theta) + uy * (1 - Math.cos(theta)))
      x += ox
      a = Math.max(0, a - oy)
    }

    const dip = this.dips[latest(this.dips, t)]
    if (dip && t < dip.end) {
      a = dipHeight(dip, t, base)
    }

    // Eased back from the hero's edges, so even its widest loops stay on screen
    const sy = softLimit(y + base - a, 0.04, 0.95)
    out[0] = softLimit(x, 0.02 * aspect, 0.98 * aspect)
    out[1] = sy
    out[2] = y + base + sy - (y + base - a)
    return out
  }

  // Every touch on the water between two moments, with where it landed
  touches(from: number, to: number, params: LeaderParams, aspect: number): LeaderTouch[] {
    this.prepare(params)
    this.extendTo(to + 3)
    const found: LeaderTouch[] = []
    const p = [0, 0, 0]
    for (let i = Math.max(0, latest(this.dips, from)); i < this.dips.length; i++) {
      const dip = this.dips[i]
      if (dip.start > to) break
      if (dip.end < from) continue
      dip.touches.forEach((at, i) => {
        if (at < from || at > to) return
        this.at(at, params, aspect, p)
        const drop = i === 0 ? 0.08 : dip.heights[i - 1]
        found.push({ at, x: p[0], y: p[2], strength: clamp(0.35 + 6 * drop, 0.35, 1.2) })
      })
    }
    return found
  }

  private prepare(params: LeaderParams): void {
    if (params === this.params) {
      return
    }
    const keys: (keyof LeaderParams)[] = [
      'centerX',
      'centerY',
      'leaderSpeed',
      'leaderRange',
      'daring',
      'dipRate',
      'dipDepth',
      'verseLength',
      'buildLength',
      'hookLength',
      'settleLength',
      'variation',
    ]
    const key = keys.map((k) => params[k]).join(':')
    this.params = params
    if (key !== this.key) {
      this.key = key
      this.points = []
      this.loops = []
      this.dips = []
      this.passes = 0
      this.heading = 0.4
      this.turnDir = 1
    }
  }

  private extendTo(t: number): void {
    while (this.passes === 0 || this.points[this.points.length - 1].t < t) {
      this.addPass(this.passes++)
    }
  }

  // The direction the leader is heading as a loop begins, found once from the path itself
  private loopDir(loop: Loop, params: LeaderParams, aspect: number): [number, number] {
    const saved = this.loops
    this.loops = []
    const a = this.at(loop.start - 0.05, params, aspect, [0, 0, 0])
    const b = this.at(loop.start + 0.05, params, aspect, [0, 0, 0])
    this.loops = saved
    const dx = b[0] - a[0]
    const dy = b[1] - a[1]
    const n = Math.hypot(dx, dy) || 1
    loop.dir = [dx / n, dy / n]
    loop.under = a[1] < 0.3
    return loop.dir
  }

  /* One pass through the song: waypoints walked around the leader's home ground, with a swoop out across the hero
     now and then, and loops and dips placed through each section */
  private addPass(n: number): void {
    const params = this.params as LeaderParams
    const { bounds, seed } = this.arc.pass(n, params)
    const range = clamp(params.leaderRange, 0, 1)
    const rx = 0.13 + 0.07 * range
    const ry = 0.33
    const cx = params.centerX
    const cy = params.centerY
    const salt = n * 17

    /* Which waypoints of the pass swoop out to the left: out along the band above or below the card and back along
       it, or on some hooks right round the card's far side and back along the other band */
    const sectionCounts = [0, 1, 2, 3].map((s) =>
      Math.max(2, Math.round((bounds[s + 1] - bounds[s]) * SECTION_RATE[s] * Math.max(0.1, params.leaderSpeed))))
    const orbit = n > 0 && hashN(salt, 3) < 0.45 * range
    const swoops: (string[] | null)[] = [
      hashN(salt, 1) < 0.6 * range ? ['in', 'out', 'back'] : null,
      null,
      n === 0 || hashN(salt, 2) < 0.9 * range ? (orbit ? ['in', 'out', 'edge', 'far', 'back'] : ['in', 'out', 'back']) : null,
      null,
    ]
    let high = hashN(salt, 4) < 0.5
    const left = cx - rx - (cx - rx - 0.06) * range

    for (let s = 0; s < 4; s++) {
      const start = bounds[s]
      const len = bounds[s + 1] - start
      const swoop = swoops[s]
      const count = sectionCounts[s] + (swoop ? swoop.length - 1 : 0)
      const swoopAt = s === 0 ? Math.max(0, Math.floor(count / 2) - 1) : 0
      const daring = SECTION_DARING[s] * Math.max(0, params.daring) * (0.85 + 0.3 * seed)
      for (let i = 0; i < count; i++) {
        const t = start + len * (i + 0.5 + 0.35 * (hashN(salt + i, 10 + s) - 0.5)) / count
        const r = (k: number) => hashN(salt + i * 7 + s * 3, k)
        const step = swoop && i >= swoopAt && i < swoopAt + swoop.length ? swoop[i - swoopAt] : 'home'
        const band = (side: boolean) => (side ? 0.09 + 0.08 * r(22) : 0.8 + 0.08 * r(22))
        let x: number
        let y: number
        if (step === 'in') {
          x = cx - rx * (0.3 + 0.3 * r(21))
          y = band(high) + (high ? 0.04 : -0.04)
        } else if (step === 'out') {
          x = left * (0.85 + 0.3 * r(21))
          y = band(high)
        } else if (step === 'edge') {
          x = 0.025 + 0.03 * r(20)
          y = 0.5
          high = !high
        } else if (step === 'far') {
          x = left * (0.9 + 0.3 * r(21))
          y = band(high)
        } else if (step === 'back') {
          x = cx - rx * (0.6 + 0.3 * r(21))
          y = band(high) + (high ? 0.06 : -0.06)
          this.heading = Math.atan2((y - cy) / ry, (x - cx) / rx)
          this.turnDir = high ? -1 : 1
        } else {
          const last = this.points[this.points.length - 1]
          const reach = Math.min(1.1, 0.45 + 0.35 * daring + 0.3 * r(25))
          if (r(24) < 0.22) this.turnDir = -this.turnDir
          x = 0
          y = 0
          // Always a real move on from the last waypoint, so the leader never hangs in one place
          for (let tries = 0; tries < 4; tries++) {
            this.heading += this.turnDir * (1.0 + 1.6 * daring) * (0.75 + 0.5 * r(23 + tries * 3))
            x = cx + rx * reach * Math.cos(this.heading)
            y = cy + ry * reach * Math.sin(this.heading)
            if (!last || Math.hypot((x - last.x) * 1.6, y - last.y) > 0.22) break
          }
        }
        x = clamp(x, 0.02, 0.97)
        y = clamp(y, 0.07, 0.9)
        // Flies higher nearer the viewer, where height shows more, and never so high its touchdown falls off the bottom
        const a = Math.min(0.96 - y, Math.max(0, params.dipDepth) * (0.05 + 0.1 * r(26)) * (0.5 + 0.6 * y))
        this.points.push({ t, x, y, a })
      }
      this.placeMoves(n, s, start, len, daring, params)
    }
  }

  /* Loops and dips through a section, one after another so they never overlap. The opening pass is set by hand: a
     bounce then a skim across the water through the build, and a loop and a run of bounces on the hook */
  private placeMoves(n: number, s: number, start: number, len: number, daring: number, params: LeaderParams): void {
    const dipChance = clamp(params.dipRate, 0, 2)
    const slots = s === 0 ? [0.12, 0.42, 0.72] : s === 1 ? [0.2, 0.68] : s === 2 ? [0.3, 0.62] : [0.4]
    let cursor = this.lastMoveEnd()
    slots.forEach((slot, k) => {
      const r = (salt: number) => hashN(n * 31 + s * 5 + k, salt)
      let kind: 'loop' | 'bounce' | 'skim' | null = null
      if (n === 0 && s === 1) kind = k === 0 ? 'bounce' : 'skim'
      else if (n === 0 && s === 2) kind = k === 0 ? 'loop' : 'bounce'
      else if (s === 0) kind = r(1) < 0.35 * dipChance ? 'skim' : r(1) < 0.7 * dipChance ? 'bounce' : r(2) < 0.5 * daring ? 'loop' : null
      else if (s === 1) kind = k === 0 ? (r(2) < 0.7 * daring ? 'loop' : 'skim') : r(1) < 0.7 * dipChance ? 'bounce' : null
      else if (s === 2) kind = k === 0 ? (r(2) < 0.9 * daring ? 'loop' : 'bounce') : r(1) < 0.9 * dipChance ? 'bounce' : 'skim'
      else kind = r(1) < 0.8 * dipChance ? 'skim' : null
      if (!kind || (kind !== 'loop' && dipChance === 0)) return

      const at = Math.max(start + len * (slot + 0.12 * (r(3) - 0.5)), cursor + 0.4)
      if (at > start + len) return
      if (kind === 'loop') {
        const duration = 1.15 + 0.45 * r(4)
        const radius = (0.045 + 0.06 * daring) * (0.85 + 0.3 * r(5))
        this.loops.push({ start: at, end: at + duration, radius, dir: null, under: false })
        cursor = at + duration
        return
      }
      const depth = Math.max(0, params.dipDepth)
      const touches = [at + DIP_IN]
      const heights: number[] = []
      if (kind === 'skim') {
        const hops = 4 + Math.floor(4 * r(6))
        const period = 0.16 + 0.06 * r(7)
        for (let i = 0; i < hops; i++) {
          heights.push(0.007 * depth * (1 - 0.1 * i))
          touches.push(touches[i] + period * (1 - 0.06 * i))
        }
      } else {
        const bounces = 1 + Math.floor(r(6) * (1 + 2 * Math.min(1.2, daring)))
        let h = depth * (0.045 + 0.04 * Math.min(1.5, daring)) * (0.8 + 0.4 * r(7))
        for (let i = 0; i < bounces; i++) {
          heights.push(h)
          // A bounce takes as long as a thrown stone would to rise and fall that far
          touches.push(touches[i] + Math.max(0.12, 2.6 * Math.sqrt(h)))
          h *= 0.5
        }
      }
      const end = touches[touches.length - 1] + DIP_OUT
      this.dips.push({ start: at, touches, heights, end })
      cursor = end
    })
  }

  private lastMoveEnd(): number {
    const loop = this.loops[this.loops.length - 1]
    const dip = this.dips[this.dips.length - 1]
    return Math.max(loop ? loop.end : -Infinity, dip ? dip.end : -Infinity)
  }
}

// The last of a list of moves in time order to have started by time t, or -1
function latest(moves: { start: number }[], t: number): number {
  let lo = -1
  let hi = moves.length
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (moves[mid].start <= t) lo = mid
    else hi = mid
  }
  return lo
}

// Leaves values well inside the limits alone and eases those near them in, so nothing ever crosses them
function softLimit(v: number, lo: number, hi: number): number {
  const k = 0.06
  if (v < lo + k) return lo + k * Math.exp((v - lo - k) / k)
  if (v > hi - k) return hi - k * Math.exp((hi - k - v) / k)
  return v
}

/* The leader's height through a dip: down to the water with speed still on, so the touch is a sharp bounce, a few
   shrinking hops, then a climb back to the height it was flying at */
function dipHeight(dip: Dip, t: number, base: number): number {
  const first = dip.touches[0]
  const last = dip.touches[dip.touches.length - 1]
  if (t < first) {
    const u = (t - dip.start) / (first - dip.start)
    return base * (1 - u * u)
  }
  if (t >= last) {
    const v = (t - last) / (dip.end - last)
    return base * (1 - (1 - v) * (1 - v))
  }
  let i = 0
  while (t >= dip.touches[i + 1]) i++
  const u = (t - dip.touches[i]) / (dip.touches[i + 1] - dip.touches[i])
  return dip.heights[i] * Math.sin(Math.PI * u)
}
