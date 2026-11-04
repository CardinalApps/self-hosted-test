import { describe, test, expect } from '@jest/globals'

import { buildFfmpegArgs, COPY_SEEK_NUDGE, FfmpegRun } from './ffmpeg-args'

const run = (overrides: Partial<FfmpegRun> = {}): FfmpegRun => ({
  input: '/movies/film.mkv',
  mode: 'audio',
  startSeconds: 0,
  segmentSeconds: 6,
  video: { streamIndex: 0, codec: 'hevc', hdr: 'pq', frameRate: 23.976, preset: 'veryfast' },
  audio: { streamIndex: 1, target: 'eac3', channels: 6 },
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
    const args = buildFfmpegArgs(run({ mode: 'full', startSeconds: 3600 }))

    expect(args).not.toContain('-noaccurate_seek')
    expect(valueAfter(args, '-ss')).toBe('3600.000')
    expect(valueAfter(args, '-force_key_frames')).toBe('expr:gte(t,n_forced*6)')
    expect(valueAfter(args, '-vf')).toContain('tonemap')
  })

  test('copies the video in hvc1 sample entries and writes video and audio to separate pipes', () => {
    const args = buildFfmpegArgs(run())

    expect(valueAfter(args, '-tag:v')).toBe('hvc1')
    expect(args.filter((arg) => arg.startsWith('pipe:'))).toEqual(['pipe:4', 'pipe:1', 'pipe:3'])
  })

  test('holds the audio moov until the first packets, which AC-3 and E-AC-3 need', () => {
    const args = buildFfmpegArgs(run())
    const audioFlags = args[args.lastIndexOf('-movflags') + 1]

    expect(audioFlags).toContain('delay_moov')
    expect(valueAfter(args, '-c:a')).toBe('eac3')
  })
})
