import { describe, test, expect } from '@jest/globals'

import { dvdFolderOf } from './dvd-folders'

const ROOT = '/movies'

describe('dvdFolderOf', () => {
  test('every VOB in a VIDEO_TS folder, in any case', () => {
    expect(dvdFolderOf('/movies/Movie (2003)/VIDEO_TS/VTS_01_1.VOB', ROOT)).toBe('/movies/Movie (2003)/VIDEO_TS')
    expect(dvdFolderOf('/movies/Movie (2003)/VIDEO_TS/VIDEO_TS.VOB', ROOT)).toBe('/movies/Movie (2003)/VIDEO_TS')
    expect(dvdFolderOf('/movies/Movie (2003)/video_ts/menu.vob', ROOT)).toBe('/movies/Movie (2003)/video_ts')
    expect(dvdFolderOf('/movies/Movie (2003)/Disc 1/VIDEO_TS/VTS_02_0.VOB', ROOT)).toBe('/movies/Movie (2003)/Disc 1/VIDEO_TS')
  })

  test('DVD title set names copied out of their VIDEO_TS folder', () => {
    expect(dvdFolderOf('/movies/Movie (2003)/VTS_01_1.VOB', ROOT)).toBe('/movies/Movie (2003)')
    expect(dvdFolderOf('/movies/Movie (2003)/vts_12_0.vob', ROOT)).toBe('/movies/Movie (2003)')
    expect(dvdFolderOf('/movies/Movie (2003)/VIDEO_TS.VOB', ROOT)).toBe('/movies/Movie (2003)')
  })

  test('a VOB that stands alone is a video', () => {
    expect(dvdFolderOf('/tv/Late Night/2004/Late Night - 2004-10-07 - Guests.VOB', '/tv')).toBeNull()
    expect(dvdFolderOf('/movies/Home Video (2001)/Home Video (2001).vob', ROOT)).toBeNull()
  })

  test('only VOBs, and only folders below the library root', () => {
    expect(dvdFolderOf('/movies/Movie (2003)/VIDEO_TS/VTS_01_1.mkv', ROOT)).toBeNull()
    expect(dvdFolderOf('/media/VIDEO_TS/movies/Movie (2003)/Movie.vob', '/media/VIDEO_TS/movies')).toBeNull()
  })
})
