import { execFile } from 'child_process'
import { randomBytes } from 'crypto'
import * as fs from 'fs'
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { getMediaServerRole, hasCapabilities, MediaServerCapability, MediaServerRoleNames } from '@cardinalapps/access-control/dist/cjs'

import { Video } from '../../video/video.entity'
import { VideoStream } from '../../video/video-stream.entity'
import { User } from '../../user/user.entity'
import { getAppDir } from '../../../utils/env'
import { resolveFfmpegBinary } from '../../../utils/ffmpeg'
import { AudioTarget, HlsMode, outputAudioChannels, X264Preset, x264Level, FULL_TRANSCODE_MAX_HEIGHT, FULL_TRANSCODE_MAX_WIDTH } from './ffmpeg-args'
import { HlsSession } from './hls-session'
import { readKeyframes } from './keyframes'
import { MasterPlaylistInput } from './playlists'
import { fixedPlan, keyframePlan, segmentAt, TARGET_SEGMENT_SECONDS } from './segment-plan'

const IDLE_PARK_MS = 2 * 60_000
const FORGET_AFTER_MS = 6 * 60 * 60_000
const REAPER_INTERVAL_MS = 15_000
const DEFAULT_AHEAD_SEGMENTS = 10

export type CreateHlsSessionInput = {
  videoId: string,
  mode: HlsMode,
  audioStreamIndex?: number,
  audioCodec?: AudioTarget,
  startSeconds?: number,
  playerId?: string,
  preset?: X264Preset,
  aheadSegments?: number,
}

type VideoProbe = {
  codec?: string,
  width?: number,
  height?: number,
  frameRate?: number,
  transfer?: string,
  dolbyVision?: { profile: number, level: number, compatibility: number },
  bitRate?: number,
  durationSeconds?: number,
}

const AUDIO_CODEC_STRINGS: Record<string, string> = {
  aac: 'mp4a.40.2',
  ac3: 'ac-3',
  eac3: 'ec-3',
  mp3: 'mp4a.40.34',
  opus: 'opus',
  flac: 'flac',
  truehd: 'mlpa',
  dts: 'dtsc',
}

function parseRate(rate?: string): number | undefined {
  if (!rate || !rate.includes('/')) {
    return undefined
  }
  const [numerator, denominator] = rate.split('/').map(Number)
  return denominator ? numerator / denominator : undefined
}

// The facts the master playlist needs that the index doesn't keep, Dolby Vision's profile first.
function probeVideo(absolutePath: string): Promise<VideoProbe> {
  return new Promise((resolve) => {
    const entries = 'stream=codec_name,width,height,avg_frame_rate,r_frame_rate,color_transfer'
      + ':stream_side_data=dv_profile,dv_level,dv_bl_signal_compatibility_id'
      + ':format=bit_rate,duration'
    const args = ['-v', 'error', '-select_streams', 'v:0', '-show_entries', entries, '-of', 'json', absolutePath]

    execFile(resolveFfmpegBinary('ffprobe'), args, { timeout: 15_000 }, (error, stdout) => {
      if (error) {
        return resolve({})
      }

      try {
        const json = JSON.parse(String(stdout))
        const stream = json.streams?.[0] ?? {}
        const dovi = (stream.side_data_list ?? []).find((side) => side.dv_profile !== undefined)

        resolve({
          codec: stream.codec_name,
          width: stream.width,
          height: stream.height,
          frameRate: parseRate(stream.avg_frame_rate) ?? parseRate(stream.r_frame_rate),
          transfer: stream.color_transfer,
          dolbyVision: dovi ? { profile: dovi.dv_profile, level: dovi.dv_level, compatibility: dovi.dv_bl_signal_compatibility_id } : undefined,
          bitRate: json.format?.bit_rate ? Number(json.format.bit_rate) : undefined,
          durationSeconds: json.format?.duration ? Number(json.format.duration) : undefined,
        })
      } catch {
        resolve({})
      }
    })
  })
}

// Profile 8 is an HDR10 (or SDR, or HLG) stream with Dolby Vision metadata a player may use
function dolbyVisionSupplement(dv?: VideoProbe['dolbyVision']): string | undefined {
  if (!dv || dv.profile !== 8) {
    return undefined
  }

  const brand = { 1: 'db1p', 2: 'db2g', 4: 'db4h' }[dv.compatibility]
  return brand ? `dvh1.08.${String(dv.level).padStart(2, '0')}/${brand}` : undefined
}

// The output picture of a full transcode: no larger than 1080p, aspect kept, even dimensions.
function fullTranscodeSize(width?: number, height?: number): { width?: number, height?: number } {
  if (!width || !height) {
    return {}
  }

  const scale = Math.min(1, FULL_TRANSCODE_MAX_WIDTH / width, FULL_TRANSCODE_MAX_HEIGHT / height)
  const even = (value: number) => Math.max(2, Math.round(value * scale / 2) * 2)

  return { width: even(width), height: even(height) }
}

@Injectable()
export class HlsSessionService implements OnModuleInit, OnModuleDestroy {
  private sessions = new Map<string, HlsSession>()
  private reaper: NodeJS.Timeout | null = null

  constructor(
    @InjectRepository(Video)
    private readonly videoRepository: Repository<Video>,
  ) {}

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
    this.sessions.forEach((session) => session.destroy())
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
    session.destroy()
    this.sessions.delete(sessionId)
  }

  list(): HlsSession[] {
    return [...this.sessions.values()]
  }

  async create(user: User, input: CreateHlsSessionInput): Promise<HlsSession> {
    const createdAt = Date.now()
    const video = await this.videoRepository.findOne({
      where: { videoId: input.videoId },
      relations: { file: true, streams: true, cinemaVideo: { movie: true, episode: true, season: true, show: true } },
    })

    if (!video?.file) {
      throw new NotFoundException('Video not found.')
    }

    const link = video.cinemaVideo
    const capability: MediaServerCapability = link && (link.episode || link.season || link.show) ? 'TVEpisodes.Play' : 'Movies.Play'
    const capabilities = (user.roles ?? []).flatMap((assignment) => getMediaServerRole(assignment.role as MediaServerRoleNames)?.capabilities ?? [])

    if (!hasCapabilities<MediaServerCapability>([capability], capabilities)) {
      throw new ForbiddenException()
    }

    const streams = video.streams ?? []
    const videoStream = streams.filter((stream) => stream.kind === 'video').sort((a, b) => a.streamIndex - b.streamIndex)[0]
    const audioStreams = streams.filter((stream) => stream.kind === 'audio')
    const audioStream: VideoStream | undefined = input.audioStreamIndex !== undefined
      ? audioStreams.find((stream) => stream.streamIndex === input.audioStreamIndex)
      : audioStreams.find((stream) => stream.isDefault) ?? audioStreams[0]

    if (!videoStream || !audioStream) {
      throw new BadRequestException('The prototype needs a file with a video track and an audio track.')
    }

    const absolutePath = video.file.absolutePath
    const copiesVideo = input.mode !== 'full'

    const [probe, keyframes] = await Promise.all([
      (async () => {
        const startedAt = Date.now()
        return { result: await probeVideo(absolutePath), elapsedMs: Date.now() - startedAt }
      })(),
      copiesVideo ? readKeyframes(absolutePath) : Promise.resolve(null),
    ])

    const durationSeconds = video.durationSeconds ?? probe.result.durationSeconds

    if (!durationSeconds) {
      throw new BadRequestException('The file has no known duration.')
    }

    const plan = copiesVideo ? keyframePlan(keyframes.times, durationSeconds) : fixedPlan(durationSeconds)
    const audioTarget: AudioTarget = input.mode === 'remux' ? 'copy' : (input.audioCodec ?? 'aac')
    const sourceChannels = audioStream.channels ?? 2
    const channels = outputAudioChannels(audioTarget, sourceChannels)
    const frameRate = probe.result.frameRate ?? video.frameRate
    const transfer = probe.result.transfer
    const hdr = transfer === 'smpte2084' ? 'pq' : transfer === 'arib-std-b67' ? 'hlg' : undefined
    const size = copiesVideo ? { width: video.width, height: video.height } : fullTranscodeSize(video.width, video.height)
    const audioBitrate = audioTarget === 'copy' ? (audioStream.bitrate ?? 1_500_000) : (audioTarget === 'aac' ? 192_000 : 640_000)
    const sourceBitrate = probe.result.bitRate ?? video.bitrate ?? (video.file.size * 8 / durationSeconds)

    const master: MasterPlaylistInput = {
      videoCodecString: copiesVideo
        ? (video.videoCodecString ?? videoStream.codecString ?? (video.videoCodec === 'hevc' ? 'hvc1.2.4.L153.90' : 'avc1.640028'))
        : x264Level(frameRate).codecString,
      supplementalCodecs: copiesVideo ? dolbyVisionSupplement(probe.result.dolbyVision) : undefined,
      videoRange: !copiesVideo || !hdr ? 'SDR' : hdr === 'pq' ? 'PQ' : 'HLG',
      width: size.width,
      height: size.height,
      frameRate,
      audioCodecString: audioTarget === 'copy'
        ? (audioStream.codecString ?? AUDIO_CODEC_STRINGS[audioStream.codec] ?? audioStream.codec)
        : AUDIO_CODEC_STRINGS[audioTarget],
      audioChannels: channels,
      audioLanguage: audioStream.language,
      audioName: [audioStream.title || audioStream.language || 'Audio', audioTarget === 'copy' ? audioStream.codec : audioTarget, `${channels}ch`].join(' · '),
      bandwidth: (copiesVideo ? sourceBitrate * 1.5 : 10_000_000) + audioBitrate,
    }

    const sessionId = randomBytes(24).toString('base64url')
    const session = new HlsSession({
      sessionId,
      userId: user.userId,
      playerId: input.playerId,
      videoId: video.videoId,
      fileName: video.file.absolutePath.split('/').pop(),
      mode: input.mode,
      plan,
      segmentSeconds: TARGET_SEGMENT_SECONDS,
      run: {
        input: absolutePath,
        mode: input.mode,
        video: {
          streamIndex: videoStream.streamIndex,
          codec: video.videoCodec ?? videoStream.codec,
          hdr,
          frameRate,
          preset: input.preset ?? 'veryfast',
        },
        audio: {
          streamIndex: audioStream.streamIndex,
          target: audioTarget,
          channels: sourceChannels,
        },
      },
      master,
      directory: getAppDir('transcode', sessionId),
      aheadSegments: input.aheadSegments ?? DEFAULT_AHEAD_SEGMENTS,
      planning: {
        keyframes: keyframes ? { source: keyframes.source, count: keyframes.times.length, elapsedMs: keyframes.elapsedMs } : null,
        probeMs: probe.elapsedMs,
        planningMs: Date.now() - createdAt,
        video: { codec: video.videoCodec, width: video.width, height: video.height, frameRate, hdr: video.hdrFormat ?? null, dolbyVision: probe.result.dolbyVision ?? null },
        audio: { streamIndex: audioStream.streamIndex, codec: audioStream.codec, channels: sourceChannels, target: audioTarget, outputChannels: channels },
        master,
      },
      createdAt,
    })

    // One session per player: a new start replaces whatever that player was watching
    if (input.playerId) {
      for (const existing of this.sessions.values()) {
        if (existing.init.userId === user.userId && existing.init.playerId === input.playerId) {
          existing.destroy()
          this.sessions.delete(existing.sessionId)
        }
      }
    }

    this.sessions.set(sessionId, session)
    session.start(segmentAt(plan, input.startSeconds ?? 0), 'session started')

    return session
  }

  private reap(): void {
    const now = Date.now()

    for (const session of this.sessions.values()) {
      const idleMs = now - session.lastRequestAt

      if (idleMs > FORGET_AFTER_MS) {
        session.destroy()
        this.sessions.delete(session.sessionId)
      } else if (idleMs > IDLE_PARK_MS && session.holdsResources()) {
        session.park(`no requests for ${Math.round(idleMs / 1000)} s`)
      }
    }
  }
}
