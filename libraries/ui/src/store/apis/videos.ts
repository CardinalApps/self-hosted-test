import queryParams from '../../lib/net/queryParams'

import { CinemaVideoContext } from '../types/cinema'
import { baseMediaServerApi } from './baseMediaServerApi'

/*
 * Turns the video ids a playback queue holds back into the things they are: the file's streams,
 * chapters and subtitles, plus the movie or episode it belongs to. The Cinema counterpart of the
 * track lookup the music client does when it picks a queue up again.
 */
export const videosApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['CinemaVideos'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getCinemaVideos: builder.query<CinemaVideoContext[], { ids: string[] }>({
        query: ({ ids }) => queryParams('/cinema/videos', { ids: ids.join(',') }),
        providesTags: ['CinemaVideos'],
      }),
    }),
  })

export const {
  useGetCinemaVideosQuery,
  useLazyGetCinemaVideosQuery,
} = videosApi
