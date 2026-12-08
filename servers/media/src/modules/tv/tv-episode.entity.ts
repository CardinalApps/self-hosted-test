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
import { TvSeason } from './tv-season.entity'
import { CinemaVideo } from '../cinema/cinema-video.entity'

/**
 * One episode. A file that holds several episodes is one row with a number and
 * an endNumber spanning them, which keeps "next up" simple.
 */
@Entity()
@Index(['season'])
@Index(['createdAt'])
@Index('idx_tv_episode_active_season_number', ['season', 'number'], { unique: true, where: ACTIVE_ROWS })
export class TvEpisode extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  tvEpisodeId: string

  @ManyToOne(() => TvSeason, (tvSeason) => tvSeason.episodes, { onDelete: 'CASCADE' })
  @JoinColumn()
  season: TvSeason

  @OneToMany(() => CinemaVideo, (cinemaVideo) => cinemaVideo.episode, { onDelete: 'CASCADE' })
  videos?: CinemaVideo[]

  @Column({ type: 'integer' })
  number: number

  // The last episode of a multi-episode file
  @Column({ type: 'integer', nullable: true })
  endNumber?: number

  @Column({ nullable: true })
  title?: string

  @Column({ nullable: true })
  sortTitle?: string

  @Column({ type: 'text', nullable: true })
  overview?: string

  @Column({ nullable: true })
  airDate?: string

  @Column({ type: 'float', nullable: true })
  runtimeSeconds?: number
}

export class TvEpisodeComputed extends TvEpisode {
  numEntries?: number
}
