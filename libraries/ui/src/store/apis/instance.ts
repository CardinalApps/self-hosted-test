import queryParams from '../../lib/net/queryParams'

import { baseMediaServerApi } from './baseMediaServerApi'

export const instanceApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['Instance'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getInstance: builder.query<
        {
          instanceId: string,
          serverName: string,
          kioskMode: boolean,
        },
        void
      >({
        query: () => {
          return queryParams('/instance')
        },
        providesTags: ['Instance'],
      }),
    }),
  })


export const {
  useGetInstanceQuery,
} = instanceApi
