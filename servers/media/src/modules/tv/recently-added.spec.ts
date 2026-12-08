import { groupRecentlyAddedTv, RecentEpisodeRow } from './recently-added'

const at = (day: number, hour = 12) => new Date(Date.UTC(2026, 8, day, hour))

const row = (
  showId: string,
  seasonNumber: number,
  episodeNumber: number,
  runId: string,
  createdAt: Date,
): RecentEpisodeRow => ({
  tvEpisodeId: `${showId}-s${seasonNumber}e${episodeNumber}`,
  seasonId: `${showId}-s${seasonNumber}`,
  showId,
  runId,
  createdAt,
})

const totals = (entries: Record<string, number>) => new Map(Object.entries(entries))

describe('groupRecentlyAddedTv()', () => {
  it('makes an episode card when one episode of a season arrived on its own', () => {
    const groups = groupRecentlyAddedTv([row('show', 1, 5, 'run-2', at(10))], totals({ show: 5 }))

    expect(groups).toEqual([{
      kind: 'episode',
      showId: 'show',
      seasonId: 'show-s1',
      tvEpisodeId: 'show-s1e5',
      episodeCount: 1,
      addedAt: at(10),
    }])
  })

  it('makes a season card when several episodes of one season arrived together', () => {
    const groups = groupRecentlyAddedTv([
      row('show', 2, 1, 'run-2', at(10, 12)),
      row('show', 2, 2, 'run-2', at(10, 13)),
    ], totals({ show: 12 }))

    expect(groups).toEqual([{
      kind: 'season',
      showId: 'show',
      seasonId: 'show-s2',
      tvEpisodeId: null,
      episodeCount: 2,
      addedAt: at(10, 13),
    }])
  })

  it('makes a series card when episodes from more than one season arrived together', () => {
    const groups = groupRecentlyAddedTv([
      row('show', 1, 9, 'run-2', at(10)),
      row('show', 2, 1, 'run-2', at(10)),
    ], totals({ show: 20 }))

    expect(groups).toMatchObject([{ kind: 'series', showId: 'show', seasonId: null, tvEpisodeId: null, episodeCount: 2 }])
  })

  it('makes a series card for a show that is entirely new to the library, even with one season', () => {
    const groups = groupRecentlyAddedTv([
      row('show', 1, 1, 'run-1', at(10)),
      row('show', 1, 2, 'run-1', at(10)),
      row('show', 1, 3, 'run-1', at(10)),
    ], totals({ show: 3 }))

    expect(groups).toMatchObject([{ kind: 'series', showId: 'show', episodeCount: 3 }])
  })

  it('makes a series card for a new show whose only episode just arrived', () => {
    const groups = groupRecentlyAddedTv([row('pilot', 1, 1, 'run-1', at(10))], totals({ pilot: 1 }))

    expect(groups).toMatchObject([{ kind: 'series', showId: 'pilot', episodeCount: 1 }])
  })

  // Arriving together means arriving in the same indexing run; episodes of the same show days apart are separate news
  it('keeps episodes of one show that arrived in different runs on separate cards', () => {
    const groups = groupRecentlyAddedTv([
      row('show', 1, 6, 'run-3', at(12)),
      row('show', 1, 5, 'run-2', at(10)),
    ], totals({ show: 6 }))

    expect(groups).toMatchObject([
      { kind: 'episode', tvEpisodeId: 'show-s1e6', addedAt: at(12) },
      { kind: 'episode', tvEpisodeId: 'show-s1e5', addedAt: at(10) },
    ])
  })

  it('orders the cards by the newest episode in each', () => {
    const groups = groupRecentlyAddedTv([
      row('older', 1, 1, 'run-2', at(9)),
      row('newer', 1, 4, 'run-3', at(11)),
      row('older', 1, 2, 'run-2', at(11, 18)),
    ], totals({ older: 10, newer: 10 }))

    expect(groups.map((group) => group.showId)).toEqual(['older', 'newer'])
  })

  // An episode with two versions arrives as two files, but it is still one episode
  it('counts an episode that arrived as several files once', () => {
    const groups = groupRecentlyAddedTv([
      row('show', 1, 5, 'run-2', at(10)),
      row('show', 1, 5, 'run-2', at(10)),
    ], totals({ show: 5 }))

    expect(groups).toMatchObject([{ kind: 'episode', episodeCount: 1 }])
  })
})
