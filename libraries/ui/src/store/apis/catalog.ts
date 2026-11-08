import queryParams from '../../lib/net/queryParams'

import { baseMediaServerApi } from './baseMediaServerApi'

/* Mirrors the Media Server's catalog module, hand-mirrored the way the uptime and backup slices are. */
export type CatalogProviderView = {
  id: string,
  name: string,
  url: string,
  logoUrl: string | null,
  attribution: string,
  contributeUrl: string | null,
  personalKeyUrl: string | null,
  kinds: string[],
  // The key itself never leaves the server; this says whether one is stored and which one
  personalKey: { set: boolean, last4: string | null },
}

export type CatalogStatusView = {
  enabled: boolean,
  connected: boolean,
  // False when the Catalog didn't answer just now, which leaves `providers` to what the server knows
  reachable: boolean,
  providers: CatalogProviderView[],
}

export type CatalogDisableResult = CatalogStatusView & {
  warnings: string[],
}

export function catalogErrorMessage(error: unknown): string | null {
  const data = (error as { data?: unknown })?.data
  const message = data && typeof data === 'object' ? (data as Record<string, unknown>).message : null
  return typeof message === 'string' ? message : null
}

export const catalogApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['Catalog.Status'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getCatalogStatus: builder.query<CatalogStatusView, void>({
        query: () => queryParams('/catalog/status'),
        providesTags: ['Catalog.Status'],
      }),

      // Mints this server's Catalog credential with the admin's cloud account, sent as the CardinalTolkien header
      enableCatalog: builder.mutation<CatalogStatusView, void>({
        query: () => ({ url: '/catalog/enable', method: 'POST' }),
        invalidatesTags: ['Catalog.Status'],
      }),

      disableCatalog: builder.mutation<CatalogDisableResult, void>({
        query: () => ({ url: '/catalog/disable', method: 'POST' }),
        invalidatesTags: ['Catalog.Status'],
      }),

      setCatalogProviderKey: builder.mutation<CatalogStatusView, { provider: string, key: string }>({
        query: ({ provider, key }) => ({
          url: `/catalog/providers/${encodeURIComponent(provider)}/key`,
          method: 'PUT',
          body: { key },
        }),
        invalidatesTags: ['Catalog.Status'],
      }),

      deleteCatalogProviderKey: builder.mutation<CatalogStatusView, string>({
        query: (provider) => ({
          url: `/catalog/providers/${encodeURIComponent(provider)}/key`,
          method: 'DELETE',
        }),
        invalidatesTags: ['Catalog.Status'],
      }),
    }),
  })

export const {
  useGetCatalogStatusQuery,
  useEnableCatalogMutation,
  useDisableCatalogMutation,
  useSetCatalogProviderKeyMutation,
  useDeleteCatalogProviderKeyMutation,
} = catalogApi
