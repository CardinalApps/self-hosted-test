import { Entity, Column, Index } from 'typeorm'

import { BaseEntity } from '../../../entities/base.entity'

/**
 * The `jti` of a cloud access token this server has redeemed, kept until the
 * token expires so that each one is redeemed once.
 */
@Entity()
export class RedeemedCloudToken extends BaseEntity {
  @Index({ unique: true })
  @Column({ type: 'varchar' })
  jti: string

  @Column()
  expiresAt: Date
}
