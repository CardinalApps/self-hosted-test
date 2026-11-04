import { spawn, ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { Readable } from 'stream'

import { resolveFfmpegBinary } from '../../../utils/ffmpeg'
import { log, LogLevel, LogModule } from '../../../utils/logging'
import { buildFfmpegArgs, FfmpegRun, FIRST_AUDIO_FD, MEDIA_TIME_OFFSET, PROGRESS_FD, quoteCommand } from './ffmpeg-args'
import { Fmp4Fragment, Fmp4Splitter } from './fmp4'
import { audioTrack, HlsTrack, MasterPlaylistInput, masterPlaylist, mediaPlaylist } from './playlists'
import { SegmentPlan } from './segment-plan'
import { sessionTag } from './session-tag'

/*
  One transcode session: one file, one way of playing it, one viewer.

  The playlists are complete from the start (see segment-plan.ts). One FFmpeg run produces
  segments from some index onwards, for every track at once. A request for a segment that exists
  is served; one a little ahead of the run waits for it; anything else (a seek) replaces the run
  with one that starts at that segment. While the run is far enough ahead of what the player has
  asked for, its output pipes stop being read, and FFmpeg blocks on them until the player catches
  up. Segments well behind the player are deleted, so a session's disk use stays a window.
*/

// A request this many segments past the run's head waits for it rather than restarting
const WAIT_WINDOW_SEGMENTS = 2
const SEGMENT_WAIT_TIMEOUT_MS = 90_000
// Segments kept behind the newest one asked for, for short rewinds
export const KEEP_BEHIND_SEGMENTS = 10
// Fragment times are exact; this only absorbs the rounding between timescales
const BOUNDARY_EPSILON = 0.01
const CLOCK_TICKS_PER_SECOND = 100
const MAX_EVENTS = 60

export type SessionRun = {
  runId: number,
  startSegment: number,
  startSeconds: number,
  reason: string,
  startedAt: number,
  command: string,
  firstSegmentMs: Partial<Record<HlsTrack, number>>,
  exit?: string,
}

export type HlsSessionInit = {
  sessionId: string,
  userId: string,
  playerId?: string,
  videoId: string,
  fileName: string,
  method: 'remux' | 'audio' | 'full',
  plan: SegmentPlan,
  run: Omit<FfmpegRun, 'startSeconds' | 'segmentSeconds'>,
  segmentSeconds: number,
  master: MasterPlaylistInput,
  directory: string,
  aheadSegments: number,
  planning: Record<string, unknown>,
  createdAt: number,
}

type TrackState = {
  init: Buffer | null,
  current: number,
  parts: Buffer[],
  writing: Set<number>,
  done: Map<number, number>,
  newestFragmentSeconds: number,
}

type Waiter = { resolve: () => void, reject: (error: Error) => void }

const newTrack = (): TrackState => ({ init: null, current: 0, parts: [], writing: new Set(), done: new Map(), newestFragmentSeconds: 0 })

export class HlsSession {
  readonly createdAt: number
  readonly tag: string
  readonly tracks: HlsTrack[]
  lastRequestAt: number
  state: 'running' | 'finished' | 'idle' | 'failed' | 'stopped' = 'idle'

  private process: ChildProcess | null = null
  private runs: SessionRun[] = []
  private trackStates = new Map<HlsTrack, TrackState>()
  private waiters = new Map<string, Waiter[]>()
  private highestRequested = -1
  private paused = false
  private pausedSince = 0
  private pausedMs = 0
  private bytesWritten = 0
  private events: { at: number, text: string }[] = []
  private progress: Record<string, string> = {}
  private cpu = { lastTicks: 0, lastAt: 0, percent: 0, peak: 0, busySamples: 0, busyTotal: 0 }
  private cpuTimer: NodeJS.Timeout | null = null
  private requests: { at: number, what: string, waitedMs: number }[] = []

  constructor(readonly init: HlsSessionInit) {
    this.createdAt = init.createdAt
    this.lastRequestAt = init.createdAt
    this.tag = sessionTag(init.sessionId)
    this.tracks = ['video', ...(init.run.audio?.outputs ?? []).map((_, index) => audioTrack(index))]
    this.tracks.forEach((track) => this.trackStates.set(track, newTrack()))
  }

  get sessionId(): string {
    return this.init.sessionId
  }

  get isFullTranscode(): boolean {
    return !!this.init.run.video.encode
  }

  hasTrack(track: HlsTrack): boolean {
    return this.trackStates.has(track)
  }

  masterPlaylist(): string {
    return masterPlaylist(this.init.master)
  }

  mediaPlaylist(track: HlsTrack): string {
    return mediaPlaylist(this.init.plan, track)
  }

  touch(): void {
    this.lastRequestAt = Date.now()
  }

  // Bytes of segments on disk now
  diskBytes(): number {
    let total = 0
    this.trackStates.forEach((state) => state.done.forEach((bytes) => { total += bytes }))
    return total
  }

  // The initialization section, kept in memory so it outlives the segments on disk.
  async getInit(track: HlsTrack): Promise<Buffer> {
    this.touch()
    const state = this.state_(track)

    if (!state.init) {
      if (!this.process) {
        this.start(this.highestRequested >= 0 ? this.highestRequested : 0, 'init requested')
      }
      await this.waitFor(`${track}:init`)
    }

    return state.init as Buffer
  }

  async getSegment(track: HlsTrack, index: number): Promise<string> {
    const requestedAt = Date.now()
    this.touch()

    if (index < 0 || index >= this.init.plan.starts.length) {
      throw new RangeError(`No segment ${index}`)
    }

    const state = this.state_(track)
    const run = this.currentRun()

    if (!state.done.has(index)) {
      const running = !!this.process
      const coming = index >= state.current || state.writing.has(index)
      const inReach = !!run && index >= run.startSegment && coming && index - state.current <= WAIT_WINDOW_SEGMENTS

      if (!running || !inReach) {
        this.start(index, running ? `seek to segment ${index}` : `resume at segment ${index}`)
      }
    }

    this.highestRequested = Math.max(this.highestRequested, index)
    this.updateThrottle()
    this.evict(track, index)

    if (!state.done.has(index)) {
      await this.waitFor(`${track}:${index}`)
    }

    this.recordRequest(`${track} ${index}`, Date.now() - requestedAt)

    return this.segmentPath(track, index)
  }

  /**
   * Replaces any run with one starting at `segment`. Segments already on disk stay: a run makes
   * the same bytes for the same segment, whichever run made them.
   */
  start(segment: number, reason: string): void {
    this.killProcess()

    const startSeconds = this.init.plan.starts[segment]
    const runSpec: FfmpegRun = { ...this.init.run, startSeconds, segmentSeconds: this.init.segmentSeconds }
    const args = buildFfmpegArgs(runSpec)
    const binary = resolveFfmpegBinary('ffmpeg')
    const runId = this.runs.length
    const run: SessionRun = {
      runId,
      startSegment: segment,
      startSeconds,
      reason,
      startedAt: Date.now(),
      command: quoteCommand(path.basename(binary), args),
      firstSegmentMs: {},
    }

    this.runs.push(run)
    this.rejectWaitersBefore(segment)
    this.state = 'running'
    this.highestRequested = segment
    this.paused = false
    this.pausedMs = 0
    this.progress = {}

    for (const track of this.tracks) {
      const state = this.state_(track)
      state.current = segment
      state.parts = []
      state.newestFragmentSeconds = startSeconds
      fs.mkdirSync(path.join(this.init.directory, track), { recursive: true })
    }

    const audioPipes = this.tracks.slice(1).map((): 'pipe' => 'pipe')
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe', 'pipe', ...audioPipes] })
    this.process = child
    this.event(`run ${runId}: ${reason}, from ${startSeconds.toFixed(3)} s (segment ${segment})`)

    const isCurrent = () => this.process === child

    const attach = (track: HlsTrack, stream: Readable) => {
      const splitter = new Fmp4Splitter({
        onInit: (init) => {
          const state = this.state_(track)
          if (isCurrent() && !state.init) {
            state.init = init
            this.resolveWaiters(`${track}:init`)
          }
        },
        onFragment: (fragment) => {
          if (isCurrent()) {
            this.addFragment(track, fragment, run)
          }
        },
      })

      stream.on('data', (chunk: Buffer) => {
        try {
          splitter.push(chunk)
        } catch (error) {
          this.event(`${track} output unreadable: ${(error as Error).message}`)
          child.kill('SIGKILL')
        }
      })
    }

    attach('video', child.stdout)
    this.tracks.slice(1).forEach((track, index) => attach(track, child.stdio[FIRST_AUDIO_FD + index] as Readable))

    let stderrTail = ''
    child.stderr.on('data', (data: Buffer) => {
      const text = data.toString()
      stderrTail = (stderrTail + text).slice(-2000)
      log(LogModule.TRANSCODING, LogLevel.DEBUG, text.trim())
    })

    ;(child.stdio[PROGRESS_FD] as Readable).on('data', (data: Buffer) => {
      for (const line of data.toString().split('\n')) {
        const [key, value] = line.split('=')
        if (key && value !== undefined) {
          this.progress[key.trim()] = value.trim()
        }
      }
    })

    child.on('error', (error) => {
      this.event(`ffmpeg could not start: ${error.message}`)
    })

    child.on('close', (code, signal) => {
      run.exit = signal ? `killed (${signal})` : `exit ${code}`

      if (!isCurrent()) {
        return
      }

      this.process = null
      this.stopCpuSampling()

      if (code === 0) {
        for (const track of this.tracks) {
          void this.flush(track, run)
        }
        this.state = 'finished'
        this.event(`run ${runId} reached the end of the file`)
      } else {
        this.state = 'failed'
        this.event(`run ${runId} failed (${run.exit}): ${stderrTail.trim().split('\n').slice(-3).join(' | ')}`)
        this.rejectAllWaiters(new Error(`FFmpeg ${run.exit}`))
      }
    })

    this.startCpuSampling(child)
  }

  /** Stops FFmpeg, deletes the segments and ends every request still waiting. */
  destroy(reason = 'session stopped'): void {
    this.killProcess()
    this.trackStates.forEach((state) => state.done.clear())
    fs.rmSync(this.init.directory, { recursive: true, force: true })
    this.state = 'stopped'
    this.rejectAllWaiters(new Error('The session was stopped'))
    this.event(`stopped: ${reason}`)
  }

  // FFmpeg running or segments on disk
  holdsResources(): boolean {
    return !!this.process || this.diskBytes() > 0
  }

  stats() {
    const run = this.currentRun()
    const now = Date.now()
    const activeMs = run ? Math.max(1, now - run.startedAt - this.pausedMs - (this.paused ? now - this.pausedSince : 0)) : 0
    const video = this.state_('video')
    const producedSeconds = run ? Math.max(0, video.newestFragmentSeconds - run.startSeconds) : 0
    const heads: Record<string, number> = {}
    const segmentsOnDisk: Record<string, number> = {}

    this.trackStates.forEach((state, track) => {
      heads[track] = state.current
      segmentsOnDisk[track] = state.done.size
    })

    return {
      sessionTag: this.tag,
      videoId: this.init.videoId,
      fileName: this.init.fileName,
      method: this.init.method,
      state: this.paused ? 'paused (far enough ahead)' : this.state,
      createdAt: this.createdAt,
      planning: this.init.planning,
      plan: {
        segments: this.init.plan.starts.length,
        targetDuration: this.init.plan.targetDuration,
        totalSeconds: this.init.plan.totalSeconds,
      },
      // From the session request to the first segment of the first run
      timeToFirstSegmentMs: this.runs[0]?.firstSegmentMs.video !== undefined
        ? this.runs[0].startedAt - this.createdAt + this.runs[0].firstSegmentMs.video
        : null,
      speed: run ? producedSeconds / (activeMs / 1000) : null,
      ffmpegSpeed: this.progress.speed ?? null,
      ffmpegOutTime: this.progress.out_time ?? null,
      cpu: {
        percentOfOneCore: this.cpu.percent,
        peakPercentOfOneCore: this.cpu.peak,
        averageWhileBusy: this.cpu.busySamples ? this.cpu.busyTotal / this.cpu.busySamples : null,
        cores: os.cpus().length,
      },
      heads: { ...heads, highestRequested: this.highestRequested, videoSecondsProduced: video.newestFragmentSeconds },
      segmentsOnDisk,
      diskBytes: this.diskBytes(),
      bytesWritten: this.bytesWritten,
      runs: this.runs.slice(-8),
      command: run?.command ?? null,
      events: this.events,
      requests: this.requests.slice(-15),
    }
  }

  private state_(track: HlsTrack): TrackState {
    const state = this.trackStates.get(track)

    if (!state) {
      throw new RangeError(`No track ${track}`)
    }

    return state
  }

  private currentRun(): SessionRun | undefined {
    return this.runs[this.runs.length - 1]
  }

  private segmentPath(track: HlsTrack, index: number): string {
    return path.join(this.init.directory, track, `${index}.m4s`)
  }

  /*
    Deletes this track's segments well behind the one just asked for, and any left far ahead of
    the player by a run before a backward seek. Either is made again if it is asked for.
  */
  private evict(track: HlsTrack, around: number): void {
    const state = this.state_(track)
    const farAhead = this.highestRequested + this.init.aheadSegments + WAIT_WINDOW_SEGMENTS + 4

    for (const index of [...state.done.keys()]) {
      if (index < around - KEEP_BEHIND_SEGMENTS || index > farAhead) {
        state.done.delete(index)
        fs.rm(this.segmentPath(track, index), { force: true }, () => {})
      }
    }
  }

  private addFragment(track: HlsTrack, fragment: Fmp4Fragment, run: SessionRun): void {
    const state = this.state_(track)
    const starts = this.init.plan.starts
    const seconds = fragment.startSeconds - MEDIA_TIME_OFFSET

    while (state.current + 1 < starts.length && seconds >= starts[state.current + 1] - BOUNDARY_EPSILON) {
      void this.flush(track, run)
    }

    state.parts.push(fragment.data)
    state.newestFragmentSeconds = Math.max(state.newestFragmentSeconds, seconds)
  }

  // Closes the segment being assembled and moves on to the next.
  private async flush(track: HlsTrack, run: SessionRun): Promise<void> {
    const state = this.state_(track)
    const index = state.current
    const parts = state.parts

    state.current += 1
    state.parts = []

    if (!parts.length || state.done.has(index)) {
      return
    }

    const file = this.segmentPath(track, index)
    const temporary = `${file}.part`
    const bytes = parts.reduce((sum, part) => sum + part.length, 0)
    state.writing.add(index)

    try {
      const handle = await fs.promises.open(temporary, 'w')
      try {
        await handle.writev(parts)
      } finally {
        await handle.close()
      }
      await fs.promises.rename(temporary, file)
    } catch (error) {
      // The directory goes away when a session is stopped mid-write
      return
    } finally {
      state.writing.delete(index)
    }

    if (this.state === 'stopped') {
      fs.rm(file, { force: true }, () => {})
      return
    }

    this.bytesWritten += bytes
    state.done.set(index, bytes)

    if (run.firstSegmentMs[track] === undefined) {
      run.firstSegmentMs[track] = Date.now() - run.startedAt
      this.event(`run ${run.runId}: first ${track} segment after ${run.firstSegmentMs[track]} ms`)
    }

    this.resolveWaiters(`${track}:${index}`)
    this.updateThrottle()
  }

  private updateThrottle(): void {
    if (!this.process) {
      return
    }

    const head = Math.min(...[...this.trackStates.values()].map((state) => state.current))
    const ahead = head - this.highestRequested

    if (!this.paused && ahead > this.init.aheadSegments) {
      this.setPaused(true)
    } else if (this.paused && ahead <= this.init.aheadSegments - 2) {
      this.setPaused(false)
    }
  }

  private outputs(child: ChildProcess): Readable[] {
    return [child.stdout as Readable, ...this.tracks.slice(1).map((_, index) => child.stdio[FIRST_AUDIO_FD + index] as Readable)]
  }

  private setPaused(paused: boolean): void {
    const child = this.process
    if (!child) {
      return
    }

    if (paused) {
      this.outputs(child).forEach((stream) => stream.pause())
      this.pausedSince = Date.now()
    } else {
      this.outputs(child).forEach((stream) => stream.resume())
      this.pausedMs += Date.now() - this.pausedSince
    }

    this.paused = paused
    this.event(paused ? 'paused: far enough ahead of the player' : 'resumed')
  }

  private killProcess(): void {
    const child = this.process

    if (!child) {
      return
    }

    this.process = null
    this.paused = false
    this.stopCpuSampling()
    child.kill('SIGKILL')
  }

  private waitFor(key: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${key}`)), SEGMENT_WAIT_TIMEOUT_MS)
      const waiter: Waiter = {
        resolve: () => { clearTimeout(timer); resolve() },
        reject: (error) => { clearTimeout(timer); reject(error) },
      }
      this.waiters.set(key, [...(this.waiters.get(key) ?? []), waiter])
    })
  }

  private resolveWaiters(key: string): void {
    const waiting = this.waiters.get(key)
    this.waiters.delete(key)
    waiting?.forEach((waiter) => waiter.resolve())
  }

  // Requests for segments before a new run's start belong to a seek the player has moved on from
  private rejectWaitersBefore(segment: number): void {
    for (const [key, waiting] of [...this.waiters.entries()]) {
      const index = Number(key.split(':')[1])

      if (Number.isInteger(index) && index < segment) {
        this.waiters.delete(key)
        waiting.forEach((waiter) => waiter.reject(new Error('Superseded by a seek')))
      }
    }
  }

  private rejectAllWaiters(error: Error): void {
    const all = [...this.waiters.values()].flat()
    this.waiters.clear()
    all.forEach((waiter) => waiter.reject(error))
  }

  private event(text: string): void {
    this.events.push({ at: Date.now(), text })
    if (this.events.length > MAX_EVENTS) {
      this.events.shift()
    }
    log(LogModule.TRANSCODING, LogLevel.DEBUG, `[${this.tag}] ${text}`)
  }

  private recordRequest(what: string, waitedMs: number): void {
    this.requests.push({ at: Date.now(), what, waitedMs })
    if (this.requests.length > 40) {
      this.requests.shift()
    }
  }

  // Linux only: the bench reads FFmpeg's CPU time from /proc, all threads included
  private startCpuSampling(child: ChildProcess): void {
    this.cpu.lastTicks = 0
    this.cpu.lastAt = 0

    const sample = () => {
      try {
        const stat = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf8')
        const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
        const ticks = Number(fields[11]) + Number(fields[12])
        const now = Date.now()

        if (this.cpu.lastAt) {
          const percent = ((ticks - this.cpu.lastTicks) / CLOCK_TICKS_PER_SECOND) / ((now - this.cpu.lastAt) / 1000) * 100
          this.cpu.percent = percent
          this.cpu.peak = Math.max(this.cpu.peak, percent)

          if (!this.paused && percent > 5) {
            this.cpu.busySamples += 1
            this.cpu.busyTotal += percent
          }
        }

        this.cpu.lastTicks = ticks
        this.cpu.lastAt = now
      } catch {
        this.stopCpuSampling()
      }
    }

    this.stopCpuSampling()
    this.cpuTimer = setInterval(sample, 1000)
    this.cpuTimer.unref()
  }

  private stopCpuSampling(): void {
    if (this.cpuTimer) {
      clearInterval(this.cpuTimer)
      this.cpuTimer = null
    }
    this.cpu.percent = 0
  }
}
