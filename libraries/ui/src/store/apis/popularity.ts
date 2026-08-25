import queryParams from '../../lib/net/queryParams'

import { baseMediaServerApi } from './baseMediaServerApi'

export const popularityApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['PopularityStats'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getPopularityStats: builder.query<{ playsContributed: number }, void>({
        query: () => {
          return queryParams('/popularity/stats')
        },
        providesTags: ['PopularityStats'],
      }),
    }),
  })

export const {
  useGetPopularityStatsQuery,
} = popularityApi
