import { queryParams } from '../../lib/net/queryParams'

import { CommonOrderParams, PaginationParams } from '../types/api'
import { getNextPageParam, getPreviousPageParam, ITEMS_PER_RTK_PAGE } from '../utils/infiniteScroll'
import { baseMediaServerApi } from './baseMediaServerApi'

export const GET_PHOTO_ALBUMS_DEFAULT_OPTIONS = {
  take: 10000,
  skip: 0,
  order: 'DESC',
}

export const GET_PHOTO_ALBUM_ENTRIES_DEFUALT_OPTIONS = {
  take: 9999999,
  skip: 0,
  order: 'DESC',
}

/**
 * `takenAt` orders albums by the date their newest photo was taken, not by
 * anything on the album row itself.
 */
export type PhotoAlbumsOrderBy = 'createdAt' | 'modifiedAt' | 'takenAt'

/**
 * One thumbnail row sampled for an album's cover. The photo relation is
 * trimmed to its identifiers server-side, so `photo.id` plus `size` is all a
 * client needs to ask for the image itself. `relativeSrc` is a server-side
 * path, not something the browser can load.
 */
export type PhotoAlbumSampleThumbnail = {
  id: number,
  thumbnailId: string,
  relativeSrc: string | null,
  size: string,
  format: string,
  width: number,
  height: number,
  bytes: number,
  photo: {
    id: number,
    photoId: string,
  },
}

export type PhotoAlbumType = {
  id: number,
  photoAlbumId: string,
  name: string,
  /** Number of photos in the album. Always present on list and get responses. */
  numEntries: number,
  /** The album's photos' total size on disk, in bytes. Always present. */
  size: number,
  /** Only present when the request asks for `thumbnails`. */
  thumbnails?: PhotoAlbumSampleThumbnail[],
  /** Only present when the request asks for `metadata`. */
  metadata?: Array<{
    id: number,
    metaKey: string,
    metaValue: string,
  }>,
  createdAt: string,
  updatedAt: string,
  [key: string]: unknown,
}

export type PhotoAlbumEntriesResult = {
  added?: number,
  skipped?: number,
  removed?: number,
  numEntries: number,
}

/**
 * The photo carried by an album entry when the request joins it. The server
 * joins the photo's thumbnails and file alongside it, so an entry is enough to
 * draw a tile without a second request per photo.
 */
export type PhotoAlbumEntryPhoto = {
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
  file?: {
    id: number,
    bytes?: number,
    [key: string]: unknown,
  },
  [key: string]: unknown,
}

export type PhotoAlbumEntryType = {
  id: number,
  photoAlbumEntryId: string,
  featured: boolean,
  /** Only present when the request asks to join the photo. */
  photo?: PhotoAlbumEntryPhoto,
  createdAt: string,
  updatedAt: string,
  [key: string]: unknown,
}

/** The entries endpoint orders on the entry row, not on the photo. */
export type PhotoAlbumEntriesOrderBy = 'createdAt' | 'modifiedAt'

export const photoAlbumsApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['PhotoAlbums'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /**
       * Infinite scroll.
       */
      getInfinitePhotoAlbums: builder.infiniteQuery<
        [PhotoAlbumType[], number],
        {
          orderBy?: PhotoAlbumsOrderBy,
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
          return queryParams('/photo-albums', {
            ...(typeof skip !== 'undefined' && { skip }),
            ...(take && { take }),
            ...(orderBy && { orderBy }),
            ...(order && { order }),
            thumbnails: true,
          })
        },
        providesTags: ['PhotoAlbums'],
      }),

      /**
       * Get a photo album.
       */
      getPhotoAlbum: builder.query<
        PhotoAlbumType,
        { photoAlbumId: string | number }
      >({
        query: ({
          photoAlbumId,
        }) => queryParams(`/photo-album/${photoAlbumId}`),
        providesTags: ['PhotoAlbums'],
      }),

      /**
       * Get all photo albums.
       */
      getPhotoAlbums: builder.query<
        [PhotoAlbumType[], number],
        PaginationParams & {
          order?: CommonOrderParams,
          orderBy?: PhotoAlbumsOrderBy,
          metadata?: boolean,
          thumbnails?: boolean,
        }
      >({
        query: ({
          take = GET_PHOTO_ALBUMS_DEFAULT_OPTIONS.take,
          skip = GET_PHOTO_ALBUMS_DEFAULT_OPTIONS.skip,
          order = GET_PHOTO_ALBUMS_DEFAULT_OPTIONS.order as CommonOrderParams,
          orderBy,
          metadata,
          thumbnails,
        }) => queryParams(`/photo-albums`, {
          order,
          take,
          skip,
          ...(orderBy && { orderBy }),
          ...(metadata && { metadata }),
          ...(thumbnails && { thumbnails }),
        }),
        providesTags: ['PhotoAlbums'],
      }),

      /**
       * Get all entries in a photo album.
       */
      getPhotoAlbumEntries: builder.query({
        query: ({
          photoAlbumId,
          take = GET_PHOTO_ALBUM_ENTRIES_DEFUALT_OPTIONS.take,
          skip = GET_PHOTO_ALBUM_ENTRIES_DEFUALT_OPTIONS.skip,
          order = GET_PHOTO_ALBUM_ENTRIES_DEFUALT_OPTIONS.order,
          joinPhoto = true,
          joinPhotoAlbum = true,
          featured = undefined,
        }) => queryParams(`/photo-album/${photoAlbumId}/entries`, {
          order,
          take,
          skip,
          joinPhoto,
          joinPhotoAlbum,
          // The server reads a present `featured` param of any value as
          // "featured only"; it has to be absent to mean "every entry".
          ...(typeof featured === 'boolean' && { featured }),
        }),
        providesTags: ['PhotoAlbums'],
      }),

      /**
       * An album's entries, for infinite scroll.
       */
      getInfinitePhotoAlbumEntries: builder.infiniteQuery<
        [PhotoAlbumEntryType[], number],
        {
          photoAlbumId: string | number,
          orderBy?: PhotoAlbumEntriesOrderBy,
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
          const { photoAlbumId, orderBy, order } = queryArg
          const { take, skip } = pageParam
          return queryParams(`/photo-album/${photoAlbumId}/entries`, {
            ...(typeof skip !== 'undefined' && { skip }),
            ...(take && { take }),
            ...(orderBy && { orderBy }),
            // The server leaves `order` undefined unless it is sent, which
            // reads as unordered pages once the list is paginated.
            order: order || 'DESC',
            joinPhoto: true,
          })
        },
        providesTags: ['PhotoAlbums'],
      }),

      /**
       * Create a photo album.
       */
      createPhotoAlbum: builder.mutation<
        PhotoAlbumType,
        { name: string }
      >({
        query: (body) => ({
          url: '/photo-album',
          method: 'POST',
          body,
        }),
        invalidatesTags: ['PhotoAlbums'],
      }),

      /**
       * Rename a photo album.
       */
      updatePhotoAlbum: builder.mutation<
        PhotoAlbumType,
        { id: string | number, name: string }
      >({
        query: ({ id, name }) => ({
          url: `/photo-album/${id}`,
          method: 'PATCH',
          body: { name },
        }),
        invalidatesTags: ['PhotoAlbums'],
      }),

      /**
       * Delete a photo album
       */
      deletePhotoAlbum: builder.mutation({
        query: ({ id, body }) => ({
          url: `/photo-album/${id}`,
          method: 'DELETE',
          body,
        }),
        invalidatesTags: ['PhotoAlbums'],
      }),

      /**
       * Add photos to an album. Photos are addressed by their numeric row IDs.
       */
      addPhotoAlbumEntries: builder.mutation<
        PhotoAlbumEntriesResult,
        { id: string | number, photos: number[] }
      >({
        query: ({ id, photos }) => ({
          url: `/photo-album/${id}/entries`,
          method: 'POST',
          body: { photos },
        }),
        invalidatesTags: ['PhotoAlbums'],
      }),

      /**
       * Remove photos from an album.
       */
      removePhotoAlbumEntries: builder.mutation<
        PhotoAlbumEntriesResult,
        { id: string | number, photos: number[] }
      >({
        query: ({ id, photos }) => ({
          url: `/photo-album/${id}/entries`,
          method: 'DELETE',
          body: { photos },
        }),
        invalidatesTags: ['PhotoAlbums'],
      }),

      /**
       * Set the album's featured photo, which is the album's cover.
       */
      setFeaturedPhoto: builder.mutation<
        Record<string, unknown>,
        { id: string | number, photo: number }
      >({
        query: ({ id, photo }) => ({
          url: `/photo-album/${id}/featured`,
          method: 'PUT',
          body: { photo },
        }),
        invalidatesTags: ['PhotoAlbums'],
      }),
    }),
  })

export const {
  useGetInfinitePhotoAlbumsInfiniteQuery,
  useGetInfinitePhotoAlbumEntriesInfiniteQuery,
  useGetPhotoAlbumQuery,
  useGetPhotoAlbumsQuery,
  useGetPhotoAlbumEntriesQuery,
  useCreatePhotoAlbumMutation,
  useUpdatePhotoAlbumMutation,
  useDeletePhotoAlbumMutation,
  useAddPhotoAlbumEntriesMutation,
  useRemovePhotoAlbumEntriesMutation,
  useSetFeaturedPhotoMutation,
} = photoAlbumsApi
