import { SegmentPlan } from './segment-plan'

export type HlsTrack = 'video' | 'audio'

export type MasterPlaylistInput = {
  videoCodecString: string,
  // A Dolby Vision profile 8 stream is HEVC to any player that doesn't know Dolby Vision
  supplementalCodecs?: string,
  videoRange: 'SDR' | 'PQ' | 'HLG',
  width?: number,
  height?: number,
  frameRate?: number,
  audioCodecString: string,
  audioChannels: number,
  audioLanguage?: string,
  audioName: string,
  // Peak bits per second of video and audio together
  bandwidth: number,
}

const quote = (value: string) => `"${value.replace(/"/g, "'")}"`

/**
 * One variant and one audio rendition. The audio has its own playlist and segments because Roku
 * plays fMP4 HLS only with audio and video demuxed.
 */
export function masterPlaylist(input: MasterPlaylistInput): string {
  const media = [
    'TYPE=AUDIO',
    'GROUP-ID="audio"',
    `NAME=${quote(input.audioName)}`,
    ...(input.audioLanguage ? [`LANGUAGE=${quote(input.audioLanguage)}`] : []),
    'DEFAULT=YES',
    'AUTOSELECT=YES',
    `CHANNELS="${input.audioChannels}"`,
    'URI="audio.m3u8"',
  ]

  const variant = [
    `BANDWIDTH=${Math.round(input.bandwidth)}`,
    `CODECS=${quote(`${input.videoCodecString},${input.audioCodecString}`)}`,
    ...(input.supplementalCodecs ? [`SUPPLEMENTAL-CODECS=${quote(input.supplementalCodecs)}`] : []),
    ...(input.width && input.height ? [`RESOLUTION=${input.width}x${input.height}`] : []),
    ...(input.frameRate ? [`FRAME-RATE=${input.frameRate.toFixed(3)}`] : []),
    `VIDEO-RANGE=${input.videoRange}`,
    'AUDIO="audio"',
  ]

  return [
    '#EXTM3U',
    '#EXT-X-VERSION:7',
    '#EXT-X-INDEPENDENT-SEGMENTS',
    `#EXT-X-MEDIA:${media.join(',')}`,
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
