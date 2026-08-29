import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { removeRating } from '../../src/tools/removeRating'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

function textOf(result: { content: Array<{ type: string, text?: string }> }) {
  return result.content.map((part) => part.text ?? '').join('\n')
}

describe('removeRating', () => {
  it('deletes the rating and confirms which one', async () => {
    const fetchImpl = jest.fn(stubFetch({ '/api/v1/ratings/music_track/track-1': { body: null } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await removeRating(client, { mediaType: 'music_track', mediaId: 'track-1' })

    expect(result.isError).toBeFalsy()
    expect(JSON.parse(textOf(result))).toEqual({
      removed: true,
      mediaType: 'music_track',
      mediaId: 'track-1',
    })

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://localhost:3380/api/v1/ratings/music_track/track-1')
    expect(init.method).toBe('DELETE')
  })

  it('escapes a media id that needs it', async () => {
    const fetchImpl = jest.fn(stubFetch({}))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await removeRating(client, { mediaType: 'music_track', mediaId: 'a/b c' })

    const [url] = fetchImpl.mock.calls[0] as [string]
    expect(url).toBe('http://localhost:3380/api/v1/ratings/music_track/a%2Fb%20c')
  })

  it('rejects an empty media id without calling the server', async () => {
    const fetchImpl = jest.fn(stubFetch({}))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await removeRating(client, { mediaType: 'music_track', mediaId: '' })

    expect(result.isError).toBe(true)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reports an unrated item rather than claiming success', async () => {
    const client = createMediaServerClient(
      CONFIG,
      stubFetch({
        '/api/v1/ratings/music_track/track-1': {
          status: 404,
          body: { message: 'Rating not found.' },
        },
      }),
    )

    const result = await removeRating(client, { mediaType: 'music_track', mediaId: 'track-1' })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/not found/i)
  })
})
