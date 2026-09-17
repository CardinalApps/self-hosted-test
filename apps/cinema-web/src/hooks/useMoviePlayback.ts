import { useCallback } from 'react'

import { useLazyGetMovieQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { movieArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'

import useCinemaPlayback from './useCinemaPlayback'
import { primaryVersion, versionToPlayables } from '../lib/cinemaSources'

/**
 * Plays a movie from anywhere a movie is only a title and an id.
 *
 * Which files a movie has is known only to its detail response - a list row carries no versions -
 * so a play button on a tile fetches the detail first and then plays the primary version, resume
 * position and all.
 */
export default function useMoviePlayback() {
  const play = useCinemaPlayback()
  const [fetchMovie] = useLazyGetMovieQuery()

  return useCallback(async (movieId: string) => {
    const detail = await fetchMovie({ id: movieId }, true).unwrap().catch(() => null)
    const version = primaryVersion(detail?.versions)

    if (!detail || !version) {
      return
    }

    play(versionToPlayables(version, {
      kind: 'movie',
      title: detail.title,
      subtitle: detail.year ? String(detail.year) : undefined,
      poster: movieArtworkUrl(detail.movieId, 'poster', 'medium_nocrop'),
      resume: detail.resume,
    }))
  }, [fetchMovie, play])
}
