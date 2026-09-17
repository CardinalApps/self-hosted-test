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
