import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { getMediaServerRole, hasCapabilities, MediaServerCapability, MediaServerRoleNames } from '@cardinalapps/access-control/dist/cjs'

import { Video } from '../../video/video.entity'
import { CinemaVideoRole } from '../../cinema/enums'
import type { User } from '../../user/user.entity'
import { isFfmpegBinaryAvailable } from '../../../utils/ffmpeg'
import { EmbeddedSubtitleService, TEXT_SUBTITLE_CODECS } from '../../video/subtitles/embedded-subtitles.service'
import { HlsSessionService, planCopy } from '../hls/hls-session.service'
import { KeyframeIndex, readKeyframes } from '../hls/keyframes'
import type { CopyPlan } from '../hls/segment-plan'
import { probeVideo, VideoProbe } from '../hls/probe'
import { decidePlayback, Decision, refuse } from './decide'
import { DeviceProfile, HDR_FORMATS, HdrFormat, PlaybackMethod, ReasonCode } from './device'
import { mediaFactsOf, MediaFacts, SubtitleTrackFacts } from './media-facts'
import { PlaybackRequestDto } from './PlaybackRequest.dto'

export type PlaybackAnswer = {
  method: PlaybackMethod,
  reason: string,
  reasons: ReasonCode[],
  format: string | null,
  // Relative to /api/v1
  path: string | null,
  startSeconds: number,
  durationSeconds: number | null,
  bitrate: number | null,
  session: { id: string, path: string } | null,
  video: {
    action: 'copy' | 'transcode',
    codec: string,
    width: number | null,
    height: number | null,
    hdr: HdrFormat | null,
    bitrate: number | null,
  } | null,
  audio: {
    streamIndex: number,
    action: 'copy' | 'transcode',
    codec: string,
    channels: number | null,
    renditions: { codec: string, channels: number, bitrate: number }[],
  } | null,
  subtitles: {
    streamIndex: number,
    codec: string,
    language: string | null,
    title: string | null,
    isForced: boolean,
    isHearingImpaired: boolean,
    path: string,
  }[],
}

const isHdrFormat = (value: string): value is HdrFormat => (HDR_FORMATS as string[]).includes(value)

// The request's lists as the decision reads them, HDR names it doesn't know dropped
function deviceOf(dto: PlaybackRequestDto['device']): DeviceProfile {
  const video = (entries?: PlaybackRequestDto['device']['video']) => entries?.map((entry) => ({ ...entry, hdr: entry.hdr?.filter(isHdrFormat) }))

  return {
    client: dto.client,
    containers: dto.containers,
    video: video(dto.video) ?? [],
    audio: dto.audio ?? [],
    hls: dto.hls ? { video: video(dto.hls.video), audio: dto.hls.audio, maxSegmentBytes: dto.hls.maxSegmentBytes } : undefined,
  }
}

export function isEpisodeVideo(video: Video): boolean {
  const link = video.cinemaVideo
  return !!link && (!!link.episode || !!link.season || !!link.show) && link.role !== CinemaVideoRole.UNSORTED
}

/**
 * The playback request: the decision, and for anything but direct play the session that serves it.
 */
@Injectable()
export class PlaybackService {
  constructor(
    @InjectRepository(Video)
    private readonly videoRepository: Repository<Video>,
    private readonly sessions: HlsSessionService,
    private readonly embeddedSubtitles: EmbeddedSubtitleService,
  ) {}

  async play(user: User, videoId: string, request: PlaybackRequestDto): Promise<PlaybackAnswer> {
    const video = await this.videoRepository.findOne({
      where: { videoId },
      relations: { file: true, streams: true, cinemaVideo: { movie: true, episode: true, season: true, show: true } },
    })

    if (!video?.file) {
      throw new NotFoundException('Video not found.')
    }

    const isEpisode = isEpisodeVideo(video)
    const capability: MediaServerCapability = isEpisode ? 'TVEpisodes.Play' : 'Movies.Play'
    const capabilities = (user.roles ?? []).flatMap((assignment) => getMediaServerRole(assignment.role as MediaServerRoleNames)?.capabilities ?? [])

    if (!hasCapabilities<MediaServerCapability>([capability], capabilities)) {
      throw new ForbiddenException()
    }

    const audioStreamIndex = request.audioStreamIndex

    if (audioStreamIndex !== undefined && !(video.streams ?? []).some((stream) => stream.kind === 'audio' && stream.streamIndex === audioStreamIndex)) {
      throw new BadRequestException(`The video has no audio track ${audioStreamIndex}.`)
    }

    // The Dolby Vision profile decides whether a client without Dolby Vision can show the file
    let probe: VideoProbe | null = video.hdrFormat === 'Dolby Vision' ? await probeVideo(video.file.absolutePath) : null
    const facts = mediaFactsOf(video, probe?.dolbyVision)
    const startSeconds = Math.max(0, Math.min(request.startSeconds ?? 0, Math.max(0, (facts.durationSeconds ?? Infinity) - 1)))

    const canTranscode = await isFfmpegBinaryAvailable('ffmpeg')
    const device = deviceOf(request.device)
    const decide = () => decidePlayback(facts, { device, maxBitrate: request.maxBitrate, audioStreamIndex, force: request.force }, { canTranscode })
    let decision = decide()
    let copy: { keyframes: KeyframeIndex, plan: CopyPlan } | undefined

    // A client with a segment size limit: plan the copy before settling on it (the Matroska cues take a few ms)
    const maxSegmentBytes = device.hls?.maxSegmentBytes

    if (maxSegmentBytes && (decision.method === 'remux' || decision.method === 'audio') && !request.force) {
      const keyframes = await readKeyframes(video.file.absolutePath)
      const plan = planCopy(keyframes, facts, Number(video.file.size), maxSegmentBytes)
      const maxSeconds = Math.max(...plan.durations)
      // Without positions: the longest segment at the copied video's bitrate, with room for its peaks
      const maxBytes = plan.segmentBytes ? Math.max(...plan.segmentBytes) : maxSeconds * ((decision.video?.bitrate ?? facts.bitrate ?? 0) / 8) * 1.3

      facts.copySegments = { maxBytes, maxSeconds }
      copy = { keyframes, plan }
      decision = decide()
    }

    // The embedded subtitles need FFmpeg too
    const subtitles = canTranscode ? facts.subtitles.filter((subtitle) => TEXT_SUBTITLE_CODECS.includes(subtitle.codec)) : []
    const answer = (final: Decision, sessionId?: string) => this.answer({ video, facts, decision: final, startSeconds, isEpisode, subtitles, sessionId })

    if (request.preview) {
      return answer(decision)
    }

    // Reading them takes as long as reading the file, so it starts before anyone asks
    if (subtitles.length) {
      this.embeddedSubtitles.prepare(video).catch(() => {})
    }

    this.sessions.endPlayerSession(user.userId, request.playerId)

    if (decision.method !== 'remux' && decision.method !== 'audio' && decision.method !== 'full') {
      return answer(decision)
    }

    const refusal = this.sessions.admission(decision.video?.action === 'transcode', decision.bitrate ?? 0)

    if (refusal) {
      decision = refuse(decision, 'transcode.busy', refusal)
      return answer(decision)
    }

    probe = probe ?? await probeVideo(video.file.absolutePath)

    const session = await this.sessions.create({
      userId: user.userId,
      playerId: request.playerId,
      video,
      facts,
      decision,
      probe,
      startSeconds,
      copy: decision.video?.action === 'copy' ? copy : undefined,
    })

    return answer(decision, session.sessionId)
  }

  private answer({ video, facts, decision, startSeconds, isEpisode, subtitles, sessionId }: {
    video: Video,
    facts: MediaFacts,
    decision: Decision,
    startSeconds: number,
    isEpisode: boolean,
    subtitles: SubtitleTrackFacts[],
    sessionId?: string,
  }): PlaybackAnswer {
    const sessionPath = sessionId ? `/transcode/sessions/${sessionId}` : null
    const plan = decision.video
    const audio = decision.audio
    const path = decision.method === 'none'
      ? null
      : decision.method === 'direct'
        ? `/cinema/${isEpisode ? 'episode' : 'movie'}/stream/${video.videoId}`
        : `${sessionPath}/master.m3u8`

    return {
      method: decision.method,
      reason: decision.reason,
      reasons: decision.reasons,
      format: decision.method === 'none' ? null : decision.method === 'direct' ? facts.container : 'hls',
      path,
      startSeconds,
      durationSeconds: facts.durationSeconds ?? null,
      bitrate: decision.method === 'none' ? null : decision.bitrate ?? null,
      session: sessionId && sessionPath ? { id: sessionId, path: sessionPath } : null,
      video: plan
        ? {
          action: plan.action,
          codec: plan.codec,
          width: plan.width ?? null,
          height: plan.height ?? null,
          hdr: plan.action === 'copy' ? plan.hdr ?? null : null,
          bitrate: plan.bitrate ? Math.round(plan.bitrate) : null,
        }
        : null,
      audio: audio
        ? {
          streamIndex: audio.streamIndex,
          action: audio.action,
          codec: audio.codec,
          channels: audio.channels ?? null,
          renditions: audio.outputs.map((output) => ({ codec: output.codec, channels: output.channels, bitrate: Math.round(output.bitrate) })),
        }
        : null,
      subtitles: subtitles.map((subtitle) => ({
        streamIndex: subtitle.streamIndex,
        codec: subtitle.codec,
        language: subtitle.language ?? null,
        title: subtitle.title ?? null,
        isForced: subtitle.isForced,
        isHearingImpaired: subtitle.isHearingImpaired,
        path: `/cinema/subtitles/${video.videoId}/streams/${subtitle.streamIndex}`,
      })),
    }
  }
}
