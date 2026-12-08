/*
 * A stand-in for the Cardinal OAuth issuer: locally generated RS256 keys, a discovery document and a
 * JWKS served through an injected `fetch`, and a minter for access tokens shaped like RFC 9068 ones.
 */

import { randomUUID } from 'node:crypto'

import { exportJWK, generateKeyPair, SignJWT, UnsecuredJWT, type CryptoKey, type JWK } from 'jose'

export const ISSUER = 'https://auth-api.test.cardinal'
export const RESOURCE = 'https://notes-api.test.cardinal'
export const DISCOVERY_URI = `${ISSUER}/.well-known/oauth-authorization-server`
export const JWKS_URI = `${ISSUER}/.well-known/jwks.json`
export const CLIENT_ID = 'cca_test_client'

interface SigningKey {
  kid: string
  privateKey: CryptoKey
  publicJwk: JWK
}

export interface MintOptions {
  sub?: string | null
  iss?: string
  aud?: string | string[] | null
  // Null omits the claim.
  scope?: string | null
  clientId?: string | null
  sid?: string
  authTime?: number
  amr?: string[]
  // Seconds relative to the issuer's clock. Null omits the claim.
  iatOffsetSec?: number | null
  expiresInSec?: number | null
  nbfOffsetSec?: number
  // Null omits the header.
  typ?: string | null
  kid?: string | null
  alg?: 'RS256' | 'RS384' | 'HS256' | 'none'
  // Sign with a key the JWKS has never published, under a fresh kid.
  unpublishedKey?: boolean
  // Sign with a key the JWKS has never published, under the kid of the published key.
  forgedWithPublishedKid?: boolean
  // Sign with the issuer's first key, published or not, as someone holding a leaked key would.
  firstKey?: boolean
}

export interface TestIssuer {
  fetch: typeof fetch
  // Requests that reached the issuer, by URL. Requests refused while offline are not counted.
  fetches(url?: string): number
  // While true, every request fails as a network error would.
  offline: boolean
  // Seconds since the epoch, as the issuer sees it. Tests move it to match the verifier's clock.
  nowSec: number
  // Overrides the discovery document's `issuer`, to simulate a mix-up.
  discoveryIssuer?: string
  mint(opts?: MintOptions): Promise<string>
  // Publish a new key and sign with it from now on. The old key stays published, as in a real rotation.
  rotate(): Promise<void>
  // Stop publishing every key but the one that signs, as after a key compromise.
  withdraw(): void
  publishedJwks(): { keys: JWK[] }
}

async function newKey(alg: 'RS256' | 'RS384' = 'RS256'): Promise<SigningKey> {
  const { privateKey, publicKey } = await generateKeyPair(alg, { extractable: true })
  const kid = randomUUID()
  const publicJwk = { ...(await exportJWK(publicKey)), kid, alg, use: 'sig' }
  return { kid, privateKey, publicJwk }
}

export async function startTestIssuer(): Promise<TestIssuer> {
  const published: SigningKey[] = [await newKey()]
  const first = published[0]
  let current = first
  let unpublished: SigningKey | null = null
  const counts = new Map<string, number>()

  const issuer: TestIssuer = {
    offline: false,
    nowSec: Math.floor(Date.now() / 1000),

    fetch: (async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      if (issuer.offline) throw new TypeError('fetch failed')
      counts.set(url, (counts.get(url) ?? 0) + 1)

      if (url === DISCOVERY_URI) {
        return Response.json({ issuer: issuer.discoveryIssuer ?? ISSUER, jwks_uri: JWKS_URI })
      }
      if (url === JWKS_URI) {
        return Response.json(issuer.publishedJwks())
      }
      return new Response('not found', { status: 404 })
    }) as typeof fetch,

    fetches(url?: string): number {
      if (url !== undefined) return counts.get(url) ?? 0
      return [...counts.values()].reduce((sum, n) => sum + n, 0)
    },

    publishedJwks: () => ({ keys: published.map((key) => key.publicJwk) }),

    async mint(opts: MintOptions = {}): Promise<string> {
      const claims: Record<string, unknown> = { jti: randomUUID(), sid: opts.sid ?? 'sid-1' }
      const optional: [keyof MintOptions, string, unknown][] = [
        ['sub', 'sub', 'pairwise-subject-0000001'],
        ['scope', 'scope', 'notes'],
        ['clientId', 'client_id', CLIENT_ID],
        ['aud', 'aud', [RESOURCE]],
      ]
      for (const [option, claim, fallback] of optional) {
        const value = opts[option] === undefined ? fallback : opts[option]
        if (value !== null) claims[claim] = value
      }
      claims.iss = opts.iss ?? ISSUER
      if (opts.authTime !== undefined) claims.auth_time = opts.authTime
      if (opts.amr !== undefined) claims.amr = opts.amr
      const iatOffset = opts.iatOffsetSec === undefined ? 0 : opts.iatOffsetSec
      if (iatOffset !== null) claims.iat = issuer.nowSec + iatOffset
      const expiresIn = opts.expiresInSec === undefined ? 900 : opts.expiresInSec
      if (expiresIn !== null) claims.exp = issuer.nowSec + expiresIn
      if (opts.nbfOffsetSec !== undefined) claims.nbf = issuer.nowSec + opts.nbfOffsetSec

      const alg = opts.alg ?? 'RS256'
      if (alg === 'none') return new UnsecuredJWT(claims).encode()

      let key = opts.firstKey ? first : current
      if (opts.unpublishedKey || opts.forgedWithPublishedKid) {
        unpublished ??= await newKey()
        key = opts.forgedWithPublishedKid ? { ...unpublished, kid: current.kid } : unpublished
      } else if (alg === 'RS384') {
        key = await newKey('RS384')
        published.push(key)
      }

      const header: Record<string, unknown> = { alg }
      const typ = opts.typ === undefined ? 'at+jwt' : opts.typ
      if (typ !== null) header.typ = typ
      const kid = opts.kid === undefined ? key.kid : opts.kid
      if (kid !== null) header.kid = kid

      // The classic algorithm confusion: an HMAC keyed with the issuer's public key.
      const signingKey = alg === 'HS256' ? new TextEncoder().encode(JSON.stringify(current.publicJwk)) : key.privateKey
      return new SignJWT(claims).setProtectedHeader(header as { alg: string }).sign(signingKey)
    },

    async rotate(): Promise<void> {
      current = await newKey()
      published.push(current)
    },

    withdraw(): void {
      published.splice(0, published.length, current)
    },
  }

  return issuer
}
