jest.mock('../../utils/cloud', () => ({
  websiteAPI: jest.fn(),
}))

import { websiteAPI } from '../../utils/cloud'

import { AppService } from './app.service'
import { NotificationType } from '../notification/types'
import { User } from '../user/user.entity'
import { RoleAssignment } from '../rbac/role-assignment.entity'

const websiteAPIMock = websiteAPI as jest.Mock

const user = (id: number): User => ({ id, userId: `user-${id}` } as User)

const RELEASED_AT = 'Mon Jan 01 2024 00:00:00 GMT+0000'

/**
 * Builds a service with only the dependencies that the update check touches.
 */
const createService = (assignmentsByRole: Record<string, RoleAssignment[]>) => {
  const databaseService = {
    getOption: jest.fn().mockResolvedValue(null),
    saveOption: jest.fn().mockResolvedValue(undefined),
  }
  const rbacService = {
    getRoleAssignments: jest.fn(async (role: string) => assignmentsByRole[role] ?? []),
  }
  const notificationService = {
    notify: jest.fn().mockResolvedValue(undefined),
  }

  const service = Object.create(AppService.prototype) as AppService
  Object.assign(service, { databaseService, rbacService, notificationService })

  return { service, databaseService, rbacService, notificationService }
}

/* eslint-disable turbo/no-undeclared-env-vars */
describe('AppService.checkForUpdates', () => {
  const originalReleaseChannel = process.env.RELEASE_CHANNEL
  const originalVersion = process.env.npm_package_version

  beforeEach(() => {
    jest.clearAllMocks()
    process.env.RELEASE_CHANNEL = 'stable'
    process.env.npm_package_version = '1.0.0'
    websiteAPIMock.mockResolvedValue({
      channels: {
        stable: { version: '1.2.3', releasedAt: RELEASED_AT },
      },
    })
  })

  afterAll(() => {
    process.env.RELEASE_CHANNEL = originalReleaseChannel
    process.env.npm_package_version = originalVersion
  })

  it('notifies every user who can act on the update, once per version', async () => {
    const owner = user(1)
    const admin = user(2)
    const { service, notificationService } = createService({
      owner: [{ user: owner } as RoleAssignment],
      administrator: [{ user: admin } as RoleAssignment],
    })

    const age = await service.checkForUpdates()

    expect(age.updateIsAvailable).toBe(true)
    expect(notificationService.notify).toHaveBeenCalledTimes(2)

    for (const recipient of [owner, admin]) {
      expect(notificationService.notify).toHaveBeenCalledWith(recipient, NotificationType.UPDATE_AVAILABLE, {
        dedupKey: '1.2.3',
        params: {
          version: '1.2.3',
          releasedAt: RELEASED_AT,
          daysBehind: age.daysBehindLatestVersion,
          channel: 'stable',
        },
      })
    }
  })

  it('notifies a user holding more than one qualifying role only once', async () => {
    const both = user(1)
    const { service, notificationService } = createService({
      owner: [{ user: both } as RoleAssignment],
      administrator: [{ user: both } as RoleAssignment],
    })

    await service.checkForUpdates()

    expect(notificationService.notify).toHaveBeenCalledTimes(1)
  })

  it('does not notify users who cannot act on a server update', async () => {
    const { service, notificationService, rbacService } = createService({
      administrator: [{ user: user(1) } as RoleAssignment],
      music_user: [{ user: user(9) } as RoleAssignment],
    })

    await service.checkForUpdates()

    expect(rbacService.getRoleAssignments).not.toHaveBeenCalledWith('music_user')
    expect(notificationService.notify).toHaveBeenCalledTimes(1)
    expect(notificationService.notify).toHaveBeenCalledWith(user(1), NotificationType.UPDATE_AVAILABLE, expect.anything())
  })

  it('notifies nobody when the installation is already on the latest version', async () => {
    process.env.npm_package_version = '1.2.3'
    const { service, notificationService } = createService({
      administrator: [{ user: user(1) } as RoleAssignment],
    })

    const age = await service.checkForUpdates()

    expect(age.updateIsAvailable).toBe(false)
    expect(notificationService.notify).not.toHaveBeenCalled()
  })

  it('still reports the update when a notification cannot be written', async () => {
    const { service, notificationService } = createService({
      administrator: [{ user: user(1) } as RoleAssignment],
    })
    notificationService.notify.mockRejectedValue(new Error('database is locked'))

    const age = await service.checkForUpdates()

    expect(age.updateIsAvailable).toBe(true)
  })
})
