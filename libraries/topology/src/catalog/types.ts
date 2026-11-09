// The Catalog API's Metadata shapes, as servers/catalog/docs/openapi/latest/openapi.yaml defines them

export type CatalogSubject = 'movie' | 'show' | 'artist' | 'album'

export type CatalogArtworkKind = 'poster' | 'backdrop' | 'logo' | 'clearart' | 'banner' | 'thumb' | 'disc' | 'cover' | 'character'

export type CatalogProviderStatus = 'ok' | 'not_found' | 'unavailable' | 'not_configured' | 'disabled'

export type CatalogArtworkItem = {
  id: string,
  kind: CatalogArtworkKind,
  season: number | null,
  language: string | null,
  width: number | null,
  height: number | null,
  format: 'jpeg' | 'png',
  alpha: boolean,
  score: number,
  provider: string,
  pageUrl: string | null,
  addedAt: string | null,
}

export type CatalogArtworkListing = {
  subject: CatalogSubject,
  ref: string,
  title: string | null,
  items: CatalogArtworkItem[],
  providers: { id: string, status: CatalogProviderStatus }[],
  fetchedAt: string,
}

export type CatalogProvider = {
  id: string,
  name: string,
  url: string,
  logoUrl: string | null,
  attribution: string,
  contributeUrl: string | null,
  personalKeyUrl: string | null,
  kinds: CatalogArtworkKind[],
}

// Request headers the Metadata routes read
export const CATALOG_INSTANCE_ID_HEADER = 'Cardinal-Instance-Id'
export const CATALOG_PROVIDER_KEYS_HEADER = 'Cardinal-Provider-Keys'
