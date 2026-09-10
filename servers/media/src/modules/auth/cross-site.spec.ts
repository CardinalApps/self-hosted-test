import { isCrossSiteRequest } from './cross-site'

const OWN_HOSTNAMES = ['abc123.connect.cardinalapps.host', 'media.example.com']

describe('isCrossSiteRequest', () => {
  describe('Sec-Fetch-Site', () => {
    it('is cross-site when the browser says so', () => {
      expect(isCrossSiteRequest({ 'sec-fetch-site': 'cross-site' }, OWN_HOSTNAMES)).toBe(true)
    })

    it('is not cross-site for same-origin, same-site, or user-initiated requests', () => {
      expect(isCrossSiteRequest({ 'sec-fetch-site': 'same-origin' }, OWN_HOSTNAMES)).toBe(false)
      expect(isCrossSiteRequest({ 'sec-fetch-site': 'same-site' }, OWN_HOSTNAMES)).toBe(false)
      expect(isCrossSiteRequest({ 'sec-fetch-site': 'none' }, OWN_HOSTNAMES)).toBe(false)
    })

    // The browser's verdict is the authoritative one, whatever the Origin looks like
    it('outranks the Origin header', () => {
      const headers = { 'sec-fetch-site': 'same-origin', origin: 'https://music.cardinalapps.cloud', host: '192.168.1.5:3080' }
      expect(isCrossSiteRequest(headers, OWN_HOSTNAMES)).toBe(false)
    })
  })

  describe('Origin fallback', () => {
    it('is cross-site when a Cardinal-hosted app reaches a server over Remote Access', () => {
      expect(isCrossSiteRequest({ origin: 'https://music.cardinalapps.cloud', host: 'abc123.relay.cardinalapps.host' }, OWN_HOSTNAMES)).toBe(true)
      expect(isCrossSiteRequest({ origin: 'https://music.cardinalapps.io', host: '1eab4c9a.connect.cardinalapps.host:24900' }, [])).toBe(true)
    })

    it('is same-site for the server\'s own apps and for a dev stack on localhost', () => {
      expect(isCrossSiteRequest({ origin: 'http://192.168.1.5:3080', host: '192.168.1.5:3080' }, [])).toBe(false)
      expect(isCrossSiteRequest({ origin: 'https://192.168.1.5', host: '192.168.1.5:24800' }, [])).toBe(false)
      expect(isCrossSiteRequest({ origin: 'http://localhost:3094', host: 'localhost:3080' }, [])).toBe(false)
      expect(isCrossSiteRequest({ origin: 'http://[::1]:3094', host: '[::1]:3080' }, [])).toBe(false)
    })

    // Lax cookies ride across subdomains of one registrable domain, so those are the same site
    it('is same-site across subdomains of one registrable domain', () => {
      expect(isCrossSiteRequest({ origin: 'https://music.example.com', host: 'server.example.com' }, [])).toBe(false)
      expect(isCrossSiteRequest({ origin: 'https://music.example.com' }, ['server.example.com'])).toBe(false)
    })

    it('is same-site when the Origin is one of this server\'s own hostnames', () => {
      expect(isCrossSiteRequest({ origin: 'https://abc123.connect.cardinalapps.host:24900' }, OWN_HOSTNAMES)).toBe(false)
      expect(isCrossSiteRequest({ origin: 'https://MEDIA.example.com' }, OWN_HOSTNAMES)).toBe(false)
    })

    // The relay strips the Host header, so the own-hostname list has to carry the decision on its own
    it('decides without a Host header', () => {
      expect(isCrossSiteRequest({ origin: 'https://music.cardinalapps.cloud' }, OWN_HOSTNAMES)).toBe(true)
      expect(isCrossSiteRequest({ origin: 'https://abc123.connect.cardinalapps.host' }, OWN_HOSTNAMES)).toBe(false)
    })

    it('treats an unparseable Origin as not cross-site', () => {
      expect(isCrossSiteRequest({ origin: 'null' }, OWN_HOSTNAMES)).toBe(false)
    })
  })

  // No browser signal at all means a non-browser or a same-origin caller, which is how it always read
  it('is not cross-site without Sec-Fetch-Site or Origin', () => {
    expect(isCrossSiteRequest({}, OWN_HOSTNAMES)).toBe(false)
    expect(isCrossSiteRequest({ host: '192.168.1.5:3080' }, OWN_HOSTNAMES)).toBe(false)
  })
})
