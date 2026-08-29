import * as request from 'supertest'
import { v4 as uuid } from 'uuid'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { CloudCall, CloudReply, CloudStub, buildFakeCloudJWT, freshAccessToken, installCloudStub } from '../../helpers/cloud-stub'
import { claimServerAsOwner, loginAsGuest } from '../../helpers/server-owner'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { InvitationsTokenRefresher } from '../../../src/modules/invitation/invitations-token-refresher'
import { OPTIONS } from '../../../src/utils/options'

let testApp: TestApp
let authToken: string
let guestToken: string
let ownerCloudJWT: string
let stub: CloudStub

const invitationId = '2f0e6a0a-1f3f-4a3a-9a52-4d2f4a3b1c11'

let revokeReply: CloudReply = { status: 204 }

function answer(call: CloudCall): CloudReply | undefined {
  if (call.method === 'POST' && call.path.startsWith('/auth/server-refresh')) {
    return { status: 200, body: { JWT: freshAccessToken() } }
  }
  if (call.method === 'DELETE' && call.path.startsWith('/invitations/')) {
    return call.path.includes(invitationId) ? revokeReply : { status: 404, body: null }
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
    .send({ serverName: 'Invitations Revoke Server', theme: 'dark', sendAnonymousUsageData: false })

  const owner = await claimServerAsOwner(testApp)
  authToken = owner.authToken
  ownerCloudJWT = owner.cloudJWT

  guestToken = await loginAsGuest(testApp)

  await testApp.moduleRef.get(DatabaseService).saveOption(
    OPTIONS.INVITATIONS_SERVER_TOKEN.name,
    buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 86400 }),
  )
  testApp.moduleRef.get(InvitationsTokenRefresher).clear()
}, 90000)

beforeEach(() => {
  revokeReply = { status: 204 }
  stub = installCloudStub(answer)
})

afterEach(() => {
  stub.restore()
})

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// DELETE /api/v1/invitations/:id
// -------------------------------------------------------------------------

describe('DELETE /api/v1/invitations/:id', () => {
  it('revokes the invitation in the cloud', async () => {
    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${invitationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(200)

    expect(stub.callsTo('DELETE', `/invitations/${invitationId}`)).toHaveLength(1)
  })

  it('returns 404 when the cloud holds no such invitation for this server', () => {
    return request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${uuid()}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(404)
  })

  it('returns 409 when the invitation has already been claimed', async () => {
    revokeReply = { status: 409, body: { message: 'This invitation has already been claimed.' } }

    return request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${invitationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(409)
  })

  it('reports an unreachable cloud as unavailable rather than as a missing invitation', async () => {
    revokeReply = { status: 500, body: { message: 'boom' } }

    return request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${invitationId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .expect(503)
  })

  it('returns 403 for an administrator, who may only read invitations', async () => {
    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${invitationId}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(403)

    expect(stub.callsTo('DELETE', `/invitations/${invitationId}`)).toHaveLength(0)
  })

  it('returns 401 without auth', () => {
    return request(testApp.app.getHttpServer())
      .delete(`/api/v1/invitations/${invitationId}`)
      .expect(401)
  })
})
