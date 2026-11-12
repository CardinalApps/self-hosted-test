import {
  Entity,
  Column,
  Index,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { ACTIVE_ROWS, BaseEntity } from '../../entities/base.entity'
import { TvShow } from './tv-show.entity'
import { TvEpisode } from './tv-episode.entity'

/**
 * One season of a show. Season 0 is the specials season.
 *
 * Uniqueness of [show, number] covers live rows only (a partial unique index), so a
 * de-indexed season keeps its ids when it comes back.
 */
@Entity()
@Index(['show'])
@Index('idx_tv_season_active_show_number', ['show', 'number'], { unique: true, where: ACTIVE_ROWS })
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
