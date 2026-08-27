import * as request from 'supertest'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { UserService } from '../../../src/modules/user/user.service'
import { NotificationService } from '../../../src/modules/notification/notification.service'
import { NotificationType } from '../../../src/modules/notification/types'
import { User } from '../../../src/modules/user/user.entity'

let testApp: TestApp
let notificationService: NotificationService
let guestUser: User
let guestToken: string
let otherUser: User
let otherToken: string

const seeded: Record<string, string> = {}

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Notifications Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  notificationService = testApp.moduleRef.get(NotificationService)

  guestUser = await userService.getGuestAccount()

  const guestLogin = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ userId: guestUser.userId })
    .expect(201)

  guestToken = guestLogin.body.JWT

  otherUser = await userService.createUser({
    dto: { username: 'notifications-other', password: 'somepassword', role: 'administrator' },
  })

  const otherLogin = await request(testApp.app.getHttpServer())
    .post('/api/v1/auth/login')
    .set('cardinal-app', 'admin')
    .send({ username: 'notifications-other', password: 'somepassword' })
    .expect(201)

  otherToken = otherLogin.body.JWT

  for (const key of ['seed-1', 'seed-2', 'seed-3']) {
    const created = await notificationService.notify(guestUser, NotificationType.UPDATE_AVAILABLE, {
      dedupKey: key,
      params: { version: `1.0.0-${key}` },
    })

    seeded[key] = created.notificationId
  }

  await notificationService.notify(otherUser, NotificationType.UPDATE_AVAILABLE, {
    dedupKey: 'other-1',
    params: { version: '9.9.9' },
  })
}, 90000)

afterAll(async () => {
  await destroyTestApp(testApp)
})

// -------------------------------------------------------------------------
// GET /api/v1/notifications
// -------------------------------------------------------------------------

describe('GET /api/v1/notifications', () => {
  it('returns 401 without auth', () => {
    return request(testApp.app.getHttpServer())
      .get('/api/v1/notifications')
      .expect(401)
  })

  it('returns a [notifications, count] tuple of only the current users rows', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    const [items, count] = res.body

    expect(count).toBe(3)
    expect(items).toHaveLength(3)
    expect(items.every((item) => item.type === NotificationType.UPDATE_AVAILABLE)).toBe(true)
    expect(items.map((item) => item.dedupKey).sort()).toEqual(['seed-1', 'seed-2', 'seed-3'])
    expect(items.every((item) => item.readAt === null)).toBe(true)
    expect(items[0].params).toEqual({ version: expect.any(String) })
  })

  it('does not leak another users notifications', async () => {
    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200)

    const [items, count] = res.body

    expect(count).toBe(1)
    expect(items[0].dedupKey).toBe('other-1')
  })

  it('paginates with take and skip', async () => {
    const firstPage = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications?take=2&skip=0')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    expect(firstPage.body[0]).toHaveLength(2)
    expect(firstPage.body[1]).toBe(3)

    const secondPage = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications?take=2&skip=2')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    expect(secondPage.body[0]).toHaveLength(1)
    expect(secondPage.body[1]).toBe(3)

    const firstIds = firstPage.body[0].map((item) => item.notificationId)
    expect(firstIds).not.toContain(secondPage.body[0][0].notificationId)
  })
})

// -------------------------------------------------------------------------
// PATCH /api/v1/notifications/:notificationId
// -------------------------------------------------------------------------

describe('PATCH /api/v1/notifications/:notificationId', () => {
  it('returns 401 without auth', () => {
    return request(testApp.app.getHttpServer())
      .patch(`/api/v1/notifications/${seeded['seed-1']}`)
      .send({ read: true })
      .expect(401)
  })

  it('returns 400 when read is missing', () => {
    return request(testApp.app.getHttpServer())
      .patch(`/api/v1/notifications/${seeded['seed-1']}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({})
      .expect(400)
  })

  it('returns 404 for a notification belonging to another user', () => {
    return request(testApp.app.getHttpServer())
      .patch(`/api/v1/notifications/${seeded['seed-1']}`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ read: true })
      .expect(404)
  })

  it('marks a notification read and then unread again', async () => {
    const read = await request(testApp.app.getHttpServer())
      .patch(`/api/v1/notifications/${seeded['seed-1']}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ read: true })
      .expect(200)

    expect(read.body.readAt).not.toBeNull()

    const unreadOnly = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    expect(unreadOnly.body[1]).toBe(2)
    expect(unreadOnly.body[0].map((item) => item.dedupKey)).not.toContain('seed-1')

    const unread = await request(testApp.app.getHttpServer())
      .patch(`/api/v1/notifications/${seeded['seed-1']}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ read: false })
      .expect(200)

    expect(unread.body.readAt).toBeNull()

    const allUnread = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications?unreadOnly=true')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    expect(allUnread.body[1]).toBe(3)
  })
})

// -------------------------------------------------------------------------
// Notify-once semantics
// -------------------------------------------------------------------------

describe('NotificationService.notify', () => {
  it('creates one row per (user, type, dedupKey) and preserves the read state', async () => {
    const first = await notificationService.notify(guestUser, NotificationType.UPDATE_AVAILABLE, {
      dedupKey: 'dedup-once',
      params: { version: '2.0.0' },
    })

    await request(testApp.app.getHttpServer())
      .patch(`/api/v1/notifications/${first.notificationId}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ read: true })
      .expect(200)

    const second = await notificationService.notify(guestUser, NotificationType.UPDATE_AVAILABLE, {
      dedupKey: 'dedup-once',
      params: { version: '2.0.0' },
    })

    expect(second.notificationId).toBe(first.notificationId)
    expect(second.readAt).not.toBeNull()

    const res = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications?take=50')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    const matches = res.body[0].filter((item) => item.dedupKey === 'dedup-once')
    expect(matches).toHaveLength(1)
  })

  it('keys rows to the user, so the same dedupKey creates a row per user', async () => {
    const forGuest = await notificationService.notify(guestUser, NotificationType.UPDATE_AVAILABLE, {
      dedupKey: 'shared-key',
    })
    const forOther = await notificationService.notify(otherUser, NotificationType.UPDATE_AVAILABLE, {
      dedupKey: 'shared-key',
    })

    expect(forGuest.notificationId).not.toBe(forOther.notificationId)
  })
})

// -------------------------------------------------------------------------
// POST /api/v1/notifications/read-all
// -------------------------------------------------------------------------

describe('POST /api/v1/notifications/read-all', () => {
  it('returns 401 without auth', () => {
    return request(testApp.app.getHttpServer())
      .post('/api/v1/notifications/read-all')
      .expect(401)
  })

  it('marks every one of the current users notifications read, and nobody elses', async () => {
    await request(testApp.app.getHttpServer())
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(201)

    const guestUnread = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications?unreadOnly=true&take=50')
      .set('Authorization', `Bearer ${guestToken}`)
      .expect(200)

    expect(guestUnread.body[1]).toBe(0)

    const otherUnread = await request(testApp.app.getHttpServer())
      .get('/api/v1/notifications?unreadOnly=true&take=50')
      .set('Authorization', `Bearer ${otherToken}`)
      .expect(200)

    expect(otherUnread.body[1]).toBe(2)
  })
})
