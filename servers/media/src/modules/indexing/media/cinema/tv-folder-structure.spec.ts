import { describe, test, expect } from '@jest/globals'

import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import {
  episodeTitleFromTag,
  isMovieInShowFolder,
  isShowFolderListing,
  parseEpisodeName,
  parseReleaseFolder,
  parseSeasonFolder,
  resolveEpisode,
} from './tv-folder-structure'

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

  test('accepts dots and underscores for the space', () => {
    expect(parseSeasonFolder('Season.1')).toBe(1)
    expect(parseSeasonFolder('Season_09')).toBe(9)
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
    expect(parseEpisodeName('Show Name - Pilot')).toMatchObject({ season: null, episode: null })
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

  test('a complete pack named any way', () => {
    expect(parseReleaseFolder('Frasier.COMPLETE.S01-S11.480p.720p.AMZN.WEB-DL.x265-HETeam')).toMatchObject({
      show: { title: 'Frasier', year: null },
      season: null,
    })
    expect(parseReleaseFolder('King of the Hill Complete DVD Remux')).toMatchObject({ show: { title: 'King of the Hill' }, season: null })
    expect(parseReleaseFolder('Show Name Complete')).toMatchObject({ show: { title: 'Show Name' }, season: null })
  })

  test('season ranges in every spelling', () => {
    expect(parseReleaseFolder('24 S01-09 br 10bit hevc-d3g')).toMatchObject({ show: { title: '24' }, season: null })
    expect(parseReleaseFolder('Star Trek Enterprise S01-04 BR hevc-d3g')).toMatchObject({ show: { title: 'Star Trek Enterprise' }, season: null })
    expect(parseReleaseFolder('Leah.Remini.Scientology.and.the.Aftermath.Seasons.1-3.WEBRip.1080p.x265')).toMatchObject({
      show: { title: 'Leah Remini Scientology and the Aftermath' },
      season: null,
    })
    expect(parseReleaseFolder("That '70s Show (1998) Season 1-8 S01-S08 (1080p BluRay x265 HEVC 10bit AAC 5.1 FreetheFish)")).toMatchObject({
      show: { title: "That '70s Show", year: 1998 },
      season: null,
    })
  })

  test('a dotted season word with its number apart', () => {
    expect(parseReleaseFolder('The.Amazing.Race.S.31')).toMatchObject({ show: { title: 'The Amazing Race' }, season: 31 })
  })

  test('a range of years is the first year', () => {
    expect(parseReleaseFolder('Home Improvement 1991-1999 DVD Remux NTSC MPEG2 AC3 2.0-Rmp4L')).toMatchObject({
      show: { title: 'Home Improvement', year: 1991 },
      season: null,
    })
    expect(parseReleaseFolder('Star.Trek.The.Original.Series.1966-1969.BluRay.Remastered.1080p.HEVC.D3FiL3R')).toMatchObject({
      show: { title: 'Star Trek The Original Series', year: 1966 },
      season: null,
    })
  })

  test('documented and plain names are not release folders', () => {
    expect(parseReleaseFolder('Show Name (2005)')).toBeNull()
    expect(parseReleaseFolder('Show Name')).toBeNull()
    expect(parseReleaseFolder('Mr. Bean')).toBeNull()
    expect(parseReleaseFolder('Season of the Witch')).toBeNull()
    expect(parseReleaseFolder('The Complete Guide')).toBeNull()
    expect(parseReleaseFolder('Complete')).toBeNull()
    expect(parseReleaseFolder('Season.1')).toBeNull()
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

  test('the folder in the library root is the show, and nothing below it is', () => {
    const resolved = resolveEpisode('/tv/Kids/Show Name/Season 01/S01E01.mkv', LIBRARY_ROOT)
    expect(resolved.show.title).toBe('Kids')
    expect(resolved.showFolder).toBe('/tv/Kids')
    expect(resolved.seasonFolder).toBe('/tv/Kids/Show Name/Season 01')
    expect(resolved.season).toBe(1)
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

  test('episodes of another show in a show folder keep the folder, and say so', () => {
    const resolved = resolveEpisode('/tv/Doom Patrol/Douglas.Is.Cancelled.S01E01.1080p.WEB.h264-GROUP/Douglas.Is.Cancelled.S01E01.1080p.WEB.h264-GROUP.mkv', LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 1, episode: 1 })
    expect(resolved.show.title).toBe('Doom Patrol')
    expect(reasons(resolved.notes)).toEqual([CinemaNameReason.SHOW_PREFIX_MISMATCH])
  })

  test('a season pack of another show is noted too', () => {
    const resolved = resolveEpisode('/tv/The Last Man on Earth/The.Last.of.Us.S01.1080p.WEB-DL-GROUP/The.Last.of.Us.S01E01.Title.1080p.WEB-DL-GROUP.mkv', LIBRARY_ROOT)

    expect(resolved.show.title).toBe('The Last Man on Earth')
    expect(reasons(resolved.notes)).toEqual([CinemaNameReason.SHOW_PREFIX_MISMATCH])
  })

  test.each([
    '/tv/The Office (US)/Season 1/The.Office.US.S01E01.Pilot.mkv',
    '/tv/Star Trek DS9/Season 1/Star Trek Deep Space Nine - S01E01 - Emissary.mkv',
    "/tv/Hell's Kitchen/Season 1/Hells.Kitchen.US.S01E01.720p.HDTV.mkv",
    '/tv/The Late Late Show with Craig Ferguson/2012/Craig.Ferguson.2012.04.04.Guest.mp4',
    '/tv/Murdoch Mysteries/Murdoch.Mysteries.S05.1080p.BluRay.x264-aAF/aaf-murdoch.mysteries.s05e01.1080p.bluray.x264.mkv',
    '/tv/Home Improvement 1991-1999 DVD Remux NTSC/Season 1/Home Improvement 1991-1999 DVD Remux NTSC S01E01 Pilot.mkv',
  ])('a shortened, longer, regional or abbreviated name of the show is no mismatch: %s', (file) => {
    expect(reasons(resolveEpisode(file, LIBRARY_ROOT).notes)).not.toContain(CinemaNameReason.SHOW_PREFIX_MISMATCH)
  })

  test('a year folder is not a folder the prefix can name', () => {
    const resolved = resolveEpisode('/tv/The Late Show with Jay Leno/1992/Tonight Show with Jay Leno 05-25-1992 First Show.mp4', LIBRARY_ROOT)

    expect(resolved.show.title).toBe('The Late Show with Jay Leno')
    expect(reasons(resolved.notes)).toEqual([CinemaNameReason.SHOW_PREFIX_MISMATCH])
  })

  test('a prefix naming the plain folder the file is in is no mismatch', () => {
    const resolved = resolveEpisode('/tv/MasterClass/Alice Waters Teaches Cooking/Alice Waters Teaches Cooking S29E01 Intro.mkv', LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 29, episode: 1 })
    expect(resolved.notes).toEqual([])
  })

  test('only episodes are checked: an extra named for its kind is no mismatch', () => {
    const resolved = resolveEpisode('/tv/Better Call Saul/Better.Call.Saul.S05.Extras.1080p/Deleted.Scenes.Ep1.Title.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.EXTRA)
    expect(reasons(resolved.notes)).not.toContain(CinemaNameReason.SHOW_PREFIX_MISMATCH)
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

  test('a season pack below a folder of another name is only the season', () => {
    const resolved = resolveEpisode('/tv/Kids/Show.Name.S01.1080p/Show.Name.S01E01.1080p.mkv', LIBRARY_ROOT)

    expect(resolved.show.title).toBe('Kids')
    expect(resolved.showFolder).toBe('/tv/Kids')
    expect(resolved.seasonFolder).toBe('/tv/Kids/Show.Name.S01.1080p')
    expect(reasons(resolved.notes)).toContain(CinemaNameReason.SHOW_PREFIX_MISMATCH)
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
    expect(first.showYearHint).toBe(2017)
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

  test('Mr. Bean\'s code-only episode files have no title', () => {
    expect(resolveEpisode(`${MR_BEAN}/S01/S01E01.mp4`, LIBRARY_ROOT).title).toBeUndefined()
  })
})

describe('resolveEpisode: SpongeBob SquarePants', () => {
  const SPONGEBOB = '/tv/SpongeBob SquarePants'

  test('a dotted name with a spaced title before dotted release tags', () => {
    const resolved = resolveEpisode(`${SPONGEBOB}/Season 8/SpongeBob SquarePants.S08E01.That Sinking Feeling.DVDRip.x264-HANDJOB.mkv`, LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 8, episode: 1, title: 'That Sinking Feeling' })
    expect(resolved.show.title).toBe('SpongeBob SquarePants')
    expect(resolved.notes).toEqual([])
  })

  test('a dash glued to the marker, with the show name repeated before the title', () => {
    const resolved = resolveEpisode(`${SPONGEBOB}/Season 3/SpongeBob SquarePants -S03E19 - SpongeBob SquarePants - Chocolate With Nuts.mkv`, LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 3, episode: 19, title: 'Chocolate With Nuts' })
    expect(resolved.notes).toEqual([])
  })

  test('a title that only mentions the show keeps it', () => {
    const resolved = resolveEpisode(`${SPONGEBOB}/Season 8/SpongeBob SquarePants -S08E27 - Square Roots The Story Of Spongebob Squarepants.mkv`, LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 8, episode: 27, title: 'Square Roots The Story Of Spongebob Squarepants' })
  })

  test('a misspelled show prefix still places the episode, with no note', () => {
    const resolved = resolveEpisode(`${SPONGEBOB}/Season 10/SpongBob Squarepants -S10E01 - Extreme Spots .mp4`, LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 10, episode: 1, title: 'Extreme Spots' })
    expect(resolved.show.title).toBe('SpongeBob SquarePants')
    expect(resolved.notes).toEqual([])
  })

  test('a title starting with a number is not an episode range', () => {
    const resolved = resolveEpisode(`${SPONGEBOB}/Season 5/SpongeBob SquarePants - S05E37 - 20,000 Patties Under The Sea.mkv`, LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 5, episode: 37, title: '20,000 Patties Under The Sea' })
    expect(resolved.endEpisode).toBeUndefined()
  })

  test('the Shorts folder holds show extras', () => {
    const resolved = resolveEpisode(`${SPONGEBOB}/Shorts/Balloons.mkv`, LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.EXTRA, extraType: CinemaExtraType.SHORT, extraTitle: 'Balloons' })
    expect(resolved.show.title).toBe('SpongeBob SquarePants')
    expect(resolved.showFolder).toBe(SPONGEBOB)
    expect(resolved.seasonFolder).toBeNull()
  })
})

describe('resolveEpisode: extras folders of one type', () => {
  test.each([
    ['Behind The Scenes', CinemaExtraType.BEHIND_THE_SCENES],
    ['Deleted Scenes', CinemaExtraType.DELETED_SCENE],
    ['Featurettes', CinemaExtraType.FEATURETTE],
    ['Interviews', CinemaExtraType.INTERVIEW],
    ['Scenes', CinemaExtraType.SCENE],
    ['shorts', CinemaExtraType.SHORT],
    ['Trailers', CinemaExtraType.TRAILER],
    ['Other', CinemaExtraType.OTHER],
  ])('a %s folder in a season holds that season\'s extras of its type', (folder, type) => {
    const resolved = resolveEpisode(`/tv/Show Name/Season 01/${folder}/Something.mkv`, LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.EXTRA, season: 1, extraType: type, extraTitle: 'Something' })
    expect(resolved.show.title).toBe('Show Name')
  })

  test('a typed name in the file still wins over the folder', () => {
    const resolved = resolveEpisode('/tv/Show Name/Featurettes/Interview - The Cast.mkv', LIBRARY_ROOT)

    expect(resolved).toMatchObject({ extraType: CinemaExtraType.INTERVIEW, extraTitle: 'The Cast' })
  })

  test('at the library root it is a show like any other', () => {
    const resolved = resolveEpisode('/tv/Shorts/Shorts - S01E01.mkv', LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.show.title).toBe('Shorts')
  })
})

describe('resolveEpisode: the show year', () => {
  test('a season pack under a yearless show folder hints its year, and the show stays keyed by the folder', () => {
    const resolved = resolveEpisode('/tv/Show Name/Show.Name.2005.S02.720p.HDTV/Show.Name.S02E01.720p.HDTV.mkv', LIBRARY_ROOT)

    expect(resolved.show).toMatchObject({ title: 'Show Name', year: null })
    expect(resolved.showYearHint).toBe(2005)
  })

  test('so does the file name, when its prefix names the show', () => {
    expect(resolveEpisode('/tv/Show Name/Season 01/Show Name (2005) - S01E01 - Pilot.mkv', LIBRARY_ROOT).showYearHint).toBe(2005)
    expect(resolveEpisode('/tv/Show Name/Show.Name.2005.S01E01.Pilot.1080p.mkv', LIBRARY_ROOT).showYearHint).toBe(2005)
  })

  test('but not when the prefix names something else', () => {
    expect(resolveEpisode('/tv/Show Name/Season 01/Other Show (2005) - S01E01.mkv', LIBRARY_ROOT).showYearHint).toBeUndefined()
  })

  test('the show folder\'s own year needs no hint', () => {
    const resolved = resolveEpisode('/tv/Show Name (2005)/Season 01/Show Name (2006) - S01E01.mkv', LIBRARY_ROOT)

    expect(resolved.show.year).toBe(2005)
    expect(resolved.showYearHint).toBeUndefined()
  })

  test('an extra beside the yearless episodes is the same show', () => {
    const extra = resolveEpisode('/tv/Mindhunter/Extras/Inside the Episode.mkv', LIBRARY_ROOT)
    const episode = resolveEpisode(
      '/tv/Mindhunter/Mindhunter (2017) S01 (1080p NF WEB-DL H265 SDR DDP 5.1 English - HONE)/Mindhunter (2017) S01E01 (1080p NF WEB-DL H265 SDR DDP 5.1 English - HONE).mkv',
      LIBRARY_ROOT,
    )

    expect(extra.show).toMatchObject({ title: episode.show.title, year: episode.show.year })
  })
})

describe('parseEpisodeName: separators and labels', () => {
  test('a dash glued to the marker', () => {
    expect(parseEpisodeName('SpongBob Squarepants -S10E01 - Extreme Spots')).toMatchObject({
      season: 10,
      episode: 1,
      title: 'Extreme Spots',
      showPrefix: 'SpongBob Squarepants',
    })
  })

  test('an underscore standing in for a colon is read as one', () => {
    expect(parseEpisodeName('SpongeBob SquarePants.S08E18.Legends of Bikini Bottom_ Sponge-Cano.DVDRip.x264-HANDJOB').title)
      .toBe('Legends of Bikini Bottom: Sponge-Cano')
    expect(parseEpisodeName('Show Name - S01E01 - Part One_ The Beginning').title).toBe('Part One: The Beginning')
    expect(parseEpisodeName('SpongeBob SquarePants.S08E03.Hide and Then What Happens_.DVDRip.x264-HANDJOB').title)
      .toBe('Hide and Then What Happens')
  })

  test('a spaced range needs the E', () => {
    expect(parseEpisodeName('Show Name - S01E05 - E06')).toMatchObject({ episode: 5, endEpisode: 6 })
    expect(parseEpisodeName('Show Name - S01E05 - 1984')).toMatchObject({ episode: 5, title: '1984' })
    expect(parseEpisodeName('Show Name - S01E05 - 1984').endEpisode).toBeUndefined()
  })

  test('a bracketed release group after release tags is not a version label', () => {
    const parsed = parseEpisodeName('Show.Name.S01E05.The.Title.1080p.WEB-DL.x264 [GROUP]')

    expect(parsed).toMatchObject({ season: 1, episode: 5, title: 'The Title' })
    expect(parsed.versionLabel).toBeUndefined()
    expect(parseEpisodeName('Show Name - S01E05 - Title (1080p WEB-DL x265 - HONE) [TAoE]').versionLabel).toBeUndefined()
  })

  test('a bracketed release tag after release tags is still a version label', () => {
    expect(parseEpisodeName('Show.Name.S01E05.1080p.WEB-DL [4K HDR]').versionLabel).toBe('4K HDR')
  })
})

describe('episodeTitleFromTag', () => {
  test('a plain title', () => {
    expect(episodeTitleFromTag('The Tearing')).toBe('The Tearing')
    expect(episodeTitleFromTag('  Pilot ')).toBe('Pilot')
  })

  test('a tag that is only the file\'s name has no title', () => {
    expect(episodeTitleFromTag('Mindhunter (2017) S01E01 (1080p) ')).toBeUndefined()
    expect(episodeTitleFromTag('S01E01')).toBeUndefined()
    expect(episodeTitleFromTag('   ')).toBeUndefined()
    expect(episodeTitleFromTag(undefined)).toBeUndefined()
  })

  test('the title after a marker is kept', () => {
    expect(episodeTitleFromTag('ReBoot - S01E01 - The Tearing')).toBe('The Tearing')
  })
})

describe('resolveEpisode: the show is the folder in the library root', () => {
  const show = (resolved: ReturnType<typeof resolveEpisode>) => ({ title: resolved.show?.title, year: resolved.show?.year })

  test('a complete pack below the show folder', () => {
    const resolved = resolveEpisode('/tv/King of the Hill/King of the Hill Complete DVD Remux/13x20 - To Sirloin With Love.mp4', LIBRARY_ROOT)

    expect(show(resolved)).toEqual({ title: 'King of the Hill', year: null })
    expect(resolved.showFolder).toBe('/tv/King of the Hill')
    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 13, episode: 20, title: 'To Sirloin With Love' })
  })

  test('season folders inside a complete pack inside the show folder', () => {
    const pack = '/tv/Frasier/Frasier.COMPLETE.S01-S11.480p.720p.AMZN.WEB-DL.x265-HETeam'
    const resolved = resolveEpisode(`${pack}/Season 10/Frasier.S10E24.720p.AMZN.WEB-DL.x265-HETeam.mkv`, LIBRARY_ROOT)

    expect(show(resolved)).toEqual({ title: 'Frasier', year: null })
    expect(resolved.showFolder).toBe('/tv/Frasier')
    expect(resolved.seasonFolder).toBe(`${pack}/Season 10`)
    expect(resolved).toMatchObject({ season: 10, episode: 24 })
    expect(resolved.notes).toEqual([])
  })

  test('one show across every season pack', () => {
    const first = resolveEpisode('/tv/The Amazing Race/The.Amazing.Race.S.01/The.Amazing.Race.S01E13.DVDRIP.XviD-GOTHiC.avi', LIBRARY_ROOT)
    const later = resolveEpisode('/tv/The Amazing Race/The.Amazing.Race.S.31/The.Amazing.Race.S31E01.mkv', LIBRARY_ROOT)

    for (const resolved of [first, later]) {
      expect(show(resolved)).toEqual({ title: 'The Amazing Race', year: null })
      expect(resolved.showFolder).toBe('/tv/The Amazing Race')
      expect(resolved.notes).toEqual([])
    }
    expect(first).toMatchObject({ season: 1, episode: 13, seasonFolder: '/tv/The Amazing Race/The.Amazing.Race.S.01' })
    expect(later).toMatchObject({ season: 31, episode: 1, seasonFolder: '/tv/The Amazing Race/The.Amazing.Race.S.31' })
  })

  test('dotted season folders inside a release folder', () => {
    const release = '/tv/The Drew Carey Show/The.Drew.Carey.Show.1995.SDTVrip'
    const resolved = resolveEpisode(`${release}/Season.3/The.Drew.Carey.Show.S03E28.My.Best.Friend's.Wedding.mkv`, LIBRARY_ROOT)

    expect(show(resolved)).toEqual({ title: 'The Drew Carey Show', year: null })
    expect(resolved.showYearHint).toBe(1995)
    expect(resolved.showFolder).toBe('/tv/The Drew Carey Show')
    expect(resolved.seasonFolder).toBe(`${release}/Season.3`)
    expect(resolved).toMatchObject({ season: 3, episode: 28, title: "My Best Friend's Wedding" })
  })

  test('a release folder per episode is never a show', () => {
    const resolved = resolveEpisode(
      '/tv/COPS/Cops S01-S28/Season 28/Cops.S28E04.720p.HDTV.x264-GROUP/Cops.S28E04.720p.HDTV.x264-GROUP.mkv',
      LIBRARY_ROOT,
    )

    expect(show(resolved)).toEqual({ title: 'COPS', year: null })
    expect(resolved.showFolder).toBe('/tv/COPS')
    expect(resolved.seasonFolder).toBe('/tv/COPS/Cops S01-S28/Season 28')
    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 28, episode: 4 })
    expect(resolved.notes).toEqual([])
  })

  test('a release-named folder in the library root, cleaned', () => {
    const root = '/tv/24 S01-09 br 10bit hevc-d3g'
    const resolved = resolveEpisode(`${root}/24 S03/24.S03E24.BluRay.10Bit.1080p.DD5.1.H265-d3g.mkv`, LIBRARY_ROOT)

    expect(show(resolved)).toEqual({ title: '24', year: null })
    expect(resolved.showFolder).toBe(root)
    expect(resolved.seasonFolder).toBe(`${root}/24 S03`)
    expect(resolved).toMatchObject({ season: 3, episode: 24 })
  })

  test('a range of years and DVD tags in the library root', () => {
    const resolved = resolveEpisode(
      '/tv/Home Improvement 1991-1999 DVD Remux NTSC MPEG2 AC3 2.0-Rmp4L/Season 1/Home Improvement 1991-1999 DVD Remux NTSC MPEG2 AC3 2.0 S01E24 Stereo-Typical.mkv',
      LIBRARY_ROOT,
    )

    expect(show(resolved)).toEqual({ title: 'Home Improvement', year: 1991 })
    expect(resolved).toMatchObject({ season: 1, episode: 24, title: 'Stereo-Typical' })
  })

  test('folders named for years are never shows', () => {
    const resolved = resolveEpisode('/tv/Late Night with Conan O\'Brien/1998/Late Night with Conan O\'Brien - S06E01.mkv', LIBRARY_ROOT)

    expect(show(resolved)).toEqual({ title: 'Late Night with Conan O\'Brien', year: null })
    expect(resolved.showFolder).toBe('/tv/Late Night with Conan O\'Brien')
  })

  test('a folder for a regional version is never a show', () => {
    const resolved = resolveEpisode("/tv/Hell's Kitchen/Hells Kitchen US/Season 05/Hells Kitchen US - S05E01.mkv", LIBRARY_ROOT)

    expect(show(resolved)).toEqual({ title: "Hell's Kitchen", year: null })
    expect(resolved).toMatchObject({ season: 5, episode: 1 })
  })

  test('a show folder with a year or a region keeps them', () => {
    expect(show(resolveEpisode('/tv/Cosmos (1980)/Season 1/Cosmos - S01E01.mkv', LIBRARY_ROOT))).toEqual({ title: 'Cosmos', year: 1980 })
    expect(show(resolveEpisode('/tv/Big Brother (US)/Season 20/Big Brother - S20E01.mkv', LIBRARY_ROOT)).title).toBe('Big Brother (US)')
  })

  test('season folders below the show in every spelling', () => {
    const season = (folder: string) => resolveEpisode(`/tv/Show Name/${folder}/Show Name - S02E01.mkv`, LIBRARY_ROOT)

    for (const folder of ['Season 02', 'Season.2', 'S02', 'Series 2', 'The Man Show season 2', 'Show.Name.S02.1080p']) {
      const resolved = season(folder)
      expect(show(resolved)).toEqual({ title: 'Show Name', year: null })
      expect(resolved.seasonFolder).toBe(`/tv/Show Name/${folder}`)
      expect(resolved.notes).toEqual([])
    }
  })

  test('a show named Extras', () => {
    const resolved = resolveEpisode(
      '/tv/Extras/Extras (2005) S01 (1080p Webrip x265 10bit AC3 2.0 - DNU) [TAoE]/Extras (2005) S01E06 Patrick Stewart (1080p Webrip x265 10bit AC3 2.0 - DNU) [TAoE].mkv',
      LIBRARY_ROOT,
    )

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(show(resolved)).toEqual({ title: 'Extras', year: null })
    expect(resolved.showYearHint).toBe(2005)
    expect(resolved).toMatchObject({ season: 1, episode: 6 })
  })

  test('extras below a season pack inside a release folder', () => {
    const resolved = resolveEpisode('/tv/Show Name/Show.Name.Complete.Series.1080p/Season 01/Extras/Deleted Scene - Airport.mkv', LIBRARY_ROOT)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.EXTRA, season: 1, extraType: CinemaExtraType.DELETED_SCENE })
    expect(resolved.showFolder).toBe('/tv/Show Name')
  })

  test('a season folder in the library root has no show', () => {
    const resolved = resolveEpisode('/tv/Season 01/S01E01.mkv', LIBRARY_ROOT)

    expect(resolved.show).toBeNull()
    expect(reasons(resolved.notes)).toEqual([CinemaNameReason.NO_SHOW_FOLDER])
  })
})

describe('resolveEpisode: Library folders', () => {
  const grouping = (folder: string) => ({ path: folder, isShowFolder: false })
  const showFolder = (folder: string) => ({ path: folder, isShowFolder: true })

  test('the show is the folder below a Library on a grouping folder', () => {
    const resolved = resolveEpisode('/tv/Kids/Some Show/Season 1/Some Show - S01E02.mkv', LIBRARY_ROOT, [grouping('/tv/Kids')])

    expect(resolved.show.title).toBe('Some Show')
    expect(resolved.showFolder).toBe('/tv/Kids/Some Show')
    expect(resolved.seasonFolder).toBe('/tv/Kids/Some Show/Season 1')
    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 1, episode: 2 })
    expect(resolved.notes).toEqual([])
  })

  test('a Library folder with a trailing separator', () => {
    const resolved = resolveEpisode('/tv/Kids/Some Show/Season 1/S01E01.mkv', '/tv/', [grouping('/tv/Kids/')])
    expect(resolved.showFolder).toBe('/tv/Kids/Some Show')
  })

  test('a season pack directly in a grouping folder is the show and the season', () => {
    const resolved = resolveEpisode('/tv/Kids/Show.Name.S01.1080p/Show.Name.S01E01.1080p.mkv', LIBRARY_ROOT, [grouping('/tv/Kids')])

    expect(resolved.show.title).toBe('Show Name')
    expect(resolved.showFolder).toBe('/tv/Kids/Show.Name.S01.1080p')
    expect(resolved.seasonFolder).toBe('/tv/Kids/Show.Name.S01.1080p')
    expect(resolved.notes).toEqual([])
  })

  test('without a Library below the TV share the show is the folder in the share', () => {
    const file = '/tv/Frasier/Frasier.COMPLETE.S01-S11/Season 10/Frasier.S10E24.720p.mkv'

    for (const folders of [[], [grouping('/tv')], [grouping('/tv/')]]) {
      const resolved = resolveEpisode(file, LIBRARY_ROOT, folders)
      expect(resolved.show.title).toBe('Frasier')
      expect(resolved.showFolder).toBe('/tv/Frasier')
    }
  })

  test('a Library on a show folder keeps it the show', () => {
    const libraries = [showFolder('/tv/Frasier')]
    const pack = resolveEpisode('/tv/Frasier/Frasier.COMPLETE.S01-S11/Season 10/Frasier.S10E24.720p.mkv', LIBRARY_ROOT, libraries)
    const loose = resolveEpisode('/tv/Frasier/Frasier - S01E01.mkv', LIBRARY_ROOT, libraries)
    const bonus = resolveEpisode('/tv/Frasier/Bonus/Frasier - S01E99.mkv', LIBRARY_ROOT, libraries)

    for (const resolved of [pack, loose, bonus]) {
      expect(resolved.show.title).toBe('Frasier')
      expect(resolved.showFolder).toBe('/tv/Frasier')
    }
    expect(pack).toMatchObject({ season: 10, episode: 24, seasonFolder: '/tv/Frasier/Frasier.COMPLETE.S01-S11/Season 10' })
  })

  test('a Library on a show folder inside a grouping folder', () => {
    const resolved = resolveEpisode('/tv/Kids/Bluey/Season 1/Bluey - S01E01.mkv', LIBRARY_ROOT, [showFolder('/tv/Kids/Bluey')])

    expect(resolved.show.title).toBe('Bluey')
    expect(resolved.showFolder).toBe('/tv/Kids/Bluey')
  })

  test('the deepest Library folder holding the file wins, in any order', () => {
    const libraries = [grouping('/tv/Kids/Cartoons'), grouping('/tv/Kids'), showFolder('/tv/Kids/Cartoons/Bluey')]

    expect(resolveEpisode('/tv/Kids/Cartoons/Bluey/Season 1/S01E01.mkv', LIBRARY_ROOT, libraries).showFolder).toBe('/tv/Kids/Cartoons/Bluey')
    expect(resolveEpisode('/tv/Kids/Cartoons/Arthur/Season 1/S01E01.mkv', LIBRARY_ROOT, libraries).showFolder).toBe('/tv/Kids/Cartoons/Arthur')
    expect(resolveEpisode('/tv/Kids/Some Show/Season 1/S01E01.mkv', LIBRARY_ROOT, libraries).showFolder).toBe('/tv/Kids/Some Show')
    expect(resolveEpisode('/tv/Frasier/Season 1/S01E01.mkv', LIBRARY_ROOT, libraries).showFolder).toBe('/tv/Frasier')
  })

  test('Library folders outside the TV share, or not holding the file, are ignored', () => {
    const libraries = [grouping('/movies/Kids'), grouping('/tvshows/Kids'), grouping('/music'), grouping('/tv/Kid'), grouping('/tv/Kids/Other')]
    const resolved = resolveEpisode('/tv/Kids/Some Show/Season 1/S01E01.mkv', LIBRARY_ROOT, libraries)

    expect(resolved.showFolder).toBe('/tv/Kids')
  })

  test('a Library on a season or extras folder never becomes the show', () => {
    const libraries = [grouping('/tv/Kids'), showFolder('/tv/Kids/Bluey/Season 1'), grouping('/tv/Kids/Bluey/Extras')]

    expect(resolveEpisode('/tv/Kids/Bluey/Season 1/S01E01.mkv', LIBRARY_ROOT, libraries).showFolder).toBe('/tv/Kids/Bluey')
    const extra = resolveEpisode('/tv/Kids/Bluey/Extras/Behind the Scenes.mkv', LIBRARY_ROOT, libraries)
    expect(extra.showFolder).toBe('/tv/Kids/Bluey')
    expect(extra.role).toBe(CinemaVideoRole.EXTRA)
  })

  test('a season folder directly in a grouping folder has no show', () => {
    const resolved = resolveEpisode('/tv/Kids/Season 01/S01E01.mkv', LIBRARY_ROOT, [grouping('/tv/Kids')])

    expect(resolved.show).toBeNull()
    expect(reasons(resolved.notes)).toEqual([CinemaNameReason.NO_SHOW_FOLDER])
  })
})

describe('isShowFolderListing', () => {
  const folder = (name: string) => ({ name, isDirectory: true })
  const file = (name: string) => ({ name, isDirectory: false })

  test('a folder holding season folders, its own season packs or episode files is a show', () => {
    expect(isShowFolderListing('Frasier', [folder('Season 1'), folder('Season 2')])).toBe(true)
    expect(isShowFolderListing('Taskmaster', [folder('Series 1')])).toBe(true)
    expect(isShowFolderListing('Frasier', [folder('Specials')])).toBe(true)
    expect(isShowFolderListing('Frasier', [folder('Frasier.S01.1080p.WEB-DL')])).toBe(true)
    expect(isShowFolderListing('Frasier (1993)', [folder('Frasier.1993.S01.1080p')])).toBe(true)
    expect(isShowFolderListing('Frasier', [file('Frasier - S01E01.mkv'), file('Frasier - S01E01.srt')])).toBe(true)
  })

  test('a folder holding shows is a grouping folder', () => {
    expect(isShowFolderListing('Kids', [folder('Bluey'), folder('Arthur (1996)'), file('folder.jpg')])).toBe(false)
    expect(isShowFolderListing('Kids', [folder('Bluey.S01.1080p'), folder('Arthur.S02.720p')])).toBe(false)
    expect(isShowFolderListing('Kids', [file('Bluey - S01E01.srt'), file('notes.txt')])).toBe(false)
    expect(isShowFolderListing('Kids', [])).toBe(false)
  })

  test('a whole-show pack holding season folders is a show', () => {
    expect(isShowFolderListing('Frasier.COMPLETE.S01-S11.720p', [folder('Season 1')])).toBe(true)
  })
})

describe('parseSeasonFolder: spelled numbers', () => {
  test('a season number may be spelled out', () => {
    expect(parseSeasonFolder('Season One')).toBe(1)
    expect(parseSeasonFolder('season twelve')).toBe(12)
    expect(parseSeasonFolder('Season Twenty')).toBe(20)
  })

  test('a season pack may spell its season', () => {
    expect(parseReleaseFolder('Reading.Rainbow.Season.Five')).toMatchObject({ show: { title: 'Reading Rainbow' }, season: 5 })
  })
})

describe('resolveEpisode: season folders with more in their name', () => {
  test('release tags glued to a season folder', () => {
    expect(resolveEpisode('/tv/BattleBots/Season 02-TVRip-XviD-IPT/BattleBots S02E01.avi', LIBRARY_ROOT).seasonFolder)
      .toBe('/tv/BattleBots/Season 02-TVRip-XviD-IPT')
    expect(resolveEpisode('/tv/Sunny/S06 1080p Bluray/Sunny.S06E01.mkv', LIBRARY_ROOT).seasonFolder).toBe('/tv/Sunny/S06 1080p Bluray')
  })

  test('a season in brackets after a title', () => {
    const resolved = resolveEpisode('/tv/Radio Active/Radio Active (S1)/Radio Active (S. 1, Ep. 10) - Teens.mp4', LIBRARY_ROOT)
    expect(resolved.seasonFolder).toBe('/tv/Radio Active/Radio Active (S1)')
    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 1, episode: 10, title: 'Teens' })
  })

  test('a season folder is never a word that only starts like one', () => {
    expect(resolveEpisode('/tv/Show/Season Finale/Show - S02E10.mkv', LIBRARY_ROOT).seasonFolder).toBeNull()
  })
})

describe('parseEpisodeName: markers in brackets', () => {
  test('a marker in parentheses', () => {
    expect(parseEpisodeName('Frasier (S01E24) The Show Where Sam Shows Up'))
      .toMatchObject({ season: 1, episode: 24, title: 'The Show Where Sam Shows Up', showPrefix: 'Frasier' })
  })

  test('a spelled-out marker in parentheses', () => {
    expect(parseEpisodeName('Radio Active (S. 1, Ep. 26) - Teens')).toMatchObject({ season: 1, episode: 26, title: 'Teens' })
  })

  test('a marker in square brackets', () => {
    expect(parseEpisodeName('Big Wolf On Campus [S2E09] 101 Damnations')).toMatchObject({ season: 2, episode: 9, title: '101 Damnations' })
    expect(parseEpisodeName('Show Name [S2E09]')).toMatchObject({ season: 2, episode: 9 })
  })

  test('a bracket holding anything else is no marker', () => {
    expect(parseEpisodeName('Show Name (2005) Pilot')).toMatchObject({ season: null, episode: null })
  })

  test('a tag glued to the end of a marker', () => {
    expect(parseEpisodeName('S01E04[S].Christmas.Road.Trip.Three.Unwise.Men.1080p.HDTV.H264-LiNKLE'))
      .toMatchObject({ season: 1, episode: 4, title: 'Christmas Road Trip Three Unwise Men' })
  })
})

describe('parseEpisodeName: multi-episode files', () => {
  test('a run of joined markers is one file of several episodes', () => {
    expect(parseEpisodeName("Dexter's.Laboratory.S02E009_S02E010_S02E011.Hunger.Strikes.1080p.HMAX.WEB-DL"))
      .toMatchObject({ season: 2, episode: 9, endEpisode: 11, title: 'Hunger Strikes' })
    expect(parseEpisodeName('Avatar.The.Last.Airbender.S03E18E19E20E21.Sozins.Comet.1080p.AMZN.WEB-DL'))
      .toMatchObject({ season: 3, episode: 18, endEpisode: 21, title: 'Sozins Comet' })
    expect(parseEpisodeName('Show Name - S01E01-E02-E03 - Title')).toMatchObject({ season: 1, episode: 1, endEpisode: 3, title: 'Title' })
  })

  test('a run across two seasons keeps its first episode', () => {
    const parsed = parseEpisodeName('Star.Trek.The.Next.Generation.S03E26S04E01.The.Best.Of.Both.Worlds.BluRay.10Bit.1080p')
    expect(parsed).toMatchObject({ season: 3, episode: 26, title: 'The Best Of Both Worlds' })
    expect(parsed.endEpisode).toBeUndefined()
  })

  test('markers apart from each other are still not a run', () => {
    expect(parseEpisodeName('S1E1 Podcast - S01E03')).toMatchObject({ season: 1, episode: 3 })
    expect(parseEpisodeName('S1E1 Podcast - S01E03').endEpisode).toBeUndefined()
  })
})

describe('parseEpisodeName: lettered segments', () => {
  test('a letter after the marker is a part of the episode', () => {
    expect(parseEpisodeName('MASH.S04E01a.Welcome.to.Korea.Part.1.1080p.AMZN.WEB-DL'))
      .toMatchObject({ season: 4, episode: 1, partNumber: 1, title: 'Welcome to Korea Part 1' })
    expect(parseEpisodeName("SpongeBob SquarePants - S10E23B - Sandy's Vacation in Ruins"))
      .toMatchObject({ season: 10, episode: 23, partNumber: 2, title: "Sandy's Vacation in Ruins" })
    expect(parseEpisodeName('Cops s1e14b')).toMatchObject({ season: 1, episode: 14, partNumber: 2 })
  })

  test('a word after the marker is no segment', () => {
    expect(parseEpisodeName('Show Name - S01E05abc')).toMatchObject({ season: null, episode: null })
  })
})

describe('resolveEpisode: an episode marker with no season', () => {
  test('E01 is season 1 without a season folder', () => {
    expect(resolveEpisode('/tv/Planet Earth/Planet.Earth.E01.From.Pole.to.Pole.1080i.BluRay.REMUX.mkv', LIBRARY_ROOT))
      .toMatchObject({ role: CinemaVideoRole.FEATURE, season: 1, episode: 1, title: 'From Pole to Pole' })
    expect(resolveEpisode('/tv/Band of Brothers/Band.Of.Brothers.E02.2001.1080p.BluRay.mkv', LIBRARY_ROOT))
      .toMatchObject({ role: CinemaVideoRole.FEATURE, season: 1, episode: 2 })
    expect(resolveEpisode('/tv/Band of Brothers/Band.Of.Brothers.E02.2001.1080p.BluRay.mkv', LIBRARY_ROOT).title).toBeUndefined()
  })

  test('the season folder gives E01 its season', () => {
    expect(resolveEpisode('/tv/Show/Season 2/Show.E03.Title.mkv', LIBRARY_ROOT)).toMatchObject({ season: 2, episode: 3, title: 'Title' })
  })
})

describe('resolveEpisode: episodes named by air date', () => {
  test('YYYY-MM-DD is the season of its year, numbered by the date', () => {
    const resolved = resolveEpisode(
      "/tv/Late Night with Conan O'Brien/1998/Late Night with Conan O'Brien - 1998-01-02 - Nicholas Turturro, Joey Lauren Adams.avi",
      LIBRARY_ROOT,
    )
    expect(resolved).toMatchObject({
      role: CinemaVideoRole.FEATURE,
      season: 1998,
      episode: 19980102,
      airDate: '1998-01-02',
      title: 'Nicholas Turturro, Joey Lauren Adams',
    })
    expect(resolved.notes).toEqual([])
  })

  test('a season folder keeps the episode in its season', () => {
    const resolved = resolveEpisode(
      '/tv/The Late Late Show with Craig Ferguson/Season 10/craig.ferguson.2014.01.06.kathy.griffin.hdtv.x264-2hd.mp4',
      LIBRARY_ROOT,
    )
    expect(resolved).toMatchObject({ season: 10, episode: 20140106, airDate: '2014-01-06', title: 'kathy griffin' })
    expect(reasons(resolved.notes)).not.toContain(CinemaNameReason.SEASON_FOLDER_MISMATCH)
  })

  test('a date with nothing after it is the title', () => {
    expect(resolveEpisode('/tv/The Late Late Show with Craig Ferguson/Season 1/Craig.Ferguson.2005.01.03.mp4', LIBRARY_ROOT))
      .toMatchObject({ season: 1, episode: 20050103, title: '2005-01-03' })
  })

  test('MM-DD-YYYY', () => {
    expect(resolveEpisode(
      '/tv/The Tonight Show with Jay Leno/Tonight Show with Jay Leno 05-29-1992 (Mel Gibson, Molly Ivins, Kathleen Battle).mp4',
      LIBRARY_ROOT,
    )).toMatchObject({ season: 1992, episode: 19920529, airDate: '1992-05-29', title: 'Mel Gibson, Molly Ivins, Kathleen Battle' })
  })

  test('an impossible date is no date', () => {
    expect(resolveEpisode('/tv/Show/Show.2014.13.45.mp4', LIBRARY_ROOT).role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolveEpisode('/tv/Show/Show.2014.02.30.mp4', LIBRARY_ROOT).role).toBe(CinemaVideoRole.UNSORTED)
  })

  test('a day written with one digit', () => {
    expect(resolveEpisode('/tv/The Late Late Show with Craig Ferguson/2012/Craig.Ferguson.2012.04.4.Jeffrey.Tambor.&.The.Lumineers.mp4', LIBRARY_ROOT))
      .toMatchObject({ role: CinemaVideoRole.FEATURE, season: 2012, episode: 20120404, airDate: '2012-04-04' })
  })

  test('a date with no separators, glued to the words around it', () => {
    const resolved = resolveEpisode(
      '/tv/The Late Show with Jay Leno/2011/The.Tonight.Show.With.Jay.Leno.2011.720p.July/jayleno20110719jennafischer-x264-hilswaltb.mkv',
      LIBRARY_ROOT,
    )
    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, season: 2011, episode: 20110719, airDate: '2011-07-19' })
    expect(resolveEpisode('/tv/Show/Show 20141345.mkv', LIBRARY_ROOT).role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolveEpisode('/tv/Show/Show 120110719.mkv', LIBRARY_ROOT).role).toBe(CinemaVideoRole.UNSORTED)
  })

  test('an episode marker beats a date', () => {
    expect(resolveEpisode('/tv/Show/Show - S01E05 - 2014-01-06.mkv', LIBRARY_ROOT)).toMatchObject({ season: 1, episode: 5, title: '2014-01-06' })
  })
})

describe('resolveEpisode: numbers the season folder confirms', () => {
  const resolve = (relative: string) => resolveEpisode(`/tv/${relative}`, LIBRARY_ROOT)

  test('NxNN between words', () => {
    expect(resolve('The Joy of Painting/The Joy of Painting With Bob Ross - Season 10 (720p WEBrip)/The Joy of Painting With Bob Ross 10x01 - Towering Peaks.mp4'))
      .toMatchObject({ role: CinemaVideoRole.FEATURE, season: 10, episode: 1, title: 'Towering Peaks' })
    expect(resolve('Peaky Blinders/Peaky.Blinders.S01.1080p.BluRay.x264-DON/1x02 Episode 2.mkv')).toMatchObject({ season: 1, episode: 2 })
    expect(resolve('Happy Days/Happy Days Season 6 DVDRip/6-23.Fonzies.Funeral.Part.2.avi'))
      .toMatchObject({ season: 6, episode: 23, title: 'Fonzies Funeral Part 2' })
    expect(resolve('Reading Rainbow/Reading.Rainbow.Season.Five/Reading.Rainbow.5.01.Tooth-Gnasher.Superflash.480p.WEB-DL.mkv'))
      .toMatchObject({ season: 5, episode: 1, title: 'Tooth-Gnasher Superflash' })
  })

  test('a marker glued to other letters', () => {
    expect(resolve('Murdoch Mysteries/Murdoch.Mysteries.S08.1080p.BluRay.x264-FLHD/flhd-mms08e01-1080p.mkv')).toMatchObject({ season: 8, episode: 1 })
    expect(resolve('The Wire/The.Wire.S04.1080p.BluRay.DD5.1.x264-CtrlHD/The.Wire.S0408.1080p.BluRay.DD5.1.x264-CtrlHD.mkv'))
      .toMatchObject({ season: 4, episode: 8 })
  })

  test('a number that starts with the season', () => {
    expect(resolve('The Amazing Race/The.Amazing.Race.S.26/the.amazing.race.2601.hdtv-lol.mp4')).toMatchObject({ season: 26, episode: 1 })
    expect(resolve('Bill Nye/Bill Nye the Science Guy Season 1/101 - Flight.avi')).toMatchObject({ season: 1, episode: 1, title: 'Flight' })
  })

  test('a bare episode number', () => {
    expect(resolve('The Outer Limits/SEASON 1/01. Sandkings.mkv')).toMatchObject({ season: 1, episode: 1, title: 'Sandkings' })
    expect(resolve('Metalocalypse/Season 1/02 Dethwater (1080p HD).mp4')).toMatchObject({ season: 1, episode: 2, title: 'Dethwater' })
    expect(resolve('Happy Days/HAPPY DAYS - SEASON 10/Happy Days 212 - Letting Go.avi')).toMatchObject({ season: 10, episode: 212, title: 'Letting Go' })
  })

  test('a number the season folder does not confirm stays unsorted', () => {
    expect(resolve('Show/Season 3/Show 1x05 - Title.mkv').role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolve('Show/Season 19/Show.1999.Special.mkv').role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolve('Show/Season 1/Making of 1080p.mkv').role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolve('Show/Season 1/Top 10 - Best Moments.mkv').role).toBe(CinemaVideoRole.UNSORTED)
  })

  test('a marker with a space after the E', () => {
    expect(resolve('Stargate SG-1 S01-S10 br 10bit ac3 hevc-d3g/Stargate SG1 S10/Stargate SG-1 S10E 20 BluRay 10Bit 1080p AC3 HEVC-d3g.mkv'))
      .toMatchObject({ role: CinemaVideoRole.FEATURE, season: 10, episode: 20 })
    expect(resolve('Show/Season 3/Show S01E 20 Title.mkv').role).toBe(CinemaVideoRole.UNSORTED)
  })
})

describe('resolveEpisode: numbers with no season folder', () => {
  const resolve = (relative: string) => resolveEpisode(`/tv/${relative}`, LIBRARY_ROOT)

  test('a numbered part at the start of the name is an episode of season 1', () => {
    expect(resolve('Taken/Taken (2002) DvdRip x264 (complete) multisub/1.Beyond the Sky.mkv'))
      .toMatchObject({ role: CinemaVideoRole.FEATURE, season: 1, episode: 1, title: 'Beyond the Sky' })
    expect(resolve('Taken/Taken (2002) DvdRip x264 (complete) multisub/10.Taken.mkv')).toMatchObject({ season: 1, episode: 10, title: 'Taken' })
    expect(resolve('Show/03 - Title.mkv')).toMatchObject({ season: 1, episode: 3, title: 'Title' })
  })

  test('a number after the show\'s name is an episode of season 1', () => {
    expect(resolve('Frozen Planet/BBC.Frozen.Planet.01.To.the.Ends.of.the.Earth.2011.BluRay.1080i.DTS-HD.MA.5.1.AVC.REMUX-FraMeSToR.mkv'))
      .toMatchObject({ role: CinemaVideoRole.FEATURE, season: 1, episode: 1, title: 'To the Ends of the Earth' })
    expect(resolve('Show Name/Show Name - 12.mkv')).toMatchObject({ season: 1, episode: 12 })
  })

  test('three digits after the show\'s name are the season and the episode', () => {
    expect(resolve('Goosebumps/Goosebumps - 101 - The Haunted Mask.mkv'))
      .toMatchObject({ role: CinemaVideoRole.FEATURE, season: 1, episode: 1, title: 'The Haunted Mask' })
    expect(resolve('Goosebumps/Goosebumps - 224 - Night of the Living Dummy III.mkv')).toMatchObject({ season: 2, episode: 24 })
  })

  test('a number that could be anything else stays unsorted', () => {
    const unsorted = [
      'Show/2 Fast 2 Furious.mkv',
      'Show/10.Cloverfield.Lane.2016.1080p.BluRay.mkv',
      'Show/101 - Title.mkv',
      'Show/Other Show - 101 - Title.mkv',
      'Show/Other Show - 05.mkv',
      'Show/Show - 100 - Title.mkv',
      'Show/Show - 720 - Title.mkv',
      'Show/Show.1080p.mkv',
      'Show/Show 5.1 Mix.mkv',
      'Show/Show 2008.mkv',
      '24/24 S01-09 br 10bit hevc-d3g/24-Redemption 2008 BluRay 10Bit 1080p DD5.1 H265-d3g.mkv',
    ]
    for (const relative of unsorted) {
      const resolved = resolve(relative)
      expect([relative, resolved.role]).toEqual([relative, CinemaVideoRole.UNSORTED])
      expect(reasons(resolved.notes)).toContain(CinemaNameReason.NO_EPISODE_MARKER)
    }
  })

  test('a season folder still decides', () => {
    expect(resolve('Show/Season 3/01. Title.mkv')).toMatchObject({ season: 3, episode: 1 })
    expect(resolve('Show/Season 3/Show - 101 - Title.mkv').role).toBe(CinemaVideoRole.FEATURE)
    expect(resolve('Show/Season 3/Show - 101 - Title.mkv')).toMatchObject({ season: 3, episode: 101 })
  })

  test('a library folder of shows is not made a show folder by a numbered file', () => {
    expect(isShowFolderListing('Kids', [{ name: '01. Title.mkv', isDirectory: false }])).toBe(false)
  })
})

describe('resolveEpisode: extras named like episodes', () => {
  test('sNNextraNN is an extra of that season', () => {
    expect(resolveEpisode('/tv/Star Trek DS9/Star Trek Deep Space Nine s01extra07 - Section 31 Hidden File 01 NTSC DVD x264 DD2.0-JCH.mkv', LIBRARY_ROOT))
      .toMatchObject({ role: CinemaVideoRole.EXTRA, season: 1, episode: null, extraType: CinemaExtraType.OTHER, extraTitle: 'Section 31 Hidden File 01' })
  })

  test('a season pack of extras is an extras folder of that season', () => {
    expect(resolveEpisode(
      '/tv/Better Call Saul/Better.Call.Saul.S05.Extras.1080p.BluRay.Remux.AVC.DD.2.0-PmP/Ethics.Training.with.Kim.Wexler.10.Decision.Making.mkv',
      LIBRARY_ROOT,
    )).toMatchObject({ role: CinemaVideoRole.EXTRA, season: 5, episode: null })
  })

  test('a season\'s extras folder named with the season', () => {
    expect(resolveEpisode('/tv/The Man Show/The Man Show Series 4/S4 Extras/Wheel.of.Destiny.Outtakes.DVDRip.XviD-TVV.avi', LIBRARY_ROOT))
      .toMatchObject({ role: CinemaVideoRole.EXTRA, season: 4, episode: null })
    expect(resolveEpisode('/tv/Show/Season 2 Extras/Gag Reel.mkv', LIBRARY_ROOT)).toMatchObject({ role: CinemaVideoRole.EXTRA, season: 2 })
  })
})
