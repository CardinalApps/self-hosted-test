import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { CloudCall, CloudReply, CloudStub, buildFakeCloudJWT, freshAccessToken, installCloudStub } from '../../helpers/cloud-stub'
import { claimServerAsOwner } from '../../helpers/server-owner'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { InvitationsAuthError, InvitationsTokenRefresher } from '../../../src/modules/invitation/invitations-token-refresher'
import { OPTIONS } from '../../../src/utils/options'

function answer(call: CloudCall): CloudReply | undefined {
  if (call.method === 'POST' && call.path.startsWith('/auth/server-refresh')) {
    return { status: 200, body: { JWT: freshAccessToken() } }
  }
  if (call.method === 'DELETE' && call.path.startsWith('/user/server-tokens/')) {
    return { status: 204 }
  }
  // The claim retry middleware fires on any request carrying a cloud token
  if (call.path.startsWith('/user/claims')) {
    return { status: 201, body: { claimId: 'claim-1' } }
  }
  return undefined
}

/*
 * A server with an invitations credential in use: stored, and already exchanged for an access token
 * the refresher holds in memory.
 */
async function bootServerWithCredential(): Promise<{ testApp: TestApp, ownerToken: string, ownerCloudJWT: string }> {
  const testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Invitations Reset Server', theme: 'dark', sendAnonymousUsageData: false })

  const owner = await claimServerAsOwner(testApp)

  await testApp.moduleRef.get(DatabaseService).saveOption(
    OPTIONS.INVITATIONS_SERVER_TOKEN.name,
    buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 86400 }),
  )

  const stub = installCloudStub(answer)
  try {
    const refresher = testApp.moduleRef.get(InvitationsTokenRefresher)
    refresher.clear()
    await refresher.getCurrentToken()
  } finally {
    stub.restore()
  }

  return { testApp, ownerToken: owner.authToken, ownerCloudJWT: owner.cloudJWT }
}

function factoryReset(testApp: TestApp, ownerToken: string, ownerCloudJWT?: string) {
  const req = request(testApp.app.getHttpServer())
    .post('/api/v1/reset')
    .set('Authorization', `Bearer ${ownerToken}`)
    .set('cardinal-app', 'admin')

  if (ownerCloudJWT) {
    req.set('CardinalTolkien', ownerCloudJWT)
  }

  return req.send({ type: 'factory', validationString: 'Factory reset' })
}

// -------------------------------------------------------------------------
// POST /api/v1/reset — the invitations credential
// -------------------------------------------------------------------------

describe('factory reset with the owner\'s cloud account token', () => {
  let testApp: TestApp
  let ownerToken: string
  let ownerCloudJWT: string
  let stub: CloudStub

  beforeAll(async () => {
    ({ testApp, ownerToken, ownerCloudJWT } = await bootServerWithCredential())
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

  it('revokes the old instance\'s credential in the cloud and forgets it here', async () => {
    const databaseService = testApp.moduleRef.get(DatabaseService)
    const instanceIdBefore = await databaseService.getOption(OPTIONS.INSTANCE_ID.name)

    await factoryReset(testApp, ownerToken, ownerCloudJWT).expect(201)

    const revoke = stub.callsTo('DELETE', '/user/server-tokens/')
    expect(revoke).toHaveLength(1)
    expect(revoke[0].path).toBe(`/user/server-tokens/${instanceIdBefore}?purpose=invitations`)
    expect(revoke[0].headers['Authorization']).toBe(`Bearer ${ownerCloudJWT}`)

    expect(await databaseService.getOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name)).toBeFalsy()
    await expect(testApp.moduleRef.get(InvitationsTokenRefresher).getCurrentToken()).rejects.toBeInstanceOf(InvitationsAuthError)
  })
})

describe('factory reset without a cloud account token', () => {
  let testApp: TestApp
  let ownerToken: string
  let stub: CloudStub

  beforeAll(async () => {
    ({ testApp, ownerToken } = await bootServerWithCredential())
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

  it('still forgets the credential and the access token it produced', async () => {
    await factoryReset(testApp, ownerToken).expect(201)

    expect(stub.callsTo('DELETE', '/user/server-tokens/')).toHaveLength(0)
    expect(await testApp.moduleRef.get(DatabaseService).getOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name)).toBeFalsy()
    await expect(testApp.moduleRef.get(InvitationsTokenRefresher).getCurrentToken()).rejects.toBeInstanceOf(InvitationsAuthError)
  })
})
