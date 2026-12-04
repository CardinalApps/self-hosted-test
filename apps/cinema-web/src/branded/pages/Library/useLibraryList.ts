import { useMemo, useState } from 'react'

import { useGetInfiniteMoviesInfiniteQuery, useGetUnsortedVideosQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { useGetInfiniteShowsInfiniteQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
import type { CinemaUnsortedVideo, MovieListItem, TvShowListItem } from '@cardinalapps/ui/src/store/types/cinema'

import { PAGE_SIZE, sortOf } from './config'
import type { Filters, LibraryKind } from './config'

export type Row =
  | { kind: 'movie', movie: MovieListItem }
  | { kind: 'show', show: TvShowListItem }
  | { kind: 'unsorted', video: CinemaUnsortedVideo }

export type LibraryList = {
  status: 'loading' | 'ready' | 'error',
  error?: unknown,
  // The rows the grid holds, from `offset`: earlier pages are let go as the grid scrolls on, and come back on the way up.
  rows: Row[],
  offset: number,
  total: number,
  hasNext: boolean,
  hasPrevious: boolean,
  fetching: boolean,
  next: () => void,
  previous: () => void,
  retry: () => void,
}

type Page<T> = { pages: [T[], number][], pageParams: { skip?: number }[] }

const fromPages = <T>(data: Page<T> | undefined, wrap: (item: T) => Row) => ({
  rows: data?.pages.flatMap(([items]) => items.map(wrap)) ?? [],
  offset: data?.pageParams[0]?.skip ?? 0,
  total: data?.pages[0]?.[1] ?? 0,
})

/*
  One library's grid, a page of 40 at a time, as the TV pages it. Movies and shows scroll through
  RTK's infinite queries; Unsorted is a short list of files, read in one request that grows by a page.
*/
export const useLibraryList = (kind: LibraryKind, filters: Filters): LibraryList => {
  const sort = sortOf(kind, filters.sort)
  const unsorted = filters.view === 'unsorted'
  const [unsortedTake, setUnsortedTake] = useState(PAGE_SIZE)
  const common = {
    order: sort.order,
    artwork: true,
    ...(filters.genre !== 'any' && { genre: filters.genre }),
    ...(filters.q && { q: filters.q }),
  }

  const movies = useGetInfiniteMoviesInfiniteQuery({
    ...common,
    orderBy: sort.orderBy as 'title' | 'year' | 'createdAt',
    ...(filters.watched !== 'any' && { watched: filters.watched === 'watched' }),
  }, { skip: kind !== 'movies' || unsorted })

  const shows = useGetInfiniteShowsInfiniteQuery({ ...common, orderBy: sort.orderBy }, { skip: kind !== 'tv' })

  const loose = useGetUnsortedVideosQuery({ take: unsortedTake, skip: 0 }, { skip: !unsorted })

  const moviePage = useMemo(() => fromPages(movies.currentData, (movie: MovieListItem): Row => ({ kind: 'movie', movie })), [movies.currentData])
  const showPage = useMemo(() => fromPages(shows.currentData, (show: TvShowListItem): Row => ({ kind: 'show', show })), [shows.currentData])
  const loosePage = useMemo(() => ({
    rows: (loose.data?.[0] ?? []).map((video): Row => ({ kind: 'unsorted', video })),
    offset: 0,
    total: loose.data?.[1] ?? 0,
  }), [loose.data])

  if (unsorted) {
    return {
      status: loose.data ? 'ready' : loose.isError ? 'error' : 'loading',
      error: loose.error,
      ...loosePage,
      hasNext: loosePage.rows.length < loosePage.total,
      hasPrevious: false,
      fetching: loose.isFetching,
      next: () => { if (!loose.isFetching) setUnsortedTake(loosePage.rows.length + PAGE_SIZE) },
      previous: () => {},
      retry: () => { void loose.refetch() },
    }
  }

  const query = kind === 'movies' ? movies : shows
  const page = kind === 'movies' ? moviePage : showPage

  return {
    status: query.currentData ? 'ready' : query.isError ? 'error' : 'loading',
    error: query.error,
    ...page,
    hasNext: query.hasNextPage,
    hasPrevious: query.hasPreviousPage,
    fetching: query.isFetching,
    next: () => { if (!query.isFetching && query.hasNextPage) void query.fetchNextPage() },
    previous: () => { if (!query.isFetching && query.hasPreviousPage) void query.fetchPreviousPage() },
    retry: () => { void query.refetch() },
  }
}
