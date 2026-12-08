import queryParams from '../../lib/net/queryParams'

import { baseMediaServerApi } from './baseMediaServerApi'
import type { QuietExtraOptions } from './baseMediaServerApi'

/* Mirrors the Media Server's provider-artwork module. */
export type PickableArtworkKind = 'poster' | 'backdrop' | 'logo' | 'clearart'

export type ArtworkOwnerRef =
  | { ownerType: 'movie', id: string }
  | { ownerType: 'show' | 'season', id: string }

export type ArtworkOptionView = {
  id: string,
  language: string | null,
  width: number | null,
  height: number | null,
  format: 'jpeg' | 'png',
  score: number,
  provider: string,
  // A path on the Media Server; load it through artworkPreviewUrl
  previewUrl: string,
}

export type ArtworkOptionsView = {
  kind: PickableArtworkKind,
  // Why there are no options: online artwork is off, the title has no id, or the Catalog didn't answer
  reason: 'disabled' | 'no_id' | 'unavailable' | 'paused' | null,
  current: {
    source: 'sidecar' | 'embedded' | 'extracted' | 'provider' | null,
    provider: string | null,
    catalogItemId: string | null,
    picked: boolean,
  },
  options: ArtworkOptionView[],
  providers: { id: string, status: 'ok' | 'not_found' | 'unavailable' | 'not_configured' | 'disabled' }[],
}

export type ArtworkCredit = {
  id: string,
  name: string,
  url: string,
  logoUrl: string | null,
  attribution: string,
  contributeUrl: string | null,
}

// The artwork pickers show these failures themselves, in place or in a toast with the server's message
const QUIET: QuietExtraOptions = { quiet: true }

const ownerPath = (owner: ArtworkOwnerRef): string => (owner.ownerType === 'movie'
  ? `/cinema/movie/${encodeURIComponent(owner.id)}/artwork`
  : `/cinema/tv/${owner.ownerType}/${encodeURIComponent(owner.id)}/artwork`)

export const cinemaArtworkApi = baseMediaServerApi
  .enhanceEndpoints({
    addTagTypes: ['CinemaArtworkOptions', 'CinemaMovies', 'CinemaShows'],
  })
  .injectEndpoints({
    endpoints: (builder) => ({
      getArtworkOptions: builder.query<ArtworkOptionsView, ArtworkOwnerRef & { kind: PickableArtworkKind }>({
        query: ({ kind, ...owner }) => queryParams(`${ownerPath(owner)}/options`, { kind }),
        extraOptions: QUIET,
        providesTags: (result, error, { ownerType, id, kind }) => [{ type: 'CinemaArtworkOptions', id: `${ownerType}:${id}:${kind}` }],
      }),

      // A pick replaces the artwork rows, so the title's lists and details are re-read for their new version
      pickArtwork: builder.mutation<ArtworkOptionsView, ArtworkOwnerRef & { kind: PickableArtworkKind, catalogItemId?: string, automatic?: boolean }>({
        query: ({ kind, catalogItemId, automatic, ...owner }) => ({
          url: `${ownerPath(owner)}/${kind}`,
          method: 'PUT',
          body: automatic ? { automatic: true } : { catalogItemId },
        }),
        extraOptions: QUIET,
        invalidatesTags: (result, error, { ownerType, id, kind }) => [
          { type: 'CinemaArtworkOptions', id: `${ownerType}:${id}:${kind}` },
          ownerType === 'movie' ? 'CinemaMovies' : 'CinemaShows',
        ],
      }),

      getArtworkCredits: builder.query<ArtworkCredit[], void>({
        query: () => queryParams('/cinema/artwork/credits'),
        keepUnusedDataFor: 3600,
      }),
    }),
  })

export const {
  useGetArtworkOptionsQuery,
  usePickArtworkMutation,
  useGetArtworkCreditsQuery,
} = cinemaArtworkApi
