import { queryParams } from '../../lib/net/queryParams'

import { CommonOrderParams, PaginationParams } from '../types/api'
import { getNextPageParam, getPreviousPageParam, ITEMS_PER_RTK_PAGE } from '../utils/infiniteScroll'
import { baseMediaServerApi } from './baseMediaServerApi'

/**
 * One geotagged photo as `[id, photoId, latitude, longitude]`, matching the
 * tuples that `GET /photos/coordinates` serves.
 */
export type PhotoCoordinate = [id: number, photoId: string, latitude: number, longitude: number]

export type PhotosOrderBy = 'createdAt' | 'takenAt' | 'modifiedAt' | 'width' | 'height'

export type PhotoType = {
  id: number,
  photoId: string,
  takenAt: string | null,
  width: number | null,
  height: number | null,
  thumbnail?: Array<{
    id: number,
    thumbnailId: string,
    size: string,
    format: string,
    width: number,
    height: number,
    bytes: number,
  }>,
  [key: string]: unknown,
}

export const photosApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['PhotoCoordinates', 'Photos'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /**
       * The library's photos, for infinite scroll.
       */
      getInfinitePhotos: builder.infiniteQuery<
        [PhotoType[], number],
        {
          orderBy?: PhotosOrderBy,
          order?: CommonOrderParams,
        },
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
          const { orderBy, order } = queryArg
          const { take, skip } = pageParam
          return queryParams('/photos', {
            ...(typeof skip !== 'undefined' && { skip }),
            ...(take && { take }),
            ...(orderBy && { orderBy }),
            ...(order && { order }),
            thumbnails: true,
          })
        },
        providesTags: ['Photos'],
      }),

      /**
       * Every geotagged photo in the library, as map-pin sized tuples. The
       * whole set arrives in one response by design: a map fits its viewport
       * to all of the pins, so it needs all of them before it can draw.
       */
      getPhotoCoordinates: builder.query<PhotoCoordinate[], void>({
        query: () => '/photos/coordinates',
        providesTags: ['PhotoCoordinates'],
      }),
    }),
  })

export const {
  useGetInfinitePhotosInfiniteQuery,
  useGetPhotoCoordinatesQuery,
} = photosApi
