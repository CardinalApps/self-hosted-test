import * as request from 'supertest'

jest.mock('@cardinalapps/topology/dist/cjs', () => ({
  ...jest.requireActual('@cardinalapps/topology/dist/cjs'),
  fetchAuthAPI: jest.fn(),
}))

import { fetchAuthAPI } from '@cardinalapps/topology/dist/cjs'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { SLOW_RETRY_MS, UptimeService } from '../../../src/modules/uptime/uptime.service'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { SettingsService } from '../../../src/modules/settings/settings.service'
import { CardinalApp } from '../../../src/utils/apps'
import { OPTIONS } from '../../../src/utils/options'

const mockedFetchAuthAPI = fetchAuthAPI as jest.Mock

const INSTANCE_ID = 'itest-instance-1'

// Builds an unsigned-but-decodable JWT with the given time until expiry
function makeJwt(expiresInMs: number): string {
  const b64 = (obj: Record<string, unknown>) => Buffer.from(JSON.stringify(obj)).toString('base64url')
  const exp = Math.floor((Date.now() + expiresInMs) / 1000)
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'cloud-user-1', exp })}.fakesig`
}

const CLOUD_JWT = makeJwt(1000 * 60 * 60)
const SERVER_TOKEN = makeJwt(1000 * 60 * 60 * 24 * 365)

let testApp: TestApp
let authToken: string
let databaseService: DatabaseService
let settingsService: SettingsService
let fetchSpy: jest.SpyInstance

type IntakeCall = { url: string, method: string, body: Record<string, unknown> | null, headers: Record<string, string> }

const intakeCalls: IntakeCall[] = []

// Stands in for the cloud IDP: the mint answers with whatever the test arms, refreshes always work.
function armCloudIdp(mint: { status: number, body: unknown }): void {
  mockedFetchAuthAPI.mockImplementation(async (endpoint: string) => {
    if (endpoint === '/user/server-tokens') {
      return { status: mint.status, json: async () => mint.body }
    }
    if (endpoint.startsWith('/user/server-tokens/')) {
      return { status: 204, json: async () => ({}) }
    }
    if (endpoint === '/auth/server-refresh') {
      return { status: 200, json: async () => ({ JWT: makeJwt(1000 * 60 * 15) }) }
    }
    return { status: 404, json: async () => ({}) }
  })
}

// Stands in for the intake server. The handler decides the answer; every call is recorded.
function armIntake(handler: (call: IntakeCall) => { status: number, body?: unknown }): void {
  fetchSpy.mockImplementation(async (url: unknown, init: Record<string, unknown> = {}) => {
    const call: IntakeCall = {
      url: String(url),
      method: String(init.method ?? 'GET'),
      body: init.body ? JSON.parse(String(init.body)) : null,
      headers: (init.headers ?? {}) as Record<string, string>,
    }
    intakeCalls.push(call)

    const { status, body } = handler(call)

    return { status, json: async () => body ?? null } as unknown as Response
  })
}

function armHappyPath(): void {
  armCloudIdp({ status: 201, body: { serverToken: SERVER_TOKEN } })
  armIntake((call) => (call.url.includes('/uptime/pause')
    ? { status: 204 }
    : { status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } }))
}

function enable(cloudJwt: string | null = CLOUD_JWT) {
  const call = request(testApp.app.getHttpServer())
    .post('/api/v1/uptime/enable')
    .set('Authorization', `Bearer ${authToken}`)

  if (cloudJwt) {
    call.set('CardinalTolkien', cloudJwt)
  }

  return call.send({})
}

function disable(cloudJwt: string | null = CLOUD_JWT) {
  const call = request(testApp.app.getHttpServer())
    .post('/api/v1/uptime/disable')
    .set('Authorization', `Bearer ${authToken}`)

  if (cloudJwt) {
    call.set('CardinalTolkien', cloudJwt)
  }

  return call.send({})
}

function checkIn() {
  return request(testApp.app.getHttpServer())
    .post('/api/v1/uptime/check-in')
    .set('Authorization', `Bearer ${authToken}`)
    .send({})
}

function status() {
  return request(testApp.app.getHttpServer())
    .get('/api/v1/uptime/status')
    .set('Authorization', `Bearer ${authToken}`)
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Uptime Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  databaseService = testApp.moduleRef.get(DatabaseService)
  settingsService = testApp.moduleRef.get(SettingsService)

  await databaseService.saveOption(OPTIONS.INSTANCE_ID.name, INSTANCE_ID)
  // Keeps the claim-retry middleware from firing at a cloud that is not there
  await databaseService.saveOption(OPTIONS.CLAIM_ID.name, 'itest-claim-1')
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

beforeEach(async () => {
  intakeCalls.length = 0
  fetchSpy = jest.spyOn(global, 'fetch' as never) as unknown as jest.SpyInstance
  // Nothing in this suite may reach the network, including the calls other middleware makes
  armIntake(() => ({ status: 503, body: { message: 'No stub for this call' } }))
  await databaseService.saveOption(OPTIONS.UPTIME_SERVER_TOKEN.name, '')
  await databaseService.saveOption(OPTIONS.UPTIME_LAST_ACK_AT.name, '')
  await databaseService.saveOption(OPTIONS.UPTIME_LAST_ERROR.name, '')
  await settingsService.set(CardinalApp.ADMIN, {
    enable_uptime: false,
    uptime_ping_interval: '1m',
    uptime_grace_period: '5m',
    uptime_recovery_email: true,
  })
})

afterEach(async () => {
  armHappyPath()
  await disable()
  UptimeService.slowRetryMs = SLOW_RETRY_MS
  fetchSpy.mockRestore()
  mockedFetchAuthAPI.mockReset()
})

async function waitFor(condition: () => boolean | Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    if (await condition()) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }

  throw new Error('Timed out waiting for the condition')
}

describe('POST /api/v1/uptime/enable', () => {
  it('stores the credential, turns the setting on and checks in once', async () => {
    armHappyPath()

    const res = await enable().expect(201)

    expect(await databaseService.getOption(OPTIONS.UPTIME_SERVER_TOKEN.name)).toEqual(SERVER_TOKEN)
    expect(await settingsService.get(CardinalApp.ADMIN, 'enable_uptime')).toBe(true)
    expect(await databaseService.getOption(OPTIONS.UPTIME_LAST_ACK_AT.name)).toEqual('2026-01-01T00:00:00.000Z')
    expect(res.body.enabled).toBe(true)
    expect(res.body.lastAcknowledgedAt).toEqual('2026-01-01T00:00:00.000Z')
    expect(res.body.lastError).toBeNull()
    expect(res.body.nextPingAt).toBeTruthy()
  })

  it('mints the credential with the caller\'s cloud account token, scoped to the uptime purpose', async () => {
    armHappyPath()

    await enable().expect(201)

    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      '/user/server-tokens',
      'POST',
      expect.anything(),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: `Bearer ${CLOUD_JWT}` }),
        body: { instanceId: INSTANCE_ID, purpose: 'uptime' },
        returnRawResponse: true,
      }),
    )
  })

  it('sends the check-in the intake server expects', async () => {
    armHappyPath()

    await enable().expect(201)

    const ping = intakeCalls.find((call) => call.url.includes('/uptime/ping'))
    expect(ping).toBeTruthy()
    expect(ping!.method).toEqual('POST')
    expect(ping!.headers.Authorization).toMatch(/^Bearer /)
    expect(ping!.body).toEqual({
      instanceId: INSTANCE_ID,
      serverName: 'Uptime Test Server',
      serverVersion: expect.any(String),
      pingIntervalSeconds: 60,
      gracePeriodSeconds: 300,
      recoveryEmail: true,
    })
  })

  it('refuses without the cloud account header', async () => {
    armHappyPath()

    await enable(null).expect(400)

    expect(mockedFetchAuthAPI).not.toHaveBeenCalled()
    expect(await settingsService.get(CardinalApp.ADMIN, 'enable_uptime')).toBe(false)
  })

  /* The cloud files the account's request as it refuses, so the refusal is the queue entry. It
     still comes back as a refusal — that is what tells the Admin app to show the wait. */
  it('passes an access refusal through while leaving the setting on with no credential', async () => {
    armCloudIdp({ status: 403, body: { message: 'nope', code: 'service_access_required' } })

    const res = await enable().expect(403)

    expect(res.body.code).toEqual('service_access_required')
    expect(await databaseService.getOption(OPTIONS.UPTIME_SERVER_TOKEN.name)).toBeFalsy()
    expect(await settingsService.get(CardinalApp.ADMIN, 'enable_uptime')).toBe(true)
    expect(intakeCalls.filter((call) => call.url.includes('/uptime/ping'))).toHaveLength(0)
  })

  it('stores nothing and leaves the setting off when the refusal is not the access gate', async () => {
    armCloudIdp({ status: 402, body: { message: 'nope', code: 'payment_required' } })

    await enable().expect(500)

    expect(await databaseService.getOption(OPTIONS.UPTIME_SERVER_TOKEN.name)).toBeFalsy()
    expect(await settingsService.get(CardinalApp.ADMIN, 'enable_uptime')).toBe(false)
  })

  it('takes the credential on its own once the approval lands, and checks in', async () => {
    UptimeService.slowRetryMs = 100
    armCloudIdp({ status: 403, body: { message: 'nope', code: 'service_access_required' } })
    armIntake((call) => (call.url.includes('/uptime/pause')
      ? { status: 204 }
      : { status: 202, body: { receivedAt: '2026-01-01T00:00:00.000Z' } }))

    await enable().expect(403)

    armCloudIdp({ status: 201, body: { serverToken: SERVER_TOKEN } })

    await waitFor(async () => await databaseService.getOption(OPTIONS.UPTIME_SERVER_TOKEN.name) === SERVER_TOKEN)

    expect(await settingsService.get(CardinalApp.ADMIN, 'enable_uptime')).toBe(true)
    await waitFor(() => intakeCalls.some((call) => call.url.includes('/uptime/ping')))

    const res = await status().expect(200)
    expect(res.body.lastAcknowledgedAt).toEqual('2026-01-01T00:00:00.000Z')
    expect(res.body.nextPingAt).toBeTruthy()
  })

  /* The JWT the switch was flipped with expires in minutes and an approval does not, so the retry
     usually presents a token the cloud will not take. That is not the account being turned down:
     the ask stands, and the Admin app finishes it with a token that is still good. */
  it('keeps the enable on and stops retrying once the stored cloud token is refused', async () => {
    UptimeService.slowRetryMs = 100
    armCloudIdp({ status: 403, body: { message: 'nope', code: 'service_access_required' } })

    await enable().expect(403)

    armCloudIdp({ status: 401, body: { message: 'Token expired' } })

    const refusals = mockedFetchAuthAPI.mock.calls.length

    await waitFor(() => mockedFetchAuthAPI.mock.calls.length > refusals)

    const attempts = mockedFetchAuthAPI.mock.calls.length

    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(mockedFetchAuthAPI.mock.calls.length).toEqual(attempts)
    expect(await settingsService.get(CardinalApp.ADMIN, 'enable_uptime')).toBe(true)
    expect(await databaseService.getOption(OPTIONS.UPTIME_SERVER_TOKEN.name)).toBeFalsy()

    const res = await status().expect(200)

    expect(res.body.enabled).toBe(true)
    expect(res.body.credential).toBe(false)
    expect(res.body.awaitingAccess).toBe(true)
  })

  it('stops waiting when Uptime is switched off, and tells the cloud nothing', async () => {
    UptimeService.slowRetryMs = 100
    armCloudIdp({ status: 403, body: { message: 'nope', code: 'service_access_required' } })

    await enable().expect(403)

    mockedFetchAuthAPI.mockClear()
    const res = await disable().expect(201)

    await new Promise((resolve) => setTimeout(resolve, 400))

    expect(mockedFetchAuthAPI).not.toHaveBeenCalled()
    expect(intakeCalls).toHaveLength(0)
    expect(await settingsService.get(CardinalApp.ADMIN, 'enable_uptime')).toBe(false)
    expect(res.body.enabled).toBe(false)
    expect(res.body.warnings).toEqual([])
  })

  it('stays on and records the reason when the first check-in is refused', async () => {
    armCloudIdp({ status: 201, body: { serverToken: SERVER_TOKEN } })
    armIntake(() => ({ status: 403, body: { code: 'not_entitled' } }))

    const res = await enable().expect(201)

    expect(res.body.enabled).toBe(true)
    expect(res.body.lastError.message).toMatch(/access to Uptime/i)
    expect(res.body.lastAcknowledgedAt).toBeNull()
  })
})

describe('POST /api/v1/uptime/disable', () => {
  it('pauses on the intake server, revokes with the cloud IDP, and forgets the credential', async () => {
    armHappyPath()
    await enable().expect(201)
    intakeCalls.length = 0

    const res = await disable().expect(201)

    const pause = intakeCalls.find((call) => call.url.includes('/uptime/pause'))
    expect(pause!.body).toEqual({ instanceId: INSTANCE_ID })
    expect(mockedFetchAuthAPI).toHaveBeenCalledWith(
      `/user/server-tokens/${INSTANCE_ID}?purpose=uptime`,
      'DELETE',
      expect.anything(),
      expect.anything(),
    )
    expect(await databaseService.getOption(OPTIONS.UPTIME_SERVER_TOKEN.name)).toBeFalsy()
    expect(await databaseService.getOption(OPTIONS.UPTIME_LAST_ACK_AT.name)).toBeFalsy()
    expect(await settingsService.get(CardinalApp.ADMIN, 'enable_uptime')).toBe(false)
    expect(res.body.enabled).toBe(false)
    expect(res.body.nextPingAt).toBeNull()
    expect(res.body.warnings).toEqual([])
  })

  it('turns Uptime off anyway when the cloud is unreachable, and reports what was missed', async () => {
    armHappyPath()
    await enable().expect(201)

    armIntake(() => {
      throw new Error('socket hang up')
    })
    mockedFetchAuthAPI.mockRejectedValue(new Error('socket hang up'))

    const res = await disable().expect(201)

    expect(res.body.warnings).toHaveLength(2)
    expect(res.body.enabled).toBe(false)
    expect(await databaseService.getOption(OPTIONS.UPTIME_SERVER_TOKEN.name)).toBeFalsy()
  })

  it('skips the cloud entirely when Uptime was never turned on', async () => {
    armHappyPath()

    const res = await disable().expect(201)

    expect(intakeCalls).toHaveLength(0)
    expect(mockedFetchAuthAPI).not.toHaveBeenCalled()
    expect(res.body.warnings).toEqual([])
  })
})

describe('POST /api/v1/uptime/check-in', () => {
  it('sends a check-in on the spot and answers with the acknowledgement it earned', async () => {
    armHappyPath()
    await enable().expect(201)
    intakeCalls.length = 0

    armIntake(() => ({ status: 202, body: { receivedAt: '2026-01-01T00:05:00.000Z' } }))

    const res = await checkIn().expect(200)

    expect(intakeCalls.filter((call) => call.url.includes('/uptime/ping'))).toHaveLength(1)
    expect(res.body.enabled).toBe(true)
    expect(res.body.lastAcknowledgedAt).toEqual('2026-01-01T00:05:00.000Z')
    expect(res.body.lastError).toBeNull()
  })

  it('answers with the failure rather than an error when the intake server refuses', async () => {
    armHappyPath()
    await enable().expect(201)

    armIntake(() => ({ status: 403, body: { code: 'not_entitled' } }))

    const res = await checkIn().expect(200)

    expect(res.body.enabled).toBe(true)
    expect(res.body.lastError.message).toMatch(/access to Uptime/i)
    expect(res.body.lastError.at).toBeTruthy()
  })

  it('refuses when Uptime was never turned on', async () => {
    armHappyPath()

    const res = await checkIn().expect(409)

    expect(intakeCalls).toHaveLength(0)
    expect(res.body.message).toMatch(/not turned on/i)
  })

  // A queued server has the setting on and nothing to check in with
  it('refuses while the server is still waiting on access', async () => {
    armCloudIdp({ status: 403, body: { message: 'nope', code: 'service_access_required' } })

    await enable().expect(403)
    intakeCalls.length = 0

    await checkIn().expect(409)

    expect(intakeCalls).toHaveLength(0)
  })

  it('is refused without an authenticated session', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/uptime/check-in')
      .send({})
      .expect(401)
  })
})

describe('GET /api/v1/uptime/status', () => {
  it('reports the shape the Admin app reads, off by default', async () => {
    armHappyPath()

    const res = await status().expect(200)

    expect(res.body).toEqual({
      enabled: false,
      credential: false,
      awaitingAccess: false,
      lastAcknowledgedAt: null,
      lastError: null,
      nextPingAt: null,
      pingIntervalSeconds: 60,
      gracePeriodSeconds: 300,
      recoveryEmail: true,
      tokenExpiresAt: null,
    })
  })

  it('follows the settings and the stored credential once Uptime is on', async () => {
    armHappyPath()
    await settingsService.set(CardinalApp.ADMIN, {
      uptime_ping_interval: '5m',
      uptime_grace_period: '30m',
      uptime_recovery_email: false,
    })
    await enable().expect(201)

    const res = await status().expect(200)

    expect(res.body.enabled).toBe(true)
    expect(res.body.credential).toBe(true)
    expect(res.body.awaitingAccess).toBe(false)
    expect(res.body.pingIntervalSeconds).toEqual(300)
    expect(res.body.gracePeriodSeconds).toEqual(1800)
    expect(res.body.recoveryEmail).toBe(false)
    expect(new Date(res.body.tokenExpiresAt).getTime()).toBeGreaterThan(Date.now())
    expect(new Date(res.body.nextPingAt).getTime()).toBeGreaterThan(Date.now())
  })

  it('is refused without an authenticated session', async () => {
    await request(testApp.app.getHttpServer())
      .get('/api/v1/uptime/status')
      .expect(401)
  })
})
