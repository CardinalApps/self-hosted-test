/*
  What a client says it can play, as it sends it in a playback request. The vocabulary is the
  index's own (codec names as VideoStream.codec stores them), so the decision compares like with
  like. Every limit is optional, and an omitted limit is no limit.
*/

export type HdrFormat = 'hdr10' | 'hdr10plus' | 'hlg' | 'dolbyvision'

export const HDR_FORMATS: HdrFormat[] = ['hdr10', 'hdr10plus', 'hlg', 'dolbyvision']

export type DirectContainer = 'mkv' | 'webm' | 'mp4' | 'mov'

export const DIRECT_CONTAINERS: DirectContainer[] = ['mkv', 'webm', 'mp4', 'mov']

export type VideoCapability = {
  codec: string,
  profiles?: string[],
  maxLevel?: number,
  maxBitDepth?: number,
  maxWidth?: number,
  maxHeight?: number,
  maxFrameRate?: number,
  hdr?: HdrFormat[],
}

export type AudioCapability = {
  codec: string,
  maxChannels?: number,
  // Passed through to a receiver rather than decoded; either way the track plays
  passthrough?: boolean,
}

export type DeviceProfile = {
  client?: string,
  containers?: string[],
  video: VideoCapability[],
  audio: AudioCapability[],
  // What plays inside HLS when that is less than what plays progressively (hls.js and MSE)
  hls?: {
    video?: VideoCapability[],
    audio?: AudioCapability[],
    // The largest media segment the player buffers; a Roku Video node needs two to fit in about 45 MiB
    maxSegmentBytes?: number,
  },
}

export type PlaybackMethod = 'direct' | 'remux' | 'audio' | 'full' | 'none'

export type ForcedMethod = Exclude<PlaybackMethod, 'none'>

export type ReasonCode =
  'video.codec' |
  'video.profile' |
  'video.level' |
  'video.bitDepth' |
  'video.resolution' |
  'video.frameRate' |
  'video.hdr' |
  'audio.codec' |
  'audio.channels' |
  'container' |
  'bitrate' |
  'segment.size' |
  'force' |
  'transcode.unavailable' |
  'transcode.busy'
