import { baseHomeServerApi } from './baseHomeServerApi'

/**
 * One geotagged photo as `[id, photoId, latitude, longitude]`, matching the
 * tuples that `GET /photos/coordinates` serves.
 */
export type PhotoCoordinate = [id: number, photoId: string, latitude: number, longitude: number]

export const photosApi = baseHomeServerApi
  .enhanceEndpoints({
    addTagTypes: ['PhotoCoordinates'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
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
  useGetPhotoCoordinatesQuery,
} = photosApi
