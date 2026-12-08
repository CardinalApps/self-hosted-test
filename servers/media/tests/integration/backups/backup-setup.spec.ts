import * as request from 'supertest'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
}))

import { fetchAuthAPI } from '@cardinalapps/topology/dist/cjs'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { parseRecoveryKit, unwrapRootKey } from '@cardinalapps/backups'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { BackupConfig } from '../../../src/modules/backup/entities/backup-config.entity'
import { OPTIONS } from '../../../src/utils/options'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

let testApp: TestApp
let authToken: string
let databaseService: DatabaseService
let backupConfigRepository: Repository<BackupConfig>
let fetchSpy: jest.SpyInstance

const CLOUD_JWT = makeJwt(1000 * 60 * 60)
const PASSPHRASE = 'correct horse battery staple'

// Builds an unsigned-but-decodable JWT with the given time until expiry
function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp })}.fakesig`
}

// Stands in for the cloud IDP: the mint answers with whatever the test arms, refreshes always work.
function armCloudIdp(mint: { status: number, body: unknown }): void {
  mockedFetchAuthAPI.mockImplementation(async (endpoint: string) => {
    if (endpoint === '/user/server-tokens') {
      return { status: mint.status, json: async () => mint.body }
    }
    if (endpoint === '/auth/server-refresh') {
      return { status: 200, json: async () => ({ JWT: makeJwt(1000 * 60 * 15) }) }
    }
    return { status: 404, json: async () => ({}) }
  })
}

type CloudCall = { url: string, method: string, body: Record<string, unknown> | null }

const cloudCalls: CloudCall[] = []

// Stands in for the backup service. The handler decides the answer; every call is recorded.
function armBackupService(handler: (call: CloudCall) => { status: number, body: unknown }): void {
  fetchSpy.mockImplementation(async (url: unknown, init: Record<string, unknown> = {}) => {
    const call: CloudCall = {
      url: String(url),
      method: String(init.method ?? 'GET'),
      body: init.body ? JSON.parse(String(init.body)) : null,
    }
    cloudCalls.push(call)

    const { status, body } = handler(call)

    return { status, json: async () => body } as unknown as Response
  })
}

function armHappyPath(backupId = 'cloud-backup-1'): void {
  armCloudIdp({ status: 201, body: { serverToken: makeJwt(1000 * 60 * 60 * 24 * 365) } })
  armBackupService(() => ({ status: 201, body: { backupId } }))
}

function setUp(payload: Record<string, unknown>, cloudJwt: string | null = CLOUD_JWT) {
  const call = request(testApp.app.getHttpServer())
    .post('/api/v1/backups')
    .set('Authorization', `Bearer ${authToken}`)

  if (cloudJwt) {
    call.set('CardinalTolkien', cloudJwt)
  }

  return call.send({ name: 'Nightly', scheduleEvery: 1, scheduleUnit: 'day', ...payload })
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Backups Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  databaseService = testApp.moduleRef.get(DatabaseService)
  backupConfigRepository = testApp.moduleRef.get(getRepositoryToken(BackupConfig))

  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, 'itest-instance-1')
  // Keeps the claim-retry middleware from firing at a cloud that is not there
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-1')
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

beforeEach(async () => {
  cloudCalls.length = 0
  fetchSpy = jest.spyOn(global, 'fetch' as never) as unknown as jest.SpyInstance
  await backupConfigRepository.clear()
  await databaseService.saveOption(OPTIONS.BACKUP_SERVER_TOKEN.name, '')
  await databaseService.saveOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name, '')
})

afterEach(() => {
  fetchSpy.mockRestore()
  mockedFetchAuthAPI.mockReset()
})

describe('POST /api/v1/backups', () => {
  it('stores the minted credential and the registered backup id', async () => {
    armHappyPath()

    const res = await setUp({}).expect(201)

    expect(res.body.config.cloudBackupId).toBe('cloud-backup-1')
    expect(res.body.config.backupConfigId).toBeTruthy()
    expect(await databaseService.getOption(OPTIONS.BACKUP_SERVER_TOKEN.name)).toBeTruthy()
  })

  it('mints the credential with the caller\'s cloud account token', async () => {
    armHappyPath()

    await setUp({}).expect(201)

    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      '/user/server-tokens',
      'POST',
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Bearer ${CLOUD_JWT}` }),
        returnRawResponse: true,
      }),
    )
  })

  it('registers the backup with the instance and the chosen storage class', async () => {
    armHappyPath()

    await setUp({ storageClass: 'long_term' }).expect(201)

    const registration = cloudCalls.find((call) => call.method === 'POST')
    expect(registration!.body).toMatchObject({
      instanceId: 'itest-instance-1',
      name: 'Nightly',
      encrypted: false,
      storageClass: 'long_term',
      wrappedKey: null,
    })
  })

  it('refuses without the cloud account header', async () => {
    armHappyPath()

    await setUp({}, null).expect(400)

    expect(mockedFetchAuthAPI).not.toHaveBeenCalled()
  })

  it('passes a service-access refusal through with its status and code', async () => {
    armCloudIdp({ status: 403, body: { message: 'nope', code: 'service_access_required' } })

    const res = await setUp({}).expect(403)

    expect(res.body.code).toBe('service_access_required')
    expect(await backupConfigRepository.count()).toBe(0)
  })

  it('leaves nothing behind when registration fails after the mint succeeded', async () => {
    armCloudIdp({ status: 201, body: { serverToken: makeJwt(1000 * 60 * 60 * 24 * 365) } })
    armBackupService(() => ({ status: 500, body: { error: 'internal_error' } }))

    await setUp({}).expect(502)

    expect(await backupConfigRepository.count()).toBe(0)
  })

  it('succeeds on a retry after a failed registration', async () => {
    armCloudIdp({ status: 201, body: { serverToken: makeJwt(1000 * 60 * 60 * 24 * 365) } })
    armBackupService(() => ({ status: 500, body: { error: 'internal_error' } }))
    await setUp({}).expect(502)

    armHappyPath('cloud-backup-retry')
    const res = await setUp({}).expect(201)

    expect(res.body.config.cloudBackupId).toBe('cloud-backup-retry')
    expect(await backupConfigRepository.count()).toBe(1)
  })

  it('rejects a schedule interval outside the allowed range', async () => {
    armHappyPath()

    await setUp({ scheduleEvery: 0 }).expect(400)
    await setUp({ scheduleEvery: 13 }).expect(400)
  })

  it('rejects a time of day on an hourly schedule', async () => {
    armHappyPath()

    await setUp({ scheduleUnit: 'hour', scheduleTimeOfDay: '21:10' }).expect(400)
  })

  it('accepts a time of day on a daily schedule', async () => {
    armHappyPath()

    const res = await setUp({ scheduleUnit: 'day', scheduleTimeOfDay: '21:10' }).expect(201)

    expect(res.body.config.scheduleTimeOfDay).toBe('21:10')
  })
})

describe('POST /api/v1/backups (end-to-end encrypted)', () => {
  it('rejects an encrypted backup with no passphrase', async () => {
    armHappyPath()

    await setUp({ encrypted: true }).expect(400)
    expect(await backupConfigRepository.count()).toBe(0)
  })

  it('sends wrapped key material the passphrase can open', async () => {
    armHappyPath()

    await setUp({ encrypted: true, passphrase: PASSPHRASE }).expect(201)

    const registration = cloudCalls.find((call) => call.method === 'POST')
    expect(registration!.body).toMatchObject({ encrypted: true })
    expect(registration!.body!.argon2Params).toMatchObject({ iterations: expect.any(Number) })

    const wrapped = Buffer.from(String(registration!.body!.wrappedKey), 'base64')
    const rootKey = await unwrapRootKey(new Uint8Array(wrapped), PASSPHRASE)

    const stored = await databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)
    expect(Buffer.from(String(stored), 'base64').equals(Buffer.from(rootKey))).toBe(true)
  }, 30000)

  it('returns a recovery kit carrying the same root key', async () => {
    armHappyPath('cloud-backup-e2e')

    const res = await setUp({ encrypted: true, passphrase: PASSPHRASE }).expect(201)

    const kit = parseRecoveryKit(new Uint8Array(Buffer.from(res.body.recoveryKit, 'base64')))
    expect(kit.meta.backupId).toBe('cloud-backup-e2e')

    const stored = await databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)
    expect(Buffer.from(String(stored), 'base64').equals(Buffer.from(kit.rootKey))).toBe(true)
  }, 30000)

  it('does not return a recovery kit for an unencrypted backup', async () => {
    armHappyPath()

    const res = await setUp({}).expect(201)

    expect(res.body.recoveryKit).toBeUndefined()
    expect(await databaseService.getOption(OPTIONS.BACKUP_DATA_ROOT_KEY.name)).toBeFalsy()
  })

  it('refuses a second encrypted backup, whose key would displace the first', async () => {
    armHappyPath()
    await setUp({ encrypted: true, passphrase: PASSPHRASE }).expect(201)

    await setUp({ name: 'Second', encrypted: true, passphrase: PASSPHRASE }).expect(409)

    expect(await backupConfigRepository.count()).toBe(1)
  }, 30000)
})
