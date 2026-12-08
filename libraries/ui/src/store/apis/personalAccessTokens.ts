import queryParams from '../../lib/net/queryParams'

import { baseMediaServerApi } from './baseMediaServerApi'

/* Mirrors the Media Server's personal access token module. The server stores only a hash of the
   secret, so `secret` rides on the create response and appears nowhere else, ever. */
export type RawPersonalAccessToken = {
  tokenId: string,
  label: string,
  createdAt: string | Date,
  expiresAt?: string | Date | null,
  lastUsedAt?: string | Date | null,
}

export type RawCreatedPersonalAccessToken = RawPersonalAccessToken & {
  secret?: string,
}

export type PersonalAccessTokenView = {
  tokenId: string,
  label: string,
  createdAt: string | null,
  // Null means the token never expires
  expiresAt: string | null,
  // Null means the token has never authenticated a request
  lastUsedAt: string | null,
}

export type CreatePersonalAccessTokenRequest = {
  userId: string,
  label: string,
  expiresAt?: string,
}

export type RevokePersonalAccessTokenRequest = {
  userId: string,
  tokenId: string,
}

const tokensUrl = (userId: string) => queryParams(`/users/${userId}/personal-access-tokens`)

// Dates cross the wire as strings but the entity types them as Date, so both have to land as one
const toISO = (value: string | Date | null | undefined): string | null => {
  if (!value) {
    return null
  }

  const date = new Date(value)

  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function toPersonalAccessTokenView(raw: RawPersonalAccessToken): PersonalAccessTokenView {
  return {
    tokenId: raw?.tokenId,
    label: raw?.label,
    createdAt: toISO(raw?.createdAt),
    expiresAt: toISO(raw?.expiresAt),
    lastUsedAt: toISO(raw?.lastUsedAt),
  }
}

export function toPersonalAccessTokenList(raw: RawPersonalAccessToken[] | null | undefined): PersonalAccessTokenView[] {
  return Array.isArray(raw) ? raw.map(toPersonalAccessTokenView) : []
}

/*
 * The secret is the whole credential and it is issued once. RTK Query's cache is persisted with the
 * rest of the store, so it is lifted out of the response before the cache ever sees it and held
 * here for the one render that shows it to the user.
 */
let pendingSecret: string | null = null

export function stripPersonalAccessTokenSecret(raw: RawCreatedPersonalAccessToken): PersonalAccessTokenView {
  pendingSecret = raw?.secret ?? null

  return toPersonalAccessTokenView(raw)
}

export function takePersonalAccessTokenSecret(): string | null {
  const secret = pendingSecret

  pendingSecret = null

  return secret
}

export const personalAccessTokensApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['PersonalAccessTokens.List'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      /**
       * List a user's personal access tokens.
       */
      getPersonalAccessTokens: builder.query<PersonalAccessTokenView[], string>({
        query: (userId) => tokensUrl(userId),
        transformResponse: toPersonalAccessTokenList,
        providesTags: ['PersonalAccessTokens.List'],
      }),

      /**
       * Issue a personal access token for a user.
       */
      createPersonalAccessToken: builder.mutation<PersonalAccessTokenView, CreatePersonalAccessTokenRequest>({
        query: ({ userId, label, expiresAt }) => ({
          url: tokensUrl(userId),
          method: 'POST',
          body: {
            label,
            ...(expiresAt ? { expiresAt } : {}),
          },
        }),
        transformResponse: stripPersonalAccessTokenSecret,
        invalidatesTags: ['PersonalAccessTokens.List'],
      }),

      /**
       * Revoke a personal access token.
       */
      revokePersonalAccessToken: builder.mutation<boolean, RevokePersonalAccessTokenRequest>({
        query: ({ userId, tokenId }) => ({
          url: `${tokensUrl(userId)}/${tokenId}`,
          method: 'DELETE',
        }),
        invalidatesTags: ['PersonalAccessTokens.List'],
      }),
    }),
  })

export const {
  useGetPersonalAccessTokensQuery,
  useCreatePersonalAccessTokenMutation,
  useRevokePersonalAccessTokenMutation,
} = personalAccessTokensApi
