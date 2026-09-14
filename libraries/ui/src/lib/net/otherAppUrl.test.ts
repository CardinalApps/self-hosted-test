import { describe, it, expect, afterEach, vi } from 'vitest'

import { CardinalApp } from '../env/cardinal'

import { getOtherAppUrl } from './otherAppUrl'

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('getOtherAppUrl', () => {
  /* The regression this test exists for: the other apps are served by the Media Server, which is
     not the origin of a page Cardinal hosts. */
  it('builds an absolute URL on the connected server', () => {
    const connection = { origin: 'https://media.example.com', relayed: false, kind: null }

    expect(getOtherAppUrl(CardinalApp.ADMIN, '/indexing', connection)).toBe('https://media.example.com/admin/indexing')
  })

  // The relay admits nothing without the cloud token, which a top-level navigation cannot carry
  it('has no URL to offer over a relayed connection', () => {
    const connection = { origin: 'https://api.cardinalapps.host/relay/abc', relayed: true, kind: 'relay' as const }

    expect(getOtherAppUrl(CardinalApp.ADMIN, '/indexing', connection)).toBe(null)
  })

  it('has no URL to offer before a connection is made', () => {
    expect(getOtherAppUrl(CardinalApp.ADMIN, '/indexing', { origin: null, relayed: false, kind: null })).toBe(null)
  })

  /* In dev the Media Server serves none of the apps: each is on its own HMR server, so the
     server's origin is the one place the pages are not. */
  it('points at the app own dev server in dev', () => {
    vi.stubEnv('NODE_ENV', 'development')
    const connection = { origin: 'http://localhost:3080', relayed: false, kind: null }

    expect(getOtherAppUrl(CardinalApp.PHOTOS, '/albums', connection)).toBe('http://localhost:3092/photos/albums')
    expect(getOtherAppUrl(CardinalApp.ADMIN, '/indexing', connection)).toBe('http://localhost:3090/admin/indexing')
  })

  // A dev server reached across the LAN must not hand out a link to the reader's own machine
  it('keeps the browser host in dev', () => {
    vi.stubEnv('NODE_ENV', 'development')
    window.history.replaceState({}, '', '/')
    const connection = { origin: 'http://192.168.2.50:3080', relayed: false, kind: null }

    expect(getOtherAppUrl(CardinalApp.CINEMA, '/movies', connection))
      .toBe(`http://${window.location.hostname}:3096/cinema/movies`)
  })
})
