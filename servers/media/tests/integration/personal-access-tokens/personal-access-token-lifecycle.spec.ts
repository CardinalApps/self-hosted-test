import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { PERSONAL_ACCESS_TOKEN_PREFIX } from '../../../src/utils/jwt'
import { PAT_ERROR_CODE } from '../../../src/modules/user/pat/types'

let testApp: TestApp
let authToken: string
let adminUserId: string

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Token Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  const guestAccount = await userService.getGuestAccount()
  adminUserId = guestAccount.userId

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

const createToken = async (body: Record<string, unknown>) => {
  return await request(testApp.app.getHttpServer())
    .post(`/api/v1/users/${adminUserId}/personal-access-tokens`)
    .set('Authorization', `Bearer ${authToken}`)
    .send(body)
    .expect(201)
}

// -------------------------------------------------------------------------
// The full lifecycle
// -------------------------------------------------------------------------

describe('the personal access token lifecycle', () => {
  it('goes create, use, list, revoke, refuse', async () => {
    const created = await createToken({ label: 'lifecycle' })
    const secret = created.body.secret

    expect(secret.startsWith(PERSONAL_ACCESS_TOKEN_PREFIX)).toBe(true)
    expect(created.body).toHaveProperty('tokenId')

    // Use it
    const used = await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', secret)
      .expect(200)

    expect(Array.isArray(used.body)).toBe(true)

    // List it
    const listed = await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(listed.body.map((token) => token.tokenId)).toContain(created.body.tokenId)

    // Revoke it
    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/users/${adminUserId}/personal-access-tokens/${created.body.tokenId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    // It is gone from the list
    const relisted = await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    expect(relisted.body.map((token) => token.tokenId)).not.toContain(created.body.tokenId)

    // And it no longer authenticates
    const refused = await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', secret)
      .expect(401)

    expect(refused.body).toMatchObject({ code: PAT_ERROR_CODE.PAT_INVALID })
  })

  it('accepts a token presented behind a Bearer scheme word', async () => {
    const created = await createToken({ label: 'bearer-style' })

    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', `Bearer ${created.body.secret}`)
      .expect(200)
  })

  it('records when a token was last used', async () => {
    const created = await createToken({ label: 'last-used' })

    expect(created.body.lastUsedAt).toBeNull()

    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', created.body.secret)
      .expect(200)

    // The write is fire-and-forget, so give it a moment to land
    await new Promise((resolve) => setTimeout(resolve, 250))

    const listed = await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    const token = listed.body.find((row) => row.tokenId === created.body.tokenId)
    expect(token.lastUsedAt).not.toBeNull()
  })
})

// -------------------------------------------------------------------------
// The secret is shown once and never again
// -------------------------------------------------------------------------

describe('the token secret', () => {
  it('appears exactly once, in the create response', async () => {
    const created = await createToken({ label: 'secret-once' })
    const secret = created.body.secret

    expect(typeof secret).toBe('string')
    expect(JSON.stringify(created.body).split(secret).length - 1).toBe(1)
  })

  it('never appears in a list response, and neither does the hash', async () => {
    const created = await createToken({ label: 'never-again' })

    const listed = await request(testApp.app.getHttpServer())
      .get(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    const body = JSON.stringify(listed.body)

    expect(body).not.toContain(created.body.secret)
    expect(body).not.toContain(PERSONAL_ACCESS_TOKEN_PREFIX)
    expect(body).not.toContain('tokenHash')

    const token = listed.body.find((row) => row.tokenId === created.body.tokenId)
    expect(token).not.toHaveProperty('secret')
    expect(token).not.toHaveProperty('tokenHash')
    expect(token).toHaveProperty('label', 'never-again')
  })
})

// -------------------------------------------------------------------------
// Expiry
// -------------------------------------------------------------------------

describe('token expiry', () => {
  it('refuses an expired token with 401', async () => {
    const created = await createToken({
      label: 'already-expired',
      expiresAt: new Date(Date.now() - 60000).toISOString(),
    })

    const refused = await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', created.body.secret)
      .expect(401)

    expect(refused.body).toMatchObject({ code: PAT_ERROR_CODE.PAT_INVALID })
  })

  it('accepts a token that has not expired yet', async () => {
    const created = await createToken({
      label: 'not-yet',
      expiresAt: new Date(Date.now() + 600000).toISOString(),
    })

    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', created.body.secret)
      .expect(200)
  })

  it('accepts a token with no expiry at all', async () => {
    const created = await createToken({ label: 'forever' })

    expect(created.body.expiresAt).toBeNull()

    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', created.body.secret)
      .expect(200)
  })

  it('rejects an expiry that is not a date', async () => {
    await request(testApp.app.getHttpServer())
      .post(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({ label: 'bad-date', expiresAt: 'whenever' })
      .expect(400)
  })
})

// -------------------------------------------------------------------------
// Unknown tokens and the id contract
// -------------------------------------------------------------------------

describe('unknown credentials', () => {
  it('refuses a token that was never issued, with 401 and never 410', async () => {
    const response = await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .set('Authorization', `${PERSONAL_ACCESS_TOKEN_PREFIX}nosuchtokenwaseverissuedbythisserver00000`)

    expect(response.status).toBe(401)
    expect(response.body).toMatchObject({ code: PAT_ERROR_CODE.PAT_INVALID })
  })

  it('stays anonymous when no credential is presented', async () => {
    await request(testApp.app.getHttpServer())
      .get('/api/v1/libraries')
      .expect(401)
  })

  it('404s when revoking a token that does not exist', async () => {
    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/users/${adminUserId}/personal-access-tokens/00000000-0000-4000-8000-000000000000`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('404s when revoking a token twice', async () => {
    const created = await createToken({ label: 'double-revoke' })

    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/users/${adminUserId}/personal-access-tokens/${created.body.tokenId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200)

    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/users/${adminUserId}/personal-access-tokens/${created.body.tokenId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('404s for tokens on a user that does not exist', async () => {
    await request(testApp.app.getHttpServer())
      .get('/api/v1/users/00000000-0000-4000-8000-000000000000/personal-access-tokens')
      .set('Authorization', `Bearer ${authToken}`)
      .expect(404)
  })

  it('rejects a create with no label', async () => {
    await request(testApp.app.getHttpServer())
      .post(`/api/v1/users/${adminUserId}/personal-access-tokens`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({})
      .expect(400)
  })
})
