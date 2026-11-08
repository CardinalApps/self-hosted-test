import { CatalogCloudService } from './catalog-cloud.service'
import { CatalogService } from './catalog.service'
import { CatalogTokenRefresher } from './catalog-token-refresher'
import { DatabaseService } from '../database/database.service'
import { OPTIONS } from '../../utils/options'

function makeDb(initial: Record<string, string> = {}) {
  const options: Record<string, string> = { ...initial }
  return {
    options,
    getOption: jest.fn(async (name: string) => options[name]),
    saveOption: jest.fn(async (name: string, value: string) => {
      options[name] = value
      return {}
    }),
  }
}

function response(status: number, body: unknown = null) {
  return { status, json: async () => body }
}

function build(initial: Record<string, string> = {}) {
  const db = makeDb(initial)
  const cloud = {
    mintServerToken: jest.fn(async () => response(201, { serverToken: 'server-token' })),
    revokeServerToken: jest.fn(async () => response(204)),
    getProviders: jest.fn(async () => [{
      id: 'fanart', name: 'fanart.tv', url: 'https://fanart.tv', logoUrl: null, attribution: 'Artwork from fanart.tv.',
      contributeUrl: 'https://fanart.tv', personalKeyUrl: 'https://fanart.tv/get-an-api-key/', kinds: ['poster'],
    }]),
  }
  const refresher = { clear: jest.fn() }
  const service = new CatalogService(
    db as unknown as DatabaseService,
    cloud as unknown as CatalogCloudService,
    refresher as unknown as CatalogTokenRefresher,
  )
  return { db, cloud, refresher, service }
}

describe('CatalogService', () => {
  it('turns online artwork on by minting a catalog credential with the admin\'s cloud token', async () => {
    const { db, cloud, service } = build()

    await service.enable('admin-cloud-jwt')

    expect(cloud.mintServerToken).toHaveBeenCalledWith('admin-cloud-jwt')
    expect(db.options[OPTIONS.CATALOG_SERVER_TOKEN.name]).toBe('server-token')
    expect(db.options[OPTIONS.CATALOG_ENABLED.name]).toBe('true')
    expect(await service.isConnected()).toBe(true)
  })

  it('leaves everything off when the cloud refuses the credential', async () => {
    const { db, cloud, service } = build()
    cloud.mintServerToken.mockResolvedValue(response(403, { message: 'Instance not claimed', code: 'forbidden' }))

    await expect(service.enable('admin-cloud-jwt')).rejects.toMatchObject({ status: 403, message: 'Instance not claimed' })
    expect(db.options[OPTIONS.CATALOG_ENABLED.name]).toBeUndefined()
    expect(await service.isConnected()).toBe(false)
  })

  it('turns off locally even when the cloud cannot be told', async () => {
    const { db, cloud, service } = build({ [OPTIONS.CATALOG_SERVER_TOKEN.name]: 'server-token', [OPTIONS.CATALOG_ENABLED.name]: 'true' })
    cloud.revokeServerToken.mockRejectedValue(new Error('offline'))

    const { warnings } = await service.disable('admin-cloud-jwt')

    expect(warnings).toHaveLength(1)
    expect(db.options[OPTIONS.CATALOG_SERVER_TOKEN.name]).toBe('')
    expect(db.options[OPTIONS.CATALOG_ENABLED.name]).toBe('false')
  })

  it('stores personal keys and reports only that one is set', async () => {
    const { service } = build()

    await service.setProviderKey('fanart', '  0123456789abcdef  ')
    const status = await service.getStatus()

    expect(await service.getProviderKeys()).toEqual({ fanart: '0123456789abcdef' })
    expect(status.providers).toEqual([expect.objectContaining({ id: 'fanart', personalKey: { set: true, last4: 'cdef' } })])
    expect(JSON.stringify(status)).not.toContain('0123456789abcdef')

    await service.setProviderKey('fanart', null)
    expect(await service.getProviderKeys()).toEqual({})
  })

  it('refuses a key that could not be one', async () => {
    const { service } = build()
    await expect(service.setProviderKey('fanart', 'has spaces in it')).rejects.toThrow()
    await expect(service.setProviderKey('fanart', 'x'.repeat(200))).rejects.toThrow()
    await expect(service.setProviderKey('../etc', 'abc123')).rejects.toThrow()
  })

  it('still reports its own state when the Catalog cannot be reached', async () => {
    const { cloud, service } = build({ [OPTIONS.CATALOG_ENABLED.name]: 'true', [OPTIONS.CATALOG_PROVIDER_KEYS.name]: JSON.stringify({ fanart: 'abcd1234' }) })
    cloud.getProviders.mockRejectedValue(new Error('offline'))

    const status = await service.getStatus()

    expect(status).toMatchObject({ enabled: true, connected: false, reachable: false })
    expect(status.providers).toEqual([expect.objectContaining({ id: 'fanart', personalKey: { set: true, last4: '1234' } })])
  })
})
