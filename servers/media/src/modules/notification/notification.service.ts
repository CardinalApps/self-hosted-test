import { Injectable, NotFoundException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'

import { EventService } from '../event/event.service'
import { User } from '../user/user.entity'

import { Notification } from './notification.entity'
import { NotificationCreatedEventPayload, NotificationEvents } from './events'
import { NotificationParams, NotificationType } from './types'
import { GetNotificationsDto } from './dtos/GetNotifications.dto'

export type NotifyOptions = {
  dedupKey?: string,
  params?: NotificationParams,
  body?: string,
}

@Injectable()
export class NotificationService {
  constructor(
    @InjectRepository(Notification)
    private notificationRepository: Repository<Notification>,
    private eventService: EventService,
  ) {}

  /**
   * Create a notification for a user, once. A row already exists for the
   * (user, type, dedupKey) triplet is returned as-is, whether the user has read
   * it or not, so that a repeating condition cannot resurface a notification
   * that the user has already dealt with.
   *
   * The SSE event that follows a new row is a hint for connected clients to
   * refetch; the table is the source of truth for anyone who was offline.
   */
  async notify(user: User, type: NotificationType, options: NotifyOptions = {}): Promise<Notification> {
    const { dedupKey = '', params = null, body = null } = options

    const existing = await this.notificationRepository.findOne({
      where: {
        user: { id: user.id },
        type,
        dedupKey,
      },
    })

    if (existing) {
      return existing
    }

    const saved = await this.notificationRepository.save({
      type,
      dedupKey,
      params,
      body,
      readAt: null,
      user,
    })

    delete saved.user

    this.eventService.emitToUser(user.userId, NotificationEvents.CREATED, {
      notificationId: saved.notificationId,
      type: saved.type,
    } as NotificationCreatedEventPayload)

    return saved
  }

  /**
   * Query the current user's notifications.
   */
  async query(user: User, getNotificationsDto: GetNotificationsDto): Promise<[Notification[], number]> {
    const { take, skip, sort, order, unreadOnly } = getNotificationsDto

    const qb = this.notificationRepository.createQueryBuilder('notification')
      .where('notification.user_id = :userId', { userId: user.id })
      .orderBy(`notification.${sort}`, order ?? 'DESC')
      .take(take)
      .skip(skip)

    if (unreadOnly) {
      qb.andWhere('notification.read_at IS NULL')
    }

    return await qb.getManyAndCount()
  }

  /**
   * Mark one of the user's own notifications read or unread.
   */
  async setRead(user: User, notificationId: string, read: boolean): Promise<Notification> {
    const existing = await this.notificationRepository.findOne({
      where: {
        user: { id: user.id },
        notificationId,
      },
    })

    if (!existing) {
      throw new NotFoundException('Notification not found.')
    }

    existing.readAt = read ? new Date() : null

    return await this.notificationRepository.save(existing)
  }

  /**
   * Mark all of the user's unread notifications read.
   */
  async markAllRead(user: User): Promise<void> {
    await this.notificationRepository.createQueryBuilder()
      .update(Notification)
      .set({ readAt: new Date() })
      .where('user_id = :userId', { userId: user.id })
      .andWhere('read_at IS NULL')
      .execute()
  }
}
