import { spawn, ChildProcess } from 'child_process'
import * as fs from 'fs'
import * as os from 'os'
import * as path from 'path'
import { Readable } from 'stream'

import { resolveFfmpegBinary } from '../../../utils/ffmpeg'
import { log, LogLevel, LogModule } from '../../../utils/logging'
import { buildFfmpegArgs, FfmpegRun, HlsMode, MEDIA_TIME_OFFSET, quoteCommand } from './ffmpeg-args'
import { Fmp4Fragment, Fmp4Splitter } from './fmp4'
import { HlsTrack, MasterPlaylistInput, masterPlaylist, mediaPlaylist } from './playlists'
import { SegmentPlan } from './segment-plan'

/*
  One transcode session: one file, one mode, one viewer. Prototype grade, for the test bench.

  The playlists are complete from the start (see segment-plan.ts). One FFmpeg run produces
  segments from some index onwards. A request for a segment that exists is served; one a little
  ahead of the run waits for it; anything else (a seek) replaces the run with one that starts at
  that segment. While the run is far enough ahead of what the player has asked for, its output
  pipes stop being read, and FFmpeg blocks on them until the player catches up.
*/

// A request this many segments past the run's head waits for it rather than restarting
const WAIT_WINDOW_SEGMENTS = 2
const SEGMENT_WAIT_TIMEOUT_MS = 90_000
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
  mode: HlsMode,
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
  bytes: number,
  writing: Set<number>,
  done: Set<number>,
  newestFragmentSeconds: number,
}

type Waiter = { resolve: () => void, reject: (error: Error) => void }

const newTrack = (): TrackState => ({ init: null, current: 0, parts: [], bytes: 0, writing: new Set(), done: new Set(), newestFragmentSeconds: 0 })

export class HlsSession {
  readonly createdAt: number
  lastRequestAt: number
  state: 'running' | 'finished' | 'idle' | 'failed' | 'stopped' = 'idle'

  private process: ChildProcess | null = null
  private runs: SessionRun[] = []
  private tracks: Record<HlsTrack, TrackState> = { video: newTrack(), audio: newTrack() }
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
  }

  get sessionId(): string {
    return this.init.sessionId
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

  // The initialization section, kept in memory so it outlives the segments on disk.
  async getInit(track: HlsTrack): Promise<Buffer> {
    this.touch()

    if (!this.tracks[track].init) {
      if (!this.process) {
        this.start(this.highestRequested >= 0 ? this.highestRequested : 0, 'init requested')
      }
      await this.waitFor(`${track}:init`)
    }

    return this.tracks[track].init as Buffer
  }

  async getSegment(track: HlsTrack, index: number): Promise<string> {
    const requestedAt = Date.now()
    this.touch()

    if (index < 0 || index >= this.init.plan.starts.length) {
      throw new RangeError(`No segment ${index}`)
    }

    const state = this.tracks[track]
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

    for (const track of ['video', 'audio'] as HlsTrack[]) {
      const state = this.tracks[track]
      state.current = segment
      state.parts = []
      state.bytes = 0
      state.newestFragmentSeconds = startSeconds
    }

    fs.mkdirSync(path.join(this.init.directory, 'video'), { recursive: true })
    fs.mkdirSync(path.join(this.init.directory, 'audio'), { recursive: true })

    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] })
    this.process = child
    this.event(`run ${runId}: ${reason}, from ${startSeconds.toFixed(3)} s (segment ${segment})`)

    const isCurrent = () => this.process === child

    const attach = (track: HlsTrack, stream: Readable) => {
      const splitter = new Fmp4Splitter({
        onInit: (init) => {
          if (isCurrent() && !this.tracks[track].init) {
            this.tracks[track].init = init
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
    attach('audio', child.stdio[3] as Readable)

    let stderrTail = ''
    child.stderr.on('data', (data: Buffer) => {
      const text = data.toString()
      stderrTail = (stderrTail + text).slice(-2000)
      log(LogModule.TRANSCODING, LogLevel.DEBUG, text.trim())
    })

    ;(child.stdio[4] as Readable).on('data', (data: Buffer) => {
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
        for (const track of ['video', 'audio'] as HlsTrack[]) {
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

  /** Stops FFmpeg and deletes the segments, keeping what it takes to start again on request. */
  park(reason: string): void {
    if (this.process) {
      this.killProcess()
    }

    this.tracks.video.done.clear()
    this.tracks.audio.done.clear()
    fs.rmSync(this.init.directory, { recursive: true, force: true })

    if (this.state !== 'stopped') {
      this.state = 'idle'
    }

    this.event(`parked: ${reason}`)
  }

  destroy(): void {
    this.park('session stopped')
    this.state = 'stopped'
    this.rejectAllWaiters(new Error('The session was stopped'))
  }

  // FFmpeg running or segments on disk: what parking an idle session gives back
  holdsResources(): boolean {
    return !!this.process || this.tracks.video.done.size > 0 || this.tracks.audio.done.size > 0
  }

  stats() {
    const run = this.currentRun()
    const now = Date.now()
    const activeMs = run ? Math.max(1, now - run.startedAt - this.pausedMs - (this.paused ? now - this.pausedSince : 0)) : 0
    const producedSeconds = run ? Math.max(0, this.tracks.video.newestFragmentSeconds - run.startSeconds) : 0

    return {
      sessionId: this.sessionId,
      videoId: this.init.videoId,
      fileName: this.init.fileName,
      mode: this.init.mode,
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
      heads: {
        video: this.tracks.video.current,
        audio: this.tracks.audio.current,
        highestRequested: this.highestRequested,
        videoSecondsProduced: this.tracks.video.newestFragmentSeconds,
      },
      segmentsOnDisk: { video: this.tracks.video.done.size, audio: this.tracks.audio.done.size },
      bytesWritten: this.bytesWritten,
      runs: this.runs.slice(-8),
      command: run?.command ?? null,
      events: this.events,
      requests: this.requests.slice(-15),
    }
  }

  private currentRun(): SessionRun | undefined {
    return this.runs[this.runs.length - 1]
  }

  private segmentPath(track: HlsTrack, index: number): string {
    return path.join(this.init.directory, track, `${index}.m4s`)
  }

  private addFragment(track: HlsTrack, fragment: Fmp4Fragment, run: SessionRun): void {
    const state = this.tracks[track]
    const starts = this.init.plan.starts
    const seconds = fragment.startSeconds - MEDIA_TIME_OFFSET

    while (state.current + 1 < starts.length && seconds >= starts[state.current + 1] - BOUNDARY_EPSILON) {
      void this.flush(track, run)
    }

    state.parts.push(fragment.data)
    state.bytes += fragment.data.length
    state.newestFragmentSeconds = Math.max(state.newestFragmentSeconds, seconds)
  }

  // Closes the segment being assembled and moves on to the next.
  private async flush(track: HlsTrack, run: SessionRun): Promise<void> {
    const state = this.tracks[track]
    const index = state.current
    const parts = state.parts

    state.current += 1
    state.parts = []
    state.bytes = 0

    if (!parts.length || state.done.has(index)) {
      return
    }

    const file = this.segmentPath(track, index)
    const temporary = `${file}.part`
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
      // The directory goes away when a session is parked mid-write
      return
    } finally {
      state.writing.delete(index)
    }

    this.bytesWritten += parts.reduce((sum, part) => sum + part.length, 0)
    state.done.add(index)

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

    const head = Math.min(this.tracks.video.current, this.tracks.audio.current)
    const ahead = head - this.highestRequested

    if (!this.paused && ahead > this.init.aheadSegments) {
      this.setPaused(true)
    } else if (this.paused && ahead <= this.init.aheadSegments - 2) {
      this.setPaused(false)
    }
  }

  private setPaused(paused: boolean): void {
    const child = this.process
    if (!child) {
      return
    }

    const outputs = [child.stdout, child.stdio[3] as Readable]

    if (paused) {
      outputs.forEach((stream) => stream.pause())
      this.pausedSince = Date.now()
    } else {
      outputs.forEach((stream) => stream.resume())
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
    log(LogModule.TRANSCODING, LogLevel.DEBUG, `[${this.sessionId.slice(0, 8)}] ${text}`)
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
