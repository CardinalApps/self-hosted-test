import { isFavorite } from '@cardinalapps/ui/src/lib/media/ratings'

/*
  The id lists behind the Artist and Release play modes. Pure: the pages pass their tracks in the
  order Play uses, and how a track becomes the id playback takes.
*/

export type ModeTrack = {
  id?: number | string,
  musicTrackId?: string,
  playCount?: number | string | null,
  rating?: number | string | null,
}

export type TrackIdOf<T extends ModeTrack> = (track: T) => string

// The Release page's id: the public id, or the numeric one as a string.
export const releaseTrackId = (track: ModeTrack): string => track?.musicTrackId ?? String(track?.id ?? '')

// The Artist page's id: the public id alone.
export const artistTrackId = (track: ModeTrack) => track.musicTrackId as string

// Fisher-Yates, on a copy.
export const shuffle = <T>(ids: T[]): T[] => {
  const shuffled = [...ids]
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]
  }
  return shuffled
}

export const favoriteIds = <T extends ModeTrack>(tracks: T[], toId: TrackIdOf<T>) => tracks.filter((track) => isFavorite(track?.rating)).map(toId)

export const unheardIds = <T extends ModeTrack>(tracks: T[], toId: TrackIdOf<T>) => tracks.filter((track) => !Number(track?.playCount)).map(toId)

/*
  Most played first, the higher rating breaking a tie. The Artist page keeps only tracks that have
  been played (`playedOnly`); the Release page keeps every track.
*/
export const topTrackIds = <T extends ModeTrack>(tracks: T[], toId: TrackIdOf<T>, { playedOnly = false } = {}) => [...tracks]
  .sort((a, b) => (
    (Number(b?.playCount) || 0) - (Number(a?.playCount) || 0)
    || (Number(b?.rating) || 0) - (Number(a?.rating) || 0)
  ))
  .filter((track) => !playedOnly || Number(track?.playCount) > 0)
  .map(toId)
