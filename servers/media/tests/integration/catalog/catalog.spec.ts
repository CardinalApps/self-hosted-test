import * as request from 'supertest'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
  fetchCatalogAPI: jest.fn(),
}))

import { fetchAuthAPI, fetchCatalogAPI } from '@cardinalapps/topology/dist/cjs'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { OPTIONS } from '../../../src/utils/options'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock
const mockedFetchCatalogAPI = fetchCatalogAPI as jest.Mock

// Unsigned but decodable, which is all the cloud-header middleware reads
function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp })}.fakesig`
}

const CLOUD_JWT = makeJwt(1000 * 60 * 60)
const PERSONAL_KEY = 'personalkey0123456789'

const PROVIDERS = [{
  id: 'fanart',
  name: 'fanart.tv',
  url: 'https://fanart.tv',
  logoUrl: null,
  attribution: 'Artwork from fanart.tv.',
  contributeUrl: 'https://fanart.tv',
  personalKeyUrl: 'https://fanart.tv/get-an-api-key/',
  kinds: ['poster'],
}]

let testApp: TestApp
let authToken: string
let databaseService: DatabaseService

const api = () => request(testApp.app.getHttpServer())
const asAdmin = (call: request.Test) => call.set('Authorization', `Bearer ${authToken}`)

function armCloud(mintStatus = 201) {
  mockedFetchAuthAPI.mockImplementation(async (endpoint: string) => {
    if (endpoint === '/user/server-tokens') {
      return mintStatus === 201
        ? { status: 201, json: async () => ({ serverToken: 'catalog-server-token' }) }
        : { status: mintStatus, json: async () => ({ message: 'Refused', code: 'refused' }) }
    }
    if (endpoint.startsWith('/user/server-tokens/')) {
      return { status: 204, json: async () => ({}) }
    }
    return { status: 404, json: async () => ({}) }
  })
  mockedFetchCatalogAPI.mockImplementation(async (endpoint: string) => (endpoint === '/metadata/v1/providers'
    ? { status: 200, json: async () => PROVIDERS }
    : { status: 404, json: async () => null }))
}

beforeAll(async () => {
  testApp = await createTestApp()

  await api().post('/api/v1/setup').send({ serverName: 'Catalog Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const guestAccount = await testApp.moduleRef.get(UserService).getGuestAccount()
  const loginRes = await api().post('/api/v1/auth/login').set('cardinal-app', 'admin').send({ userId: guestAccount.userId }).expect(201)
  authToken = loginRes.body.JWT

  databaseService = testApp.moduleRef.get(DatabaseService)
  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, 'itest-instance-catalog')
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-catalog')
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

beforeEach(async () => {
  armCloud()
  await databaseService.saveOption(OPTIONS.CATALOG_SERVER_TOKEN.name, '')
  await databaseService.saveOption(OPTIONS.CATALOG_ENABLED.name, 'false')
  await databaseService.saveOption(OPTIONS.CATALOG_PROVIDER_KEYS.name, '')
})

afterEach(() => {
  mockedFetchAuthAPI.mockReset()
  mockedFetchCatalogAPI.mockReset()
})

describe('online artwork', () => {
  it('starts off, with the providers\' credits already visible', async () => {
    const res = await asAdmin(api().get('/api/v1/catalog/status')).expect(200)

    expect(res.body).toMatchObject({ enabled: false, connected: false, reachable: true })
    expect(res.body.providers).toEqual([expect.objectContaining({ id: 'fanart', personalKey: { set: false, last4: null } })])
  })

  it('needs the cloud account token to turn on', async () => {
    await asAdmin(api().post('/api/v1/catalog/enable')).send({}).expect(400)
    expect(mockedFetchAuthAPI).not.toHaveBeenCalled()
  })

  it('turns on with a catalog-purpose credential, and off again', async () => {
    const on = await asAdmin(api().post('/api/v1/catalog/enable')).set('CardinalTolkien', CLOUD_JWT).send({}).expect(201)

    expect(on.body).toMatchObject({ enabled: true, connected: true })
    expect(mockedFetchAuthAPI).toHaveBeenCalledWith('/user/server-tokens', 'POST', expect.anything(), expect.objectContaining({
      body: { instanceId: 'itest-instance-catalog', purpose: 'catalog' },
    }))
    expect(await databaseService.getOption(OPTIONS.CATALOG_SERVER_TOKEN.name)).toBe('catalog-server-token')

    const off = await asAdmin(api().post('/api/v1/catalog/disable')).set('CardinalTolkien', CLOUD_JWT).send({}).expect(201)

    expect(off.body).toMatchObject({ enabled: false, connected: false, warnings: [] })
    expect(mockedFetchAuthAPI).toHaveBeenCalledWith('/user/server-tokens/itest-instance-catalog?purpose=catalog', 'DELETE', expect.anything(), expect.anything())
  })

  it('passes a cloud refusal through as a 403', async () => {
    armCloud(403)
    const res = await asAdmin(api().post('/api/v1/catalog/enable')).set('CardinalTolkien', CLOUD_JWT).send({}).expect(403)
    expect(res.body.code).toBe('refused')
  })

  it('stores a personal key it never gives back', async () => {
    const set = await asAdmin(api().put('/api/v1/catalog/providers/fanart/key')).send({ key: PERSONAL_KEY }).expect(200)

    expect(set.body.providers[0].personalKey).toEqual({ set: true, last4: '6789' })
    expect(JSON.stringify(set.body)).not.toContain(PERSONAL_KEY)

    await asAdmin(api().put('/api/v1/catalog/providers/fanart/key')).send({ key: 'not a key' }).expect(400)

    const removed = await asAdmin(api().delete('/api/v1/catalog/providers/fanart/key')).expect(200)
    expect(removed.body.providers[0].personalKey).toEqual({ set: false, last4: null })
  })

  it('is closed to anyone without a token', async () => {
    await api().get('/api/v1/catalog/status').expect(401)
    await api().put('/api/v1/catalog/providers/fanart/key').send({ key: PERSONAL_KEY }).expect(401)
  })
})
