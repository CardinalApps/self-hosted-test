import { Entity, Column, Index, ManyToOne, JoinColumn } from 'typeorm'

import { BaseEntity } from '../../../entities/base.entity'
import { User } from '../../user/user.entity'

/**
 * One refresh token of a session that a native app keeps in its own storage,
 * since it cannot keep cookies. Only the hash is stored. Each refresh replaces
 * the token with one successor, and every token rotated from one sign-in
 * shares a family, so a stolen token that comes back can end them all.
 */
@Entity()
export class SessionRefreshToken extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar' })
  tokenHash: string

  @Index()
  @Column({ type: 'varchar' })
  familyId: string

  @ManyToOne(() => User, { onDelete: 'CASCADE', nullable: false })
  @JoinColumn()
  user: User

  // The cloud account that signed in. The session ends if the local account stops being linked to it
  @Column({ type: 'varchar', nullable: true })
  cardinalId?: string | null

  // The cloud OAuth client the session was redeemed by
  @Column({ type: 'varchar', nullable: true })
  clientId?: string | null

  @Column()
  expiresAt: Date

  // When the sign-in that started this family happened; null for families started before it was recorded
  @Column({ nullable: true })
  familyStartedAt?: Date | null

  @Column({ nullable: true })
  replacedAt?: Date

  @Column({ type: 'varchar', nullable: true })
  successorHash?: string | null

  @Column({ nullable: true })
  revokedAt?: Date
}
