import type { LeaderParams, LeaderPath } from './leader'
import type { ArcState } from './songArc'

export interface FlockShapeParams {
  flockSize: number
  thickness: number
  fold: number
  tightness: number
  surgeSize: number
  /* Seconds the middle of the flock trails the leader, and how far either side of that its front and tail ride */
  lagMean: number
  lagSpread: number
  /* How much the path the flock follows is softened, 0..2; the further back a bird rides, the softer its path */
  smoothing: number
  /* Slow gusts that push the flock's tail about, 0..3 */
  wind: number
  /* How closely the flock follows its leader outside the hook, 0..1 */
  coupling: number
  /* How far it breaks away to do its own thing as the hook lands, 0..1 */
  breakaway: number
  /* How much wider it bursts on the hook, 0..3 */
  burstSize: number
}

/* The leader's path as the flock sees it, sampled this many seconds apart over this many samples, so a bird can
   ride it as far as 6 seconds back */
export const PATH_STEP = 0.1
export const PATH_SAMPLES = 64

/* The share of the flock's length its body keeps while it follows; the rest is strung out along the path */
export const BODY_ALONG = 0.15

/* What the vertex shader is handed each frame to place the flock: the softened path at each lag (screen x, y, the
   water's y beneath, heading as an angle with y up), the slow middle it drifts about when it breaks away, how
   closely it follows, and how far it has burst */
export interface FollowFrame {
  path: Float32Array
  anchor: [number, number, number, number]
  coupling: number
  burst: number
}

// Gaussian taps the path is softened with, spread over two deviations either side
const TAPS = [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2]
const WEIGHTS = (() => {
  const w = TAPS.map((o) => Math.exp(-0.5 * o * o))
  const sum = w.reduce((a, b) => a + b, 0)
  return w.map((v) => v / sum)
})()

const scratch = [0, 0, 0]

// The leader's path around a moment, averaged over a gaussian window of the given width
function softened(leader: LeaderPath, t: number, sigma: number, params: LeaderParams, aspect: number, out: number[]): void {
  out[0] = 0
  out[1] = 0
  out[2] = 0
  for (let k = 0; k < TAPS.length; k++) {
    leader.at(t + TAPS[k] * sigma, params, aspect, scratch)
    out[0] += scratch[0] * WEIGHTS[k]
    out[1] += scratch[1] * WEIGHTS[k]
    out[2] += scratch[2] * WEIGHTS[k]
  }
}

const unwrapNear = (angle: number, ref: number) => angle - 2 * Math.PI * Math.round((angle - ref) / (2 * Math.PI))

/* Builds the frame the flock follows at time t. The path at each lag is softened in proportion to the lag, so birds
   close behind the leader trace its moves sharply and those far back follow a smoother version of the same dance */
export function followFrame(
  leader: LeaderPath,
  t: number,
  arc: ArcState,
  params: FlockShapeParams & LeaderParams,
  aspect: number,
  frame?: FollowFrame,
): FollowFrame {
  const out = frame ?? { path: new Float32Array(PATH_SAMPLES * 4), anchor: [0, 0, 0, 0], coupling: 1, burst: 0 }
  const { path } = out
  const smoothing = Math.max(0, params.smoothing)
  const p = [0, 0, 0]
  for (let j = 0; j < PATH_SAMPLES; j++) {
    const lag = j * PATH_STEP
    softened(leader, t - lag, smoothing * (0.04 + 0.3 * lag), params, aspect, p)
    path[j * 4] = p[0]
    path[j * 4 + 1] = p[1]
    path[j * 4 + 2] = p[2]
  }
  // Heading from neighbouring samples a little either side, unwrapped so it can be interpolated along the flock
  let prev = 0
  for (let j = 0; j < PATH_SAMPLES; j++) {
    const a = Math.max(0, j - 2)
    const b = Math.min(PATH_SAMPLES - 1, j + 2)
    const angle = Math.atan2(path[b * 4 + 1] - path[a * 4 + 1], path[a * 4] - path[b * 4])
    prev = j === 0 ? angle : unwrapNear(angle, prev)
    path[j * 4 + 3] = prev
  }

  // When the flock breaks away it drifts about a much smoother middle of the same path
  const lag = Math.max(0, params.lagMean)
  const sigma = Math.max(1.2, smoothing * (0.04 + 0.3 * lag))
  const ahead = [0, 0, 0]
  const behind = [0, 0, 0]
  softened(leader, t - lag, sigma, params, aspect, p)
  softened(leader, t - lag + 0.4, sigma, params, aspect, ahead)
  softened(leader, t - lag - 0.4, sigma, params, aspect, behind)
  const near = path[Math.min(PATH_SAMPLES - 1, Math.round(lag / PATH_STEP)) * 4 + 3]
  // Bursting, it is drawn in toward the open water beside the card, so even its widest bloom stays in the hero
  const pull = 0.6 * arc.loose
  const homeX = (params.centerX - 0.06) * aspect
  out.anchor[0] = p[0] + (homeX - p[0]) * pull
  out.anchor[1] = p[1] + (params.centerY - p[1]) * pull
  out.anchor[2] = p[2] + (params.centerY - p[1]) * pull
  out.anchor[3] = unwrapNear(Math.atan2(behind[1] - ahead[1], ahead[0] - behind[0]), near)

  out.coupling = Math.min(1, Math.max(0, params.coupling)) * (1 - Math.min(1, Math.max(0, params.breakaway)) * arc.loose)
  out.burst = Math.max(0, params.burstSize) * (0.55 * arc.surge + 0.45 * arc.loose)
  return out
}

// The path at any lag, by Catmull-Rom between samples, as the shader does it
export function pathAt(path: Float32Array, lag: number, out: number[]): number[] {
  const f = Math.min(Math.max(lag / PATH_STEP, 0), PATH_SAMPLES - 2.001)
  const i = Math.floor(f)
  const x = f - i
  const i0 = Math.max(i - 1, 0) * 4
  const i1 = i * 4
  const i2 = (i + 1) * 4
  const i3 = Math.min(i + 2, PATH_SAMPLES - 1) * 4
  for (let c = 0; c < 4; c++) {
    const p0 = path[i0 + c]
    const p1 = path[i1 + c]
    const p2 = path[i2 + c]
    const p3 = path[i3 + c]
    out[c] = p1 + 0.5 * x * (p2 - p0 + x * (2 * p0 - 5 * p1 + 4 * p2 - p3 + x * (3 * (p1 - p2) + p3 - p0)))
  }
  return out
}

// The shader's integer hash, so the CPU can find any bird the GPU draws
const hashU = (v: number) => {
  let x = v >>> 0
  x ^= x >>> 16
  x = Math.imul(x, 0x7feb352d) >>> 0
  x ^= x >>> 15
  x = Math.imul(x, 0x846ca68b) >>> 0
  x ^= x >>> 16
  return x >>> 0
}

export const rnd = (id: number, salt: number) => (hashU((Math.imul(id, 3) + salt) >>> 0) >>> 8) / 16777216

const TAU = Math.PI * 2

const turn = (a: number, b: number, angle: number): [number, number] => {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return [c * a - s * b, s * a + c * b]
}

const followed = [0, 0, 0, 0]

const smooth01 = (x: number) => {
  const u = Math.min(1, Math.max(0, x))
  return u * u * (3 - 2 * u)
}

/* Where a bird is on screen, in hero heights with y down, and the y of the water under the stretch of path it rides.
   This is the flock vertex shader's placement, less the agitation ripple, worked on the CPU so the water knows where
   the flock is; the two must change together */
export function birdOnScreen(id: number, arc: ArcState, params: FlockShapeParams, frame: FollowFrame): [number, number, number] {
  const ph = arc.phase
  const ang = rnd(id, 0) * TAU
  const rad = rnd(id, 1) ** 0.6 * (1 + 0.2 * Math.sin(3 * ang + ph * 0.21 + 1.3) + 0.12 * Math.sin(5 * ang - ph * 0.17))
  const u = Math.cos(ang) * rad
  const v = Math.sin(ang) * rad
  const w = rnd(id, 2) + rnd(id, 3) - 1

  const { tension, surge } = arc
  const cpl = frame.coupling
  const gRaw = Math.min(1, Math.max(0, 0.5 - 0.48 * u + 0.1 * Math.sin(2.3 * v + 1.7 * u + arc.seed * 6) + 0.08 * (rnd(id, 8) - 0.5)))
  const g = gRaw ** 1.3
  const lag = Math.max(0.1, params.lagMean + params.lagSpread * (2 * g - 1))
  pathAt(frame.path, lag, followed)
  const c = frame.anchor.map((a, i) => a + (followed[i] - a) * cpl)

  const burst = frame.burst * (0.7 + 0.5 * Math.sin(3.1 * u + 2.3 * v + arc.seed * 9))
  const len = 0.5 * params.flockSize * (1 - params.tightness * tension * (1 - surge)) * (1 + 0.5 * burst)
  const bloom = 1 + 1.3 * burst
  const x0 = u * len * (BODY_ALONG + (1 - BODY_ALONG) * (1 - cpl))
  const taper = 1 + (0.2 + 0.8 * smooth01(g / 0.6) - 1) * cpl
  const y0 = v * len * (0.55 - 0.15 * tension) * taper * bloom
  const z0 = w * len * params.thickness * (1 - 0.45 * tension) * bloom

  const crest = Math.exp(-(((u * arc.waveDir - arc.wave) / 0.42) ** 2)) * surge * params.surgeSize
  const twist = 0.6 + params.fold * (0.9 * Math.sin(1.4 * u + ph * 0.21) + 0.5 * Math.sin(2.9 * u - ph * 0.33 + 2))
    + crest * (2.4 + 0.8 * arc.seed)
  const [y1, z1] = turn(y0, z0, twist)
  const [x2, z2] = turn(x0, z1, params.fold * 0.75 * Math.sin(1.8 * v + ph * 0.15 + 0.5) + crest * 0.5 * v)
  const y3 = y1 + len * (0.25 * params.fold * Math.sin(1.2 * u + ph * 0.17) * (1 - 0.6 * cpl) + 0.35 * crest)
  const z3 = z2 + len * (0.4 * Math.cos(0.9 * u - ph * 0.13) + 0.3 * params.fold * Math.sin(1.6 * v + ph * 0.19))
  const [x4, z4] = turn(x2 - len * BODY_ALONG * cpl, z3, 0.3 + 0.35 * Math.sin(ph * 0.08))
  const [x5, y5] = turn(x4, y3, c[3] + 0.15 * Math.sin(ph * 0.061 + 1) + surge * params.surgeSize * 0.12 * arc.waveDir)

  const k = 3 / (3 - z4)
  const gust = params.wind * g ** 1.5 * 0.09 * cpl
  const windX = gust * Math.sin(ph * 0.23 + 2.1 * g + 1.3 * v)
  const windY = gust * 0.6 * Math.cos(ph * 0.19 + 1.7 * g - 1.1 * v)
  return [c[0] + x5 * k + windX, c[1] - y5 * k + windY, c[2]]
}
