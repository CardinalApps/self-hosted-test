import { hexToRgb } from '../../visualizers/visualizerCore/glUtils'

import type { BokehParams } from './BokehRenderer'

/* Floats per instance: centre x, y, radius, reach (CSS pixels); linear colour, gain; kind (0 disc, 1 glow),
   seed, vertical stretch (glows), glow of a sharp point (discs) */
export const LIGHT_STRIDE = 12

/* Most instances drawn in one frame; a 2560 wide hero draws around 400 */
export const MAX_LIGHTS = 1500

/* Eye height above the street, in metres */
const CAMERA_HEIGHT = 1.6

/* Lights nearer than this have passed the lens; farther than FAR they are too faint to matter */
const NEAR = 1.5
const FAR = 115

/* A sharp point is never brighter than this many times its light's reference brightness */
const MAX_GAIN = 10

type Rgb = [number, number, number]
type Palette = Record<'sodium' | 'gold' | 'cream' | 'orange' | 'green' | 'mint' | 'olive' | 'brown' | 'mauve', Rgb>
type Region = 'lamps' | 'windows' | 'kerb'

/* The street, as endless rows of lights receding from the camera, in metres: x to the right, y up. Lights
   come every `spacing` metres (jittered), spread around (x, y); the region decides their colours. The near
   side of the street is on the left, where the lamps and windows pass close and big; the far side's lights
   stay smaller. Overhead, a loose scatter of lights hangs across the street, so it is never quite clear
   whether this is a street or a platform */
const RUNS: { x: number, y: number, spreadX: number, spreadY: number, spacing: number, occupancy: number,
  region: Region, seed: number }[] = [
  { x: -4.4, y: 5.8, spreadX: 0.5, spreadY: 0.4, spacing: 1, occupancy: 0.8, region: 'lamps', seed: 1 },
  { x: 5.8, y: 5.4, spreadX: 0.5, spreadY: 0.4, spacing: 1.2, occupancy: 0.75, region: 'lamps', seed: 2 },
  { x: -6.8, y: 4, spreadX: 1.2, spreadY: 3.2, spacing: 0.07, occupancy: 0.5, region: 'windows', seed: 3 },
  { x: 10, y: 3.4, spreadX: 1.5, spreadY: 2.6, spacing: 0.2, occupancy: 0.45, region: 'windows', seed: 4 },
  { x: -2, y: 6.2, spreadX: 7, spreadY: 2.4, spacing: 0.09, occupancy: 0.45, region: 'windows', seed: 6 },
  { x: 3.2, y: 0.6, spreadX: 1.1, spreadY: 0.4, spacing: 0.7, occupancy: 0.32, region: 'kerb', seed: 5 },
]

const AHEAD: { x: number, y: number, z: number, drift: number, intensity: number, seed: number,
  colour: 'accent' | 'gold' | 'cream' | 'sodium' }[] = [
  { x: 2.1, y: 1.1, z: 34, drift: 0.05, intensity: 1, seed: 0.21, colour: 'accent' },
  { x: 0.4, y: 2.6, z: 22, drift: 0.04, intensity: 0.7, seed: 0.64, colour: 'gold' },
  { x: 3.4, y: 3.3, z: 47, drift: 0.06, intensity: 1.1, seed: 0.37, colour: 'cream' },
  { x: -0.6, y: 1.7, z: 58, drift: 0.035, intensity: 0.8, seed: 0.88, colour: 'sodium' },
]

/* A traffic signal comes every this many metres on the far side: one lamp of the three lit */
const SIGNAL_EVERY = 150

const fract = (x: number) => x - Math.floor(x)

const smoothstep = (a: number, b: number, x: number) => {
  const u = Math.min(Math.max((x - a) / (b - a), 0), 1)
  return u * u * (3 - 2 * u)
}

const hash = (a: number, b: number) => {
  let x = fract(a * 0.1031 + b * 0.11369)
  x *= x + 33.33
  x *= x + x
  return fract(x)
}

const linear = (hex: string): Rgb => hexToRgb(hex).map((c) => Math.pow(c, 2.2)) as Rgb

// Where the focus plane sits at time t: far down the street, with an occasional slow breath nearer
export function focusAt(t: number, params: BokehParams): number {
  const far = Math.max(5, params.focusDistance)
  const every = Math.max(8, params.breathEvery)
  const u = (t - 3) - Math.floor((t - 3) / every) * every
  const inhale = t < 3 ? 0 : u < 3 ? smoothstep(0, 3, u) : u < 5 ? 1 : 1 - smoothstep(5, 9, u)
  /* Measured in dioptres, so the breath moves the plane the way a focus ring does */
  return 1 / (1 / far + (1 / (far * (1 - 0.55 * params.breath)) - 1 / far) * inhale)
}

/* Builds the frame's lights on the CPU: every light has a place in the street, and the camera drifts slowly
   down it, so lights stream out of the vanishing point, grow and pass off the edges. Each is projected
   through a pinhole camera and drawn as a disc the size of its circle of confusion */
/* A plucked disc bobs on a soft, damped spring: up to this fraction of its radius, never under or over these many
   CSS pixels, ringing at this many cycles a second and dying away at this rate */
const CHIME_FRACTION = 0.05
const CHIME_MIN = 1.5
const CHIME_MAX = 5
const CHIME_HZ = 2.2
const CHIME_DAMPING = 3.5
/* Each pluck rings at a random strength in this range, relative to the base bob */
const CHIME_STRENGTH_MIN = 0.8
const CHIME_STRENGTH_MAX = 1.6

export class StreetScene {
  readonly data = new Float32Array(MAX_LIGHTS * LIGHT_STRIDE)
  /* The pointer in CSS pixels, or null when it is off the canvas; set by the renderer */
  pointer: { x: number, y: number } | null = null
  /* When each disc was last plucked and how hard, by its light's seed, and which discs the pointer was over last frame */
  private plucked = new Map<number, { at: number, strength: number }>()
  private hovered = new Set<number>()
  private nextHovered = new Set<number>()
  private time = 0
  private count = 0
  private width = 0
  private height = 0
  private focal = 0
  private vx = 0
  private vy = 0
  private focus = 1
  private params!: BokehParams
  private palette!: Palette

  // Fills data for time t (seconds) and returns how many instances it holds
  update(t: number, width: number, height: number, params: BokehParams): number {
    this.count = 0
    this.time = t
    this.nextHovered.clear()
    for (const [seed, { at }] of this.plucked) {
      if (t - at > 3 || t < at) this.plucked.delete(seed)
    }
    this.width = width
    this.height = height
    this.params = params
    this.focal = params.focal * height
    this.vx = params.vanishX * width
    this.vy = params.vanishY * height
    this.focus = focusAt(t, params)
    this.palette = {
      sodium: linear(params.sodium),
      gold: linear(params.gold),
      cream: linear(params.cream),
      orange: linear(params.orange),
      green: linear(params.signalGreen),
      mint: linear(params.mint),
      olive: linear(params.olive),
      brown: linear(params.brown),
      mauve: linear(params.mauve),
    }
    const travelled = t * params.travel

    this.glows(t)

    RUNS.forEach((run) => {
      const spacing = run.spacing * Math.max(2, params.lampSpacing)
      const occupancy = run.region === 'windows' ? run.occupancy * params.windowDensity : run.occupancy
      const first = Math.ceil((travelled + NEAR) / spacing) - 1
      const last = Math.floor((travelled + FAR) / spacing) + 1
      for (let k = first; k <= last; k++) {
        const h0 = hash(k, run.seed)
        if (h0 >= occupancy) {
          continue
        }
        const h1 = hash(k + 0.37, run.seed + 7.1)
        const h2 = hash(k + 0.71, run.seed + 3.3)
        const h3 = hash(k + 0.13, run.seed + 9.7)
        const z = (k + (h1 - 0.5) * 0.6) * spacing - travelled
        const x = run.x + (h2 - 0.5) * 2 * run.spreadX
        const y = Math.max(0.3, run.y + (h3 - 0.5) * 2 * run.spreadY)
        const [colour, intensity] = this.colourFor(run.region, k, run.seed, spacing)
        this.light(x, y, z, colour, intensity, hash(k + 0.53, run.seed + 1.9), run.region === 'lamps')
      }
    })

    this.signals(travelled)

    /* A loose scatter of lights hanging ahead, each easing nearer and farther on its own. One carries the
       Cardinal red, so a red is always on screen; no two share a height or a distance, so none read as a pair */
    AHEAD.forEach((a, i) => {
      const z = a.z + 5 * Math.sin(t * a.drift + i * 1.7) + 1.5 * Math.sin(t * a.drift * 2.3 + i)
      const x = a.x + 0.3 * Math.sin(t * a.drift * 1.4 + i * 2.9)
      const colour = a.colour === 'accent' ? linear(params.accentColor) : this.palette[a.colour]
      const intensity = a.colour === 'accent' ? params.accentIntensity : a.intensity
      this.light(x, a.y, z, colour, intensity, a.seed, false)
    })
    const swap = this.hovered
    this.hovered = this.nextHovered
    this.nextHovered = swap
    return this.count
  }

  /* The colour and brightness of a light. Colours come in regions, as on a real street: the lamps are a
     sodium stretch, windows run warm with the odd pale mint shop light, and a few are dim ghosts */
  private colourFor(region: Region, k: number, seed: number, spacing: number): [Rgb, number] {
    const p = this.palette
    const roll = hash(k + 0.91, seed + 5.5)
    const strength = hash(k + 0.29, seed + 2.2)
    if (region === 'lamps') {
      const colour = roll < 0.7 ? p.sodium : roll < 0.88 ? p.gold : p.cream
      return [colour, 0.4 + 1.6 * strength * strength]
    }
    if (region === 'kerb') {
      return [roll < 0.6 ? p.sodium : p.cream, 0.1 + 0.25 * strength]
    }
    /* Along the street the windows drift between a warm stretch and a cooler, dimmer one */
    const stretch = 0.5 + 0.5 * Math.sin(k * spacing * 0.021 + seed)
    if (roll < 0.18) {
      const ghost = [p.olive, p.brown, p.mauve][Math.floor(hash(k, seed + 8.8) * 3)]
      return [ghost, 0.12 + 0.2 * strength]
    }
    if (roll < 0.18 + 0.035 * (1 - stretch)) {
      return [p.mint, 0.25 + 0.5 * strength]
    }
    /* A dim cream window reads grey against the night, so the faint ones run amber instead */
    const intensity = (0.08 + 1.2 * strength * strength * strength) * (0.6 + 0.6 * stretch)
    const cream = intensity > 0.6 ? p.cream : p.gold
    const warm = roll < 0.55 ? cream : roll < 0.8 ? p.gold : roll < 0.93 ? p.sodium : p.orange
    return [warm, intensity]
  }

  /* Traffic signals on the far side: red, amber and green belong together here, with one lit and the other
     two dim. Most show green or amber, so red stays sparing */
  private signals(travelled: number): void {
    const p = this.palette
    const first = Math.ceil((travelled + NEAR) / SIGNAL_EVERY) - 1
    const last = Math.floor((travelled + FAR) / SIGNAL_EVERY) + 1
    for (let k = first; k <= last; k++) {
      const z = k * SIGNAL_EVERY + 60 - travelled
      const state = hash(k, 41.3)
      const lit = state < 0.5 ? 2 : state < 0.8 ? 1 : 0
      const lamps: Rgb[] = [linear(this.params.accentColor), p.orange, p.green]
      lamps.forEach((colour, i) => {
        this.light(4.4, 4.5 - i * 0.45, z, colour, i === lit ? 1.6 : 0.06, hash(k + i, 12.7), false)
      })
    }
  }

  /* Big, edgeless, irregular glows far behind the focus: a green sign high on the near side, the city's
     amber haze at the end of the street and a distant green light. They drift and breathe very slowly */
  private glows(t: number): void {
    const { width, height, vx, vy, params } = this
    const amount = params.glows
    if (amount <= 0) {
      return
    }
    const green = linear(params.glowGreen)
    const amber = linear(params.glowAmber)
    this.glow(width * 0.06 + 10 * Math.sin(t * 0.05), height * 0.1, height * 0.2, 0.8, green,
      0.3 * amount * (1 + 0.08 * Math.sin(t * 0.3)), 0.31)
    this.glow(vx, vy + height * 0.02, height * 0.42, 0.3, amber, 0.12 * amount, 0.77)
    this.glow(vx + width * 0.1, vy + height * 0.12, height * 0.07, 2.2, green, 0.22 * amount, 0.53)
  }

  // Projects a light at (x, y, z) metres, relative to the camera, and adds its disc
  private light(x: number, y: number, z: number, colour: Rgb, intensity: number, seed: number, reflect: boolean): void {
    if (z < NEAR || z > FAR) {
      return
    }
    const { height, focal, vx, vy, params } = this
    const sx = vx + (focal * x) / z
    const sy = vy - (focal * (y - CAMERA_HEIGHT)) / z
    /* The circle of confusion grows with the gap between the light's and the focus plane's dioptres */
    const pin = Math.max(0.5, params.pinSize)
    const r = pin + params.blur * height * Math.abs(1 / z - 1 / this.focus)
    /* Lights fade in far down the street and out as they pass the lens, so none pops */
    const fade = smoothstep(FAR, FAR * 0.45, z) * smoothstep(NEAR, NEAR + 3, z)
    /* Energy conservation: a light spread over a bigger disc is dimmer, gathered into a smaller one brighter */
    const reference = 0.05 * height
    const gain = fade * intensity * Math.min(Math.pow(reference / r, params.energy), MAX_GAIN)
    const sharp = 1 - smoothstep(pin, pin + 4, r)
    const bob = this.chime(sx, sy, r, seed)
    this.push(sx, sy + bob, r, colour, gain, 0, seed, 1, sharp * gain * 0.35)

    /* A lamp's reflection in the wet street: a faint, soft, stretched glow below it */
    if (reflect && params.reflections > 0) {
      const ry = vy - (focal * (-y - CAMERA_HEIGHT)) / z
      const glowGain = fade * intensity * params.reflections * 0.05 * Math.min(reference / r, 2)
      this.glow(sx, ry - bob, r * 0.7 + 6, 2.4, colour, glowGain, seed)
    }
  }

  /* Like a wind chime brushed in passing: the pointer entering a disc plucks it once, and it bobs up a few pixels and
     settles. Returns how far it sits off its resting place, in CSS pixels, upward negative */
  private chime(sx: number, sy: number, r: number, seed: number): number {
    const amount = this.params.chime
    if (amount <= 0) return 0
    /* The pointer brushes with a soft circle round it, so a sweep catches two or three discs at once */
    const p = this.pointer
    const reach = r + this.params.chimeReach
    if (p && r > 3 && (p.x - sx) * (p.x - sx) + (p.y - sy) * (p.y - sy) < reach * reach) {
      this.nextHovered.add(seed)
      if (!this.hovered.has(seed)) {
        const strength = CHIME_STRENGTH_MIN + Math.random() * (CHIME_STRENGTH_MAX - CHIME_STRENGTH_MIN)
        this.plucked.set(seed, { at: this.time, strength })
      }
    }
    const pluck = this.plucked.get(seed)
    if (!pluck) return 0
    const age = this.time - pluck.at
    const height = Math.min(Math.max(r * CHIME_FRACTION, CHIME_MIN), CHIME_MAX) * amount * pluck.strength
    return -height * Math.exp(-age * CHIME_DAMPING) * Math.sin(age * CHIME_HZ * 2 * Math.PI)
  }

  private glow(cx: number, cy: number, r: number, stretch: number, colour: Rgb, gain: number, seed: number): void {
    this.push(cx, cy, r, colour, gain, 1, seed, stretch, 0)
  }

  // Adds one instance at (cx, cy) CSS pixels, unless it falls wholly off screen
  private push(
    cx: number, cy: number, r: number, colour: Rgb, gain: number, kind: number, seed: number, stretch: number,
    pointGlow: number,
  ): void {
    const { width, height, params } = this
    if (this.count >= MAX_LIGHTS || gain <= 0.002) {
      return
    }
    const reach = kind === 1
      ? r * Math.max(1, stretch) * 1.7
      : Math.max(r * (1.3 + params.fringe) + 4, r + (pointGlow > 0 ? 14 : 0))
    if (cx + reach < 0 || cx - reach > width || cy + reach < 0 || cy - reach > height) {
      return
    }
    const o = this.count * LIGHT_STRIDE
    const d = this.data
    d[o] = cx
    d[o + 1] = cy
    d[o + 2] = r
    d[o + 3] = reach
    d[o + 4] = colour[0]
    d[o + 5] = colour[1]
    d[o + 6] = colour[2]
    d[o + 7] = gain
    d[o + 8] = kind
    d[o + 9] = seed
    d[o + 10] = stretch
    d[o + 11] = pointGlow
    this.count++
  }
}
