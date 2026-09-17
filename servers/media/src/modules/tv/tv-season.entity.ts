import {
  Entity,
  Column,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { BaseEntity } from '../../entities/base.entity'
import { TvShow } from './tv-show.entity'
import { TvEpisode } from './tv-episode.entity'

/**
 * One season of a show. Season 0 is the specials season.
 *
 * Uniqueness of [show, number] over live rows is a partial unique index created
 * at boot, so a de-indexed season keeps its ids when it comes back.
 */
@Entity()
@Index(['show'])
export class TvSeason extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  tvSeasonId: string

  @ManyToOne(() => TvShow, (tvShow) => tvShow.seasons, { onDelete: 'CASCADE' })
  @JoinColumn()
  show: TvShow

  @OneToMany(() => TvEpisode, (tvEpisode) => tvEpisode.season, { onDelete: 'CASCADE' })
  episodes?: TvEpisode[]

  @Column({ type: 'integer' })
  number: number

  @Column({ nullable: true })
  title?: string

  // Denormalized at index time
  @Column({ type: 'integer', default: 0 })
  episodeCount: number
}

export class TvSeasonComputed extends TvSeason {
  numEntries?: number
}
