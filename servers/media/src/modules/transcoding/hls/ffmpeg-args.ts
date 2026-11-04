/*
  The FFmpeg command for one run of a session. A run writes one fragmented MP4 stream per track:
  video on stdout and each audio rendition on its own pipe from fd 4, because Roku's HLS player
  does not take audio and video muxed into one fMP4 (CMAF) stream. Progress goes to fd 3 and
  warnings to stderr.

  Timestamps are the source's own (`-copyts`) plus a fixed offset, so a run started at any
  segment produces exactly the fragments an earlier run would have, and the timeline never needs
  a discontinuity. The offset keeps the AAC encoder's priming samples (and a copied B-frame
  stream's first decode times) above zero, which an unsigned tfdt cannot go below.
*/

export type AudioTarget = 'copy' | 'aac' | 'eac3'

export type X264Preset = 'ultrafast' | 'superfast' | 'veryfast' | 'faster' | 'fast' | 'medium'

export const MEDIA_TIME_OFFSET = 10

export const PROGRESS_FD = 3
export const FIRST_AUDIO_FD = 4

/*
  FFmpeg moves an input seek 3/23 s earlier whenever a stream has B-frames, so seeking a copied
  video track straight to a keyframe lands on the keyframe before it. Aiming this far past the
  keyframe undoes that; the segment plan never puts a boundary on a keyframe with another one
  this close behind it.
*/
export const COPY_SEEK_NUDGE = 0.1315

export type VideoEncode = {
  // The output picture, even dimensions; the source's aspect ratio when unknown
  width?: number,
  height?: number,
  maxWidth: number,
  maxHeight: number,
  crf: number,
  maxrate: number,
  bufsize: number,
  preset: X264Preset,
  tonemap: boolean,
  frameRate?: number,
}

export type AudioOutputRun = {
  target: AudioTarget,
  channels: number,
  bitrate: number,
}

export type FfmpegRun = {
  input: string,
  // Where this run starts in the timeline: a segment boundary, and a keyframe when video is copied
  startSeconds: number,
  segmentSeconds: number,
  video: {
    streamIndex: number,
    codec: string,
    // Absent: copied
    encode?: VideoEncode,
  },
  audio?: {
    streamIndex: number,
    outputs: AudioOutputRun[],
  },
}

const TONEMAP_TO_SDR = [
  'zscale=t=linear:npl=100',
  'format=gbrpf32le',
  'zscale=p=bt709',
  'tonemap=tonemap=hable:desat=0',
  'zscale=t=bt709:m=bt709:r=tv',
].join(',')

// High profile at the level the frame rate needs: 4.1 up to 1080p30, 4.2 beyond
export function x264Level(frameRate?: number): { level: string, codecString: string } {
  return (frameRate ?? 30) > 31 ? { level: '4.2', codecString: 'avc1.64002a' } : { level: '4.1', codecString: 'avc1.640029' }
}

// Flag and value pairs, one pair per line, flattened into an argument list
const pairs = (...entries: (string | string[])[]): string[] => entries.flat()

const kbps = (bitsPerSecond: number) => `${Math.round(bitsPerSecond / 1000)}k`

function videoArgs(run: FfmpegRun): string[] {
  const { video } = run
  const encode = video.encode

  if (!encode) {
    const tag = video.codec === 'hevc' ? ['-tag:v', 'hvc1'] : video.codec === 'h264' ? ['-tag:v', 'avc1'] : []
    return ['-c:v', 'copy', ...tag]
  }

  const scale = encode.width && encode.height
    ? `scale=${encode.width}:${encode.height}`
    : `scale=w='min(${encode.maxWidth},iw)':h='min(${encode.maxHeight},ih)':force_original_aspect_ratio=decrease:force_divisible_by=2`
  const filters = [scale, ...(encode.tonemap ? [TONEMAP_TO_SDR] : []), 'format=yuv420p']

  return pairs(
    ['-vf', filters.join(',')],
    ['-c:v', 'libx264'],
    ['-preset', encode.preset],
    ['-crf', String(encode.crf)],
    ['-maxrate', kbps(encode.maxrate)],
    ['-bufsize', kbps(encode.bufsize)],
    ['-profile:v', 'high'],
    ['-level:v', x264Level(encode.frameRate).level],
    // A keyframe on every grid line. `t` counts from this run's first frame, itself on a grid line
    ['-force_key_frames', `expr:gte(t,n_forced*${run.segmentSeconds})`],
    ['-sc_threshold', '0'],
  )
}

function audioArgs(output: AudioOutputRun): string[] {
  switch (output.target) {
    case 'copy': return ['-c:a', 'copy']
    case 'aac': return ['-c:a', 'aac', '-ac', String(output.channels), '-b:a', kbps(output.bitrate)]
    case 'eac3': return ['-c:a', 'eac3', '-ac', String(output.channels), '-b:a', kbps(output.bitrate)]
  }
}

const FRAGMENTED_OUTPUT = pairs(
  // TrueHD and DTS in MP4, and the Dolby Vision configuration box, are all behind -strict
  ['-strict', '-2'],
  ['-avoid_negative_ts', 'disabled'],
  ['-output_ts_offset', String(MEDIA_TIME_OFFSET)],
  // The timeline is the source's own; an edit list would shift it again
  ['-use_editlist', '0'],
  ['-max_muxing_queue_size', '4096'],
  ['-f', 'mp4'],
)

export function buildFfmpegArgs(run: FfmpegRun): string[] {
  const seek = run.startSeconds <= 0 ? [] : run.video.encode
    ? ['-ss', run.startSeconds.toFixed(3)]
    // Lands on the keyframe at startSeconds, and keeps the audio from there too (see COPY_SEEK_NUDGE)
    : ['-noaccurate_seek', '-ss', (run.startSeconds + COPY_SEEK_NUDGE).toFixed(4)]

  const audio = run.audio
  const audioOutputs = !audio ? [] : audio.outputs.flatMap((output, index) => pairs(
    ['-map', `0:${audio.streamIndex}`],
    ['-map_chapters', '-1'],
    audioArgs(output),
    FRAGMENTED_OUTPUT,
    ['-frag_duration', '100000'],
    // AC-3 and E-AC-3 sample entries are filled in from the first packets, so the moov waits for them
    ['-movflags', '+empty_moov+delay_moov+default_base_moof+frag_discont'],
    `pipe:${FIRST_AUDIO_FD + index}`,
  ))

  return pairs(
    '-hide_banner',
    '-nostdin',
    ['-loglevel', 'warning'],
    ['-progress', `pipe:${PROGRESS_FD}`],
    seek,
    '-copyts',
    ['-i', run.input],

    ['-map', `0:${run.video.streamIndex}`],
    ['-map_chapters', '-1'],
    videoArgs(run),
    FRAGMENTED_OUTPUT,
    ['-movflags', '+frag_keyframe+empty_moov+default_base_moof+frag_discont'],
    'pipe:1',

    audioOutputs,
  )
}

// For showing the command, not for running it
export function quoteCommand(binary: string, args: string[]): string {
  return [binary, ...args].map((arg) => (/^[\w@%+=:,./-]+$/.test(arg) ? arg : `'${arg.replace(/'/g, `'\\''`)}'`)).join(' ')
}
