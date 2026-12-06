import { isChromium } from '../../components/features/VideoPlayer/canPlay'

/*
  What this browser decodes, in the Media Server's own words (its playback request's `device`), so
  the server converts only what it must. Every limit is optional, and an omitted limit is no limit.
*/
export type VideoCapability = {
  codec: string,
  profiles?: string[],
  maxBitDepth?: number,
  hdr?: string[],
}

export type AudioCapability = { codec: string }

export type DeviceProfile = {
  client: string,
  // Containers played as a plain file.
  containers: string[],
  video: VideoCapability[],
  audio: AudioCapability[],
  // What plays inside HLS, which is less than what plays as a file: it goes through Media Source Extensions.
  hls: {
    video: VideoCapability[],
    audio: AudioCapability[],
  },
}

type Ask = (type: string) => boolean

// One codec, and the question that settles it. A 10-bit question, where the codec has one, raises the bit depth.
type VideoQuestion = { codec: string, type: string, profiles?: string[], deep?: { type: string, profile?: string } }

const FILE_VIDEO: VideoQuestion[] = [
  { codec: 'h264', type: 'video/mp4; codecs="avc1.640028"', profiles: ['baseline', 'main', 'high'] },
  { codec: 'hevc', type: 'video/mp4; codecs="hvc1.1.6.L123.B0"', profiles: ['main'], deep: { type: 'video/mp4; codecs="hvc1.2.4.L123.B0"', profile: 'main10' } },
  { codec: 'av1', type: 'video/mp4; codecs="av01.0.08M.08"', deep: { type: 'video/mp4; codecs="av01.0.08M.10"' } },
  { codec: 'vp9', type: 'video/webm; codecs="vp09.00.40.08"', deep: { type: 'video/webm; codecs="vp09.02.40.10"' } },
  { codec: 'vp8', type: 'video/webm; codecs="vp8"' },
]

const FILE_AUDIO: { codec: string, types: string[] }[] = [
  { codec: 'aac', types: ['audio/mp4; codecs="mp4a.40.2"'] },
  { codec: 'mp3', types: ['audio/mpeg'] },
  { codec: 'opus', types: ['audio/webm; codecs="opus"', 'audio/ogg; codecs="opus"'] },
  { codec: 'vorbis', types: ['audio/webm; codecs="vorbis"', 'audio/ogg; codecs="vorbis"'] },
  { codec: 'flac', types: ['audio/flac', 'audio/mp4; codecs="flac"'] },
  { codec: 'ac3', types: ['audio/mp4; codecs="ac-3"'] },
  { codec: 'eac3', types: ['audio/mp4; codecs="ec-3"'] },
  { codec: 'alac', types: ['audio/mp4; codecs="alac"'] },
]

// HLS segments are fragmented MP4, so only what an MP4 carries is asked about.
const HLS_VIDEO = FILE_VIDEO.filter((question) => question.type.startsWith('video/mp4'))

const HLS_AUDIO: { codec: string, types: string[] }[] = [
  { codec: 'aac', types: ['audio/mp4; codecs="mp4a.40.2"'] },
  { codec: 'ac3', types: ['audio/mp4; codecs="ac-3"'] },
  { codec: 'eac3', types: ['audio/mp4; codecs="ec-3"'] },
  { codec: 'opus', types: ['audio/mp4; codecs="opus"'] },
  { codec: 'flac', types: ['audio/mp4; codecs="flac"'] },
]

const CONTAINERS: { container: string, type: string }[] = [
  { container: 'mp4', type: 'video/mp4' },
  { container: 'mov', type: 'video/quicktime' },
  { container: 'webm', type: 'video/webm' },
  { container: 'mkv', type: 'video/x-matroska' },
]

const videoOf = (questions: VideoQuestion[], ask: Ask, hdr: boolean): VideoCapability[] => (
  questions.filter((question) => ask(question.type)).map((question) => {
    const deep = !!question.deep && ask(question.deep.type)
    const profiles = question.profiles && [...question.profiles, ...(deep && question.deep?.profile ? [question.deep.profile] : [])]

    return {
      codec: question.codec,
      ...(profiles && { profiles }),
      maxBitDepth: deep ? 10 : 8,
      // Shown as HDR only on a display that is one; anywhere else the server maps it to SDR.
      ...(deep && hdr && { hdr: ['hdr10', 'hlg'] }),
    }
  })
)

const audioOf = (questions: { codec: string, types: string[] }[], ask: Ask): AudioCapability[] => (
  questions.filter((question) => question.types.some(ask)).map((question) => ({ codec: question.codec }))
)

export type Probes = {
  // A media element's answer for a file: `canPlayType` that isn't ''.
  file: Ask,
  // Media Source Extensions' answer, or the element's where the browser plays HLS itself.
  hls: Ask,
  // The display shows HDR.
  hdr: boolean,
  // Chromium plays Matroska and says it can't.
  matroska: boolean,
}

export const profileFrom = ({ file, hls, hdr, matroska }: Probes): DeviceProfile => ({
  client: 'web',
  containers: CONTAINERS.filter(({ container, type }) => file(type) || (container === 'mkv' && matroska)).map(({ container }) => container),
  video: videoOf(FILE_VIDEO, file, hdr),
  audio: audioOf(FILE_AUDIO, file),
  hls: {
    video: videoOf(HLS_VIDEO, hls, hdr),
    audio: audioOf(HLS_AUDIO, hls),
  },
})

let cached: DeviceProfile | null = null

// This browser's profile. It's asked once: what a browser decodes doesn't change under a page.
export const browserDeviceProfile = (): DeviceProfile => {
  if (cached) {
    return cached
  }

  const element = document.createElement('video')
  const file: Ask = (type) => typeof element.canPlayType === 'function' && element.canPlayType(type) !== ''
  const source = (globalThis as { ManagedMediaSource?: typeof MediaSource }).ManagedMediaSource ?? globalThis.MediaSource

  cached = profileFrom({
    file,
    hls: typeof source?.isTypeSupported === 'function' ? (type) => source.isTypeSupported(type) : file,
    hdr: typeof matchMedia === 'function' && matchMedia('(dynamic-range: high)').matches,
    matroska: isChromium(),
  })

  return cached
}
