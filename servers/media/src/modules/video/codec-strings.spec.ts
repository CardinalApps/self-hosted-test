import { describe, test, expect } from '@jest/globals'
import * as fs from 'fs'
import * as path from 'path'

import { audioCodecString, parseFfprobeHexdump, videoCodecString } from './codec-strings'

const captures = path.join(__dirname, '../../../tests/fixtures/video/ffprobe')

function primaryStream(name: string) {
  const report = JSON.parse(fs.readFileSync(path.join(captures, `${name}.json`), 'utf8'))
  return report.streams[0]
}

describe('parseFfprobeHexdump', () => {
  test('reads the bytes back out of a -show_data dump, ignoring the ASCII column', () => {
    const dump = '\n00000000: 8100 0c00 0a0b 0200 0005 19bf df00 be00  ................\n00000010: 10                                       .\n'

    expect(parseFfprobeHexdump(dump).toString('hex')).toBe('81000c000a0b0200000519bfdf00be0010')
  })

  test('returns nothing for no dump', () => {
    expect(parseFfprobeHexdump(undefined)).toBeUndefined()
    expect(parseFfprobeHexdump('')).toBeUndefined()
  })
})

/*
  ffprobe 8 states its own string for these, so an older ffprobe's fallback path is checked by
  building the same string from the configuration record and comparing.
*/
describe('videoCodecString agrees with ffprobe', () => {
  test.each([
    ['tagged.mkv'],
    ['itunes.mp4'],
    ['av1.mp4'],
  ])('builds the same string from the configuration record of %s', (name) => {
    const stream = primaryStream(name)

    expect(videoCodecString({
      codecName: stream.codec_name,
      codecTag: stream.codec_tag_string,
      extradata: parseFfprobeHexdump(stream.extradata),
    })).toBe(stream.mime_codec_string)
  })

  test('derives the same VP9 level from the picture', () => {
    const stream = primaryStream('tagged.webm')

    expect(videoCodecString({
      codecName: 'vp9',
      profile: stream.profile,
      level: stream.level,
      bitDepth: 8,
      width: stream.width,
      height: stream.height,
      frameRate: 10,
    })).toBe(stream.mime_codec_string)
  })
})

describe('videoCodecString without a configuration record', () => {
  test('builds H.264 from the profile and level', () => {
    expect(videoCodecString({ codecName: 'h264', profile: 'High', level: 40 })).toBe('avc1.640028')
    expect(videoCodecString({ codecName: 'h264', codecTag: 'avc3', profile: 'Constrained Baseline', level: 30 })).toBe('avc3.42401e')
  })

  test('builds HEVC from the profile and level', () => {
    expect(videoCodecString({ codecName: 'hevc', profile: 'Main', level: 93 })).toBe('hvc1.1.6.L93.B0')
    expect(videoCodecString({ codecName: 'hevc', codecTag: 'hev1', profile: 'Main 10', level: 150 })).toBe('hev1.2.4.L150.B0')
  })

  test('builds AV1 from the profile, level and depth', () => {
    expect(videoCodecString({ codecName: 'av1', profile: 'Main', level: 8, bitDepth: 10 })).toBe('av01.0.08M.10')
  })

  test('derives a VP9 level for a 1080p picture', () => {
    expect(videoCodecString({ codecName: 'vp9', profile: 'Profile 2', level: -99, bitDepth: 10, width: 1920, height: 1080, frameRate: 24 }))
      .toBe('vp09.02.40.10')
  })

  test('says nothing rather than guessing', () => {
    expect(videoCodecString({ codecName: 'hevc', profile: 'Scalable Main' })).toBeUndefined()
    expect(videoCodecString({ codecName: 'mpeg2video' })).toBeUndefined()
  })
})

describe('audioCodecString', () => {
  test('names the AAC object type', () => {
    expect(audioCodecString({ codecName: 'aac', profile: 'LC' })).toBe('mp4a.40.2')
    expect(audioCodecString({ codecName: 'aac', profile: 'HE-AAC' })).toBe('mp4a.40.5')
    expect(audioCodecString({ codecName: 'aac', profile: 'HE-AACv2' })).toBe('mp4a.40.29')
  })

  test('names the fixed-string codecs', () => {
    expect(audioCodecString({ codecName: 'ac3' })).toBe('ac-3')
    expect(audioCodecString({ codecName: 'eac3' })).toBe('ec-3')
    expect(audioCodecString({ codecName: 'opus' })).toBe('opus')
    expect(audioCodecString({ codecName: 'flac' })).toBe('flac')
  })

  test('names codecs no browser plays, so the gate can say no', () => {
    expect(audioCodecString({ codecName: 'dts', profile: 'DTS-HD MA' })).toBe('dtsl')
    expect(audioCodecString({ codecName: 'dts', profile: 'DTS' })).toBe('dtsc')
    expect(audioCodecString({ codecName: 'truehd' })).toBe('mlpa')
  })
})
