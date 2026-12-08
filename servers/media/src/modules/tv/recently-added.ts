/**
 * The pure half of the Recently Added TV shelf: given the episodes that arrived recently, decide how they
 * appear. Episodes are news together when they arrived in the same indexing run, and a batch reads as the
 * smallest thing that describes it: one episode, a season, or the whole series.
 */
export type RecentEpisodeRow = {
  tvEpisodeId: string
  seasonId: string
  showId: string
  // The indexing run that first brought the episode's file into the library
  runId: string
  createdAt: Date
}

export type RecentlyAddedTvKind = 'episode' | 'season' | 'series'

export type RecentlyAddedTvGroup = {
  kind: RecentlyAddedTvKind
  showId: string
  // Set for episode and season cards
  seasonId: string | null
  // Set for episode cards
  tvEpisodeId: string | null
  episodeCount: number
  addedAt: Date
}

type Batch = {
  showId: string
  episodes: Map<string, RecentEpisodeRow>
}

// A series card for anything wider than a season, or for a show whose every episode is in the batch
function kindOf(batch: Batch, showEpisodeTotal: number): RecentlyAddedTvKind {
  const episodes = [...batch.episodes.values()]
  const seasons = new Set(episodes.map((episode) => episode.seasonId))

  if (episodes.length >= showEpisodeTotal || seasons.size > 1) {
    return 'series'
  }

  return episodes.length > 1 ? 'season' : 'episode'
}

/**
 * Groups recently arrived episodes by show and arrival run, and orders the groups by the newest episode in
 * each. `showEpisodeTotals` holds how many episodes each show has in the library in all.
 */
export function groupRecentlyAddedTv(
  rows: RecentEpisodeRow[],
  showEpisodeTotals: Map<string, number>,
): RecentlyAddedTvGroup[] {
  const batches = new Map<string, Batch>()

  for (const row of rows) {
    const key = `${row.showId}:${row.runId}`
    const batch = batches.get(key) ?? { showId: row.showId, episodes: new Map() }

    if (!batch.episodes.has(row.tvEpisodeId)) {
      batch.episodes.set(row.tvEpisodeId, row)
    }

    batches.set(key, batch)
  }

  return [...batches.values()]
    .map((batch): RecentlyAddedTvGroup => {
      const episodes = [...batch.episodes.values()]
      const kind = kindOf(batch, showEpisodeTotals.get(batch.showId) ?? episodes.length)
      const addedAt = new Date(Math.max(...episodes.map((episode) => episode.createdAt.getTime())))

      return {
        kind,
        showId: batch.showId,
        seasonId: kind === 'series' ? null : episodes[0].seasonId,
        tvEpisodeId: kind === 'episode' ? episodes[0].tvEpisodeId : null,
        episodeCount: episodes.length,
        addedAt,
      }
    })
    .sort((a, b) => b.addedAt.getTime() - a.addedAt.getTime())
}
