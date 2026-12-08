import { Entity, Column, Index } from 'typeorm'

import { BaseEntity } from '../../entities/base.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType } from './enums'

/**
 * Artwork a user picked for one kind of one catalogue row. While it exists, neither artwork job
 * replaces that kind. Deleting it hands the kind back to the jobs.
 */
@Entity()
@Index(['ownerType', 'ownerId', 'kind'], { unique: true })
export class CinemaArtworkSelection extends BaseEntity {
  @Column({ type: 'text' })
  ownerType: CinemaArtworkOwnerType

  @Column()
  ownerId: string

  @Column({ type: 'text' })
  kind: CinemaArtworkKind

  @Column()
  catalogItemId: string

  // The local user's public id, with no foreign key so the pick outlives the account
  @Column({ nullable: true })
  selectedBy?: string
}
