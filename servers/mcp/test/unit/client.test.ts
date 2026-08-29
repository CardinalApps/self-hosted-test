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
})
