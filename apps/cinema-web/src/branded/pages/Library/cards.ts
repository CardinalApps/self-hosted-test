import { generatePath } from 'react-router-dom'
import type { PosterCardProps } from '@cardinalapps/ui/media/PosterCard'
import { artworkVersion, movieArtworkUrl, tvArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import type { CinemaUnsortedVideo, MovieListItem, TvShowListItem } from '@cardinalapps/ui/src/store/types/cinema'

import * as routes from '../../../routes'

export type Card = PosterCardProps & { cardKey: string }

// `S1E2`, or `S1E2-E3` for a double episode.
export const episodeCode = (season: number | null | undefined, number: number | null | undefined, endNumber?: number | null) => (
  `S${season ?? 0}E${number ?? 0}${endNumber != null && endNumber !== number ? `-E${endNumber}` : ''}`
)

/*
  A row's art only when the list embedded an artwork row for it (`artwork: true`), with that row's
  version so the browser caches it. A movie without one is a Title Card, and its URL is never asked for.
*/
const posterOf = (rows: MovieListItem['artwork'], url: (version: string) => string) => {
  const version = artworkVersion(rows, 'poster')
  return version ? url(version) : null
}

export const movieCard = (movie: MovieListItem): Card => ({
  cardKey: `movie:${movie.movieId}`,
  shape: 'portrait',
  title: movie.title ?? '',
  subtitle: movie.year ? String(movie.year) : '',
  art: posterOf(movie.artwork, (version) => movieArtworkUrl(movie.movieId, 'poster', { size: 'small_nocrop', version })),
  watched: movie.watched === true,
  to: generatePath(routes.MOVIE, { id: movie.movieId }),
})

export const showCard = (show: TvShowListItem, episodes: (count: number) => string): Card => {
  const total = show.episodeCount ?? 0
  const watched = show.watchedEpisodeCount ?? 0
  return {
    cardKey: `show:${show.tvShowId}`,
    shape: 'portrait',
    title: show.title ?? '',
    subtitle: episodes(total),
    art: posterOf(show.artwork, (version) => tvArtworkUrl('show', show.tvShowId, 'poster', { size: 'small_nocrop', version })),
    progress: total ? watched / total : 0,
    watched: total > 0 && watched >= total,
    to: generatePath(routes.SHOW, { id: show.tvShowId }),
  }
}

export const unsortedCard = (row: CinemaUnsortedVideo, untitled: string): Card => ({
  cardKey: `unsorted:${row.videoId}`,
  shape: 'landscape',
  title: row.fileName || untitled,
  subtitle: row.relativePath ?? '',
})
