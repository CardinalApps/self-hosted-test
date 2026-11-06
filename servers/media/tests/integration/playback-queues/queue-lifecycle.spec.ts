import * as request from 'supertest'
import { Logger } from '@nestjs/common'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/server-owner'
import { UserService } from '../../../src/modules/user/user.service'
import { EventService } from '../../../src/modules/event/event.service'
import { MusicHistory } from '../../../src/modules/music-history/music-history.entity'
import { PlaybackQueue } from '../../../src/modules/playback-queue/playback-queue.entity'
import { PlaybackQueueItem } from '../../../src/modules/playback-queue/playback-queue-item.entity'
import { StaticPlayback } from '../../../src/modules/playback-queue/static-playback-queue.service'

let testApp: TestApp
let guestToken: string

const createStaticQueue = async (mediaIds: string[]) => {
  const res = await request(testApp.app.getHttpServer())
    .post('/api/v1/playback-queues')
    .set('Authorization', `Bearer ${guestToken}`)
    .send({
      type: 'static',
      staticItems: mediaIds.map((mediaId) => ({ mediaId, mediaType: 'music_track' })),
    })
    .expect(201)

  return res.body
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Queue Lifecycle Test Server', theme: 'dark', sendAnonymousUsageData: false })

  guestToken = await loginAsGuest(testApp)
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

describe('DELETE /playback-queues/:id', () => {
  it('deletes a queue with items, its items, and keeps the history that pointed at them', async () => {
    const queue = await createStaticQueue(['track-a', 'track-b'])

    const itemRepository: Repository<PlaybackQueueItem> = testApp.moduleRef.get(getRepositoryToken(PlaybackQueueItem))
    const historyRepository: Repository<MusicHistory> = testApp.moduleRef.get(getRepositoryToken(MusicHistory))
    const guest = await testApp.moduleRef.get(UserService).getGuestAccount()

    const playedItem = await itemRepository.findOneOrFail({ where: { queue: { queueId: queue.queueId }, mediaId: 'track-a' } })
    const history = await historyRepository.save({ progress: 0.5, queueItem: playedItem, user: guest })

    const res = await request(testApp.app.getHttpServer())
      .delete(`/api/v1/playback-queues/${queue.queueId}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    expect(res.text).toBe('true')
    expect(await itemRepository.count({ where: { queue: { queueId: queue.queueId } } })).toBe(0)

    const keptHistory = await historyRepository.findOne({ where: { id: history.id }, relations: { queueItem: true } })
    expect(keptHistory).not.toBeNull()
    expect(keptHistory.queueItem).toBeNull()
  })
})

describe('POST /playback-queues', () => {
  it('rejects an unknown queue type', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ type: 'circular' })
      .expect(400)
  })

  it('rejects an unknown dynamic queue type', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ type: 'dynamic', dynamicType: 'jukebox' })
      .expect(400)
  })

  it('rejects a dynamic queue without a dynamic type', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/playback-queues')
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ type: 'dynamic' })
      .expect(400)
  })

  it('answers an error, not an empty success, when the queue cannot be saved', async () => {
    const queueRepository: Repository<PlaybackQueue> = testApp.moduleRef.get(getRepositoryToken(PlaybackQueue))
    const save = jest.spyOn(queueRepository, 'save').mockRejectedValueOnce(new Error('disk full'))

    try {
      await request(testApp.app.getHttpServer())
        .post('/api/v1/playback-queues')
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ type: 'static', staticItems: [{ mediaId: 'track-a', mediaType: 'music_track' }] })
        .expect(500)
    } finally {
      save.mockRestore()
    }
  })

  it('removes the half-made queue when its items cannot be added', async () => {
    const queueRepository: Repository<PlaybackQueue> = testApp.moduleRef.get(getRepositoryToken(PlaybackQueue))
    const queuesBefore = await queueRepository.count()
    const init = jest.spyOn(testApp.moduleRef.get(StaticPlayback), 'initStaticQueue').mockRejectedValueOnce(new Error('disk full'))

    try {
      await request(testApp.app.getHttpServer())
        .post('/api/v1/playback-queues')
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ type: 'static', staticItems: [{ mediaId: 'track-a', mediaType: 'music_track' }] })
        .expect(500)
    } finally {
      init.mockRestore()
    }

    expect(await queueRepository.count()).toBe(queuesBefore)
  })

  it('still answers an error when removing the half-made queue fails too', async () => {
    const queueRepository: Repository<PlaybackQueue> = testApp.moduleRef.get(getRepositoryToken(PlaybackQueue))
    const init = jest.spyOn(testApp.moduleRef.get(StaticPlayback), 'initStaticQueue').mockRejectedValueOnce(new Error('disk full'))
    const cleanupError = new Error('locked')
    const remove = jest.spyOn(queueRepository, 'delete').mockRejectedValueOnce(cleanupError)
    const logError = jest.spyOn(Logger, 'error').mockImplementation(() => undefined)

    try {
      await request(testApp.app.getHttpServer())
        .post('/api/v1/playback-queues')
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ type: 'static', staticItems: [{ mediaId: 'track-a', mediaType: 'music_track' }] })
        .expect(500)

      expect(logError).toHaveBeenCalledWith(cleanupError, 'Playback')
    } finally {
      init.mockRestore()
      remove.mockRestore()
      logError.mockRestore()
    }
  })
})

describe('GET /playback-queues/:id', () => {
  it('returns the items in position order after a move', async () => {
    const queue = await createStaticQueue(['track-a', 'track-b', 'track-c'])
    const [itemA, , itemC] = queue.items

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/playback-queues/${queue.queueId}/items/${itemA.queueItemId}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ afterQueueItemId: itemC.queueItemId })
      .expect(200)

    const res = await request(testApp.app.getHttpServer())
      .get(`/api/v1/playback-queues/${queue.queueId}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    expect(res.body.items.map((item) => item.mediaId)).toEqual(['track-b', 'track-c', 'track-a'])
  })
})

describe('POST /playback-queues/:id/extend', () => {
  it('tells the owner\'s clients when explicit items are added', async () => {
    const queue = await createStaticQueue(['track-a'])
    const emitToUser = jest.spyOn(testApp.moduleRef.get(EventService), 'emitToUser')

    try {
      await request(testApp.app.getHttpServer())
        .post(`/api/v1/playback-queues/${queue.queueId}/extend`)
        .set('Authorization', `Bearer ${guestToken}`)
        .send({ items: [{ mediaId: 'track-b', mediaType: 'music_track' }], insert: 'end' })
        .expect(201)

      expect(emitToUser).toHaveBeenCalledWith(queue.user.userId, 'playback_queue.extended', {
        queueId: queue.queueId,
        addedCount: 1,
      })
    } finally {
      emitToUser.mockRestore()
    }
  })
})
