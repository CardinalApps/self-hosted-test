import { useMemo } from 'react'

import { useAppSelector } from '@cardinalapps/ui/src/hooks/useAppSelector'
import { librarySelectors } from '@cardinalapps/ui/src/store/slices/library'
import { useGetMoviesQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { useGetShowsQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import type { CinemaArtwork, CinemaArtworkSize, MovieListItem, TvShowListItem } from '@cardinalapps/ui/src/store/types/cinema'

export type HeroPick =
  | { kind: 'movie', id: string, movie: MovieListItem }
  | { kind: 'show', id: string, show: TvShowListItem }

const CANDIDATE_LIMIT = 200
const SPOTLIGHT_LIMIT = 3
const TOP_PICKS_LIMIT = 20

// 32-bit FNV-1a, the same hash the server's day-stable Music spotlight uses
const fnv1a = (value: string): number => {
  let hash = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

const hasArtwork = (artwork: CinemaArtwork[] | undefined, kind: CinemaArtwork['kind']) => (
  !!artwork?.some((row) => row.kind === kind)
)

const artworkOf = (pick: HeroPick) => pick.kind === 'movie' ? pick.movie.artwork : pick.show.artwork

// The largest backdrop the server has rendered for a pick; the large size arrives with the next artwork job
export const backdropSizeOf = (pick: HeroPick): CinemaArtworkSize => (
  artworkOf(pick)?.some((row) => row.kind === 'backdrop' && row.size === 'large_nocrop') ? 'large_nocrop' : 'medium_nocrop'
)

const isFinished = (pick: HeroPick) => (
  pick.kind === 'movie'
    ? pick.movie.watched
    : pick.show.episodeCount > 0 && pick.show.watchedEpisodeCount >= pick.show.episodeCount
)

/*
  Stand-ins for the hero's picks until the real pick logic exists: a shuffle of the library that holds for the
  whole day, so the page doesn't reshuffle on every visit. The spotlights are the first few titles with a backdrop,
  films first because they can be played straight from the hero, and the top picks are what is left, unfinished
  first.
*/
export default function useHeroPicks() {
  const libraries = useAppSelector(librarySelectors.current)
  const scope = libraries?.length ? { libraries } : {}
  const movies = useGetMoviesQuery({ artwork: true, take: CANDIDATE_LIMIT, orderBy: 'createdAt', order: 'DESC', ...scope })
  const shows = useGetShowsQuery({ artwork: true, take: CANDIDATE_LIMIT, orderBy: 'createdAt', order: 'DESC', ...scope })

  return useMemo(() => {
    const day = new Date().toISOString().slice(0, 10)
    const candidates: HeroPick[] = [
      ...(movies.data?.[0] ?? []).map((movie): HeroPick => ({ kind: 'movie', id: movie.movieId, movie })),
      ...(shows.data?.[0] ?? []).map((show): HeroPick => ({ kind: 'show', id: show.tvShowId, show })),
    ]
    const shuffled = candidates
      .map((pick) => ({ pick, seed: fnv1a(`${day}:${pick.kind}:${pick.id}`) }))
      .sort((a, b) => a.seed - b.seed)
      .map(({ pick }) => pick)

    const withBackdrop = shuffled.filter((pick) => hasArtwork(artworkOf(pick), 'backdrop'))
    const spotlights = [
      ...withBackdrop.filter((pick) => pick.kind === 'movie'),
      ...withBackdrop.filter((pick) => pick.kind === 'show'),
    ].slice(0, SPOTLIGHT_LIMIT)

    const rest = shuffled.filter((pick) => !spotlights.includes(pick) && hasArtwork(artworkOf(pick), 'poster'))
    const topPicks = [...rest.filter((pick) => !isFinished(pick)), ...rest.filter(isFinished)].slice(0, TOP_PICKS_LIMIT)

    return {
      isLoading: movies.isLoading || shows.isLoading,
      spotlights,
      topPicks,
    }
  }, [movies.data, shows.data, movies.isLoading, shows.isLoading])
}
