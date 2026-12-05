import { isFavorite } from '@cardinalapps/ui/src/lib/media/ratings'

/*
  The id lists behind the Artist and Release play modes, as their legacy views build them. Pure:
  the pages pass their tracks in the order Play uses.
*/

type ModeTrack = {
  id?: number | string,
  musicTrackId?: string,
  playCount?: number | string | null,
  rating?: number | string | null,
}

// The public id playback takes.
export const trackId = (track: ModeTrack): string => track?.musicTrackId ?? String(track?.id ?? '')

// Fisher-Yates, on a copy.
export const shuffle = <T>(ids: T[]): T[] => {
  const shuffled = [...ids]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

export const favoriteIds = (tracks: ModeTrack[]) => tracks.filter((track) => isFavorite(track?.rating)).map(trackId)

export const unheardIds = (tracks: ModeTrack[]) => tracks.filter((track) => !Number(track?.playCount)).map(trackId)

/*
  Most played first, the higher rating breaking a tie. The Artist page keeps only tracks that have
  been played (`playedOnly`); the Release page keeps every track.
*/
export const topTrackIds = (tracks: ModeTrack[], { playedOnly = false } = {}) => [...tracks]
  .sort((a, b) => (
    (Number(b?.playCount) || 0) - (Number(a?.playCount) || 0)
    || (Number(b?.rating) || 0) - (Number(a?.rating) || 0)
  ))
  .filter((track) => !playedOnly || Number(track?.playCount) > 0)
  .map(trackId)
