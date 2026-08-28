import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { postToIntake } from '../../../src/modules/telemetry/intake'
import { TelemetryFactsService } from '../../../src/modules/telemetry/telemetry-facts.service'
import { TelemetryService } from '../../../src/modules/telemetry/telemetry.service'
import {
  CensusDimension,
  CountBucket,
  DatabaseKind,
  GuestAccountState,
  TelemetryEventType,
} from '../../../src/modules/telemetry/types'

jest.mock('../../../src/modules/telemetry/intake', () => ({
  postToIntake: jest.fn().mockResolvedValue(undefined),
}))

const postMock = postToIntake as jest.Mock

// Survives the per-test mockClear, so the once-a-day census can be counted across the run
const everySend: { endpoint: string, body: Record<string, unknown> }[] = []

let testApp: TestApp
let authToken: string

// Lets a fire-and-forget send settle before asserting
async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 50))
}

async function setTelemetry(enabled: boolean) {
  await request(testApp.app.getHttpServer())
    .patch('/api/v1/settings')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ app: 'admin', settings: { telemetry: enabled } })
    .expect(200)

  await flush()
}

beforeAll(async () => {
  postMock.mockImplementation(async (endpoint: string, body: Record<string, unknown>) => {
    everySend.push({ endpoint, body })
  })

  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Telemetry Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

beforeEach(() => {
  postMock.mockClear()
})

describe('the telemetry setting', () => {
  it('is off after a setup that declined it', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/settings/admin')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body.settings.telemetry).toBe(false)
    expect(testApp.moduleRef.get(TelemetryService).isEnabled()).toBe(false)
  })
})

describe('POST /api/v1/telemetry', () => {
  afterEach(async () => {
    await setTelemetry(false)
  })

  it('rejects an unauthenticated caller', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/telemetry')
      .set('cardinal-app', 'music')
      .send({ events: [{ type: 'page_view' }] })
      .expect(401)

    expect(postMock).not.toHaveBeenCalled()
  })

  it('rejects a malformed body', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/telemetry')
      .set('Authorization', `Bearer ${authToken}`)
      .set('cardinal-app', 'music')
      .send({ events: 'page_view' })
      .expect(400)
  })

  it('answers 202 with an empty body and sends nothing while telemetry is off', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/telemetry')
      .set('Authorization', `Bearer ${authToken}`)
      .set('cardinal-app', 'music')
      .send({ events: [{ type: 'page_view', props: { route: '/album/:id' } }] })
      .expect(202)

    expect(res.text).toBe('')
    await flush()
    expect(postMock).not.toHaveBeenCalled()
  })

  it('forwards events tagged with the calling app once telemetry is on', async () => {
    await setTelemetry(true)
    postMock.mockClear()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/telemetry')
      .set('Authorization', `Bearer ${authToken}`)
      .set('cardinal-app', 'music')
      .send({ events: [{ type: 'page_view', props: { route: '/album/:id', title: 'A Private Album' } }] })
      .expect(202)

    await flush()

    const forwarded = postMock.mock.calls.find(([endpoint]) => endpoint === '/telemetry')
    expect(forwarded[1]).toEqual({
      events: [{ type: 'page_view', app: 'music', props: { route: '/album/:id' } }],
    })
  })

  it('never sends anything carrying the local user', async () => {
    await setTelemetry(true)
    postMock.mockClear()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/telemetry')
      .set('Authorization', `Bearer ${authToken}`)
      .set('cardinal-app', 'music')
      .send({ events: [{ type: 'page_view' }] })
      .expect(202)

    await flush()

    const userService = testApp.moduleRef.get(UserService)
    const guestAccount = await userService.getGuestAccount()
    const sent = JSON.stringify(postMock.mock.calls)

    expect(sent).not.toContain(guestAccount.userId)
    expect(sent).not.toMatch(/userId|instance/i)
  })
})

describe('the one-time opt-in event', () => {
  afterEach(async () => {
    await setTelemetry(false)
  })

  it('is sent when the setting turns on, and not again on a further write', async () => {
    await setTelemetry(true)

    const optIns = () => postMock.mock.calls.filter(([, body]) => (
      body?.events?.some((event: { type: string }) => event.type === TelemetryEventType.TELEMETRY_ENABLED)
    ))

    expect(optIns()).toHaveLength(1)

    await setTelemetry(true)

    expect(optIns()).toHaveLength(1)
  })
})

describe('the daily census', () => {
  afterEach(async () => {
    await setTelemetry(false)
  })

  it('is sent once per UTC day, off the back of request traffic and with no timer', async () => {
    await setTelemetry(true)

    for (let i = 0; i < 3; i++) {
      await request(testApp.app.getHttpServer())
        .get('/api/v1/settings/admin')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200)
    }

    await flush()

    const censuses = everySend.filter((send) => send.endpoint === '/telemetry/census')

    expect(censuses).toHaveLength(1)
    expect(censuses[0].body).toHaveProperty('dimensions')
    expect(censuses[0].body).toHaveProperty('counters')
    expect(JSON.stringify(censuses[0].body)).not.toMatch(/instance|userId/i)
  })
})

describe('the census facts', () => {
  it('runs its aggregate against the live database and reports only enumerated values', async () => {
    const facts = testApp.moduleRef.get(TelemetryFactsService)

    const dimensions = await facts.collect()

    expect(dimensions[CensusDimension.DATABASE]).toBe(DatabaseKind.SQLITE)
    expect(Object.values(CountBucket)).toContain(dimensions[CensusDimension.LOCAL_ONLY_USERS])
    expect(Object.values(CountBucket)).toContain(dimensions[CensusDimension.CLOUD_LINKED_USERS])
    expect(Object.values(GuestAccountState)).toContain(dimensions[CensusDimension.GUEST_ACCOUNT])
    // The only account this install has is the guest one, which is not part of the mix
    expect(dimensions[CensusDimension.LOCAL_ONLY_USERS]).toBe(CountBucket.ZERO)
    expect(dimensions[CensusDimension.CLOUD_LINKED_USERS]).toBe(CountBucket.ZERO)
    expect(dimensions[CensusDimension.GUEST_ACCOUNT]).toBe(GuestAccountState.ENABLED)
  })
})
