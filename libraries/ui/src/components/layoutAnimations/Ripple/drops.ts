import type { RippleParams } from './RippleRenderer'

/* Rain is rolled on a fixed grid of moments this many seconds apart, so where drops land never depends on the frame
   rate */
const SLOT = 0.05

/* The very first drop lands this many seconds in, so the black is broken almost at once */
const FIRST_DROP = 0.4

export type Drop = {
  /* Where it lands, in canvas heights from the top left */
  x: number
  y: number
  strength: number
}

const fract = (v: number) => v - Math.floor(v)
const hashN = (n: number, salt: number) => fract(Math.sin(n * 127.1 + salt * 311.7) * 43758.5453)

const smoothstep = (a: number, b: number, x: number) => {
  const u = Math.min(Math.max((x - a) / (b - a), 0), 1)
  return u * u * (3 - 2 * u)
}

/* Most drops fall around the home point on the right and a few anywhere, so the card on the left is mostly left
   alone */
function place(n: number, salt: number, aspect: number, params: RippleParams): { x: number, y: number } {
  const u1 = Math.max(1e-6, hashN(n, salt + 1))
  const u2 = hashN(n, salt + 2)
  const radius = Math.sqrt(-2 * Math.log(u1)) * params.spread
  const scattered = hashN(n, salt + 3) < 0.2
  const x = scattered ? hashN(n, salt + 4) * aspect : params.centerX * aspect + radius * Math.cos(6.2832 * u2) * aspect * 0.5
  const y = scattered ? hashN(n, salt + 5) : params.centerY + radius * Math.sin(6.2832 * u2) * 0.5
  return { x: Math.min(Math.max(x, 0), aspect), y: Math.min(Math.max(y, 0), 1) }
}

/* The drops that land in (t0, t1]: some on a slow, loose beat and the rest falling like rain in between. Both thin out
   to nothing at the start, so the piece opens with a single drop and gathers from there */
export function dropsBetween(t0: number, t1: number, aspect: number, params: RippleParams): Drop[] {
  const warm = (at: number) => smoothstep(FIRST_DROP, FIRST_DROP + Math.max(0.1, params.warmup), at)
  const drops: Drop[] = []

  if (t0 < FIRST_DROP && FIRST_DROP <= t1) {
    drops.push({ x: params.centerX * aspect, y: params.centerY, strength: 1.2 })
  }

  const period = 60 / Math.max(20, params.bpm)
  for (let k = Math.max(1, Math.floor(t0 / period)); k * period <= t1 + 0.05; k++) {
    /* A beat lands a touch early or late, never exactly on the grid */
    const at = k * period + (hashN(k, 7) - 0.5) * 0.06
    if (at <= t0 || at > t1 || hashN(k, 3) >= params.beatChance * warm(at)) continue
    drops.push({ ...place(k, 10, aspect, params), strength: 0.9 + 0.4 * hashN(k, 5) })
  }

  for (let slot = Math.max(1, Math.floor(t0 / SLOT) + 1); slot * SLOT <= t1; slot++) {
    const at = slot * SLOT
    if (hashN(slot, 41) >= params.rain * SLOT * warm(at)) continue
    drops.push({ ...place(slot, 50, aspect, params), strength: 0.35 + 0.45 * hashN(slot, 43) })
  }

  return drops
}
