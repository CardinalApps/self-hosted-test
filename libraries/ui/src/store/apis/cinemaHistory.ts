import queryParams from '../../lib/net/queryParams'

import { CinemaHistoryEntry, CinemaNextUpEntry } from '../types/cinema'
import { CommonOrderParams, PaginationParams } from '../types/api'
import { getNextPageParam, getPreviousPageParam, ITEMS_PER_RTK_PAGE } from '../utils/infiniteScroll'
import { baseMediaServerApi } from './baseMediaServerApi'

export type UpsertCinemaHistoryEntry = {
  queueItemId: string,
  videoId: string,
  seconds: number,
}

export const cinemaHistoryApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['CinemaHistory', 'CinemaWatchState'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getCinemaHistory: builder.query<
        [CinemaHistoryEntry[], number],
        PaginationParams & {
          order?: CommonOrderParams,
          sort?: 'createdAt' | 'updatedAt',
        }
      >({
        query: ({ take, skip, order, sort }) => queryParams('/cinema/history', {
          ...(take && { take }),
          ...(typeof skip !== 'undefined' && { skip }),
          ...(order && { order }),
          ...(sort && { sort }),
        }),
        providesTags: ['CinemaHistory'],
      }),

      /**
       * Infinite scroll, for the History page.
       */
      getInfiniteCinemaHistory: builder.infiniteQuery<
        [CinemaHistoryEntry[], number],
        { order?: CommonOrderParams, sort?: 'createdAt' | 'updatedAt' },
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
          return queryParams('/cinema/history', {
            ...(typeof pageParam.skip !== 'undefined' && { skip: pageParam.skip }),
            ...(pageParam.take && { take: pageParam.take }),
            ...(queryArg.order && { order: queryArg.order }),
            ...(queryArg.sort && { sort: queryArg.sort }),
          })
        },
        providesTags: ['CinemaHistory'],
      }),

      getContinueWatching: builder.query<[CinemaHistoryEntry[], number], PaginationParams>({
        query: ({ take, skip }) => queryParams('/cinema/history/continue-watching', {
          ...(take && { take }),
          ...(typeof skip !== 'undefined' && { skip }),
        }),
        providesTags: ['CinemaHistory'],
      }),

      getNextUp: builder.query<[CinemaNextUpEntry[], number], PaginationParams>({
        query: ({ take, skip }) => queryParams('/cinema/history/next-up', {
          ...(take && { take }),
          ...(typeof skip !== 'undefined' && { skip }),
        }),
        providesTags: ['CinemaHistory'],
      }),

      /*
        Progress reports land here, up to once every ten seconds per viewing plus the player's own
        pause, seek, unload and ended events. They are not tagged as invalidating the shelves: a
        refetch of Continue Watching every ten seconds while something plays would be worse than a
        shelf that is a page load out of date.
      */
      upsertCinemaHistoryEntry: builder.mutation<CinemaHistoryEntry, UpsertCinemaHistoryEntry>({
        query: (body) => ({
          url: '/cinema/history',
          method: 'PATCH',
          body,
        }),
      }),

      deleteCinemaHistoryEntries: builder.mutation<number, { ids?: string[], all?: boolean }>({
        query: (body) => ({
          url: '/cinema/history',
          method: 'DELETE',
          body,
        }),
        invalidatesTags: ['CinemaHistory', 'CinemaWatchState'],
      }),
    }),
  })

export const {
  useGetCinemaHistoryQuery,
  useGetInfiniteCinemaHistoryInfiniteQuery,
  useGetContinueWatchingQuery,
  useGetNextUpQuery,
  useUpsertCinemaHistoryEntryMutation,
  useDeleteCinemaHistoryEntriesMutation,
} = cinemaHistoryApi
