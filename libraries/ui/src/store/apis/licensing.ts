import queryParams from '../../lib/net/queryParams'

import { baseMediaServerApi } from './baseMediaServerApi'

export type SeatLicensingType = {
  total: number,
  used: number,
}

export const licensingApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['Licensing.Seats', 'Licensing.Subscription'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getLicensingSubscription: builder.query({
        query: () => {
          return queryParams('/licensing/subscription')
        },
        providesTags: ['Licensing.Subscription'],
      }),
      getLicensingSeats: builder.query<SeatLicensingType, void>({
        query: () => {
          return queryParams('/licensing/seats')
        },
        providesTags: ['Licensing.Seats'],
      }),
    }),
  })

/**
 * Whether every seat is taken. Unknown counts are not read as full.
 */
export const seatsAreFull = (seats?: SeatLicensingType | null): boolean => {
  if (!seats || typeof seats.used !== 'number' || typeof seats.total !== 'number') {
    return false
  }

  return seats.used >= seats.total
}

export const {
  useGetLicensingSeatsQuery,
  useGetLicensingSubscriptionQuery,
} = licensingApi
