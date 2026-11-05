import {
  Entity,
  Column,
  Index,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../entities/base.entity'
import { MatchOverrideTarget } from './enums'

/**
 * A name the user gives a path in the movies or TV folder, which the Cinema indexer reads before the names on disk.
 *
 * Keyed by the path rather than by catalogue rows, so a correction outlives a reset and every re-index. A file
 * override names a movie, or an episode and optionally its show; a folder override names the show of every file
 * below it. The deepest override wins.
 */
@Entity()
@Index(['mediaType', 'path'], { unique: true })
export class CinemaMatchOverride extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  matchOverrideId: string

  @Column({ type: 'text' })
  mediaType: string

  @Column({ type: 'text' })
  target: MatchOverrideTarget

  // Relative to the media directory, like File.relativePath
  @Column()
  path: string

  @Column({ nullable: true })
  title?: string

  @Column({ type: 'integer', nullable: true })
  year?: number

  @Column({ nullable: true })
  edition?: string

  @Column({ nullable: true })
  showTitle?: string

  @Column({ type: 'integer', nullable: true })
  showYear?: number

  @Column({ type: 'integer', nullable: true })
  season?: number

  @Column({ type: 'integer', nullable: true })
  episode?: number

  @Column({ type: 'integer', nullable: true })
  endEpisode?: number

  @Column({ nullable: true })
  imdbId?: string

  @Column({ nullable: true })
  tmdbId?: string

  @Column({ nullable: true })
  tvdbId?: string

  // The local user's public id, with no foreign key so the override outlives the account
  @Column({ nullable: true })
  createdBy?: string
}
