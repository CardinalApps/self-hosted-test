import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { CloudCall, CloudReply, CloudStub, buildFakeCloudJWT, freshAccessToken, installCloudStub } from '../../helpers/cloud-stub'
import { buildOwnerCloudJWT, claimServerAsOwner, loginAsGuest } from '../../helpers/server-owner'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { SeatsService } from '../../../src/modules/user/seats.service'
import { InvitationsTokenRefresher } from '../../../src/modules/invitation/invitations-token-refresher'
import { OPTIONS } from '../../../src/utils/options'

let testApp: TestApp
let authToken: string
let guestToken: string
let ownerCloudJWT: string
let stub: CloudStub

const cloudInvitation = {
  invitationId: '2f0e6a0a-1f3f-4a3a-9a52-4d2f4a3b1c11',
  shortcode: 'buaflq',
  url: 'https://account.cardinalapps.cloud/join/bua-flq',
  instanceId: 'instance-1',
  role: 'newcomer',
  expiresAt: new Date(Date.now() + 86400000).toISOString(),
  status: 'active',
  createdAt: new Date().toISOString(),
}

// What the cloud answers when nothing in a test overrides it
let mintReply: CloudReply = { status: 201, body: { serverToken: buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 86400 }) } }
let createReply: CloudReply = { status: 201, body: cloudInvitation }
// Answers to the next exchanges of the stored credential, in order, before the default
let refreshReplies: CloudReply[] = []

function answer(call: CloudCall): CloudReply | undefined {
  if (call.method === 'POST' && call.path.startsWith('/user/server-tokens')) {
    return mintReply
  }
  if (call.method === 'POST' && call.path.startsWith('/auth/server-refresh')) {
    return refreshReplies.shift() || { status: 200, body: { JWT: freshAccessToken() } }
  }
  if (call.method === 'POST' && call.path.startsWith('/invitations')) {
    return createReply
  }
  // The claim retry middleware fires on any request carrying a cloud token
  if (call.path.startsWith('/user/claims')) {
    return { status: 201, body: { claimId: 'claim-1' } }
  }
  return undefined
}

async function clearStoredCredential(): Promise<void> {
  const databaseService = testApp.moduleRef.get(DatabaseService)
  await databaseService.saveOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name, '')
  testApp.moduleRef.get(InvitationsTokenRefresher).clear()
}

async function storeCredential(): Promise<void> {
  const databaseService = testApp.moduleRef.get(DatabaseService)
  await databaseService.saveOption(
    OPTIONS.INVITATIONS_SERVER_TOKEN.name,
    buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 86400 }),
  )
  testApp.moduleRef.get(InvitationsTokenRefresher).clear()
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Invitations Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const owner = await claimServerAsOwner(testApp)
  authToken = owner.authToken
  ownerCloudJWT = owner.cloudJWT

  guestToken = await loginAsGuest(testApp)
}, 90000)

beforeEach(() => {
  mintReply = { status: 201, body: { serverToken: buildFakeCloudJWT({ exp: Math.floor(Date.now() / 1000) + 86400 }) } }
  createReply = { status: 201, body: cloudInvitation }
  refreshReplies = []
  stub = installCloudStub(answer)
})

afterEach(() => {
  stub.restore()
})

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// POST /api/v1/invitations
// -------------------------------------------------------------------------

describe('POST /api/v1/invitations', () => {
  it('creates the invitation in the cloud and returns it', async () => {
    await storeCredential()

    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(201)

    expect(res.body.invitationId).toBe(cloudInvitation.invitationId)
    expect(res.body.shortcode).toBe(cloudInvitation.shortcode)
    expect(res.body.role).toBe('newcomer')

    const created = stub.callsTo('POST', '/invitations')[0]
    expect(created.body).toMatchObject({ role: 'newcomer' })
    expect(typeof created.body.expiresAt).toBe('string')
  })

  it('does not mint a second credential when one is already stored', async () => {
    await storeCredential()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'music_user' })
      .expect(201)

    expect(stub.callsTo('POST', '/user/server-tokens')).toHaveLength(0)
  })

  it('mints and stores the credential on the first invitation', async () => {
    await clearStoredCredential()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(201)

    const mint = stub.callsTo('POST', '/user/server-tokens')
    expect(mint).toHaveLength(1)
    expect(mint[0].body).toMatchObject({ purpose: 'invitations' })
    expect(mint[0].body.instanceId).toBeTruthy()

    const databaseService = testApp.moduleRef.get(DatabaseService)
    expect(await databaseService.getOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name)).toBeTruthy()
  })

  it('mints once when two first invitations are created together', async () => {
    await clearStoredCredential()

    const create = () => request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(201)

    await Promise.all([create(), create()])

    expect(stub.callsTo('POST', '/user/server-tokens')).toHaveLength(1)
  })

  it('replaces a credential the cloud has stopped honouring and creates the invitation', async () => {
    await storeCredential()
    refreshReplies = [{ status: 401, body: { message: 'Invalid or expired server token.' } }]
    const replacement = (mintReply.body as { serverToken: string }).serverToken

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(201)

    const mint = stub.callsTo('POST', '/user/server-tokens')
    expect(mint).toHaveLength(1)
    expect(mint[0].headers['Authorization'] || mint[0].headers['authorization']).toBe(`Bearer ${ownerCloudJWT}`)
    expect(stub.callsTo('POST', '/invitations')).toHaveLength(1)

    const databaseService = testApp.moduleRef.get(DatabaseService)
    expect(await databaseService.getOption(OPTIONS.INVITATIONS_SERVER_TOKEN.name)).toBe(replacement)
  })

  it('says how to restore invitations when the replacement credential is refused too', async () => {
    await storeCredential()
    refreshReplies = [{ status: 401 }, { status: 401 }]

    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(400)

    expect(res.body.code).toBe('invitations_credential_refused')
    expect(stub.callsTo('POST', '/user/server-tokens')).toHaveLength(1)
  })

  it('refuses with 403 when the first mint is attempted by someone who is not the server owner', async () => {
    await clearStoredCredential()
    mintReply = { status: 403, body: { code: 'not_the_owner' } }

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(403)

    expect(stub.callsTo('POST', '/invitations')).toHaveLength(0)
  })

  it('returns 400 when the cloud account token header is missing', async () => {
    await storeCredential()

    return request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ role: 'newcomer' })
      .expect(400)
  })

  it('returns 403 for a cloud account token that is not the server owner\'s', async () => {
    await storeCredential()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', buildOwnerCloudJWT('someone-else'))
      .send({ role: 'newcomer' })
      .expect(403)

    expect(stub.callsTo('POST', '/invitations')).toHaveLength(0)
  })

  it('returns 409 no_seats_available when every seat on this server is taken', async () => {
    await storeCredential()
    const full = jest.spyOn(testApp.moduleRef.get(SeatsService), 'hasAvailableSeats').mockResolvedValue(false)

    try {
      const res = await request(testApp.app.getHttpServer())
        .post('/api/v1/invitations')
        .set('Authorization', `Bearer ${authToken}`)
        .set('CardinalTolkien', ownerCloudJWT)
        .send({ role: 'newcomer' })
        .expect(409)

      expect(res.body.code).toBe('no_seats_available')
      expect(stub.callsTo('POST', '/invitations')).toHaveLength(0)
    } finally {
      full.mockRestore()
    }
  })

  it('returns 400 when role is missing', async () => {
    await storeCredential()

    return request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({})
      .expect(400)
  })

  it('returns 400 for a role this server does not offer', async () => {
    await storeCredential()

    return request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'not_a_role' })
      .expect(400)
  })

  it('returns 400 for the owner role, which is never assignable', async () => {
    await storeCredential()

    return request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'owner' })
      .expect(400)
  })

  it('passes a caller-supplied expiry straight through', async () => {
    await storeCredential()
    const expiresAt = new Date(Date.now() + 7 * 86400000).toISOString()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer', expiresAt })
      .expect(201)

    expect(stub.callsTo('POST', '/invitations')[0].body).toMatchObject({ expiresAt })
  })

  it('reports an unreachable cloud as unavailable rather than as a refusal', async () => {
    await storeCredential()
    createReply = { status: 502, body: { message: 'bad gateway' } }

    return request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(503)
  })

  it('returns 409 when the creating account has hit the daily invitation limit', async () => {
    await storeCredential()
    createReply = { status: 409, body: { code: 'daily_invitation_limit', message: 'The daily invitation limit was reached.' } }

    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(409)

    expect(res.body.code).toBe('daily_invitation_limit')
  })

  // Refused for the caller's role, before the handler ever looks at the cloud account header
  it('returns 403 for an administrator, who may only read invitations', async () => {
    await storeCredential()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ role: 'newcomer' })
      .expect(403)

    expect(stub.callsTo('POST', '/invitations')).toHaveLength(0)
  })

  it('returns 401 without auth', () => {
    return request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .send({ role: 'newcomer' })
      .expect(401)
  })
})

// -------------------------------------------------------------------------
// POST /api/v1/invitations — direct invitations
// -------------------------------------------------------------------------

describe('POST /api/v1/invitations with a target', () => {
  const directInvitation = {
    ...cloudInvitation,
    invitationId: '2f0e6a0a-1f3f-4a3a-9a52-4d2f4a3b1c22',
    shortcode: undefined,
    url: undefined,
    targetPublicUserId: 'kcmrvfeahwtz',
  }

  it('hands the target to the cloud exactly as it was given', async () => {
    await storeCredential()
    createReply = { status: 201, body: directInvitation }

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer', targetPublicUserId: 'KCMR-VFEA-HWTZ' })
      .expect(201)

    // Normalizing the identifier is the cloud's job; this server must not touch it
    expect(stub.callsTo('POST', '/invitations')[0].body).toMatchObject({ targetPublicUserId: 'KCMR-VFEA-HWTZ' })
  })

  it('omits the target from the cloud call when none was asked for', async () => {
    await storeCredential()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer' })
      .expect(201)

    expect(stub.callsTo('POST', '/invitations')[0].body).not.toHaveProperty('targetPublicUserId')
  })

  it('returns the direct invitation without a code or a link', async () => {
    await storeCredential()
    createReply = { status: 201, body: directInvitation }

    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer', targetPublicUserId: 'kcmrvfeahwtz' })
      .expect(201)

    expect(res.body.targetPublicUserId).toBe('kcmrvfeahwtz')
    expect(res.body.shortcode).toBeUndefined()
    expect(res.body.url).toBeUndefined()
  })

  it('surfaces target_unavailable as a 404 carrying the cloud code', async () => {
    await storeCredential()
    createReply = { status: 404, body: { code: 'target_unavailable', message: 'That account cannot be invited.' } }

    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer', targetPublicUserId: 'kcmrvfeahwtz' })
      .expect(404)

    expect(res.body.code).toBe('target_unavailable')
  })

  it('surfaces duplicate_target as a 409 carrying the cloud code', async () => {
    await storeCredential()
    createReply = { status: 409, body: { code: 'duplicate_target', message: 'That account already has a live invitation to this server.' } }

    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer', targetPublicUserId: 'kcmrvfeahwtz' })
      .expect(409)

    expect(res.body.code).toBe('duplicate_target')
  })

  it('returns 400 for a target that is not a string', async () => {
    await storeCredential()

    await request(testApp.app.getHttpServer())
      .post('/api/v1/invitations')
      .set('Authorization', `Bearer ${authToken}`)
      .set('CardinalTolkien', ownerCloudJWT)
      .send({ role: 'newcomer', targetPublicUserId: 12345 })
      .expect(400)

    expect(stub.callsTo('POST', '/invitations')).toHaveLength(0)
  })
})
