import type { ModeTrack } from '../../hooks/playModes'
import { favoriteIds, releaseTrackId, shuffle, topTrackIds, unheardIds } from '../../hooks/playModes'

export type ReleasePlayModeKey = 'play' | 'shuffle' | 'favorites' | 'unheard' | 'top-tracks' | 'resume'

export type ReleasePlayMode = {
  key: ReleasePlayModeKey,
  // What the mode would play, for whether it can play at all.
  ids: string[],
  // What it plays when pressed; Shuffle deals a new order each time.
  getIds: () => string[],
}

/**
 * The release's one-press modes, in the order the page offers them. Pass the tracks in play order
 * and the ids Resume would play (`useReleaseResume`).
 */
export const releasePlayModes = (orderedTracks: ModeTrack[], resumeIds: string[]): ReleasePlayMode[] => {
  const ordered = orderedTracks.map(releaseTrackId)
  const favorites = favoriteIds(orderedTracks, releaseTrackId)
  const unheard = unheardIds(orderedTracks, releaseTrackId)
  const top = topTrackIds(orderedTracks, releaseTrackId)

  return [
    { key: 'play', ids: ordered, getIds: () => ordered },
    { key: 'shuffle', ids: ordered, getIds: () => shuffle(ordered) },
    { key: 'favorites', ids: favorites, getIds: () => favorites },
    { key: 'unheard', ids: unheard, getIds: () => unheard },
    { key: 'top-tracks', ids: top, getIds: () => top },
    { key: 'resume', ids: resumeIds, getIds: () => resumeIds },
  ]
}
