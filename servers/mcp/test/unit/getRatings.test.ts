import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'
import { getRatings } from '../../src/tools/getRatings'
import { CONFIG, stubFetch } from '../helpers/stubFetch'

const RATINGS = '/api/v1/ratings'

function run(routes: Parameters<typeof stubFetch>[0], input: Parameters<typeof getRatings>[1] = {}) {
  return getRatings(createMediaServerClient(CONFIG, stubFetch(routes)), input)
}

function payloadOf(result: { content: Array<{ type: string, text?: string }> }) {
  return JSON.parse(result.content.map((part) => part.text ?? '').join('\n'))
}

describe('getRatings', () => {
  it('returns the ratings and total count, with rating as a 0-1 float', async () => {
    const result = await run({
      [RATINGS]: { body: [[{ ratingId: 'r-1', rating: 0.8, mediaType: 'music_track', mediaId: 'track-1' }], 12] },
    })

    expect(result.isError).toBeFalsy()

    const payload = payloadOf(result)
    expect(payload.total).toBe(12)
    expect(payload.ratings[0].rating).toBe(0.8)
  })

  it('sends the favorites and type filters in the query string', async () => {
    const fetchImpl = jest.fn(async () => new Response(JSON.stringify([[], 0]), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await getRatings(client, { favorites: true, type: 'music_track', sort: 'rating' })

    const [url] = fetchImpl.mock.calls[0] as [string]
    expect(url).toBe(`${CONFIG.baseUrl}${RATINGS}?favorites=true&type=music_track&sort=rating`)
  })

  it('returns a tool error when the server rejects the token', async () => {
    const result = await run({ [RATINGS]: { status: 401, body: { code: 'pat_invalid' } } })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toMatch(/Admin app/)
  })
})
