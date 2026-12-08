import { describe, test, expect } from '@jest/globals'
import * as path from 'path'

import { srtToVtt, assToVtt, subtitleTextToVtt, subtitleFileToVtt } from './srt-to-vtt'

const fixtures = path.join(__dirname, '../../../../tests/fixtures/video')

describe('srtToVtt', () => {
  test('writes the header, drops cue counters and uses dotted timestamps', () => {
    const srt = [
      '1',
      '00:00:01,500 --> 00:00:03,000',
      'First cue',
      '',
      '2',
      '00:01:02,250 --> 00:01:04,000',
      'Second cue',
      'on two lines',
      '',
    ].join('\n')

    expect(srtToVtt(srt)).toBe([
      'WEBVTT',
      '',
      '00:00:01.500 --> 00:00:03.000',
      'First cue',
      '',
      '00:01:02.250 --> 00:01:04.000',
      'Second cue',
      'on two lines',
      '',
    ].join('\n'))
  })

  test('tolerates a byte order mark and CRLF line endings', () => {
    const srt = '\uFEFF1\r\n00:00:00,100 --> 00:00:00,900\r\nHello\r\n\r\n'

    expect(srtToVtt(srt)).toBe('WEBVTT\n\n00:00:00.100 --> 00:00:00.900\nHello\n')
  })

  test('keeps a number that is cue text rather than a counter', () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,000\n42\n\n'

    expect(srtToVtt(srt)).toContain('\n42\n')
  })

  test('keeps cue settings that follow the timing line', () => {
    const srt = '1\n00:00:01,000 --> 00:00:02,000 line:90% align:middle\nHello\n'

    expect(srtToVtt(srt)).toContain('00:00:01.000 --> 00:00:02.000 line:90% align:middle')
  })

  test('does not repeat the header when the input is already WebVTT', () => {
    const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello\n'

    expect(srtToVtt(vtt).match(/WEBVTT/g)).toHaveLength(1)
  })

  test('produces a valid but empty cue list for empty input', () => {
    expect(srtToVtt('')).toBe('WEBVTT\n')
  })
})

describe('assToVtt', () => {
  const ass = [
    '[Script Info]',
    'ScriptType: v4.00+',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize',
    'Style: Default,Arial,20',
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
    'Dialogue: 0,0:00:01.50,0:00:03.00,Default,,0,0,0,,{\\pos(10,10)}Styled line',
    'Comment: 0,0:00:04.00,0:00:05.00,Default,,0,0,0,,Ignored',
    'Dialogue: 0,0:00:04.00,0:00:05.00,Default,,0,0,0,,Two\\Nlines, with a comma',
    '',
  ].join('\n')

  test('converts dialogue lines to text-only cues', () => {
    expect(assToVtt(ass)).toBe([
      'WEBVTT',
      '',
      '00:00:01.500 --> 00:00:03.000',
      'Styled line',
      '',
      '00:00:04.000 --> 00:00:05.000',
      'Two\nlines, with a comma',
      '',
    ].join('\n'))
  })

  test('ignores everything outside the events section', () => {
    expect(assToVtt(ass)).not.toContain('Arial')
    expect(assToVtt(ass)).not.toContain('Ignored')
  })

  test('produces a valid but empty cue list when there are no events', () => {
    expect(assToVtt('[Script Info]\nScriptType: v4.00+\n')).toBe('WEBVTT\n')
  })
})

describe('subtitleTextToVtt', () => {
  test('picks the converter from the extension', () => {
    const dialogue = '[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n'
      + 'Dialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,Hi\n'

    const srt = '1\n00:00:01,000 --> 00:00:02,000\nHi\n'

    expect(subtitleTextToVtt(dialogue, '.ass')).toContain('00:00:01.000 --> 00:00:02.000')
    expect(subtitleTextToVtt(srt, 'srt')).toContain('00:00:01.000 --> 00:00:02.000')
  })
})

describe('subtitleFileToVtt', () => {
  test('converts the SRT fixture from disk', async () => {
    const vtt = await subtitleFileToVtt(path.join(fixtures, 'sample.srt'))

    expect(vtt.startsWith('WEBVTT\n')).toBe(true)
    expect(vtt).toContain('00:00:00.100 --> 00:00:00.900')
    expect(vtt).toContain('Hello world')
  })

  test('converts the ASS fixture from disk', async () => {
    const vtt = await subtitleFileToVtt(path.join(fixtures, 'sample.ass'))

    expect(vtt).toContain('00:00:01.000 --> 00:00:01.500')
    expect(vtt).toContain('Second cue\nwith a line break')
    expect(vtt).not.toContain('\\pos')
  })
})
