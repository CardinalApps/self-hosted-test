import { importJWK, type CryptoKey, type JWK } from 'jose'

import { AccessTokenError } from './errors'

// What a KeySetStore keeps: the issuer's last fetched JWKS, with where and when it came from.
export interface StoredKeySet {
  issuer: string
  jwksUri: string
  jwks: { keys: JWK[] }
  // Milliseconds since the epoch.
  fetchedAt: number
}

/*
 * Durable memory of the issuer's signing keys. A self-hosted server persists them so that, after a
 * restart with no internet, it keeps verifying tokens signed by keys it already knows.
 */
export interface KeySetStore {
  load(): Promise<StoredKeySet | null>
  save(keySet: StoredKeySet): Promise<void>
}

export interface KeySetOptions {
  issuer: string
  jwksUri?: string
  fetch: typeof fetch
  ttlMs: number
  // Once the last successful fetch is this old, the keys are no longer trusted until a fetch succeeds. Unset: no limit.
  maxStaleMs?: number
  cooldownMs: number
  timeoutMs: number
  store?: KeySetStore
  now: () => number
  warn: (message: string, err?: unknown) => void
}

const DISCOVERY_PATH = '/.well-known/oauth-authorization-server'

/*
 * The issuer's RS256 keys, cached in memory. A cold cache blocks on a fetch; a stale one keeps
 * serving while a refresh runs in the background, which is what lets an offline server keep
 * working. Past `maxStaleMs` the cache counts as cold again, so a key the issuer withdrew stops
 * verifying even on a server that cannot reach the issuer. Every fetch after the first, whether
 * for staleness or an unknown `kid`, waits out the cooldown since the previous attempt, so neither
 * an unreachable issuer nor a flood of made-up `kid`s turns into one request to the issuer per
 * token.
 */
export class KeySet {
  private current: StoredKeySet | null = null
  private loading: Promise<void> | null = null
  private refreshing: Promise<boolean> | null = null
  private saving: Promise<void> | null = null
  private lastAttemptAt = Number.NEGATIVE_INFINITY
  private discoveredJwksUri: string | null = null
  private readonly imported = new Map<string, Promise<CryptoKey>>()

  constructor(private readonly opts: KeySetOptions) {}

  async getKey(kid: string | undefined): Promise<CryptoKey> {
    if (typeof kid !== 'string' || kid === '') {
      throw AccessTokenError.invalid('unknown_key', 'token has no kid')
    }

    this.loading ??= this.loadFromStore()
    await this.loading

    if (!this.isTrusted()) {
      if (this.refreshing || this.mayAttempt()) await this.refresh()
      if (!this.current) throw AccessTokenError.unavailable('the issuer signing keys could not be fetched')
      if (!this.isTrusted()) throw AccessTokenError.unavailable('the issuer signing keys are past their maximum staleness and could not be refreshed')
    } else if (this.isStale() && this.mayAttempt()) {
      void this.refresh()
    }

    let jwk = this.find(kid)
    if (!jwk && (this.refreshing || this.mayAttempt())) {
      if (!(await this.refresh())) {
        throw AccessTokenError.unavailable('the issuer signing keys could not be refreshed for an unknown kid')
      }
      jwk = this.find(kid)
    }
    if (!jwk) throw AccessTokenError.invalid('unknown_key', 'no published key has this kid')

    return this.importKey(jwk)
  }

  refresh(): Promise<boolean> {
    if (this.refreshing) return this.refreshing
    this.lastAttemptAt = this.opts.now()
    this.refreshing = this.fetchKeySet()
      .then((keySet) => {
        this.current = keySet
        if (this.opts.store) {
          this.saving = this.opts.store.save(keySet).catch((err) => this.opts.warn('could not store the OAuth signing keys', err))
        }
        return true
      })
      .catch((err) => {
        this.opts.warn('could not fetch the OAuth signing keys', err)
        return false
      })
      .finally(() => {
        this.refreshing = null
      })
    return this.refreshing
  }

  // Resolves once no fetch or store write is in flight. Neither promise ever rejects.
  async idle(): Promise<void> {
    await this.loading
    while (this.refreshing || this.saving) {
      await this.refreshing
      const saving = this.saving
      await saving
      if (this.saving === saving) this.saving = null
    }
  }

  private mayAttempt(): boolean {
    return this.opts.now() - this.lastAttemptAt >= this.opts.cooldownMs
  }

  private isTrusted(): boolean {
    if (this.current === null) return false
    return this.opts.maxStaleMs === undefined || this.opts.now() - this.current.fetchedAt < this.opts.maxStaleMs
  }

  private isStale(): boolean {
    return this.current !== null && this.opts.now() - this.current.fetchedAt >= this.opts.ttlMs
  }

  private find(kid: string): JWK | undefined {
    return this.current?.jwks.keys.find(
      (key) =>
        key.kid === kid &&
        key.kty === 'RSA' &&
        (key.use === undefined || key.use === 'sig') &&
        (key.alg === undefined || key.alg === 'RS256'),
    )
  }

  private importKey(jwk: JWK): Promise<CryptoKey> {
    const cacheKey = `${jwk.kid}\u0000${jwk.n}\u0000${jwk.e}`
    let key = this.imported.get(cacheKey)
    if (!key) {
      key = importJWK({ kty: 'RSA', n: jwk.n, e: jwk.e }, 'RS256').then((imported) => imported as CryptoKey)
      key.catch(() => this.imported.delete(cacheKey))
      this.imported.set(cacheKey, key)
    }
    return key.catch(() => {
      throw AccessTokenError.invalid('unknown_key', 'the published key with this kid is not a usable RSA key')
    })
  }

  private async loadFromStore(): Promise<void> {
    if (!this.opts.store) return
    let stored: StoredKeySet | null
    try {
      stored = await this.opts.store.load()
    } catch (err) {
      this.opts.warn('could not load the stored OAuth signing keys', err)
      return
    }
    if (!stored || this.current) return
    if (stored.issuer !== this.opts.issuer) return
    if (this.opts.jwksUri !== undefined && stored.jwksUri !== this.opts.jwksUri) return
    if (!Array.isArray(stored.jwks?.keys) || typeof stored.fetchedAt !== 'number') return
    this.current = stored
  }

  private async fetchKeySet(): Promise<StoredKeySet> {
    const jwksUri = this.opts.jwksUri ?? this.discoveredJwksUri ?? (await this.discover())
    const body = (await this.getJson(jwksUri)) as { keys?: unknown } | null
    if (!Array.isArray(body?.keys) || !body.keys.every((key) => key !== null && typeof key === 'object')) {
      throw new Error('the JWKS has no keys array')
    }
    return { issuer: this.opts.issuer, jwksUri, jwks: { keys: body.keys as JWK[] }, fetchedAt: this.opts.now() }
  }

  // RFC 8414 section 3.3: the document must name the issuer it was fetched for.
  private async discover(): Promise<string> {
    const body = (await this.getJson(`${this.opts.issuer.replace(/\/+$/, '')}${DISCOVERY_PATH}`)) as {
      issuer?: unknown
      jwks_uri?: unknown
    } | null
    if (body?.issuer !== this.opts.issuer) throw new Error('the discovery document names another issuer')
    if (typeof body.jwks_uri !== 'string' || body.jwks_uri === '') throw new Error('the discovery document has no jwks_uri')
    this.discoveredJwksUri = body.jwks_uri
    return body.jwks_uri
  }

  private async getJson(url: string): Promise<unknown> {
    const res = await this.opts.fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(this.opts.timeoutMs),
    })
    if (!res.ok) throw new Error(`${url} answered ${res.status}`)
    return res.json()
  }
}
