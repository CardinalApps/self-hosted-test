import { describe, expect, it } from 'vitest'

import { remaining, timecode } from '../timecode'
import { cuesAt, parseVtt } from './vtt'

const VTT = `WEBVTT

1
00:00:01.000 --> 00:00:04.000 line:90%
<i>Hello</i> &amp; welcome

00:00:03.500 --> 00:00:06,000
Overlap

01:02.000 --> 01:05.000
Short form
`

describe('parseVtt', () => {
  it('reads cues in order, without markup or settings', () => {
    expect(parseVtt(VTT)).toEqual([
      { start: 1, end: 4, text: 'Hello & welcome' },
      { start: 3.5, end: 6, text: 'Overlap' },
      { start: 62, end: 65, text: 'Short form' },
    ])
  })

  it('skips blocks without timing or text', () => {
    expect(parseVtt('WEBVTT\n\nNOTE nothing here\n\n00:00:01.000 --> 00:00:02.000\n<b></b>\n')).toEqual([])
  })
})

describe('cuesAt', () => {
  const cues = parseVtt(VTT)

  it('shows every cue covering the time, overlaps included', () => {
    expect(cuesAt(cues, 3.75).map((cue) => cue.text)).toEqual(['Hello & welcome', 'Overlap'])
    expect(cuesAt(cues, 5).map((cue) => cue.text)).toEqual(['Overlap'])
  })

  it('shows nothing between cues', () => {
    expect(cuesAt(cues, 0.5)).toEqual([])
    expect(cuesAt(cues, 30)).toEqual([])
  })
})

describe('timecode', () => {
  it('writes minutes, and hours only past the hour', () => {
    expect(timecode(14)).toBe('0:14')
    expect(timecode(223)).toBe('3:43')
    expect(timecode(5268)).toBe('1:27:48')
    expect(timecode(Number.NaN)).toBe('0:00')
  })

  it('writes what is left with a minus, and nothing without a duration', () => {
    expect(remaining(14, 237)).toBe('-3:43')
    expect(remaining(14, 0)).toBe('')
  })
})
