import { describe, expect, it } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { getMusicItem } from '../../src/tools/getMusicItem'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

function run(routes: Parameters<typeof stubFetch>[0], kind: Parameters<typeof getMusicItem>[1], id: string) {
  return getMusicItem(createMediaServerClient(CONFIG, stubFetch(routes)), kind, id)
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('getMusicItem', () => {
  it('fetches a track by id', async () => {
    const result = await run(
      { '/api/v1/music/track/track-1': { body: { musicTrackId: 'track-1', title: 'A Song' } } },
      'track',
      'track-1',
    )

    expect(result.isError).toBeFalsy()
    expect(payloadOf(result)).toMatchObject({ musicTrackId: 'track-1', title: 'A Song' })
  })

  it('fetches a release by id', async () => {
    const result = await run(
      { '/api/v1/music/release/release-1': { body: { musicReleaseId: 'release-1', title: 'An Album' } } },
      'release',
      'release-1',
    )

    expect(result.isError).toBeFalsy()
    expect(payloadOf(result)).toMatchObject({ musicReleaseId: 'release-1' })
  })

  it('fetches an artist by id', async () => {
    const result = await run(
      { '/api/v1/music/artist/artist-1': { body: { musicArtistId: 'artist-1', name: 'A Band' } } },
      'artist',
      'artist-1',
    )

    expect(result.isError).toBeFalsy()
    expect(payloadOf(result)).toMatchObject({ musicArtistId: 'artist-1' })
  })

  it('fetches a genre by id', async () => {
    const result = await run(
      { '/api/v1/music/genre/3': { body: { musicGenreId: 'genre-3', name: 'Jazz' } } },
      'genre',
      '3',
    )

    expect(result.isError).toBeFalsy()
    expect(payloadOf(result)).toMatchObject({ name: 'Jazz' })
  })

  it('returns a tool error when the item is not found', async () => {
    const result = await run(
      { '/api/v1/music/track/missing': { status: 404, body: { message: 'Not Found' } } },
      'track',
      'missing',
    )

    expect(result.isError).toBe(true)
  })
})
