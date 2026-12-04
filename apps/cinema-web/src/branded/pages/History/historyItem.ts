import { movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import type { CinemaHistoryEntry } from '@cardinalapps/ui/src/store/types/cinema'

export type HistoryArt = { url: string, letterbox: boolean }

export type HistoryItem = {
  id: string,
  kind: 'movie' | 'episode',
  // `Show · S1E2 · Title`, or the movie's title; empty when the entry names neither.
  title: string,
  // The Title Card's words when no art loads: the episode code or the year.
  placeholder: string,
  // Tried in order until one loads.
  art: HistoryArt[],
  progress: number,
  watched: boolean,
  positionSeconds: number,
  createdAt: string,
  videoId?: string,
  // The show's title and the episode's code and title, for the player.
  showTitle?: string,
  episodeLine?: string,
  movieId?: string,
  showId?: string,
}

// At the row's thumbnail size, with room for a 2x screen.
const ART = { w: 400 }

export const episodeCode = (season?: number | null, number?: number | null, endNumber?: number | null) => {
  const code = `S${season ?? 0}E${number ?? 0}`

  return endNumber != null && endNumber !== number ? `${code}-E${endNumber}` : code
}

// One history entry as its row draws it, as the TV's `historyItem` builds it.
export const historyItem = (entry: CinemaHistoryEntry): HistoryItem => {
  const common = {
    id: entry.playbackEntryId,
    progress: entry.progress ?? 0,
    watched: entry.completed === true,
    positionSeconds: entry.positionSeconds ?? 0,
    createdAt: String(entry.createdAt ?? ''),
    videoId: entry.video?.videoId,
  }

  if (entry.episode) {
    const episode = entry.episode
    const season = episode.season
    const show = season?.show
    const code = episodeCode(season?.number, episode.number, episode.endNumber)
    const art: HistoryArt[] = [{ url: tvArtworkUrl('episode', episode.tvEpisodeId, 'still', ART), letterbox: false }]
    if (show?.tvShowId) {
      art.push(
        { url: tvArtworkUrl('show', show.tvShowId, 'backdrop', ART), letterbox: false },
        { url: tvArtworkUrl('show', show.tvShowId, 'poster', ART), letterbox: true },
      )
    }

    return {
      ...common,
      kind: 'episode',
      title: [show?.title, code, episode.title].filter(Boolean).join(' · ') || String(entry.video?.title ?? '').trim(),
      placeholder: code,
      art,
      showTitle: show?.title ?? '',
      episodeLine: [code, episode.title].filter(Boolean).join(' · '),
      showId: show?.tvShowId,
    }
  }

  const movie = entry.movie

  return {
    ...common,
    kind: 'movie',
    title: movie?.title || String(entry.video?.title ?? '').trim(),
    placeholder: movie?.year ? String(movie.year) : '',
    art: movie?.movieId ? [
      { url: movieArtworkUrl(movie.movieId, 'backdrop', ART), letterbox: false },
      { url: movieArtworkUrl(movie.movieId, 'poster', ART), letterbox: true },
    ] : [],
    movieId: movie?.movieId,
  }
}
