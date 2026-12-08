export const ARC_SECTIONS = ['verse', 'build', 'hook', 'settle'] as const
export type ArcSection = typeof ARC_SECTIONS[number]

export interface SongArcParams {
  verseLength: number
  buildLength: number
  hookLength: number
  settleLength: number
  /* How much each pass through the song differs from the last, 0..1 */
  variation: number
  /* How fast the flock drifts at rest */
  drift: number
  /* Flock lengths an agitation wave crosses per second */
  agitationSpeed: number
}

export interface ArcState {
  section: ArcSection
  /* How far through the section, 0..1 */
  progress: number
  cycle: number
  /* 0 while the flock drifts loose, rising through the build to 1 on the hook and easing back in the settle */
  tension: number
  /* The hook's surge, 0..1: a fast rise as it lands, easing off toward its end */
  surge: number
  /* Where the hook's wave has rolled to along the flock, -1.3..1.3 */
  wave: number
  /* Which way this hook rolls, 1 or -1 */
  waveDir: number
  /* A number 0..1 unique to this pass, so no two hooks take the same shape */
  seed: number
  /* How warm the colour runs, 0 in the verse to 1 at the height of the hook */
  heat: number
  /* The flock's own clock: time integrated over its changing speed */
  phase: number
  /* The agitation wave: position along its direction (-1.3..1.3), strength, and direction as an angle */
  agitation: [number, number, number]
  /* How far the flock has broken away from its leader, 0..1: all at once as the hook lands, gathering back through
     the settle, with a small loosening mid-verse */
  loose: number
}

type Agitation = {
  start: number
  duration: number
  amount: number
  angle: number
}

type Cycle = {
  start: number
  /* Start times of verse, build, hook, settle, and the end of the settle */
  bounds: [number, number, number, number, number]
  seed: number
  waveDir: number
  agitations: Agitation[]
}

/* Seconds between the start of the first frame and the first build, so the opening goes straight into one */
export const OPENING_LEAD = 1

const PHASE_STEP = 0.05

const fract = (v: number) => v - Math.floor(v)
const hashN = (n: number, salt: number) => fract(Math.sin(n * 127.1 + salt * 311.7) * 43758.5453)
const smooth = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return u * u * (3 - 2 * u)
}

/* The song the flock follows: verse, build, hook and settle on a loop, each pass a little different. The first
   pass starts late in its verse so the opening runs straight into a build, and the hook lands about seven
   seconds in. Everything is a pure function of time, so any moment can be drawn on its own */
export class SongArc {
  private cycles: Cycle[] = []
  private params: SongArcParams | null = null
  private key = ''
  private phaseSums: number[] = [0]

  at(t: number, params: SongArcParams): ArcState {
    this.prepare(params)
    const cycle = this.cycleAt(t)
    const c = this.cycles[cycle]
    let s = 0
    while (s < 3 && t >= c.bounds[s + 1]) s++
    const from = c.bounds[s]
    const progress = Math.min(1, Math.max(0, (t - from) / (c.bounds[s + 1] - from)))
    const section = ARC_SECTIONS[s]

    const tension = section === 'verse' ? 0 : section === 'build' ? smooth(0, 1, progress) : section === 'hook' ? 1 : 1 - smooth(0, 1, progress)
    const surge = section === 'hook' ? smooth(0, 0.18, progress) * (1 - smooth(0.55, 1, progress)) : 0
    const wave = section === 'hook' ? -1.3 + 2.6 * smooth(0, 1, progress) : section === 'settle' ? 1.3 : -1.3

    const verseLoose = section === 'verse' ? 0.45 * smooth(0.38, 0.5, progress) * (1 - smooth(0.58, 0.72, progress)) : 0
    const loose = section === 'hook' ? smooth(0, 0.12, progress) : section === 'settle' ? 1 - smooth(0.05, 0.95, progress) : verseLoose

    return {
      section,
      progress,
      cycle,
      tension,
      surge,
      wave,
      waveDir: c.waveDir,
      seed: c.seed,
      heat: Math.min(1, 0.6 * tension + 0.4 * surge),
      phase: this.phase(t, params),
      agitation: this.agitationAt(t, c),
      loose,
    }
  }

  // The section start times of one pass through the song, the end of its settle, and its seed
  pass(n: number, params: SongArcParams): { bounds: Cycle['bounds'], seed: number } {
    this.prepare(params)
    this.extendTo(n)
    return this.cycles[n]
  }

  // When the given section next starts after time t
  nextStart(t: number, section: ArcSection, params: SongArcParams): number {
    this.prepare(params)
    const s = ARC_SECTIONS.indexOf(section)
    for (let i = this.cycleAt(t); ; i++) {
      this.extendTo(i)
      if (this.cycles[i].bounds[s] > t) {
        return this.cycles[i].bounds[s]
      }
    }
  }

  private prepare(params: SongArcParams): void {
    const { verseLength, buildLength, hookLength, settleLength, variation, drift, agitationSpeed } = params
    const key = `${verseLength}:${buildLength}:${hookLength}:${settleLength}:${variation}:${drift}:${agitationSpeed}`
    if (key !== this.key) {
      this.key = key
      this.params = params
      this.cycles = []
      this.phaseSums = [0]
    }
  }

  private cycleAt(t: number): number {
    this.extendTo(0)
    let i = 0
    while (t >= this.cycles[i].bounds[4]) {
      i++
      this.extendTo(i)
    }
    return i
  }

  private extendTo(index: number): void {
    const p = this.params as SongArcParams
    while (this.cycles.length <= index) {
      const n = this.cycles.length
      /* The opening pass runs at the set lengths so the first hook lands on cue, and the verse after it never
         runs short, which keeps the reduced-motion frame at t=30 in a quiet verse */
      const vary = (base: number, salt: number) => {
        const spread = n === 0 ? 0 : 2 * hashN(n, salt) - 1
        return Math.max(0.5, base * (1 + p.variation * 0.2 * (n === 1 && salt === 1 ? Math.abs(spread) : spread)))
      }
      const lengths = [vary(p.verseLength, 1), vary(p.buildLength, 2), vary(p.hookLength, 3), vary(p.settleLength, 4)]
      const start = n === 0 ? OPENING_LEAD - lengths[0] : this.cycles[n - 1].bounds[4]
      const bounds: Cycle['bounds'] = [start, 0, 0, 0, 0]
      for (let s = 0; s < 4; s++) bounds[s + 1] = bounds[s] + lengths[s]

      /* Agitation waves: a faint one mid-verse, a stronger one late in the build and two through the hook */
      const duration = 2.6 / Math.max(0.1, p.agitationSpeed)
      const angle = (salt: number) => (hashN(n, salt) - 0.5) * 1.6 + (hashN(n, salt + 1) < 0.5 ? 0 : Math.PI)
      const agitations: Agitation[] = [
        { start: bounds[0] + lengths[0] * 0.45, duration, amount: 0.35, angle: angle(10) },
        { start: bounds[1] + lengths[1] * 0.7, duration, amount: 0.6, angle: angle(12) },
        { start: bounds[2] + lengths[2] * 0.1, duration, amount: 1, angle: angle(14) },
        { start: bounds[2] + lengths[2] * 0.5, duration, amount: 1, angle: angle(16) },
      ]

      this.cycles.push({ start, bounds, seed: hashN(n, 5), waveDir: hashN(n, 6) < 0.5 ? 1 : -1, agitations })
    }
  }

  // The latest agitation wave to have set off, while it is still crossing the flock
  private agitationAt(t: number, c: Cycle): [number, number, number] {
    for (let i = c.agitations.length - 1; i >= 0; i--) {
      const a = c.agitations[i]
      const u = (t - a.start) / a.duration
      if (u >= 0 && u <= 1) {
        return [-1.3 + 2.6 * u, a.amount * Math.sin(Math.PI * u), a.angle]
      }
    }
    return [0, 0, 0]
  }

  // How fast the flock's own clock runs: faster as it tightens, fastest in the surge
  private speedAt(t: number): number {
    const c = this.cycles[this.cycleAt(t)]
    let s = 0
    while (s < 3 && t >= c.bounds[s + 1]) s++
    const u = (t - c.bounds[s]) / (c.bounds[s + 1] - c.bounds[s])
    const tension = s === 0 ? 0 : s === 1 ? smooth(0, 1, u) : s === 2 ? 1 : 1 - smooth(0, 1, u)
    const surge = s === 2 ? smooth(0, 0.18, u) * (1 - smooth(0.55, 1, u)) : 0
    return (this.params as SongArcParams).drift * (1 + 1.2 * tension + 1.6 * surge)
  }

  /* Summed on a fixed grid from time zero, so the result never depends on the frame rate. The running sums are kept,
     so any earlier moment is a lookup; the water's ripples look back a few seconds every frame */
  private phase(t: number, params: SongArcParams): number {
    if (t <= 0) {
      return t * params.drift
    }
    const steps = Math.floor(t / PHASE_STEP)
    const sums = this.phaseSums
    while (sums.length <= steps) {
      const i = sums.length - 1
      sums.push(sums[i] + this.speedAt((i + 0.5) * PHASE_STEP) * PHASE_STEP)
    }
    return sums[steps] + this.speedAt(t) * (t - steps * PHASE_STEP)
  }
}
