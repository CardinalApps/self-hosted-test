import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { CloudCall, CloudReply, CloudStub, buildFakeCloudJWT, freshAccessToken, installCloudStub } from '../../helpers/cloud-stub'
import { UserService } from '../../../src/modules/user/user.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { InvitationsTokenRefresher } from '../../../src/modules/invitation/invitations-token-refresher'
import { OPTIONS } from '../../../src/utils/options'

let testApp: TestApp
let authToken: string
let stub: CloudStub

const invitations = [
  {
    invitationId: '2f0e6a0a-1f3f-4a3a-9a52-4d2f4a3b1c11',
    shortcode: 'buaflq',
    instanceId: 'instance-1',
    role: 'newcomer',
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    invitationId: '9c1a5b22-8e77-4d1a-9d20-b31c0f0e6a55',
    shortcode: 'zxrmvk',
    instanceId: 'instance-1',
    role: 'music_user',
    expiresAt: new Date(Date.now() - 86400000).toISOString(),
    status: 'claimed',
    createdAt: new Date().toISOString(),
  },
]

let listReply: CloudReply = { status: 200, body: invitations }

function answer(call: CloudCall): CloudReply | undefined {
  if (call.method === 'POST' && call.path.startsWith('/auth/server-refresh')) {
    return { status: 200, body: { JWT: freshAccessToken() } }
  }
  if (call.method === 'GET' && call.path.startsWith('/invitations')) {
    return listReply
  }
  return undefined
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Invitations List Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()

  const loginRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  authToken = loginRes.body.JWT

  await testApp.moduleRef.get(DatabaseService).saveOption(
    OPTIONS.INVITATIONS_SERVER_TOKEN.name,
    buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 86400 }),
  )
  testApp.moduleRef.get(InvitationsTokenRefresher).clear()
}, 90000)

beforeEach(() => {
  listReply = { status: 200, body: invitations }
  stub = installCloudStub(answer)
})

afterEach(() => {
  stub.restore()
})

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// GET /api/v1/invitations
// -------------------------------------------------------------------------

describe('GET /api/v1/invitations', () => {
  it('returns the cloud\'s rows and their count', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(Array.isArray(res.body)).toBe(true)
    expect(res.body[1]).toBe(2)
    expect(res.body[0]).toHaveLength(2)
    expect(res.body[0][0].invitationId).toBe(invitations[0].invitationId)
    expect(res.body[0][0].shortcode).toBe('buaflq')
    expect(res.body[0][1].status).toBe('claimed')
  })

  it('passes a status filter to the cloud', async () => {
    await request(testApp.app.getHttpServer())
      .get('/api/v1/invitations?status=active')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(stub.callsTo('GET', '/invitations')[0].path).toContain('status=active')
  })

  it('returns 400 for a status the cloud does not have', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/invitations?status=nonsense')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(400)
  })

  it('returns an empty list when this server has no invitations', async () => {
    listReply = { status: 200, body: [] }

    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(res.body[0]).toEqual([])
    expect(res.body[1]).toBe(0)
  })

  it('answers with an empty list before any invitations credential exists, without calling the cloud', async () => {
    const db = testApp.moduleRef.get(DatabaseService)
    await db.saveOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name, '')
    testApp.moduleRef.get(InvitationsTokenRefresher).clear()

    try {
      const res = await request(testApp.app.getHttpServer())
        .get('/api/v1/invitations')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200)

      expect(res.body[0]).toEqual([])
      expect(res.body[1]).toBe(0)
      expect(stub.callsTo('GET', '/invitations')).toHaveLength(0)
    } finally {
      await db.saveOption(
        OPTIONS.INVITATIONS_SERVER_TOKEN.name,
        buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 86400 }),
      )
      testApp.moduleRef.get(InvitationsTokenRefresher).clear()
    }
  })

  it('reports an unreachable cloud as unavailable', async () => {
    listReply = { status: 503, body: { message: 'down' } }

    return request(testApp.app.getHttpServer())
      .get('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(503)
  })

  it('returns 401 without auth', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/invitations')
      .expect(401)
  })
})
