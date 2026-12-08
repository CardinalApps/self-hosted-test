import { describe, expect, it, jest } from '@jest/globals'

import { createMediaServerClient } from '../../src/http/client'

const CONFIG = { baseUrl: 'http://localhost:3080', token: 'cardinal_pat_abc123' }

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('createMediaServerClient', () => {
  it('sends the token bare in the Authorization header', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, { state: 'normal' }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await client.get('/api/v1/health')

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://localhost:3080/api/v1/health')
    expect((init.headers as Record<string, string>).Authorization).toBe('cardinal_pat_abc123')
  })

  it('returns the parsed JSON body', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, { state: 'normal' }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await expect(client.get('/api/v1/health')).resolves.toEqual({ state: 'normal' })
  })

  it('maps a 401 to an unauthorized error', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(401, { code: 'pat_invalid' }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await expect(client.get('/api/v1/users/current')).rejects.toMatchObject({ kind: 'unauthorized' })
  })

  it('maps a 403 to a forbidden error', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(403, {}))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await expect(client.get('/api/v1/users/current')).rejects.toMatchObject({ kind: 'forbidden' })
  })

  it('maps a transport failure to an unreachable error', async () => {
    const fetchImpl = jest.fn(async () => { throw new Error('fetch failed') })
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await expect(client.get('/api/v1/health')).rejects.toMatchObject({ kind: 'unreachable' })
  })

  it('does not fail on a successful response with an empty body', async () => {
    const fetchImpl = jest.fn(async () => new Response(null, { status: 204 }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await expect(client.get('/api/v1/health')).resolves.toBeNull()
  })

  it('sends a POST body as JSON', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(201, { queueId: 'q-1' }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await expect(client.post('/api/v1/playback-queues', { type: 'static' }))
      .resolves.toEqual({ queueId: 'q-1' })

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://localhost:3080/api/v1/playback-queues')
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ type: 'static' }))
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    expect((init.headers as Record<string, string>).Authorization).toBe('cardinal_pat_abc123')
  })

  it('sends a PUT body as JSON', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(200, { ratingId: 'r-1' }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await client.put('/api/v1/ratings', { mediaType: 'music_track', mediaId: 't-1', rating: 1 })

    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('PUT')
    expect(JSON.parse(init.body as string)).toEqual({
      mediaType: 'music_track',
      mediaId: 't-1',
      rating: 1,
    })
  })

  it('sends a DELETE with no body and no content type', async () => {
    const fetchImpl = jest.fn(async () => new Response(null, { status: 200 }))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await expect(client.delete('/api/v1/ratings/music_track/t-1')).resolves.toBeNull()

    const [, init] = fetchImpl.mock.calls[0] as [string, RequestInit]
    expect(init.method).toBe('DELETE')
    expect(init.body).toBeUndefined()
    expect((init.headers as Record<string, string>)['Content-Type']).toBeUndefined()
  })

  it('maps a failed write to the same errors as a read', async () => {
    const fetchImpl = jest.fn(async () => jsonResponse(403, {}))
    const client = createMediaServerClient(CONFIG, fetchImpl as unknown as typeof fetch)

    await expect(client.put('/api/v1/ratings', {})).rejects.toMatchObject({ kind: 'forbidden' })
  })
})
