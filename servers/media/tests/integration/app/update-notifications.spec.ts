import * as request from 'supertest'
import { getRepositoryToken } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { createTestApp, destroyTestApp, TestApp } from '../../helpers/create-app'
import { AppService } from '../../../src/modules/app/app.service'
import { UserService } from '../../../src/modules/user/user.service'
import { Notification } from '../../../src/modules/notification/notification.entity'
import { NotificationType } from '../../../src/modules/notification/types'
import { User } from '../../../src/modules/user/user.entity'

/* eslint-disable turbo/no-undeclared-env-vars */

let testApp: TestApp
let appService: AppService
let notificationRepository: Repository<Notification>
let guestUser: User
let listenerUser: User
let fetchSpy: jest.SpyInstance

const LATEST_VERSION = '9.9.9'
const RELEASED_AT = 'Mon Jan 01 2024 00:00:00 GMT+0000'

const originalReleaseChannel = process.env.RELEASE_CHANNEL
const originalVersion = process.env.npm_package_version

const notificationsFor = (user: User) => notificationRepository.find({
  where: { user: { id: user.id } },
})

beforeAll(async () => {
  testApp = await createTestApp()

  await request(testApp.app.getHttpServer())
    .post('/api/v1/setup')
    .send({ serverName: 'Update Notifications Test Server', theme: 'dark', sendAnonymousUsageData: false })

  const userService = testApp.moduleRef.get(UserService)
  appService = testApp.moduleRef.get(AppService)
  notificationRepository = testApp.moduleRef.get(getRepositoryToken(Notification))

  // The guest account is created with the administrator role
  guestUser = await userService.getGuestAccount()

  listenerUser = await userService.createUser({
    dto: { username: 'update-listener', password: 'somepassword', role: 'music_user' },
  })
}, 90000)

afterAll(async () => {
  process.env.RELEASE_CHANNEL = originalReleaseChannel
  process.env.npm_package_version = originalVersion
  await destroyTestApp(testApp)
})

beforeEach(async () => {
  process.env.RELEASE_CHANNEL = 'stable'
  process.env.npm_package_version = '0.0.1'

  fetchSpy = jest.spyOn(global, 'fetch' as never) as unknown as jest.SpyInstance
  fetchSpy.mockImplementation(async (url: unknown) => {
    if (String(url).endsWith('/releases/cardinal-media-server/latest')) {
      return {
        ok: true,
        json: async () => ({ channels: { stable: { version: LATEST_VERSION, releasedAt: RELEASED_AT } } }),
      } as unknown as Response
    }

    return { ok: false, json: async () => ({}) } as unknown as Response
  })

  await notificationRepository.clear()
})

afterEach(() => {
  fetchSpy?.mockRestore()
})

describe('checking for updates', () => {
  it('writes one notification for the users who can install the update', async () => {
    const age = await appService.checkForUpdates()

    expect(age.updateIsAvailable).toBe(true)

    const [notification, ...rest] = await notificationsFor(guestUser)
    expect(rest).toHaveLength(0)
    expect(notification.type).toBe(NotificationType.UPDATE_AVAILABLE)
    expect(notification.dedupKey).toBe(LATEST_VERSION)
    expect(notification.params).toEqual({
      version: LATEST_VERSION,
      releasedAt: RELEASED_AT,
      daysBehind: age.daysBehindLatestVersion,
      channel: 'stable',
    })
    expect(notification.readAt).toBeNull()

    expect(await notificationsFor(listenerUser)).toHaveLength(0)
  })

  it('does not resurface a version the user has already read', async () => {
    await appService.checkForUpdates()

    const [notification] = await notificationsFor(guestUser)
    notification.readAt = new Date()
    await notificationRepository.save(notification)

    await appService.checkForUpdates()

    const after = await notificationsFor(guestUser)
    expect(after).toHaveLength(1)
    expect(after[0].readAt).not.toBeNull()
  })

  it('writes nothing when the installation is already on the latest version', async () => {
    process.env.npm_package_version = LATEST_VERSION

    const age = await appService.checkForUpdates()

    expect(age.updateIsAvailable).toBe(false)
    expect(await notificationsFor(guestUser)).toHaveLength(0)
  })
})
