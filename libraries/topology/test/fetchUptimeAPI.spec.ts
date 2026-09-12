import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
} from '@jest/globals'

import { registerBearerTokenProvider, resetBearerTokenProvider } from '../src/bearerToken'
import { fetchUptimeAPI } from '../src/uptime/edge/fetchUptimeAPI'

type CapturedRequest = { url: string, init: RequestInit }

let requests: CapturedRequest[] = []

function stubFetch(response: Partial<Response> = {}) {
  requests = []
  globalThis.fetch = ((url: string, init: RequestInit) => {
    requests.push({ url, init })
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}), ...response })
  }) as unknown as typeof fetch
}

const headersOf = (index = 0) => requests[index].init.headers as Record<string, string>

beforeEach(() => {
  stubFetch()
})

afterEach(() => {
  resetBearerTokenProvider()
})

describe('fetchUptimeAPI()', () => {
  test('resolves the endpoint against the dev intake server', async () => {
    await fetchUptimeAPI('/uptime/health', 'GET', 'dev')

    expect(requests[0].url).toBe('http://localhost:4024/uptime/health')
  })

  test('resolves the endpoint against the prod intake server', async () => {
    await fetchUptimeAPI('/uptime/health', 'GET', 'prod')

    expect(requests[0].url).toBe('https://intake-api.cardinalapps.cloud/uptime/health')
  })

  test('attaches the bearer header when the caller asks for the access token', async () => {
    registerBearerTokenProvider(async () => 'employee-token')

    await fetchUptimeAPI('/uptime/instances', 'GET', 'dev', { accessToken: true })

    expect(headersOf().Authorization).toBe('Bearer employee-token')
  })

  test('sends no bearer header when the caller did not ask for the access token', async () => {
    registerBearerTokenProvider(async () => 'employee-token')

    await fetchUptimeAPI('/uptime/health', 'GET', 'dev')

    expect(headersOf().Authorization).toBeUndefined()
  })

  test('sends a JSON body on a write', async () => {
    await fetchUptimeAPI('/uptime/ping', 'POST', 'dev', { body: { instanceId: 'instance-1' } })

    expect(requests[0].init.method).toBe('POST')
    expect(headersOf()['Content-Type']).toBe('application/json')
    expect(requests[0].init.body).toBe(JSON.stringify({ instanceId: 'instance-1' }))
  })

  test('hands back the untouched response when the caller asks for the raw one', async () => {
    const raw = {
      ok: false,
      status: 403,
      json: () => Promise.resolve({ code: 'not_entitled' }),
    }
    stubFetch(raw as unknown as Partial<Response>)

    const response = await fetchUptimeAPI<Response>('/uptime/ping', 'POST', 'dev', {
      body: { instanceId: 'instance-1' },
      returnRawResponse: true,
    })

    expect(response.status).toBe(403)
    await expect(response.json()).resolves.toEqual({ code: 'not_entitled' })
  })

  test('rejects with the parsed error body when the server refuses the request', async () => {
    stubFetch({
      ok: false,
      statusText: 'Forbidden',
      headers: { get: () => null },
      text: () => Promise.resolve(JSON.stringify({ code: 'not_entitled' })),
    } as unknown as Partial<Response>)

    await expect(fetchUptimeAPI('/uptime/ping', 'POST', 'dev', { body: { instanceId: 'instance-1' } })).rejects.toEqual({
      message: { code: 'not_entitled' },
      retryAfterSeconds: undefined,
    })
  })

  test('carries the rate limit hint on a refusal that has one', async () => {
    stubFetch({
      ok: false,
      statusText: 'Too Many Requests',
      headers: { get: () => '30' },
      text: () => Promise.resolve(JSON.stringify({ message: 'Slow down.' })),
    } as unknown as Partial<Response>)

    await expect(fetchUptimeAPI('/uptime/ping', 'POST', 'dev', { body: { instanceId: 'instance-1' } })).rejects.toEqual({
      message: { message: 'Slow down.' },
      retryAfterSeconds: 30,
    })
  })
})
