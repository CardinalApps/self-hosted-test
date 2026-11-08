import { Injectable, Logger } from '@nestjs/common'
import { CatalogProvider } from '@cardinalapps/topology/dist/cjs'

import { DatabaseService } from '../database/database.service'
import { OPTIONS, isOptionEnabled } from '../../utils/options'

import { CatalogCloudError, CatalogCloudService } from './catalog-cloud.service'
import { CatalogTokenRefresher } from './catalog-token-refresher'
import { readProviderKeys } from './provider-keys'

export type CatalogProviderStatus = CatalogProvider & {
  personalKey: { set: boolean, last4: string | null },
}

export type CatalogStatus = {
  enabled: boolean,
  connected: boolean,
  // Whether the Catalog answered just now. False leaves the provider list to what this server knows.
  reachable: boolean,
  providers: CatalogProviderStatus[],
}

const PROVIDER_ID = /^[a-z0-9_-]{1,32}$/
const PROVIDER_KEY = /^[A-Za-z0-9_-]{4,128}$/

// What this server shows for a provider when the Catalog can't be asked
const FALLBACK_PROVIDER = (id: string): CatalogProvider => ({
  id,
  name: id,
  url: '',
  logoUrl: null,
  attribution: '',
  contributeUrl: null,
  personalKeyUrl: null,
  kinds: [],
})

/**
 * Online artwork's on/off switch and the owner's personal provider keys. Turning it on mints a
 * `catalog`-purpose server token with the admin's cloud account token; everything after that is
 * done as this server.
 */
@Injectable()
export class CatalogService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly cloudService: CatalogCloudService,
    private readonly tokenRefresher: CatalogTokenRefresher,
  ) {}

  async enable(cloudJwt: string): Promise<void> {
    const response = await this.cloudService.mintServerToken(cloudJwt)
    const body = await response.json().catch(() => null)

    if (response.status !== 201 || !body?.serverToken) {
      throw new CatalogCloudError(
        body?.message || `Cloud IDP returned ${response.status} while issuing a Catalog credential`,
        response.status,
        body?.code,
      )
    }

    await this.databaseService.saveOption(OPTIONS.CATALOG_SERVER_TOKEN.name, body.serverToken)
    await this.databaseService.saveOption(OPTIONS.CATALOG_ENABLED.name, 'true')
    this.tokenRefresher.clear()
    Logger.log('Online artwork turned on', 'Catalog')
  }

  /**
   * Turns online artwork off here whatever the cloud says. Whatever could not be said to the cloud
   * comes back as a warning.
   */
  async disable(cloudJwt?: string): Promise<{ warnings: string[] }> {
    const warnings: string[] = []

    if (cloudJwt && await this.isConnected()) {
      try {
        const response = await this.cloudService.revokeServerToken(cloudJwt)
        if (response.status !== 204 && response.status !== 200) {
          warnings.push(`Cardinal Cloud returned ${response.status} while revoking the Catalog credential.`)
        }
      } catch (err) {
        warnings.push(`Could not reach Cardinal Cloud to revoke the Catalog credential: ${err instanceof Error ? err.message : err}`)
      }
    }

    await this.databaseService.saveOption(OPTIONS.CATALOG_SERVER_TOKEN.name, '')
    await this.databaseService.saveOption(OPTIONS.CATALOG_ENABLED.name, 'false')
    this.tokenRefresher.clear()
    Logger.log('Online artwork turned off', 'Catalog')

    return { warnings }
  }

  async isEnabled(): Promise<boolean> {
    return isOptionEnabled(await this.databaseService.getOption(OPTIONS.CATALOG_ENABLED.name), false)
  }

  async isConnected(): Promise<boolean> {
    return !!await this.databaseService.getOption(OPTIONS.CATALOG_SERVER_TOKEN.name)
  }

  // Whether jobs and endpoints may call the Catalog right now
  async isActive(): Promise<boolean> {
    return await this.isEnabled() && await this.isConnected()
  }

  async getProviderKeys(): Promise<Record<string, string>> {
    return await readProviderKeys(this.databaseService)
  }

  async setProviderKey(provider: string, key: string | null): Promise<void> {
    if (!PROVIDER_ID.test(provider)) {
      throw new CatalogCloudError(`"${provider}" is not a provider id`, 400)
    }

    const keys = await this.getProviderKeys()
    const trimmed = key?.trim() ?? ''

    if (trimmed) {
      if (!PROVIDER_KEY.test(trimmed)) {
        throw new CatalogCloudError('That does not look like an API key', 400)
      }
      keys[provider] = trimmed
    } else {
      delete keys[provider]
    }

    await this.databaseService.saveOption(OPTIONS.CATALOG_PROVIDER_KEYS.name, JSON.stringify(keys))
  }

  async getStatus(): Promise<CatalogStatus> {
    const keys = await this.getProviderKeys()
    let providers: CatalogProvider[]
    let reachable = true

    try {
      providers = await this.cloudService.getProviders()
    } catch {
      reachable = false
      providers = Object.keys(keys).map(FALLBACK_PROVIDER)
    }

    return {
      enabled: await this.isEnabled(),
      connected: await this.isConnected(),
      reachable,
      providers: providers.map((provider) => ({
        ...provider,
        personalKey: keys[provider.id]
          ? { set: true, last4: keys[provider.id].slice(-4) }
          : { set: false, last4: null },
      })),
    }
  }
}
