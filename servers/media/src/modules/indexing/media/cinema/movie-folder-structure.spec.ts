import { describe, test, expect } from '@jest/globals'

import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import {
  deriveVersionLabel,
  isPlausibleYear,
  movieKey,
  parseMovieName,
  resolveMovie,
} from './movie-folder-structure'

const LIBRARY_ROOT = '/movies'

const noFeature = () => false
const hasFeature = () => true

const reasons = (notes: { reason: CinemaNameReason }[]) => notes.map((note) => note.reason)

describe('parseMovieName: the folder name', () => {
  test('Blade Runner 2049 (2017)', () => {
    const parsed = parseMovieName('Blade Runner 2049 (2017)')
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.year).toBe(2017)
    expect(parsed.notes).toEqual([])
  })

  test('Blade Runner 2049 [2017]', () => {
    const parsed = parseMovieName('Blade Runner 2049 [2017]')
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.year).toBe(2017)
  })

  test('2001 - A Space Odyssey (1968) keeps the number in the title', () => {
    const parsed = parseMovieName('2001 - A Space Odyssey (1968)')
    expect(parsed.title).toBe('2001 - A Space Odyssey')
    expect(parsed.year).toBe(1968)
  })

  test('brace identifier tags are read and removed from the title', () => {
    const parsed = parseMovieName('Blade Runner 2049 (2017) {imdb-tt1856101}')
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.year).toBe(2017)
    expect(parsed.ids.imdb).toBe('tt1856101')
  })

  test('tmdb and tvdb tags are read too', () => {
    const parsed = parseMovieName('Blade Runner 2049 (2017) {tmdb-335984} {tvdb-12345}')
    expect(parsed.ids.tmdb).toBe('335984')
    expect(parsed.ids.tvdb).toBe('12345')
  })

  test('no year still produces a movie, with a name-suspect note', () => {
    const parsed = parseMovieName('Blade Runner 2049')
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.year).toBeNull()
    expect(reasons(parsed.notes)).toContain(CinemaNameReason.NO_YEAR)
  })

  test('the year-prefix form is a title, not a year', () => {
    const parsed = parseMovieName('2017 - Blade Runner 2049')
    expect(parsed.title).toBe('2017 - Blade Runner 2049')
    expect(parsed.year).toBeNull()
    expect(reasons(parsed.notes)).toContain(CinemaNameReason.NO_YEAR)
  })

  test('a bare trailing year is part of the title', () => {
    const parsed = parseMovieName('Blade Runner 2049 2017')
    expect(parsed.title).toBe('Blade Runner 2049 2017')
    expect(parsed.year).toBeNull()
    expect(reasons(parsed.notes)).toContain(CinemaNameReason.NO_YEAR)
  })

  test('a year with no space in front of it is part of the title', () => {
    const parsed = parseMovieName('Blade Runner 2049(2017)')
    expect(parsed.title).toBe('Blade Runner 2049(2017)')
    expect(parsed.year).toBeNull()
    expect(reasons(parsed.notes)).toContain(CinemaNameReason.NO_YEAR)
  })
})

describe('parseMovieName: the file name', () => {
  test('an edition after the year', () => {
    const parsed = parseMovieName("Blade Runner 2049 (2017) - Director's Cut")
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.year).toBe(2017)
    expect(parsed.edition).toBe("Director's Cut")
  })

  test('a bracketed version label', () => {
    expect(parseMovieName('Blade Runner 2049 (2017) [4K HDR]').versionLabel).toBe('4K HDR')
    expect(parseMovieName('Blade Runner 2049 (2017) [1080p]').versionLabel).toBe('1080p')
  })

  test('[2160] is outside the year range, so it is a version label', () => {
    const parsed = parseMovieName('Blade Runner 2049 (2017) [2160]')
    expect(parsed.year).toBe(2017)
    expect(parsed.versionLabel).toBe('2160')
  })

  test('Blade Runner 2049 [2160] has no year and a version label', () => {
    const parsed = parseMovieName('Blade Runner 2049 [2160]')
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.year).toBeNull()
    expect(parsed.versionLabel).toBe('2160')
    expect(reasons(parsed.notes)).toContain(CinemaNameReason.NO_YEAR)
  })

  test('part numbers in every accepted spelling', () => {
    expect(parseMovieName('The Lord of the Rings (2001) - Part 1').partNumber).toBe(1)
    expect(parseMovieName('The Lord of the Rings (2001) - Part 2').partNumber).toBe(2)
    expect(parseMovieName('The Lord of the Rings (2001) - pt2').partNumber).toBe(2)
    expect(parseMovieName('The Lord of the Rings (2001) - CD-1').partNumber).toBe(1)
    expect(parseMovieName('The Lord of the Rings (2001) - Disc 3').partNumber).toBe(3)
  })

  test('edition, part and version together', () => {
    const parsed = parseMovieName("Blade Runner 2049 (2017) - Director's Cut - Part 2 [4K HDR]")
    expect(parsed.edition).toBe("Director's Cut")
    expect(parsed.partNumber).toBe(2)
    expect(parsed.versionLabel).toBe('4K HDR')
  })

  test('an edition with no year in front of it is part of the title', () => {
    const parsed = parseMovieName("Blade Runner 2049 - Director's Cut")
    expect(parsed.title).toBe("Blade Runner 2049 - Director's Cut")
    expect(parsed.year).toBeNull()
    expect(parsed.edition).toBeUndefined()
  })
})

describe('parseMovieName: release names', () => {
  test('a spaced release name with an edition before the tags', () => {
    const parsed = parseMovieName("Avatar 2009 Extended Collector's Edition 2160p UHD BluRay DTS-HD MA 5.1 DV HDR x265-HiDt")
    expect(parsed.title).toBe('Avatar')
    expect(parsed.year).toBe(2009)
    expect(parsed.edition).toBe("Extended Collector's Edition")
    expect(parsed.versionLabel).toBeUndefined()
    expect(parsed.notes).toEqual([])
  })

  test('a dotted release name', () => {
    const parsed = parseMovieName('Ghost.In.The.Shell.2017.2160p.UHD.BluRay.TrueHD.7.1.HDR.x265-CtrlHD')
    expect(parsed.title).toBe('Ghost In The Shell')
    expect(parsed.year).toBe(2017)
    expect(parsed.edition).toBeUndefined()
    expect(parsed.notes).toEqual([])
  })

  test('underscores separate words too', () => {
    const parsed = parseMovieName('The_Matrix_1999_1080p_BluRay_x264')
    expect(parsed.title).toBe('The Matrix')
    expect(parsed.year).toBe(1999)
  })

  test('a dotted name with only a year after the title', () => {
    const parsed = parseMovieName('Ghost.In.The.Shell.2017')
    expect(parsed.title).toBe('Ghost In The Shell')
    expect(parsed.year).toBe(2017)
  })

  test('a number in the title is not the year', () => {
    const parsed = parseMovieName('Blade.Runner.2049.2017.1080p.BluRay.x264-SPARKS')
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.year).toBe(2017)
  })

  test('a year at the start is the title when another year follows', () => {
    expect(parseMovieName('1917.2019.2160p.WEB-DL.DDP5.1.HEVC')).toMatchObject({ title: '1917', year: 2019 })
    expect(parseMovieName('2001.A.Space.Odyssey.1968.1080p.BluRay')).toMatchObject({ title: '2001 A Space Odyssey', year: 1968 })
  })

  test('a year at the start with nothing after it stays the title', () => {
    const parsed = parseMovieName('1917.1080p.BluRay.x264')
    expect(parsed.title).toBe('1917')
    expect(parsed.year).toBeNull()
    expect(reasons(parsed.notes)).toContain(CinemaNameReason.NO_YEAR)
  })

  test('a release name with no year keeps the title and says so', () => {
    const parsed = parseMovieName('Blade.Runner.2049.1080p.BluRay.x264')
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.year).toBeNull()
    expect(reasons(parsed.notes)).toContain(CinemaNameReason.NO_YEAR)
  })

  test('edition markers on either side of the year are not title', () => {
    expect(parseMovieName('Aliens.1986.Directors.Cut.1080p.BluRay')).toMatchObject({
      title: 'Aliens',
      year: 1986,
      edition: 'Directors Cut',
    })
    expect(parseMovieName('Gladiator.Extended.Remastered.2000.1080p.BluRay')).toMatchObject({
      title: 'Gladiator',
      year: 2000,
      edition: 'Extended Remastered',
    })
    expect(parseMovieName('The.Dark.Knight.2008.IMAX.2160p.UHD.BluRay')).toMatchObject({
      title: 'The Dark Knight',
      year: 2008,
      edition: 'IMAX',
    })
    expect(parseMovieName('Donnie.Darko.Unrated.1080p.BluRay')).toMatchObject({
      title: 'Donnie Darko',
      year: null,
      edition: 'Unrated',
    })
  })

  test('a title that only sounds like an edition keeps its words', () => {
    expect(parseMovieName('The.Final.Cut.2004.1080p.WEB-DL').title).toBe('The Final Cut')
    expect(parseMovieName('Uncut.Gems.2019.1080p.WEB-DL').title).toBe('Uncut Gems')
  })

  test('tags between the year and the release tags are not an edition', () => {
    const parsed = parseMovieName('Dune.2021.REPACK.1080p.WEB-DL')
    expect(parsed.title).toBe('Dune')
    expect(parsed.edition).toBeUndefined()
  })

  test('single letters are rejoined as an acronym', () => {
    expect(parseMovieName('A.I.Artificial.Intelligence.2001.1080p.BluRay').title).toBe('A.I. Artificial Intelligence')
  })

  test('words that are only tags in capitals stay in a spaced title', () => {
    const parsed = parseMovieName("Charlotte's Web 1973 1080p BluRay")
    expect(parsed.title).toBe("Charlotte's Web")
    expect(parsed.year).toBe(1973)
  })

  test('release tags after a documented year are neither an edition nor unreadable', () => {
    const parsed = parseMovieName('Avatar (2009) 1080p BluRay x264-GROUP')
    expect(parsed.title).toBe('Avatar')
    expect(parsed.year).toBe(2009)
    expect(parsed.edition).toBeUndefined()
    expect(parsed.notes).toEqual([])

    expect(parseMovieName('Avatar (2009) Extended 2160p UHD BluRay').edition).toBe('Extended')
  })

  test('text after a documented year that is not a release tag is still unreadable', () => {
    expect(reasons(parseMovieName('Avatar (2009) the good one').notes)).toContain(CinemaNameReason.UNPARSED_NAME)
  })

  test('identifier tags are still read from a release name', () => {
    const parsed = parseMovieName('Blade.Runner.2049.2017.1080p.BluRay {imdb-tt1856101}')
    expect(parsed.title).toBe('Blade Runner 2049')
    expect(parsed.ids.imdb).toBe('tt1856101')
  })

  test('a release name and its documented name share a key', () => {
    expect(movieKey(parseMovieName('Blade.Runner.2049.2017.1080p.BluRay.x264-SPARKS')))
      .toBe(movieKey(parseMovieName('Blade Runner 2049 (2017)')))
    expect(movieKey(parseMovieName('2001.A.Space.Odyssey.1968.1080p.BluRay')))
      .toBe(movieKey(parseMovieName('2001 - A Space Odyssey (1968)')))
  })
})

describe('isPlausibleYear', () => {
  test('accepts the film era and two years ahead', () => {
    expect(isPlausibleYear(1888)).toBe(true)
    expect(isPlausibleYear(2017)).toBe(true)
    expect(isPlausibleYear(new Date().getFullYear() + 2)).toBe(true)
  })

  test('rejects everything outside it', () => {
    expect(isPlausibleYear(1887)).toBe(false)
    expect(isPlausibleYear(2160)).toBe(false)
    expect(isPlausibleYear('1080p')).toBe(false)
  })
})

describe('movieKey', () => {
  test('the same movie in two grouping folders resolves to one key', () => {
    expect(movieKey(parseMovieName('Frozen (2013)'))).toBe(movieKey(parseMovieName('Frozen [2013]')))
  })
})

describe('resolveMovie', () => {
  test('a movie folder holding its own file takes its identity from the folder', async () => {
    const resolved = await resolveMovie(
      '/movies/Blade Runner 2049 (2017)/Blade Runner 2049 (2017).mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.identity.title).toBe('Blade Runner 2049')
    expect(resolved.identity.year).toBe(2017)
    expect(resolved.movieFolder).toBe('/movies/Blade Runner 2049 (2017)')
  })

  test('a differently named file inside a movie folder takes the folder identity', async () => {
    const resolved = await resolveMovie(
      '/movies/Blade Runner 2049 (2017)/anything.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity.title).toBe('Blade Runner 2049')
    expect(resolved.identity.year).toBe(2017)
    expect(resolved.movieFolder).toBe('/movies/Blade Runner 2049 (2017)')
  })

  test('an edition file keeps the folder identity and carries the edition', async () => {
    const resolved = await resolveMovie(
      "/movies/Blade Runner 2049 (2017)/Blade Runner 2049 (2017) - Director's Cut.mkv",
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity.year).toBe(2017)
    expect(resolved.edition).toBe("Director's Cut")
  })

  test('a loose file at the library root has no movie folder', async () => {
    const resolved = await resolveMovie('/movies/Loose Movie (2018).mp4', LIBRARY_ROOT, noFeature)

    expect(resolved.identity.title).toBe('Loose Movie')
    expect(resolved.identity.year).toBe(2018)
    expect(resolved.movieFolder).toBeNull()
  })

  test('a folder holding a different movie is a grouping folder for that file', async () => {
    const resolved = await resolveMovie('/movies/Frozen (2013)/Frozen II (2019).mp4', LIBRARY_ROOT, noFeature)

    expect(resolved.identity.title).toBe('Frozen II')
    expect(resolved.identity.year).toBe(2019)
    expect(resolved.movieFolder).toBeNull()
  })

  test('the same movie under two grouping folders resolves to one identity', async () => {
    const kids = await resolveMovie('/movies/Kids/Frozen (2013)/Frozen (2013).mkv', LIBRARY_ROOT, noFeature)
    const uhd = await resolveMovie('/movies/4K/Frozen (2013)/Frozen (2013) [2160p].mkv', LIBRARY_ROOT, noFeature)

    expect(movieKey(kids.identity)).toBe(movieKey(uhd.identity))
    expect(uhd.versionLabel).toBe('2160p')
  })

  test('an extras folder beside a feature belongs to that movie', async () => {
    const resolved = await resolveMovie(
      '/movies/Blade Runner 2049 (2017)/Extras/Trailer - Teaser.mkv',
      LIBRARY_ROOT,
      hasFeature,
    )

    expect(resolved.role).toBe(CinemaVideoRole.EXTRA)
    expect(resolved.identity.title).toBe('Blade Runner 2049')
    expect(resolved.movieFolder).toBe('/movies/Blade Runner 2049 (2017)')
    expect(resolved.extraType).toBe(CinemaExtraType.TRAILER)
    expect(resolved.extraTitle).toBe('Teaser')
  })

  test('an extras folder with no feature beside it does not invent a movie', async () => {
    const resolved = await resolveMovie('/movies/Marvel/Extras/Trailer.mkv', LIBRARY_ROOT, noFeature)

    expect(resolved.role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolved.movieFolder).toBeNull()
    expect(reasons(resolved.notes)).toEqual([CinemaNameReason.EXTRAS_FOLDER_HAS_NO_MOVIE])
  })

  test('an extras folder at the library root is unsorted', async () => {
    const resolved = await resolveMovie('/movies/Extras/Trailer.mkv', LIBRARY_ROOT, hasFeature)

    expect(resolved.role).toBe(CinemaVideoRole.UNSORTED)
  })

  test('a library root written with a trailing separator behaves the same', async () => {
    const resolved = await resolveMovie('/movies/Loose Movie (2018).mp4', '/movies/', noFeature)
    expect(resolved.movieFolder).toBeNull()
  })

  test('a release-named file in a folder named by title takes the folder title and the file year', async () => {
    const resolved = await resolveMovie(
      "/movies/Avatar/Avatar 2009 Extended Collector's Edition 2160p UHD BluRay DTS-HD MA 5.1 DV HDR x265-HiDt.mkv",
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity.title).toBe('Avatar')
    expect(resolved.identity.year).toBe(2009)
    expect(resolved.identity.notes).toEqual([])
    expect(resolved.edition).toBe("Extended Collector's Edition")
    expect(resolved.movieFolder).toBe('/movies/Avatar')
  })

  test('the folder spelling of the title wins over the dotted file spelling', async () => {
    const resolved = await resolveMovie(
      '/movies/Ghost in the Shell/Ghost.In.The.Shell.2017.2160p.UHD.BluRay.TrueHD.7.1.HDR.x265-CtrlHD.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity.title).toBe('Ghost in the Shell')
    expect(resolved.identity.year).toBe(2017)
    expect(resolved.movieFolder).toBe('/movies/Ghost in the Shell')
  })

  test('a documented folder wins over a release-named file of the same movie', async () => {
    const resolved = await resolveMovie(
      '/movies/Star Wars (1977)/Star.Wars.Episode.IV.A.New.Hope.1977.1080p.BluRay.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity.title).toBe('Star Wars')
    expect(resolved.identity.year).toBe(1977)
    expect(resolved.movieFolder).toBe('/movies/Star Wars (1977)')
  })

  test('a release-named file of a different movie makes the folder a grouping folder', async () => {
    const resolved = await resolveMovie('/movies/Frozen (2013)/Frozen.II.2019.1080p.BluRay.mkv', LIBRARY_ROOT, noFeature)

    expect(resolved.identity.title).toBe('Frozen II')
    expect(resolved.identity.year).toBe(2019)
    expect(resolved.movieFolder).toBeNull()
  })

  test('a release-named folder holding the same release is the movie folder', async () => {
    const resolved = await resolveMovie(
      '/movies/Dune.2021.1080p.WEB-DL/Dune.2021.1080p.WEB-DL.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity.title).toBe('Dune')
    expect(resolved.identity.year).toBe(2021)
    expect(resolved.movieFolder).toBe('/movies/Dune.2021.1080p.WEB-DL')
  })

  test('a release-named file in an unrelated folder keeps its own identity', async () => {
    const resolved = await resolveMovie('/movies/Kids/Frozen.2013.1080p.BluRay.mkv', LIBRARY_ROOT, noFeature)

    expect(resolved.identity.title).toBe('Frozen')
    expect(resolved.identity.year).toBe(2013)
    expect(resolved.movieFolder).toBeNull()
  })

  test('an unreadable group-prefixed file takes the folder it names', async () => {
    const resolved = await resolveMovie('/movies/Dr Dolittle/halcyon-drdolittle.1080p-x264.mkv', LIBRARY_ROOT, noFeature)

    expect(resolved.identity.title).toBe('Dr Dolittle')
    expect(resolved.identity.year).toBeNull()
    expect(resolved.movieFolder).toBe('/movies/Dr Dolittle')
    expect(reasons(resolved.notes)).toContain(CinemaNameReason.NO_YEAR)
  })

  test('a group-prefixed file in a folder it does not name keeps its own name', async () => {
    const resolved = await resolveMovie('/movies/Kids/halcyon-drdolittle.1080p-x264.mkv', LIBRARY_ROOT, noFeature)

    expect(resolved.identity.title).toBe('halcyon-drdolittle')
    expect(resolved.movieFolder).toBeNull()
  })

  test('a release folder inside a title folder takes the title folder spelling', async () => {
    const dawn = await resolveMovie(
      '/movies/Dawn of the Dead/Dawn.Of.The.Dead.2004.1080p.BluRay.DTS.x264.D-Z0N3/Dawn.Of.The.Dead.2004.1080p.BluRay.DTS.x264.D-Z0N3.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(dawn.identity.title).toBe('Dawn of the Dead')
    expect(dawn.identity.year).toBe(2004)
    expect(dawn.identity.notes).toEqual([])
    expect(dawn.movieFolder).toBe('/movies/Dawn of the Dead/Dawn.Of.The.Dead.2004.1080p.BluRay.DTS.x264.D-Z0N3')

    const airBud = await resolveMovie(
      '/movies/Air Bud/Air.Bud.1997.1080p.AMZN.WEB-DL.DD2.0.x264-monkee/Air.Bud.1997.1080p.AMZN.WEB-DL.DD+2.0.x264-monkee.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(airBud.identity).toMatchObject({ title: 'Air Bud', year: 1997 })
    expect(airBud.movieFolder).toBe('/movies/Air Bud/Air.Bud.1997.1080p.AMZN.WEB-DL.DD2.0.x264-monkee')

    const bigMomma = await resolveMovie(
      '/movies/Big Mommas House/Big.Mommas.House.2000.1080p.BluRay.x264-KaKa/Big.Mommas.House.2000.1080p.BluRay.x264-KaKa.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(bigMomma.identity).toMatchObject({ title: 'Big Mommas House', year: 2000 })
  })

  test('a title folder with another year does not rename the release inside it', async () => {
    const resolved = await resolveMovie(
      '/movies/Dawn of the Dead (1978)/Dawn.Of.The.Dead.2004.1080p.BluRay/Dawn.Of.The.Dead.2004.1080p.BluRay.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity).toMatchObject({ title: 'Dawn Of The Dead', year: 2004 })
  })

  test('a grouping folder above a release folder is left alone', async () => {
    const resolved = await resolveMovie('/movies/Kids/Frozen.2013.1080p.BluRay/Frozen.2013.1080p.BluRay.mkv', LIBRARY_ROOT, noFeature)

    expect(resolved.identity).toMatchObject({ title: 'Frozen', year: 2013 })
    expect(resolved.movieFolder).toBe('/movies/Kids/Frozen.2013.1080p.BluRay')
  })

  test('extras inside a release folder take the title folder spelling too', async () => {
    const resolved = await resolveMovie(
      '/movies/Dawn of the Dead/Dawn.Of.The.Dead.2004.1080p.BluRay.DTS.x264.D-Z0N3/Extras/Trailer.mkv',
      LIBRARY_ROOT,
      hasFeature,
    )

    expect(resolved.role).toBe(CinemaVideoRole.EXTRA)
    expect(resolved.identity).toMatchObject({ title: 'Dawn of the Dead', year: 2004 })
  })

  test('a folder with no year carries the name-suspect note through', async () => {
    const resolved = await resolveMovie('/movies/Blade Runner 2049/Blade Runner 2049.mkv', LIBRARY_ROOT, noFeature)

    expect(reasons(resolved.notes)).toContain(CinemaNameReason.NO_YEAR)
  })
})

describe('deriveVersionLabel', () => {
  test('maps heights to the labels the UI shows', () => {
    expect(deriveVersionLabel(2160)).toBe('2160p')
    expect(deriveVersionLabel(1080)).toBe('1080p')
    expect(deriveVersionLabel(720)).toBe('720p')
    expect(deriveVersionLabel(480)).toBe('480p')
  })

  test('judges a cropped widescreen frame by its width', () => {
    expect(deriveVersionLabel(800, null, 1920)).toBe('1080p')
    expect(deriveVersionLabel(816, null, 1920)).toBe('1080p')
    expect(deriveVersionLabel(1600, null, 3840)).toBe('2160p')
    expect(deriveVersionLabel(534, null, 1280)).toBe('720p')
    expect(deriveVersionLabel(1080, null, 1440)).toBe('1080p')
  })

  test('only says HDR when the probe knew', () => {
    expect(deriveVersionLabel(2160, 'HDR10')).toBe('2160p HDR10')
    expect(deriveVersionLabel(2160, null)).toBe('2160p')
  })

  test('is undefined without a height', () => {
    expect(deriveVersionLabel(null)).toBeUndefined()
    expect(deriveVersionLabel(undefined)).toBeUndefined()
  })
})
