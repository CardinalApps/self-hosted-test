import { SegmentPlan } from './segment-plan'

// `video`, and one `audio-<n>` per audio rendition
export type HlsTrack = 'video' | `audio-${number}`

export const audioTrack = (index: number): HlsTrack => `audio-${index}`

export const isHlsTrack = (value: string): value is HlsTrack => value === 'video' || /^audio-\d{1,2}$/.test(value)

export type AudioRenditionInput = {
  track: HlsTrack,
  codecString: string,
  channels: number,
  language?: string,
  name: string,
  isDefault: boolean,
  // Peak bits per second
  bandwidth: number,
}

export type MasterPlaylistInput = {
  videoCodecString: string,
  // A Dolby Vision profile 8 stream is HEVC to any player that doesn't know Dolby Vision
  supplementalCodecs?: string,
  videoRange: 'SDR' | 'PQ' | 'HLG',
  width?: number,
  height?: number,
  frameRate?: number,
  // Peak bits per second of the video alone
  videoBandwidth: number,
  audio: AudioRenditionInput[],
}

const quote = (value: string) => `"${value.replace(/"/g, "'")}"`

/**
 * One variant, and the audio renditions as one group beside it: the audio has its own playlists
 * and segments because Roku plays fMP4 HLS only with audio and video demuxed. Converted audio
 * for Roku is two renditions of the same track, E-AC-3 first and AAC stereo for devices that
 * can't take Dolby; the player chooses between them by its own rules.
 */
export function masterPlaylist(input: MasterPlaylistInput): string {
  const media = input.audio.map((rendition) => [
    'TYPE=AUDIO',
    'GROUP-ID="audio"',
    `NAME=${quote(rendition.name)}`,
    ...(rendition.language ? [`LANGUAGE=${quote(rendition.language)}`] : []),
    `DEFAULT=${rendition.isDefault ? 'YES' : 'NO'}`,
    'AUTOSELECT=YES',
    `CHANNELS="${rendition.channels}"`,
    `URI="${rendition.track}.m3u8"`,
  ].join(','))

  const codecs = [...new Set([input.videoCodecString, ...input.audio.map((rendition) => rendition.codecString)])]
  const audioBandwidth = Math.max(0, ...input.audio.map((rendition) => rendition.bandwidth))

  const variant = [
    `BANDWIDTH=${Math.round(input.videoBandwidth + audioBandwidth)}`,
    `CODECS=${quote(codecs.join(','))}`,
    ...(input.supplementalCodecs ? [`SUPPLEMENTAL-CODECS=${quote(input.supplementalCodecs)}`] : []),
    ...(input.width && input.height ? [`RESOLUTION=${input.width}x${input.height}`] : []),
    ...(input.frameRate ? [`FRAME-RATE=${input.frameRate.toFixed(3)}`] : []),
    `VIDEO-RANGE=${input.videoRange}`,
    ...(input.audio.length ? ['AUDIO="audio"'] : []),
  ]

  return [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    '#EXT-X-INDEPENDENT-SEGMENTS',
    ...media.map((attributes) => `#EXT-X-MEDIA:${attributes}`),
    `#EXT-X-STREAM-INF:${variant.join(',')}`,
    'video.m3u8',
    '',
  ].join('\n')
}

/**
 * A complete VOD playlist, written before most of its segments exist. Every URI is relative, so
 * the playlist works on whatever address the client reached the server through.
 */
export function mediaPlaylist(plan: SegmentPlan, track: HlsTrack): string {
  const lines = [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    `#EXT-X-TARGETDURATION:${plan.targetDuration}`,
    '#EXT-X-MEDIA-SEQUENCE:0',
    '#EXT-X-PLAYLIST-TYPE:VOD',
    '#EXT-X-INDEPENDENT-SEGMENTS',
    `#EXT-X-MAP:URI="${track}/init.mp4"`,
  ]

  plan.durations.forEach((duration, index) => {
    lines.push(`#EXTINF:${duration.toFixed(3)},`, `${track}/${index}.m4s`)
  })

  lines.push('#EXT-X-ENDLIST', '')

  return lines.join('\n')
}
