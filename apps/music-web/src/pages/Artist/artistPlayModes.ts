import { artistTrackId, favoriteIds, shuffle, topTrackIds, unheardIds } from '../../hooks/playModes'

import { discographyTrackIds, discographyTracks, type DiscographyEntry } from './discography'

export type ArtistPlayModeKey = 'play' | 'chronology' | 'true-shuffle' | 'favorites' | 'unheard' | 'top-tracks'

export type ArtistPlayMode = {
  key: ArtistPlayModeKey,
  // What the mode would play, for whether it can play at all.
  ids: string[],
  // What it plays when pressed; True Shuffle deals a new order each time.
  getIds: () => string[],
}

/**
 * The one-press modes that build a queue out of the discography client-side, in the order the
 * page offers them. Pass the discography newest release first, the order Play uses.
 */
export const artistPlayModes = (discography: DiscographyEntry[]): ArtistPlayMode[] => {
  const newestFirstIds = discographyTrackIds(discography)
  const oldestFirstIds = discographyTrackIds([...discography].reverse())
  const tracks = discographyTracks(discography)
  const favorites = favoriteIds(tracks, artistTrackId)
  const unheard = unheardIds(tracks, artistTrackId)
  const top = topTrackIds(tracks, artistTrackId, { playedOnly: true })

  return [
    { key: 'play', ids: newestFirstIds, getIds: () => newestFirstIds },
    { key: 'chronology', ids: oldestFirstIds, getIds: () => oldestFirstIds },
    { key: 'true-shuffle', ids: newestFirstIds, getIds: () => shuffle(newestFirstIds) },
    { key: 'favorites', ids: favorites, getIds: () => favorites },
    { key: 'unheard', ids: unheard, getIds: () => unheard },
    { key: 'top-tracks', ids: top, getIds: () => top },
  ]
}
