import { describe, it, expect, beforeEach, vi } from 'vitest'

import { setMediaServerHost } from '../../../env.cloud'
import { CLOUD_USER_JWT_LOCALSTORAGE_KEY } from '../auth/jwt'

import { artworkPreviewUrl, artworkVersion, movieArtworkUrl, tvArtworkUrl, withRelayCredential } from './resourceUrl'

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

describe('artwork URLs', () => {
  beforeEach(() => {
    localStorage.clear()
    setMediaServerHost('https://abc.connect.cardinalapps.host', 'direct')
  })

  const query = (url: string) => new URL(url).searchParams

  it('keeps asking by size name the way it always did', () => {
    const params = query(movieArtworkUrl('m1', 'poster', 'medium_nocrop'))
    expect(params.get('kind')).toBe('poster')
    expect(params.get('size')).toBe('medium_nocrop')
  })

  it('asks by the width or height the image is drawn at, rounded to whole pixels', () => {
    const byWidth = query(movieArtworkUrl('m1', 'poster', { w: 299.5 }))
    expect(byWidth.get('w')).toBe('300')
    expect(byWidth.has('size')).toBe(false)

    expect(query(tvArtworkUrl('show', 's1', 'logo', { h: 80 })).get('h')).toBe('80')
  })

  it('carries the kind\'s version when there is one', () => {
    const artwork = [
      { kind: 'poster', size: 'medium_nocrop', artworkId: 'medium-id' },
      { kind: 'poster', size: 'small_nocrop', artworkId: 'small-id' },
    ]
    expect(artworkVersion(artwork, 'poster')).toBe('small-id')
    expect(artworkVersion(artwork, 'backdrop')).toBeNull()
    expect(query(movieArtworkUrl('m1', 'poster', { size: 'large_nocrop', version: 'small-id' })).get('v')).toBe('small-id')
    expect(query(movieArtworkUrl('m1', 'poster', { size: 'large_nocrop', version: null })).has('v')).toBe(false)
  })

  it('loads an option preview from the path the server gives', () => {
    expect(artworkPreviewUrl('/api/v1/cinema/artwork/previews/art_1'))
      .toMatch(/^https:\/\/abc\.connect\.cardinalapps\.host\/api\/v1\/cinema\/artwork\/previews\/art_1/)
  })
})
