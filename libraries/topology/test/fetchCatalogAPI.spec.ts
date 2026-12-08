import {
  test,
  expect,
  describe,
  beforeEach,
  afterEach,
} from '@jest/globals'

import { registerBearerTokenProvider, resetBearerTokenProvider } from '../src/bearerToken'
import { CloudService, getCloudServiceURL } from '../src/cloudEdge'
import { fetchCatalogAPI } from '../src/catalog/edge/fetchCatalogAPI'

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

describe('the Catalog in the topology', () => {
  test('resolves to its own hostname in prod and the old Popularity port in dev', () => {
    expect(getCloudServiceURL('prod', CloudService.CATALOG)).toBe('https://catalog-api.cardinalapps.cloud')
    expect(getCloudServiceURL('dev', CloudService.CATALOG)).toBe('http://localhost:4042')
  })
})

describe('fetchCatalogAPI()', () => {
  test('resolves the endpoint against the Catalog server', async () => {
    await fetchCatalogAPI('/metadata/v1/providers', 'GET', 'prod')

    expect(requests[0].url).toBe('https://catalog-api.cardinalapps.cloud/metadata/v1/providers')
  })

  test('sends the caller\'s own Authorization header, for a token minted from a server token', async () => {
    await fetchCatalogAPI('/metadata/v1/providers', 'GET', 'dev', { headers: { Authorization: 'Bearer server-minted' } })

    expect(headersOf().Authorization).toBe('Bearer server-minted')
  })

  test('attaches the registered bearer token only when asked', async () => {
    registerBearerTokenProvider(async () => 'employee-token')

    await fetchCatalogAPI('/metadata/v1/admin/overview', 'GET', 'dev', { accessToken: true })
    await fetchCatalogAPI('/metadata/v1/providers', 'GET', 'dev')

    expect(headersOf(0).Authorization).toBe('Bearer employee-token')
    expect(headersOf(1).Authorization).toBeUndefined()
  })

  test('sends a JSON body on writes', async () => {
    await fetchCatalogAPI('/metadata/v1/admin/titles/refresh', 'POST', 'dev', { body: { id: 'tmdb:603' } })

    expect(headersOf()['Content-Type']).toBe('application/json')
    expect(requests[0].init.body).toBe(JSON.stringify({ id: 'tmdb:603' }))
  })

  test('hands back the raw response for image bytes', async () => {
    const raw = { ok: true, status: 200, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) }
    stubFetch(raw as unknown as Partial<Response>)

    const res = await fetchCatalogAPI<Response>('/metadata/v1/artwork/items/art_1/preview', 'GET', 'dev', { returnRawResponse: true })

    expect(res.status).toBe(200)
  })

  test('passes a redirect mode through, and sets none by default', async () => {
    await fetchCatalogAPI('/metadata/v1/artwork/items/art_1/original', 'GET', 'dev', { returnRawResponse: true, redirect: 'manual' })
    await fetchCatalogAPI('/metadata/v1/providers', 'GET', 'dev')

    expect(requests[0].init.redirect).toBe('manual')
    expect(requests[1].init.redirect).toBeUndefined()
  })

  test('rejects with the parsed error body', async () => {
    stubFetch({ ok: false, statusText: 'Not Found', text: () => Promise.resolve('{"code":"not_found"}') })

    await expect(fetchCatalogAPI('/metadata/v1/artwork/movie/tmdb:1', 'GET', 'dev')).rejects.toEqual({ code: 'not_found' })
  })
})
