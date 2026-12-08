import { useMemo } from 'react'

import { useGetMusicHistoryQuery } from '@cardinalapps/ui/src/store/apis/musicHistory'
import type { MusicTrackType } from '@cardinalapps/ui/src/store/apis/musicTracks'

// History entries report progress as a 0-1 ratio; at this point a track counts as heard
const FINISHED_PROGRESS_RATIO = 0.9
const HISTORY_LOOKBACK = 100

const trackId = (track: MusicTrackType) => track?.musicTrackId ?? String(track?.id ?? '')

/**
 * The ids Resume plays: this release from wherever the user's history left off, i.e. everything
 * from the most recently played track onward, or from the following track when that one was
 * already mostly finished. Empty when this release has no recent history or was heard to the end.
 */
export const useReleaseResume = (releaseId: string, orderedTracks: MusicTrackType[]): string[] => {
  const { data: historyData } = useGetMusicHistoryQuery({
    take: HISTORY_LOOKBACK,
    order: 'DESC',
    release: true,
    metadata: true,
  })

  return useMemo(() => {
    const entries = historyData?.[0] || []
    const lastEntry = entries.find((entry) => entry?.track?.release?.musicReleaseId === releaseId)
    if (!lastEntry) return []

    const lastPlayedId = lastEntry.track?.musicTrackId
    const lastIndex = orderedTracks.findIndex((track) => trackId(track) === lastPlayedId)
    if (lastIndex === -1) return []

    const finished = Number(lastEntry.progress) >= FINISHED_PROGRESS_RATIO
    const startIndex = finished ? lastIndex + 1 : lastIndex
    return startIndex < orderedTracks.length
      ? orderedTracks.slice(startIndex).map(trackId)
      : []
  }, [historyData, orderedTracks, releaseId])
}
