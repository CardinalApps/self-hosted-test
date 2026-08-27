import {
  Entity,
  Column,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm'

import { UuidColumn } from '../../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../../entities/base.entity'
import { User } from '../user.entity'

/**
 * A long-lived credential that a headless client presents instead of logging
 * in. Only the hash of the secret is stored, so a lost database does not hand
 * anyone a working token, and a lost token cannot be recovered — only replaced.
 */
@Entity()
export class PersonalAccessToken extends BaseEntity {
  @UuidColumn()
  tokenId: string

  @Index({ unique: true })
  @Column({ type: 'varchar', nullable: false })
  tokenHash: string

  @Column({ type: 'varchar', nullable: false })
  label: string

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn()
  user: User

  // Null means the token never expires
  @Column({ nullable: true })
  expiresAt?: Date

  @Column({ nullable: true })
  lastUsedAt?: Date
}
