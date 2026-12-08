import {
  Entity,
  Column,
  Index,
  OneToMany,
  ManyToMany,
  JoinTable,
} from 'typeorm'

import { UuidColumn } from '../../decorators/UuidColumn.decorator'

import { ACTIVE_ROWS, BaseEntity } from '../../entities/base.entity'
import { CinemaGenre } from '../cinema/cinema-genre.entity'
import { TvSeason } from './tv-season.entity'

/**
 * One TV show. The show folder names it; season and episode numbers come from
 * the season folders and the episode file names.
 */
@Entity()
@Index(['sortTitle'])
@Index(['createdAt'])
@Index('idx_tv_show_active_identity_key', ['identityKey'], { unique: true, where: ACTIVE_ROWS })
@Index('idx_tv_show_active_sort_title', ['sortTitle'], { where: ACTIVE_ROWS })
export class TvShow extends BaseEntity {
  @Index({ unique: true })
  @UuidColumn()
  tvShowId: string

  @ManyToMany(() => CinemaGenre, (cinemaGenre) => cinemaGenre.shows, { onDelete: 'CASCADE' })
  @JoinTable()
  genres?: CinemaGenre[]

  @OneToMany(() => TvSeason, (tvSeason) => tvSeason.show, { onDelete: 'CASCADE' })
  seasons?: TvSeason[]

  @Column()
  title: string

  @Column({ nullable: true })
  sortTitle?: string

  @Column({ type: 'integer', nullable: true })
  year?: number

  @Index()
  @Column()
  identityKey: string

  @Column({ type: 'text', nullable: true })
  overview?: string

  @Column({ nullable: true })
  contentRating?: string

  @Column({ nullable: true })
  network?: string

  @Column({ nullable: true })
  status?: string

  @Column({ nullable: true })
  imdbId?: string

  @Column({ nullable: true })
  tmdbId?: string

  @Column({ nullable: true })
  tvdbId?: string

  // Denormalized at index time; these only change when indexing runs
  @Column({ type: 'integer', default: 0 })
  seasonCount: number

  @Column({ type: 'integer', default: 0 })
  episodeCount: number

  @Column({ type: 'float', nullable: true })
  totalRuntimeSeconds?: number

  // The newest createdAt across the show's episodes, for recently-added shelves
  @Column({ nullable: true })
  newestEpisodeAt?: Date
}

export class TvShowComputed extends TvShow {
  numEntries?: number
}
