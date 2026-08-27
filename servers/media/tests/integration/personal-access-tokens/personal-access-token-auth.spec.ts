import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { User } from '../../../src/modules/user/user.entity'
import { PERSONAL_ACCESS_TOKEN_PREFIX } from '../../../src/utils/jwt'
import { PAT_ERROR_CODE } from '../../../src/modules/user/pat/types'

let testApp: TestApp
let userRepository: Repository<User>
let adminAuthToken: string
let adminUserId: string

// A plain local user with a media role, used for capability checks
let regularUserId: string
let regularAuthToken: string

// A user linked to a cloud account, carrying no cached cloud copy at all
let cloudLinkedUserId: string

// A user who will be disabled part way through
let disabledUserId: string

const createTokenFor = async (userId: string, label: string): Promise<string> => {
  const response = await request(testApp.app.getHttpServer())
    .post(`/api/v1/users/${userId}/personal-access-tokens`)
    .set('Authorization', `Bearer ${adminAuthToken}`)
    .send({ label })
    .expect(201)

  return response.body.secret
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Token Auth Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  userRepository = testApp.moduleRef.get(getRepositoryToken(User))

  const guestAccount = await userService.getGuestAccount()
  adminUserId = guestAccount.userId

  const adminLogin = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestAccount.userId })
    .expect(201)

  adminAuthToken = adminLogin.body.JWT

  const regularUser = await userService.createUser({
    dto: { username: 'pat-regular-user', password: 'password123', role: 'media_apps_user' },
  })
  if (!regularUser) throw new Error('Test setup failed: could not create the regular user')
  regularUserId = regularUser.userId

  const regularLogin = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'music')
    .send({ username: 'pat-regular-user', password: 'password123' })
    .expect(201)

  regularAuthToken = regularLogin.body.JWT

  const cloudLinkedUser = await userService.createUser({
    dto: { username: 'pat-cloud-user', password: 'password123', role: 'media_apps_user' },
  })
  if (!cloudLinkedUser) throw new Error('Test setup failed: could not create the cloud-linked user')
  cloudLinkedUserId = cloudLinkedUser.userId

  /* cardinalId is `update: false`, so the ORM will not write it after creation. Going around it
     with SQL is the only way to build the account shape this suite needs: linked to the cloud,
     with no cached cloud copy to fall back on. */
  await userRepository.query(
    'UPDATE user SET cardinal_id = ?, cached_cloud_user = NULL WHERE user_id = ?',
    ['cloud-account-for-pat-tests', cloudLinkedUserId],
  )

  const disabledUser = await userService.createUser({
    dto: { username: 'pat-disabled-user', password: 'password123', role: 'media_apps_user' },
  })
  if (!disabledUser) throw new Error('Test setup failed: could not create the to-be-disabled user')
  disabledUserId = disabledUser.userId
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// The cloud-linked user rule (D1)
// -------------------------------------------------------------------------

describe('a personal access token on a cloud-linked account', () => {
  it('is refused by the cloud rule when the account presents no credential at all', async () => {
    const stored = await userRepository.findOne({ where: { userId: cloudLinkedUserId } })

    expect(stored.cardinalId).toBe('cloud-account-for-pat-tests')
    expect(stored.cachedCloudUser).toBeFalsy()

    const login = await request(testApp.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('cardinal-app', 'music')
      .send({ username: 'pat-cloud-user', password: 'password123' })
      .expect(201)

    // The JWT session for this account cannot get past the cloud rule on its own
    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', `Bearer ${login.body.JWT}`)
      .expect(401)
  })

  it('gets through with no CardinalTolkien header anywhere in the request', async () => {
    const secret = await createTokenFor(cloudLinkedUserId, 'cloud-linked')

    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', secret)
      .expect(200)
  })
})

// -------------------------------------------------------------------------
// A token is worth nothing to the cloud IDP
// -------------------------------------------------------------------------

describe('cloud isolation', () => {
  it('confers nothing when presented as a CardinalTolkien value', async () => {
    const secret = await createTokenFor(cloudLinkedUserId, 'wrong-header')

    // On its own in the cloud header, with no local credential, it authenticates nobody
    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('CardinalTolkien', secret)
      .expect(401)
  })

  /* The cloud middleware decodes whatever is in this header as a JWT and throws on anything
     else, so a non-JWT value 500s today. That is pre-existing and has nothing to do with
     tokens — the control below shows plain garbage doing exactly the same thing. What matters
     here is that the token does not authorise the request and gets no special handling. */
  it('does not satisfy the cloud rule for a JWT session when put in the cloud header', async () => {
    const secret = await createTokenFor(cloudLinkedUserId, 'wrong-header-2')

    const login = await request(testApp.app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('cardinal-app', 'music')
      .send({ username: 'pat-cloud-user', password: 'password123' })
      .expect(201)

    const withToken = await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', `Bearer ${login.body.JWT}`)
      .set('CardinalTolkien', secret)

    expect(withToken.status).toBeGreaterThanOrEqual(400)

    const withGarbage = await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', `Bearer ${login.body.JWT}`)
      .set('CardinalTolkien', 'not-a-jwt-at-all')

    expect(withToken.status).toBe(withGarbage.status)
  })
})

// -------------------------------------------------------------------------
// A disabled account
// -------------------------------------------------------------------------

describe('a disabled account', () => {
  it('has its token turned away with 410, the same as a session', async () => {
    const secret = await createTokenFor(disabledUserId, 'about-to-be-disabled')

    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', secret)
      .expect(200)

    await userRepository.update({ userId: disabledUserId }, { enabled: false })

    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', secret)
      .expect(410)
  })
})

// -------------------------------------------------------------------------
// A token cannot manage tokens
// -------------------------------------------------------------------------

describe('the token management endpoints', () => {
  let secret: string

  beforeAll(async () => {
    secret = await createTokenFor(adminUserId, 'management-attempt')
  })

  it('refuse a token on the list endpoint', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', secret)
      .expect(403)

    expect(response.body).toMatchObject({ code: PAT_ERROR_CODE.PAT_NOT_PERMITTED })
  })

  it('refuse a token on the create endpoint', async () => {
    const response = await request(testApp.app.getHttpServer())
      .post(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', secret)
      .send({ label: 'made-by-a-token' })
      .expect(403)

    expect(response.body).toMatchObject({ code: PAT_ERROR_CODE.PAT_NOT_PERMITTED })
  })

  it('refuse a token on the revoke endpoint', async () => {
    const target = await request(testApp.app.getHttpServer())
      .post(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${adminAuthToken}`)
      .send({ label: 'revoke-target' })
      .expect(201)

    const response = await request(testApp.app.getHttpServer())
      .delete(`/api/v1/users/${adminUserId}/personal-access-tokens/${target.body.tokenId}`)
      .set('Authorization', secret)
      .expect(403)

    expect(response.body).toMatchObject({ code: PAT_ERROR_CODE.PAT_NOT_PERMITTED })

    // And the target survived the attempt
    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/users/${adminUserId}/personal-access-tokens/${target.body.tokenId}`)
      .set('Authorization', `Bearer ${adminAuthToken}`)
      .expect(200)
  })

  it('still serve an interactive session', async () => {
    await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${adminAuthToken}`)
      .expect(200)
  })
})

// -------------------------------------------------------------------------
// Capabilities
// -------------------------------------------------------------------------

describe('capability enforcement', () => {
  it('refuses a user without the capability, on their own tokens', async () => {
    await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${regularUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${regularAuthToken}`)
      .expect(403)
  })

  it('refuses a user without the capability, creating a token', async () => {
    await request(testApp.app.getHttpServer())
      .post(`/api/v1/users/${regularUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${regularAuthToken}`)
      .send({ label: 'not-allowed' })
      .expect(403)
  })

  it('refuses a user without the capability, reaching another user', async () => {
    await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${regularAuthToken}`)
      .expect(403)
  })

  it('refuses an anonymous caller', async () => {
    await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .expect(401)
  })

  it('lets a capability holder act on another user', async () => {
    const secret = await createTokenFor(regularUserId, 'issued-by-admin')

    expect(secret.startsWith(PERSONAL_ACCESS_TOKEN_PREFIX)).toBe(true)

    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', secret)
      .expect(200)
  })
})

// -------------------------------------------------------------------------
// Whoami works over a token
// -------------------------------------------------------------------------

describe('GET /users/current with a personal access token', () => {
  it('identifies an offline account', async () => {
    const secret = await createTokenFor(adminUserId, 'whoami-offline')

    const response = await request(testApp.app.getHttpServer())
      .get('/api/v1/users/current')
      .set('Authorization', secret)
      .expect(200)

    expect(response.body.localUser.userId).toBe(adminUserId)
    expect(JSON.stringify(response.body)).not.toContain(secret)
  })

  it('identifies a cloud-linked account from the cache without a cloud token', async () => {
    const secret = await createTokenFor(cloudLinkedUserId, 'whoami-cloud')

    const response = await request(testApp.app.getHttpServer())
      .get('/api/v1/users/current')
      .set('Authorization', secret)
      .expect(200)

    expect(response.body.localUser.userId).toBe(cloudLinkedUserId)
    // No cloud token on the request means the cached copy is served as-is
    expect(response.body.cardinalUser).toBeFalsy()
  })
})
