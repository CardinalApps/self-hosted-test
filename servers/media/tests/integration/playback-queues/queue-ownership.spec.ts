import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/server-owner'
import { UserService } from '../../../src/modules/user/user.service'

let testApp: TestApp
let guestToken: string
let musicUserToken: string
let musicUserId: string
let newcomerToken: string
let guestQueueId: string
let guestQueueItemIds: string[]

const login = async (username: string): Promise<string> => {
  const res = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'music')
    .send({ username, password: 'somepassword' })
    .expect(201)

  return res.body.JWT
}

const createStaticQueue = async (token: string, mediaIds: string[]): Promise<string> => {
  const res = await request(testApp.app.getHttpServer())
    .post('/api/v1/playback-queues')
    .set('Authorization', `Bearer ${token}`)
    .send({
      type: 'static',
      staticItems: mediaIds.map((mediaId) => ({ mediaId, mediaType: 'music_track' })),
    })
    .expect(201)

  return res.body.queueId
}

const getItems = async (token: string, queueId: string) => {
  const res = await request(testApp.app.getHttpServer())
    .get(`/api/v1/playback-queues/${queueId}/items`)
    .query({ leading: 50, includeCurrentItemInReturn: true })
    .set('Authorization', `Bearer ${token}`)
    .expect(200)

  return res.body[0]
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Queue Ownership Test Server', theme: 'dark', sendAnonymousUsageData: false })

  guestToken = await loginAsGuest(testApp)

  const userService = testApp.moduleRef.get(UserService)

  const musicUser = await userService.createUser({
    dto: { username: 'queue-music-user', password: 'somepassword', role: 'music_user' },
  })
  musicUserId = musicUser.userId
  musicUserToken = await login('queue-music-user')

  await userService.createUser({
    dto: { username: 'queue-newcomer', password: 'somepassword', role: 'newcomer' },
  })
  newcomerToken = await login('queue-newcomer')

  guestQueueId = await createStaticQueue(guestToken, ['track-a', 'track-b', 'track-c'])
  guestQueueItemIds = (await getItems(guestToken, guestQueueId)).map((item) => item.queueItemId)
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

describe('another user\'s queue', () => {
  it('is left out of the queue list', async () => {
    const ownQueueId = await createStaticQueue(musicUserToken, ['track-x'])

    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${musicUserToken}`)
      .expect(200)

    const [queues, count] = res.body
    const queueIds = queues.map((queue) => queue.queueId)

    expect(queueIds).toContain(ownQueueId)
    expect(queueIds).not.toContain(guestQueueId)
    expect(count).toBe(queues.length)
    expect(queues.every((queue) => queue.user.userId === musicUserId)).toBe(true)
  })

  it('returns 404 from GET /:id', () => {
    return request(testApp.app.getHttpServer())
      .get(`/api/v1/playback-queues/${guestQueueId}`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .expect(404)
  })

  it('returns 404 from GET /:id/items', () => {
    return request(testApp.app.getHttpServer())
      .get(`/api/v1/playback-queues/${guestQueueId}/items`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .expect(404)
  })

  it('returns 404 from PATCH /:id/items/:queueItemId and leaves the order alone', async () => {
    const [first, second] = guestQueueItemIds

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/playback-queues/${guestQueueId}/items/${first}`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .send({ afterQueueItemId: second })
      .expect(404)

    const items = await getItems(guestToken, guestQueueId)
    expect(items.map((item) => item.queueItemId)).toEqual(guestQueueItemIds)
  })

  it('returns 404 from POST /:id/extend and adds nothing', async () => {
    await request(testApp.app.getHttpServer())
      .post(`/api/v1/playback-queues/${guestQueueId}/extend`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .send({ items: [{ mediaId: 'track-z', mediaType: 'music_track' }] })
      .expect(404)

    expect(await getItems(guestToken, guestQueueId)).toHaveLength(3)
  })

  it('returns 404 from DELETE /:id and leaves the queue in place', async () => {
    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/playback-queues/${guestQueueId}`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .expect(404)

    await request(testApp.app.getHttpServer())
      .get(`/api/v1/playback-queues/${guestQueueId}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)
  })
})

describe('a music_user', () => {
  it('can create, read, extend and reorder its own queue', async () => {
    const queueId = await createStaticQueue(musicUserToken, ['track-a', 'track-b'])

    await request(testApp.app.getHttpServer())
      .get(`/api/v1/playback-queues/${queueId}`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .expect(200)

    await request(testApp.app.getHttpServer())
      .post(`/api/v1/playback-queues/${queueId}/extend`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .send({ items: [{ mediaId: 'track-c', mediaType: 'music_track' }] })
      .expect(201)

    const [trackA, trackB, trackC] = await getItems(musicUserToken, queueId)

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/playback-queues/${queueId}/items/${trackA.queueItemId}`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .send({ afterQueueItemId: trackC.queueItemId })
      .expect(200)

    const reordered = await getItems(musicUserToken, queueId)
    expect(reordered.map((item) => item.queueItemId))
      .toEqual([trackB.queueItemId, trackC.queueItemId, trackA.queueItemId])
  })

  it('can delete its own queue', async () => {
    const queueId = await createStaticQueue(musicUserToken, [])

    await request(testApp.app.getHttpServer())
      .delete(`/api/v1/playback-queues/${queueId}`)
      .set('Authorization', `Bearer ${musicUserToken}`)
      .expect(200)
  })
})

describe('a newcomer, who cannot play music yet', () => {
  it('cannot list queues', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${newcomerToken}`)
      .expect(403)
  })

  it('cannot create a queue', () => {
    return request(testApp.app.getHttpServer())
      .post('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${newcomerToken}`)
      .send({ type: 'static' })
      .expect(403)
  })
})
