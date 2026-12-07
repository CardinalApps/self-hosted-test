import { useMemo, useState } from 'react'

import { useAppDispatch } from '@cardinalapps/ui/src/hooks/useAppDispatch'
import type { InfinitePages, VirtualPagingOptions } from '@cardinalapps/ui/src/hooks/useVirtualRows'
import { cinemaMoviesApi, useGetInfiniteMoviesInfiniteQuery, useGetUnsortedVideosQuery } from '@cardinalapps/ui/src/store/apis/cinemaMovies'
import { cinemaShowsApi, useGetInfiniteShowsInfiniteQuery } from '@cardinalapps/ui/src/store/apis/cinemaShows'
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
  // The pages the grid holds: earlier ones are let go as it scrolls on, and come back on the way up.
  data: InfinitePages<Row> | undefined,
  total: number,
  paging: VirtualPagingOptions,
  retry: () => void,
  // Back to the first page, letting go of the pages held further down.
  restart: () => void,
}

type Page<T> = { pages: [T[], number][], pageParams: { skip?: number, take?: number }[] }

const wrapPages = <T>(data: Page<T> | undefined, wrap: (item: T) => Row): InfinitePages<Row> | undefined => data && {
  pages: data.pages.map(([items, total]) => [items.map(wrap), total]),
  pageParams: data.pageParams,
}

const noop = () => {}

/*
  One library's grid, a page of 40 at a time, as the TV pages it. Movies and shows scroll through
  RTK's infinite queries, starting on `start`'s page, narrowed to the header's libraries; Unsorted
  is a short list of files, read in one request that grows by a page, and cut into pages for the
  grid. Legacy never narrowed Unsorted, so it isn't.
*/
export const useLibraryList = (kind: LibraryKind, filters: Filters, start: { take: number, skip: number }, scope: { libraries: string[], pending: boolean }): LibraryList => {
  const dispatch = useAppDispatch()
  const sort = sortOf(kind, filters.sort)
  const unsorted = filters.view === 'unsorted'
  const [unsortedTake, setUnsortedTake] = useState(PAGE_SIZE)
  const common = {
    order: sort.order,
    artwork: true,
    ...(filters.genre !== 'any' && { genre: filters.genre }),
    ...(filters.q && { q: filters.q }),
    ...(scope.libraries.length > 0 && { libraries: scope.libraries }),
  }

  const movieArgs = {
    ...common,
    orderBy: sort.orderBy as 'title' | 'year' | 'createdAt',
    ...(filters.watched !== 'any' && { watched: filters.watched === 'watched' }),
  }
  const showArgs = { ...common, orderBy: sort.orderBy }

  const movies = useGetInfiniteMoviesInfiniteQuery(movieArgs, { skip: kind !== 'movies' || unsorted || scope.pending, initialPageParam: start })
  const shows = useGetInfiniteShowsInfiniteQuery(showArgs, { skip: kind !== 'tv' || scope.pending, initialPageParam: start })
  const loose = useGetUnsortedVideosQuery({ take: unsortedTake, skip: 0 }, { skip: !unsorted })

  const moviePages = useMemo(() => wrapPages(movies.currentData, (movie: MovieListItem): Row => ({ kind: 'movie', movie })), [movies.currentData])
  const showPages = useMemo(() => wrapPages(shows.currentData, (show: TvShowListItem): Row => ({ kind: 'show', show })), [shows.currentData])
  const loosePages = useMemo(() => {
    if (!loose.data) {
      return undefined
    }
    const [videos, total] = loose.data
    const pages = Array.from({ length: Math.max(1, Math.ceil(videos.length / PAGE_SIZE)) }, (_, i) => i * PAGE_SIZE)
    return {
      pages: pages.map((skip): [Row[], number] => [videos.slice(skip, skip + PAGE_SIZE).map((video): Row => ({ kind: 'unsorted', video })), total]),
      pageParams: pages.map((skip) => ({ skip, take: PAGE_SIZE })),
    }
  }, [loose.data])

  if (unsorted) {
    const total = loose.data?.[1] ?? 0
    const held = loose.data?.[0].length ?? 0
    return {
      status: loose.data ? 'ready' : loose.isError ? 'error' : 'loading',
      error: loose.error,
      data: loosePages,
      total,
      paging: {
        isSuccess: loose.isSuccess,
        hasNextPage: held < total,
        hasPreviousPage: false,
        fetchNextPage: () => setUnsortedTake(held + PAGE_SIZE),
        fetchPreviousPage: noop,
        isFetchingNextPage: loose.isFetching,
        isFetchingPreviousPage: false,
      },
      retry: () => { void loose.refetch() },
      restart: () => { void loose.refetch() },
    }
  }

  const query = kind === 'movies' ? movies : shows
  const data = kind === 'movies' ? moviePages : showPages

  // The cache keeps its pages on a refetch, so the first page and the total stand in for them until it lands.
  const restart = () => {
    const emptied = <T>(draft: { pages: [T[], number][] }) => ({ pages: [[[], draft.pages[0]?.[1] ?? 0] as [T[], number]], pageParams: [{ take: PAGE_SIZE, skip: 0 }] })
    if (kind === 'movies') {
      dispatch(cinemaMoviesApi.util.updateQueryData('getInfiniteMovies', movieArgs, emptied))
    } else {
      dispatch(cinemaShowsApi.util.updateQueryData('getInfiniteShows', showArgs, emptied))
    }
    void query.refetch()
  }

  return {
    status: query.currentData ? 'ready' : query.isError ? 'error' : 'loading',
    error: query.error,
    data,
    total: data?.pages[0]?.[1] ?? 0,
    paging: {
      isSuccess: query.isSuccess,
      hasNextPage: query.hasNextPage,
      hasPreviousPage: query.hasPreviousPage,
      fetchNextPage: query.fetchNextPage,
      fetchPreviousPage: query.fetchPreviousPage,
      isFetchingNextPage: query.isFetchingNextPage,
      isFetchingPreviousPage: query.isFetchingPreviousPage,
    },
    retry: () => { void query.refetch() },
    restart,
  }
}
