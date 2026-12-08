import { describe, test, expect } from '@jest/globals'
import * as fs from 'fs'
import * as path from 'path'

import { FfprobeReport, FfprobeSideData, FFPROBE_PROBE_VERSION, normalizeFfprobeReport } from './ffprobe-probe.provider'
import { VideoProbeResult } from '../types'

/*
  The reports in tests/fixtures/video/ffprobe/ are ffprobe's own output for the fixtures next to
  them (generate-ffprobe-fixtures.mjs), so these tests normalize real reports without spawning
  ffprobe. The integration suite runs the real binary against the same files.
*/
const fixtures = path.join(__dirname, '../../../../tests/fixtures/video')

function report(name: string): FfprobeReport {
  return JSON.parse(fs.readFileSync(path.join(fixtures, 'ffprobe', `${name}.json`), 'utf8'))
}

function normalize(name: string, edit?: (report: FfprobeReport) => void): VideoProbeResult {
  const loaded = report(name)
  edit?.(loaded)
  return normalizeFfprobeReport(loaded, null, path.join(fixtures, name))
}

function addSideData(name: string, sideData: FfprobeSideData): VideoProbeResult {
  return normalize(name, (loaded) => {
    loaded.streams[0].side_data_list = [...(loaded.streams[0].side_data_list ?? []), sideData]
  })
}

describe('normalizeFfprobeReport on a Matroska file', () => {
  const result = normalize('tagged.mkv')

  test('reads the container, picture and frame rate', () => {
    expect(result.container).toBe('matroska')
    expect(result.durationSeconds).toBeCloseTo(1.5, 1)
    expect(result.width).toBe(128)
    expect(result.height).toBe(96)
    expect(result.frameRate).toBe(10)
    expect(result.bitDepth).toBe(8)
    expect(result.hdrFormat).toBeUndefined()
    expect(result.rotation).toBe(0)
  })

  test('leaves the attached cover out of the streams', () => {
    expect(result.streams.map((stream) => [stream.index, stream.kind, stream.codec])).toEqual([
      [0, 'video', 'h264'],
      [1, 'audio', 'aac'],
      [2, 'subtitle', 'subrip'],
    ])
  })

  test('gives each playable stream its exact codec string', () => {
    expect(result.streams[0].codecString).toBe('avc1.64000a')
    expect(result.streams[1].codecString).toBe('mp4a.40.2')
    expect(result.streams[2].codecString).toBeUndefined()
  })

  test('carries languages, titles and flags', () => {
    expect(result.streams[1]).toMatchObject({ language: 'eng', title: 'English Stereo', channels: 1, sampleRate: 44100 })
    expect(result.streams[2]).toMatchObject({ language: 'eng', isForced: true, isHearingImpaired: false })
  })

  test('falls back to the format tags when no header result is given', () => {
    expect(result.tags.title).toBe('Fixture Movie')
  })

  test('stamps the provider and its version', () => {
    expect(result.provider).toBe('ffprobe')
    expect(result.providerVersion).toBe(FFPROBE_PROBE_VERSION)
  })
})

describe('normalizeFfprobeReport on several tracks', () => {
  const result = normalize('multi-track.mkv')
  const audio = result.streams.filter((stream) => stream.kind === 'audio')
  const subtitles = result.streams.filter((stream) => stream.kind === 'subtitle')

  test('reads every audio track with its layout', () => {
    expect(audio).toHaveLength(2)
    expect(audio[0]).toMatchObject({ codec: 'aac', codecString: 'mp4a.40.2', language: 'eng', isDefault: true, channels: 2, channelLayout: 'stereo' })
    expect(audio[1]).toMatchObject({ codec: 'ac3', codecString: 'ac-3', language: 'fre', title: 'French 5.1', isDefault: false, channels: 6, sampleRate: 48000 })
    expect(audio[1].channelLayout).toMatch(/^5\.1/)
    expect(audio[1].bitrate).toBe(96000)
  })

  test('reads the forced and hearing-impaired subtitle flags', () => {
    expect(subtitles.map((stream) => [stream.title, stream.isForced, stream.isHearingImpaired])).toEqual([
      ['Forced', true, false],
      ['English SDH', false, true],
    ])
  })

  test('reads Matroska chapters with their ends', () => {
    expect(result.chapters).toEqual([
      { index: 0, startMs: 0, endMs: 400, title: 'Opening' },
      { index: 1, startMs: 400, endMs: 1000, title: 'Finale' },
    ])
  })
})

describe('normalizeFfprobeReport on MP4 and QuickTime files', () => {
  test('drops the chapter text track and reads the chapters', () => {
    const result = normalize('chapters.mp4')

    expect(result.container).toBe('mp4')
    expect(result.streams.map((stream) => stream.kind)).toEqual(['video', 'audio'])
    expect(result.chapters.map((chapter) => [chapter.startMs, chapter.title])).toEqual([[0, 'Opening'], [400, 'Finale']])
  })

  test('reads the frame rate the header readers cannot', () => {
    expect(normalize('chapters.mp4').frameRate).toBe(10)
  })

  test('leaves the covr picture out of the streams', () => {
    expect(normalize('itunes.mp4').streams.map((stream) => stream.kind)).toEqual(['video', 'audio'])
  })

  test('turns the counter-clockwise display matrix into clockwise degrees', () => {
    const result = normalize('rotated.mov')

    expect(result.container).toBe('quicktime')
    expect(result.rotation).toBe(90)
  })

  test('reads a VP9 WebM', () => {
    const result = normalize('tagged.webm')

    expect(result.container).toBe('webm')
    expect(result.streams.map((stream) => stream.codecString)).toEqual(['vp09.00.10.08', 'opus'])
  })

  test('reads an AV1 MP4', () => {
    expect(normalize('av1.mp4').streams[0].codecString).toBe('av01.0.00M.08')
  })
})

describe('normalizeFfprobeReport on the legacy containers', () => {
  test('names an AVI', () => {
    const result = normalize('legacy.avi')

    expect(result.container).toBe('avi')
    expect(result.streams.map((stream) => [stream.kind, stream.codec])).toEqual([['video', 'mpeg4'], ['audio', 'mp3']])
    expect(result.width).toBe(128)
  })

  test('names an MPEG transport stream', () => {
    const result = normalize('legacy.ts')

    expect(result.container).toBe('mpegts')
    expect(result.streams.map((stream) => [stream.kind, stream.codec])).toEqual([['video', 'h264'], ['audio', 'aac']])
  })

  test('names a DVD VOB as an MPEG program stream', () => {
    const result = normalize('legacy.vob')

    expect(result.container).toBe('mpeg')
    expect(result.streams.map((stream) => [stream.kind, stream.codec])).toEqual([['video', 'mpeg2'], ['audio', 'mp2']])
    expect(result.width).toBe(128)
  })

  test.each([
    ['asf', 'asf'],
    ['flv', 'flv'],
    ['mpeg', 'mpeg'],
  ])('names the %s format', (formatName, container) => {
    expect(normalize('legacy.avi', (loaded) => { loaded.format.format_name = formatName }).container).toBe(container)
  })
})

describe('normalizeFfprobeReport on HDR', () => {
  test('names HDR10 from the PQ transfer and reads the bit depth from the pixel format', () => {
    const result = normalize('hdr10.mp4')

    expect(result.hdrFormat).toBe('HDR10')
    expect(result.bitDepth).toBe(10)
  })

  test('builds the HEVC codec string from the hvcC record, keeping the hvc1 sample entry', () => {
    expect(normalize('hdr10.mp4').streams[0].codecString).toBe('hvc1.2.4.L30.90')
  })

  test('names HLG from the ARIB transfer', () => {
    const result = normalize('hlg.mkv')

    expect(result.hdrFormat).toBe('HLG')
    expect(result.bitDepth).toBe(10)
    expect(result.streams[0].codecString).toBe('hvc1.2.4.L30.90')
  })

  test('names Dolby Vision over HDR10, and keeps the base layer string for a compatible profile', () => {
    const result = addSideData('hdr10.mp4', {
      side_data_type: 'DOVI configuration record',
      dv_profile: 8,
      dv_level: 6,
      dv_bl_signal_compatibility_id: 1,
    })

    expect(result.hdrFormat).toBe('Dolby Vision')
    expect(result.streams[0].codecString).toBe('hvc1.2.4.L30.90')
  })

  test('gives profile 5 Dolby Vision, which has no compatible base layer, its own string', () => {
    const result = addSideData('hdr10.mp4', {
      side_data_type: 'DOVI configuration record',
      dv_profile: 5,
      dv_level: 6,
      dv_bl_signal_compatibility_id: 0,
    })

    expect(result.streams[0].codecString).toBe('dvh1.05.06')
  })

  test('names HDR10+ when the container states it', () => {
    const result = addSideData('hdr10.mp4', { side_data_type: 'HDR Dynamic Metadata SMPTE2094-40 (HDR10+)' })

    expect(result.hdrFormat).toBe('HDR10+')
  })

  test('reads the depth of a semi-planar format and prefers a stated depth', () => {
    expect(normalize('hdr10.mp4', (loaded) => { loaded.streams[0].pix_fmt = 'p010le' }).bitDepth).toBe(10)
    expect(normalize('hdr10.mp4', (loaded) => { loaded.streams[0].bits_per_raw_sample = '12' }).bitDepth).toBe(12)
  })
})

describe('normalizeFfprobeReport with a header result', () => {
  test('takes the container, tags and artwork from the header readers', () => {
    const header = {
      container: 'webm',
      tags: { 'movie:IMDB': 'tt1234567' },
      embeddedArtwork: [{ data: Buffer.from('cover'), mime: 'image/jpeg' }],
    } as unknown as VideoProbeResult

    const result = normalizeFfprobeReport(report('tagged.mkv'), header, '/library/Movie.mkv')

    expect(result.container).toBe('webm')
    expect(result.tags).toEqual({ 'movie:IMDB': 'tt1234567' })
    expect(result.embeddedArtwork).toHaveLength(1)
    expect(result.streams[0].codecString).toBe('avc1.64000a')
  })

  test('reads a Matroska stream bitrate from the BPS statistics tag', () => {
    const result = normalize('tagged.mkv', (loaded) => {
      loaded.streams[0].tags = { ...loaded.streams[0].tags, BPS: '8000000' }
    })

    expect(result.streams[0].bitrate).toBe(8000000)
  })
})
