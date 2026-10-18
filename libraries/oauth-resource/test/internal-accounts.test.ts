import { describe, expect, test } from '@jest/globals'

import { createInternalAccountsClient, InternalAccountsUnavailableError, type InternalAccountsClientOptions } from '../src'

const AUTH = 'https://auth-api.test.cardinal'

const ENTITLEMENTS = {
  notes: { entitled: true, historyQuotaBytes: 104857600 },
  calendar: { entitled: false, seats: 0 },
}

interface Recorded {
  url: string
  method: string
  headers: Record<string, string>
  body?: string
}

function fakeAuth(status: number, body?: unknown) {
  const calls: Recorded[] = []
  const fetchFn = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      method: init.method ?? 'GET',
      headers: init.headers as Record<string, string>,
      body: init.body as string | undefined,
    })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as unknown as typeof fetch
  return { calls, fetchFn }
}

function clientFor(fetchFn: typeof fetch, overrides: Partial<InternalAccountsClientOptions> = {}) {
  return createInternalAccountsClient({
    authBaseUrl: `${AUTH}/`,
    getAccessToken: async () => 'mi-token',
    fetch: fetchFn,
    ...overrides,
  })
}

describe('resolve', () => {
  test('posts the pairwise subject with the managed identity token and returns the account', async () => {
    const { calls, fetchFn } = fakeAuth(200, { userId: 'cloud-user-1', state: 'active', entitlements: ENTITLEMENTS })

    const result = await clientFor(fetchFn).resolve('cca_client', 'pairwise-subject-0000001')

    expect(result).toEqual({
      kind: 'found',
      account: { userId: 'cloud-user-1', state: 'active', entitlements: ENTITLEMENTS },
    })
    expect(calls[0].url).toBe(`${AUTH}/oauth/internal/accounts/resolve`)
    expect(calls[0].method).toBe('POST')
    expect(calls[0].headers.Authorization).toBe('Bearer mi-token')
    expect(JSON.parse(calls[0].body!)).toEqual({ clientId: 'cca_client', sub: 'pairwise-subject-0000001' })
  })

  test('reports a deleted account as gone', async () => {
    const { fetchFn } = fakeAuth(410, { state: 'deleted' })

    expect(await clientFor(fetchFn).resolve('c', 's')).toEqual({ kind: 'gone' })
  })

  test('reports a subject the client never issued as unknown', async () => {
    const { fetchFn } = fakeAuth(404)

    expect(await clientFor(fetchFn).resolve('c', 's')).toEqual({ kind: 'unknown_subject' })
  })

  test.each([
    ['a 500', 500, { error: 'boom' }],
    ['a 401', 401, undefined],
    ['a 503', 503, undefined],
    ['a body without entitlements', 200, { userId: 'u', state: 'active' }],
    ['a body with an unknown state', 200, { userId: 'u', state: 'frozen', entitlements: ENTITLEMENTS }],
    ['an entitlement without entitled', 200, { userId: 'u', state: 'active', entitlements: { notes: { historyQuotaBytes: 1 } } }],
    ['a notes entitlement without a quota', 200, { userId: 'u', state: 'active', entitlements: { notes: { entitled: true } } }],
  ])('treats %s as unavailable, never as an answer', async (_name, status, body) => {
    const { fetchFn } = fakeAuth(status, body)

    await expect(clientFor(fetchFn).resolve('c', 's')).rejects.toBeInstanceOf(InternalAccountsUnavailableError)
  })

  test('treats a network failure as unavailable', async () => {
    const fetchFn = (async () => {
      throw new TypeError('fetch failed')
    }) as unknown as typeof fetch

    await expect(clientFor(fetchFn).resolve('c', 's')).rejects.toBeInstanceOf(InternalAccountsUnavailableError)
  })

  test('treats a failure to get a managed identity token as unavailable', async () => {
    const { calls, fetchFn } = fakeAuth(200)
    const client = clientFor(fetchFn, {
      getAccessToken: async () => {
        throw new Error('IMDS unreachable')
      },
    })

    await expect(client.resolve('c', 's')).rejects.toBeInstanceOf(InternalAccountsUnavailableError)
    expect(calls).toHaveLength(0)
  })

  test('sends no Authorization header when the token is empty, for a local auth server', async () => {
    const { calls, fetchFn } = fakeAuth(404)

    await clientFor(fetchFn, { getAccessToken: async () => '' }).resolve('c', 's')

    expect(calls[0].headers.Authorization).toBeUndefined()
  })
})

describe('status', () => {
  test('gets one account by its cloud ID', async () => {
    const { calls, fetchFn } = fakeAuth(200, { state: 'suspended', entitlements: ENTITLEMENTS })

    const result = await clientFor(fetchFn).status('cloud user/1')

    expect(result).toEqual({ kind: 'found', account: { state: 'suspended', entitlements: ENTITLEMENTS } })
    expect(calls[0].url).toBe(`${AUTH}/oauth/internal/accounts/cloud%20user%2F1/status`)
    expect(calls[0].method).toBe('GET')
  })

  test('reports a deleted account as gone', async () => {
    const { fetchFn } = fakeAuth(410, { state: 'deleted' })

    expect(await clientFor(fetchFn).status('u')).toEqual({ kind: 'gone' })
  })

  test('reports an ID no account ever had as unknown, so nothing is purged for it', async () => {
    const { fetchFn } = fakeAuth(404)

    expect(await clientFor(fetchFn).status('u')).toEqual({ kind: 'unknown_account' })
  })
})
