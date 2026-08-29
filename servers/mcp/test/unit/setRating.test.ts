import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { setRating } from '../../src/tools/setRating'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const RATINGS = '/api/v1/ratings'

const SAVED = {
  ratingId: 'rating-1',
  rating: 0.75,
  mediaType: 'music_track',
  mediaId: 'track-1',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
}

function textOf(result: { content: Array<{ type: string, text?: string }> }) {
  return result.content.map((part) => part.text ?? '').join('\n')
}

describe('setRating', () => {
  it('puts the rating and reports what was stored', async () => {
    const fetchImpl = jest.fn(stubFetch({ [RATINGS]: { body: SAVED } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await setRating(client, {
      mediaType: 'music_track',
      mediaId: 'track-1',
      rating: 0.75,
    })

    expect(result.isError).toBeFalsy()
    expect(JSON.parse(textOf(result))).toMatchObject({
      ratingId: 'rating-1',
      mediaType: 'music_track',
      mediaId: 'track-1',
      rating: 0.75,
      favorite: false,
    })

    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual({
      mediaType: 'music_track',
      mediaId: 'track-1',
      rating: 0.75,
    })
  })

  it('marks a rating of exactly 1 as a favorite', async () => {
    const client = createMediaServerClient(
      CONFIG,
      stubFetch({ [RATINGS]: { body: { ...SAVED, rating: 1 } } }),
    )

    const result = await setRating(client, { mediaType: 'music_track', mediaId: 'track-1', rating: 1 })

    expect(JSON.parse(textOf(result)).favorite).toBe(true)
  })

  it.each([1.5, 5, -0.1, Number.NaN])('rejects %p without calling the server', async (rating) => {
    const fetchImpl = jest.fn(stubFetch({ [RATINGS]: { body: SAVED } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await setRating(client, { mediaType: 'music_track', mediaId: 'track-1', rating })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/between 0 and 1/)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('names the 0-to-1 scale when a star count is passed', async () => {
    const client = createMediaServerClient(CONFIG, stubFetch({}))

    const result = await setRating(client, { mediaType: 'music_track', mediaId: 'track-1', rating: 4 })

    expect(textOf(result)).toMatch(/4/)
    expect(textOf(result)).toMatch(/star/i)
  })

  it('accepts the boundary values', async () => {
    const client = createMediaServerClient(
      CONFIG,
      stubFetch({ [RATINGS]: { body: { ...SAVED, rating: 0 } } }),
    )

    const result = await setRating(client, { mediaType: 'music_track', mediaId: 'track-1', rating: 0 })

    expect(result.isError).toBeFalsy()
    expect(JSON.parse(textOf(result))).toMatchObject({ rating: 0, favorite: false })
  })

  it('rejects an empty media id without calling the server', async () => {
    const fetchImpl = jest.fn(stubFetch({ [RATINGS]: { body: SAVED } }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    const result = await setRating(client, { mediaType: 'music_track', mediaId: '  ', rating: 1 })

    expect(result.isError).toBe(true)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('returns the reissue guidance when the token is rejected', async () => {
    const client = createMediaServerClient(
      CONFIG,
      stubFetch({ [RATINGS]: { status: 401, body: { code: 'pat_invalid' } } }),
    )

    const result = await setRating(client, { mediaType: 'music_track', mediaId: 'track-1', rating: 1 })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/Admin app/)
  })

  it('explains a missing capability on a 403', async () => {
    const client = createMediaServerClient(CONFIG, stubFetch({ [RATINGS]: { status: 403, body: {} } }))

    const result = await setRating(client, { mediaType: 'music_track', mediaId: 'track-1', rating: 1 })

    expect(result.isError).toBe(true)
    expect(textOf(result)).toMatch(/capabilit/i)
  })
})
