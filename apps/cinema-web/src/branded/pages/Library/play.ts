import { useCallback } from 'react'

import { useLazyGetMovieQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { useLazyGetCinemaVideosQuery } from '@cardinalapps/ui/src/store/apis/videos'
import { movieArtworkUrl } from '@cardinalapps/ui/src/lib/mediaServer/resourceUrl'
import type { CinemaUnsortedVideo, MovieDetail } from '@cardinalapps/ui/src/store/types/cinema'

import useCinemaPlayback from '../../../hooks/useCinemaPlayback'
import { versionToPlayables } from '../../../lib/cinemaSources'

// The version holding the resume point, else the first: the TV's `resumeVersion`.
export const resumeVersion = (movie: MovieDetail) => Math.max(0, (movie.versions ?? []).findIndex(
  (version) => (version.parts ?? []).some((part) => part.videoId === movie.resume?.videoId),
))

/*
  The Play key on a movie card: the movie's detail names its files, so it's fetched first, then the
  version with the resume point plays from there.
*/
export const usePlayMovie = () => {
  const play = useCinemaPlayback()
  const [fetchMovie] = useLazyGetMovieQuery()

  return useCallback(async (movieId: string) => {
    const movie = await fetchMovie({ id: movieId }, true).unwrap().catch(() => null)
    const version = movie?.versions?.[resumeVersion(movie)]
    if (!movie || !version) {
      return
    }
    const playables = versionToPlayables(version, {
      kind: 'movie',
      title: movie.title,
      subtitle: movie.year ? String(movie.year) : undefined,
      poster: movieArtworkUrl(movie.movieId, 'poster', 'medium_nocrop'),
      resume: movie.resume,
    })
    void play(playables, Math.max(0, playables.findIndex((playable) => playable.resumeAtSeconds !== undefined)))
  }, [fetchMovie, play])
}

// An unsorted file plays through the movie stream, named by its file.
export const usePlayUnsorted = () => {
  const play = useCinemaPlayback()
  const [fetchVideos] = useLazyGetCinemaVideosQuery()

  return useCallback(async (row: CinemaUnsortedVideo) => {
    const [part] = await fetchVideos({ ids: [row.videoId] }, true).unwrap().catch(() => [])
    if (part) {
      void play([{ kind: 'movie', part, title: row.fileName }])
    }
  }, [fetchVideos, play])
}
