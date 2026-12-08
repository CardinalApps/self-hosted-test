import { describe, test, expect } from '@jest/globals'

import { buildFfmpegArgs, COPY_SEEK_NUDGE, FfmpegRun, VideoEncode } from './ffmpeg-args'

const ENCODE: VideoEncode = {
  width: 1920,
  height: 1080,
  maxWidth: 1920,
  maxHeight: 1080,
  crf: 21,
  maxrate: 7_616_000,
  bufsize: 7_616_000,
  preset: 'veryfast',
  tonemap: true,
  frameRate: 23.976,
}

const run = (overrides: Partial<FfmpegRun> = {}): FfmpegRun => ({
  input: '/movies/film.mkv',
  startSeconds: 0,
  segmentSeconds: 6,
  video: { streamIndex: 0, codec: 'hevc' },
  audio: { streamIndex: 1, outputs: [{ target: 'eac3', channels: 6, bitrate: 640_000 }, { target: 'aac', channels: 2, bitrate: 192_000 }] },
  ...overrides,
})

const valueAfter = (args: string[], flag: string) => args[args.indexOf(flag) + 1]

describe('buildFfmpegArgs', () => {
  test('starts at the beginning without seeking', () => {
    expect(buildFfmpegArgs(run())).not.toContain('-ss')
  })

  test('seeks a copied video track just past its keyframe, keeping everything from there', () => {
    const args = buildFfmpegArgs(run({ startSeconds: 3596.76 }))

    expect(args).toContain('-noaccurate_seek')
    expect(Number(valueAfter(args, '-ss'))).toBeCloseTo(3596.76 + COPY_SEEK_NUDGE, 4)
    expect(args.indexOf('-ss')).toBeLessThan(args.indexOf('-i'))
  })

  test('seeks an encoded video track exactly, with a keyframe on every grid line after it', () => {
    const args = buildFfmpegArgs(run({ startSeconds: 3600, video: { streamIndex: 0, codec: 'hevc', encode: ENCODE } }))

    expect(args).not.toContain('-noaccurate_seek')
    expect(valueAfter(args, '-ss')).toBe('3600.000')
    expect(valueAfter(args, '-force_key_frames')).toBe('expr:gte(t,n_forced*6)')
    expect(valueAfter(args, '-vf')).toMatch(/^scale=1920:1080,.*tonemap/)
  })

  test('caps an encode at the rung\'s bitrate', () => {
    const args = buildFfmpegArgs(run({ video: { streamIndex: 0, codec: 'hevc', encode: { ...ENCODE, maxrate: 3_616_000, bufsize: 3_616_000 } } }))

    expect(valueAfter(args, '-maxrate')).toBe('3616k')
    expect(valueAfter(args, '-bufsize')).toBe('3616k')
  })

  test('copies the video in hvc1 sample entries and writes each track to its own pipe', () => {
    const args = buildFfmpegArgs(run())

    expect(valueAfter(args, '-tag:v')).toBe('hvc1')
    expect(args.filter((arg) => arg.startsWith('pipe:'))).toEqual(['pipe:3', 'pipe:1', 'pipe:4', 'pipe:5'])
  })

  test('makes both audio renditions from the one track', () => {
    const args = buildFfmpegArgs(run())
    const codecs = args.flatMap((arg, index) => (arg === '-c:a' ? [args[index + 1]] : []))

    expect(codecs).toEqual(['eac3', 'aac'])
    expect(args.filter((arg) => arg === '0:1')).toHaveLength(2)
  })

  test('holds the audio moov until the first packets, which AC-3 and E-AC-3 need', () => {
    const args = buildFfmpegArgs(run())
    const audioFlags = args[args.lastIndexOf('-movflags') + 1]

    expect(audioFlags).toContain('delay_moov')
  })

  test('writes video alone for a file without audio', () => {
    const args = buildFfmpegArgs(run({ audio: undefined }))

    expect(args.filter((arg) => arg.startsWith('pipe:'))).toEqual(['pipe:3', 'pipe:1'])
  })
})
