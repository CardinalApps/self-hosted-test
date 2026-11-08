import {
  Entity,
  Column,
  Index,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../entities/base.entity'
import { CinemaArtworkKind, CinemaArtworkOwnerType, CinemaArtworkSource } from './enums'

/**
 * One rendered size of one artwork kind for one catalogue row. The owner is
 * polymorphic (the Rating precedent): ownerType plus the owner's public uuid.
 *
 * Written by the artwork job, never by the indexer.
 */
@Entity()
@Index(['ownerType', 'ownerId', 'kind'])
export class CinemaArtwork extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  artworkId: string

  @Column({ type: 'text' })
  ownerType: CinemaArtworkOwnerType

  @Column()
  ownerId: string

  @Column({ type: 'text' })
  kind: CinemaArtworkKind

  @Column({ type: 'text' })
  source: CinemaArtworkSource

  @Column({ nullable: true })
  sourcePath?: string

  @Column()
  size: string

  @Column()
  relativeSrc: string

  @Column({ type: 'integer', nullable: true })
  width?: number

  @Column({ type: 'integer', nullable: true })
  height?: number

  @Column({ type: 'integer', nullable: true })
  bytes?: number

  @Column({ nullable: true })
  format?: string

  // For provider artwork: which provider to credit, and the Catalog item it came from
  @Column({ nullable: true })
  provider?: string

  @Column({ nullable: true })
  catalogItemId?: string
}
