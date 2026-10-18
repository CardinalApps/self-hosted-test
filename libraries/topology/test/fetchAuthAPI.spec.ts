import {
  test,
  expect,
  describe,
  beforeEach,
} from '@jest/globals'

import { fetchAuthAPI } from '../src/auth/edge/fetchAuthAPI'

type CapturedRequest = { url: string, init: RequestInit }

let requests: CapturedRequest[] = []

function stubFetch() {
  requests = []
  globalThis.fetch = ((url: string, init: RequestInit) => {
    requests.push({ url, init })
    return Promise.resolve({ ok: true, json: () => Promise.resolve({}) })
  }) as unknown as typeof fetch
}

beforeEach(() => {
  stubFetch()
})

describe('fetchAuthAPI()', () => {
  test('resolves the endpoint against the server-facing IDP address by default', async () => {
    await fetchAuthAPI('/auth/refresh', 'POST', 'prod')

    expect(requests[0].url).toBe('https://auth-api.cardinalapps.cloud/auth/refresh')
  })

  /* A page fetches the IDP on the address that is same-site to it, or the browser withholds the
     refresh cookie; the caller knows which address that is, the topology only knows the server one. */
  test('resolves the endpoint against the base URL the caller names', async () => {
    await fetchAuthAPI('/auth/refresh', 'POST', 'prod', { baseUrl: 'https://auth-api.cardinalapps.cloud' })

    expect(requests[0].url).toBe('https://auth-api.cardinalapps.cloud/auth/refresh')
  })

  test('always sends the cookie jar, whichever address it dials', async () => {
    await fetchAuthAPI('/auth/refresh', 'POST', 'prod', { baseUrl: 'https://auth-api.cardinalapps.cloud' })

    expect(requests[0].init.credentials).toBe('include')
  })

  test('sends a form body exactly as given, with the form content type', async () => {
    await fetchAuthAPI('/oauth/authorization-requests', 'POST', 'prod', {
      formBody: 'scope=openid%20notes&scope=email',
    })

    expect(requests[0].init.body).toBe('scope=openid%20notes&scope=email')
    expect((requests[0].init.headers as Record<string, string>)['Content-Type']).toBe('application/x-www-form-urlencoded')
  })

  test('sends an empty form body rather than falling back to JSON', async () => {
    await fetchAuthAPI('/oauth/authorization-requests', 'POST', 'prod', { formBody: '', body: { a: 1 } })

    expect(requests[0].init.body).toBe('')
  })
})
