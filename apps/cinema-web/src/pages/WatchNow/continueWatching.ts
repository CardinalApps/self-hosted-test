import type { CinemaHistoryEntry, CinemaNextUpEntry } from '@cardinalapps/ui/src/store/types/cinema'

export type ContinueEntry =
  | { kind: 'progress', key: string, entry: CinemaHistoryEntry }
  | { kind: 'next-up', key: string, entry: CinemaNextUpEntry }

export const SHELF_SIZE = 20

/*
  The TV's `continueWatching()`: every viewing in progress, plus each next-up whose show has no
  episode in progress, newest first, keyed by show or movie so two episodes of one show keep only
  the newest, and 20 at most.
*/
export const continueWatching = (inProgress: CinemaHistoryEntry[], nextUp: CinemaNextUpEntry[]): ContinueEntry[] => {
  const showsInProgress = new Set(inProgress.filter((entry) => entry.episode).map((entry) => entry.episode?.season?.show?.tvShowId))
  const rows: { at: string, item: ContinueEntry }[] = [
    ...inProgress.map((entry) => ({
      at: String(entry.updatedAt ?? ''),
      item: {
        kind: 'progress' as const,
        key: entry.episode ? `show:${entry.episode.season?.show?.tvShowId}` : `movie:${entry.movie?.movieId}`,
        entry,
      },
    })),
    ...nextUp
      .filter((entry) => !showsInProgress.has(entry.show?.tvShowId))
      .map((entry) => ({ at: String(entry.lastCompletedAt ?? ''), item: { kind: 'next-up' as const, key: `show:${entry.show?.tvShowId}`, entry } })),
  ]
  rows.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
  const seen = new Set<string>()

  return rows
    .map((row) => row.item)
    .filter((item) => (seen.has(item.key) ? false : (seen.add(item.key), true)))
    .slice(0, SHELF_SIZE)
}
