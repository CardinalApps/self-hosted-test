import { Entity, Column, Index } from 'typeorm'

import { BaseEntity } from '../../entities/base.entity'
import { CinemaArtworkOwnerType } from './enums'

/**
 * When the provider artwork job last asked the Catalog about a catalogue row, so a title with no
 * online artwork isn't asked about again on every index run.
 */
@Entity()
@Index(['ownerType', 'ownerId'], { unique: true })
export class CinemaArtworkLookup extends BaseEntity {
  @Column({ type: 'text' })
  ownerType: CinemaArtworkOwnerType

  @Column()
  ownerId: string

  @Column()
  checkedAt: Date

  // How many kinds the lookup filled
  @Column({ type: 'integer', default: 0 })
  filled: number
}
