import { randomBytes } from 'crypto'
import * as fs from 'fs'
import { Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common'

import type { Video } from '../../video/video.entity'
import { envVar, getAppDir } from '../../../utils/env'
import { log, LogLevel, LogModule } from '../../../utils/logging'
import type { Decision } from '../playback/decide'
import { audioLabel } from '../playback/labels'
import type { MediaFacts } from '../playback/media-facts'
import { AudioOutputRun, X264Preset, x264Level } from './ffmpeg-args'
import { HlsSession, KEEP_BEHIND_SEGMENTS } from './hls-session'
import { KeyframeIndex, readKeyframes } from './keyframes'
import { languageName, languageTag } from './languages'
import { audioTrack, MasterPlaylistInput } from './playlists'
import type { VideoProbe } from './probe'
import { CopyPlan, fixedPlan, keyframePlan, segmentAt, TARGET_SEGMENT_SECONDS } from './segment-plan'
import { sessionTag } from './session-tag'

/*
  The live transcode sessions, in memory only (gate decision 5): a restart forgets them all, and
  their segment directories are swept at boot. A session nobody has asked anything of for two
  minutes is stopped and forgotten (gate decision 1), and one player has one session at a time.
*/

export const IDLE_TIMEOUT_MS = 2 * 60_000
const REAPER_INTERVAL_MS = 15_000
const DEFAULT_AHEAD_SEGMENTS = 10

export type SessionLimits = {
  // Sessions that encode video
  maxFull: number,
  // Remux and audio-only sessions
  maxLight: number,
  diskBudgetBytes: number,
}

export function readSessionLimits(): SessionLimits {
  const number = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback)

  return {
    maxFull: Math.floor(number(envVar('TRANSCODE_MAX_FULL_SESSIONS', 2), 2)),
    maxLight: Math.floor(number(envVar('TRANSCODE_MAX_LIGHT_SESSIONS', 6), 6)),
    diskBudgetBytes: number(envVar('TRANSCODE_DISK_BUDGET_GB', 20), 20) * 1024 ** 3,
  }
}

/**
 * The segments of a copy of the video: on its keyframes, under ten seconds where they allow, and
 * under `maxBytes` where they allow, by where the keyframes sit in the file.
 */
export function planCopy(keyframes: KeyframeIndex, facts: MediaFacts, fileSize: number, maxBytes?: number): CopyPlan {
  const videoBitrate = facts.video?.bitrate
  const audioBitrate = facts.audio.reduce((sum, track) => sum + (track.bitrate ?? 0), 0)
  // Audio and subtitles run at a steady rate beside the video, so they are taken off each span
  const otherBitrate = videoBitrate && facts.bitrate ? Math.max(0, facts.bitrate - videoBitrate) : audioBitrate

  return keyframePlan(keyframes.times, facts.durationSeconds ?? 0, { positions: keyframes.positions, fileSize, maxBytes, otherBitrate })
}

export type NewSession = {
  userId: string,
  playerId: string,
  video: Video,
  facts: MediaFacts,
  decision: Decision,
  probe: VideoProbe,
  startSeconds: number,
  // The keyframes and plan the decision already worked out for a copied video
  copy?: { keyframes: KeyframeIndex, plan: CopyPlan },
  preset?: X264Preset,
  aheadSegments?: number,
}

const AUDIO_CODEC_STRINGS: Record<string, string> = {
  aac: 'mp4a.40.2',
  ac3: 'ac-3',
  eac3: 'ec-3',
  mp3: 'mp4a.40.34',
  opus: 'opus',
  flac: 'flac',
  alac: 'alac',
  truehd: 'mlpa',
  dts: 'dtsc',
}

// Profile 8 is an HDR10 (or SDR, or HLG) stream with Dolby Vision metadata a player may use
function dolbyVisionSupplement(dv?: VideoProbe['dolbyVision']): string | undefined {
  if (!dv || dv.profile !== 8) {
    return undefined
  }

  const brand = { 1: 'db1p', 2: 'db2g', 4: 'db4h' }[dv.compatibility]
  return brand ? `dvh1.08.${String(dv.level).padStart(2, '0')}/${brand}` : undefined
}

function videoRangeOf(probe: VideoProbe, facts: MediaFacts): MasterPlaylistInput['videoRange'] {
  if (probe.transfer === 'smpte2084') {
    return 'PQ'
  }

  if (probe.transfer === 'arib-std-b67') {
    return 'HLG'
  }

  if (probe.transfer) {
    return 'SDR'
  }

  const hdr = facts.video?.hdr
  return hdr === 'hlg' ? 'HLG' : hdr ? 'PQ' : 'SDR'
}

const megabytes = (bytes: number) => `${Math.round(bytes / 1024 ** 2)} MB`

@Injectable()
export class HlsSessionService implements OnModuleInit, OnModuleDestroy {
  readonly limits = readSessionLimits()

  private sessions = new Map<string, HlsSession>()
  private reaper: NodeJS.Timeout | null = null

  onModuleInit(): void {
    // Segments from a previous process are orphans: their sessions lived in memory
    fs.rmSync(getAppDir('transcode'), { recursive: true, force: true })

    this.reaper = setInterval(() => this.reap(), REAPER_INTERVAL_MS)
    this.reaper.unref()
  }

  onModuleDestroy(): void {
    if (this.reaper) {
      clearInterval(this.reaper)
    }
    this.sessions.forEach((session) => session.destroy('server stopping'))
    this.sessions.clear()
  }

  get(sessionId: string): HlsSession {
    const session = this.sessions.get(sessionId)

    if (!session || session.state === 'stopped') {
      throw new NotFoundException('No such transcode session.')
    }

    return session
  }

  stop(sessionId: string): void {
    const session = this.get(sessionId)
    session.destroy('stopped by the player')
    this.sessions.delete(sessionId)
  }

  list(): HlsSession[] {
    return [...this.sessions.values()]
  }

  // One session per player: whatever it starts next replaces this
  endPlayerSession(userId: string, playerId: string): void {
    for (const session of this.sessions.values()) {
      if (session.init.userId === userId && session.init.playerId === playerId) {
        session.destroy('the player started something else')
        this.sessions.delete(session.sessionId)
      }
    }
  }

  diskBytes(): number {
    return this.list().reduce((sum, session) => sum + session.diskBytes(), 0)
  }

  /**
   * Why one more session of this kind can't start now, or null when it can. `bitrate` is the
   * session's estimated bits per second, for its share of the disk budget.
   */
  admission(full: boolean, bitrate: number, aheadSegments = DEFAULT_AHEAD_SEGMENTS): string | null {
    const live = this.list().filter((session) => session.state !== 'stopped')
    const fullCount = live.filter((session) => session.isFullTranscode).length
    const count = full ? fullCount : live.length - fullCount
    const limit = full ? this.limits.maxFull : this.limits.maxLight
    const what = full ? 'convert video' : 'convert audio or repackage video'

    if (limit === 0) {
      return `This server is set not to ${what}`
    }

    if (count >= limit) {
      const videos = `${count} ${count === 1 ? 'video' : 'videos'}`
      return `The server is already ${full ? `converting ${videos}` : `preparing ${videos} for playback`}, as many as it allows at once; try again when one ends`
    }

    const estimate = (aheadSegments + KEEP_BEHIND_SEGMENTS + 4) * TARGET_SEGMENT_SECONDS * bitrate / 8
    const used = this.diskBytes()

    if (used + estimate > this.limits.diskBudgetBytes) {
      return `The server has no disk space left for converting video right now (${megabytes(used)} of its ${megabytes(this.limits.diskBudgetBytes)} in use); try again when a viewer stops`
    }

    return null
  }

  status() {
    const live = this.list()
    const full = live.filter((session) => session.isFullTranscode).length

    return {
      limits: this.limits,
      sessions: { full, light: live.length - full },
      diskBytes: this.diskBytes(),
    }
  }

  async create(input: NewSession): Promise<HlsSession> {
    const createdAt = Date.now()
    const { video, facts, decision, probe } = input
    const method = decision.method

    if (method !== 'remux' && method !== 'audio' && method !== 'full') {
      throw new Error(`A ${method} decision needs no session`)
    }

    const videoFacts = facts.video
    const videoPlan = decision.video

    if (!videoFacts || !videoPlan) {
      throw new Error('A session needs a video track')
    }

    const absolutePath = video.file.absolutePath
    const copiesVideo = videoPlan.action === 'copy'
    const keyframes = copiesVideo ? input.copy?.keyframes ?? await readKeyframes(absolutePath) : null
    const durationSeconds = facts.durationSeconds ?? probe.durationSeconds

    if (!durationSeconds) {
      throw new Error('The file has no known duration')
    }

    const plan: CopyPlan = keyframes
      ? input.copy?.plan ?? planCopy(keyframes, { ...facts, durationSeconds }, Number(video.file.size))
      : fixedPlan(durationSeconds)
    const frameRate = probe.frameRate ?? videoFacts.frameRate
    const audio = decision.audio
    const outputs = audio?.outputs ?? []
    const track = facts.audio.find((candidate) => candidate.streamIndex === audio?.streamIndex)
    const trackName = track?.title || languageName(track?.language) || 'Audio'

    const master: MasterPlaylistInput = {
      videoCodecString: copiesVideo
        ? (videoFacts.codecString ?? (videoFacts.codec === 'hevc' ? 'hvc1.2.4.L153.90' : 'avc1.640028'))
        : x264Level(frameRate).codecString,
      supplementalCodecs: copiesVideo ? dolbyVisionSupplement(probe.dolbyVision) : undefined,
      videoRange: copiesVideo ? videoRangeOf(probe, facts) : 'SDR',
      width: videoPlan.width,
      height: videoPlan.height,
      frameRate,
      // Peaks run above the average of a copied stream, and up to the buffer above an encode's cap
      videoBandwidth: copiesVideo ? (videoPlan.bitrate ?? 20_000_000) * 1.5 : videoPlan.maxrate * 1.2,
      audio: outputs.map((output, index) => ({
        track: audioTrack(index),
        codecString: output.target === 'copy'
          ? (track?.codecString ?? AUDIO_CODEC_STRINGS[output.codec] ?? output.codec)
          : AUDIO_CODEC_STRINGS[output.target],
        channels: output.channels,
        language: languageTag(track?.language),
        name: `${trackName} (${audioLabel(output)})`,
        isDefault: index === 0,
        bandwidth: output.bitrate,
      })),
    }

    const sessionId = randomBytes(24).toString('base64url')
    const aheadSegments = input.aheadSegments ?? DEFAULT_AHEAD_SEGMENTS
    const session = new HlsSession({
      sessionId,
      userId: input.userId,
      playerId: input.playerId,
      videoId: video.videoId,
      fileName: absolutePath.split('/').pop(),
      method,
      plan,
      segmentSeconds: TARGET_SEGMENT_SECONDS,
      run: {
        input: absolutePath,
        video: {
          streamIndex: videoFacts.streamIndex,
          codec: videoFacts.codec,
          encode: videoPlan.action === 'transcode'
            ? {
              width: videoPlan.width,
              height: videoPlan.height,
              maxWidth: videoPlan.maxWidth,
              maxHeight: videoPlan.maxHeight,
              crf: videoPlan.crf,
              maxrate: videoPlan.maxrate,
              bufsize: videoPlan.bufsize,
              preset: input.preset ?? 'veryfast',
              tonemap: videoPlan.tonemap,
              frameRate,
            }
            : undefined,
        },
        audio: audio && outputs.length
          ? { streamIndex: audio.streamIndex, outputs: outputs.map((output): AudioOutputRun => ({ target: output.target, channels: output.channels, bitrate: output.bitrate })) }
          : undefined,
      },
      master,
      directory: getAppDir('transcode', sessionTag(sessionId)),
      aheadSegments,
      planning: {
        keyframes: keyframes ? { source: keyframes.source, count: keyframes.times.length, elapsedMs: keyframes.elapsedMs } : null,
        largestSegment: plan.segmentBytes ? { bytes: Math.round(Math.max(...plan.segmentBytes)), seconds: Math.max(...plan.durations) } : null,
        planningMs: Date.now() - createdAt,
        decision: { method, reasons: decision.reasons, reason: decision.reason, video: videoPlan, audio },
        video: { codec: videoFacts.codec, width: videoFacts.width, height: videoFacts.height, frameRate, hdr: videoFacts.hdr ?? null, dolbyVision: probe.dolbyVision ?? null },
        master,
      },
      createdAt,
    })

    this.endPlayerSession(input.userId, input.playerId)
    this.sessions.set(sessionId, session)
    session.start(segmentAt(plan, input.startSeconds), 'session started')
    log(LogModule.TRANSCODING, LogLevel.INFO, `[${session.tag}] ${method} of ${session.init.fileName}: ${decision.reason}`)

    return session
  }

  private reap(): void {
    const now = Date.now()

    for (const session of this.sessions.values()) {
      const idleMs = now - session.lastRequestAt

      if (idleMs > IDLE_TIMEOUT_MS) {
        session.destroy(`no requests for ${Math.round(idleMs / 1000)} s`)
        this.sessions.delete(session.sessionId)
      }
    }
  }
}
