import { beforeEach, describe, expect, test } from '@jest/globals'

import { AccessTokenError, createVerifier, type AccessTokenVerifier, type VerifierOptions } from '../src'
import { CLIENT_ID, ISSUER, JWKS_URI, RESOURCE, startTestIssuer, type TestIssuer } from './helpers/issuer'

let issuer: TestIssuer
let clockMs: number

beforeEach(async () => {
  issuer = await startTestIssuer()
  clockMs = issuer.nowSec * 1000
})

function verifierFor(overrides: Partial<VerifierOptions> = {}): AccessTokenVerifier {
  return createVerifier({
    issuer: ISSUER,
    resource: RESOURCE,
    jwksUri: JWKS_URI,
    fetch: issuer.fetch,
    now: () => clockMs,
    ...overrides,
  })
}

async function refusal(verifier: AccessTokenVerifier, token: string): Promise<AccessTokenError> {
  try {
    await verifier.verify(token)
  } catch (err) {
    expect(err).toBeInstanceOf(AccessTokenError)
    return err as AccessTokenError
  }
  throw new Error('expected the token to be refused')
}

async function expectInvalid(token: string, code: string, verifier = verifierFor()): Promise<void> {
  const err = await refusal(verifier, token)
  expect({ kind: err.kind, code: err.code }).toEqual({ kind: 'invalid', code })
}

describe('a valid token', () => {
  test('resolves to a principal', async () => {
    const token = await issuer.mint({
      sub: 'pairwise-subject-0000042',
      scope: 'openid notes',
      aud: [RESOURCE, ISSUER],
      sid: 'sid-42',
      authTime: issuer.nowSec - 60,
      amr: ['pwd', 'otp'],
    })

    const principal = await verifierFor().verify(token)

    expect(principal).toEqual(expect.objectContaining({
      sub: 'pairwise-subject-0000042',
      clientId: CLIENT_ID,
      scopes: ['openid', 'notes'],
      audience: [RESOURCE, ISSUER],
      issuer: ISSUER,
      sessionId: 'sid-42',
      issuedAt: issuer.nowSec,
      expiresAt: issuer.nowSec + 900,
      authTime: issuer.nowSec - 60,
      amr: ['pwd', 'otp'],
    }))
    expect(typeof principal.tokenId).toBe('string')
    expect(principal.claims.client_id).toBe(CLIENT_ID)
  })

  test('without sid, auth_time or amr resolves with neither', async () => {
    const principal = await verifierFor().verify(await issuer.mint())

    expect(principal.authTime).toBeNull()
    expect(principal.amr).toEqual([])
  })

  test('accepts an aud given as a single string', async () => {
    await expect(verifierFor().verify(await issuer.mint({ aud: RESOURCE }))).resolves.toBeDefined()
  })

  test('accepts typ written as a media type', async () => {
    await expect(verifierFor().verify(await issuer.mint({ typ: 'application/at+jwt' }))).resolves.toBeDefined()
  })

  test('accepts a token that expired within the clock skew', async () => {
    const token = await issuer.mint({ expiresInSec: -10 })

    await expect(verifierFor({ clockSkewSec: 30 }).verify(token)).resolves.toBeDefined()
  })

  test('accepts an empty scope, leaving the decision to the scope checks', async () => {
    const principal = await verifierFor().verify(await issuer.mint({ scope: '' }))

    expect(principal.scopes).toEqual([])
  })
})

describe('refused as invalid', () => {
  test('a string that is not a JWT', async () => {
    await expectInvalid('not-a-jwt', 'malformed')
  })

  test('a token whose payload was changed after signing', async () => {
    const [header, , signature] = (await issuer.mint()).split('.')
    const payload = Buffer.from(JSON.stringify({ sub: 'someone-else' })).toString('base64url')

    await expectInvalid(`${header}.${payload}.${signature}`, 'signature')
  })

  test('a token signed by another key under the published kid', async () => {
    await expectInvalid(await issuer.mint({ forgedWithPublishedKid: true }), 'signature')
  })

  test('a token signed with RS384, even with a published key', async () => {
    await expectInvalid(await issuer.mint({ alg: 'RS384' }), 'algorithm')
  })

  test('an HS256 token keyed with the public key (algorithm confusion)', async () => {
    await expectInvalid(await issuer.mint({ alg: 'HS256' }), 'algorithm')
  })

  test('an unsecured token (alg none)', async () => {
    await expectInvalid(await issuer.mint({ alg: 'none' }), 'algorithm')
  })

  test('a token without typ', async () => {
    await expectInvalid(await issuer.mint({ typ: null }), 'type')
  })

  test('an ID token (typ JWT)', async () => {
    await expectInvalid(await issuer.mint({ typ: 'JWT' }), 'type')
  })

  test('a token from another issuer', async () => {
    await expectInvalid(await issuer.mint({ iss: 'https://evil.example' }), 'issuer')
  })

  test('a token whose issuer differs only by a trailing slash', async () => {
    await expectInvalid(await issuer.mint({ iss: `${ISSUER}/` }), 'issuer')
  })

  test('a token for another resource', async () => {
    await expectInvalid(await issuer.mint({ aud: ['https://calendar-api.test.cardinal'] }), 'audience')
  })

  test('a token for the issuer alone', async () => {
    await expectInvalid(await issuer.mint({ aud: [ISSUER] }), 'audience')
  })

  test('a token whose audience differs only by a trailing slash', async () => {
    await expectInvalid(await issuer.mint({ aud: [`${RESOURCE}/`] }), 'audience')
  })

  test('a token without aud', async () => {
    await expectInvalid(await issuer.mint({ aud: null }), 'audience')
  })

  test('an expired token', async () => {
    await expectInvalid(await issuer.mint({ expiresInSec: -60 }), 'expired', verifierFor({ clockSkewSec: 30 }))
  })

  test('a token that is not valid yet', async () => {
    await expectInvalid(await issuer.mint({ nbfOffsetSec: 120 }), 'not_yet_valid')
  })

  test('a token issued in the future', async () => {
    await expectInvalid(await issuer.mint({ iatOffsetSec: 120 }), 'issued_in_future')
  })

  test.each([
    ['iat', { iatOffsetSec: null }],
    ['exp', { expiresInSec: null }],
    ['sub', { sub: null }],
    ['client_id', { clientId: null }],
    ['scope', { scope: null }],
  ])('a token without %s', async (_claim, opts) => {
    await expectInvalid(await issuer.mint(opts), 'missing_claim')
  })

  test('a token with an empty client_id', async () => {
    await expectInvalid(await issuer.mint({ clientId: '' }), 'missing_claim')
  })

  test('a token without kid', async () => {
    await expectInvalid(await issuer.mint({ kid: null }), 'unknown_key')
  })

  test('a token signed with a key the issuer never published', async () => {
    await expectInvalid(await issuer.mint({ unpublishedKey: true }), 'unknown_key')
  })
})

describe('the key set', () => {
  test('is found through discovery when no JWKS URI is given', async () => {
    const verifier = verifierFor({ jwksUri: undefined })

    await verifier.verify(await issuer.mint())

    expect(issuer.fetches(`${ISSUER}/.well-known/oauth-authorization-server`)).toBe(1)
    expect(issuer.fetches(JWKS_URI)).toBe(1)
  })

  test('is not trusted when discovery names another issuer', async () => {
    issuer.discoveryIssuer = 'https://evil.example'

    const err = await refusal(verifierFor({ jwksUri: undefined }), await issuer.mint())

    expect(err.kind).toBe('unavailable')
  })

  test('is cached between verifications', async () => {
    const verifier = verifierFor()
    const token = await issuer.mint()

    await verifier.verify(token)
    await verifier.verify(token)
    await verifier.verify(token)

    expect(issuer.fetches()).toBe(1)
  })

  test('is fetched once for concurrent verifications on a cold cache', async () => {
    const verifier = verifierFor()
    const token = await issuer.mint()

    await Promise.all([verifier.verify(token), verifier.verify(token), verifier.verify(token)])

    expect(issuer.fetches()).toBe(1)
  })

  test('is refreshed in the background once its TTL passes', async () => {
    const verifier = verifierFor({ jwksCacheTtlMs: 60_000 })
    await verifier.verify(await issuer.mint())

    clockMs += 61_000
    issuer.nowSec += 61
    await verifier.verify(await issuer.mint())
    await verifier.idle()

    expect(issuer.fetches()).toBe(2)
  })

  test('is refetched when a token names an unknown kid, so a rotated key is accepted', async () => {
    const verifier = verifierFor()
    await verifier.verify(await issuer.mint())

    await issuer.rotate()
    clockMs += 60_000
    issuer.nowSec += 60
    const principal = await verifier.verify(await issuer.mint({ sub: 'rotated-subject-0000001' }))

    expect(principal.sub).toBe('rotated-subject-0000001')
    expect(issuer.fetches()).toBe(2)
  })

  test('is refetched for unknown kids no more often than the cooldown allows', async () => {
    const verifier = verifierFor({ refetchCooldownMs: 60_000 })
    await verifier.verify(await issuer.mint())
    clockMs += 60_000
    issuer.nowSec += 60

    await expectInvalid(await issuer.mint({ unpublishedKey: true }), 'unknown_key', verifier)
    await expectInvalid(await issuer.mint({ unpublishedKey: true }), 'unknown_key', verifier)
    await expectInvalid(await issuer.mint({ kid: 'made-up' }), 'unknown_key', verifier)
    expect(issuer.fetches()).toBe(2)

    clockMs += 60_000
    issuer.nowSec += 60
    await expectInvalid(await issuer.mint({ unpublishedKey: true }), 'unknown_key', verifier)
    expect(issuer.fetches()).toBe(3)
  })

  test('never fetched for a token whose algorithm is refused', async () => {
    await expectInvalid(await issuer.mint({ alg: 'HS256' }), 'algorithm')

    expect(issuer.fetches()).toBe(0)
  })

  test('being unreachable on a cold cache is reported as unavailable, not as a bad token', async () => {
    issuer.offline = true

    const err = await refusal(verifierFor(), await issuer.mint())

    expect(err.kind).toBe('unavailable')
  })

  test('keeps verifying with its stale keys while the issuer is unreachable', async () => {
    const verifier = verifierFor({ jwksCacheTtlMs: 60_000 })
    await verifier.verify(await issuer.mint())

    issuer.offline = true
    clockMs += 24 * 60 * 60_000
    issuer.nowSec += 24 * 60 * 60

    await expect(verifier.verify(await issuer.mint())).resolves.toBeDefined()
  })

  test('stops asking an unreachable issuer on every request', async () => {
    const warnings: string[] = []
    const verifier = verifierFor({ jwksCacheTtlMs: 60_000, refetchCooldownMs: 60_000, onWarning: (msg) => warnings.push(msg) })
    await verifier.verify(await issuer.mint())
    issuer.offline = true
    clockMs += 120_000
    issuer.nowSec += 120

    for (let i = 0; i < 5; i += 1) {
      await verifier.verify(await issuer.mint())
      await verifier.idle()
    }

    expect(warnings).toHaveLength(1)
  })
})

describe('the maximum staleness', () => {
  const DAY_MS = 24 * 60 * 60_000
  const MAX_STALE_MS = 30 * DAY_MS

  function advanceDays(days: number) {
    clockMs += days * DAY_MS
    issuer.nowSec += days * 24 * 60 * 60
  }

  test('lets old keys verify while they are younger than it', async () => {
    const verifier = verifierFor({ jwksMaxStaleMs: MAX_STALE_MS })
    await verifier.verify(await issuer.mint())

    issuer.offline = true
    advanceDays(29)

    await expect(verifier.verify(await issuer.mint())).resolves.toBeDefined()
  })

  test('reports keys older than it as unavailable once a refresh fails', async () => {
    const verifier = verifierFor({ jwksMaxStaleMs: MAX_STALE_MS })
    await verifier.verify(await issuer.mint())

    issuer.offline = true
    advanceDays(30)

    const err = await refusal(verifier, await issuer.mint())
    expect(err.kind).toBe('unavailable')
  })

  test('waits for the refresh instead of trusting the old keys meanwhile, so a withdrawn key is refused at once', async () => {
    const verifier = verifierFor({ jwksMaxStaleMs: MAX_STALE_MS })
    await verifier.verify(await issuer.mint())

    await issuer.rotate()
    issuer.withdraw()
    advanceDays(31)

    await expectInvalid(await issuer.mint({ firstKey: true }), 'unknown_key', verifier)
    await expect(verifier.verify(await issuer.mint())).resolves.toBeDefined()
    expect(issuer.fetches()).toBe(2)
  })

  test('is measured from the last successful fetch, so a fetch resets it', async () => {
    const verifier = verifierFor({ jwksMaxStaleMs: MAX_STALE_MS, jwksCacheTtlMs: 60_000 })
    await verifier.verify(await issuer.mint())

    advanceDays(20)
    await verifier.verify(await issuer.mint())
    await verifier.idle()
    expect(issuer.fetches()).toBe(2)

    issuer.offline = true
    advanceDays(20)

    await expect(verifier.verify(await issuer.mint())).resolves.toBeDefined()
  })

  test('recovers as soon as the issuer answers again', async () => {
    const verifier = verifierFor({ jwksMaxStaleMs: MAX_STALE_MS, refetchCooldownMs: 60_000 })
    await verifier.verify(await issuer.mint())
    issuer.offline = true
    advanceDays(31)
    expect((await refusal(verifier, await issuer.mint())).kind).toBe('unavailable')

    issuer.offline = false
    expect((await refusal(verifier, await issuer.mint())).kind).toBe('unavailable')

    clockMs += 60_000
    issuer.nowSec += 60
    await expect(verifier.verify(await issuer.mint())).resolves.toBeDefined()
  })

  test('does not ask an unreachable issuer more often than the cooldown allows', async () => {
    const warnings: string[] = []
    const verifier = verifierFor({ jwksMaxStaleMs: MAX_STALE_MS, refetchCooldownMs: 60_000, onWarning: (msg) => warnings.push(msg) })
    await verifier.verify(await issuer.mint())
    issuer.offline = true
    advanceDays(31)

    for (let i = 0; i < 5; i += 1) {
      expect((await refusal(verifier, await issuer.mint())).kind).toBe('unavailable')
    }

    expect(warnings).toHaveLength(1)
  })

  test('applies to a key set loaded from the store, and is off unless given', async () => {
    const store = {
      saved: null as unknown,
      load: async () => store.saved as never,
      save: async (value: unknown) => {
        store.saved = JSON.parse(JSON.stringify(value))
      },
    }
    await verifierFor({ keySetStore: store }).verify(await issuer.mint())

    issuer.offline = true
    advanceDays(5 * 365)

    const restarted = verifierFor({ keySetStore: store, jwksMaxStaleMs: MAX_STALE_MS })
    expect((await refusal(restarted, await issuer.mint())).kind).toBe('unavailable')
    await expect(verifierFor({ keySetStore: store }).verify(await issuer.mint())).resolves.toBeDefined()
  })

  test('must be a positive duration when given', () => {
    for (const jwksMaxStaleMs of [0, -1, Number.NaN]) {
      expect(() => verifierFor({ jwksMaxStaleMs })).toThrow()
    }
  })
})

describe('the key set store', () => {
  function memoryStore() {
    const store = {
      saved: null as unknown,
      async load() {
        return store.saved as never
      },
      async save(value: unknown) {
        store.saved = JSON.parse(JSON.stringify(value))
      },
    }
    return store
  }

  test('is given every key set fetched from the issuer', async () => {
    const store = memoryStore()

    await verifierFor({ keySetStore: store }).verify(await issuer.mint())

    expect(store.saved).toEqual({
      issuer: ISSUER,
      jwksUri: JWKS_URI,
      jwks: issuer.publishedJwks(),
      fetchedAt: clockMs,
    })
  })

  test('lets a restarted verifier keep verifying while the issuer is unreachable', async () => {
    const store = memoryStore()
    await verifierFor({ keySetStore: store }).verify(await issuer.mint())

    issuer.offline = true
    clockMs += 7 * 24 * 60 * 60_000
    issuer.nowSec += 7 * 24 * 60 * 60
    const restarted = verifierFor({ keySetStore: store, jwksUri: undefined })

    await expect(restarted.verify(await issuer.mint())).resolves.toBeDefined()
  })

  test('is used without fetching while it is fresh', async () => {
    const store = memoryStore()
    await verifierFor({ keySetStore: store }).verify(await issuer.mint())
    const before = issuer.fetches()

    await verifierFor({ keySetStore: store }).verify(await issuer.mint())

    expect(issuer.fetches()).toBe(before)
  })

  test('is ignored when it was stored for another issuer', async () => {
    const store = memoryStore()
    await verifierFor({ keySetStore: store }).verify(await issuer.mint())
    issuer.offline = true

    const err = await refusal(verifierFor({ keySetStore: store, issuer: 'https://other-issuer.test' }), await issuer.mint())

    expect(err.kind).toBe('unavailable')
  })

  test('failing to load or save does not fail verification', async () => {
    const warnings: string[] = []
    const store = {
      load: async () => {
        throw new Error('disk on fire')
      },
      save: async () => {
        throw new Error('disk still on fire')
      },
    }

    const verifier = verifierFor({ keySetStore: store, onWarning: (msg) => warnings.push(msg) })

    await expect(verifier.verify(await issuer.mint())).resolves.toBeDefined()
    await verifier.idle()
    expect(warnings).toHaveLength(2)
  })
})

describe('configuration', () => {
  test('requires an issuer and a resource', () => {
    expect(() => createVerifier({ issuer: '', resource: RESOURCE })).toThrow()
    expect(() => createVerifier({ issuer: ISSUER, resource: '' })).toThrow()
  })
})
