import { describe, test, expect } from '@jest/globals'

import { isSampleClip } from './sample-clips'

const ROOT = '/movies'

describe('isSampleClip', () => {
  test('a clip in the Sample folder of a release', () => {
    expect(isSampleClip(
      '/movies/Nate Bargatze Hello World/Nate.Bargatze.Hello.World.2023.1080p.WEB.H264-NAISU/Sample/nate.bargatze.hello.world.2023.1080p.web.h264-naisu-sample.mkv',
      ROOT,
    )).toBe(true)
  })

  test('any file in a Sample or Samples folder, in any case', () => {
    expect(isSampleClip('/movies/Movie (2020)/Sample/clip.mkv', ROOT)).toBe(true)
    expect(isSampleClip('/movies/Movie (2020)/samples/clip.mkv', ROOT)).toBe(true)
    expect(isSampleClip('/movies/Movie (2020)/SAMPLE/nested/clip.mkv', ROOT)).toBe(true)
  })

  test('a stem ending in a separated sample, in any case', () => {
    expect(isSampleClip('/movies/Movie (2020)/movie.2020.1080p-sample.mkv', ROOT)).toBe(true)
    expect(isSampleClip('/movies/Movie (2020)/Movie.2020.1080p.SAMPLE.mkv', ROOT)).toBe(true)
    expect(isSampleClip('/movies/Movie (2020)/movie_2020_sample.mp4', ROOT)).toBe(true)
    expect(isSampleClip('/movies/Movie (2020)/Sample.mkv', ROOT)).toBe(true)
  })

  test('titles that contain the word are not samples', () => {
    expect(isSampleClip('/movies/The Sample (2015)/The Sample (2015).mkv', ROOT)).toBe(false)
    expect(isSampleClip('/movies/The Sample/The Sample.mkv', ROOT)).toBe(false)
    expect(isSampleClip('/movies/Free Samples (2012)/Free Samples (2012).mkv', ROOT)).toBe(false)
    expect(isSampleClip('/movies/Free.Samples.2012.1080p/Free.Samples.2012.1080p.mkv', ROOT)).toBe(false)
    expect(isSampleClip('/movies/Sampler (2019).mkv', ROOT)).toBe(false)
  })

  test('the library root itself is not a sample folder', () => {
    expect(isSampleClip('/srv/Samples/Movie (2020)/Movie (2020).mkv', '/srv/Samples')).toBe(false)
    expect(isSampleClip('/srv/Samples/Movie (2020)/Movie (2020).mkv', '/srv/Samples/')).toBe(false)
  })

  test('TV release samples, and an episode titled Sample', () => {
    expect(isSampleClip('/tv/Show/Show.S01.1080p/Sample/show.s01e01.1080p-sample.mkv', '/tv')).toBe(true)
    expect(isSampleClip('/tv/Show/Season 01/Show - S01E01 - Sample.mkv', '/tv')).toBe(false)
  })
})
