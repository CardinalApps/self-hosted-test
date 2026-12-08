import { buildHevcCodecString } from './readers/mp4-track-reader'

/*
  RFC 6381 codec strings for the browser's canPlayType gate. ffprobe 8 states one itself
  (`mime_codec_string`) for most codecs, and that always wins; what follows covers the codecs it
  leaves out (HEVC, Opus, Dolby Vision) and older ffprobe builds a user points FFPROBE_PATH at.
  Strings are built from the codec configuration record whenever there is one, so they are exact.
*/

export type CodecStringInput = {
  codecName?: string,
  codecTag?: string,
  profile?: string,
  level?: number,
  bitDepth?: number,
  width?: number,
  height?: number,
  frameRate?: number,
  extradata?: Buffer,
  dolbyVision?: { profile: number, level: number, compatibilityId: number },
}

const H264_PROFILES: Record<string, [number, number]> = {
  'Constrained Baseline': [66, 0x40],
  'Baseline': [66, 0],
  'Main': [77, 0],
  'Extended': [88, 0],
  'High': [100, 0],
  'High 10': [110, 0],
  'High 4:2:2': [122, 0],
  'High 4:4:4 Predictive': [244, 0],
}

// profile_idc and the general_profile_compatibility_flags word of the common HEVC profiles
const HEVC_PROFILES: Record<string, [number, number]> = {
  'Main': [1, 0x60000000],
  'Main 10': [2, 0x20000000],
  'Main Still Picture': [3, 0x10000000],
  'Rext': [4, 0x08000000],
}

const AV1_PROFILES: Record<string, number> = {
  'Main': 0,
  'High': 1,
  'Professional': 2,
}

const AAC_OBJECT_TYPES: Record<string, number> = {
  'Main': 1,
  'LC': 2,
  'SSR': 3,
  'LTP': 4,
  'HE-AAC': 5,
  'HE-AACv2': 29,
  'LD': 23,
  'ELD': 39,
  'xHE-AAC': 42,
}

const DTS_PROFILES: Record<string, string> = {
  'DTS-HD MA': 'dtsl',
  'DTS-HD MA + DTS:X': 'dtsx',
  'DTS-HD MA + DTS:X IMAX': 'dtsx',
  'DTS-HD HRA': 'dtsh',
  'DTS Express': 'dtse',
}

const FIXED_AUDIO_STRINGS: Record<string, string> = {
  ac3: 'ac-3',
  eac3: 'ec-3',
  opus: 'opus',
  flac: 'flac',
  vorbis: 'vorbis',
  alac: 'alac',
  mp3: 'mp4a.40.34',
  truehd: 'mlpa',
}

/*
  VP9 levels by their maximum luma sample rate and picture size (VP9 bitstream spec, Annex A).
  ffprobe rarely knows a VP9 level, so it is derived from the picture the way an encoder picks one.
*/
const VP9_LEVELS: [number, number, number][] = [
  [10, 829440, 36864],
  [11, 2764800, 73728],
  [20, 4608000, 122880],
  [21, 9216000, 245760],
  [30, 20736000, 552960],
  [31, 36864000, 983040],
  [40, 83558400, 2228224],
  [41, 160432128, 2228224],
  [50, 311951360, 8912896],
  [51, 588251136, 8912896],
  [52, 1176502272, 8912896],
  [60, 1176502272, 35651584],
  [61, 2353004544, 35651584],
  [62, 4706009088, 35651584],
]

const hex2 = (value: number) => value.toString(16).padStart(2, '0')
const dec2 = (value: number) => String(value).padStart(2, '0')

/**
 * The codec string of a video stream, or undefined when there is nothing exact to say.
 */
export function videoCodecString(input: CodecStringInput): string | undefined {
  const { codecName, codecTag, extradata, dolbyVision } = input

  /*
    Profiles 5 and 10 carry no backward-compatible base layer, so a player that only knows HEVC
    or AV1 would show the wrong colours. Every other profile plays as its base layer.
  */
  if (dolbyVision && dolbyVision.compatibilityId === 0) {
    if (dolbyVision.profile === 5) {
      return `${codecTag === 'dvhe' ? 'dvhe' : 'dvh1'}.05.${dec2(dolbyVision.level)}`
    }

    if (dolbyVision.profile === 10) {
      return `dav1.10.${dec2(dolbyVision.level)}`
    }
  }

  switch (codecName) {
    case 'h264': {
      const format = codecTag === 'avc3' ? 'avc3' : 'avc1'

      if (extradata && extradata[0] === 1 && extradata.length >= 4) {
        return `${format}.${extradata.toString('hex', 1, 4)}`
      }

      const profile = H264_PROFILES[input.profile ?? '']

      return profile && input.level > 0 ? `${format}.${hex2(profile[0])}${hex2(profile[1])}${hex2(input.level)}` : undefined
    }

    case 'hevc': {
      const format = codecTag === 'hev1' ? 'hev1' : 'hvc1'

      if (extradata && extradata[0] === 1 && extradata.length >= 23) {
        return buildHevcCodecString(format, extradata)
      }

      const profile = HEVC_PROFILES[input.profile ?? '']

      if (!profile || !(input.level > 0)) {
        return undefined
      }

      // A configuration record would carry the real constraint flags; B0 is progressive, frame-only
      const compatibility = parseInt(profile[1].toString(2).padStart(32, '0').split('').reverse().join(''), 2)

      return `${format}.${profile[0]}.${compatibility.toString(16)}.L${input.level}.B0`
    }

    case 'av1': {
      if (extradata && (extradata[0] & 0x80) && extradata.length >= 4) {
        const profile = extradata[1] >> 5
        const level = extradata[1] & 0x1f
        const tier = (extradata[2] >> 7) & 1
        const highBitDepth = (extradata[2] >> 6) & 1
        const twelveBit = (extradata[2] >> 5) & 1
        const depth = twelveBit ? 12 : highBitDepth ? 10 : 8

        return `av01.${profile}.${dec2(level)}${tier ? 'H' : 'M'}.${dec2(depth)}`
      }

      const profile = AV1_PROFILES[input.profile ?? '']

      return profile !== undefined && input.level >= 0 && input.bitDepth
        ? `av01.${profile}.${dec2(input.level)}M.${dec2(input.bitDepth)}`
        : undefined
    }

    case 'vp9': {
      const profile = Number((input.profile ?? '').replace(/^Profile /, ''))
      const level = input.level > 0 ? input.level : vp9Level(input.width, input.height, input.frameRate)

      return Number.isInteger(profile) && level && input.bitDepth
        ? `vp09.${dec2(profile)}.${dec2(level)}.${dec2(input.bitDepth)}`
        : undefined
    }

    case 'vp8':
      return 'vp8'

    default:
      return undefined
  }
}

/**
 * The codec string of an audio stream. Codecs no browser decodes (DTS, TrueHD) still get their
 * registered string, so canPlayType answers "no" rather than the question being skipped.
 */
export function audioCodecString(input: CodecStringInput): string | undefined {
  const { codecName, profile } = input

  if (codecName === 'aac') {
    return `mp4a.40.${AAC_OBJECT_TYPES[profile ?? ''] ?? 2}`
  }

  if (codecName === 'dts') {
    return DTS_PROFILES[profile ?? ''] ?? 'dtsc'
  }

  return FIXED_AUDIO_STRINGS[codecName ?? '']
}

// The smallest VP9 level whose limits hold this picture at this frame rate.
function vp9Level(width?: number, height?: number, frameRate?: number): number | undefined {
  if (!width || !height) {
    return undefined
  }

  const pictureSize = width * height
  const sampleRate = pictureSize * (frameRate || 30)

  return VP9_LEVELS.find(([, maxRate, maxSize]) => sampleRate <= maxRate && pictureSize <= maxSize)?.[0]
}

/**
 * Turns the hex dump `ffprobe -show_data` prints back into bytes.
 */
export function parseFfprobeHexdump(dump?: string): Buffer | undefined {
  if (!dump) {
    return undefined
  }

  const hex = dump
    .split('\n')
    .filter((line) => /^[0-9a-f]{8}: /.test(line))
    .map((line) => line.slice(10, 50).replace(/[^0-9a-f]/g, ''))
    .join('')

  return hex.length ? Buffer.from(hex, 'hex') : undefined
}
