import { VideoContainer, VideoProbeProviderName } from './video.entity'
import { VideoStreamKind } from './video-stream.entity'

export type VideoHdrFormat = 'Dolby Vision' | 'HDR10+' | 'HDR10' | 'HLG'

export type VideoProbeStream = {
  index: number,
  kind: VideoStreamKind,
  codec: string,
  codecString?: string,
  language?: string,
  title?: string,
  isDefault: boolean,
  isForced: boolean,
  isHearingImpaired: boolean,
  channels?: number,
  channelLayout?: string,
  sampleRate?: number,
  width?: number,
  height?: number,
  bitrate?: number,
}

export type VideoProbeChapter = {
  index: number,
  startMs: number,
  endMs?: number,
  title?: string,
}

export type VideoProbeArtwork = {
  data: Buffer,
  mime: string,
  name?: string,
}

/**
 * The normalized output of a probe provider. `tags` is flat: one key per container tag,
 * with MKV target levels folded into the key (`movie:IMDB`, `collection:GENRE`) and MP4
 * atoms and Apple keyed metadata kept under their own names (`stik`, `tvsh`,
 * `com.apple.quicktime.creationdate`). Every tag becomes one `embedded` VideoMetadata row.
 */
export type VideoProbeResult = {
  container: VideoContainer,
  durationSeconds?: number,
  width?: number,
  height?: number,
  rotation: number,
  frameRate?: number,
  // Of the primary video stream; only the ffprobe provider reports these two
  bitDepth?: number,
  hdrFormat?: VideoHdrFormat,
  streams: VideoProbeStream[],
  chapters: VideoProbeChapter[],
  tags: Record<string, string | number>,
  embeddedArtwork: VideoProbeArtwork[],
  provider: VideoProbeProviderName,
  providerVersion: number,
}

/**
 * One way of reading a video file. The service asks each provider in order and uses the first
 * one that supports the file and is available on this machine.
 */
export interface ProbeProvider {
  readonly name: VideoProbeProviderName
  readonly version: number
  supports(extension: string): boolean
  isAvailable(): Promise<boolean>
  probe(absolutePath: string): Promise<VideoProbeResult>
}
