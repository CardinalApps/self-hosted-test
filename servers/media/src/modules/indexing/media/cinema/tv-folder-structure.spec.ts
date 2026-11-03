import { describe, test, expect } from '@jest/globals'

import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { isMovieInShowFolder, parseEpisodeName, parseReleaseFolder, parseSeasonFolder, resolveEpisode } from './tv-folder-structure'

const LIBRARY_ROOT = '/tv'

const reasons = (notes: { reason: CinemaNameReason }[]) => notes.map((note) => note.reason)

describe('parseSeasonFolder', () => {
  test('accepts every documented spelling', () => {
    expect(parseSeasonFolder('Season 1')).toBe(1)
    expect(parseSeasonFolder('Season 01')).toBe(1)
    expect(parseSeasonFolder('Season-1')).toBe(1)
    expect(parseSeasonFolder('season 12')).toBe(12)
    expect(parseSeasonFolder('S01')).toBe(1)
    expect(parseSeasonFolder('s1')).toBe(1)
    expect(parseSeasonFolder('Season 0')).toBe(0)
    expect(parseSeasonFolder('Specials')).toBe(0)
    expect(parseSeasonFolder('specials')).toBe(0)
  })

  test('rejects names that are shows, not seasons', () => {
    expect(parseSeasonFolder('1')).toBeNull()
    expect(parseSeasonFolder('Series 1')).toBeNull()
    expect(parseSeasonFolder('Anime')).toBeNull()
    expect(parseSeasonFolder('S01E05')).toBeNull()
  })
})

describe('parseEpisodeName', () => {
  test('Show Name - S01E05 - Title', () => {
    const parsed = parseEpisodeName('Show Name - S01E05 - Title')
    expect(parsed.season).toBe(1)
    expect(parsed.episode).toBe(5)
    expect(parsed.title).toBe('Title')
    expect(parsed.showPrefix).toBe('Show Name')
  })

  test('a bare marker', () => {
    expect(parseEpisodeName('S01E05')).toMatchObject({ season: 1, episode: 5 })
    expect(parseEpisodeName('s1e5')).toMatchObject({ season: 1, episode: 5 })
  })

  test('the NxNN form', () => {
    const parsed = parseEpisodeName('Show Name - 1x05 - Title')
    expect(parsed.season).toBe(1)
    expect(parsed.episode).toBe(5)
  })

  test('the last delimited marker wins', () => {
    const parsed = parseEpisodeName('S1E1 Podcast - S01E03')
    expect(parsed.season).toBe(1)
    expect(parsed.episode).toBe(3)
    expect(parsed.showPrefix).toBe('S1E1 Podcast')
  })

  test('multi-episode spans in every accepted spelling', () => {
    expect(parseEpisodeName('Show Name - S01E05-E06')).toMatchObject({ season: 1, episode: 5, endEpisode: 6 })
    expect(parseEpisodeName('S01E05E06')).toMatchObject({ season: 1, episode: 5, endEpisode: 6 })
    expect(parseEpisodeName('S01E05-06')).toMatchObject({ season: 1, episode: 5, endEpisode: 6 })
  })

  test('a special is season zero', () => {
    expect(parseEpisodeName('Show Name - S00E01')).toMatchObject({ season: 0, episode: 1 })
  })

  test('a trailing bracket is a version label', () => {
    expect(parseEpisodeName('Show Name - S01E05 [1080p]')).toMatchObject({ season: 1, episode: 5, versionLabel: '1080p' })
    expect(parseEpisodeName('Show Name - S01E05 [2160p]').versionLabel).toBe('2160p')
  })

  test('no marker means no season and no episode', () => {
    expect(parseEpisodeName('Show Name - Episode 5')).toMatchObject({ season: null, episode: null })
    expect(parseEpisodeName('Show Name - 2024-03-15')).toMatchObject({ season: null, episode: null })
  })

  test('an undelimited marker does not count', () => {
    expect(parseEpisodeName('S1E1 Podcast')).toMatchObject({ season: null, episode: null })
  })

  test('a resolution is never read as a season', () => {
    expect(parseEpisodeName('Show Name - 1920x1080')).toMatchObject({ season: null, episode: null })
  })
})

describe('parseEpisodeName: release names', () => {
  test('a marker between dotted words', () => {
    const parsed = parseEpisodeName('Show.Name.S01E05.1080p.WEB-DL')
    expect(parsed).toMatchObject({ season: 1, episode: 5, showPrefix: 'Show.Name' })
    expect(parsed.title).toBeUndefined()
  })

  test('a marker between spaced words', () => {
    expect(parseEpisodeName('Show Name S01E05 Title')).toMatchObject({ season: 1, episode: 5, title: 'Title', showPrefix: 'Show Name' })
  })

  test('the episode title stops at the first release tag', () => {
    expect(parseEpisodeName('ReBoot.S01E01.The.Tearing.1080p.VRV.WEB-DL.AAC2.0.H.264-Hurtom')).toMatchObject({
      season: 1,
      episode: 1,
      title: 'The Tearing',
      showPrefix: 'ReBoot',
    })
    expect(parseEpisodeName('ReBoot.s01e09.Wizards.Warriors.and.a.Word.from.Our.Sponsor.DVDRip.x264-TVV').title)
      .toBe('Wizards Warriors and a Word from Our Sponsor')
    expect(parseEpisodeName("ReBoot.s04e03.What's.Love.Got.To.Do.With.It.Part.3.DVDRip.x264-TVV").title)
      .toBe("What's Love Got To Do With It Part 3")
  })

  test('tags in parentheses after the marker are not a title', () => {
    const parsed = parseEpisodeName('Mindhunter (2017) S01E01 (1080p NF WEB-DL H265 SDR DDP 5.1 English - HONE)')
    expect(parsed).toMatchObject({ season: 1, episode: 1, showPrefix: 'Mindhunter (2017)' })
    expect(parsed.title).toBeUndefined()
  })

  test('a delimited marker still wins over one between words', () => {
    expect(parseEpisodeName('Show Name - S01E05 - The S02E03 Story')).toMatchObject({
      season: 1,
      episode: 5,
      title: 'The S02E03 Story',
    })
  })

  test('a marker at the start still needs a delimiter after it', () => {
    expect(parseEpisodeName('S1E1 Podcast')).toMatchObject({ season: null, episode: null })
  })

  test('only S01E05 markers are read between words, never 1x05', () => {
    expect(parseEpisodeName('Top 4x4 Trucks')).toMatchObject({ season: null, episode: null })
  })
})

describe('parseReleaseFolder', () => {
  test('a season pack', () => {
    expect(parseReleaseFolder('ReBoot.S01.1080p.VRV.WEB-DL.AAC2.0.H.264-Hurtom')).toMatchObject({
      show: { title: 'ReBoot', year: null },
      season: 1,
    })
    expect(parseReleaseFolder('Mindhunter (2017) S01 (1080p NF WEB-DL H265 SDR DDP 5.1 English - HONE)')).toMatchObject({
      show: { title: 'Mindhunter', year: 2017 },
      season: 1,
    })
    expect(parseReleaseFolder('Show.Name.Season.2.1080p')).toMatchObject({ show: { title: 'Show Name' }, season: 2 })
  })

  test('a pack of several seasons has no season', () => {
    expect(parseReleaseFolder('Show.Name.S01-S05.1080p.BluRay')).toMatchObject({ show: { title: 'Show Name' }, season: null })
    expect(parseReleaseFolder('Mr.Bean.Complete.Collection.H264.AC3.DD.Will1869')).toMatchObject({
      show: { title: 'Mr Bean' },
      season: null,
    })
    expect(parseReleaseFolder('Firefly.The.Complete.Series.1080p.BluRay')).toMatchObject({ show: { title: 'Firefly' }, season: null })
  })

  test('a release-named show folder', () => {
    expect(parseReleaseFolder('Breaking.Bad.2008.1080p')).toMatchObject({ show: { title: 'Breaking Bad', year: 2008 }, season: null })
  })

  test('documented and plain names are not release folders', () => {
    expect(parseReleaseFolder('Show Name (2005)')).toBeNull()
    expect(parseReleaseFolder('Show Name')).toBeNull()
    expect(parseReleaseFolder('Mr. Bean')).toBeNull()
    expect(parseReleaseFolder('Season of the Witch')).toBeNull()
    expect(parseReleaseFolder('The Complete Guide')).toBeNull()
    expect(parseReleaseFolder('S01')).toBeNull()
  })
})

describe('resolveEpisode', () => {
  test('a show folder with a season folder', () => {
    const resolved = resolveEpisode('/tv/Show Name (2005)/Season 01/Show Name - S01E01 - Pilot.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.show.title).toBe('Show Name')
    expect(resolved.show.year).toBe(2005)
    expect(resolved.showFolder).toBe('/tv/Show Name (2005)')
    expect(resolved.seasonFolder).toBe('/tv/Show Name (2005)/Season 01')
    expect(resolved.season).toBe(1)
    expect(resolved.episode).toBe(1)
    expect(resolved.title).toBe('Pilot')
    expect(resolved.notes).toEqual([])
  })

  test('grouping folders sit above the show folder', () => {
    const resolved = resolveEpisode('/tv/Kids/Show Name/Season 01/S01E01.mkv', LIBRARY_ROOT)
    expect(resolved.show.title).toBe('Show Name')
    expect(resolved.showFolder).toBe('/tv/Kids/Show Name')
  })

  test('the folder directly above a season folder is always the show', () => {
    const resolved = resolveEpisode('/tv/Anime/Season 01/S01E01.mkv', LIBRARY_ROOT)
    expect(resolved.show.title).toBe('Anime')
    expect(resolved.showFolder).toBe('/tv/Anime')
  })

  test('episodes may live directly in the show folder', () => {
    const resolved = resolveEpisode('/tv/Show Name/Show Name - S02E03.mkv', LIBRARY_ROOT)
    expect(resolved.showFolder).toBe('/tv/Show Name')
    expect(resolved.seasonFolder).toBeNull()
    expect(resolved.season).toBe(2)
    expect(resolved.episode).toBe(3)
  })

  test('Specials is season zero', () => {
    const resolved = resolveEpisode('/tv/Show Name/Specials/Show Name - S00E01 - Christmas Special.mkv', LIBRARY_ROOT)
    expect(resolved.season).toBe(0)
    expect(resolved.episode).toBe(1)
    expect(resolved.notes).toEqual([])
  })

  test('the file wins when the season folder disagrees', () => {
    const resolved = resolveEpisode('/tv/Show Name/Season 02/Show Name - S01E05.mkv', LIBRARY_ROOT)
    expect(resolved.season).toBe(1)
    expect(reasons(resolved.notes)).toContain(CinemaNameReason.SEASON_FOLDER_MISMATCH)
  })

  test('a show prefix that disagrees with the folder is a mismatch, and the folder wins', () => {
    const resolved = resolveEpisode('/tv/Show Name/Season 01/Other Show - S01E05.mkv', LIBRARY_ROOT)
    expect(resolved.show.title).toBe('Show Name')
    expect(reasons(resolved.notes)).toContain(CinemaNameReason.SHOW_PREFIX_MISMATCH)
  })

  test('a file with no marker is unsorted but stays attached to its show', () => {
    const resolved = resolveEpisode('/tv/Show Name/Season 01/Show Name - Episode 5.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolved.show.title).toBe('Show Name')
    expect(reasons(resolved.notes)).toContain(CinemaNameReason.NO_EPISODE_MARKER)
  })

  test('a file at the library root is unsorted with no show', () => {
    const resolved = resolveEpisode('/tv/loose.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolved.show).toBeNull()
    expect(reasons(resolved.notes)).toEqual([CinemaNameReason.NO_SHOW_FOLDER])
  })

  test('show extras attach to the show', () => {
    const resolved = resolveEpisode('/tv/Show Name/Extras/Behind the Scenes - Set Tour.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.EXTRA)
    expect(resolved.showFolder).toBe('/tv/Show Name')
    expect(resolved.seasonFolder).toBeNull()
    expect(resolved.extraType).toBe(CinemaExtraType.BEHIND_THE_SCENES)
    expect(resolved.extraTitle).toBe('Set Tour')
  })

  test('season extras attach to their season', () => {
    const resolved = resolveEpisode('/tv/Show Name/Season 01/Extras/Deleted Scene - Airport.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.EXTRA)
    expect(resolved.season).toBe(1)
    expect(resolved.seasonFolder).toBe('/tv/Show Name/Season 01')
    expect(resolved.extraType).toBe(CinemaExtraType.DELETED_SCENE)
  })

  test('an unknown extra name keeps the whole stem as the title', () => {
    const resolved = resolveEpisode('/tv/Show Name/Extras/Cast Reunion 2020.mkv', LIBRARY_ROOT)

    expect(resolved.extraType).toBe(CinemaExtraType.OTHER)
    expect(resolved.extraTitle).toBe('Cast Reunion 2020')
  })

  test('a multi-episode file spans its numbers', () => {
    const resolved = resolveEpisode('/tv/Show Name/Season 01/Show Name - S01E02-E03 - Two Parter.mkv', LIBRARY_ROOT)

    expect(resolved.episode).toBe(2)
    expect(resolved.endEpisode).toBe(3)
    expect(resolved.title).toBe('Two Parter')
  })

  test('a release-named episode in a show folder', () => {
    const resolved = resolveEpisode('/tv/Show Name/Show.Name.S01E05.1080p.WEB-DL.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.show.title).toBe('Show Name')
    expect(resolved.season).toBe(1)
    expect(resolved.episode).toBe(5)
    expect(resolved.notes).toEqual([])
  })

  test('a spaced marker with a title after it', () => {
    const resolved = resolveEpisode('/tv/Show Name/Show Name S01E05 Title.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.episode).toBe(5)
    expect(resolved.title).toBe('Title')
  })

  test('a season pack at the library root is the show and the season', () => {
    const resolved = resolveEpisode('/tv/Show.Name.S01.1080p.BluRay/Show.Name.S01E05.1080p.BluRay.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.show.title).toBe('Show Name')
    expect(resolved.showFolder).toBe('/tv/Show.Name.S01.1080p.BluRay')
    expect(resolved.seasonFolder).toBe('/tv/Show.Name.S01.1080p.BluRay')
    expect(resolved.season).toBe(1)
    expect(resolved.episode).toBe(5)
  })

  test('a release-named show folder', () => {
    const resolved = resolveEpisode('/tv/Breaking.Bad.2008.1080p/Season 01/Breaking.Bad.S01E01.Pilot.1080p.mkv', LIBRARY_ROOT)

    expect(resolved.show.title).toBe('Breaking Bad')
    expect(resolved.show.year).toBe(2008)
    expect(resolved.showFolder).toBe('/tv/Breaking.Bad.2008.1080p')
    expect(resolved.title).toBe('Pilot')
  })

  test('a season pack under a grouping folder is the show', () => {
    const resolved = resolveEpisode('/tv/Kids/Show.Name.S01.1080p/Show.Name.S01E01.1080p.mkv', LIBRARY_ROOT)

    expect(resolved.show.title).toBe('Show Name')
    expect(resolved.showFolder).toBe('/tv/Kids/Show.Name.S01.1080p')
  })

  test('a season pack inside the show folder takes the show folder, year and all', () => {
    const resolved = resolveEpisode('/tv/Show Name (2005)/Show.Name.S02.720p.HDTV/Show.Name.S02E01.720p.HDTV.mkv', LIBRARY_ROOT)

    expect(resolved.show.title).toBe('Show Name')
    expect(resolved.show.year).toBe(2005)
    expect(resolved.showFolder).toBe('/tv/Show Name (2005)')
    expect(resolved.seasonFolder).toBe('/tv/Show Name (2005)/Show.Name.S02.720p.HDTV')
    expect(resolved.season).toBe(2)
  })

  test('a complete series pack at the library root', () => {
    const resolved = resolveEpisode('/tv/Firefly.The.Complete.Series.1080p.BluRay/Firefly.S01E01.Serenity.1080p.BluRay.mkv', LIBRARY_ROOT)

    expect(resolved.show.title).toBe('Firefly')
    expect(resolved.season).toBe(1)
    expect(resolved.title).toBe('Serenity')
  })

  test('a season pack that disagrees with the file is a mismatch, and the file wins', () => {
    const resolved = resolveEpisode('/tv/Show Name/Show.Name.S02.1080p/Show.Name.S01E05.1080p.mkv', LIBRARY_ROOT)

    expect(resolved.season).toBe(1)
    expect(reasons(resolved.notes)).toContain(CinemaNameReason.SEASON_FOLDER_MISMATCH)
  })
})

describe('isMovieInShowFolder', () => {
  const MR_BEAN = '/tv/Mr. Bean/Mr.Bean.Complete.Collection.H264.AC3.DD.Will1869'

  test('films in a movies folder inside a show are not TV', () => {
    expect(isMovieInShowFolder(`${MR_BEAN}/Movies/Bean.The.Movie.1997.1080p.BluRay.H264.AC3.DD5.1.mp4`, LIBRARY_ROOT)).toBe(true)
    expect(isMovieInShowFolder(`${MR_BEAN}/Movies/Mr..Bean's.Holiday.2007.1080p.BluRay.H264.AC3.DD5.1.mp4`, LIBRARY_ROOT)).toBe(true)
  })

  test('every spelling of the folder, in any case', () => {
    expect(isMovieInShowFolder('/tv/Show Name/Movie/Film.mkv', LIBRARY_ROOT)).toBe(true)
    expect(isMovieInShowFolder('/tv/Show Name/films/Film.mkv', LIBRARY_ROOT)).toBe(true)
    expect(isMovieInShowFolder('/tv/Show Name/FILM/Film.mkv', LIBRARY_ROOT)).toBe(true)
    expect(isMovieInShowFolder('/tv/Show Name/Movies/Extras/Trailer.mkv', LIBRARY_ROOT)).toBe(true)
  })

  test('everything else in the show is still TV', () => {
    expect(isMovieInShowFolder(`${MR_BEAN}/S01/S01E01.mp4`, LIBRARY_ROOT)).toBe(false)
    expect(isMovieInShowFolder(`${MR_BEAN}/Extras/Blind Date.mp4`, LIBRARY_ROOT)).toBe(false)
    expect(isMovieInShowFolder('/tv/Show Name/Season 01/Show Name - Episode 5.mkv', LIBRARY_ROOT)).toBe(false)
    expect(isMovieInShowFolder('/tv/Show Name/Movies.mkv', LIBRARY_ROOT)).toBe(false)
    expect(isMovieInShowFolder('/tv/Show Name/Movie Night/S01E01.mkv', LIBRARY_ROOT)).toBe(false)
  })

  test('a folder at the library root is a show, not a movies folder', () => {
    expect(isMovieInShowFolder('/tv/Movies/Season 01/S01E01.mkv', LIBRARY_ROOT)).toBe(false)
    expect(isMovieInShowFolder('/tv/Movies/loose.mkv', '/tv/')).toBe(false)
  })
})

describe('resolveEpisode: real release layouts', () => {
  const MINDHUNTER = '/tv/Mindhunter/Mindhunter (2017) S01 (1080p NF WEB-DL H265 SDR DDP 5.1 English - HONE)'
  const MINDHUNTER_S02 = '/tv/Mindhunter/Mindhunter (2017) S02 (1080p NF WEB-DL H265 SDR DDP 5.1 English - HONE)'
  const MR_BEAN = '/tv/Mr. Bean/Mr.Bean.Complete.Collection.H264.AC3.DD.Will1869'

  test('Mindhunter season packs under a clean show folder', () => {
    const first = resolveEpisode(`${MINDHUNTER}/Mindhunter (2017) S01E01 (1080p NF WEB-DL H265 SDR DDP 5.1 English - HONE).mkv`, LIBRARY_ROOT)

    expect(first.role).toBe(CinemaVideoRole.FEATURE)
    expect(first.show.title).toBe('Mindhunter')
    expect(first.show.year).toBeNull()
    expect(first.showFolder).toBe('/tv/Mindhunter')
    expect(first.seasonFolder).toBe(MINDHUNTER)
    expect(first.season).toBe(1)
    expect(first.episode).toBe(1)
    expect(first.title).toBeUndefined()
    expect(first.notes).toEqual([])

    const last = resolveEpisode(`${MINDHUNTER_S02}/Mindhunter (2017) S02E09 (1080p NF WEB-DL H265 SDR DDP 5.1 English - HONE).mkv`, LIBRARY_ROOT)

    expect(last.show.title).toBe('Mindhunter')
    expect(last.season).toBe(2)
    expect(last.episode).toBe(9)
  })

  test('ReBoot season 1 in two releases resolves to the same episodes', () => {
    const web = resolveEpisode(
      '/tv/ReBoot/ReBoot.S01.1080p.VRV.WEB-DL.AAC2.0.H.264-Hurtom/ReBoot.S01E01.The.Tearing.1080p.VRV.WEB-DL.AAC2.0.H.264-Hurtom.mkv',
      LIBRARY_ROOT,
    )
    const dvd = resolveEpisode('/tv/ReBoot/ReBoot.S01.DVDRip.x264-TVV/ReBoot.s01e01.The.Tearing.DVDRip.x264-TVV.mkv', LIBRARY_ROOT)

    for (const resolved of [web, dvd]) {
      expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
      expect(resolved.show.title).toBe('ReBoot')
      expect(resolved.show.year).toBeNull()
      expect(resolved.showFolder).toBe('/tv/ReBoot')
      expect(resolved.season).toBe(1)
      expect(resolved.episode).toBe(1)
      expect(resolved.title).toBe('The Tearing')
      expect(resolved.notes).toEqual([])
    }

    expect(web.seasonFolder).toBe('/tv/ReBoot/ReBoot.S01.1080p.VRV.WEB-DL.AAC2.0.H.264-Hurtom')
    expect(dvd.seasonFolder).toBe('/tv/ReBoot/ReBoot.S01.DVDRip.x264-TVV')
  })

  test('ReBoot later seasons', () => {
    const resolved = resolveEpisode(
      "/tv/ReBoot/ReBoot.S04.DVDRip.x264-TVV/ReBoot.s04e03.What's.Love.Got.To.Do.With.It.Part.3.DVDRip.x264-TVV.mkv",
      LIBRARY_ROOT,
    )

    expect(resolved.show.title).toBe('ReBoot')
    expect(resolved.season).toBe(4)
    expect(resolved.episode).toBe(3)
    expect(resolved.title).toBe("What's Love Got To Do With It Part 3")
  })

  test('Mr. Bean episodes inside a complete collection take the show folder above it', () => {
    const resolved = resolveEpisode(`${MR_BEAN}/S01/S01E01.mp4`, LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.show.title).toBe('Mr. Bean')
    expect(resolved.showFolder).toBe('/tv/Mr. Bean')
    expect(resolved.seasonFolder).toBe(`${MR_BEAN}/S01`)
    expect(resolved.season).toBe(1)
    expect(resolved.episode).toBe(1)
  })

  test('Mr. Bean extras inside a complete collection are show extras', () => {
    const blindDate = resolveEpisode(`${MR_BEAN}/Extras/Blind Date.mp4`, LIBRARY_ROOT)

    expect(blindDate.role).toBe(CinemaVideoRole.EXTRA)
    expect(blindDate.show.title).toBe('Mr. Bean')
    expect(blindDate.showFolder).toBe('/tv/Mr. Bean')
    expect(blindDate.seasonFolder).toBeNull()
    expect(blindDate.extraType).toBe(CinemaExtraType.OTHER)
    expect(blindDate.extraTitle).toBe('Blind Date')

    const anniversary = resolveEpisode(`${MR_BEAN}/Extras/Mr.Bean.10.Years.Anniversary.2006.DvdRip.H264.AC3.DD2.0.mp4`, LIBRARY_ROOT)

    expect(anniversary.role).toBe(CinemaVideoRole.EXTRA)
    expect(anniversary.show.title).toBe('Mr. Bean')
  })
})
