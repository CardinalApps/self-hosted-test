/* Most grid lines a side can carry trains on; the shader's uniform arrays are this long */
export const MAX_LINES = 64

export interface TrainScheduleParams {
  trainSpeed: number
  trainLength: number
  density: number
  horizontalShare: number
  /* Seconds after an accent train's head leaves the screen before the next one sets off */
  accentGap: number
}

type Run = {
  start: number
  speed: number
  travel: number
  dir: 1 | -1
  blend: number
  accent: boolean
}

type Line = {
  run: Run | null
  nextStart: number
}

// A small seeded generator, so a reduced-motion still frame is the same on every visit
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

/* Decides which train runs on which grid line and when. Every line carries one train at a time,
   each run finishing before the line's next one starts. Accent trains are dispatched across the
   whole grid instead of rolled per run: once the last accent's head has left the screen and
   accentGap has passed, one sets off at once on a line that is free, so there is always one on its
   way and never two at the same time */
export class TrainSchedule {
  readonly rowData = new Float32Array(MAX_LINES * 4)
  readonly colData = new Float32Array(MAX_LINES * 4)
  private rows: Line[] = []
  private cols: Line[] = []
  private accentFreeAt = -Infinity
  private lastTime = -Infinity
  private rand = seeded(20260928)

  // Advances the schedule to time t (seconds) and packs each line's train for the shader
  update(t: number, width: number, height: number, cell: number, params: TrainScheduleParams): { rows: number, cols: number } {
    if (t < this.lastTime) {
      this.reset()
    }
    this.lastTime = t
    const rowCount = Math.min(MAX_LINES, Math.floor((height - (height % cell) / 2) / cell + 0.5) + 1)
    const colCount = Math.min(MAX_LINES, Math.floor((width - (width % cell) / 2) / cell + 0.5) + 1)
    const rowBusy = this.busy(params, params.horizontalShare)
    const colBusy = this.busy(params, 1 - params.horizontalShare)
    this.advance(this.rows, rowCount, t, width, rowBusy, params)
    this.advance(this.cols, colCount, t, height, colBusy, params)
    this.dispatchAccent(t, width, height, params)
    this.pack(this.rowData, this.rows, t, width, params.trainLength)
    this.pack(this.colData, this.cols, t, height, params.trainLength)
    return { rows: rowCount, cols: colCount }
  }

  private reset(): void {
    this.rows = []
    this.cols = []
    this.accentFreeAt = -Infinity
    this.rand = seeded(20260928)
  }

  // Share of the time a line on this side carries a train
  private busy(params: TrainScheduleParams, share: number): number {
    return Math.min(Math.max(params.density * share * 2, 0), 0.95)
  }

  private startRun(start: number, length: number, params: TrainScheduleParams, accent = false): Run {
    const speed = Math.max(1, params.trainSpeed) * (0.75 + this.rand() * 0.5)
    const travel = (length + 2 * params.trainLength) / speed
    if (accent) {
      this.accentFreeAt = start + (length + params.trainLength) / speed
    }
    return {
      start,
      speed,
      travel,
      dir: this.rand() < 0.5 ? 1 : -1,
      blend: this.rand(),
      accent,
    }
  }

  // Pause between runs, drawn around the mean that keeps the line busy the right share of the time
  private gapAfter(travel: number, busy: number): number {
    return busy <= 0.001 ? Infinity : travel * (1 / busy - 1) * (0.4 + this.rand() * 1.2)
  }

  private advance(lines: Line[], count: number, t: number, length: number, busy: number, params: TrainScheduleParams): void {
    lines.length = Math.min(lines.length, count)
    while (lines.length < count) {
      // A new line joins mid-cycle, so the grid starts busy instead of empty
      const travel = (length + 2 * params.trainLength) / Math.max(1, params.trainSpeed)
      lines.push(this.rand() < busy
        ? { run: this.startRun(t - this.rand() * travel, length, params), nextStart: Infinity }
        : { run: null, nextStart: t + this.rand() * this.gapAfter(travel, busy) })
    }
    for (const line of lines) {
      for (;;) {
        if (line.run) {
          const end = line.run.start + line.run.travel
          if (t < end) {
            break
          }
          line.nextStart = end + this.gapAfter(line.run.travel, busy)
          line.run = null
        }
        if (t < line.nextStart) {
          break
        }
        line.run = this.startRun(line.nextStart, length, params)
      }
    }
  }

  // Sends the next accent train off on a free line once the last one's head has left the screen
  private dispatchAccent(t: number, width: number, height: number, params: TrainScheduleParams): void {
    if (t < this.accentFreeAt + params.accentGap) {
      return
    }
    const free = [
      ...this.rows.filter((line) => !line.run).map((line) => ({ line, length: width })),
      ...this.cols.filter((line) => !line.run).map((line) => ({ line, length: height })),
    ]
    if (!free.length) {
      return
    }
    const pick = free[Math.floor(this.rand() * free.length)]
    pick.line.run = this.startRun(t, pick.length, params, true)
    pick.line.nextStart = Infinity
  }

  // Four floats per line: head position along the line (CSS px), direction (0 = no train), colour blend, accent
  private pack(data: Float32Array, lines: Line[], t: number, length: number, trainLength: number): void {
    data.fill(0)
    lines.forEach((line, i) => {
      const run = line.run
      if (!run) {
        return
      }
      const travelled = (t - run.start) * run.speed
      data[i * 4] = run.dir > 0 ? travelled - trainLength : length + trainLength - travelled
      data[i * 4 + 1] = run.dir
      data[i * 4 + 2] = run.blend
      data[i * 4 + 3] = run.accent ? 1 : 0
    })
  }
}
