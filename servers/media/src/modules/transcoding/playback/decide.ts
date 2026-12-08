import {
  AudioCapability,
  DeviceProfile,
  ForcedMethod,
  HdrFormat,
  PlaybackMethod,
  ReasonCode,
  VideoCapability,
} from './device'
import {
  audioLabel,
  containerLabel,
  joinAnd,
  megabits,
  megabytes,
  resolutionLabel,
  videoLabel,
} from './labels'
import type { AudioTrackFacts, MediaFacts, VideoFacts } from './media-facts'

/*
  How one file plays on one client: direct play, remux, audio-only or full transcode, worked out
  per track in that order (see "The rules" in the transcoding design note). Pure: the caller
  supplies the facts, and turns a decision that needs FFmpeg into a session.
*/

export type DecisionRequest = {
  device: DeviceProfile,
  maxBitrate?: number,
  audioStreamIndex?: number,
  force?: ForcedMethod,
}

export type DecisionEnvironment = {
  // FFmpeg resolves and runs on this server
  canTranscode: boolean,
}

export type RungName = 'original' | '1080p' | '720p' | '480p' | '360p'

export type VideoPlan =
  {
    action: 'copy',
    codec: string,
    width?: number,
    height?: number,
    hdr?: HdrFormat,
    bitrate?: number,
  } |
  {
    action: 'transcode',
    codec: 'h264',
    rung: RungName,
    width?: number,
    height?: number,
    maxWidth: number,
    maxHeight: number,
    crf: number,
    maxrate: number,
    bufsize: number,
    // The source is HDR and the output is SDR
    tonemap: boolean,
    bitrate: number,
  }

export type AudioOutput = {
  target: 'copy' | 'aac' | 'eac3',
  codec: string,
  channels: number,
  bitrate: number,
}

export type AudioPlan = {
  streamIndex: number,
  action: 'copy' | 'transcode',
  codec: string,
  channels?: number,
  // What the HLS stream carries: one rendition when copied, one or two when converted. None for direct play.
  outputs: AudioOutput[],
}

export type Decision = {
  method: PlaybackMethod,
  reasons: ReasonCode[],
  reason: string,
  video?: VideoPlan,
  audio?: AudioPlan,
  // Estimated bits per second the client downloads
  bitrate?: number,
}

const REASON_ORDER: ReasonCode[] = [
  'video.codec',
  'video.profile',
  'video.level',
  'video.bitDepth',
  'video.resolution',
  'video.frameRate',
  'video.hdr',
  'audio.codec',
  'audio.channels',
  'container',
  'bitrate',
  'segment.size',
  'force',
  'transcode.unavailable',
  'transcode.busy',
]

// What can be copied into fragmented MP4 for an HLS player
const COPYABLE_VIDEO = new Set(['h264', 'hevc', 'av1'])
const COPYABLE_AUDIO = new Set(['aac', 'ac3', 'eac3', 'mp3', 'flac', 'opus', 'alac', 'dts', 'truehd'])

export const ORIGINAL_MAXRATE = 10_000_000
export const MIN_VIDEO_BITRATE = 300_000
// A full transcode copies a playable track under a cap only up to this
const CAPPED_COPY_AUDIO_LIMIT = 640_000

// Under a cap, E-AC-3 5.1 at what Roku recommends for streaming it (media.md, "Dolby audio features")
const AUDIO_BITRATES = {
  eac3: { normal: 640_000, reduced: 192_000 },
  aac: { normal: 192_000, reduced: 128_000 },
}

type Rung = { name: RungName, total: number, maxWidth: number, maxHeight: number }

export const RUNGS: Rung[] = [
  { name: '1080p', total: 8_000_000, maxWidth: 1920, maxHeight: 1080 },
  { name: '720p', total: 4_000_000, maxWidth: 1280, maxHeight: 720 },
  { name: '480p', total: 1_500_000, maxWidth: 854, maxHeight: 480 },
  { name: '360p', total: 800_000, maxWidth: 640, maxHeight: 360 },
]

const ORIGINAL = { maxWidth: 1920, maxHeight: 1080, crf: 21 }

const VIDEO_ALIASES: Record<string, string> = { h265: 'hevc', avc: 'h264', mpeg2video: 'mpeg2' }
const AUDIO_ALIASES: Record<string, string> = { 'dca': 'dts', 'ec-3': 'eac3', 'e-ac-3': 'eac3', 'ac-3': 'ac3', 'mlp': 'truehd', 'lpcm': 'pcm' }

const normalizeVideoCodec = (codec: string) => {
  const name = codec.toLowerCase().trim()
  return VIDEO_ALIASES[name] ?? name
}

const normalizeAudioCodec = (codec: string) => {
  const name = codec.toLowerCase().trim()
  return name.startsWith('pcm_') ? 'pcm' : AUDIO_ALIASES[name] ?? name
}

// "Main 10" and "main10" are the same profile; Roku spells them the first way
const normalizeProfile = (profile: string) => profile.toLowerCase().replace(/[\s_-]/g, '')

// Typical bits per second of a track whose container didn't say
function estimatedAudioBitrate(track: AudioTrackFacts): number {
  if (track.bitrate) {
    return track.bitrate
  }

  const channels = track.channels ?? 2
  const multichannel = channels > 2

  switch (track.codec) {
    case 'truehd': return 4_000_000
    case 'dts': return track.codecString === 'dtsc' ? 1_509_000 : 3_000_000
    case 'pcm': return 48_000 * 24 * channels
    case 'flac':
    case 'alac': return 1_000_000
    case 'ac3': return multichannel ? 640_000 : 192_000
    case 'eac3': return multichannel ? 640_000 : 224_000
    default: return multichannel ? 384_000 : 192_000
  }
}

/**
 * Whether the client shows this video's HDR, or its base layer. Dolby Vision profiles 8.1 and 7
 * have an HDR10 base layer, 8.4 an HLG one and 8.2 an SDR one; profiles 5 and 10 have none.
 */
export function hdrPlays(video: Pick<VideoFacts, 'hdr' | 'dolbyVision'>, formats: HdrFormat[]): boolean {
  const has = (format: HdrFormat) => formats.includes(format)
  const hdr10 = has('hdr10') || has('hdr10plus')

  switch (video.hdr) {
    case undefined: return true
    case 'hdr10':
    case 'hdr10plus': return hdr10
    case 'hlg': return has('hlg')
    case 'dolbyvision': {
      if (has('dolbyvision')) {
        return true
      }

      const dv = video.dolbyVision

      // Unknown: almost every Dolby Vision file in the wild is 8.1 or 7, both on an HDR10 base layer
      if (!dv) {
        return hdr10
      }

      if (dv.profile === 5 || dv.profile === 10 || dv.compatibility === 0) {
        return false
      }

      if (dv.compatibility === 2) {
        return true
      }

      return dv.compatibility === 4 ? has('hlg') : hdr10
    }
    default: return false
  }
}

function videoEntryFailure(video: VideoFacts, cap: VideoCapability): ReasonCode | null {
  const profiles = (cap.profiles ?? []).map(normalizeProfile)

  if (profiles.length && video.profile && !profiles.includes(video.profile)) {
    return 'video.profile'
  }

  if (cap.maxLevel && video.level && video.level > cap.maxLevel + 1e-6) {
    return 'video.level'
  }

  if (cap.maxBitDepth && (video.bitDepth ?? 8) > cap.maxBitDepth) {
    return 'video.bitDepth'
  }

  if ((cap.maxWidth && (video.width ?? 0) > cap.maxWidth) || (cap.maxHeight && (video.height ?? 0) > cap.maxHeight)) {
    return 'video.resolution'
  }

  if (cap.maxFrameRate && (video.frameRate ?? 0) > cap.maxFrameRate + 0.01) {
    return 'video.frameRate'
  }

  if (!hdrPlays(video, cap.hdr ?? [])) {
    return 'video.hdr'
  }

  return null
}

/**
 * Null when one of the client's entries for this codec takes the video, otherwise why the first
 * of them doesn't.
 */
export function videoFailure(video: VideoFacts, caps: VideoCapability[]): ReasonCode | null {
  const entries = caps.filter((cap) => normalizeVideoCodec(cap.codec) === video.codec)

  if (!entries.length) {
    return 'video.codec'
  }

  let first: ReasonCode | null = null

  for (const entry of entries) {
    const failure = videoEntryFailure(video, entry)

    if (!failure) {
      return null
    }

    first = first ?? failure
  }

  return first
}

export function audioFailure(track: Pick<AudioTrackFacts, 'codec' | 'channels'>, caps: AudioCapability[]): ReasonCode | null {
  const entries = caps.filter((cap) => normalizeAudioCodec(cap.codec) === normalizeAudioCodec(track.codec))

  if (!entries.length) {
    return 'audio.codec'
  }

  return entries.some((cap) => !cap.maxChannels || (track.channels ?? 2) <= cap.maxChannels) ? null : 'audio.channels'
}

const isExtraTrack = (track: AudioTrackFacts) => /commentary|description|descriptive/i.test(track.title ?? '')

/**
 * The track asked for, or the default one; but when the default doesn't play and another track in
 * its language does (commentary aside), that one, so it plays without converting.
 */
export function pickAudioTrack(tracks: AudioTrackFacts[], caps: AudioCapability[], requested?: number): AudioTrackFacts | undefined {
  if (requested !== undefined) {
    return tracks.find((track) => track.streamIndex === requested)
  }

  const preferred = tracks.find((track) => track.isDefault) ?? tracks[0]

  if (!preferred || !audioFailure(preferred, caps)) {
    return preferred
  }

  const alternative = tracks.find((track) => (
    track !== preferred &&
    track.language === preferred.language &&
    !isExtraTrack(track) &&
    !audioFailure(track, caps)
  ))

  return alternative ?? preferred
}

/**
 * Converted audio: AAC stereo always, and first E-AC-3 with up to 5.1 when the source has more than
 * two channels and the client takes six or more of E-AC-3.
 */
export function convertedAudio(track: AudioTrackFacts, caps: AudioCapability[], reduced: boolean): AudioOutput[] {
  const channels = track.channels ?? 2
  const level = reduced ? 'reduced' : 'normal'
  const takesSurroundEac3 = caps.some((cap) => normalizeAudioCodec(cap.codec) === 'eac3' && (!cap.maxChannels || cap.maxChannels >= 6))
  const outputs: AudioOutput[] = []

  if (channels > 2 && takesSurroundEac3) {
    outputs.push({ target: 'eac3', codec: 'eac3', channels: Math.min(6, channels), bitrate: AUDIO_BITRATES.eac3[level] })
  }

  outputs.push({ target: 'aac', codec: 'aac', channels: Math.min(2, channels), bitrate: AUDIO_BITRATES.aac[level] })

  return outputs
}

const copiedAudio = (track: AudioTrackFacts): AudioOutput[] => [{
  target: 'copy',
  codec: track.codec,
  channels: track.channels ?? 2,
  bitrate: estimatedAudioBitrate(track),
}]

// The rendition a player downloads at most
const audioBudget = (outputs: AudioOutput[]) => Math.max(0, ...outputs.map((output) => output.bitrate))

/**
 * The picture inside a box, aspect kept, never larger than the source, even dimensions.
 */
export function fitWithin(width: number | undefined, height: number | undefined, maxWidth: number, maxHeight: number): { width?: number, height?: number } {
  if (!width || !height) {
    return {}
  }

  const scale = Math.min(1, maxWidth / width, maxHeight / height)
  const even = (value: number) => Math.max(2, Math.round((value * scale) / 2) * 2)

  return { width: even(width), height: even(height) }
}

/**
 * The full transcode's video: the original-quality settings without a cap, otherwise the highest
 * rung whose total fits it, the video getting what the audio leaves.
 */
export function transcodeVideo(video: VideoFacts | undefined, maxBitrate: number | undefined, audioBits: number): Extract<VideoPlan, { action: 'transcode' }> {
  const tonemap = !!video?.hdr && !(video.hdr === 'dolbyvision' && video.dolbyVision?.compatibility === 2)

  if (!maxBitrate) {
    return {
      action: 'transcode',
      codec: 'h264',
      rung: 'original',
      ...fitWithin(video?.width, video?.height, ORIGINAL.maxWidth, ORIGINAL.maxHeight),
      maxWidth: ORIGINAL.maxWidth,
      maxHeight: ORIGINAL.maxHeight,
      crf: ORIGINAL.crf,
      maxrate: ORIGINAL_MAXRATE,
      bufsize: ORIGINAL_MAXRATE * 2,
      tonemap,
      bitrate: ORIGINAL_MAXRATE,
    }
  }

  const rung = RUNGS.find((candidate) => candidate.total <= maxBitrate) ?? RUNGS[RUNGS.length - 1]
  const maxrate = Math.max(MIN_VIDEO_BITRATE, Math.min(rung.total, maxBitrate) - audioBits)

  return {
    action: 'transcode',
    codec: 'h264',
    rung: rung.name,
    ...fitWithin(video?.width, video?.height, rung.maxWidth, rung.maxHeight),
    maxWidth: rung.maxWidth,
    maxHeight: rung.maxHeight,
    crf: ORIGINAL.crf,
    maxrate,
    // One second of buffer keeps a 6 s segment within about 1.2× the cap
    bufsize: maxrate,
    tonemap,
    bitrate: maxrate,
  }
}

const sortReasons = (reasons: ReasonCode[]) => [...new Set(reasons)].sort((a, b) => REASON_ORDER.indexOf(a) - REASON_ORDER.indexOf(b))

export function decidePlayback(facts: MediaFacts, request: DecisionRequest, environment: DecisionEnvironment): Decision {
  const { device, maxBitrate, force } = request
  const video = facts.video
  const hlsVideoCaps = device.hls?.video ?? device.video
  const hlsAudioCaps = device.hls?.audio ?? device.audio
  const track = pickAudioTrack(facts.audio, device.audio, request.audioStreamIndex)

  const sourceAudioBitrate = facts.audio.reduce((sum, candidate) => sum + estimatedAudioBitrate(candidate), 0)
  const copiedVideoBitrate = video?.bitrate ?? (facts.bitrate ? Math.max(facts.bitrate * 0.5, facts.bitrate - sourceAudioBitrate) : undefined)
  const fits = (total: number) => !maxBitrate || total <= maxBitrate
  const withVideo = (audioBits: number) => (copiedVideoBitrate ?? 0) + audioBits

  const reasons: ReasonCode[] = []
  const videoDirect = video ? videoFailure(video, device.video) : null
  const audioDirect = track ? audioFailure(track, device.audio) : null
  const containers = (device.containers ?? []).map((container) => container.toLowerCase())

  if (videoDirect) {
    reasons.push(videoDirect)
  }
  if (audioDirect) {
    reasons.push(audioDirect)
  }
  if (!containers.includes(facts.container)) {
    reasons.push('container')
  }
  if (maxBitrate && facts.bitrate && facts.bitrate > maxBitrate) {
    reasons.push('bitrate')
  }

  const maxSegmentBytes = device.hls?.maxSegmentBytes
  const segmentTooLarge = !!maxSegmentBytes && !!facts.copySegments && facts.copySegments.maxBytes > maxSegmentBytes
  const videoHls: ReasonCode | null = !video
    ? null
    : !COPYABLE_VIDEO.has(video.codec) ? 'video.codec' : videoFailure(video, hlsVideoCaps) ?? (segmentTooLarge ? 'segment.size' : null)
  const audioHls: ReasonCode | null = !track ? null : COPYABLE_AUDIO.has(track.codec) ? audioFailure(track, hlsAudioCaps) : 'audio.codec'

  let method: Exclude<PlaybackMethod, 'none'>
  let audio: AudioPlan | undefined
  let videoPlan: VideoPlan | undefined

  const audioPlan = (action: AudioPlan['action'], outputs: AudioOutput[]): AudioPlan | undefined => track && {
    streamIndex: track.streamIndex,
    action,
    codec: track.codec,
    channels: track.channels,
    outputs,
  }

  const copyVideo = (): VideoPlan | undefined => video && {
    action: 'copy',
    codec: video.codec,
    width: video.width,
    height: video.height,
    hdr: video.hdr,
    bitrate: copiedVideoBitrate,
  }

  const normalConverted = track ? convertedAudio(track, hlsAudioCaps, false) : []
  const reducedConverted = track ? convertedAudio(track, hlsAudioCaps, true) : []
  const remuxAudio = track ? copiedAudio(track) : []

  if (force) {
    method = force
    reasons.splice(0, reasons.length, 'force')
  } else if (!reasons.length) {
    method = 'direct'
  } else if (!videoHls && !audioHls && fits(withVideo(audioBudget(remuxAudio)))) {
    method = 'remux'
  } else if (!videoHls && (fits(withVideo(audioBudget(normalConverted))) || fits(withVideo(audioBudget(reducedConverted))))) {
    method = 'audio'
    if (audioHls) {
      reasons.push(audioHls)
    }
  } else {
    method = 'full'
    if (videoHls) {
      reasons.push(videoHls)
    }
    if (audioHls) {
      reasons.push(audioHls)
    }
  }

  switch (method) {
    case 'direct':
      videoPlan = copyVideo()
      audio = audioPlan('copy', [])
      break

    case 'remux':
      videoPlan = copyVideo()
      audio = audioPlan('copy', remuxAudio)
      break

    case 'audio': {
      const outputs = force || fits(withVideo(audioBudget(normalConverted))) ? normalConverted : reducedConverted
      videoPlan = copyVideo()
      audio = audioPlan('transcode', outputs)
      break
    }

    case 'full': {
      const copyable = !!track && !audioHls
      const copyBits = audioBudget(remuxAudio)
      const uncapped = !maxBitrate || maxBitrate >= ORIGINAL_MAXRATE + (copyable ? copyBits : audioBudget(normalConverted))
      const copyAudio = copyable && (uncapped || copyBits <= CAPPED_COPY_AUDIO_LIMIT)
      const outputs = copyAudio ? remuxAudio : uncapped ? normalConverted : reducedConverted

      videoPlan = transcodeVideo(video, uncapped ? undefined : maxBitrate, audioBudget(outputs))
      audio = audioPlan(copyAudio ? 'copy' : 'transcode', outputs)
      break
    }
  }

  const bitrate = method === 'direct'
    ? facts.bitrate
    : (videoPlan?.bitrate ?? 0) + audioBudget(audio?.outputs ?? [])

  const decision: Decision = {
    method,
    reasons: sortReasons(reasons),
    reason: '',
    video: videoPlan,
    audio,
    bitrate: bitrate ? Math.round(bitrate) : undefined,
  }

  decision.reason = describe(decision, facts, track, maxBitrate, maxSegmentBytes)

  if (method !== 'direct' && !environment.canTranscode) {
    return refuse(decision, 'transcode.unavailable', `${needsSummary(decision, facts, track)}, and this server can't convert video: FFmpeg isn't installed`)
  }

  return decision
}

/**
 * A decision that can't go ahead: what it would have needed stays in `reasons`.
 */
export function refuse(decision: Decision, code: 'transcode.unavailable' | 'transcode.busy', reason: string): Decision {
  return {
    method: 'none',
    reasons: sortReasons([...decision.reasons, code]),
    reason,
    video: decision.video,
    audio: decision.audio,
  }
}

/**
 * "Needs converting (DTS 5.1 audio)": what a decision would convert, for a refusal.
 */
export function needsSummary(decision: Decision, facts: MediaFacts, track?: AudioTrackFacts): string {
  const parts: string[] = []

  if (decision.video?.action === 'transcode' && facts.video) {
    parts.push(`${videoLabel(facts.video)} video`)
  }

  if (decision.audio?.action === 'transcode' && track) {
    parts.push(`${audioLabel(track)} audio`)
  }

  if (!parts.length) {
    parts.push(`the ${containerLabel(facts.container)} container`)
  }

  return `This file needs converting (${joinAnd(parts)})`
}

function describe(decision: Decision, facts: MediaFacts, track: AudioTrackFacts | undefined, maxBitrate?: number, maxSegmentBytes?: number): string {
  const prefix = decision.reasons.includes('force') ? 'Forced: ' : ''
  const audio = decision.audio
  const convertedAudioText = audio?.action === 'transcode' && track
    ? `${audioLabel(track)} audio to ${joinAnd(audio.outputs.map((output) => audioLabel(output)))}`
    : undefined

  switch (decision.method) {
    case 'direct':
      return `${prefix}Direct play`

    case 'remux':
      return `${prefix}Repackaging the ${containerLabel(facts.container)} file for this device, without converting`

    case 'audio':
      return `${prefix}Converting ${convertedAudioText}${decision.reasons.includes('bitrate') && !decision.reasons.includes('audio.codec') ? ' to fit the connection' : ''}`

    case 'full': {
      const plan = decision.video

      if (plan?.action !== 'transcode') {
        return prefix + 'Converting'
      }

      const output = ['H.264', resolutionLabel(plan.width, plan.height), plan.tonemap ? 'SDR' : undefined].filter(Boolean).join(' ')
      const total = plan.bitrate + audioBudget(audio?.outputs ?? [])
      const onlyBitrate = decision.reasons.every((code) => code === 'bitrate' || code.startsWith('audio.') || code === 'container')
      const source = facts.video ? videoLabel(facts.video) : 'the'
      const sameShape = facts.video?.codec === 'h264' && !plan.tonemap && resolutionLabel(plan.width, plan.height) === resolutionLabel(facts.video.width, facts.video.height)
      const videoText = onlyBitrate && decision.reasons.includes('bitrate') && facts.bitrate
        ? `Reducing ${source} video to ${sameShape ? '' : `${output} at `}${megabits(total)} for the connection (the file is ${megabits(facts.bitrate)})`
        : `Converting ${source} video to ${output}${plan.rung !== 'original' && maxBitrate ? ` at ${megabits(total)}` : ''}`

      const segments = decision.reasons.includes('segment.size') && facts.copySegments && maxSegmentBytes
        ? `, as copied it would come in segments of up to ${megabytes(facts.copySegments.maxBytes)}, more than the ${megabytes(maxSegmentBytes)} this device takes`
        : ''

      return `${prefix}${videoText}${segments}${convertedAudioText ? `${segments ? ';' : ','} and ${convertedAudioText}` : ''}`
    }

    default:
      return prefix
  }
}
