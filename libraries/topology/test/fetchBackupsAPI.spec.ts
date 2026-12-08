import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
} from '@jest/globals'

import { registerBearerTokenProvider, resetBearerTokenProvider } from '../src/bearerToken'
import { fetchBackupsAPI } from '../src/backups/edge/fetchBackupsAPI'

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

describe('fetchBackupsAPI()', () => {
  test('resolves the endpoint against the dev control plane', async () => {
    await fetchBackupsAPI('/admin/stats', 'GET', 'dev')

    expect(requests[0].url).toBe('http://localhost:4046/admin/stats')
  })

  test('resolves the endpoint against the prod control plane', async () => {
    await fetchBackupsAPI('/admin/stats', 'GET', 'prod')

    expect(requests[0].url).toBe('https://backups-api.cardinalapps.cloud/admin/stats')
  })

  test('attaches the bearer header when the caller asks for the access token', async () => {
    registerBearerTokenProvider(async () => 'employee-token')

    await fetchBackupsAPI('/admin/accounts', 'GET', 'dev', { accessToken: true })

    expect(headersOf().Authorization).toBe('Bearer employee-token')
  })

  test('sends no bearer header when the caller did not ask for the access token', async () => {
    registerBearerTokenProvider(async () => 'employee-token')

    await fetchBackupsAPI('/admin/stats', 'GET', 'dev')

    expect(headersOf().Authorization).toBeUndefined()
  })

  test('sends a JSON body on a write', async () => {
    await fetchBackupsAPI('/admin/config', 'PUT', 'dev', { body: { retention: { keepMinDays: 90 } } })

    expect(requests[0].init.method).toBe('PUT')
    expect(headersOf()['Content-Type']).toBe('application/json')
    expect(requests[0].init.body).toBe(JSON.stringify({ retention: { keepMinDays: 90 } }))
  })

  test('rejects with the parsed error body when the server refuses the request', async () => {
    stubFetch({
      ok: false,
      statusText: 'Unprocessable Entity',
      text: () => Promise.resolve(JSON.stringify({ error: 'invalid_config', detail: 'gc.purgeGraceDays must be an integer of at least 1' })),
    } as unknown as Partial<Response>)

    await expect(fetchBackupsAPI('/admin/config', 'PUT', 'dev', { body: { gc: {} } })).rejects.toEqual({
      error: 'invalid_config',
      detail: 'gc.purgeGraceDays must be an integer of at least 1',
    })
  })
})
