import { Injectable } from '@nestjs/common'
import {
  CATALOG_INSTANCE_ID_HEADER,
  CATALOG_PROVIDER_KEYS_HEADER,
  CatalogArtworkItem,
  CatalogArtworkKind,
  CatalogArtworkListing,
  CatalogProvider,
  CatalogSubject,
  Endpoint,
  MixedAppEnv,
  fetchAuthAPI,
  fetchCatalogAPI,
} from '@cardinalapps/topology/dist/cjs'

import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'
import { getCurrentMode } from '../../utils/env'
import { outboundHeaders } from '../../utils/cloud'

import { CatalogTokenRefresher } from './catalog-token-refresher'
import { readProviderKeys } from './provider-keys'

/**
 * A refusal from the Catalog or the cloud IDP, kept with its status so callers can tell "not
 * found" from "down".
 */
export class CatalogCloudError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message)
    this.name = 'CatalogCloudError'
  }
}

export type CatalogImage = { bytes: Buffer, contentType: string }

export type CatalogListingFilter = {
  kinds?: CatalogArtworkKind[],
  season?: number,
}

const ITEM_ID = /^art_[a-z0-9]+$/

/**
 * Every call this server makes to the Catalog API: minting and revoking its credential with the
 * admin's own cloud account token, then listings and downloads as itself.
 */
@Injectable()
export class CatalogCloudService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly tokenRefresher: CatalogTokenRefresher,
  ) {}

  async mintServerToken(cloudJwt: string): Promise<Response> {
    return await fetchAuthAPI<Response>('/user/server-tokens', 'POST', getCurrentMode() as MixedAppEnv, {
      headers: { ...outboundHeaders(), Authorization: `Bearer ${cloudJwt}` },
      body: { instanceId: await this.instanceId(), purpose: 'catalog' },
      returnRawResponse: true,
    })
  }

  async revokeServerToken(cloudJwt: string): Promise<Response> {
    return await fetchAuthAPI<Response>(
      `/user/server-tokens/${await this.instanceId()}?purpose=catalog`,
      'DELETE',
      getCurrentMode() as MixedAppEnv,
      { headers: { ...outboundHeaders(), Authorization: `Bearer ${cloudJwt}` }, returnRawResponse: true },
    )
  }

  // Credits need no credential, so they show even before online artwork is turned on
  async getProviders(): Promise<CatalogProvider[]> {
    const response = await fetchCatalogAPI<Response>('/metadata/v1/providers', 'GET', getCurrentMode() as MixedAppEnv, {
      headers: outboundHeaders(),
      returnRawResponse: true,
    })
    if (response.status !== 200) {
      throw new CatalogCloudError(`The Catalog returned ${response.status} for its providers`, response.status)
    }
    return await response.json() as CatalogProvider[]
  }

  async getListing(subject: CatalogSubject, ref: string, filter: CatalogListingFilter = {}): Promise<CatalogArtworkListing> {
    const query = new URLSearchParams()
    if (filter.kinds?.length) {
      query.set('kinds', filter.kinds.join(','))
    }
    if (filter.season !== undefined) {
      query.set('season', String(filter.season))
    }

    const endpoint = `/metadata/v1/artwork/${subject}/${encodeURIComponent(ref)}${query.size ? `?${query}` : ''}` as Endpoint
    const response = await this.request(endpoint, true)

    if (response.status !== 200) {
      throw new CatalogCloudError(`The Catalog returned ${response.status} for ${subject} ${ref}`, response.status)
    }
    return await response.json() as CatalogArtworkListing
  }

  async getItem(id: string): Promise<CatalogArtworkItem | null> {
    this.assertItemId(id)
    const response = await this.request(`/metadata/v1/artwork/items/${id}`, false)

    if (response.status === 404) {
      return null
    }
    if (response.status !== 200) {
      throw new CatalogCloudError(`The Catalog returned ${response.status} for item ${id}`, response.status)
    }
    return await response.json() as CatalogArtworkItem
  }

  /**
   * One image, or null when the Catalog has no such item. A stored image comes back as a redirect to
   * a signed URL, which is fetched here without this server's token.
   */
  async download(id: string, variant: 'original' | 'preview'): Promise<CatalogImage | null> {
    this.assertItemId(id)
    const response = await this.request(`/metadata/v1/artwork/items/${id}/${variant}`, false, 'manual')

    if (response.status === 404) {
      return null
    }

    let image: Response = response
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) {
        throw new CatalogCloudError(`The Catalog redirected item ${id} nowhere`, response.status)
      }
      image = await fetch(location)
    }

    if (!image.ok) {
      throw new CatalogCloudError(`Could not download item ${id} (${image.status})`, image.status)
    }

    return {
      bytes: Buffer.from(await image.arrayBuffer()),
      contentType: image.headers.get('content-type') ?? 'application/octet-stream',
    }
  }

  private assertItemId(id: string): void {
    if (!ITEM_ID.test(id)) {
      throw new CatalogCloudError(`"${id}" is not a Catalog artwork id`, 400)
    }
  }

  /*
   * One call as this server. A 401 means the access token died mid-use, which one fresh exchange
   * fixes; a second 401 is the credential itself and is handed back.
   */
  private async request(endpoint: Endpoint, withProviderKeys: boolean, redirect?: RequestRedirect): Promise<Response> {
    let response = await this.send(endpoint, await this.tokenRefresher.getCurrentToken(), withProviderKeys, redirect)

    if (response.status === 401) {
      this.tokenRefresher.clear()
      response = await this.send(endpoint, await this.tokenRefresher.getCurrentToken(), withProviderKeys, redirect)
    }

    return response
  }

  private async send(endpoint: Endpoint, token: string, withProviderKeys: boolean, redirect?: RequestRedirect): Promise<Response> {
    const headers: Record<string, string> = {
      ...outboundHeaders(),
      Authorization: `Bearer ${token}`,
      [CATALOG_INSTANCE_ID_HEADER]: await this.instanceId(),
    }

    if (withProviderKeys) {
      const keys = Object.entries(await readProviderKeys(this.databaseService)).map(([provider, key]) => `${provider}=${key}`)
      if (keys.length) {
        headers[CATALOG_PROVIDER_KEYS_HEADER] = keys.join(',')
      }
    }

    return await fetchCatalogAPI<Response>(endpoint, 'GET', getCurrentMode() as MixedAppEnv, {
      headers,
      returnRawResponse: true,
      redirect,
    })
  }

  private async instanceId(): Promise<string> {
    return await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name) as string
  }
}
