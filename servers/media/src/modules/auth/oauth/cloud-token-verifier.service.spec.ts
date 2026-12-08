import { randomUUID } from 'crypto'
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey, type JWK } from 'jose'
import { AccessTokenError } from '@cardinalapps/oauth-resource/dist/cjs'

import { CloudTokenVerifier, CLOUD_OAUTH_ISSUER, mediaServerResource } from './cloud-token-verifier.service'
import { OPTIONS } from '../../../utils/options'

const INSTANCE_ID = 'd16520c1-c637-45f2-820f-71520a4056dc'
const OTHER_INSTANCE_ID = '4f8e2c1a-6b3d-4e9f-a2c7-1d5b8e0f3a6c'
const DISCOVERY_URL = 'http://localhost:4013/.well-known/oauth-authorization-server'
const JWKS_URL = 'http://localhost:4013/.well-known/jwks.json'

let privateKey: CryptoKey
let publicJwk: JWK
const kid = randomUUID()

// The URLs above are the development auth server's, and the verifier picks its auth server from NODE_ENV, which a
// bare `jest` run sets to `test`
const originalNodeEnv = process.env.NODE_ENV

afterAll(() => {
  process.env.NODE_ENV = originalNodeEnv
})

beforeAll(async () => {
  process.env.NODE_ENV = 'development'
  const pair = await generateKeyPair('RS256', { extractable: true })
  privateKey = pair.privateKey
  publicJwk = { ...(await exportJWK(pair.publicKey)), kid, alg: 'RS256', use: 'sig' }
})

function mint(audience: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  return new SignJWT({
    iss: CLOUD_OAUTH_ISSUER,
    aud: [audience],
    sub: '5a3f6c1e-0d2b-4c8e-9f7a-1b2c3d4e5f60',
    client_id: 'cca_roku',
    scope: 'video',
    first_party: true,
    jti: randomUUID(),
    iat: now,
    exp: now + 300,
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'at+jwt', kid })
    .sign(privateKey)
}

// The options table, as much of it as the verifier touches
function fakeDatabase(instanceId = INSTANCE_ID) {
  const options = new Map<string, string>([[OPTIONS.INSTANCE_ID.name, instanceId]])
  return {
    options,
    getOption: jest.fn(async (name: string) => options.get(name) ?? null),
    saveOption: jest.fn(async (name: string, value: string) => {
      options.set(name, value)
    }),
  }
}

let originalFetch: typeof fetch
let cloudOnline: boolean
let discoveryIssuer: string
let fetched: string[]

beforeEach(() => {
  originalFetch = global.fetch
  cloudOnline = true
  discoveryIssuer = CLOUD_OAUTH_ISSUER
  fetched = []

  global.fetch = (async (input: string | URL) => {
    const url = input.toString()
    if (!cloudOnline) throw new TypeError('fetch failed')
    fetched.push(url)
    if (url === DISCOVERY_URL) return Response.json({ issuer: discoveryIssuer, jwks_uri: JWKS_URL })
    if (url === JWKS_URL) return Response.json({ keys: [publicJwk] })
    return new Response('not found', { status: 404 })
  }) as typeof fetch
})

afterEach(() => {
  global.fetch = originalFetch
})

describe('mediaServerResource', () => {
  it('names the server by its Remote Access hostname', () => {
    expect(mediaServerResource(INSTANCE_ID)).toBe(`https://${INSTANCE_ID}.connect.cardinalapps.host`)
  })
})

describe('CloudTokenVerifier', () => {
  it('verifies a token the cloud issued for this server', async () => {
    const verifier = new CloudTokenVerifier(fakeDatabase() as never)

    const principal = await verifier.verify(await mint(mediaServerResource(INSTANCE_ID)))

    expect(principal.sub).toBe('5a3f6c1e-0d2b-4c8e-9f7a-1b2c3d4e5f60')
    expect(principal.claims.first_party).toBe(true)
  })

  // The issuer is the production URL in every environment; only where its documents live moves
  it('finds the signing keys through the auth server of this environment', async () => {
    const verifier = new CloudTokenVerifier(fakeDatabase() as never)

    await verifier.verify(await mint(mediaServerResource(INSTANCE_ID)))

    expect(fetched).toEqual([DISCOVERY_URL, JWKS_URL])
  })

  it('refuses a token issued for another Media Server', async () => {
    const verifier = new CloudTokenVerifier(fakeDatabase() as never)

    await expect(verifier.verify(await mint(mediaServerResource(OTHER_INSTANCE_ID))))
      .rejects.toMatchObject({ kind: 'invalid', code: 'audience' })
  })

  it('reports the keys unavailable when discovery names another issuer', async () => {
    discoveryIssuer = 'https://auth-api.example.com'
    const verifier = new CloudTokenVerifier(fakeDatabase() as never)

    const refusal = verifier.verify(await mint(mediaServerResource(INSTANCE_ID)))

    await expect(refusal).rejects.toBeInstanceOf(AccessTokenError)
    await expect(refusal).rejects.toMatchObject({ kind: 'unavailable' })
  })

  it('reports the keys unavailable when the cloud cannot be reached and none were ever stored', async () => {
    cloudOnline = false
    const verifier = new CloudTokenVerifier(fakeDatabase() as never)

    await expect(verifier.verify(await mint(mediaServerResource(INSTANCE_ID))))
      .rejects.toMatchObject({ kind: 'unavailable' })
  })

  it('tries discovery again on the next request after a failed one', async () => {
    cloudOnline = false
    const verifier = new CloudTokenVerifier(fakeDatabase() as never)
    const token = await mint(mediaServerResource(INSTANCE_ID))
    await expect(verifier.verify(token)).rejects.toMatchObject({ kind: 'unavailable' })

    cloudOnline = true

    await expect(verifier.verify(token)).resolves.toMatchObject({ sub: expect.any(String) })
  })

  it('keeps verifying with the keys it stored after a restart with no internet', async () => {
    const database = fakeDatabase()
    const before = new CloudTokenVerifier(database as never)
    await before.verify(await mint(mediaServerResource(INSTANCE_ID)))
    await before.idle()

    cloudOnline = false
    const after = new CloudTokenVerifier(database as never)

    await expect(after.verify(await mint(mediaServerResource(INSTANCE_ID))))
      .resolves.toMatchObject({ sub: expect.any(String) })
  })

  describe('with keys stored long ago and no internet', () => {
    const DAY_MS = 24 * 60 * 60 * 1000

    function storedKeys(ageMs: number) {
      const database = fakeDatabase()
      database.options.set(OPTIONS.CLOUD_OAUTH_KEY_SET.name, JSON.stringify({
        issuer: CLOUD_OAUTH_ISSUER,
        jwksUri: JWKS_URL,
        jwks: { keys: [publicJwk] },
        fetchedAt: Date.now() - ageMs,
      }))
      return database
    }

    it('keeps verifying with keys fetched within the last 30 days', async () => {
      cloudOnline = false
      const verifier = new CloudTokenVerifier(storedKeys(29 * DAY_MS) as never)

      await expect(verifier.verify(await mint(mediaServerResource(INSTANCE_ID))))
        .resolves.toMatchObject({ sub: expect.any(String) })
    })

    it('reports the keys unavailable once they are more than 30 days old', async () => {
      cloudOnline = false
      const verifier = new CloudTokenVerifier(storedKeys(31 * DAY_MS) as never)

      await expect(verifier.verify(await mint(mediaServerResource(INSTANCE_ID))))
        .rejects.toMatchObject({ kind: 'unavailable' })
    })

    it('trusts them again after a fetch, and stores when that fetch happened', async () => {
      const database = storedKeys(5 * 365 * DAY_MS)
      const verifier = new CloudTokenVerifier(database as never)

      await expect(verifier.verify(await mint(mediaServerResource(INSTANCE_ID))))
        .resolves.toMatchObject({ sub: expect.any(String) })
      await verifier.idle()

      const stored = JSON.parse(database.options.get(OPTIONS.CLOUD_OAUTH_KEY_SET.name) as string)
      expect(Date.now() - stored.fetchedAt).toBeLessThan(60_000)

      cloudOnline = false
      const restarted = new CloudTokenVerifier(database as never)
      await expect(restarted.verify(await mint(mediaServerResource(INSTANCE_ID))))
        .resolves.toMatchObject({ sub: expect.any(String) })
    })

    it('ignores a stored key set with no fetch time, as if none were stored', async () => {
      cloudOnline = false
      const database = storedKeys(0)
      const legacy = JSON.parse(database.options.get(OPTIONS.CLOUD_OAUTH_KEY_SET.name) as string)
      delete legacy.fetchedAt
      database.options.set(OPTIONS.CLOUD_OAUTH_KEY_SET.name, JSON.stringify(legacy))
      const verifier = new CloudTokenVerifier(database as never)

      await expect(verifier.verify(await mint(mediaServerResource(INSTANCE_ID))))
        .rejects.toMatchObject({ kind: 'unavailable' })
    })
  })

  // A factory reset issues a new instance ID without restarting the process
  it('follows the instance ID when it changes', async () => {
    const database = fakeDatabase()
    const verifier = new CloudTokenVerifier(database as never)
    await verifier.verify(await mint(mediaServerResource(INSTANCE_ID)))

    database.options.set(OPTIONS.INSTANCE_ID.name, OTHER_INSTANCE_ID)

    await expect(verifier.verify(await mint(mediaServerResource(INSTANCE_ID))))
      .rejects.toMatchObject({ kind: 'invalid', code: 'audience' })
    await expect(verifier.verify(await mint(mediaServerResource(OTHER_INSTANCE_ID))))
      .resolves.toMatchObject({ sub: expect.any(String) })
  })
})
