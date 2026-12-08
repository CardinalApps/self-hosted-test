import { describe, test, expect } from '@jest/globals'

import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import {
  deriveVersionLabel,
  isPlausibleYear,
  movieKey,
  parseMovieName,
  resolveMovie,
  withNfoIdentity,
} from './movie-folder-structure'

const LIBRARY_ROOT = '/movies'

const noFeature = () => false
const hasFeature = () => true

const reasons = (notes: { reason: CinemaNameReason }[]) => notes.map((note) => note.reason)

// A folder reader over a fixed tree: the video files directly in each folder, and its subfolders
const listing = (videos: Record<string, string[]>, folders: Record<string, string[]> = {}) => {
  return (folder: string) => ({ videos: videos[folder] ?? [], folders: folders[folder] ?? [] })
}

// Resolves a file that is the only video in its folder
const resolveAlone = (file: string, folders: string[] = []) => {
  const parent = file.slice(0, file.lastIndexOf('/'))
  return resolveMovie(file, LIBRARY_ROOT, noFeature, listing({ [parent]: [file.slice(parent.length + 1)] }, { [parent]: folders }))
}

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

  test('a dot between two digits in the title is a decimal point', () => {
    const gojira = parseMovieName('Gojira-1.0.2023.1080p.BluRay.DD+.7.1.x264-SPHD')
    expect(gojira).toMatchObject({ title: 'Gojira-1.0', year: 2023 })

    expect(parseMovieName('Jackass.3.5.2011.1080p.WEB-DL').title).toBe('Jackass 3.5')
    expect(parseMovieName('10.000.BC.2008.1080p.BluRay').title).toBe('10.000 BC')
  })

  test('numbers on either side of the year are still separate words', () => {
    expect(parseMovieName('Apollo.13.1995.1080p.BluRay.DTS.5.1').title).toBe('Apollo 13')
    expect(parseMovieName('Blade.Runner.2049.2017.1080p.BluRay').title).toBe('Blade Runner 2049')
  })

  test('a bracketed release group after release tags is not a version label', () => {
    const parsed = parseMovieName('Jack and Jill (2011) (1080p BDRip x265 10bit DTS-HD MA 5.1 + AC3 5.1 - r0b0t) [TAoE]')

    expect(parsed).toMatchObject({ title: 'Jack and Jill', year: 2011 })
    expect(parsed.versionLabel).toBeUndefined()
    expect(parseMovieName('Avatar.2009.1080p.BluRay.x264 [YTS.MX]').versionLabel).toBeUndefined()
  })

  test('a bracketed release tag after release tags is still a version label', () => {
    expect(parseMovieName('Avatar (2009) 1080p BluRay x264 [4K HDR]').versionLabel).toBe('4K HDR')
  })

  test('a release name with spaces among its dotted words is still read as one', () => {
    expect(parseMovieName('Kill.Bill.Vol.1.2003.1080p.BluRay.REMUX.AVC.DTS-HD.MA 5.1-AROMA'))
      .toMatchObject({ title: 'Kill Bill Vol 1', year: 2003, releaseName: true })
    expect(parseMovieName('Death at a Funeral.2010.1080p.BluRay.DTS5.1.x264-HQMUX'))
      .toMatchObject({ title: 'Death at a Funeral', year: 2010 })
    expect(parseMovieName('The Lincoln Lawyer 2011.1080p.Blu-Ray DTSMA dxva x264-FLAWL3SS'))
      .toMatchObject({ title: 'The Lincoln Lawyer', year: 2011 })
    expect(parseMovieName('Zombieland.2009.1080p.BluRay.x264.DTS-HD MA 5.1-NoHaTE'))
      .toMatchObject({ title: 'Zombieland', year: 2009 })
    expect(parseMovieName('Robin.Williams.An Evening.at the.Met.1986.NTSC.DVD.REMUX.DD2.0-C0ff33'))
      .toMatchObject({ title: 'Robin Williams An Evening at the Met', year: 1986 })
    expect(parseMovieName('Louis.C.K..Chewed.Up.2008.PAL.DVD.REMUX.DD 5.1-CyberMafia'))
      .toMatchObject({ title: 'Louis C.K. Chewed Up', year: 2008 })
  })

  test('a spaced name with a dot in a title word is not a dotted release name', () => {
    expect(parseMovieName('Mr. Holland\'s Opus 1995 1080p BluRay')).toMatchObject({ title: 'Mr. Holland\'s Opus', year: 1995 })
    expect(parseMovieName('Jackass 3.5 2011 1080p WEB-DL').title).toBe('Jackass 3.5')
  })

  test('a year range is not the year of a collection', () => {
    expect(parseMovieName('Harry Potter (2001 - 2011) COMPLETE (1080p BDRip x265 10bit EAC3 5.1 - xtrem3x) [TAoE]'))
      .toMatchObject({ title: 'Harry Potter', year: null })
    expect(parseMovieName('The.Mummy.Trilogy.1999.2008.1080p.BluRay.DTS.x264-NORDiCHD'))
      .toMatchObject({ title: 'The Mummy Trilogy', year: null })
  })

  test('two years in a row are a title number and a year unless the name is a collection', () => {
    expect(parseMovieName('Wonder.Woman.1984.2020.1080p.WEB-DL')).toMatchObject({ title: 'Wonder Woman 1984', year: 2020 })
    expect(parseMovieName('Ambulance.2022.2022.1080p.WEB-DL')).toMatchObject({ title: 'Ambulance 2022', year: 2022 })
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

  test('a lowercase release file in a release folder takes the clean title folder spelling', async () => {
    const resolved = await resolveMovie(
      '/movies/Nate Bargatze Hello World/Nate.Bargatze.Hello.World.2023.1080p.WEB.H264-NAISU/nate.bargatze.hello.world.2023.1080p.web.h264-naisu.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity).toMatchObject({ title: 'Nate Bargatze Hello World', year: 2023 })
    expect(resolved.movieFolder).toBe('/movies/Nate Bargatze Hello World/Nate.Bargatze.Hello.World.2023.1080p.WEB.H264-NAISU')
  })

  test('a release file with a decimal title in a folder named for the translation keeps its own title', async () => {
    const resolved = await resolveMovie(
      '/movies/Godzilla Minus One/Gojira-1.0.2023.1080p.BluRay.DD+.7.1.x264-SPHD.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity).toMatchObject({ title: 'Gojira-1.0', year: 2023 })
  })

  test('the same file takes the folder title once the folder is known to hold only that film', async () => {
    const resolved = await resolveMovie(
      '/movies/Godzilla Minus One/Gojira-1.0.2023.1080p.BluRay.DD+.7.1.x264-SPHD.mkv',
      LIBRARY_ROOT,
      noFeature,
      listing({ '/movies/Godzilla Minus One': ['Gojira-1.0.2023.1080p.BluRay.DD+.7.1.x264-SPHD.mkv'] }),
    )

    expect(resolved.identity).toMatchObject({ title: 'Godzilla Minus One', year: 2023 })
    expect(resolved.movieFolder).toBe('/movies/Godzilla Minus One')
  })

  test('a bracketed release group on a file in its movie folder is not a version label', async () => {
    const resolved = await resolveMovie(
      '/movies/Jack and Jill/Jack and Jill (2011) (1080p BDRip x265 10bit DTS-HD MA 5.1 + AC3 5.1 - r0b0t) [TAoE].mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity).toMatchObject({ title: 'Jack and Jill', year: 2011 })
    expect(resolved.movieFolder).toBe('/movies/Jack and Jill')
    expect(resolved.versionLabel).toBeUndefined()
  })

  test('a folder with no year carries the name-suspect note through', async () => {
    const resolved = await resolveMovie('/movies/Blade Runner 2049/Blade Runner 2049.mkv', LIBRARY_ROOT, noFeature)

    expect(reasons(resolved.notes)).toContain(CinemaNameReason.NO_YEAR)
  })
})

describe('resolveMovie: a folder holding one film names it', () => {
  test.each([
    ['/movies/Bug/hd1080-bug-x264.mkv', 'Bug', null],
    ['/movies/Toy Story 2/besthd-toy.story.2-1080p.mkv', 'Toy Story 2', null],
    ['/movies/Louis CK Live at the Beacon Center/Louis_CK_Beacon_1280x720.mp4', 'Louis CK Live at the Beacon Center', null],
    ['/movies/Joe Pera Helps You Find the Perfect Christmas Tree/joe.pera.perfect.christmas.tree.2016.720p.hdtv.x264-mtg.mkv', 'Joe Pera Helps You Find the Perfect Christmas Tree', 2016],
    ['/movies/Kill Bill Vol. 1/Kill.Bill.Vol.1.2003.1080p.BluRay.REMUX.AVC.DTS-HD.MA 5.1-AROMA.mkv', 'Kill Bill Vol. 1', 2003],
    ['/movies/Dr Dolittle/halcyon-drdolittle.1080p-x264.mkv', 'Dr Dolittle', null],
    ['/movies/The Hunt/Jagten.2012.1080p.BluRay.DD+5.1.x264-POH.mkv', 'The Hunt', 2012],
    ['/movies/Speed/tl-speed.mkv', 'Speed', null],
  ])('%s', async (file, title, year) => {
    const resolved = await resolveAlone(file)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.identity).toMatchObject({ title, year })
    expect(resolved.movieFolder).toBe(file.slice(0, file.lastIndexOf('/')))
  })

  test('a readable release title that spells out the folder title gives the spelling', async () => {
    const superman = await resolveAlone('/movies/Superman IV/Superman.IV.The.Quest.for.Peace.1987.1080p.BluRay.REMUX.AVC.DTS-HD.MA.2.0-EPSiLON.mkv')
    expect(superman.identity).toMatchObject({ title: 'Superman IV The Quest for Peace', year: 1987 })
    expect(superman.movieFolder).toBe('/movies/Superman IV')

    const gladiator = await resolveAlone('/movies/Gladiator 2/Gladiator.II.2024.1080p.AMZN.WEB-DL.DDP5.1.H.264-APEX.mkv')
    expect(gladiator.identity.title).toBe('Gladiator II')

    const hedberg = await resolveAlone('/movies/Mitch Hedberg Uncut/Comedy.Central.Presents.Mitch.Hedberg.Uncut.1999.DVDRip.x264-HANDJOB.mkv')
    expect(hedberg.identity.title).toBe('Comedy Central Presents Mitch Hedberg')
    expect(hedberg.edition).toBe('Uncut')
  })

  test('initials and the year count as spelled out', async () => {
    expect((await resolveAlone('/movies/AI/A.I.Artificial.Intelligence.2001.1080p.AMZN.WEB-DL.DDP5.1.H.264-BLOOM.mkv')).identity.title)
      .toBe('A.I. Artificial Intelligence')
    expect((await resolveAlone('/movies/Louis CK Sincerely/Sincerely.Louis.C.K.2020.1080p.WEB-DL.AAC.2.0.H.264.mkv')).identity.title)
      .toBe('Sincerely Louis C.K.')
    expect((await resolveAlone('/movies/1990 - Doin It Again [Standard]/George.Carlin.Doin.It.Again.1990.DVDRip.x264-HANDJOB.mkv')).identity)
      .toMatchObject({ title: 'George Carlin Doin It Again', year: 1990 })
  })

  test('a lower-case release spells nothing', async () => {
    const resolved = await resolveAlone('/movies/Greenberg/greenberg.limited.1080p.bluray.x264.mkv')

    expect(resolved.identity.title).toBe('Greenberg')
  })

  test('a file named Title (Year) keeps its own name, release tags or not', async () => {
    const resolved = await resolveAlone('/movies/The Nutty Professor II/The Nutty Professor (1996) (1080p BDRip x265 10bit DTS 5.1 - JBENT)[TAoE].mkv')

    expect(resolved.identity).toMatchObject({ title: 'The Nutty Professor', year: 1996 })
  })

  test('a sample clip named from the front is not a second film', async () => {
    const folder = '/movies/Lost.in.Translation.2003.Blu-Ray.1080p.x264.DXVA.DTS'
    const resolved = await resolveMovie(
      `${folder}/(Sample).Lost.in.Translation.2003.Blu-Ray.1080p.x264.DXVA.DTS.mkv`,
      LIBRARY_ROOT,
      noFeature,
      listing({ [folder]: ['Lost.in.Translation.2003.Blu-Ray.1080p.x264.DXVA.DTS.mkv', '(Sample).Lost.in.Translation.2003.Blu-Ray.1080p.x264.DXVA.DTS.mkv', '!Sample.mkv'] }),
    )

    expect(resolved.identity).toMatchObject({ title: 'Lost in Translation', year: 2003 })
    expect(resolved.movieFolder).toBe(folder)
  })

  test('the file still carries the edition', async () => {
    const resolved = await resolveAlone('/movies/Avatar/Avatar.2009.Extended.Collectors.Edition.2160p.UHD.BluRay.x265-HiDt.mkv')

    expect(resolved.identity).toMatchObject({ title: 'Avatar', year: 2009 })
    expect(resolved.edition).toBe('Extended Collectors Edition')
  })

  test('a file named with the documented grammar keeps its own name', async () => {
    const resolved = await resolveAlone('/movies/Shorts/Piper (2016).mkv')

    expect(resolved.identity).toMatchObject({ title: 'Piper', year: 2016 })
    expect(resolved.movieFolder).toBeNull()
  })

  test('a folder whose year contradicts the file is a grouping folder', async () => {
    const resolved = await resolveAlone('/movies/Frozen (2013)/Frozen.II.2019.1080p.BluRay.mkv')

    expect(resolved.identity).toMatchObject({ title: 'Frozen II', year: 2019 })
    expect(resolved.movieFolder).toBeNull()
  })

  test('a release-named folder only names a file that names it back', async () => {
    const bronson = await resolveAlone('/movies/Bronson.LIMITED.1080p.BluRay.x264-HD1080/hd1080-bronson.mkv')
    expect(bronson.identity.title).toBe('Bronson')

    const other = await resolveAlone('/movies/Bronson.LIMITED.1080p.BluRay.x264-HD1080/hd1080-speed.mkv')
    expect(other.identity.title).toBe('hd1080-speed')
  })

  test('versions of one film in one folder still let the folder name it', async () => {
    const resolved = await resolveMovie(
      '/movies/The Hunt/Jagten.2012.1080p.BluRay.x264-POH.mkv',
      LIBRARY_ROOT,
      noFeature,
      listing({ '/movies/The Hunt': ['Jagten.2012.1080p.BluRay.x264-POH.mkv', 'Jagten.2012.2160p.UHD.BluRay.x265-POH.mkv', 'Jagten.2012.1080p.BluRay.x264-POH-sample.mkv'] }),
    )

    expect(resolved.identity).toMatchObject({ title: 'The Hunt', year: 2012 })
  })

  test('a folder holding several films lends its name to none of them', async () => {
    const folders = {
      '/movies/Star Wars': ['Star.Wars.The.Last.Jedi.2017.1080p.BluRay.x264-SPARKS.mkv', 'Solo.A.Star.Wars.Story.2018.1080p.BluRay.x264-SPARKS.mkv'],
      '/movies/Leaving Las Vegas': ['Leaving.Las.Vegas.1995.1080p.BluRay.x264.mkv', 'Manchester.by.the.Sea.2016.1080p.BluRay.x264.mkv'],
    }

    const jedi = await resolveMovie(`/movies/Star Wars/${folders['/movies/Star Wars'][0]}`, LIBRARY_ROOT, noFeature, listing(folders))
    expect(jedi.identity).toMatchObject({ title: 'Star Wars The Last Jedi', year: 2017 })
    expect(jedi.movieFolder).toBeNull()

    const manchester = await resolveMovie(`/movies/Leaving Las Vegas/${folders['/movies/Leaving Las Vegas'][1]}`, LIBRARY_ROOT, noFeature, listing(folders))
    expect(manchester.identity).toMatchObject({ title: 'Manchester by the Sea', year: 2016 })

    const vegas = await resolveMovie(`/movies/Leaving Las Vegas/${folders['/movies/Leaving Las Vegas'][0]}`, LIBRARY_ROOT, noFeature, listing(folders))
    expect(vegas.identity).toMatchObject({ title: 'Leaving Las Vegas', year: 1995 })
  })

  test('a folder with a movie folder inside it is a grouping folder', async () => {
    const resolved = await resolveAlone('/movies/Missing/Mission.Impossible.1996.1080p.BluRay.x264-NTb.mkv', ['Missing.2023.1080p.WEB.H264-NAISU'])

    expect(resolved.identity).toMatchObject({ title: 'Mission Impossible', year: 1996 })
    expect(resolved.movieFolder).toBeNull()
  })

  test('extras, sample and subtitle folders do not make it a grouping folder', async () => {
    const resolved = await resolveAlone('/movies/The Hunt/Jagten.2012.1080p.BluRay.x264-POH.mkv', ['Extras', 'Featurettes', 'Sample', 'Subs'])

    expect(resolved.identity.title).toBe('The Hunt')
  })

  test('a collection folder holding one film does not name it', async () => {
    const resolved = await resolveAlone('/movies/The Mummy Trilogy/The.Mummy.Tomb.of.the.Dragon.Emperor.2008.1080p.BluRay.x264.mkv')

    expect(resolved.identity).toMatchObject({ title: 'The Mummy Tomb of the Dragon Emperor', year: 2008 })
  })
})

describe('resolveMovie: collections', () => {
  test('a film in a year-range folder names itself', async () => {
    const folder = '/movies/Harry Potter (2001 - 2011) COMPLETE (1080p BDRip x265 10bit EAC3 5.1 - xtrem3x) [TAoE]'
    const file = `${folder}/Harry Potter and the Deathly Hallows - Part 2 (2011) (1080p BDRip x265 10bit EAC3 5.1 - xtrem3x) [TAoE].mkv`

    const resolved = await resolveMovie(file, LIBRARY_ROOT, noFeature)

    expect(resolved.identity).toMatchObject({ title: 'Harry Potter and the Deathly Hallows - Part 2', year: 2011 })
    expect(resolved.movieFolder).toBeNull()
  })

  test('a film in a dotted collection release folder names itself', async () => {
    const resolved = await resolveMovie(
      '/movies/The Mummy Trilogy/The.Mummy.Trilogy.1999.2008.1080p.BluRay.DTS.x264-NORDiCHD/The.Mummy.Tomb.of.the.Dragon.Emperor.2008.1080p.BluRay.DTS.x264-NORDiCHD.mkv',
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.identity).toMatchObject({ title: 'The Mummy Tomb of the Dragon Emperor', year: 2008 })
    expect(resolved.movieFolder).toBeNull()
  })
})

describe('resolveMovie: TV episodes in the movies library', () => {
  const pack = '/movies/Impractical.Jokers.The.Movie.2020.1080p.WEB-DL.H264.AC3-EVO'

  test('an episode in a season pack is unsorted', async () => {
    const resolved = await resolveMovie(
      `${pack}/Impractical Jokers S01 1080p Amazon WEB-DL DD+ 2.0 x264-TrollHD/Impractical Jokers S01E01 Pay It Forward 1080p Amazon WEB-DL DD+ 2.0 x264-TrollHD.mkv`,
      LIBRARY_ROOT,
      noFeature,
    )

    expect(resolved.role).toBe(CinemaVideoRole.UNSORTED)
    expect(resolved.movieFolder).toBeNull()
    expect(reasons(resolved.notes)).toEqual([CinemaNameReason.EPISODE_IN_MOVIES_LIBRARY])

    const dotted = await resolveMovie(`${pack}/Impractical.Jokers.S03.1080p/Impractical.Jokers.S03E05.Bonus.Footage.1080p.mkv`, LIBRARY_ROOT, noFeature)
    expect(dotted.role).toBe(CinemaVideoRole.UNSORTED)
  })

  test('the movie beside the season packs still indexes', async () => {
    const resolved = await resolveMovie(`${pack}/Impractical.Jokers.The.Movie.2020.1080p.WEB-DL.H264.AC3-EVO.mkv`, LIBRARY_ROOT, noFeature)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.identity).toMatchObject({ title: 'Impractical Jokers The Movie', year: 2020 })
  })

  test('an episode alone in a folder named for it is that film', async () => {
    const resolved = await resolveAlone(
      "/movies/Louis Theroux Savile/Louis Theroux S01E28 Savile 1080p Netflix WEB-DL DD+ 2.0 x264-TrollHD.mkv",
    )

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
    expect(resolved.identity.title).toBe('Louis Theroux Savile')
  })

  test('a marker inside a word is not an episode', async () => {
    const resolved = await resolveMovie('/movies/Loose/Mars1E2 (2019).mkv', LIBRARY_ROOT, noFeature)

    expect(resolved.role).toBe(CinemaVideoRole.FEATURE)
  })
})

describe('resolveMovie: Plex extras folders', () => {
  test.each([
    ['Behind The Scenes', CinemaExtraType.BEHIND_THE_SCENES],
    ['Deleted Scenes', CinemaExtraType.DELETED_SCENE],
    ['Featurettes', CinemaExtraType.FEATURETTE],
    ['Interviews', CinemaExtraType.INTERVIEW],
    ['Scenes', CinemaExtraType.SCENE],
    ['Shorts', CinemaExtraType.SHORT],
    ['trailers', CinemaExtraType.TRAILER],
    ['Other', CinemaExtraType.OTHER],
  ])('a %s folder beside a feature holds extras of its type', async (folder, type) => {
    const resolved = await resolveMovie(`/movies/Avatar (2009)/${folder}/Something.mkv`, LIBRARY_ROOT, hasFeature)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.EXTRA, extraType: type, extraTitle: 'Something', movieFolder: '/movies/Avatar (2009)' })
    expect(resolved.identity).toMatchObject({ title: 'Avatar', year: 2009 })
  })

  test('a typed name in the file still wins over the folder', async () => {
    const resolved = await resolveMovie('/movies/Avatar (2009)/Featurettes/Interview - James Cameron.mkv', LIBRARY_ROOT, hasFeature)

    expect(resolved).toMatchObject({ extraType: CinemaExtraType.INTERVIEW, extraTitle: 'James Cameron' })
  })

  test('a typed folder with no movie beside it is an ordinary grouping folder', async () => {
    const resolved = await resolveMovie('/movies/Shorts/Piper (2016).mkv', LIBRARY_ROOT, noFeature)

    expect(resolved).toMatchObject({ role: CinemaVideoRole.FEATURE, movieFolder: null })
    expect(resolved.identity).toMatchObject({ title: 'Piper', year: 2016 })

    const nested = await resolveMovie('/movies/Kids/Shorts/Piper (2016)/Piper (2016).mkv', LIBRARY_ROOT, noFeature)
    expect(nested).toMatchObject({ role: CinemaVideoRole.FEATURE, movieFolder: '/movies/Kids/Shorts/Piper (2016)' })
  })

  test('an Extras folder with no movie beside it is still unsorted', async () => {
    const resolved = await resolveMovie('/movies/Marvel/Extras/Trailer.mkv', LIBRARY_ROOT, noFeature)

    expect(resolved.role).toBe(CinemaVideoRole.UNSORTED)
  })
})

describe('withNfoIdentity', () => {
  const gojira = '/movies/Godzilla Minus One/Gojira-1.0.2023.1080p.BluRay.DD+.7.1.x264-SPHD.mkv'

  test('the NFO title and year win, and a folder they name becomes the movie folder', async () => {
    const names = await resolveMovie(gojira, LIBRARY_ROOT, noFeature)
    const resolved = withNfoIdentity(names, { title: 'Godzilla Minus One', year: 2023 }, gojira, LIBRARY_ROOT)

    expect(resolved.identity).toMatchObject({ title: 'Godzilla Minus One', year: 2023 })
    expect(resolved.movieFolder).toBe('/movies/Godzilla Minus One')
  })

  test('an NFO naming another movie than the folder leaves the folder a grouping folder', async () => {
    const names = await resolveMovie(gojira, LIBRARY_ROOT, noFeature)
    const resolved = withNfoIdentity(names, { title: 'Shin Godzilla', year: 2016 }, gojira, LIBRARY_ROOT)

    expect(resolved.identity).toMatchObject({ title: 'Shin Godzilla', year: 2016 })
    expect(resolved.movieFolder).toBeNull()
  })

  test('an NFO year alone completes the name, and settles the missing year note', async () => {
    const file = '/movies/Blade Runner 2049/Blade Runner 2049.mkv'
    const names = await resolveMovie(file, LIBRARY_ROOT, noFeature)
    const resolved = withNfoIdentity(names, { year: 2017 }, file, LIBRARY_ROOT)

    expect(resolved.identity).toMatchObject({ title: 'Blade Runner 2049', year: 2017 })
    expect(resolved.movieFolder).toBe('/movies/Blade Runner 2049')
    expect(reasons(resolved.notes)).not.toContain(CinemaNameReason.NO_YEAR)
  })

  test('an NFO with no title or year changes nothing', async () => {
    const names = await resolveMovie(gojira, LIBRARY_ROOT, noFeature)

    expect(withNfoIdentity(names, {}, gojira, LIBRARY_ROOT)).toBe(names)
  })

  test('an unsorted file is left unsorted', async () => {
    const file = '/movies/Marvel/Extras/Trailer.mkv'
    const names = await resolveMovie(file, LIBRARY_ROOT, noFeature)

    expect(withNfoIdentity(names, { title: 'Marvel', year: 2008 }, file, LIBRARY_ROOT)).toBe(names)
  })

  test('an extra joins the movie its NFO names', async () => {
    const file = '/movies/Godzilla Minus One/Extras/Trailer.mkv'
    const names = await resolveMovie(file, LIBRARY_ROOT, hasFeature)
    const resolved = withNfoIdentity(names, { title: 'Godzilla Minus One', year: 2023 }, file, LIBRARY_ROOT)

    expect(resolved.role).toBe(CinemaVideoRole.EXTRA)
    expect(resolved.identity).toMatchObject({ title: 'Godzilla Minus One', year: 2023 })
    expect(resolved.movieFolder).toBe('/movies/Godzilla Minus One')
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
