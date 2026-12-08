import * as request from 'supertest'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
}))

import { fetchAuthAPI } from '@cardinalapps/topology/dist/cjs'

import { createTestApp, destroyTestApp, TestApp } from '../../../helpers/create-app'
import { ConnectSDKService, SERVICE_ACCESS_REQUIRED } from '../../../../src/modules/remote-access/connect/connect-sdk.service'
import { DatabaseService } from '../../../../src/modules/database/database.service'
import { OPTIONS } from '../../../../src/utils/options'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

const INSTANCE_ID = 'itest-instance-1'

// Builds an unsigned-but-decodable JWT with the given time until expiry
function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp })}.fakesig`
}

const CLOUD_JWT = makeJwt(1000 * 60 * 60)

let testApp: TestApp
let service: ConnectSDKService
let databaseService: DatabaseService

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Remote Access Test Server', theme: 'dark', sendAnonymousUsageData: false })

  service = testApp.moduleRef.get(ConnectSDKService)
  databaseService = testApp.moduleRef.get(DatabaseService)

  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, INSTANCE_ID)
  // Keeps the claim-retry middleware from firing at a cloud that is not there
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-1')
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

afterEach(() => {
  mockedFetchAuthAPI.mockReset()
})

/* The cloud keys server tokens by (user, instance, purpose) and refuses a request that does not say
   which one it means, so both calls have to name it or Remote Access never reaches the cloud. */
describe('Remote Access server tokens', () => {
  it('states the remote_access purpose when minting', async () => {
    mockedFetchAuthAPI.mockResolvedValue({
      status: 403,
      json: async () => ({ code: SERVICE_ACCESS_REQUIRED, message: 'Not yet' }),
    })

    await expect(service.enable(CLOUD_JWT)).rejects.toThrow()

    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      '/user/server-tokens',
      'POST',
      expect.anything(),
      expect.objectContaining({
        body: { instanceId: INSTANCE_ID, purpose: 'remote_access' },
      }),
    )
  })

  it('scopes the revocation to the remote_access purpose', async () => {
    mockedFetchAuthAPI.mockResolvedValue({ status: 204, json: async () => ({}) })

    await service.disable(CLOUD_JWT)

    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      `/user/server-tokens/${INSTANCE_ID}?purpose=remote_access`,
      'DELETE',
      expect.anything(),
      expect.anything(),
    )
  })
})
