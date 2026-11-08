import { CatalogCloudService } from './catalog-cloud.service'
import { CatalogTokenRefresher } from './catalog-token-refresher'
import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchCatalogAPI: jest.fn(),
}))

import { fetchCatalogAPI } from '@cardinalapps/topology/dist/cjs'

const mockedFetchCatalogAPI = fetchCatalogAPI as jest.Mock
const realFetch = globalThis.fetch

function makeDb(options: Record<string, string> = {}) {
  return {
    getOption: jest.fn(async (name: string) => options[name]),
    saveOption: jest.fn(async () => ({})),
  }
}

function makeRefresher(tokens = ['access-1', 'access-2']) {
  let calls = 0
  return {
    getCurrentToken: jest.fn(async () => tokens[Math.min(calls++, tokens.length - 1)]),
    clear: jest.fn(),
  }
}

function response(status: number, body: unknown = null, headers: Record<string, string> = {}) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: new Headers(headers),
    json: async () => body,
    arrayBuffer: async () => new TextEncoder().encode('image-bytes').buffer,
  }
}

function build(options: Record<string, string> = {}) {
  const db = makeDb({ [OPTIONS.INSTANCE_ID.name]: 'instance-1', ...options })
  const refresher = makeRefresher()
  const service = new CatalogCloudService(db as unknown as DatabaseService, refresher as unknown as CatalogTokenRefresher)
  return { db, refresher, service }
}

afterEach(() => {
  jest.resetAllMocks()
  globalThis.fetch = realFetch
})

describe('CatalogCloudService', () => {
  it('asks for a listing as this server, with its instance id and personal keys', async () => {
    const { service } = build({ [OPTIONS.CATALOG_PROVIDER_KEYS.name]: JSON.stringify({ fanart: 'personal' }) })
    mockedFetchCatalogAPI.mockResolvedValue(response(200, { items: [] }))

    await service.getListing('movie', 'tmdb:603', { kinds: ['poster', 'backdrop'], season: undefined })

    expect(mockedFetchCatalogAPI).toHaveBeenCalledWith(
      '/metadata/v1/artwork/movie/tmdb%3A603?kinds=poster%2Cbackdrop',
      'GET',
      expect.anything(),
      expect.objectContaining({
        returnRawResponse: true,
        headers: expect.objectContaining({
          'Authorization': 'Bearer access-1',
          'Cardinal-Instance-Id': 'instance-1',
          'Cardinal-Provider-Keys': 'fanart=personal',
        }),
      }),
    )
  })

  it('retries once with a fresh token after a 401', async () => {
    const { service, refresher } = build()
    mockedFetchCatalogAPI
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200, { items: [] }))

    await expect(service.getListing('show', 'tvdb:1', { season: 2 })).resolves.toEqual({ items: [] })

    expect(refresher.clear).toHaveBeenCalledTimes(1)
    expect(mockedFetchCatalogAPI.mock.calls[0][0]).toBe('/metadata/v1/artwork/show/tvdb%3A1?season=2')
    expect(mockedFetchCatalogAPI.mock.calls[1][3].headers.Authorization).toBe('Bearer access-2')
  })

  it('reports a failed listing with its status', async () => {
    const { service } = build()
    mockedFetchCatalogAPI.mockResolvedValue(response(503))

    await expect(service.getListing('movie', 'tmdb:603')).rejects.toMatchObject({ status: 503 })
  })

  it('follows a signed redirect without sending the token there', async () => {
    const { service } = build()
    mockedFetchCatalogAPI.mockResolvedValue(response(302, null, { location: 'https://bucket.test/a.jpg?sig=1' }))
    const fetched: { url: string, init?: RequestInit }[] = []
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      fetched.push({ url, init })
      return response(200, null, { 'content-type': 'image/png' })
    }) as unknown as typeof fetch

    const image = await service.download('art_1', 'original')

    expect(mockedFetchCatalogAPI.mock.calls[0][3]).toMatchObject({ redirect: 'manual', returnRawResponse: true })
    expect(fetched).toHaveLength(1)
    expect(fetched[0].url).toBe('https://bucket.test/a.jpg?sig=1')
    expect(JSON.stringify(fetched[0].init ?? {})).not.toContain('access-1')
    expect(image).toEqual({ bytes: Buffer.from('image-bytes'), contentType: 'image/png' })
  })

  it('takes the bytes straight from the Catalog when it serves them itself', async () => {
    const { service } = build()
    mockedFetchCatalogAPI.mockResolvedValue(response(200, null, { 'content-type': 'image/jpeg' }))

    expect(await service.download('art_1', 'preview')).toEqual({ bytes: Buffer.from('image-bytes'), contentType: 'image/jpeg' })
    expect(mockedFetchCatalogAPI.mock.calls[0][0]).toBe('/metadata/v1/artwork/items/art_1/preview')
  })

  it('answers null for an item the Catalog does not have, and throws for other failures', async () => {
    const { service } = build()
    mockedFetchCatalogAPI.mockResolvedValueOnce(response(404))
    expect(await service.download('art_1', 'original')).toBeNull()

    mockedFetchCatalogAPI.mockResolvedValueOnce(response(502))
    await expect(service.download('art_1', 'original')).rejects.toMatchObject({ status: 502 })
  })

  it('refuses an item id that is not one', async () => {
    const { service } = build()
    await expect(service.download('../admin', 'original')).rejects.toThrow()
    expect(mockedFetchCatalogAPI).not.toHaveBeenCalled()
  })
})
