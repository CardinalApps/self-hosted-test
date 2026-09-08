import {
  buildRefreshCookieName,
  isCrossSiteRequest,
  refreshCookiePolicy,
  REFRESH_COOKIE_PATH,
  REFRESH_TOLKIEN_COOKIE_PREFIX,
} from './refresh-cookie'

describe('isCrossSiteRequest', () => {
  it('is cross-site when a Cardinal-hosted app reaches a server over Remote Access', () => {
    expect(isCrossSiteRequest('https://music.cardinalapps.io', '1eab4c9a.connect.cardinalapps.host:24900')).toBe(true)
    expect(isCrossSiteRequest('https://music.cardinalapps.io', 'relay.cardinalapps.host')).toBe(true)
  })

  it('is same-site for the server\'s own apps and for a dev stack on localhost', () => {
    expect(isCrossSiteRequest('https://1eab4c9a.connect.cardinalapps.host:24900', '1eab4c9a.connect.cardinalapps.host:24900')).toBe(false)
    expect(isCrossSiteRequest('http://192.168.2.239:24900', '192.168.2.239:24900')).toBe(false)
    expect(isCrossSiteRequest('http://localhost:3094', 'localhost:3080')).toBe(false)
    expect(isCrossSiteRequest('http://[::1]:3094', '[::1]:3080')).toBe(false)
  })

  it('is same-site across subdomains of one registrable domain', () => {
    expect(isCrossSiteRequest('https://music.example.com', 'server.example.com')).toBe(false)
  })

  it('is never cross-site without an Origin, without a Host, or with an unparseable Origin', () => {
    expect(isCrossSiteRequest(undefined, 'server.example.com')).toBe(false)
    expect(isCrossSiteRequest('https://music.cardinalapps.io', undefined)).toBe(false)
    expect(isCrossSiteRequest('https://music.cardinalapps.io', '')).toBe(false)
    expect(isCrossSiteRequest('null', 'server.example.com')).toBe(false)
  })
})

describe('refreshCookiePolicy', () => {
  it('keeps the configured policy for same-site requests', () => {
    expect(refreshCookiePolicy({ crossSite: false, secureCookies: false })).toEqual({ secure: false, sameSite: 'lax' })
    expect(refreshCookiePolicy({ crossSite: false, secureCookies: true })).toEqual({ secure: true, sameSite: 'strict' })
  })

  // Browsers accept SameSite=None only with Secure, and drop Lax or Strict cookies cross-site outright
  it('issues a Secure SameSite=None cookie cross-site, whatever SECURE_COOKIES says', () => {
    expect(refreshCookiePolicy({ crossSite: true, secureCookies: false })).toEqual({ secure: true, sameSite: 'none' })
    expect(refreshCookiePolicy({ crossSite: true, secureCookies: true })).toEqual({ secure: true, sameSite: 'none' })
  })
})

describe('buildRefreshCookieName', () => {
  it('namespaces the cookie with the first 8 characters of the instance ID', () => {
    expect(buildRefreshCookieName('3f9a1c2e-aaaa-bbbb-cccc-ddddeeeeffff'))
      .toBe('cardinal_refresh_tolkien_3f9a1c2e')
  })

  /*
   * The whole point of the namespace: cookies are keyed by host, so two servers on one IP would
   * otherwise write to the same jar slot and destroy each other's sessions.
   */
  it('gives two servers on the same host different cookie names', () => {
    const first = buildRefreshCookieName('11111111-aaaa-bbbb-cccc-ddddeeeeffff')
    const second = buildRefreshCookieName('22222222-aaaa-bbbb-cccc-ddddeeeeffff')

    expect(first).not.toBe(second)
  })

  // Naming a cookie without an instance ID would put every such server back in one shared slot
  it('refuses to name a cookie without an instance ID', () => {
    expect(() => buildRefreshCookieName(null as unknown as string)).toThrow()
    expect(() => buildRefreshCookieName(undefined as unknown as string)).toThrow()
    expect(() => buildRefreshCookieName('')).toThrow()
    expect(() => buildRefreshCookieName('   ')).toThrow()
  })

  it('never names the cookie after the prefix alone', () => {
    expect(buildRefreshCookieName('3f9a1c2e-aaaa-bbbb-cccc-ddddeeeeffff')).not.toBe(REFRESH_TOLKIEN_COOKIE_PREFIX)
  })

  it('produces a name browsers accept as a cookie name', () => {
    expect(buildRefreshCookieName('3f9a1c2e-aaaa-bbbb-cccc-ddddeeeeffff')).toMatch(/^[\w-]+$/)
  })

  it('scopes the cookie to the auth endpoints', () => {
    expect(REFRESH_COOKIE_PATH).toBe('/api/v1/auth')
  })
})
