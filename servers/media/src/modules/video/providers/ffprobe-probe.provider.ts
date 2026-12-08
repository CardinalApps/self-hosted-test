import * as path from 'path'
import { spawn } from 'child_process'

import { isFfmpegBinaryAvailable, resolveFfmpegBinary } from '../../../utils/ffmpeg'
import { SupportedVideoFileExtensions } from '../../../utils/media'
import { VideoContainer } from '../video.entity'
import { VideoStreamKind } from '../video-stream.entity'
import {
  ProbeProvider,
  VideoHdrFormat,
  VideoProbeChapter,
  VideoProbeResult,
  VideoProbeStream,
} from '../types'
import { audioCodecString, parseFfprobeHexdump, videoCodecString } from '../codec-strings'
import { HeaderProbeProvider } from './header-probe.provider'

/*
  Bumped whenever the normalized output changes, so the VIDEO_PROBE job re-probes every row an
  older version wrote.
*/
export const FFPROBE_PROBE_VERSION = 1

export const FFPROBE_ARGS = ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', '-show_chapters']

const TIMEOUT_MS = 60000
const MAX_OUTPUT_BYTES = 16 * 1024 * 1024

export type FfprobeSideData = {
  side_data_type?: string,
  rotation?: number,
  dv_profile?: number,
  dv_level?: number,
  dv_bl_signal_compatibility_id?: number,
}

export type FfprobeStream = {
  index: number,
  codec_name?: string,
  codec_type?: string,
  codec_tag_string?: string,
  mime_codec_string?: string,
  profile?: string,
  level?: number,
  width?: number,
  height?: number,
  pix_fmt?: string,
  bits_per_raw_sample?: string,
  color_transfer?: string,
  avg_frame_rate?: string,
  r_frame_rate?: string,
  sample_rate?: string,
  channels?: number,
  channel_layout?: string,
  bit_rate?: string,
  extradata_size?: number,
  extradata?: string,
  disposition?: Record<string, number>,
  tags?: Record<string, string>,
  side_data_list?: FfprobeSideData[],
}

export type FfprobeReport = {
  streams?: FfprobeStream[],
  chapters?: {
    start_time?: string,
    end_time?: string,
    tags?: Record<string, string>,
  }[],
  format?: {
    format_name?: string,
    duration?: string,
    tags?: Record<string, string>,
  },
}

// ffprobe's codec names, folded onto the names the header readers already store
const CODEC_NAMES: Record<string, string> = {
  mpeg2video: 'mpeg2',
  mov_text: 'tx3g',
  hdmv_pgs_subtitle: 'pgs',
  dvd_subtitle: 'vobsub',
}

const KINDS: string[] = ['video', 'audio', 'subtitle']

const SUPPORTED_EXTENSIONS: string[] = Object.values(SupportedVideoFileExtensions)

// ffprobe's format names for the containers only ffprobe reads
const LEGACY_CONTAINERS: [string, VideoContainer][] = [
  ['avi', 'avi'],
  ['mpegts', 'mpegts'],
  ['asf', 'asf'],
  ['flv', 'flv'],
  ['mpeg', 'mpeg'],
]

/**
 * The authoritative probe. ffprobe reads the technical facts: exact codec strings, HDR format,
 * bit depth, frame rate, rotation, chapters, and every track's flags. Tags and embedded artwork
 * still come from the header readers, because their key names (`movie:IMDB`, `©nam`, `tvsh`)
 * are what the cinema interpreters and the stored metadata rows are written against, and
 * ffprobe flattens them differently.
 */
export class FfprobeProbeProvider implements ProbeProvider {
  readonly name = 'ffprobe' as const

  readonly version = FFPROBE_PROBE_VERSION

  constructor(private readonly header = new HeaderProbeProvider()) {}

  supports(extension: string): boolean {
    return SUPPORTED_EXTENSIONS.includes(extension.replace(/^\./, '').toLowerCase())
  }

  isAvailable(): Promise<boolean> {
    return isFfmpegBinaryAvailable('ffprobe')
  }

  async probe(absolutePath: string): Promise<VideoProbeResult> {
    const report = await readReport(absolutePath)
    const primary = primaryVideoStream(report)

    if (primary && primary.extradata_size > 0 && needsExtradata(primary)) {
      primary.extradata = await readExtradata(absolutePath, primary.index)
    }

    let header: VideoProbeResult | null = null

    try {
      header = this.header.supports(path.extname(absolutePath)) ? await this.header.probe(absolutePath) : null
    } catch (error) {
      // A header the in-house readers cannot parse loses its tags, never the probe
    }

    return normalizeFfprobeReport(report, header, absolutePath)
  }
}

/**
 * Turns an ffprobe report into the provider-neutral result. `header` supplies the container,
 * tags and artwork when the header readers could read the file.
 */
export function normalizeFfprobeReport(
  report: FfprobeReport,
  header: VideoProbeResult | null,
  absolutePath: string,
): VideoProbeResult {
  const primary = primaryVideoStream(report)
  const frameRate = primary ? streamFrameRate(primary) : undefined
  const bitDepth = primary ? streamBitDepth(primary) : undefined

  const streams: VideoProbeStream[] = (report.streams ?? [])
    .filter((stream) => KINDS.includes(stream.codec_type) && !stream.disposition?.attached_pic)
    .map((stream) => normalizeStream(stream))

  const chapters: VideoProbeChapter[] = (report.chapters ?? []).map((chapter, index) => ({
    index,
    startMs: Math.round(Number(chapter.start_time) * 1000),
    endMs: chapter.end_time === undefined ? undefined : Math.round(Number(chapter.end_time) * 1000),
    title: chapter.tags?.title,
  }))

  const duration = Number(report.format?.duration)

  return {
    container: header?.container ?? containerOf(report, absolutePath),
    durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : header?.durationSeconds,
    width: primary?.width,
    height: primary?.height,
    rotation: primary ? streamRotation(primary) : 0,
    frameRate,
    bitDepth,
    hdrFormat: primary ? streamHdrFormat(primary) : undefined,
    streams,
    chapters,
    tags: header?.tags ?? { ...(report.format?.tags ?? {}) },
    embeddedArtwork: header?.embeddedArtwork ?? [],
    provider: 'ffprobe',
    providerVersion: FFPROBE_PROBE_VERSION,
  }
}

function normalizeStream(stream: FfprobeStream): VideoProbeStream {
  const kind = stream.codec_type as VideoStreamKind
  const codecName = stream.codec_name ?? 'unknown'
  const language = stream.tags?.language
  const sampleRate = Number(stream.sample_rate)

  return {
    index: stream.index,
    kind,
    codec: CODEC_NAMES[codecName] ?? (codecName.startsWith('pcm_') ? 'pcm' : codecName),
    codecString: streamCodecString(stream),
    language: language && language !== 'und' ? language : undefined,
    title: stream.tags?.title,
    isDefault: !!stream.disposition?.default,
    isForced: !!stream.disposition?.forced,
    isHearingImpaired: !!stream.disposition?.hearing_impaired,
    channels: stream.channels || undefined,
    channelLayout: stream.channel_layout || undefined,
    sampleRate: sampleRate > 0 ? sampleRate : undefined,
    width: stream.width || undefined,
    height: stream.height || undefined,
    bitrate: streamBitrate(stream),
  }
}

function streamCodecString(stream: FfprobeStream): string | undefined {
  const dolbyVision = sideData(stream, 'DOVI configuration record')
  const input = {
    codecName: stream.codec_name,
    codecTag: stream.codec_tag_string,
    profile: stream.profile,
    level: stream.level,
    bitDepth: streamBitDepth(stream),
    width: stream.width,
    height: stream.height,
    frameRate: streamFrameRate(stream),
    extradata: parseFfprobeHexdump(stream.extradata),
    dolbyVision: dolbyVision && {
      profile: dolbyVision.dv_profile,
      level: dolbyVision.dv_level,
      compatibilityId: dolbyVision.dv_bl_signal_compatibility_id ?? 0,
    },
  }

  if (stream.codec_type === 'video') {
    // ffprobe's own string describes the base layer, which is wrong for Dolby Vision without one
    const ownString = dolbyVision && !input.dolbyVision.compatibilityId ? undefined : stream.mime_codec_string

    return ownString || videoCodecString(input)
  }

  if (stream.codec_type === 'audio') {
    return stream.mime_codec_string || audioCodecString(input)
  }

  return undefined
}

/**
 * The main picture: the default video stream, else the first one. Cover art rides in a video
 * stream flagged as an attached picture and never counts.
 */
function primaryVideoStream(report: FfprobeReport): FfprobeStream | undefined {
  const videos = (report.streams ?? []).filter((stream) => stream.codec_type === 'video' && !stream.disposition?.attached_pic)

  return videos.find((stream) => stream.disposition?.default) ?? videos[0]
}

function needsExtradata(stream: FfprobeStream): boolean {
  return !stream.mime_codec_string && ['h264', 'hevc', 'av1'].includes(stream.codec_name)
}

function sideData(stream: FfprobeStream, type: string): FfprobeSideData | undefined {
  return (stream.side_data_list ?? []).find((entry) => entry.side_data_type === type)
}

// Frames per second, from the average rate and else the base rate, to three decimals.
function streamFrameRate(stream: FfprobeStream): number | undefined {
  for (const rate of [stream.avg_frame_rate, stream.r_frame_rate]) {
    const [numerator, denominator] = (rate ?? '').split('/').map(Number)

    if (numerator > 0 && denominator > 0) {
      return Math.round((numerator / denominator) * 1000) / 1000
    }
  }

  return undefined
}

/**
 * Bits per sample of the picture. ffprobe states it for some codecs only, and the pixel format
 * (`yuv420p10le`, `p010le`) always carries it.
 */
function streamBitDepth(stream: FfprobeStream): number | undefined {
  const raw = Number(stream.bits_per_raw_sample)

  if (raw > 0) {
    return raw
  }

  const pixelFormat = stream.pix_fmt ?? ''

  if (!pixelFormat || stream.codec_type !== 'video') {
    return undefined
  }

  const depth = pixelFormat.match(/p(\d{2})(le|be)?$/) ?? pixelFormat.match(/^p(\d{3})(le|be)?$/)

  if (depth) {
    // Semi-planar formats (p010, p216, p410) put the chroma layout first and the depth last
    return Number(depth[1].length === 3 ? depth[1].slice(1) : depth[1])
  }

  return 8
}

/**
 * The HDR format, strongest first. HDR10+ metadata usually lives in the frames, where a stream
 * report never looks, so it is only named when the container states it at stream level.
 */
function streamHdrFormat(stream: FfprobeStream): VideoHdrFormat | undefined {
  if (sideData(stream, 'DOVI configuration record')) {
    return 'Dolby Vision'
  }

  if ((stream.side_data_list ?? []).some((entry) => /SMPTE2094-40|HDR10\+/.test(entry.side_data_type ?? ''))) {
    return 'HDR10+'
  }

  if (stream.color_transfer === 'smpte2084') {
    return 'HDR10'
  }

  if (stream.color_transfer === 'arib-std-b67') {
    return 'HLG'
  }

  return undefined
}

/**
 * Degrees clockwise, like the header readers. ffprobe reports the display matrix
 * counter-clockwise, so a phone video shot in portrait reads -90 there and 90 here.
 */
function streamRotation(stream: FfprobeStream): number {
  const rotation = sideData(stream, 'Display Matrix')?.rotation

  if (typeof rotation !== 'number') {
    return 0
  }

  return ((Math.round(-rotation) % 360) + 360) % 360
}

// Matroska has no per-stream bitrate field, but mkvmerge writes a BPS statistics tag.
function streamBitrate(stream: FfprobeStream): number | undefined {
  const bitrate = Number(stream.bit_rate ?? stream.tags?.BPS ?? stream.tags?.['BPS-eng'])

  return bitrate > 0 ? bitrate : undefined
}

// Only reached when the header readers could not open the file.
function containerOf(report: FfprobeReport, absolutePath: string): VideoContainer {
  const formatName = report.format?.format_name ?? ''

  if (formatName.includes('matroska')) {
    return path.extname(absolutePath).toLowerCase() === '.webm' ? 'webm' : 'matroska'
  }

  const legacy = LEGACY_CONTAINERS.find(([format]) => formatName.split(',').includes(format))

  if (legacy) {
    return legacy[1]
  }

  return report.format?.tags?.major_brand?.trim() === 'qt' ? 'quicktime' : 'mp4'
}

async function readReport(absolutePath: string): Promise<FfprobeReport> {
  return JSON.parse(await runFfprobe([...FFPROBE_ARGS, absolutePath])) as FfprobeReport
}

/*
  The codec configuration record of one stream, asked for separately because -show_data on the
  whole file would also dump every Matroska attachment, fonts included.
*/
export function extradataArgs(absolutePath: string, streamIndex: number): string[] {
  const select = ['-select_streams', String(streamIndex), '-show_entries', 'stream=extradata']

  return ['-v', 'error', '-print_format', 'json', '-show_data', ...select, absolutePath]
}

async function readExtradata(absolutePath: string, streamIndex: number): Promise<string | undefined> {
  try {
    const report = JSON.parse(await runFfprobe(extradataArgs(absolutePath, streamIndex))) as FfprobeReport
    return report.streams?.[0]?.extradata
  } catch (error) {
    // Without the record the codec string falls back to the profile and level
    return undefined
  }
}

function runFfprobe(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(resolveFfmpegBinary('ffprobe'), args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const stdout: Buffer[] = []
    let stdoutBytes = 0
    let stderr = ''

    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error(`ffprobe timed out after ${TIMEOUT_MS / 1000}s`))
    }, TIMEOUT_MS)

    child.stdout.on('data', (chunk: Buffer) => {
      stdoutBytes += chunk.length

      if (stdoutBytes > MAX_OUTPUT_BYTES) {
        child.kill('SIGKILL')
        return
      }

      stdout.push(chunk)
    })

    child.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-2000)
    })

    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })

    child.on('close', (code) => {
      clearTimeout(timer)

      if (stdoutBytes > MAX_OUTPUT_BYTES) {
        return reject(new Error('ffprobe printed more than the report can reasonably be'))
      }

      if (code !== 0) {
        return reject(new Error(`ffprobe exited with code ${code}: ${stderr.trim()}`))
      }

      resolve(Buffer.concat(stdout).toString('utf8'))
    })
  })
}
