import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/server-owner'

let testApp: TestApp
let authToken: string

const trackIds = ['track-a', 'track-b', 'track-c', 'track-d', 'track-e']

const createQueue = async (mediaIds: string[] = trackIds): Promise<string> => {
  const res = await request(testApp.app.getHttpServer())
    .post('/api/v1/playback-queues')
    .set('Authorization', `Bearer ${authToken}`)
    .send({
      type: 'static',
      staticItems: mediaIds.map((mediaId) => ({ mediaId, mediaType: 'music_track' })),
    })
    .expect(201)

  return res.body.queueId
}

const getSlice = async (queueId: string, query: Record<string, unknown>) => {
  const res = await request(testApp.app.getHttpServer())
    .get(`/api/v1/playback-queues/${queueId}/items`)
    .query(query)
    .set('Authorization', `Bearer ${authToken}`)
    .expect(200)

  return res.body[0]
}

const queueItemIdOf = async (queueId: string, mediaId: string): Promise<string> => {
  const items = await getSlice(queueId, { leading: 50, includeCurrentItemInReturn: true })
  return items.find((item) => item.mediaId === mediaId).queueItemId
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Queue Slice Test Server', theme: 'dark', sendAnonymousUsageData: false })

  authToken = await loginAsGuest(testApp)
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

describe('GET /api/v1/playback-queues/:id/items slices', () => {
  it('returns trailing items in playback order', async () => {
    const queueId = await createQueue()
    const currentQueueItemId = await queueItemIdOf(queueId, 'track-e')

    const items = await getSlice(queueId, { currentQueueItemId, trailing: 3, includeCurrentItemInReturn: true })

    expect(items.map((item) => item.mediaId)).toEqual(['track-b', 'track-c', 'track-d', 'track-e'])
  })

  it('returns trailing and leading items around the current item in playback order', async () => {
    const queueId = await createQueue()
    const currentQueueItemId = await queueItemIdOf(queueId, 'track-c')

    const items = await getSlice(queueId, { currentQueueItemId, trailing: 2, leading: 2, includeCurrentItemInReturn: true })

    expect(items.map((item) => item.mediaId)).toEqual(trackIds)
  })

  it('returns only the nearest trailing items when there are more than asked for', async () => {
    const queueId = await createQueue()
    const currentQueueItemId = await queueItemIdOf(queueId, 'track-e')

    const items = await getSlice(queueId, { currentQueueItemId, trailing: 2, includeCurrentItemInReturn: false })

    expect(items.map((item) => item.mediaId)).toEqual(['track-c', 'track-d'])
  })

  it('ignores a currentQueueItemId that belongs to a different queue', async () => {
    const queueId = await createQueue()
    const otherQueueId = await createQueue(['track-v', 'track-w', 'track-x', 'track-y', 'track-z'])
    const foreignQueueItemId = await queueItemIdOf(otherQueueId, 'track-v')

    const items = await getSlice(queueId, {
      currentQueueItemId: foreignQueueItemId,
      leading: 50,
      includeCurrentItemInReturn: true,
    })

    expect(items).toEqual([])
  })
})
