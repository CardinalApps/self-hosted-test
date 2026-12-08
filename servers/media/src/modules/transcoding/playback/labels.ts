import type { AudioTrackFacts, VideoFacts } from './media-facts'

// The words a viewer knows for what the decision is doing: "DTS 5.1", "HEVC Main 10 2160p"

const VIDEO_CODECS: Record<string, string> = {
  h264: 'H.264',
  hevc: 'HEVC',
  av1: 'AV1',
  vp9: 'VP9',
  vp8: 'VP8',
  mpeg2: 'MPEG-2',
  mpeg4: 'MPEG-4',
  vc1: 'VC-1',
}

const NOTABLE_PROFILES: Record<string, string> = {
  main10: 'Main 10',
  high10: 'High 10',
  high422: 'High 4:2:2',
  high444: 'High 4:4:4',
  rext: 'RExt',
}

const AUDIO_CODECS: Record<string, string> = {
  aac: 'AAC',
  ac3: 'Dolby Digital',
  eac3: 'Dolby Digital Plus',
  dts: 'DTS',
  truehd: 'Dolby TrueHD',
  mp3: 'MP3',
  mp2: 'MP2',
  flac: 'FLAC',
  opus: 'Opus',
  vorbis: 'Vorbis',
  pcm: 'PCM',
  alac: 'ALAC',
}

const HDR_LABELS: Record<string, string> = {
  hdr10: 'HDR10',
  hdr10plus: 'HDR10+',
  hlg: 'HLG',
  dolbyvision: 'Dolby Vision',
}

const CONTAINER_LABELS: Record<string, string> = {
  mkv: 'MKV',
  webm: 'WebM',
  mp4: 'MP4',
  mov: 'MOV',
}

export const videoCodecLabel = (codec: string): string => VIDEO_CODECS[codec] ?? codec.toUpperCase()

export const audioCodecLabel = (codec: string): string => AUDIO_CODECS[codec] ?? codec.toUpperCase()

export const hdrLabel = (hdr: string): string => HDR_LABELS[hdr] ?? hdr

export const containerLabel = (container: string): string => CONTAINER_LABELS[container] ?? container.toUpperCase()

// Named by the width as much as the height, so a 1920×800 scope film is 1080p too
export function resolutionLabel(width?: number, height?: number): string | undefined {
  if (!width && !height) {
    return undefined
  }

  const w = width ?? 0
  const h = height ?? 0

  if (w >= 3200 || h >= 1800) {
    return '2160p'
  }

  if (w >= 2400 || h >= 1400) {
    return '1440p'
  }

  if (w >= 1800 || h >= 1000) {
    return '1080p'
  }

  if (w >= 1200 || h >= 700) {
    return '720p'
  }

  return `${h}p`
}

export function channelsLabel(channels?: number): string | undefined {
  if (!channels) {
    return undefined
  }

  if (channels === 1) {
    return 'mono'
  }

  if (channels === 2) {
    return 'stereo'
  }

  return `${channels - 1}.1`
}

export function videoLabel(video: VideoFacts): string {
  return [
    videoCodecLabel(video.codec),
    video.profile ? NOTABLE_PROFILES[video.profile] : undefined,
    resolutionLabel(video.width, video.height),
    video.hdr ? hdrLabel(video.hdr) : undefined,
  ].filter(Boolean).join(' ')
}

export function audioLabel(audio: Pick<AudioTrackFacts, 'codec' | 'channels'>): string {
  return [audioCodecLabel(audio.codec), channelsLabel(audio.channels)].filter(Boolean).join(' ')
}

export function megabits(bitsPerSecond: number): string {
  const mbps = bitsPerSecond / 1_000_000
  return `${mbps >= 10 ? Math.round(mbps) : Math.round(mbps * 10) / 10} Mb/s`
}

export const megabytes = (bytes: number): string => `${Math.round(bytes / 1_000_000)} MB`

export function joinAnd(items: string[]): string {
  if (items.length <= 1) {
    return items.join('')
  }

  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}
