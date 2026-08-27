import {
  getJWTFromHeaders,
  getJWTFromQuery,
  getPersonalAccessTokenFromHeaders,
  getPersonalAccessTokenFromQuery,
  isPersonalAccessToken,
  PERSONAL_ACCESS_TOKEN_PREFIX,
} from '../../../utils/jwt'

import { PersonalAccessTokenService } from './personal-access-token.service'

const A_JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJ1aWQiOiJhYmMifQ.signature'

describe('personal access token recognition', () => {
  it('recognises a value carrying the prefix', () => {
    expect(isPersonalAccessToken(`${PERSONAL_ACCESS_TOKEN_PREFIX}abc123`)).toBe(true)
  })

  it('does not mistake a JWT for a personal access token', () => {
    expect(isPersonalAccessToken(A_JWT)).toBe(false)
  })

  it('does not mistake garbage or non-strings for a personal access token', () => {
    expect(isPersonalAccessToken('')).toBe(false)
    expect(isPersonalAccessToken('not-a-token')).toBe(false)
    expect(isPersonalAccessToken('null')).toBe(false)
    expect(isPersonalAccessToken(undefined)).toBe(false)
    expect(isPersonalAccessToken(null)).toBe(false)
    expect(isPersonalAccessToken(12345)).toBe(false)
  })

  it('will not accept the prefix appearing anywhere but the start', () => {
    expect(isPersonalAccessToken(`x${PERSONAL_ACCESS_TOKEN_PREFIX}abc`)).toBe(false)
  })
})

describe('getPersonalAccessTokenFromHeaders', () => {
  it('reads a bare personal access token', () => {
    const secret = `${PERSONAL_ACCESS_TOKEN_PREFIX}abc123`
    expect(getPersonalAccessTokenFromHeaders({ authorization: secret })).toBe(secret)
  })

  it('reads a personal access token behind a scheme word', () => {
    const secret = `${PERSONAL_ACCESS_TOKEN_PREFIX}abc123`
    expect(getPersonalAccessTokenFromHeaders({ authorization: `Bearer ${secret}` })).toBe(secret)
  })

  it('returns undefined for a JWT so the JWT path keeps it', () => {
    expect(getPersonalAccessTokenFromHeaders({ authorization: `Bearer ${A_JWT}` })).toBeUndefined()
  })

  it('returns undefined when there is no authorization header', () => {
    expect(getPersonalAccessTokenFromHeaders({})).toBeUndefined()
    expect(getPersonalAccessTokenFromHeaders(undefined)).toBeUndefined()
  })
})

describe('getPersonalAccessTokenFromQuery', () => {
  it('reads the token query parameter', () => {
    const secret = `${PERSONAL_ACCESS_TOKEN_PREFIX}abc123`
    expect(getPersonalAccessTokenFromQuery({ token: secret })).toBe(secret)
  })

  it('reads the deprecated authorization alias', () => {
    const secret = `${PERSONAL_ACCESS_TOKEN_PREFIX}abc123`
    expect(getPersonalAccessTokenFromQuery({ authorization: secret })).toBe(secret)
  })

  it('returns undefined for a JWT', () => {
    expect(getPersonalAccessTokenFromQuery({ token: A_JWT })).toBeUndefined()
  })
})

describe('the existing JWT extractors are unchanged', () => {
  it('still returns whatever is in the authorization header', () => {
    expect(getJWTFromHeaders({ authorization: `Bearer ${A_JWT}` })).toBe(A_JWT)
    expect(getJWTFromHeaders({ authorization: 'null' })).toBeNull()
    expect(getJWTFromHeaders({ authorization: 'undefined' })).toBeUndefined()
    expect(getJWTFromHeaders({})).toBeUndefined()
  })

  it('still returns whatever is in the query', () => {
    expect(getJWTFromQuery({ token: A_JWT })).toBe(A_JWT)
    expect(getJWTFromQuery({ authorization: A_JWT })).toBe(A_JWT)
    expect(getJWTFromQuery({ token: 'null' })).toBeNull()
    expect(getJWTFromQuery({ token: 'undefined' })).toBeUndefined()
  })
})

describe('PersonalAccessTokenService secret generation', () => {
  const service = new PersonalAccessTokenService(null as never, null as never, null as never)

  it('generates a prefixed, URL-safe secret with at least 40 characters of entropy', () => {
    const secret = service.generateSecret()

    expect(secret.startsWith(PERSONAL_ACCESS_TOKEN_PREFIX)).toBe(true)

    const entropy = secret.slice(PERSONAL_ACCESS_TOKEN_PREFIX.length)
    expect(entropy.length).toBeGreaterThanOrEqual(40)
    expect(entropy).toMatch(/^[A-Za-z0-9_-]+$/)
  })

  it('never repeats a secret', () => {
    const secrets = new Set(Array.from({ length: 200 }, () => service.generateSecret()))
    expect(secrets.size).toBe(200)
  })

  it('hashes a secret to a stable sha256 hex digest', () => {
    const secret = service.generateSecret()
    const hash = service.hashSecret(secret)

    expect(hash).toMatch(/^[a-f0-9]{64}$/)
    expect(service.hashSecret(secret)).toBe(hash)
  })

  it('produces a hash that does not contain the secret', () => {
    const secret = service.generateSecret()
    expect(service.hashSecret(secret)).not.toContain(secret.slice(PERSONAL_ACCESS_TOKEN_PREFIX.length))
  })

  it('hashes different secrets differently', () => {
    expect(service.hashSecret('a')).not.toBe(service.hashSecret('b'))
  })
})

describe('PersonalAccessTokenService expiry', () => {
  const service = new PersonalAccessTokenService(null as never, null as never, null as never)

  it('treats a null expiry as non-expiring', () => {
    expect(service.isExpired({ expiresAt: null } as never)).toBe(false)
    expect(service.isExpired({ expiresAt: undefined } as never)).toBe(false)
  })

  it('treats a future expiry as live', () => {
    expect(service.isExpired({ expiresAt: new Date(Date.now() + 60000) } as never)).toBe(false)
  })

  it('treats a past expiry as expired', () => {
    expect(service.isExpired({ expiresAt: new Date(Date.now() - 60000) } as never)).toBe(true)
  })
})
