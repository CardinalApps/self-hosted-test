import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { loginAsGuest } from '../../helpers/server-owner'
import { UserService } from '../../../src/modules/user/user.service'
import { EventService } from '../../../src/modules/event/event.service'
import { MusicTrack } from '../../../src/modules/music-track/music-track.entity'
import { MusicHistory } from '../../../src/modules/music-history/music-history.entity'
import { PlaybackQueueEvents } from '../../../src/modules/playback-queue/events'

let testApp: TestApp
let guestToken: string
let guestUserId: string
let otherToken: string
let otherUserId: string
let trackId: string
let histories: Repository<MusicHistory>

const createQueueItem = async (token: string): Promise<string> => {
  const queueRes = await request(testApp.app.getHttpServer())
    .post('/api/v1/playback-queues')
    .set('Authorization', `Bearer ${token}`)
    .send({ type: 'static', staticItems: [{ mediaId: trackId, mediaType: 'music_track' }] })
    .expect(201)

  const itemsRes = await request(testApp.app.getHttpServer())
    .get(`/api/v1/playback-queues/${queueRes.body.queueId}/items`)
    .set('Authorization', `Bearer ${token}`)
    .expect(200)

  return itemsRes.body[0][0].queueItemId
}

const saveHistory = (token: string, queueItemId: string, seconds: number) => {
  return request(testApp.app.getHttpServer())
    .patch('/api/v1/music/history')
    .set('Authorization', `Bearer ${token}`)
    .send({ trackId, seconds, queueItemId })
    .expect(200)
}

const historyFor = (queueItemId: string) => {
  return histories.find({
    where: { queueItem: { queueItemId } },
    relations: { user: true },
  })
}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'History Ownership Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  guestUserId = (await userService.getGuestAccount()).userId
  guestToken = await loginAsGuest(testApp)

  const otherUser = await userService.createUser({
    dto: { username: 'history-owner', password: 'somepassword', role: 'music_user' },
  })
  otherUserId = otherUser.userId

  const otherLogin = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'music')
    .send({ username: 'history-owner', password: 'somepassword' })
    .expect(201)

  otherToken = otherLogin.body.JWT

  const tracks: Repository<MusicTrack> = testApp.moduleRef.get(getRepositoryToken(MusicTrack))
  const track = await tracks.save({
    title: 'Ownership Track',
    trackNumber: 1,
    discNumber: 1,
    duration: 200,
  } as Partial<MusicTrack>)

  trackId = (await tracks.findOne({ where: { id: track.id } })).musicTrackId
  histories = testApp.moduleRef.get(getRepositoryToken(MusicHistory))
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

describe('PATCH /api/v1/music/history', () => {
  it('updates the caller\'s own entry for a queue item instead of adding another', async () => {
    const queueItemId = await createQueueItem(guestToken)

    await saveHistory(guestToken, queueItemId, 10)
    await saveHistory(guestToken, queueItemId, 100)

    const entries = await historyFor(queueItemId)

    expect(entries).toHaveLength(1)
    expect(entries[0].user.userId).toBe(guestUserId)
    expect(entries[0].progress).toBeCloseTo(0.5)
  })

  it('cannot take over another user\'s history entry through their queue item', async () => {
    const queueItemId = await createQueueItem(otherToken)

    await saveHistory(otherToken, queueItemId, 20)
    await saveHistory(guestToken, queueItemId, 180)

    const entries = await historyFor(queueItemId)

    expect(entries).toHaveLength(1)
    expect(entries[0].user.userId).toBe(otherUserId)
    expect(entries[0].progress).toBeCloseTo(0.1)

    const otherHistory = await request(testApp.app.getHttpServer())
      .get('/api/v1/music/history')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200)

    expect(otherHistory.body[1]).toBe(1)
  })

  it('does not link the caller\'s entry to another user\'s queue item', async () => {
    const queueItemId = await createQueueItem(otherToken)

    await saveHistory(guestToken, queueItemId, 30)

    expect(await historyFor(queueItemId)).toHaveLength(0)
  })

  it('does not report another user\'s queue item as played', async () => {
    const queueItemId = await createQueueItem(otherToken)
    const emit = jest.spyOn(testApp.moduleRef.get(EventService), 'emitPrivate')

    await saveHistory(guestToken, queueItemId, 30)

    expect(emit).not.toHaveBeenCalledWith(PlaybackQueueEvents.ITEM_PLAYED, { queueItemId })

    emit.mockRestore()
  })
})
