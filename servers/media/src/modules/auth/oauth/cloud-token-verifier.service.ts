import { Injectable, Logger } from '@nestjs/common'
import {
  AccessTokenError,
  createVerifier,
  type AccessTokenPrincipal,
  type AccessTokenVerifier,
  type KeySetStore,
  type StoredKeySet,
} from '@cardinalapps/oauth-resource/dist/cjs'

import { DatabaseService } from '../../database/database.service'
import { OPTIONS } from '../../../utils/options'
import { authAPI, outboundHeaders } from '../../../utils/cloud'

// The cloud's OAuth issuer is this URL in every environment, the development auth server included
export const CLOUD_OAUTH_ISSUER = 'https://auth-api.cardinalapps.cloud'

// The spec allows a self-hosted server up to this much clock skew, and home servers' clocks drift
export const CLOCK_SKEW_SEC = 60

/*
 * How long a server that cannot reach the cloud keeps trusting the signing keys it last fetched.
 * Past it, cloud sign-ins answer 503 until the cloud is reachable again; without it, a key the
 * cloud withdrew after a leak would be trusted forever by a server that cannot fetch the JWKS.
 */
const KEYS_MAX_STALE_MS = 30 * 24 * 60 * 60 * 1000

/**
 * This server's resource URI in the cloud's OAuth system: its Remote Access
 * hostname, whether or not Remote Access is enabled.
 */
export function mediaServerResource(instanceId: string): string {
  return `https://${instanceId.toLowerCase()}.connect.cardinalapps.host`
}

/**
 * Verifies the access tokens the cloud issues to Cardinal's own apps for this
 * server.
 *
 * The signing keys are found through the auth server of the current
 * environment rather than through the issuer URL, which is the production one
 * even in development. They are kept in the options table, so a server that
 * restarts without internet keeps verifying with the keys it last saw, for up
 * to 30 days after it last fetched them.
 */
@Injectable()
export class CloudTokenVerifier {
  private current: { resource: string, verifier: AccessTokenVerifier } | null = null

  private readonly keySetStore: KeySetStore = {
    load: async () => {
      const stored = await this.databaseService.getOption(OPTIONS.CLOUD_OAUTH_KEY_SET.name)
      return typeof stored === 'string' ? JSON.parse(stored) as StoredKeySet : null
    },
    save: async (keySet) => {
      await this.databaseService.saveOption(OPTIONS.CLOUD_OAUTH_KEY_SET.name, JSON.stringify(keySet))
    },
  }

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Resolves the token's principal, or throws an AccessTokenError: `invalid`
   * for a refused token, `unavailable` when the keys could not be had.
   */
  async verify(token: string): Promise<AccessTokenPrincipal> {
    const verifier = await this.getVerifier()
    return await verifier.verify(token)
  }

  // Resolves once no key fetch or key store write is in flight
  async idle(): Promise<void> {
    await this.current?.verifier.idle()
  }

  /*
   * A factory reset issues a new instance ID without a restart, so the resource is read every time
   * and a verifier built for the old one is dropped.
   */
  private async getVerifier(): Promise<AccessTokenVerifier> {
    const instanceId = await this.databaseService.getOption(OPTIONS.INSTANCE_ID.name)

    if (typeof instanceId !== 'string' || !instanceId) {
      throw AccessTokenError.unavailable('this server has no instance ID yet')
    }

    const resource = mediaServerResource(instanceId)

    if (this.current?.resource === resource) {
      return this.current.verifier
    }

    const jwksUri = await this.discoverJwksUri() ?? (await this.keySetStore.load().catch(() => null))?.jwksUri

    if (!jwksUri) {
      throw AccessTokenError.unavailable('the cloud signing keys could not be located')
    }

    const verifier = createVerifier({
      issuer: CLOUD_OAUTH_ISSUER,
      resource,
      jwksUri,
      clockSkewSec: CLOCK_SKEW_SEC,
      jwksMaxStaleMs: KEYS_MAX_STALE_MS,
      keySetStore: this.keySetStore,
      fetch: (input, init) => fetch(input, { ...init, headers: { ...init?.headers, ...outboundHeaders() } }),
      onWarning: (message, err) => Logger.warn(`${message}: ${err}`, 'Auth'),
    })

    this.current = { resource, verifier }
    return verifier
  }

  // RFC 8414 discovery, which must name the issuer this server pins
  private async discoverJwksUri(): Promise<string | null> {
    try {
      const response = await authAPI<Response>('/.well-known/oauth-authorization-server', 'GET', { returnRawResponse: true })

      if (!response.ok) {
        throw new Error(`answered ${response.status}`)
      }

      const metadata = await response.json()

      if (metadata?.issuer !== CLOUD_OAUTH_ISSUER) {
        throw new Error(`names the issuer ${metadata?.issuer}`)
      }

      if (typeof metadata?.jwks_uri !== 'string' || !metadata.jwks_uri) {
        throw new Error('names no jwks_uri')
      }

      return metadata.jwks_uri
    } catch (error) {
      Logger.warn(`The cloud's OAuth discovery document could not be used: ${error?.message ?? error}`, 'Auth')
      return null
    }
  }
}
