import * as path from 'path'

import { readEmbeddedMusicMetadata } from '../../../utils/file'
import { SupportedVideoFileExtensions } from '../../../utils/media'
import { VideoStreamKind } from '../video-stream.entity'
import { ProbeProvider, VideoProbeArtwork, VideoProbeResult, VideoProbeStream } from '../types'

import { ByteSource } from '../readers/byte-source'
import { MkvHeader, MkvTrack, readMkvHeader } from '../readers/mkv-header-reader'
import { Mp4Header, Mp4Track, readMp4Header } from '../readers/mp4-track-reader'

/*
  The iTunes atoms worth keeping. Everything else in an ilst is encoder chatter
  or vendor ids that no interpreter reads.
*/
const ITUNES_ATOMS = [
  '©nam',
  '©day',
  '©gen',
  '©cmt',
  '©wrt',
  '©too',
  '©xyz',
  'desc',
  'ldes',
  'stik',
  'hdvd',
  'tvsh',
  'tvsn',
  'tves',
  'tven',
  'tvnn',
  'rtng',
  'cnID',
]

const MKV_CODECS: [RegExp, string][] = [
  [/^V_MPEG4\/ISO\/AVC$/, 'h264'],
  [/^V_MPEGH\/ISO\/HEVC$/, 'hevc'],
  [/^V_AV1$/, 'av1'],
  [/^V_VP9$/, 'vp9'],
  [/^V_VP8$/, 'vp8'],
  [/^V_MPEG4\/ISO\/ASP$/, 'mpeg4'],
  [/^V_MPEG[12]$/, 'mpeg2'],
  [/^A_AAC/, 'aac'],
  [/^A_AC3$/, 'ac3'],
  [/^A_EAC3$/, 'eac3'],
  [/^A_DTS/, 'dts'],
  [/^A_TRUEHD$/, 'truehd'],
  [/^A_OPUS$/, 'opus'],
  [/^A_FLAC$/, 'flac'],
  [/^A_VORBIS$/, 'vorbis'],
  [/^A_MPEG\/L3$/, 'mp3'],
  [/^A_PCM/, 'pcm'],
  [/^S_TEXT\/UTF8$/, 'subrip'],
  [/^S_TEXT\/ASS$/, 'ass'],
  [/^S_TEXT\/SSA$/, 'ssa'],
  [/^S_TEXT\/WEBVTT$/, 'webvtt'],
  [/^S_HDMV\/PGS$/, 'pgs'],
  [/^S_VOBSUB$/, 'vobsub'],
]

const SUPPORTED_EXTENSIONS: string[] = Object.values(SupportedVideoFileExtensions)

/**
 * The phase-1 probe: two in-house container readers plus `music-metadata` for
 * MP4 tags only. It never reads past a container's header, so indexing a 40 GB
 * remux on a network share costs a few hundred kilobytes of reads.
 */
export class HeaderProbeProvider implements ProbeProvider {
  readonly name = 'header' as const

  // Bumped when the output shape changes, so a re-probe job can find stale rows
  readonly version = 1

  supports(extension: string): boolean {
    return SUPPORTED_EXTENSIONS.includes(extension.replace(/^\./, '').toLowerCase())
  }

  async isAvailable(): Promise<boolean> {
    return true
  }

  async probe(absolutePath: string): Promise<VideoProbeResult> {
    const source = await ByteSource.open(absolutePath)

    try {
      const signature = await source.slice(0, 12)

      if (signature.length >= 4 && signature.toString('hex', 0, 4) === '1a45dfa3') {
        return this.fromMatroska(await readMkvHeader(source))
      }

      if (signature.length >= 8 && signature.toString('latin1', 4, 8) === 'ftyp') {
        return this.fromIsoBmff(await readMp4Header(source), absolutePath)
      }

      throw new Error(`Unrecognized video container: ${path.basename(absolutePath)}`)
    } finally {
      await source.close()
    }
  }

  // Normalizes a Matroska or WebM header.
  private fromMatroska(header: MkvHeader): VideoProbeResult {
    const streams = header.tracks
      .filter((track) => track.type !== 'other')
      .map((track, index) => this.matroskaStream(track, index))

    const video = streams.find((stream) => stream.kind === 'video')
    const videoTrack = header.tracks.find((track) => track.type === 'video')
    const tags: Record<string, string | number> = {}

    if (header.title) {
      tags.title = header.title
    }

    if (header.dateUtc) {
      tags.date = header.dateUtc.toISOString()
    }

    if (header.muxingApp) {
      tags.muxingApp = header.muxingApp
    }

    if (header.writingApp) {
      tags.writingApp = header.writingApp
    }

    for (const tag of header.tags) {
      tags[`${tag.level}:${tag.name}`] = tag.value
    }

    const artwork: VideoProbeArtwork[] = header.attachments.map((attachment) => ({
      data: attachment.data,
      mime: attachment.mime,
      name: attachment.name,
    }))

    return {
      container: header.docType === 'webm' ? 'webm' : 'matroska',
      durationSeconds: header.durationSeconds,
      width: video?.width,
      height: video?.height,
      rotation: 0,
      frameRate: frameRateFromDefaultDuration(videoTrack?.defaultDurationNanos),
      streams,
      chapters: header.chapters.map((chapter, index) => ({ index, ...chapter })),
      tags,
      embeddedArtwork: artwork,
      provider: this.name,
      providerVersion: this.version,
    }
  }

  private matroskaStream(track: MkvTrack, index: number): VideoProbeStream {
    const codecId = track.codecId ?? ''
    const match = MKV_CODECS.find(([pattern]) => pattern.test(codecId))

    return {
      index,
      kind: track.type as VideoStreamKind,
      codec: match ? match[1] : codecId.toLowerCase(),
      language: track.language === 'und' ? undefined : track.language,
      title: track.name,
      isDefault: track.isDefault,
      isForced: track.isForced,
      isHearingImpaired: track.isHearingImpaired,
      channels: track.channels,
      sampleRate: track.sampleRate === undefined ? undefined : Math.round(track.sampleRate),
      width: track.pixelWidth,
      height: track.pixelHeight,
    }
  }

  // Normalizes an MP4, M4V or MOV header and folds in the iTunes tags.
  private async fromIsoBmff(header: Mp4Header, absolutePath: string): Promise<VideoProbeResult> {
    const playable = header.tracks.filter((track) => track.kind !== 'other')
    const firstAudioId = playable.find((track) => track.kind === 'audio')?.id
    const streams = playable.map((track, index) => this.isoBmffStream(track, index, track.id === firstAudioId))

    const video = playable.find((track) => track.kind === 'video')
    const tags: Record<string, string | number> = { ...header.keyedMetadata }
    const { itunesTags, artwork } = await this.readItunesTags(absolutePath)

    Object.assign(tags, itunesTags)

    if (header.creationTime && header.creationTime.getTime() > 0) {
      tags.creationTime = header.creationTime.toISOString()
    }

    return {
      container: header.majorBrand === 'qt  ' ? 'quicktime' : 'mp4',
      durationSeconds: header.durationSeconds ?? video?.durationSeconds,
      width: video?.width,
      height: video?.height,
      rotation: video?.rotation ?? 0,
      streams,
      chapters: header.chapters.map((chapter, index) => ({ index, ...chapter })),
      tags,
      embeddedArtwork: artwork,
      provider: this.name,
      providerVersion: this.version,
    }
  }

  private isoBmffStream(track: Mp4Track, index: number, isDefaultAudio: boolean): VideoProbeStream {
    return {
      index,
      kind: track.kind as VideoStreamKind,
      codec: track.codec ?? 'unknown',
      codecString: track.codecString,
      language: track.language,
      title: track.name,
      isDefault: track.kind === 'audio' ? isDefaultAudio : track.isEnabled,
      isForced: false,
      isHearingImpaired: false,
      channels: track.channels,
      sampleRate: track.sampleRate === undefined ? undefined : Math.round(track.sampleRate),
      width: track.width,
      height: track.height,
    }
  }

  /**
   * MP4 tags come from `music-metadata`, which reads the ilst out of the header
   * and never touches mdat. A failure here is not fatal: the track reader has
   * already produced everything playback depends on.
   */
  private async readItunesTags(absolutePath: string): Promise<{
    itunesTags: Record<string, string | number>,
    artwork: VideoProbeArtwork[],
  }> {
    const itunesTags: Record<string, string | number> = {}
    const artwork: VideoProbeArtwork[] = []

    try {
      const metadata = await readEmbeddedMusicMetadata(absolutePath)

      for (const tag of metadata?.native?.iTunes ?? []) {
        const atom = tag.id.split(':').pop()

        if (atom === 'iTunMOVI' && typeof tag.value === 'string') {
          Object.assign(itunesTags, parsePlist(tag.value))
          continue
        }

        if (!ITUNES_ATOMS.includes(atom)) {
          continue
        }

        if (typeof tag.value === 'string' || typeof tag.value === 'number') {
          itunesTags[atom] = tag.value
        }
      }

      for (const picture of metadata?.common?.picture ?? []) {
        artwork.push({ data: picture.data, mime: picture.format, name: picture.name })
      }
    } catch (error) {
      // A file with no readable tags still probes; the readers own the playback facts
    }

    return { itunesTags, artwork }
  }
}

/**
 * Frames per second from Matroska's nanoseconds-per-frame. It is the only frame
 * rate a Matroska header states; MP4 would need the whole stts table.
 */
function frameRateFromDefaultDuration(nanos: number | undefined): number | undefined {
  if (!nanos) {
    return undefined
  }

  return Math.round((1e9 / nanos) * 1000) / 1000
}

/**
 * Pulls the flat string values out of an `iTunMOVI` XML plist (studio, rating,
 * and the name lists under cast, directors, producers and screenwriters).
 */
export function parsePlist(xml: string): Record<string, string> {
  const result: Record<string, string> = {}
  const entry = /<key>([^<]+)<\/key>\s*(<string>([^<]*)<\/string>|<array>([\s\S]*?)<\/array>)/g

  let match: RegExpExecArray | null

  while ((match = entry.exec(xml)) !== null) {
    const [, key, , value, array] = match

    if (value !== undefined) {
      result[`iTunMOVI.${key}`] = value
      continue
    }

    const names = [...array.matchAll(/<string>([^<]*)<\/string>/g)].map((name) => name[1])

    if (names.length) {
      result[`iTunMOVI.${key}`] = names.join('; ')
    }
  }

  return result
}
