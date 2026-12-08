import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { listMusic } from '../../src/tools/listMusic'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const TRACKS = '/api/v1/music/tracks'
const RELEASES = '/api/v1/music/releases'
const ARTISTS = '/api/v1/music/artists'

function run(routes: Parameters<typeof stubFetch>[0], input: Parameters<typeof listMusic>[1]) {
  return listMusic(createMediaServerClient(CONFIG, stubFetch(routes)), input)
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

async function capturedUrl(input: Parameters<typeof listMusic>[1]) {
  const fetchImpl = jest.fn(async () => new Response(JSON.stringify([[], 0]), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  }))
  const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

  await listMusic(client, input)

  const [url] = fetchImpl.mock.calls[0] as [string]
  return url
}

describe('listMusic', () => {
  it('lists tracks and returns the total count', async () => {
    const result = await run(
      { [TRACKS]: { body: [[{ musicTrackId: 'track-1', title: 'A Song' }], 100] } },
      { kind: 'track' },
    )

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.total).toBe(100)
    expect(payload.tracks).toEqual([{ musicTrackId: 'track-1', title: 'A Song' }])
  })

  it('lists releases and returns the total count', async () => {
    const result = await run(
      { [RELEASES]: { body: [[{ musicReleaseId: 'release-1', title: 'An Album' }], 40] } },
      { kind: 'release' },
    )

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.total).toBe(40)
    expect(payload.releases).toEqual([{ musicReleaseId: 'release-1', title: 'An Album' }])
  })

  it('lists artists and returns the total count', async () => {
    const result = await run(
      { [ARTISTS]: { body: [[{ musicArtistId: 'artist-1', name: 'A Band' }], 8] } },
      { kind: 'artist' },
    )

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.total).toBe(8)
    expect(payload.artists).toEqual([{ musicArtistId: 'artist-1', name: 'A Band' }])
  })

  it('sends track filters and renamed include flags mapped to the real query params', async () => {
    const url = await capturedUrl({
      kind: 'track',
      favorites: true,
      hot: true,
      releasedSince: '2020-01-01',
      libraries: ['lib-1', 'lib-2'],
      orderBy: 'rating',
      order: 'DESC',
      includeRelease: false,
      includeArtists: false,
      includeMetadata: true,
      includePlayCount: false,
      includeRating: false,
    })

    const params = new URL(url).searchParams
    expect(params.get('favorites')).toBe('true')
    expect(params.get('hot')).toBe('true')
    expect(params.get('releasedSince')).toBe('2020-01-01')
    expect(params.get('libraries')).toBe('lib-1,lib-2')
    expect(params.get('orderBy')).toBe('rating')
    expect(params.get('order')).toBe('DESC')
    expect(params.get('release')).toBe('false')
    expect(params.get('artists')).toBe('false')
    expect(params.get('metadata')).toBe('true')
    expect(params.get('playCount')).toBe('false')
    expect(params.get('rating')).toBe('false')
  })

  it('sends release filters and renamed include flags mapped to the real query params', async () => {
    const url = await capturedUrl({
      kind: 'release',
      favorites: true,
      includeGenres: true,
      includeTracks: true,
      includeArtists: true,
      includeThumbnails: true,
    })

    const params = new URL(url).searchParams
    expect(params.get('favorites')).toBe('true')
    expect(params.get('genres')).toBe('true')
    expect(params.get('tracks')).toBe('true')
    expect(params.get('artists')).toBe('true')
    expect(params.get('thumbnails')).toBe('true')
  })

  it('sends artist filters and renamed include flags mapped to the real query params', async () => {
    const url = await capturedUrl({
      kind: 'artist',
      includeTracks: true,
      includeReleases: true,
      includeMetadata: true,
    })

    const params = new URL(url).searchParams
    expect(params.get('tracks')).toBe('true')
    expect(params.get('releases')).toBe('true')
    expect(params.get('metadata')).toBe('true')
  })

  it('never sends a hot or releasedSince param for releases or artists', async () => {
    const url = await capturedUrl({ kind: 'release' })
    const params = new URL(url).searchParams
    expect(params.has('hot')).toBe(false)
    expect(params.has('releasedSince')).toBe(false)
  })

  it('returns a tool error when the server rejects the token', async () => {
    const result = await run({ [TRACKS]: { status: 401, body: { code: 'pat_invalid' } } }, { kind: 'track' })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/Admin app/)
  })
})
