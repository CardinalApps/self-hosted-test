/**
 * @deprecated - Move to apis/users
 */
import queryParams from '../../lib/net/queryParams'

import { baseMediaServerApi } from './baseMediaServerApi'

export const activeUsersApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['ActiveUsers'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getActiveUsers: builder.query({
        query: () => {
          return queryParams('/users/active')
        },
        providesTags: ['ActiveUsers'],
      }),
    }),
  })

export const {
  useGetActiveUsersQuery,
  useLazyGetActiveUsersQuery,
} = activeUsersApi
