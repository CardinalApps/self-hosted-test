import type { Video } from '../../video/video.entity'
import type { VideoStream } from '../../video/video-stream.entity'
import { DirectContainer, HdrFormat } from './device'

/*
  The facts about one file that the playback decision compares with a device profile, read from
  the index. The only thing the index doesn't keep is the Dolby Vision profile, which decides
  whether a player without Dolby Vision can show the file at all; ffprobe supplies it.
*/

export type DolbyVisionFacts = {
  profile: number,
  // dv_bl_signal_compatibility_id: what the base layer is (1 HDR10, 2 SDR, 4 HLG, 6 HDR10 for profile 7)
  compatibility?: number,
}

export type VideoFacts = {
  streamIndex: number,
  codec: string,
  codecString?: string,
  profile?: string,
  level?: number,
  bitDepth?: number,
  width?: number,
  height?: number,
  frameRate?: number,
  hdr?: HdrFormat,
  dolbyVision?: DolbyVisionFacts,
  bitrate?: number,
}

export type AudioTrackFacts = {
  streamIndex: number,
  codec: string,
  codecString?: string,
  channels?: number,
  language?: string,
  title?: string,
  isDefault: boolean,
  bitrate?: number,
}

export type SubtitleTrackFacts = {
  streamIndex: number,
  codec: string,
  language?: string,
  title?: string,
  isForced: boolean,
  isHearingImpaired: boolean,
}

export type MediaFacts = {
  // mkv, webm, mp4 or mov for what the index reads; anything else never direct plays
  container: DirectContainer | string,
  durationSeconds?: number,
  // Average bits per second of the whole file
  bitrate?: number,
  video?: VideoFacts,
  audio: AudioTrackFacts[],
  subtitles: SubtitleTrackFacts[],
  // The segments a copy of the video would come in, once planned (only asked when a client has a limit)
  copySegments?: { maxBytes: number, maxSeconds: number },
}

const CONTAINERS: Record<string, DirectContainer> = {
  matroska: 'mkv',
  webm: 'webm',
  mp4: 'mp4',
  quicktime: 'mov',
}

const H264_PROFILES: Record<number, string> = {
  66: 'baseline',
  77: 'main',
  88: 'extended',
  100: 'high',
  110: 'high10',
  122: 'high422',
  244: 'high444',
}

const HEVC_PROFILES: Record<number, string> = {
  1: 'main',
  2: 'main10',
  3: 'mainstill',
  4: 'rext',
}

const AV1_PROFILES: Record<number, string> = {
  0: 'main',
  1: 'high',
  2: 'professional',
}

const HDR_FORMATS: Record<string, HdrFormat> = {
  'HDR10': 'hdr10',
  'HDR10+': 'hdr10plus',
  'HLG': 'hlg',
  'Dolby Vision': 'dolbyvision',
}

/**
 * The profile and level an RFC 6381 codec string states: avc1.640029 is High 4.1,
 * hvc1.2.4.L153.90 Main 10 5.1, av01.0.13M.10 Main 5.1.
 */
export function parseVideoCodecString(codecString?: string): { profile?: string, level?: number, bitDepth?: number } {
  if (!codecString) {
    return {}
  }

  const [format, ...parts] = codecString.split('.')

  switch (format) {
    case 'avc1':
    case 'avc3': {
      const hex = parts[0] ?? ''

      if (hex.length !== 6) {
        return {}
      }

      const level = parseInt(hex.slice(4, 6), 16)

      return { profile: H264_PROFILES[parseInt(hex.slice(0, 2), 16)], level: level > 0 ? level / 10 : undefined }
    }

    case 'hvc1':
    case 'hev1': {
      // The profile may carry a profile-space letter (A, B or C) in front of the idc
      const profileIdc = Number((parts[0] ?? '').replace(/^[ABC]/, ''))
      const levelIdc = Number((parts[2] ?? '').replace(/^[LH]/, ''))

      return { profile: HEVC_PROFILES[profileIdc], level: levelIdc > 0 ? Math.round(levelIdc / 3) / 10 : undefined }
    }

    case 'av01': {
      const levelIndex = parseInt(parts[1] ?? '', 10)
      const depth = Number(parts[2])

      return {
        profile: AV1_PROFILES[Number(parts[0])],
        level: Number.isFinite(levelIndex) ? 2 + (levelIndex >> 2) + (levelIndex & 3) / 10 : undefined,
        bitDepth: depth > 0 ? depth : undefined,
      }
    }

    case 'vp09': {
      const level = Number(parts[1])
      const depth = Number(parts[2])

      return {
        profile: parts[0] !== undefined ? String(Number(parts[0])) : undefined,
        level: level > 0 ? level / 10 : undefined,
        bitDepth: depth > 0 ? depth : undefined,
      }
    }

    // Dolby Vision without a base layer: 10-bit HEVC (profile 5) or AV1 (profile 10)
    case 'dvh1':
    case 'dvhe':
      return { profile: 'main10', bitDepth: 10 }

    case 'dav1':
      return { profile: 'main', bitDepth: 10 }

    default:
      return {}
  }
}

/**
 * Dolby Vision as the codec string tells it, for when ffprobe can't be asked: the codec strings
 * of profiles 5 and 10 say so, every other profile is written as its base layer's codec.
 */
export function dolbyVisionFromCodecString(codecString?: string): DolbyVisionFacts | undefined {
  const match = /^(dvh1|dvhe|dav1)\.(\d+)/.exec(codecString ?? '')
  return match ? { profile: Number(match[2]), compatibility: 0 } : undefined
}

// A profile the codec string didn't state, from the bit depth, as far as that goes
function profileFromBitDepth(codec: string, bitDepth?: number): string | undefined {
  if (codec === 'hevc') {
    return (bitDepth ?? 8) > 8 ? 'main10' : 'main'
  }

  if (codec === 'h264' && (bitDepth ?? 8) > 8) {
    return 'high10'
  }

  return undefined
}

const byIndex = (a: VideoStream, b: VideoStream) => a.streamIndex - b.streamIndex

/**
 * The facts of an indexed video. `dolbyVision` comes from ffprobe when the caller asked it.
 */
export function mediaFactsOf(video: Video, dolbyVision?: DolbyVisionFacts): MediaFacts {
  const streams = [...(video.streams ?? [])].sort(byIndex)
  const videoStream = streams.find((stream) => stream.kind === 'video')
  const durationSeconds = video.durationSeconds ?? undefined
  const size = Number(video.file?.size)
  // Video.bitrate is often the video stream's alone, so the file's size says it better
  const bitrate = size > 0 && durationSeconds ? (size * 8) / durationSeconds : video.bitrate ?? undefined

  let videoFacts: VideoFacts | undefined

  if (videoStream) {
    const codec = video.videoCodec ?? videoStream.codec
    const codecString = video.videoCodecString ?? videoStream.codecString ?? undefined
    const parsed = parseVideoCodecString(codecString)
    const bitDepth = video.bitDepth ?? parsed.bitDepth
    const hdr = video.hdrFormat ? HDR_FORMATS[video.hdrFormat] : undefined

    videoFacts = {
      streamIndex: videoStream.streamIndex,
      codec,
      codecString,
      profile: parsed.profile ?? profileFromBitDepth(codec, bitDepth),
      level: parsed.level,
      bitDepth,
      width: video.width ?? videoStream.width ?? undefined,
      height: video.height ?? videoStream.height ?? undefined,
      frameRate: video.frameRate ?? undefined,
      hdr,
      dolbyVision: hdr === 'dolbyvision' ? (dolbyVision ?? dolbyVisionFromCodecString(codecString)) : undefined,
      bitrate: videoStream.bitrate ?? undefined,
    }
  }

  return {
    container: CONTAINERS[video.container] ?? video.container,
    durationSeconds,
    bitrate,
    video: videoFacts,
    audio: streams
      .filter((stream) => stream.kind === 'audio')
      .map((stream) => ({
        streamIndex: stream.streamIndex,
        codec: stream.codec,
        codecString: stream.codecString ?? undefined,
        channels: stream.channels ?? undefined,
        language: stream.language ?? undefined,
        title: stream.title ?? undefined,
        isDefault: !!stream.isDefault,
        bitrate: stream.bitrate ?? undefined,
      })),
    subtitles: streams
      .filter((stream) => stream.kind === 'subtitle')
      .map((stream) => ({
        streamIndex: stream.streamIndex,
        codec: stream.codec,
        language: stream.language ?? undefined,
        title: stream.title ?? undefined,
        isForced: !!stream.isForced,
        isHearingImpaired: !!stream.isHearingImpaired,
      })),
  }
}
