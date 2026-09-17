import { listSubtitlesForVideo, parseSubtitleFileName } from './cinema-subtitles'

describe('parseSubtitleFileName()', () => {
  it('reads the language out of the name', () => {
    expect(parseSubtitleFileName('Movie (2019).en.srt', 'Movie (2019)')).toMatchObject({
      language: 'en',
      isForced: false,
      isHearingImpaired: false,
      format: 'srt',
      isConvertible: true,
    })
  })

  it('reads the forced flag', () => {
    expect(parseSubtitleFileName('Movie (2019).en.forced.srt', 'Movie (2019)')).toMatchObject({
      language: 'en',
      isForced: true,
      isHearingImpaired: false,
    })
  })

  it.each(['sdh', 'hi', 'cc'])('reads the %s flag as hearing impaired', (flag) => {
    expect(parseSubtitleFileName(`Movie (2019).en.${flag}.vtt`, 'Movie (2019)')).toMatchObject({
      language: 'en',
      isHearingImpaired: true,
    })
  })

  it('accepts a subtitle with no language', () => {
    expect(parseSubtitleFileName('Movie (2019).srt', 'Movie (2019)')).toMatchObject({
      language: undefined,
      format: 'srt',
    })
  })

  it('marks the bitmap formats as not convertible', () => {
    expect(parseSubtitleFileName('Movie (2019).en.idx', 'Movie (2019)')?.isConvertible).toBe(false)
    expect(parseSubtitleFileName('Movie (2019).en.sub', 'Movie (2019)')?.isConvertible).toBe(false)
  })

  it('rejects a file that does not share the video stem', () => {
    expect(parseSubtitleFileName('Other Movie (2019).en.srt', 'Movie (2019)')).toBeNull()
  })

  it('rejects the video file itself and unknown extensions', () => {
    expect(parseSubtitleFileName('Movie (2019).mkv', 'Movie (2019)')).toBeNull()
    expect(parseSubtitleFileName('Movie (2019).en.txt', 'Movie (2019)')).toBeNull()
  })
})

describe('listSubtitlesForVideo()', () => {
  it('picks only the siblings that belong to the video', () => {
    const subtitles = listSubtitlesForVideo('Movie (2019).mkv', [
      'Movie (2019).mkv',
      'Movie (2019).en.srt',
      'Movie (2019).fr.forced.srt',
      'Movie (2019) - Part 2.en.srt',
      'poster.jpg',
    ])

    expect(subtitles.map((subtitle) => subtitle.file)).toEqual([
      'Movie (2019).en.srt',
      'Movie (2019).fr.forced.srt',
    ])
  })

  it('returns nothing when the folder has no subtitles', () => {
    expect(listSubtitlesForVideo('Movie (2019).mkv', ['Movie (2019).mkv', 'poster.jpg'])).toEqual([])
  })
})
