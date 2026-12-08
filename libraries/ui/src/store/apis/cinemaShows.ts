import queryParams from '../../lib/net/queryParams'

import {
  RecentlyAddedTvItem,
  TvEpisodeDetail,
  TvEpisodeListItem,
  TvShowDetail,
  TvShowListItem,
} from '../types/cinema'
import { CommonOrderParams, PaginationParams } from '../types/api'
import { getNextPageParam, getPreviousPageParam, ITEMS_PER_RTK_PAGE } from '../utils/infiniteScroll'
import { baseMediaServerApi } from './baseMediaServerApi'

export type CinemaShowsOrderBy = 'title' | 'year' | 'createdAt' | 'newestEpisodeAt'

export type CinemaShowsQuery = PaginationParams & {
  order?: CommonOrderParams,
  orderBy?: CinemaShowsOrderBy,
  genres?: boolean,
  artwork?: boolean,
  genre?: string,
  q?: string,
  favorites?: boolean,
  libraries?: string[],
}

const showsQueryParams = (query: CinemaShowsQuery) => ({
  ...(typeof query.skip !== 'undefined' && { skip: query.skip }),
  ...(query.take && { take: query.take }),
  ...(query.order && { order: query.order }),
  ...(query.orderBy && { orderBy: query.orderBy }),
  ...(query.genres && { genres: query.genres }),
  ...(query.artwork && { artwork: query.artwork }),
  ...(query.genre && { genre: query.genre }),
  ...(query.q && { q: query.q }),
  ...(query.favorites && { favorites: query.favorites }),
  ...(query.libraries?.length && { libraries: query.libraries }),
})

export const cinemaShowsApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['CinemaShows', 'CinemaEpisodes', 'CinemaWatchState'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /**
       * Infinite scroll, for the TV grid.
       */
      getInfiniteShows: builder.infiniteQuery<
        [TvShowListItem[], number],
        Omit<CinemaShowsQuery, 'take' | 'skip'>,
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
          return queryParams('/cinema/shows', showsQueryParams({ ...queryArg, ...pageParam }))
        },
        providesTags: ['CinemaShows', 'CinemaWatchState'],
      }),

      getShows: builder.query<[TvShowListItem[], number], CinemaShowsQuery>({
        query: (query) => queryParams('/cinema/shows', showsQueryParams(query)),
        providesTags: ['CinemaShows', 'CinemaWatchState'],
      }),

      getShow: builder.query<TvShowDetail, { id: string }>({
        query: ({ id }) => `/cinema/show/${id}`,
        providesTags: ['CinemaShows', 'CinemaWatchState'],
      }),

      // One season's episodes, with the caller's progress on each
      getShowEpisodes: builder.query<
        [TvEpisodeListItem[], number],
        PaginationParams & {
          id: string,
          season?: number,
          order?: CommonOrderParams,
          orderBy?: 'number' | 'createdAt' | 'airDate',
        }
      >({
        query: ({ id, season, take, skip, order, orderBy }) => queryParams(`/cinema/show/${id}/episodes`, {
          ...(typeof season === 'number' && { season }),
          ...(take && { take }),
          ...(typeof skip !== 'undefined' && { skip }),
          ...(order && { order }),
          ...(orderBy && { orderBy }),
        }),
        providesTags: ['CinemaEpisodes', 'CinemaWatchState'],
      }),

      // Episodes across shows, which is the recently-added-episodes shelf when ordered by createdAt
      getEpisodes: builder.query<
        [TvEpisodeListItem[], number],
        PaginationParams & {
          show?: string,
          libraries?: string[],
          order?: CommonOrderParams,
          orderBy?: 'createdAt' | 'airDate',
        }
      >({
        query: ({ show, libraries, take, skip, order, orderBy }) => queryParams('/cinema/episodes', {
          ...(show && { show }),
          ...(libraries?.length && { libraries }),
          ...(take && { take }),
          ...(typeof skip !== 'undefined' && { skip }),
          ...(order && { order }),
          ...(orderBy && { orderBy }),
        }),
        providesTags: ['CinemaEpisodes', 'CinemaWatchState'],
      }),

      // The recently added TV shelf: arrivals as episode, season and series cards
      getRecentlyAddedTv: builder.query<[RecentlyAddedTvItem[], number], PaginationParams & { libraries?: string[] }>({
        query: ({ libraries, take, skip }) => queryParams('/cinema/tv/recently-added', {
          ...(libraries?.length && { libraries }),
          ...(take && { take }),
          ...(typeof skip !== 'undefined' && { skip }),
        }),
        providesTags: ['CinemaEpisodes'],
      }),

      getEpisode: builder.query<TvEpisodeDetail, { id: string }>({
        query: ({ id }) => `/cinema/episode/${id}`,
        providesTags: ['CinemaEpisodes', 'CinemaWatchState'],
      }),
    }),
  })

export const {
  useGetInfiniteShowsInfiniteQuery,
  useGetShowsQuery,
  useGetShowQuery,
  useGetShowEpisodesQuery,
  useGetEpisodesQuery,
  useGetRecentlyAddedTvQuery,
  useGetEpisodeQuery,
  useLazyGetShowEpisodesQuery,
} = cinemaShowsApi
