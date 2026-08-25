import queryParams from '../../lib/net/queryParams'

import { baseMediaServerApi } from './baseMediaServerApi'

export type RunType = {
  id: number,
  runId: string,
  status: string,
  type: string,
  createdAt: string,
  completedAt: string | null,
  indexed: number,
  deleted: number,
  skipped: number,
}

export const runsApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['Runs'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getRuns: builder.query({
        query: ({ take, skip, includeEmptyRuns }) => {
          return queryParams('/index/runs', {
            includeEmptyRuns,
            take,
            skip,
          })
        },
        providesTags: ['Runs'],
      }),
      createRun: builder.mutation({
        query: (body) => ({
          url: '/index/run',
          method: 'POST',
          body,
        }),
      }),
      updateCurrentRunState: builder.mutation({
        query: (body) => ({
          url: '/index/state',
          method: 'PATCH',
          body,
        }),
      }),
    }),
  })

export const {
  useGetRunsQuery,
  useCreateRunMutation,
  useUpdateCurrentRunStateMutation,
} = runsApi
