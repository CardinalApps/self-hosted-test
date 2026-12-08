import { NotFoundException } from '@nestjs/common'
import { Repository } from 'typeorm'

import { NotificationService } from './notification.service'
import { Notification } from './notification.entity'
import { NotificationEvents } from './events'
import { NotificationType } from './types'
import { EventService } from '../event/event.service'
import { User } from '../user/user.entity'

const user = { id: 7, userId: 'user-uuid' } as User

const createService = (repository: Partial<Repository<Notification>>) => {
  const eventService = { emitToUser: jest.fn() } as unknown as EventService
  const service = new NotificationService(repository as Repository<Notification>, eventService)

  return { service, eventService }
}

describe('NotificationService.notify', () => {
  it('returns the existing row untouched, read or unread, without emitting', async () => {
    for (const readAt of [null, new Date()]) {
      const existing = { id: 1, notificationId: 'existing', readAt } as Notification
      const repository = {
        findOne: jest.fn().mockResolvedValue(existing),
        save: jest.fn(),
      }
      const { service, eventService } = createService(repository)

      const result = await service.notify(user, NotificationType.UPDATE_AVAILABLE, { dedupKey: 'k' })

      expect(result).toBe(existing)
      expect(repository.save).not.toHaveBeenCalled()
      expect(eventService.emitToUser).not.toHaveBeenCalled()
    }
  })

  it('falls back to the empty-string dedup key so the unique key never holds a NULL', async () => {
    const repository = {
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn().mockImplementation(async (row) => ({ ...row, notificationId: 'created' })),
    }
    const { service } = createService(repository)

    await service.notify(user, NotificationType.UPDATE_AVAILABLE)

    expect(repository.findOne).toHaveBeenCalledWith({
      where: { user: { id: user.id }, type: NotificationType.UPDATE_AVAILABLE, dedupKey: '' },
    })
    expect(repository.save).toHaveBeenCalledWith(expect.objectContaining({ dedupKey: '' }))
  })

  it('emits the created event to the owner after a new row is written', async () => {
    const repository = {
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn().mockImplementation(async (row) => ({ ...row, notificationId: 'created' })),
    }
    const { service, eventService } = createService(repository)

    const result = await service.notify(user, NotificationType.UPDATE_AVAILABLE, {
      dedupKey: 'k',
      params: { version: '1.2.3' },
      body: 'text',
    })

    expect(result.notificationId).toBe('created')
    expect(result.user).toBeUndefined()
    expect(eventService.emitToUser).toHaveBeenCalledWith(user.userId, NotificationEvents.CREATED, {
      notificationId: 'created',
      type: NotificationType.UPDATE_AVAILABLE,
    })
  })
})

describe('NotificationService.setRead', () => {
  it('stamps readAt when marking read and clears it when marking unread', async () => {
    const row = { id: 1, notificationId: 'n', readAt: null } as Notification
    const repository = {
      findOne: jest.fn().mockResolvedValue(row),
      save: jest.fn().mockImplementation(async (entity) => entity),
    }
    const { service } = createService(repository)

    const read = await service.setRead(user, 'n', true)
    expect(read.readAt).toBeInstanceOf(Date)

    const unread = await service.setRead(user, 'n', false)
    expect(unread.readAt).toBeNull()
  })

  it('throws when the row is not the users', async () => {
    const repository = {
      findOne: jest.fn().mockResolvedValue(null),
      save: jest.fn(),
    }
    const { service } = createService(repository)

    await expect(service.setRead(user, 'someone-elses', true)).rejects.toThrow(NotFoundException)
    expect(repository.save).not.toHaveBeenCalled()
  })
})
