import * as path from 'path'

import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { MatchOverrideTarget } from '../../../cinema-match/enums'
import { EpisodeResolution, MovieResolution } from './types'
import {
  applicableOverrides,
  applyEpisodeOverrides,
  applyMovieOverrides,
  MatchOverrideIdentity,
  matchOverrideStructure,
} from './match-overrides'

const p = (...segments: string[]) => path.join(path.sep, ...segments)

function movie(overrides: Partial<MovieResolution> = {}): MovieResolution {
  return {
    role: CinemaVideoRole.FEATURE,
    identity: { title: 'Resevoir Dogs', year: 1992, ids: { imdb: 'tt0105236' }, notes: [] },
    movieFolder: '/movies/Resevoir Dogs (1992)',
    notes: [],
    ...overrides,
  }
}

function episode(overrides: Partial<EpisodeResolution> = {}): EpisodeResolution {
  return {
    role: CinemaVideoRole.FEATURE,
    show: { title: 'DS9', year: null, ids: {}, notes: [] },
    showFolder: '/tv/DS9',
    seasonFolder: '/tv/DS9/Season 01',
    itemFolder: '/tv/DS9/Season 01',
    season: 1,
    episode: 2,
    title: 'Past Prologue',
    notes: [],
    ...overrides,
  }
}

const fileOverride = (fields: Partial<MatchOverrideIdentity>): MatchOverrideIdentity => ({
  target: MatchOverrideTarget.FILE,
  path: p('DS9', 'Season 01', 'DS9 - S01E02.mkv'),
  ...fields,
})

const folderOverride = (fields: Partial<MatchOverrideIdentity>): MatchOverrideIdentity => ({
  target: MatchOverrideTarget.FOLDER,
  path: p('DS9'),
  ...fields,
})

describe('applicableOverrides', () => {
  const all = [
    folderOverride({ path: p('DS9'), showTitle: 'Outer' }),
    folderOverride({ path: p('DS9', 'Season 01'), showTitle: 'Inner' }),
    fileOverride({ season: 1, episode: 9 }),
    folderOverride({ path: p('DS9 Extras'), showTitle: 'Not an ancestor' }),
    fileOverride({ path: p('DS9'), season: 4, episode: 4 }),
  ]

  it('orders the file override first, then folders from the deepest up', () => {
    const found = applicableOverrides(p('DS9', 'Season 01', 'DS9 - S01E02.mkv'), all)
    expect(found.map((override) => override.path)).toEqual([
      p('DS9', 'Season 01', 'DS9 - S01E02.mkv'),
      p('DS9', 'Season 01'),
      p('DS9'),
    ])
  })

  it('never takes a sibling folder that only shares a prefix', () => {
    const found = applicableOverrides(p('DS9 Extras Two', 'a.mkv'), all)
    expect(found).toEqual([])
  })

  it('never treats a file override as a folder', () => {
    const found = applicableOverrides(p('DS9', 'other.mkv'), all)
    expect(found.map((override) => override.showTitle)).toEqual(['Outer'])
  })
})

describe('applyMovieOverrides', () => {
  it('leaves the resolution alone without an override', () => {
    const resolution = movie()
    expect(applyMovieOverrides(resolution, [])).toBe(resolution)
  })

  it('replaces the title, year and edition, keeps parsed ids under the given ones, and drops the notes', () => {
    const resolution = movie({
      edition: 'Director\'s Cut',
      notes: [{ kind: 'suspect', reason: CinemaNameReason.UNPARSED_NAME }],
    })

    const next = applyMovieOverrides(resolution, [fileOverride({ title: 'Reservoir Dogs', year: 1992, tmdbId: '500' })])

    expect(next.role).toBe(CinemaVideoRole.FEATURE)
    expect(next.identity.title).toBe('Reservoir Dogs')
    expect(next.identity.year).toBe(1992)
    expect(next.identity.ids).toEqual({ imdb: 'tt0105236', tmdb: '500' })
    expect(next.overrideIds).toEqual({ tmdb: '500' })
    expect(next.edition).toBeUndefined()
    expect(next.notes).toEqual([])
    expect(next.identity.notes).toEqual([])
  })

  it('an absent year means no year', () => {
    const next = applyMovieOverrides(movie(), [fileOverride({ title: 'Reservoir Dogs' })])
    expect(next.identity.year).toBeNull()
  })

  it('takes an unsorted file off the Unsorted shelf as a feature', () => {
    const resolution = movie({
      role: CinemaVideoRole.UNSORTED,
      movieFolder: null,
      notes: [{ kind: 'unsorted', reason: CinemaNameReason.EPISODE_IN_MOVIES_LIBRARY }],
    })

    const next = applyMovieOverrides(resolution, [fileOverride({ title: 'A Bug\'s Life', year: 1998, edition: 'Extended' })])

    expect(next.role).toBe(CinemaVideoRole.FEATURE)
    expect(next.edition).toBe('Extended')
    expect(next.notes).toEqual([])
  })

  it('an extra stays an extra, of the movie the override names', () => {
    const resolution = movie({ role: CinemaVideoRole.EXTRA, extraType: CinemaExtraType.TRAILER, extraTitle: 'Teaser' })

    const next = applyMovieOverrides(resolution, [fileOverride({ title: 'Reservoir Dogs', year: 1992, edition: 'Ignored' })])

    expect(next.role).toBe(CinemaVideoRole.EXTRA)
    expect(next.extraType).toBe(CinemaExtraType.TRAILER)
    expect(next.edition).toBeUndefined()
    expect(next.identity.title).toBe('Reservoir Dogs')
  })
})

describe('applyEpisodeOverrides', () => {
  it('leaves the resolution alone without an override', () => {
    const resolution = episode()
    expect(applyEpisodeOverrides(resolution, [])).toBe(resolution)
  })

  it('a show folder override renames the show, takes its ids and keeps the episode numbers', () => {
    const resolution = episode({
      showYearHint: 1993,
      notes: [{ kind: 'mismatch', reason: CinemaNameReason.SHOW_PREFIX_MISMATCH }],
    })

    const next = applyEpisodeOverrides(resolution, [folderOverride({ showTitle: 'Star Trek: Deep Space Nine', showYear: 1993, tvdbId: '72073' })])

    expect(next.show).toEqual({ title: 'Star Trek: Deep Space Nine', year: 1993, ids: { tvdb: '72073' }, notes: [] })
    expect(next.overrideIds).toEqual({ tvdb: '72073' })
    expect(next.showYearHint).toBeUndefined()
    expect(next.season).toBe(1)
    expect(next.episode).toBe(2)
    expect(next.title).toBe('Past Prologue')
    expect(next.notes).toEqual([])
  })

  it('keeps notes about the episode itself under a show override', () => {
    const resolution = episode({ notes: [{ kind: 'mismatch', reason: CinemaNameReason.SEASON_FOLDER_MISMATCH }] })

    const next = applyEpisodeOverrides(resolution, [folderOverride({ showTitle: 'Star Trek: Deep Space Nine' })])

    expect(next.notes).toEqual([{ kind: 'mismatch', reason: CinemaNameReason.SEASON_FOLDER_MISMATCH }])
  })

  it('a file override numbers an unsorted file and takes it off the shelf', () => {
    const resolution = episode({
      role: CinemaVideoRole.UNSORTED,
      season: 1,
      episode: null,
      title: undefined,
      notes: [{ kind: 'unsorted', reason: CinemaNameReason.NO_EPISODE_MARKER }],
    })

    const next = applyEpisodeOverrides(resolution, [fileOverride({ season: 3, episode: 7, endEpisode: 8 })])

    expect(next.role).toBe(CinemaVideoRole.FEATURE)
    expect(next.season).toBe(3)
    expect(next.episode).toBe(7)
    expect(next.endEpisode).toBe(8)
    expect(next.notes).toEqual([])
    expect(next.show.title).toBe('DS9')
  })

  it('a file override turns an extra into an episode', () => {
    const resolution = episode({ role: CinemaVideoRole.EXTRA, episode: null, extraType: CinemaExtraType.OTHER, extraTitle: 'Pilot' })

    const next = applyEpisodeOverrides(resolution, [fileOverride({ season: 0, episode: 1 })])

    expect(next.role).toBe(CinemaVideoRole.FEATURE)
    expect(next.extraType).toBeUndefined()
    expect(next.extraTitle).toBeUndefined()
    expect(next.season).toBe(0)
  })

  it('drops an end episode that does not come after the episode', () => {
    const next = applyEpisodeOverrides(episode(), [fileOverride({ season: 1, episode: 5, endEpisode: 5 })])
    expect(next.endEpisode).toBeUndefined()
  })

  it('a file override can move the file to another show, over the folder override', () => {
    const next = applyEpisodeOverrides(episode(), [
      fileOverride({ showTitle: 'Star Trek', showYear: 1966, season: 1, episode: 1 }),
      folderOverride({ showTitle: 'Star Trek: Deep Space Nine', showYear: 1993 }),
    ])

    expect(next.show.title).toBe('Star Trek')
    expect(next.show.year).toBe(1966)
    expect(next.episode).toBe(1)
  })

  it('a file override with numbers only still takes its show from the folder override', () => {
    const next = applyEpisodeOverrides(episode(), [
      fileOverride({ season: 2, episode: 4 }),
      folderOverride({ showTitle: 'Star Trek: Deep Space Nine', showYear: 1993 }),
    ])

    expect(next.show.title).toBe('Star Trek: Deep Space Nine')
    expect(next.season).toBe(2)
    expect(next.episode).toBe(4)
  })

  it('gives a file at the library root a show, and a feature when its name numbered it', () => {
    const resolution = episode({
      role: CinemaVideoRole.UNSORTED,
      show: null,
      showFolder: null,
      season: 1,
      episode: 3,
      notes: [{ kind: 'unsorted', reason: CinemaNameReason.NO_SHOW_FOLDER }],
    })

    const next = applyEpisodeOverrides(resolution, [fileOverride({ showTitle: 'Cheers' })])

    expect(next.role).toBe(CinemaVideoRole.FEATURE)
    expect(next.show.title).toBe('Cheers')
    expect(next.notes).toEqual([])
  })

  it('a file at the root with a show but no numbers stays unsorted for want of a marker', () => {
    const resolution = episode({
      role: CinemaVideoRole.UNSORTED,
      show: null,
      showFolder: null,
      season: null,
      episode: null,
      notes: [{ kind: 'unsorted', reason: CinemaNameReason.NO_SHOW_FOLDER }],
    })

    const next = applyEpisodeOverrides(resolution, [fileOverride({ showTitle: 'Cheers' })])

    expect(next.role).toBe(CinemaVideoRole.UNSORTED)
    expect(next.notes).toEqual([{ kind: 'unsorted', reason: CinemaNameReason.NO_EPISODE_MARKER }])
  })

  it('numbers without any show leave a root file unsorted', () => {
    const resolution = episode({
      role: CinemaVideoRole.UNSORTED,
      show: null,
      showFolder: null,
      season: null,
      episode: null,
      notes: [{ kind: 'unsorted', reason: CinemaNameReason.NO_SHOW_FOLDER }],
    })

    const next = applyEpisodeOverrides(resolution, [fileOverride({ season: 1, episode: 1 })])

    expect(next.role).toBe(CinemaVideoRole.UNSORTED)
    expect(next.notes).toEqual([{ kind: 'unsorted', reason: CinemaNameReason.NO_SHOW_FOLDER }])
  })
})

describe('matchOverrideStructure', () => {
  it('is empty without overrides, so a file with none stores no override rows', () => {
    expect(matchOverrideStructure([])).toEqual({})
  })

  it('flattens what the overrides say, so any change to them reads as an identity change', () => {
    const structure = matchOverrideStructure([
      fileOverride({ season: 2, episode: 4 }),
      folderOverride({ showTitle: 'Star Trek: Deep Space Nine', showYear: 1993, tvdbId: '72073' }),
    ])

    expect(structure).toEqual({
      paths: [p('DS9', 'Season 01', 'DS9 - S01E02.mkv'), p('DS9')].join('|'),
      showTitle: 'Star Trek: Deep Space Nine',
      showYear: 1993,
      season: 2,
      episode: 4,
      tvdbId: '72073',
    })
  })
})
