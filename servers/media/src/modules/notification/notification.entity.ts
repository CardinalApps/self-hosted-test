import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'
import { BaseEntity } from '../../entities/base.entity'
import { User } from '../user/user.entity'

import { NotificationParams, NotificationType } from './types'

@Entity()
@Unique(['user', 'type', 'dedupKey'])
@Index(['user'])
export class Notification extends BaseEntity {
  @UuidColumn()
  notificationId: string

  @ManyToOne(() => User, (user) => user.id, { onDelete: 'CASCADE' })
  @JoinColumn()
  user: User

  @Column({ type: 'text' })
  type: NotificationType

  // Both engines treat NULLs as distinct in a unique key, so the "no dedup key"
  // case has to be a real value or duplicates would accumulate
  @Column({ type: 'text', default: '' })
  dedupKey: string

  @Column({ type: 'json', nullable: true })
  params?: NotificationParams

  @Column({ type: 'text', nullable: true })
  body?: string

  @Column({ type: Date, nullable: true })
  readAt: Date | null
}
