import { describe, it, expect, beforeEach, vi } from 'vitest'

import { setMediaServerHost } from '../../../env.cloud'
import { CLOUD_USER_JWT_LOCALSTORAGE_KEY } from '../auth/jwt'

import { withRelayCredential } from './resourceUrl'

// The Cardinal-hosted build swaps env.ts for env.cloud.ts through a bundler alias; this is that alias.
vi.mock('../../../env', () => import('../../../env.cloud'))

const CLOUD_JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.cloud'
const STREAM = 'https://relay.cardinalapps.host/relay/abc/api/v1/music/stream/42?transcode&bitrate=320&token=media'

describe('withRelayCredential', () => {
  beforeEach(() => {
    localStorage.clear()
    localStorage.setItem(CLOUD_USER_JWT_LOCALSTORAGE_KEY, CLOUD_JWT)
    setMediaServerHost(null)
  })

  it('appends the cloud token when the connection is relayed', () => {
    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')

    expect(withRelayCredential(STREAM)).toBe(`${STREAM}&cardinaltolkien=${CLOUD_JWT}`)
  })

  it('starts the query itself when the URL has none', () => {
    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')

    expect(withRelayCredential('https://relay.cardinalapps.host/relay/abc/api/v1/music/stream/42'))
      .toBe(`https://relay.cardinalapps.host/relay/abc/api/v1/music/stream/42?cardinaltolkien=${CLOUD_JWT}`)
  })

  it('leaves a direct connection\'s URL alone', () => {
    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')

    expect(withRelayCredential(STREAM)).toBe(STREAM)
  })

  it('leaves the URL alone before any connection is made', () => {
    expect(withRelayCredential(STREAM)).toBe(STREAM)
  })

  it('has nothing to append without a cloud token', () => {
    localStorage.removeItem(CLOUD_USER_JWT_LOCALSTORAGE_KEY)
    setMediaServerHost('https://relay.cardinalapps.host/relay/abc', 'relay')

    expect(withRelayCredential(STREAM)).toBe(STREAM)
  })
})
