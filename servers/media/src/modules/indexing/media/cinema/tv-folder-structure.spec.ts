import { describe, test, expect } from '@jest/globals'

import { CinemaExtraType, CinemaNameReason, CinemaVideoRole } from '../../../cinema/enums'
import { parseEpisodeName, parseSeasonFolder, resolveEpisode } from './tv-folder-structure'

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
})
