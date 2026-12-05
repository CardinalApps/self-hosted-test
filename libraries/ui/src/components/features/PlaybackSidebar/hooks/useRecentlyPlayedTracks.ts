import { useGetMusicHistoryQuery } from '../../../../store/apis/musicHistory'
import type { MusicTrackType } from '../../../../store/apis/musicTracks'

export const RECENTLY_PLAYED_PER_PAGE = 4
export const RECENTLY_PLAYED_MAX_PAGES = 3

// History repeats a track every time it is played, so extra rows are fetched to survive the dedupe
const HISTORY_FETCH_SIZE = 40

/**
 * The latest listens, each track once at its most recent play, capped at
 * `RECENTLY_PLAYED_PER_PAGE * RECENTLY_PLAYED_MAX_PAGES`.
 */
export const useRecentlyPlayedTracks = (): MusicTrackType[] => {
  const { data } = useGetMusicHistoryQuery({
    take: HISTORY_FETCH_SIZE,
    order: 'DESC',
  })

  const entries = Array.isArray(data) ? data[0] : []

  const tracks: MusicTrackType[] = []
  const seen = new Set<string>()
  for (const entry of entries) {
    if (!entry.track || seen.has(entry.track.musicTrackId)) {
      continue
    }
    seen.add(entry.track.musicTrackId)
    tracks.push(entry.track)
    if (tracks.length === RECENTLY_PLAYED_PER_PAGE * RECENTLY_PLAYED_MAX_PAGES) {
      break
    }
  }

  return tracks
}
