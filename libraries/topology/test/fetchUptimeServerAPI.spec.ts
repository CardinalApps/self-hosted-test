import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
} from '@jest/globals'

import { registerBearerTokenProvider, resetBearerTokenProvider } from '../src/bearerToken'
import { fetchUptimeServerAPI } from '../src/uptime-server/edge/fetchUptimeServerAPI'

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

describe('fetchUptimeServerAPI()', () => {
  test('resolves the endpoint against the dev uptime server', async () => {
    await fetchUptimeServerAPI('/v1/status', 'GET', 'dev')

    expect(requests[0].url).toBe('http://localhost:4055/v1/status')
  })

  test('resolves the endpoint against the prod uptime server', async () => {
    await fetchUptimeServerAPI('/v1/status', 'GET', 'production')

    expect(requests[0].url).toBe('https://uptime-api.cardinalapps.cloud/v1/status')
  })

  test('attaches the bearer header when the caller asks for the access token', async () => {
    registerBearerTokenProvider(async () => 'employee-token')

    await fetchUptimeServerAPI('/v1/internal/status', 'GET', 'dev', { accessToken: true })

    expect(headersOf().Authorization).toBe('Bearer employee-token')
  })

  test('sends no bearer header when the caller did not ask for the access token', async () => {
    registerBearerTokenProvider(async () => 'employee-token')

    await fetchUptimeServerAPI('/v1/status', 'GET', 'dev')

    expect(headersOf().Authorization).toBeUndefined()
  })

  test('resolves with the parsed body on success', async () => {
    stubFetch({ json: () => Promise.resolve({ overall: 'healthy' }) })

    await expect(fetchUptimeServerAPI('/v1/status', 'GET', 'dev')).resolves.toEqual({ overall: 'healthy' })
  })

  test('hands back the untouched response when the caller asks for the raw one', async () => {
    const raw = {
      ok: false,
      status: 403,
      json: () => Promise.resolve({ message: 'staff only' }),
    }
    stubFetch(raw as unknown as Partial<Response>)

    const response = await fetchUptimeServerAPI<Response>('/v1/internal/status', 'GET', 'dev', { returnRawResponse: true })

    expect(response.status).toBe(403)
  })
})
