import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'

/*
  The queue type strings are the wire format, the stored column values, and — since the DTO and
  entity are typed with TS enums — the values the generated OpenAPI spec advertises. Renaming one
  in TypeScript would regenerate the spec to match itself while breaking every stored row and
  every client, so each value is exercised against a running server here.

  These live in their own spec because creating dynamic queues leaves background refill work
  behind, which starves the unrelated tests that share an app in playback-queues.spec.ts.
*/

let testApp: TestApp
let authToken: string

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Queue Type Values Test Server', theme: 'dark', sendAnonymousUsageData: false })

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

describe('playback queue type values', () => {
  it.each(['static', 'dynamic'])('accepts %s as a queue type', async (type) => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${authToken}`)
      .send(type === 'dynamic' ? { type, dynamicType: 'true_shuffle' } : { type })
      .expect(201)

    expect(res.body.type).toBe(type)
  })

  /*
    encore and undertow refuse to be created without a seed. The 400 names the type, which is
    what proves the value was recognized rather than rejected as an unknown queue type.
  */
  it.each(['encore', 'undertow'])('recognizes the seed-requiring %s type', async (dynamicType) => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ type: 'dynamic', dynamicType })
      .expect(400)

    expect(JSON.stringify(res.body.message)).toContain(dynamicType)
  })

  /*
    A seed that does not exist is a 404 from the lookup, which only runs once the seed media type
    itself has been accepted. An unrecognized seedMediaType would be a 400 from @IsIn instead.
  */
  it.each(['music_release', 'music_artist'])('accepts %s as a seed media type', async (seedMediaType) => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ type: 'dynamic', dynamicType: 'house_mix', seedMediaType, seedMediaId: 'does-not-exist' })

    expect(res.status).toBe(404)
  })

  it('still rejects an unknown seed media type at the validation layer', async () => {
    const res = await request(testApp.app.getHttpServer())
      .post('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ type: 'dynamic', dynamicType: 'house_mix', seedMediaType: 'music_playlist', seedMediaId: 'x' })

    expect(res.status).toBe(400)
  })
})
