import * as request from 'supertest'
import { v4 as uuid } from 'uuid'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { CloudCall, CloudReply, CloudStub, buildFakeCloudJWT, freshAccessToken, installCloudStub } from '../../helpers/cloud-stub'
import { claimServerAsOwner } from '../../helpers/server-owner'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { InvitationsTokenRefresher } from '../../../src/modules/invitation/invitations-token-refresher'
import { OPTIONS } from '../../../src/utils/options'

let testApp: TestApp
let authToken: string
let ownerCloudJWT: string
let stub: CloudStub

// An all-digits param that would overflow a 32 bit row ID column
const OVERFLOWING_ROW_ID = '99999999999999999999'

const invitationId = '2f0e6a0a-1f3f-4a3a-9a52-4d2f4a3b1c11'

const invitation = {
  invitationId,
  shortcode: 'buaflq',
  instanceId: 'instance-1',
  role: 'newcomer',
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
  status: 'active',
  createdAt: new Date().toISOString(),
}

function answer(call: CloudCall): CloudReply | undefined {
  if (call.method === 'POST' && call.path.startsWith('/auth/server-refresh')) {
    return { status: 200, body: { JWT: freshAccessToken() } }
  }
  if (call.method === 'GET' && call.path.startsWith('/invitations')) {
    return { status: 200, body: [invitation] }
  }
  if (call.method === 'DELETE' && call.path.startsWith('/invitations/')) {
    return call.path.includes(invitationId) ? { status: 204 } : { status: 404, body: null }
  }
  // The claim retry middleware fires on any request carrying a cloud token
  if (call.path.startsWith('/user/claims')) {
    return { status: 201, body: { claimId: 'claim-1' } }
  }
  return undefined
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Invitation ID Contract Server', theme: 'dark', sendAnonymousUsageData: false })

  const owner = await claimServerAsOwner(testApp)
  authToken = owner.authToken
  ownerCloudJWT = owner.cloudJWT

  await testApp.moduleRef.get(DatabaseService).saveOption(
    OPTIONS.INVITATIONS_SERVER_TOKEN.name,
    buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 86400 }),
  )
  testApp.moduleRef.get(InvitationsTokenRefresher).clear()
}, 90000)

beforeEach(() => {
  stub = installCloudStub(answer)
})

afterEach(() => {
  stub.restore()
})

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// GET /api/v1/invitations/:id
// -------------------------------------------------------------------------

describe('GET /api/v1/invitations/:id', () => {
  it('returns the invitation addressed by its invitation ID', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/invitations/${invitationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(200)

    expect(res.body.invitationId).toBe(invitationId)
  })

  it('returns 404 rather than 500 for a UUID that matches no invitation', () => {
    return request(testApp.app.getHttpServer())
      .get(`/api/v1/invitations/${uuid()}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(404)
  })

  it('returns 400 rather than 500 for a param that is not an invitation ID', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/invitations/not-an-identifier')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(400)
  })

  it('returns 400 rather than 500 for an all-digits param', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/invitations/1')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(400)
  })

  it('returns 400 rather than 500 for a numeric param too large to be a row ID', () => {
    return request(testApp.app.getHttpServer())
      .get(`/api/v1/invitations/${OVERFLOWING_ROW_ID}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(400)
  })
})

// -------------------------------------------------------------------------
// DELETE /api/v1/invitations/:id
// -------------------------------------------------------------------------

describe('DELETE /api/v1/invitations/:id', () => {
  it('revokes the invitation addressed by its invitation ID', async () => {
    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${invitationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(200)
  })

  it('returns 404 rather than 500 for a UUID that matches no invitation', () => {
    return request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${uuid()}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(404)
  })

  it('returns 400 rather than 500 for a param that is not an invitation ID', () => {
    return request(testApp.app.getHttpServer())
      .delete('/api/v1/invitations/not-an-identifier')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(400)
  })

  it('returns 400 rather than 500 for an all-digits param', () => {
    return request(testApp.app.getHttpServer())
      .delete('/api/v1/invitations/1')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(400)
  })

  it('returns 400 rather than 500 for a numeric param too large to be a row ID', () => {
    return request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${OVERFLOWING_ROW_ID}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(400)
  })

  // Unvalidated, `..` reached the cloud as DELETE /invitations/.., which fetch resolves to DELETE /
  it('never sends a dot segment to the cloud', async () => {
    await request(testApp.app.getHttpServer())
      .delete('/api/v1/invitations/%2E%2E')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(400)

    expect(stub.calls.filter((call) => call.method === 'DELETE')).toHaveLength(0)
  })
})
