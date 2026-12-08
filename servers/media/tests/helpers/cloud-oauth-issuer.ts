/**
 * A stand-in for the cloud's OAuth issuer: a locally generated RS256 key, the discovery document
 * and JWKS a Media Server fetches from the development auth server, and a minter for the 5-minute
 * Media Server access tokens the cloud issues to Cardinal's own apps.
 */

import { randomUUID } from 'crypto'
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from 'jose'

import type { CloudCall, CloudReply } from './cloud-stub'

export const CLOUD_OAUTH_ISSUER = 'https://auth-api.cardinalapps.cloud'

const DEV_AUTH_SERVER = 'http://localhost:4013'
const DISCOVERY_URL = `${DEV_AUTH_SERVER}/.well-known/oauth-authorization-server`
const JWKS_URL = `${DEV_AUTH_SERVER}/.well-known/jwks.json`

export type MediaServerTokenOptions = {
  instanceId: string,
  sub: string,
  scope?: string,
  // Undefined omits the claim
  firstParty?: unknown,
  jti?: string | null,
  audience?: string[],
  expiresInSec?: number,
}

export type CloudOAuthIssuer = {
  // Answers the discovery and JWKS requests, and nothing else
  answer: (call: CloudCall) => CloudReply | undefined,
  mintForMediaServer: (options: MediaServerTokenOptions) => Promise<string>,
}

export function mediaServerResourceFor(instanceId: string): string {
  return `https://${instanceId}.connect.cardinalapps.host`
}

export async function startCloudOAuthIssuer(): Promise<CloudOAuthIssuer> {
  const kid = randomUUID()
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true })
  const publicJwk: JWK = { ...(await exportJWK(publicKey)), kid, alg: 'RS256', use: 'sig' }

  return {
    answer: (call) => {
      if (call.url === DISCOVERY_URL) return { status: 200, body: { issuer: CLOUD_OAUTH_ISSUER, jwks_uri: JWKS_URL } }
      if (call.url === JWKS_URL) return { status: 200, body: { keys: [publicJwk] } }
      return undefined
    },

    mintForMediaServer: (options) => sign(privateKey as CryptoKey, kid, options),
  }
}

function sign(privateKey: CryptoKey, kid: string, options: MediaServerTokenOptions): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const claims: Record<string, unknown> = {
    iss: CLOUD_OAUTH_ISSUER,
    aud: options.audience ?? [mediaServerResourceFor(options.instanceId)],
    sub: options.sub,
    client_id: 'cca_cinema_roku',
    scope: options.scope ?? 'video',
    sid: 'oauth-session-1',
    iat: now,
    exp: now + (options.expiresInSec ?? 300),
    auth_time: now,
    amr: ['pwd'],
  }

  if (options.jti !== null) claims.jti = options.jti ?? randomUUID()
  if (!('firstParty' in options)) claims.first_party = true
  else if (options.firstParty !== undefined) claims.first_party = options.firstParty

  return new SignJWT(claims).setProtectedHeader({ alg: 'RS256', typ: 'at+jwt', kid }).sign(privateKey)
}
