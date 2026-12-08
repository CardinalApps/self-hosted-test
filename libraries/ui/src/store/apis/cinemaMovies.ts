import queryParams from '../../lib/net/queryParams'

import {
  CinemaCounts,
  CinemaGenreWithCounts,
  CinemaUnsortedVideo,
  MovieDetail,
  MovieListItem,
} from '../types/cinema'
import { CommonOrderParams, PaginationParams } from '../types/api'
import { getNextPageParam, getPreviousPageParam, ITEMS_PER_RTK_PAGE } from '../utils/infiniteScroll'
import { baseMediaServerApi } from './baseMediaServerApi'

export type CinemaMoviesOrderBy = 'title' | 'year' | 'createdAt'

export type CinemaMoviesQuery = PaginationParams & {
  order?: CommonOrderParams,
  orderBy?: CinemaMoviesOrderBy,
  genres?: boolean,
  artwork?: boolean,
  genre?: string,
  q?: string,
  watched?: boolean,
  favorites?: boolean,
  libraries?: string[],
}

// `watched` is the one filter that is meaningful as false, so it cannot be folded into a truthy test
const moviesQueryParams = (query: CinemaMoviesQuery) => ({
  ...(typeof query.skip !== 'undefined' && { skip: query.skip }),
  ...(query.take && { take: query.take }),
  ...(query.order && { order: query.order }),
  ...(query.orderBy && { orderBy: query.orderBy }),
  ...(query.genres && { genres: query.genres }),
  ...(query.artwork && { artwork: query.artwork }),
  ...(query.genre && { genre: query.genre }),
  ...(query.q && { q: query.q }),
  ...(typeof query.watched === 'boolean' && { watched: query.watched }),
  ...(query.favorites && { favorites: query.favorites }),
  ...(query.libraries?.length && { libraries: query.libraries }),
})

export const cinemaMoviesApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['CinemaMovies', 'CinemaWatchState'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /**
       * Infinite scroll, for the Movies grid.
       */
      getInfiniteMovies: builder.infiniteQuery<
        [MovieListItem[], number],
        Omit<CinemaMoviesQuery, 'take' | 'skip'>,
        PaginationParams
      >({
        infiniteQueryOptions: {
          initialPageParam: {
            take: ITEMS_PER_RTK_PAGE,
            skip: 0,
          },
          maxPages: 4,
          getNextPageParam,
          getPreviousPageParam,
        },
        query({ queryArg, pageParam }) {
          return queryParams('/cinema/movies', moviesQueryParams({ ...queryArg, ...pageParam }))
        },
        providesTags: ['CinemaMovies', 'CinemaWatchState'],
      }),

      getMovies: builder.query<[MovieListItem[], number], CinemaMoviesQuery>({
        query: (query) => queryParams('/cinema/movies', moviesQueryParams(query)),
        providesTags: ['CinemaMovies', 'CinemaWatchState'],
      }),

      getMovie: builder.query<MovieDetail, { id: string }>({
        query: ({ id }) => `/cinema/movie/${id}`,
        providesTags: ['CinemaMovies', 'CinemaWatchState'],
      }),

      getCinemaGenres: builder.query<
        [CinemaGenreWithCounts[], number],
        PaginationParams & {
          order?: CommonOrderParams,
          orderBy?: 'name' | 'sortName' | 'createdAt',
        }
      >({
        query: ({ take, skip, order, orderBy }) => queryParams('/cinema/genres', {
          ...(take && { take }),
          ...(typeof skip !== 'undefined' && { skip }),
          ...(order && { order }),
          ...(orderBy && { orderBy }),
        }),
        providesTags: ['CinemaMovies'],
      }),

      getCinemaCounts: builder.query<CinemaCounts, void>({
        query: () => '/cinema/counts',
        providesTags: ['CinemaMovies'],
      }),

      // Videos whose names did not fit the folder rules. They still play, from the movie stream route
      getUnsortedVideos: builder.query<
        [CinemaUnsortedVideo[], number],
        PaginationParams & { order?: CommonOrderParams }
      >({
        query: ({ take, skip, order }) => queryParams('/cinema/unsorted', {
          ...(take && { take }),
          ...(typeof skip !== 'undefined' && { skip }),
          ...(order && { order }),
        }),
        providesTags: ['CinemaMovies'],
      }),
    }),
  })

export const {
  useGetInfiniteMoviesInfiniteQuery,
  useGetMoviesQuery,
  useGetMovieQuery,
  useLazyGetMovieQuery,
  useGetCinemaGenresQuery,
  useGetCinemaCountsQuery,
  useGetUnsortedVideosQuery,
} = cinemaMoviesApi
