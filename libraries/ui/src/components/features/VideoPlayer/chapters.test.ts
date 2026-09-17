import { describe, it, expect } from 'vitest'

import { chaptersToVTT } from './chapters'

describe('chaptersToVTT', () => {
  it('writes a cue per chapter, each running to the next one', () => {
    const vtt = chaptersToVTT([
      { startMs: 0, title: 'Cold open' },
      { startMs: 65500, title: 'Titles' },
    ], 180)

    expect(vtt.startsWith('WEBVTT')).toBe(true)
    expect(vtt).toContain('00:00:00.000 --> 00:01:05.500')
    expect(vtt).toContain('Cold open')
    expect(vtt).toContain('00:01:05.500 --> 00:03:00.000')
  })

  it('honours an explicit end over the next chapter', () => {
    const vtt = chaptersToVTT([
      { startMs: 0, endMs: 1000, title: 'One' },
      { startMs: 5000, title: 'Two' },
    ], 10)

    expect(vtt).toContain('00:00:00.000 --> 00:00:01.000')
  })

  it('orders chapters that arrive out of order', () => {
    const vtt = chaptersToVTT([
      { startMs: 20000, title: 'Second' },
      { startMs: 0, title: 'First' },
    ], 30)

    expect(vtt.indexOf('First')).toBeLessThan(vtt.indexOf('Second'))
  })

  it('names a chapter that has no title', () => {
    expect(chaptersToVTT([{ startMs: 0 }], 10)).toContain('Chapter 1')
  })

  it('drops a chapter that would end before it starts', () => {
    expect(chaptersToVTT([{ startMs: 5000, endMs: 1000, title: 'Broken' }], 10)).not.toContain('Broken')
  })
})
