import * as request from 'supertest'
import { Logger } from '@nestjs/common'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { CloudStub, installCloudStub } from '../../helpers/cloud-stub'
import { claimServerAsOwner, buildOwnerCloudJWT, OWNER_CLOUD_ID } from '../../helpers/server-owner'
import { CloudOAuthIssuer, mediaServerResourceFor, startCloudOAuthIssuer } from '../../helpers/cloud-oauth-issuer'
import { CloudInvitationError, CloudInvitationService } from '../../../src/modules/invitation/cloud-invitation.service'
import { CloudUserService } from '../../../src/modules/user/cloud-user.service'
import { SeatsService } from '../../../src/modules/user/seats.service'
import { RBACService } from '../../../src/modules/rbac/rbac.service'
import { DatabaseService } from '../../../src/modules/database/database.service'
import { SettingsService } from '../../../src/modules/settings/settings.service'
import { UserService } from '../../../src/modules/user/user.service'
import { User } from '../../../src/modules/user/user.entity'
import { SessionRefreshToken } from '../../../src/modules/auth/oauth/session-refresh-token.entity'
import { hashRefreshToken } from '../../../src/modules/auth/oauth/session-refresh-token.service'
import { OPTIONS } from '../../../src/utils/options'
import { CardinalApp } from '../../../src/utils/apps'

/**
 * A native app signing in with a Cardinal account: it redeems the 5-minute access token the cloud
 * issued for this server (RFC 8693) for a session of this server, then keeps that session alive with
 * an opaque, rotating refresh token sent in the body. No cookie and no cloud sign-in token is ever
 * involved.
 */

const TOKEN_EXCHANGE = 'urn:ietf:params:oauth:grant-type:token-exchange'
const ACCESS_TOKEN_TYPE = 'urn:ietf:params:oauth:token-type:access_token'
const OTHER_INSTANCE_ID = '4f8e2c1a-6b3d-4e9f-a2c7-1d5b8e0f3a6c'

let testApp: TestApp
let issuer: CloudOAuthIssuer
let stub: CloudStub
let instanceId: string
let userRepository: Repository<User>
let refreshTokenRepository: Repository<SessionRefreshToken>
let cloudDown = false

function exchange(subjectToken: string, fields: Record<string, string> = {}) {
  return request(testApp.app.getHttpServer())
    .post('/api/v1/auth/token')
    .type('form')
    .send({ grant_type: TOKEN_EXCHANGE, subject_token: subjectToken, subject_token_type: ACCESS_TOKEN_TYPE, ...fields })
}

function refresh(refreshToken: string) {
  return request(testApp.app.getHttpServer())
    .post('/api/v1/auth/token')
    .type('form')
    .send({ grant_type: 'refresh_token', refresh_token: refreshToken })
}

function currentUser(accessToken: string) {
  return request(testApp.app.getHttpServer())
    .get('/api/v1/users/current')
    .set('Authorization', `Bearer ${accessToken}`)
}

function tokenFor(sub: string, options: Record<string, unknown> = {}) {
  return issuer.mintForMediaServer({ instanceId, sub, ...options })
}

async function signIn(sub: string = OWNER_CLOUD_ID) {
  const res = await exchange(await tokenFor(sub)).expect(200)
  return res.body as { access_token: string, refresh_token: string }
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Token Exchange Server', theme: 'dark', sendAnonymousUsageData: false })

  await claimServerAsOwner(testApp)

  instanceId = await testApp.moduleRef.get(DatabaseService).getOption(OPTIONS.INSTANCE_ID.name) as string
  userRepository = testApp.moduleRef.get(getRepositoryToken(User))
  refreshTokenRepository = testApp.moduleRef.get(getRepositoryToken(SessionRefreshToken))
  issuer = await startCloudOAuthIssuer()
}, 90000)

beforeEach(() => {
  cloudDown = false
  stub = installCloudStub((call) => (cloudDown ? undefined : issuer.answer(call)))
})

afterEach(() => {
  stub.restore()
})

afterAll(async () => {
  await destroyTestApp(testApp)
})

// Runs first, while the server has never seen the cloud's keys
describe('before the server has ever fetched the cloud signing keys', () => {
  it('answers 503 rather than refusing the token when the cloud cannot be reached', async () => {
    cloudDown = true

    const res = await exchange(await tokenFor(OWNER_CLOUD_ID)).expect(503)

    expect(res.body.error).toBe('temporarily_unavailable')
  })
})

describe('exchanging a cloud access token', () => {
  it('answers with a session of this server in the RFC 8693 shape', async () => {
    const res = await exchange(await tokenFor(OWNER_CLOUD_ID)).expect(200)

    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.body).toMatchObject({
      issued_token_type: ACCESS_TOKEN_TYPE,
      token_type: 'Bearer',
      expires_in: 900,
      user: { cardinalId: OWNER_CLOUD_ID },
    })
    expect(res.body.access_token).toEqual(expect.any(String))
    expect(res.body.refresh_token).toMatch(/^cms_rt_/)
    expect(res.headers['set-cookie']).toBeUndefined()
  })

  it('needs no cardinal-app header and no cloud sign-in token to use the session', async () => {
    const { access_token } = await signIn()

    const res = await currentUser(access_token).expect(200)

    expect(res.body.localUser.cardinalId).toBe(OWNER_CLOUD_ID)
  })

  it('stores the refresh token hashed', async () => {
    const { refresh_token } = await signIn()

    expect(await refreshTokenRepository.findOneBy({ tokenHash: refresh_token })).toBeNull()
    expect(await refreshTokenRepository.findOneBy({ tokenHash: hashRefreshToken(refresh_token) })).not.toBeNull()
  })

  it('redeems each cloud token once', async () => {
    const token = await tokenFor(OWNER_CLOUD_ID)
    await exchange(token).expect(200)

    const res = await exchange(token).expect(400)

    expect(res.body.error).toBe('invalid_grant')
  })

  it('refuses a token issued for another Media Server', async () => {
    const token = await tokenFor(OWNER_CLOUD_ID, { audience: [mediaServerResourceFor(OTHER_INSTANCE_ID)] })

    const res = await exchange(token).expect(401)

    expect(res.body.error).toBe('invalid_grant')
  })

  it('refuses an expired token', async () => {
    await exchange(await tokenFor(OWNER_CLOUD_ID, { expiresInSec: -120 })).expect(401)
  })

  it('refuses a Cardinal sign-in token, which is not an OAuth access token', async () => {
    await exchange(buildOwnerCloudJWT()).expect(401)
  })

  it('refuses a token not issued to one of Cardinal\'s own apps', async () => {
    await exchange(await tokenFor(OWNER_CLOUD_ID, { firstParty: false })).expect(400)
    await exchange(await tokenFor(OWNER_CLOUD_ID, { firstParty: undefined })).expect(400)
  })

  it('refuses a token that carries neither music nor video', async () => {
    const res = await exchange(await tokenFor(OWNER_CLOUD_ID, { scope: 'openid' })).expect(400)

    expect(res.body.error).toBe('invalid_grant')
  })

  it('refuses a token without a jti, which could never be redeemed only once', async () => {
    await exchange(await tokenFor(OWNER_CLOUD_ID, { jti: null })).expect(400)
  })
})

describe('a Cardinal account the server has never seen', () => {
  let claimSpy: jest.SpyInstance

  beforeEach(() => {
    claimSpy = jest.spyOn(testApp.moduleRef.get(CloudInvitationService), 'claim')
  })

  afterEach(async () => {
    claimSpy.mockRestore()
    await testApp.moduleRef.get(SettingsService).set(CardinalApp.ADMIN, { cloud_accounts_can_join: true })
  })

  it('joins with the role its invitation grants, and uses the session with no cloud profile cached', async () => {
    const joinerId = '0b7f1d52-55c4-4a8e-8a5b-6c1f2e3d4a5b'
    claimSpy.mockResolvedValue({ role: 'cinema_user' })

    const res = await exchange(await tokenFor(joinerId)).expect(200)

    expect(claimSpy).toHaveBeenCalledWith(joinerId)
    const joined = await testApp.moduleRef.get(UserService).getUserByCardinalId(joinerId)
    expect(joined.roles.map((assignment) => assignment.role)).toEqual(['cinema_user'])
    expect(joined.cachedCloudUser).toBeNull()

    await currentUser(res.body.access_token).expect(200)
  })

  it('is refused when the server is not accepting new Cardinal accounts', async () => {
    const joinerId = '1c8e2e63-66d5-4b9f-9b6c-7d2f3e4a5b6c'
    await testApp.moduleRef.get(SettingsService).set(CardinalApp.ADMIN, { cloud_accounts_can_join: false })

    const res = await exchange(await tokenFor(joinerId)).expect(400)

    expect(res.body).toEqual({ error: 'invalid_grant', error_description: 'This server isn\'t accepting new Cardinal accounts right now.' })
    expect(claimSpy).not.toHaveBeenCalled()
    expect(await userRepository.findOneBy({ cardinalId: joinerId })).toBeNull()
  })

  it('is refused when its role cannot use Cinema', async () => {
    const joinerId = '2d9f3f74-77e6-4c0a-8c7d-8e3a4f5b6c7d'
    claimSpy.mockResolvedValue({ role: 'music_user' })

    const res = await exchange(await tokenFor(joinerId)).expect(400)

    expect(res.body).toEqual({ error: 'invalid_grant', error_description: 'Your account on this server isn\'t allowed to use this app. Ask the server\'s owner to change your role.' })
  })

  it('joins with a music token when its role can use Music', async () => {
    const joinerId = '6a2c71b8-0e3d-4f5a-9b1c-2d3e4f5a6b7c'
    claimSpy.mockResolvedValue({ role: 'music_user' })

    const res = await exchange(await tokenFor(joinerId, { scope: 'music' })).expect(200)

    await currentUser(res.body.access_token).expect(200)
  })

  it('is refused a music token when its role cannot use Music', async () => {
    const joinerId = '7b3d82c9-1f4e-4a6b-8c2d-3e4f5a6b7c8d'
    claimSpy.mockResolvedValue({ role: 'cinema_user' })

    await exchange(await tokenFor(joinerId, { scope: 'music' })).expect(400)
  })

  it('is refused, without spending an invitation, when no seat is free', async () => {
    const joinerId = '8c4e93da-2a5f-4b7c-9d3e-4f5a6b7c8d9e'
    const userService = testApp.moduleRef.get(UserService)
    const seated = await testApp.moduleRef.get(SeatsService).countSeatedUsers()
    const subscription = await userService.getServerOwnerSubscription()
    const subscriptionSpy = jest.spyOn(userService, 'getServerOwnerSubscription')
      .mockResolvedValue({ ...subscription, provides: { ...subscription.provides, seats: seated } })

    try {
      const res = await exchange(await tokenFor(joinerId)).expect(400)

      expect(res.body).toEqual({ error: 'invalid_grant', error_description: 'This server has no free seats for another Cardinal account. Ask its owner to free one up.' })
      expect(claimSpy).not.toHaveBeenCalled()
      expect(await userRepository.findOneBy({ cardinalId: joinerId })).toBeNull()
    } finally {
      subscriptionSpy.mockRestore()
    }
  })

  it('is refused when the account holds no invitation', async () => {
    const joinerId = '9d5fa4eb-3b6a-4c8d-8e4f-5a6b7c8d9e0f'
    claimSpy.mockRejectedValue(new CloudInvitationError('none', true, 404, 'no_valid_invitation'))

    const res = await exchange(await tokenFor(joinerId)).expect(400)

    expect(res.body).toEqual({ error: 'invalid_grant', error_description: 'You need an invitation from this server\'s owner to join it.' })
    expect(await userRepository.findOneBy({ cardinalId: joinerId })).toBeNull()
  })

  it('answers 503 when the cloud cannot be reached to claim the invitation', async () => {
    const joinerId = 'ae60b5fc-4c7b-4d9e-9f50-6b7c8d9e0f1a'
    claimSpy.mockRejectedValue(new CloudInvitationError('The Cardinal cloud could not be reached.', false))

    const res = await exchange(await tokenFor(joinerId)).expect(503)

    expect(res.body.error).toBe('temporarily_unavailable')
    expect(await userRepository.findOneBy({ cardinalId: joinerId })).toBeNull()
  })

  it('rolls the account back, and says so in the log, when it cannot be written after the claim', async () => {
    const joinerId = 'bf71c60d-5d8c-4eaf-8a61-7c8d9e0f1a2b'
    claimSpy.mockResolvedValue({ role: 'cinema_user' })
    const assignSpy = jest.spyOn(testApp.moduleRef.get(RBACService), 'assignRole')
      .mockRejectedValueOnce(new Error('SQLITE_CONSTRAINT: role_assignment'))
    const errorSpy = jest.spyOn(Logger, 'error')

    try {
      const res = await exchange(await tokenFor(joinerId)).expect(400)

      expect(res.body).toEqual({ error: 'invalid_grant', error_description: 'Your invitation was used, but your account couldn\'t be created. Ask the owner for a new invitation.' })
      expect(await userRepository.findOneBy({ cardinalId: joinerId })).toBeNull()
      expect(errorSpy.mock.calls.some(([message]) => String(message).includes(joinerId))).toBe(true)
    } finally {
      assignSpy.mockRestore()
      errorSpy.mockRestore()
    }
  })

  it('does not echo an error that is not a refusal', async () => {
    const joinerId = 'c082d71e-6e9d-4fb0-9b72-8d9e0f1a2b3c'
    const countSpy = jest.spyOn(testApp.moduleRef.get(SeatsService), 'countSeatedUsers')
      .mockRejectedValue(new Error('SQLITE_ERROR: no such table: user'))

    try {
      const res = await exchange(await tokenFor(joinerId)).expect(400)

      expect(res.body.error).toBe('invalid_grant')
      expect(JSON.stringify(res.body)).not.toContain('SQLITE')
    } finally {
      countSpy.mockRestore()
    }
  })

  it('caches the cloud profile when the account later signs in to a web app', async () => {
    const joinerId = 'd193e82f-7fa0-4ac1-8c83-9e0f1a2b3c4d'
    claimSpy.mockResolvedValue({ role: 'cinema_user' })
    await exchange(await tokenFor(joinerId)).expect(200)

    const lookup = jest.spyOn(testApp.moduleRef.get(CloudUserService), 'getCardinalCloudUser')
      .mockResolvedValue({ userId: joinerId, role: 'active', confirmedEmail: true, subscription: 'free' })
    const cloudJWT = buildOwnerCloudJWT(joinerId)

    try {
      const login = await request(testApp.app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('cardinal-app', 'cinema')
        .send({ cardinalJWT: cloudJWT })
        .expect(201)

      expect(login.body.cloudUser).toMatchObject({ userId: joinerId })

      await request(testApp.app.getHttpServer())
        .get('/api/v1/users/current')
        .set('Authorization', `Bearer ${login.body.JWT}`)
        .set('CardinalTolkien', cloudJWT)
        .expect(200)
    } finally {
      lookup.mockResolvedValue({ userId: OWNER_CLOUD_ID, role: 'active', confirmedEmail: true, subscription: 'pro' })
      // Frees the seat, which the suites below still need
      await userRepository.delete({ cardinalId: joinerId })
    }
  })
})

describe('refreshing', () => {
  it('rotates the refresh token and issues a new access token', async () => {
    const first = await signIn()

    const res = await refresh(first.refresh_token).expect(200)

    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.body).toMatchObject({ token_type: 'Bearer', expires_in: 900 })
    expect(res.body.refresh_token).toMatch(/^cms_rt_/)
    expect(res.body.refresh_token).not.toBe(first.refresh_token)
    await currentUser(res.body.access_token).expect(200)
  })

  it('lets a client that lost the answer retry once, replacing the unused successor', async () => {
    const first = await signIn()
    await refresh(first.refresh_token).expect(200)

    const retried = (await refresh(first.refresh_token).expect(200)).body.refresh_token

    await refresh(retried).expect(200)
  })

  // Whoever presents the withdrawn successor holds a copy the client did not mean to share
  it('ends the whole session when the successor a retry replaced comes back', async () => {
    const first = await signIn()
    const lost = (await refresh(first.refresh_token).expect(200)).body.refresh_token
    const retried = (await refresh(first.refresh_token).expect(200)).body.refresh_token

    await refresh(lost).expect(400)

    await refresh(retried).expect(400)
  })

  it('ends the whole session when a replaced token comes back after its successor was used', async () => {
    const first = await signIn()
    const second = (await refresh(first.refresh_token).expect(200)).body.refresh_token
    const third = (await refresh(second).expect(200)).body.refresh_token

    const res = await refresh(first.refresh_token).expect(400)

    expect(res.body.error).toBe('invalid_grant')
    await refresh(third).expect(400)
  })

  it('refuses a refresh token past its expiry', async () => {
    const { refresh_token } = await signIn()
    await refreshTokenRepository.update(
      { tokenHash: hashRefreshToken(refresh_token) },
      { expiresAt: new Date(Date.now() - 1000) },
    )

    await refresh(refresh_token).expect(400)
  })

  it('lasts no longer than the Session timeout setting', async () => {
    const settingsService = testApp.moduleRef.get(SettingsService)
    await settingsService.set(CardinalApp.ADMIN, { inactive_session_timeout: '1h' })

    try {
      const { refresh_token } = await signIn()
      const stored = await refreshTokenRepository.findOneBy({ tokenHash: hashRefreshToken(refresh_token) })

      expect(stored.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(60 * 60 * 1000)
      expect(stored.expiresAt.getTime() - Date.now()).toBeGreaterThan(59 * 60 * 1000)
    } finally {
      await settingsService.set(CardinalApp.ADMIN, { inactive_session_timeout: '7d' })
    }
  })

  it('ends the session when the account is disabled', async () => {
    const joinerId = '3e0a4085-88f7-4d1b-9d8e-9f4b5a6c7d8e'
    const claimSpy = jest.spyOn(testApp.moduleRef.get(CloudInvitationService), 'claim').mockResolvedValue({ role: 'cinema_user' })
    const { refresh_token } = await signIn(joinerId)
    claimSpy.mockRestore()

    await userRepository.update({ cardinalId: joinerId }, { enabled: false })

    await refresh(refresh_token).expect(400)
  })

  it('refuses a refresh token it never issued', async () => {
    const res = await refresh('cms_rt_not-a-real-token').expect(400)

    expect(res.body.error).toBe('invalid_grant')
  })
})

describe('malformed requests', () => {
  it('names an unknown grant type', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/auth/token')
      .type('form')
      .send({ grant_type: 'password', username: 'a', password: 'b' })
      .expect(400)

    expect(res.body.error).toBe('unsupported_grant_type')
  })

  it('asks for a grant type when there is none', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/auth/token')
      .type('form')
      .send({})
      .expect(400)

    expect(res.body.error).toBe('invalid_request')
  })

  it('asks for the subject token', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/auth/token')
      .type('form')
      .send({ grant_type: TOKEN_EXCHANGE, subject_token_type: ACCESS_TOKEN_TYPE })
      .expect(400)

    expect(res.body.error).toBe('invalid_request')
  })

  it('accepts only access tokens as the subject token', async () => {
    const res = await exchange(await tokenFor(OWNER_CLOUD_ID), { subject_token_type: 'urn:ietf:params:oauth:token-type:id_token' })
      .expect(400)

    expect(res.body.error).toBe('invalid_request')
  })

  it('asks for the refresh token', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/auth/token')
      .type('form')
      .send({ grant_type: 'refresh_token' })
      .expect(400)

    expect(res.body.error).toBe('invalid_request')
  })
})
