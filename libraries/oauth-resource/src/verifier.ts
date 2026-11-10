import { errors, jwtVerify, type JWTPayload } from 'jose'

import { AccessTokenError, type InvalidTokenCode } from './errors'
import { KeySet, type KeySetStore } from './key-set'
import { parseScope } from './scopes'

export interface VerifierOptions {
  // Compared exactly with `iss`, e.g. https://auth-api.cardinalapps.cloud.
  issuer: string
  // This server's RFC 8707 resource URI. `aud` must contain it exactly.
  resource: string
  // Skips discovery. Without it the JWKS URI comes from the issuer's RFC 8414 metadata.
  jwksUri?: string
  fetch?: typeof fetch
  clockSkewSec?: number
  jwksCacheTtlMs?: number
  /*
   * How long after the last successful fetch the keys are still trusted while they cannot be
   * refreshed. Past it, verification throws `unavailable` until a fetch succeeds. Unset: forever.
   */
  jwksMaxStaleMs?: number
  // Minimum time between two fetches of the key set, for staleness or an unknown kid alike.
  refetchCooldownMs?: number
  requestTimeoutMs?: number
  keySetStore?: KeySetStore
  // Milliseconds since the epoch.
  now?: () => number
  // Key set fetch and store failures. Verification carries on without them.
  onWarning?: (message: string, err?: unknown) => void
}

export interface AccessTokenClaims extends JWTPayload {
  sub: string
  client_id: string
  scope: string
  iat: number
  exp: number
  sid?: string
  auth_time?: number
  amr?: string[]
}

export interface AccessTokenPrincipal {
  // Pairwise for Cardinal-hosted resources, so only (clientId, sub) names an account. The cloud
  // account ID for a self-hosted Media Server.
  sub: string
  clientId: string
  scopes: string[]
  audience: string[]
  issuer: string
  sessionId: string | null
  tokenId: string | null
  // Seconds since the epoch.
  issuedAt: number
  expiresAt: number
  // When the session's sign-in happened, one-click reuse included. Check `amr` for re-authentication.
  authTime: number | null
  amr: string[]
  claims: AccessTokenClaims
}

export interface AccessTokenVerifier {
  // Resolves the principal or throws an AccessTokenError.
  verify(token: string): Promise<AccessTokenPrincipal>
  // Fetches the key set now, e.g. to warm the cache at boot. Resolves false when the fetch failed.
  refreshKeys(): Promise<boolean>
  // Resolves once no background key fetch or store write is in flight.
  idle(): Promise<void>
}

const DEFAULT_CLOCK_SKEW_SEC = 30
const DEFAULT_JWKS_CACHE_TTL_MS = 10 * 60_000
const DEFAULT_REFETCH_COOLDOWN_MS = 60_000
const DEFAULT_REQUEST_TIMEOUT_MS = 5_000

const REQUIRED_STRING_CLAIMS = ['sub', 'client_id'] as const

export function createVerifier(options: VerifierOptions): AccessTokenVerifier {
  if (!options.issuer) throw new Error('createVerifier needs an issuer')
  if (!options.resource) throw new Error('createVerifier needs a resource')
  if (options.jwksMaxStaleMs !== undefined && !(options.jwksMaxStaleMs > 0)) {
    throw new Error('createVerifier needs jwksMaxStaleMs to be a positive number of milliseconds')
  }

  const now = options.now ?? Date.now
  const clockSkewSec = options.clockSkewSec ?? DEFAULT_CLOCK_SKEW_SEC
  const keySet = new KeySet({
    issuer: options.issuer,
    jwksUri: options.jwksUri,
    fetch: options.fetch ?? globalThis.fetch,
    ttlMs: options.jwksCacheTtlMs ?? DEFAULT_JWKS_CACHE_TTL_MS,
    maxStaleMs: options.jwksMaxStaleMs,
    cooldownMs: options.refetchCooldownMs ?? DEFAULT_REFETCH_COOLDOWN_MS,
    timeoutMs: options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
    store: options.keySetStore,
    now,
    warn: options.onWarning ?? (() => undefined),
  })

  return {
    async verify(token: string): Promise<AccessTokenPrincipal> {
      if (typeof token !== 'string' || token === '') throw AccessTokenError.invalid('malformed', 'no token')

      let payload: JWTPayload
      try {
        const result = await jwtVerify(token, (header) => keySet.getKey(header.kid), {
          issuer: options.issuer,
          audience: options.resource,
          algorithms: ['RS256'],
          typ: 'at+jwt',
          clockTolerance: clockSkewSec,
          currentDate: new Date(now()),
          requiredClaims: ['iat', 'exp', 'sub', 'client_id', 'scope'],
        })
        payload = result.payload
      } catch (err) {
        throw toAccessTokenError(err)
      }

      for (const claim of REQUIRED_STRING_CLAIMS) {
        if (typeof payload[claim] !== 'string' || payload[claim] === '') {
          throw AccessTokenError.invalid('missing_claim', `token has no ${claim}`)
        }
      }
      if (typeof payload.scope !== 'string') throw AccessTokenError.invalid('malformed', 'scope is not a string')
      // jose only checks that iat is a number.
      if ((payload.iat as number) > Math.floor(now() / 1000) + clockSkewSec) {
        throw AccessTokenError.invalid('issued_in_future', 'token was issued in the future')
      }

      const claims = payload as AccessTokenClaims
      return {
        sub: claims.sub,
        clientId: claims.client_id,
        scopes: parseScope(claims.scope),
        audience: typeof claims.aud === 'string' ? [claims.aud] : (claims.aud ?? []),
        issuer: options.issuer,
        sessionId: typeof claims.sid === 'string' ? claims.sid : null,
        tokenId: typeof claims.jti === 'string' ? claims.jti : null,
        issuedAt: claims.iat,
        expiresAt: claims.exp,
        authTime: typeof claims.auth_time === 'number' ? claims.auth_time : null,
        amr: Array.isArray(claims.amr) ? claims.amr.filter((method): method is string => typeof method === 'string') : [],
        claims,
      }
    },

    refreshKeys: () => keySet.refresh(),
    idle: () => keySet.idle(),
  }
}

const CLAIM_CODES: Record<string, InvalidTokenCode> = {
  iss: 'issuer',
  aud: 'audience',
  typ: 'type',
  nbf: 'not_yet_valid',
  iat: 'issued_in_future',
  exp: 'expired',
}

function toAccessTokenError(err: unknown): AccessTokenError {
  if (err instanceof AccessTokenError) return err
  if (err instanceof errors.JWTExpired) return AccessTokenError.invalid('expired', 'token expired')
  if (err instanceof errors.JWTClaimValidationFailed) {
    // An absent iss or aud is as wrong as a different one.
    if (err.reason === 'missing' && err.claim !== 'iss' && err.claim !== 'aud') {
      return AccessTokenError.invalid('missing_claim', `token has no ${err.claim}`)
    }
    if (err.reason === 'invalid') return AccessTokenError.invalid('malformed', `token has an unusable ${err.claim}`)
    return AccessTokenError.invalid(CLAIM_CODES[err.claim] ?? 'malformed', `token ${err.claim} check failed`)
  }
  if (err instanceof errors.JOSEAlgNotAllowed) return AccessTokenError.invalid('algorithm', 'token algorithm is not RS256')
  if (err instanceof errors.JWSSignatureVerificationFailed) return AccessTokenError.invalid('signature', 'token signature is invalid')
  return AccessTokenError.invalid('malformed', 'token is not a well-formed JWT')
}
