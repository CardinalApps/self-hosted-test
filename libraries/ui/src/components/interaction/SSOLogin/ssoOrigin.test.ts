import { describe, it, expect } from 'vitest'

import { getPortalOrigin, resolveSSOOrigin } from './ssoOrigin'

const FALLBACK = 'https://account.cardinalapps.io'

describe('getPortalOrigin', () => {
  it('reduces the login URL to its origin', () => {
    expect(getPortalOrigin('https://account.cardinalapps.cloud/sso/abc123')).toBe('https://account.cardinalapps.cloud')
    expect(getPortalOrigin('https://account.cardinalapps.io/sso/abc123?x=1')).toBe('https://account.cardinalapps.io')
    expect(getPortalOrigin('http://localhost:3077/sso/abc123')).toBe('http://localhost:3077')
  })

  it('is null for anything that is not an absolute URL', () => {
    expect(getPortalOrigin('/sso/abc123')).toBeNull()
    expect(getPortalOrigin('')).toBeNull()
  })
})

describe('resolveSSOOrigin', () => {
  it('uses the compile-time portal until the server has answered', () => {
    expect(resolveSSOOrigin(undefined, null, FALLBACK)).toBe(FALLBACK)
  })

  it('follows the portal the server opened once known', () => {
    expect(resolveSSOOrigin(undefined, 'https://account.cardinalapps.cloud', FALLBACK)).toBe('https://account.cardinalapps.cloud')
  })

  it('lets an explicit prop win over both', () => {
    expect(resolveSSOOrigin('http://localhost:3077', 'https://account.cardinalapps.cloud', FALLBACK)).toBe('http://localhost:3077')
    expect(resolveSSOOrigin('http://localhost:3077', null, FALLBACK)).toBe('http://localhost:3077')
  })
})
